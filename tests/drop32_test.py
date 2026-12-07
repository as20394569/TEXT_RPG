"""3.2.14 史詩／神話掉落公告：drop_announce 單元測試（拋棄式資料庫）。執行：python3 tests/drop32_test.py"""
import os, json, sys, shutil, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp(prefix='drop32_'); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp)
os.environ['RANK_DB'] = os.path.join(tmp, 'g.db'); os.environ['RANK_GAME_DIR'] = ROOT
sys.path.insert(0, tmp)
import rank_server as rs
def flags(**k):
    open(os.path.join(tmp, 'flags.json'), 'w').write(json.dumps(dict({'auth': True, 'chat': True}, **k)))
flags(); rs.init_db(); bad = 0
def ok(n, c, i=''):
    global bad
    print(('PASS ' if c else 'FAIL ') + n, '' if c else i); bad += 0 if c else 1
with rs.tx() as c:
    c.execute("INSERT INTO accounts(name,salt,hash,data,ts,created,tag,disp,lv) VALUES('x','s','h','',0,0,'AAAAA','阿威',20)")
    me = c.execute('SELECT * FROM accounts WHERE id=1').fetchone()
    S0 = {'uid': 10, 'gear': []}
    S1 = {'uid': 14, 'name': '阿威', 'gear': [{'u': 9, 'r': 5, 'k': 'RING', 'lv': 1, 'id': 'RING_001'}, {'u': 10, 'r': 3, 'k': 'SWORD', 'lv': 5, 'id': 'SWORD_005'},
          {'u': 11, 'r': 4, 'k': 'SWORD', 'lv': 5, 'id': 'SWORD_005'}, {'u': 12, 'r': 5, 'k': 'RING', 'lv': 5, 'id': 'RING_005', 'my': 'MY01'}, {'u': 13, 'r': 2}]}
    rs.drop_announce(c, me, S0, S1); rs.drop_announce(c, me, S0, S1)
    m = [json.loads(x['text'][6:]) for x in c.execute('SELECT text FROM messages').fetchall()]
    ok('只公告新的史詩／神話，每件一次', [x['g']['id'] for x in m] == ['SWORD_005', 'RING_005'] and all(x['name'] == '阿威' for x in m), m)
    ev = [json.loads(x['payload']) for x in c.execute("SELECT payload FROM events WHERE kind='chat' AND scope='world'").fetchall()]
    ok('世界頻道事件帶 sys 標記', len(ev) == 2 and all(e.get('sys') == 1 for e in ev), ev)
    ok('玩家訊息無法偽造公告（控制字元被移除）', rs.text_clean('\u0001drop:{}', 200) == 'drop:{}')
flags(chat=False)
with rs.tx() as c:
    me = c.execute('SELECT * FROM accounts WHERE id=1').fetchone()
    rs.drop_announce(c, me, {'uid': 20}, {'gear': [{'u': 30, 'r': 5, 'id': 'RING_005'}]})
    ok('聊天關閉時不公告', c.execute('SELECT COUNT(*) n FROM messages').fetchone()['n'] == 2)
shutil.rmtree(tmp, ignore_errors=True)
print('ALL PASS' if not bad else '%d FAIL' % bad); sys.exit(1 if bad else 0)
