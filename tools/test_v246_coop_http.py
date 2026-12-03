"""v24.6 兩人共鬥首領：真實 HTTP 端對端（暫存合成資料庫、隔離的伺服器程序）。
兩個帳號 → 加好友 → 建房、接受 → 房主開打 → 隊員進場 → 交替推進，確認首領 HP 上限一致、隊友傷害以 coopSync 寫進紀錄、房間累計傷害。"""
from contextlib import closing
import base64, json, os, pathlib, shutil, socket, sqlite3, subprocess, sys, tempfile, time, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
checks = []
def ok(v, label):
    assert v, label
    checks.append(label)

def main():
    with tempfile.TemporaryDirectory(prefix='ao-v246-coop-http-') as tmp:
        temp = pathlib.Path(tmp)
        shutil.copyfile(ROOT / 'tools/rank_server.py', temp / 'rank_server.py')
        (temp / 'flags.json').write_text(json.dumps({'auth': True, 'play': True, 'market': False}), encoding='utf-8')
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
        database = temp / 'synthetic.db'
        env = dict(os.environ, RANK_DB=str(database), RANK_GAME_DIR=str(ROOT), RANK_PORT=str(port), RANK_WORKERS='2', RANK_PLAY_SLACK='15000')
        proc = subprocess.Popen([sys.executable, str(temp / 'rank_server.py')], cwd=temp, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base = f'http://127.0.0.1:{port}/api/'
        def req(ep, body=None):
            r = urllib.request.Request(base + ep, data=None if body is None else json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
            try:
                with urllib.request.urlopen(r, timeout=60) as resp:
                    return resp.status, json.load(resp)
            except urllib.error.HTTPError as e:
                return e.code, json.load(e)
        try:
            deadline = time.monotonic() + 60
            while time.monotonic() < deadline:
                try:
                    s, cfg = req('config')
                    if s == 200 and cfg.get('sim'):
                        break
                except (OSError, urllib.error.URLError):
                    pass
                time.sleep(.25)
            else:
                raise AssertionError('server not ready')
            hh = 0
            for ch_ in '{}':
                hh = (hh * 31 + ord(ch_)) & 0xffffffff
            dg, cs = '0123456789abcdefghijklmnopqrstuvwxyz', ''
            while hh:
                hh, rem = divmod(hh, 36); cs = dg[rem] + cs
            save = 'AO1.' + base64.b64encode(b'{}').decode() + '.' + (cs or '0')
            auths = {}
            for nm in ('coophost', 'coopguest'):
                s, a = req('acc/register', {'name': nm, 'pw': 'synthetic-only-password', 'data': save}); ok(s == 200, 'register ' + nm)
                au = {'name': nm, 'token': a['token'], 'sid': 'sid_' + nm}
                s, ch = req('char/create', dict(au, cname=nm[:8], cls='swordsman', sex='m')); ok(s == 200, 'create character ' + nm)
                auths[nm] = au
            with closing(sqlite3.connect(database)) as conn:
                ids = {r[1]: r[0] for r in conn.execute('SELECT id,name FROM accounts')}
                for (aid,) in conn.execute('SELECT acc_id FROM chars').fetchall():
                    S = json.loads(conn.execute('SELECT S FROM chars WHERE acc_id=?', (aid,)).fetchone()[0])
                    S['lv'] = 20; S['cleared'] = {'0': 1, '1': 1}; S['main']['ch'] = 2
                    ui = json.loads(conn.execute('SELECT ui FROM chars WHERE acc_id=?', (aid,)).fetchone()[0] or '{}'); ui.update(TAB='adv', MODAL=None, AUTO=True)
                    conn.execute('UPDATE chars SET S=?, ui=? WHERE acc_id=?', (json.dumps(S), json.dumps(ui), aid))
                h, g = ids['coophost'], ids['coopguest']
                conn.execute("INSERT INTO rel VALUES(?,?,'ok',0)", (h, g)); conn.execute("INSERT INTO rel VALUES(?,?,'ok',0)", (g, h)); conn.commit()
            H, G = auths['coophost'], auths['coopguest']
            s, j = req('coop/create', dict(H, friend=g, area=1)); ok(s == 200 and j['room']['state'] == 'wait', 'HTTP host creates room'); rid = j['room']['id']
            s, j = req('coop/join', dict(G, id=rid)); ok(s == 200 and j['room']['state'] == 'ready', 'HTTP guest accepts')
            def ver(aid):
                with closing(sqlite3.connect(database)) as conn:
                    return conn.execute('SELECT ver FROM chars WHERE acc_id=?', (aid,)).fetchone()[0]
            s, j = req('play/start', dict(G, base=ver(g), gv=cfg['gv'], act=['coopStart', 1, 0], coop=rid)); ok(s == 409 and j.get('error') == 'wait host', 'HTTP guest must wait for host')
            s, j = req('play/start', dict(H, base=ver(h), gv=cfg['gv'], act=['coopStart', 1, 0], coop=rid))
            ok(s == 200 and j.get('coop', {}).get('room') == rid and j['chunk']['view'].get('coop', {}).get('max'), 'HTTP host starts coop boss: ' + str(s) + ' ' + str(j.get('error')))
            hrun, hk = j['run'], j['k']
            with closing(sqlite3.connect(database)) as conn:
                mx = conn.execute('SELECT mx,state FROM coop_rooms WHERE id=?', (rid,)).fetchone()
            ok(mx[0] == j['chunk']['view']['coop']['max'] and mx[1] == 'fight', 'HTTP room records host max, state fight')
            s, j2 = req('play/start', dict(G, base=ver(g), gv=cfg['gv'], act=['coopStart', 1, 0], coop=rid))
            ok(s == 200 and j2['chunk']['view']['coop']['max'] == mx[0], 'HTTP guest enters with the same boss max')
            grun, gk = j2['run'], j2['k']
            ok(req('play/start', dict(G, base=ver(g), gv=cfg['gv'], act=['coopStart', 1, 0], coop=rid))[1].get('error') in ('in run', 'bad state'), 'HTTP guest cannot enter twice')
            synced = False; hd = gd = 0
            for i in range(14):
                time.sleep(1.1)
                s, a = req('play/step', dict(H, run=hrun, k=hk + 1, acts=[], want=2000))
                if s == 200:
                    hk = a['k']; hd = ((a['chunk'].get('view') or {}).get('coop') or {}).get('d', hd)
                s, b = req('play/step', dict(G, run=grun, k=gk + 1, acts=[], want=2000))
                if s == 200:
                    gk = b['k']; gd = ((b['chunk'].get('view') or {}).get('coop') or {}).get('d', gd)
                    if any(isinstance(e, list) and len(e) > 2 and e[1] == 'coopSync' and str(e[2]).split('|')[0] not in ('0', '') for e in b['chunk'].get('log') or []):
                        synced = True
                if synced and hd > 0 and gd > 0:
                    break
            ok(synced, 'HTTP partner damage arrives as server-inserted coopSync in the log')
            with closing(sqlite3.connect(database)) as conn:
                dm = json.loads(conn.execute('SELECT dmg FROM coop_rooms WHERE id=?', (rid,)).fetchone()[0])
            ok(str(h) in dm and str(g) in dm and (dm[str(h)] > 0 or dm[str(g)] > 0), 'HTTP room accumulates both players damage ' + json.dumps(dm))
            s, j = req('play/step', dict(H, run=hrun, k=hk + 1, acts=[['coopSync', '999999', 0]], want=500))
            ok(s == 400, 'HTTP client-sent coopSync rejected')
            print(json.dumps({'status': 'PASS', 'checks': len(checks), 'assertions': checks}, ensure_ascii=False))
        finally:
            if proc.poll() is None:
                proc.terminate(); proc.wait(timeout=15)

if __name__ == '__main__':
    main()
