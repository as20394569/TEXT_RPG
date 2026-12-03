"""v24.6 兩人共鬥首領（伺服器端）：房間流程、進場順序、傷害合計、勝負判定、客戶端不能送 coopSync。合成資料庫。"""
import importlib.util, json, os, pathlib, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
checks = []
def ok(v, label):
    assert v, label
    checks.append(label)
def raises(fn, label):
    try:
        fn()
    except AssertionError:
        raise
    except Exception:
        ok(True, label); return
    ok(False, label)

with tempfile.TemporaryDirectory(prefix='ao-v246-coop-') as tmp:
    os.environ['RANK_DB'] = str(pathlib.Path(tmp) / 'x.db'); os.environ['RANK_GAME_DIR'] = str(ROOT)
    spec = importlib.util.spec_from_file_location('rs246c', ROOT / 'tools/rank_server.py'); rs = importlib.util.module_from_spec(spec)
    sys.argv = ['rank_server.py']; spec.loader.exec_module(rs)
    rs.init_db()
    with rs.tx() as c:
        for i, nm, cl in ((1, 'host', {'1': 1}), (2, 'guest', {'1': 1}), (3, 'other', {})):
            c.execute('INSERT INTO accounts(id,name,created) VALUES(?,?,0)', (i, nm))
            c.execute('INSERT INTO chars(acc_id,S,ver,ep) VALUES(?,?,1,0)', (i, json.dumps({'lv': 20, 'cls': 'swordsman', 'cleared': cl})))
        for a, b in ((1, 2), (2, 1), (1, 3), (3, 1)):
            c.execute("INSERT INTO rel VALUES(?,?,'ok',0)", (a, b))
    H, G = {'id': 1}, {'id': 2}
    def call(me, act, d):
        with rs.tx() as c:
            return rs.f_coop(c, me, d, act)
    raises(lambda: call(H, 'create', {'friend': 3, 'area': 1}), 'partner must have cleared the area')
    raises(lambda: call(H, 'create', {'friend': 2, 'area': 12}), 'bad area rejected')
    raises(lambda: call(H, 'create', {'friend': 3, 'area': 1, 'tgt': 'x|1'}), 'bad target rejected')
    code, j = call(H, 'create', {'friend': 3, 'area': 1, 'tgt': '2|27'}); ok(code == 200 and j['room']['tgt'] == '2|27', 'map elite co-op: no clear needed, target stored')
    with rs.tx() as c:
        c.execute("UPDATE coop_rooms SET state='ready' WHERE id=?", (j['room']['id'],)); ok(rs.coop_start_snap(c, 1, j['room']['id'])['tgt'] == '2|27', 'start snapshot carries the target')
    call(H, 'leave', {'id': j['room']['id']})
    code, j = call(H, 'create', {'friend': 2, 'area': 1}); rid = j['room']['id']
    ok(code == 200 and j['room']['state'] == 'wait' and j['room']['host'], 'host invites friend')
    raises(lambda: call(H, 'create', {'friend': 3, 'area': 1}), 'one active room per player')
    raises(lambda: call(H, 'join', {'id': rid}), 'host cannot accept own invite')
    code, j = call(G, 'join', {'id': rid}); ok(j['room']['state'] == 'ready', 'guest accepts → ready')
    with rs.tx() as c:
        raises(lambda: rs.coop_start_snap(c, 2, rid), 'guest must wait for the host to start')
        s1 = rs.coop_start_snap(c, 1, rid); ok(s1['host'] and s1['max'] is None and s1['n'] == 'guest', 'host start snapshot (max decided by host)')
        c.execute("UPDATE coop_rooms SET state='fight' WHERE id=?", (rid,))
    rs.coop_after_step(1, s1, {'coop': {'d': 300, 'max': 5000, 'dead': 0}})
    with rs.tx() as c:
        s2 = rs.coop_start_snap(c, 2, rid); ok(s2['max'] == 5000 and not s2['host'], 'guest enters with host max')
    rs.coop_after_step(2, s2, {'coop': {'d': 0, 'max': 9999, 'dead': 0}})
    ok(rs.coop_partner_dmg(2, s2) == '300|0' and rs.coop_partner_dmg(1, s1) == '0|0', 'partner damage read for the next step')
    with rs.tx() as c:
        raises(lambda: rs.coop_start_snap(c, 2, rid), 'guest cannot re-enter')
    rs.coop_after_step(2, s2, {'coop': {'d': 100, 'max': 1, 'dead': 0}})
    rs.coop_after_step(1, s1, {'coop': {'d': 200, 'dead': 0}})                  # 累計傷害不會倒退
    with rs.tx() as c:
        r = c.execute('SELECT * FROM coop_rooms WHERE id=?', (rid,)).fetchone()
    ok(r['mx'] == 5000 and json.loads(r['dmg']) == {'1': 300, '2': 100}, 'only host sets max; damage never decreases')
    rs.coop_after_step(1, s1, {'coop': {'d': 4900, 'dead': 0}})
    code, j = call(H, 'list', {}); ok(j['room'] is None, 'room closes on win (combined damage ≥ max)')
    with rs.tx() as c:
        ok(c.execute('SELECT state FROM coop_rooms WHERE id=?', (rid,)).fetchone()['state'] == 'win', 'state = win')
    raises(lambda: rs.play_act(['coopSync', '999', 0]), 'client cannot send coopSync')
    src = (ROOT / 'tools/rank_server.py').read_text(encoding='utf8')
    ok("ui['COOP6'] = csnap" in src and "acts = [['coopSync', pd, 0, []]] + acts" in src and "('HELP6', 'COOP6')" in src, 'server-owned COOP6; sync injected into the log; stripped from ticket replays')
print(json.dumps({'status': 'PASS', 'checks': len(checks), 'assertions': checks}, ensure_ascii=False))
