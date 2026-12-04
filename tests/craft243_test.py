"""v24.3 製作等級／寶石素材區域：經伺服器結算的合法與偽造請求。
用法：python3 tests/craft243_test.py（CR_PORT 預設 8887）"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, urllib.request, http.client
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = int(os.environ.get('CR_PORT', '8887'))
tmp = tempfile.mkdtemp(); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp)
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": true, "daily": true, "guildfee": true, "market": true, "rank": true, "play": true}')
DBF = os.path.join(tmp, 'game.db')
P = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=dict(os.environ, RANK_PORT=str(PORT), RANK_GAME_DIR=ROOT, RANK_WORKERS='1'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
R = []
def ok(n, c, i=''):
    c = bool(c); R.append(c); print(('PASS ' if c else 'FAIL ') + n, str(i)[:240], flush=True)
NIP = [0]
def post(path, body, ip=None):
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=60)
    try:
        c.request('POST', path, json.dumps(body), {'Content-Type': 'application/json'}); r = c.getresponse(); return r.status, json.loads(r.read() or b'{}')
    finally: c.close()
def get(path):
    return json.loads(urllib.request.urlopen('http://127.0.0.1:%d%s' % (PORT, path), timeout=20).read())
def h36(j):
    h = 0; b = j.encode('utf-16-le')
    for i in range(0, len(b), 2): h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def code(n, lv):
    j = json.dumps({'name': n, 'lv': lv, 'v': 3}); return 'AO1.' + base64.b64encode(j.encode()).decode() + '.' + h36(j)
def q(s, a=()):
    c = sqlite3.connect(DBF); c.row_factory = sqlite3.Row
    try: return [dict(x) for x in c.execute(s, a).fetchall()]
    finally: c.close()
def dbw(s, a=()):
    c = sqlite3.connect(DBF); c.execute(s, a); c.commit(); c.close()
class U:
    def __init__(s, n, cls='swordsman'):
        s.n = n; s.tok = post('/api/acc/register', {'name': n, 'pw': 'secret1', 'data': code(n, 1)})[1]['token']; s.sid = 'sid_' + n
        post('/api/char/create', s.b(cname=n[:6], cls=cls, sex='m')); s.aid = q('SELECT id FROM accounts WHERE name=?', (n,))[0]['id']
    def b(s, **k): return dict({'name': s.n, 'token': s.tok, 'sid': s.sid}, **k)
    def st(s): return post('/api/char/state', s.b())[1]
    def fix(s, **kw):
        S = json.loads(q('SELECT S FROM chars WHERE acc_id=?', (s.aid,))[0]['S']); S.update(kw)
        dbw('UPDATE chars SET S=?, gold=?, lv=?, ver=ver+1 WHERE acc_id=?', (json.dumps(S, ensure_ascii=False), int(S.get('gold') or 0), int(S.get('lv') or 1), s.aid))
        dbw("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)", (s.aid, 0, 'fixture', 0, int(S.get('gold') or 0), 'test', 0))
    def sync(s, log, bid):
        st = s.st(); return post('/api/char/sync', s.b(base=st['ver'], ep=st['ep'], log=log, h='x', gv=st['gv'], bid=bid))
try:
    for _ in range(90):
        time.sleep(.5)
        try:
            if get('/api/config').get('sim'): break
        except Exception: pass
    A = U('crA')
    S0 = json.loads(A.st()['S']); k = [g for g in S0['gear'] if g['u'] == S0['eq']['main']][0]['k']
    SM = [['a', 'tab', 'town', 0, 0], ['a', 'fac', 'smith', 0, 0]]
    def items(): return json.loads(A.st()['S'])['items']
    def gear(): return json.loads(A.st()['S'])['gear']
    N = [0]
    def run(log):
        N[0] += 1; c, j = A.sync(log, 'cr243-%d' % N[0]); return c, j
    # 素材代號由遊戲資料決定：先給全部 MAT* 再看製作扣了哪一種
    def mats(S): return {i: n for i, n in S['items'].items() if i.startswith('MAT')}
    # 找出各區礦石／魔晶／獸材代號（MAT<區><種類>）：用 state 回傳的 info 不可靠，直接依命名規則 z2(z)+k
    import re
    js = open(os.path.join(ROOT, 'v6_gear.js'), encoding='utf8').read(); z2 = re.search(r"const z2=([^;]+);", js).group(1)
    pad = 2 if 'padStart(2' in z2 else 1; off = 1 if '+1' in z2 else 0
    mid = lambda z, t: 'MAT' + str(z + off).zfill(pad) + str(t)
    it = dict(S0.get('items') or {}); it.update({mid(0, 1): 20, mid(0, 3): 20, mid(0, 4): 20, mid(1, 1): 20, mid(1, 3): 20, mid(1, 4): 20})
    A.fix(lv=14, gold=50000, items=it, cleared={})
    g0 = len(gear()); i0 = items()
    c, j = run(SM + [['a', 'smTab', 'craft', 0, 0], ['x', 'craft6', k + '|10', 0, 0]])   # 3.0：每 5 級一階，Lv.14 的預設製作等級＝Lv.10
    G = gear(); i1 = items(); new = [g for g in G if g['lv'] == 10 and g['k'] == k]
    ok('Lv.14 預設 Lv.10（每 5 級一階）：伺服器製作成功，扣草原礦石 4、獸材 2', c == 200 and len(G) == g0 + 1 and new and i1[mid(0, 1)] == 16 and i1[mid(0, 4)] == 18 and i1[mid(1, 1)] == 20, (c, j.get('error'), (j.get('res') or {}).get('gate'), len(G) - g0, i1.get(mid(0, 1)), z2))
    A.fix(lv=15); c, j = run(SM + [['a', 'smTab', 'craft', 0, 0], ['x', 'craft6', k + '|15', 0, 0]]); i2 = items()   # 升到 Lv.15 才有下一階（Lv.15，森林素材）
    ok('Lv.15：製作 Lv.15，扣森林素材', c == 200 and len(gear()) == g0 + 2 and i2[mid(1, 1)] == 16 and i2[mid(1, 4)] == 18, (c, j.get('error'), i2.get(mid(1, 1))))
    A.fix(lv=14)
    for nm, v, pre in [('高於角色等級', k + '|15', []), ('Lv.100', k + '|100', []), ('未選該等級卻送出（畫面按鈕不符）', k + '|12', []), ('小數', k + '|10.5', [['a', 'smCl', '10', 0, 0]]), ('他職類型', 'STAFF|10', [['a', 'smCl', '10', 0, 0]]),
                       ('進階專屬武器', 'AXE|30', []), ('偽造等級選擇 smCl=99', k + '|99', [['a', 'smCl', '99', 0, 0]]), ('不存在類型', 'ZZZ|10', [])]:
        gb = len(gear()); ib = items(); gd = A.st()['gold']
        c, j = run(SM + [['a', 'smTab', 'craft', 0, 0]] + pre + [['x', 'craft6', v, 0, 0]])
        ok('偽造拒絕：' + nm, len(gear()) == gb and items() == ib and A.st()['gold'] == gd, (c, j.get('error'), (j.get('res') or {}).get('gate'), len(gear()) - gb))
    # 寶石
    gem = 'GEM01'; ib = items()
    c, j = run(SM + [['a', 'smTab', 'sock', 0, 0], ['a', 'smGz', '0', 0, 0], ['x', 'gemMake', gem + '|0', 0, 0]]); i3 = items()
    ok('寶石：草原素材製作（魔晶 3、礦石 2）', c == 200 and i3.get(gem, 0) == ib.get(gem, 0) + 1 and i3[mid(0, 3)] == ib[mid(0, 3)] - 3 and i3[mid(0, 1)] == ib[mid(0, 1)] - 2, (c, j.get('error'), (j.get('res') or {}).get('gate'), i3.get(gem)))
    for nm, v, pre in [('未解鎖區域（森林）', gem + '|1', [['a', 'smGz', '1', 0, 0]]), ('未解鎖區域直接送出', gem + '|1', []), ('舊制寶石', 'gem_w|0', []), ('非寶石道具', mid(0, 5) + '|0', []), ('區域 9', gem + '|9', [])]:
        ib = items(); c, j = run(SM + [['a', 'smTab', 'sock', 0, 0]] + pre + [['x', 'gemMake', v, 0, 0]])
        ok('寶石偽造拒絕：' + nm, items() == ib, (c, j.get('error'), (j.get('res') or {}).get('gate')))
    A.fix(cleared={'0': 1}); ib = items()
    c, j = run(SM + [['a', 'smTab', 'sock', 0, 0], ['a', 'smGz', '1', 0, 0], ['x', 'gemMake', gem + '|1', 0, 0]]); i4 = items()
    ok('寶石：通關草原後可用森林素材', c == 200 and i4.get(gem, 0) == ib.get(gem, 0) + 1 and i4[mid(1, 3)] == ib[mid(1, 3)] - 3, (c, j.get('error'), (j.get('res') or {}).get('gate')))
    ok('舊制寶石未生成', not any(x.startswith('gem_') for x in items()))
finally:
    P.terminate()
    try: P.wait(5)
    except Exception: P.kill()
    shutil.rmtree(tmp, ignore_errors=True)
print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
