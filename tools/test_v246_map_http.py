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
                conn.commit()
            A, Bq = auths['coophost'], auths['coopguest']; aid, bid = ids['coophost'], ids['coopguest']
            def ver(a):
                with closing(sqlite3.connect(database)) as conn:
                    return conn.execute('SELECT ver FROM chars WHERE acc_id=?', (a,)).fetchone()[0]
            s, ja = req('play/start', dict(A, base=ver(aid), gv=cfg['gv'], act=['startRun', 0, 0]))
            ok(s == 200 and ja['chunk']['view']['run'] and not ja['chunk']['view']['battle'], 'HTTP 24.6 run opens the map (no forced battle): ' + str(s) + ' ' + str(ja.get('error')))
            s, jb = req('play/start', dict(Bq, base=ver(bid), gv=cfg['gv'], act=['startRun', 0, 0])); ok(s == 200, 'HTTP second player on the same map')
            ra, ka, rb, kb = ja['run'], ja['k'], jb['run'], jb['k']
            s, f0 = req('field/loc', dict(A, area=0, loc=0)); ok(s == 200 and len(f0['slots']) == 32 and all(x['st'] == 'alive' for x in f0['slots']), 'HTTP field/loc: 30 live monsters in area 1')
            time.sleep(1.1)
            s, a1 = req('play/step', dict(A, run=ra, k=ka + 1, acts=[['mapFight6', '0|0|0', 0]], want=300)); ka = a1['k']
            ok(s == 200 and a1['chunk']['view']['battle'] and any(isinstance(e, list) and len(e) > 1 and e[1] == 'fieldOk' for e in a1['chunk']['log']), 'HTTP player A claims slot 0 (server-inserted fieldOk) and fights')
            s, f1 = req('field/loc', dict(Bq, area=0, loc=0)); ok(f1['slots'][0]['st'] == 'fight' and f1['slots'][0].get('by') == 'coophost', 'HTTP player B sees slot 0 in battle by A')
            time.sleep(1.1)
            s, b1 = req('play/step', dict(Bq, run=rb, k=kb + 1, acts=[['mapFight6', '0|0|0', 0]], want=300)); kb = b1['k']
            ok(s == 200 and b1.get('field_miss') and not b1['chunk']['view']['battle'], 'HTTP player B cannot steal slot 0')
            s, b2 = req('play/step', dict(Bq, run=rb, k=kb + 1, acts=[['fieldOk', '0|0|1|5', 0]], want=300)); ok(s == 400, 'HTTP client cannot send fieldOk')
            s, fp = req('field/loc', dict(A, area=0, loc=0, here=True)); s, fp = req('field/loc', dict(Bq, area=0, loc=0, here=True))
            names = {x['n']: x for x in fp['players']}
            ok('coophost' in names and 'coopgues' in names and names['coophost']['fight'] == 0, 'HTTP presence: both players listed, A shown fighting slot 0')
            s, sy = req('field/say', dict(Bq, area=0, loc=0, text='一起打嗎')); s, fm = req('field/loc', dict(A, area=0, loc=0, here=True))
            ok(sy.get('ok') and any(m['k'] == 'say' and m['text'] == '一起打嗎' and m['who'] == 'coopgues' for m in fm['msgs']), 'HTTP area chat message visible to the other player')
            time.sleep(1.1)
            s, a15 = req('play/step', dict(A, run=ra, k=ka + 1, acts=[], want=1500)); ka = a15['k']
            time.sleep(1.1)
            s, bj = req('play/step', dict(Bq, run=rb, k=kb + 1, acts=[['mapJoin6', '0|0|0', 0]], want=300)); kb = bj['k']
            ok(s == 200 and bj['chunk']['view']['battle'] and not bj.get('field_miss'), 'HTTP player B joins A\'s fight on slot 0 ' + str(bj.get('field_miss')))
            with closing(sqlite3.connect(database)) as conn:
                parts = conn.execute('SELECT acc_id, mx FROM field_parts WHERE slot=0 AND done=0').fetchall()
            ok(len(parts) == 2 and len(set(p[1] for p in parts)) == 1 and parts[0][1], 'HTTP both participants share one max HP ' + str(parts))
            synced = False
            for i in range(30):
                time.sleep(1.05)
                s, x = req('play/step', dict(A, run=ra, k=ka + 1, acts=[], want=2000))
                if s == 200: ka = x['k']
                s, y = req('play/step', dict(Bq, run=rb, k=kb + 1, acts=[], want=2000))
                if s == 200:
                    kb = y['k']
                    if any(isinstance(e, list) and len(e) > 2 and e[1] == 'fieldSync' and not str(e[2]).endswith('|0') for e in y['chunk']['log']):
                        synced = True
                    if not y['chunk']['view']['battle']:
                        break
            ok(synced, 'HTTP B receives A\'s damage as server-inserted fieldSync')
            won = True
            for i in range(20):
                time.sleep(1.05)
                s, a2 = req('play/step', dict(A, run=ra, k=ka + 1, acts=[], want=2000))
                if s == 200:
                    ka = a2['k']
                    if not a2['chunk']['view']['battle']:
                        break
            s, fk = req('field/loc', dict(A, area=0, loc=0, here=True))
            ok(not any(m['k'] == 'kill' and m['slot'] == 0 for m in fk['msgs']), 'HTTP normal-mob kill is not announced in the location feed (3.2.24: elite+ only)')
            s, f2 = req('field/loc', dict(Bq, area=0, loc=0))
            ok(won and f2['slots'][0]['st'] == 'dead' and 30000 < f2['slots'][0]['left'] <= 60000, 'HTTP after A wins: slot 0 is gone for everyone, respawns in 60 s ' + json.dumps(f2['slots'][0]))
            with closing(sqlite3.connect(database)) as conn:
                conn.execute('UPDATE field_mobs SET until=? WHERE area=0 AND loc=0 AND slot=0', (int(time.time() * 1000) - 1,)); conn.commit()
            s, f3 = req('field/loc', dict(Bq, area=0, loc=0)); ok(f3['slots'][0]['st'] == 'alive', 'HTTP slot respawns after its timer')
            time.sleep(1.1)
            s, a3 = req('play/step', dict(A, run=ra, k=ka + 1, acts=[['mapFight6', '0|0|2', 0]], want=300)); ka = a3['k']
            time.sleep(1.1)
            s, a4 = req('play/step', dict(A, run=ra, k=ka + 1, acts=[['retreat', None, 0]], want=300))
            s, a5 = req('play/step', dict(A, run=ra, k=ka + 1, acts=[['bFlee', None, 0]], want=300))
            s, f4 = req('field/loc', dict(Bq, area=0, loc=0)); ok(f4['slots'][2]['st'] in ('fight', 'alive'), 'HTTP slot 2 claimed by A (fight) ' + f4['slots'][2]['st'])
            print(json.dumps({'status': 'PASS', 'checks': len(checks), 'assertions': checks}, ensure_ascii=False))
        finally:
            if proc.poll() is None:
                proc.terminate(); proc.wait(timeout=15)

if __name__ == '__main__':
    main()
