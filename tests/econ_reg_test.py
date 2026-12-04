"""經濟回歸（API）：每日獎勵、交易所、信箱、公會費、排行榜，及伺服器權威探索進行中的封鎖。
用法：python3 tests/econ_reg_test.py（ECON_PORT 預設 8881）"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, urllib.request, http.client
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = int(os.environ.get('ECON_PORT', '8881'))
tmp = tempfile.mkdtemp(); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp)
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": true, "daily": true, "guildfee": true, "market": true, "rank": true, "play": true}')
DBF = os.path.join(tmp, 'game.db')
P = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=dict(os.environ, RANK_PORT=str(PORT), RANK_GAME_DIR=ROOT, RANK_WORKERS='1'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
R = []
def ok(n, c, i=''):
    c = bool(c); R.append(c); print(('PASS ' if c else 'FAIL ') + n, str(i)[:240], flush=True)
NIP = [0]
_GV303 = None
def _gv303(path, body, port=None):
    """v24.5 起 play/start 必須帶遊戲版本 gv（伺服器 426 game version）；舊測試沒帶，這裡從 /api/config 取一次補上"""
    global _GV303
    if not str(path).endswith('/play/start') or not isinstance(body, dict) or 'gv' in body:
        return body
    if _GV303 is None:
        import json as _j, urllib.request as _u
        _GV303 = _j.loads(_u.urlopen('http://127.0.0.1:%s/api/config' % (port or PORT), timeout=30).read()).get('gv') or ''
    return dict(body, gv=_GV303)
def post(path, body, ip=None):
    body = _gv303(path, body)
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
    A = U('econA'); B = U('econB', 'mage')
    # 每日
    st = A.st(); c1, j1 = post('/api/daily/claim', A.b(base=st['ver'])); st2 = A.st(); c2, j2 = post('/api/daily/claim', A.b(base=st2['ver']))
    ok('每日獎勵：伺服器發放一次', c1 == 200 and st2['gold'] - st['gold'] == j1.get('reward'), (c1, st['gold'], st2['gold'], j1.get('reward')))
    ok('每日獎勵：同日重複領取拒絕', c2 == 409 and j2.get('error') == 'claimed', (c2, j2.get('error')))
    # 交易所（v24 冒險者交易所：/api/market/*，託管＋待領取；完整測試在 tests/market24_test.py）
    B.fix(lv=20, gold=100); A.fix(lv=20, gold=500)
    mk = lambda x, api, **k: post('/api/market/' + api, x.b(base=x.st()['ver'], rid='econ-%s-%d' % (api, len(R)), **k))
    SB = json.loads(B.st()['S']); sl = [k for k, v in SB['eq'].items() if v][0]; ueq = SB['eq'][sl]
    c, j = mk(B, 'sell', kind='gear', u=ueq, unit=60); ok('穿戴中的裝備不能上架', c == 409 and j.get('error') == 'equipped', (c, j.get('error')))
    eq = dict(SB['eq']); eq[sl] = None; B.fix(eq=eq); c, j = 200, {}          # 測試資料：直接卸下（交易所驗證的是上架／購買，不是卸裝操作）
    SB = json.loads(B.st()['S']); free = [g for g in SB['gear'] if g['u'] not in set(v for v in SB['eq'].values() if v)]
    ok('測試資料：有可上架的裝備', c == 200 and free, (c, j.get('error'), len(free)))
    u = free[0]['u']; gb0 = B.st()['gold']; c, j = mk(B, 'sell', kind='gear', u=u, unit=60)
    lst = q("SELECT * FROM mk_listings WHERE seller=? AND state='open'", (B.aid,))
    ok('上架：裝備移至交易所託管（扣上架費 1）', c == 200 and len(lst) == 1 and all(g['u'] != u for g in json.loads(B.st()['S'])['gear']) and B.st()['gold'] == gb0 - 1
       and q('SELECT state FROM items WHERE gid=?', (lst[0]['gid'],))[0]['state'] == 'market', (c, j.get('error')))
    sta = A.st(); c, j = mk(A, 'buy', id=lst[0]['id'], total=60, ver=1); sta2 = A.st()
    cc, jc = mk(A, 'claim', ids='all'); sta3 = A.st()
    own = q('SELECT acc_id,state FROM items WHERE gid=?', (lst[0]['gid'],))
    ok('購買：扣款 60、領取後裝備歸買家', c == 200 and cc == 200 and sta2['gold'] == sta['gold'] - 60 and sta3['gold'] == sta2['gold'] and own and own[0]['acc_id'] == A.aid and own[0]['state'] == 'own', (c, j.get('error'), cc, jc.get('error'), sta['gold'], sta2['gold'], own))
    c2, j2 = mk(A, 'buy', id=lst[0]['id'], total=60, ver=1); ok('重複購買拒絕且不再扣款', c2 == 409 and j2.get('error') == 'sold out' and A.st()['gold'] == sta3['gold'], (c2, j2.get('error')))
    g0 = B.st()['gold']; c, j = mk(B, 'claim', ids='all'); g1 = B.st()['gold']
    ok('待領取領取貨款（扣 5% 成交稅）', c == 200 and g1 == g0 + 57, (c, g0, g1))
    c, j = mk(B, 'claim', ids='all'); ok('重複領取不再入帳', c == 404 and B.st()['gold'] == g1, (c, j.get('error')))
    stb = B.st(); c, j = post('/api/mail/claim', B.b(base=stb['ver'])); ok('舊信箱領取端點仍在、不會憑空入帳', c != 500 and B.st()['gold'] == g1, (c, j.get('error')))
    # 公會費
    B.fix(lv=20, gold=1000); stb = B.st(); c, j = post('/api/guild/create', B.b(gname='霧之盾', base=stb['ver'])); ok('公會費：金幣不足拒絕', c == 409 and j.get('error') == 'not enough gold', (c, j.get('error')))
    B.fix(gold=5000); stb = B.st(); c, j = post('/api/guild/create', B.b(gname='霧之盾', base=stb['ver'])); ok('公會費：扣 3000 並建立', c == 200 and (j.get('char') or {}).get('gold') == 2000, (c, j.get('error'), (j.get('char') or {}).get('gold')))
    # 排行榜
    c, j = post('/api/submit', {'acc': A.n, 'token': A.tok, 'power': 999999}); top = get('/api/top?n=10')
    ok('排行榜：拒絕客戶端上傳、只列伺服器權威角色', c == 403 and all(x.get('auth') for x in top), (c, [(x.get('name'), x.get('power')) for x in top][:3]))
    # 探索進行中：經濟操作全部封鎖
    C = U('econC'); C.sync([['a', 'tab', 'adv', 0, 0]], 'c-adv'); stc = C.st()
    c, j = post('/api/play/start', C.b(base=stc['ver'], act=['startRun', '0', 0])); ok('開始伺服器權威探索', c == 200 and j.get('run'), (c, j.get('error')))
    C.fix(gold=5000, lv=20)
    stc = C.st(); res = {}
    for path, body in [('/api/daily/claim', {}), ('/api/mail/claim', {}), ('/api/guild/create', {'gname': '探索公會'}), ('/api/market/buy', {'id': 1, 'total': 60, 'ver': 1, 'rid': 'econ-run-buy'})]:
        cc, jj = post(path, C.b(base=stc['ver'], **body)); res[path] = (cc, jj.get('error'))
    ok('探索中：每日／信箱／公會費／交易所購買皆拒絕', all(v[0] != 200 for v in res.values()) and res['/api/daily/claim'][1] == 'in run' and res['/api/guild/create'][1] == 'in run' and res['/api/market/buy'] == (409, 'in run') and C.st()['gold'] == stc['gold'], res)
    print('%d/%d' % (sum(R), len(R)))
finally:
    P.terminate(); shutil.rmtree(tmp, ignore_errors=True)
