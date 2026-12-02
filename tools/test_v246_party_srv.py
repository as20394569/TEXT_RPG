"""v24.6 組隊副本（伺服器端）：候選名單只含好友與同公會、快照來自正式角色、支援獎勵每日上限、play_start 一律覆寫 HELP6。合成資料庫，不碰正式資料。"""
import importlib.util, json, os, pathlib, sqlite3, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
checks = []
def ok(v, label):
    assert v, label
    checks.append(label)

with tempfile.TemporaryDirectory(prefix='ao-v246-party-') as tmp:
    os.environ['RANK_DB'] = str(pathlib.Path(tmp) / 'x.db'); os.environ['RANK_GAME_DIR'] = str(ROOT)
    spec = importlib.util.spec_from_file_location('rs246p', ROOT / 'tools/rank_server.py'); rs = importlib.util.module_from_spec(spec)
    sys.argv = ['rank_server.py']; spec.loader.exec_module(rs)
    c = sqlite3.connect(':memory:'); c.row_factory = sqlite3.Row
    for sc in (rs.SCHEMA, rs.SCHEMA2, rs.SCHEMA3, rs.SCHEMA4):
        c.executescript(sc)
    def acc(i, name, lv, job, adv=None):
        c.execute('INSERT INTO accounts(id,name,created) VALUES(?,?,0)', (i, name))
        c.execute('INSERT INTO chars(acc_id,S,ver,ep) VALUES(?,?,1,0)', (i, json.dumps({'lv': lv, 'cls': job, 'adv': adv})))
    acc(1, 'me', 40, 'swordsman'); acc(2, 'friend', 45, 'swordsman', 'knight'); acc(3, 'guildmate', 38, 'cleric', 'bishop'); acc(4, 'stranger', 60, 'mage'); acc(5, 'reqonly', 50, 'ranger')
    c.execute("INSERT INTO rel VALUES(1,2,'ok',0)"); c.execute("INSERT INTO rel VALUES(2,1,'ok',0)"); c.execute("INSERT INTO rel VALUES(1,5,'req',0)")
    c.execute("INSERT INTO guilds(id,name,leader,created) VALUES(7,'g',1,0)")
    c.execute("INSERT INTO gmembers(acc_id,gid,role) VALUES(1,7,'leader')"); c.execute("INSERT INTO gmembers(acc_id,gid,role) VALUES(3,7,'member')")
    L = rs.help_cands(c, 1); ids = sorted(x['id'] for x in L)
    ok(ids == [2, 3], 'candidates = friends + guild mates only (no strangers, no pending requests, not self)')
    f = next(x for x in L if x['id'] == 2); g = next(x for x in L if x['id'] == 3)
    ok(f['lv'] == 45 and f['cls'] == 'knight' and f['role'] == 'tank' and g['role'] == 'heal', 'snapshot uses server character: level, advanced job, role')
    snap = rs.help_snap(c, 1, 2); ok(snap == {'id': 2, 'n': 'friend', 'lv': 45, 'cls': 'knight', 'role': 'tank'}, 'help_snap returns server-owned snapshot')
    for bad in (4, 5, 1, '2', -1):
        try:
            rs.help_snap(c, 1, bad); ok(False, 'x')
        except AssertionError:
            raise
        except Exception:
            pass
    ok(True, 'stranger / pending / self / non-int helper rejected')
    c.execute("INSERT OR REPLACE INTO rel VALUES(2,1,'block',0)")
    ok(2 not in [x['id'] for x in rs.help_cands(c, 1)], 'blocked friend excluded')
    c.execute("INSERT OR REPLACE INTO rel VALUES(2,1,'ok',0)")
    ok(rs.help_reward(c, 1, snap, 1) is True and not rs.help_reward(c, 1, snap, 2), 'same borrower rewards a helper once per day')
    m = c.execute("SELECT * FROM mail WHERE acc_id=2 AND kind='help'").fetchall()
    ok(len(m) == 1 and m[0]['gold'] == 30 * 45, 'support reward mailed: 30 x helper level gold')
    for u in range(10, 10 + rs.HELP_DAY + 2):
        c.execute('INSERT INTO accounts(id,name,created) VALUES(?,?,0)', (u, 'u%d' % u)); rs.help_reward(c, u, snap, 3)
    ok(c.execute("SELECT COUNT(*) n FROM mail WHERE acc_id=2 AND kind='help'").fetchone()['n'] == rs.HELP_DAY, 'daily cap: 5 rewards per helper')
    src = (ROOT / 'tools/rank_server.py').read_text(encoding='utf8')
    ok("ui['HELP6'] = snap" in src and "act[0] == 'startDg'" in src, 'play_start always overwrites HELP6; only dungeons can borrow')
    ok("if k not in ('HELP6', 'COOP6')" in src, 'ticket-mode batch replay strips HELP6')
print(json.dumps({'status': 'PASS', 'checks': len(checks), 'assertions': checks}, ensure_ascii=False))
