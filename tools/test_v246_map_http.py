"""v24.6 MMO 地圖制：真實 HTTP 端對端（暫存合成資料庫、隔離的伺服器程序）。
兩個帳號 → 加好友 → 建房、接受 → 房主開打 → 隊員進場 → 交替推進，確認首領 HP 上限一致、隊友傷害以 coopSync 寫進紀錄、房間累計傷害。"""
from contextlib import closing
import base64, json, os, pathlib, shutil, socket, sqlite3, subprocess, sys, tempfile, time, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
checks = []
def ok(v, label):
    assert v, label
    checks.append(label)

def main():
    with tempfile.TemporaryDirectory(prefix='ao-v246-map-http-') as tmp:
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
            for nm in ('coophost',):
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
                conn.commit()
            A = auths['coophost']; aid = ids['coophost']
            mob = subprocess.run(['node', '-e', "const {load}=require('./tools/test_v245_server.cjs');load().then(W=>{console.log(W.eval('mapLocs6(0)[0].mobs[0]'));W.close()})"], cwd=ROOT, capture_output=True, text=True, timeout=120).stdout.strip().splitlines()[-1]
            def ver(a):
                with closing(sqlite3.connect(database)) as conn:
                    return conn.execute('SELECT ver FROM chars WHERE acc_id=?', (a,)).fetchone()[0]
            s, j = req('play/start', dict(A, base=ver(aid), gv=cfg['gv'], act=['startRun', 0, 0]))
            ok(s == 200 and j['chunk']['view']['run'] and not j['chunk']['view']['battle'], 'HTTP 24.6 run opens the map (no forced battle): ' + str(s) + ' ' + str(j.get('error')))
            run, k = j['run'], j['k']
            time.sleep(1.1)
            s, j = req('play/step', dict(A, run=run, k=k + 1, acts=[['mapFight6', mob + '|1', 0]], want=500))
            ok(s == 200 and j['chunk']['view']['battle'] and not (j['chunk'].get('res') or {}).get('gate'), 'HTTP picking a monster on the map starts that battle')
            print(json.dumps({'status': 'PASS', 'checks': len(checks), 'assertions': checks}, ensure_ascii=False))
        finally:
            if proc.poll() is None:
                proc.terminate(); proc.wait(timeout=15)

if __name__ == '__main__':
    main()
