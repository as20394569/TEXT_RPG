"""v24.4 伺服器安全盤點：舊合成工坊移除、偽造介面狀態、冒險中城鎮操作、重送、怪參數、背包已滿、舊存檔。
用法：python3 tests/sec244_test.py（SEC_PORT 預設 8973）"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, urllib.request, http.client
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = int(os.environ.get('SEC_PORT', '8973'))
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
    import re
    js = open(os.path.join(ROOT, 'v6_gear.js'), encoding='utf8').read(); z2 = re.search(r"const z2=([^;]+);", js).group(1)
    pad = 2 if 'padStart(2' in z2 else 1; off = 1 if '+1' in z2 else 0
    mid = lambda z, t: 'MAT' + str(z + off).zfill(pad) + str(t)
    SM = [['a', 'tab', 'town', 0, 0], ['a', 'fac', 'smith', 0, 0]]
    SH = [['a', 'tab', 'town', 0, 0], ['a', 'fac', 'shop', 0, 0]]
    N = [0]
    def mk(n, **kw):
        u = U(n); S0 = json.loads(u.st()['S']); it = dict(S0.get('items') or {})
        it.update({mid(0, t): 40 for t in range(1, 7)}); it.update({mid(1, t): 40 for t in range(1, 7)})
        it.update({'m_gel': 5, 'm_ore': 5, 'm_ice': 5, 'dust': 60})
        u.fix(**dict(dict(lv=14, gold=50000, items=it, cleared={}), **kw)); return u
    def S(u): return json.loads(u.st()['S'])
    def snap(u):
        s = S(u); return (s['gold'], json.dumps(s['items'], sort_keys=True), len(s['gear']), json.dumps((s.get('npc') or {}).get('wh'), sort_keys=True), json.dumps([(g['u'], g.get('p', 0)) for g in s['gear']]))
    def run(u, log, bid=None):
        N[0] += 1; return u.sync(log, bid or 'sx244-%d' % N[0])
    def info(c, j): return (c, j.get('error'), j.get('res'))
    def lvsel(u, lv):   # 先把製作等級選到 lv（已選中時按鈕停用會被閘門擋下，所以先按「目前等級」再按目標；失敗可忽略）
        run(u, SM + [['a', 'smTab', 'craft', 0, 0], ['a', 'smCl', '14', 0, 0]]); run(u, SM + [['a', 'smTab', 'craft', 0, 0], ['a', 'smCl', str(lv), 0, 0]])
    CR = SM + [['a', 'smTab', 'craft', 0, 0]]
    def same(u, nm, log, pre=None):
        b = snap(u); c, j = run(u, (pre or []) + log); ok(nm, snap(u) == b, info(c, j)); return c, j
    A = mk('sxA'); k = [g for g in S(A)['gear'] if g['u'] == S(A)['eq']['main']][0]['k']
    # ---- 1. 舊合成工坊：偽造開啟無入口頁面後操作 ----
    same(A, '舊合成：偽造 openM craft 後 x craft（原漏洞路徑）', [['a', 'openM', 'craft', 0, 0], ['x', 'craft', '0', 0, 0]])
    same(A, '舊合成：偽造 openM craft 後 x craft 強化石配方', [['a', 'openM', 'craft', 0, 0], ['x', 'craft', '2', 0, 0]])
    c, j = same(A, '舊合成：直接送 x craft', [['x', 'craft', '0', 0, 0]]); ok('　→ 整批拒絕（409 illegal）', c == 409, info(c, j))
    c, j = same(A, '舊合成：直接送 a craft', [['a', 'craft', '0', 0, 0]]); ok('　→ 整批拒絕（409 illegal）', c == 409, info(c, j))
    same(A, '舊合成：fac craft 後 x craft', [['a', 'tab', 'town', 0, 0], ['a', 'fac', 'craft', 0, 0], ['x', 'craft', '2', 0, 0]])
    same(A, '舊合成：pcOpen craft 後 a craft', [['a', 'pcOpen', 'craft', 0, 0], ['a', 'craft', '2', 0, 0]])
    same(A, '無入口頁面：openM lshop 後 x lbuy（無活動）', [['a', 'openM', 'lshop', 0, 0], ['x', 'lbuy', '0', 0, 0]])
    same(A, '不存在的動作 inscribe／kiln（城鎮中）', [['a', 'inscribe', '0', 0, 0]]); same(A, '城鎮中送 kiln', [['a', 'kiln', 'forge', 0, 0]]); same(A, '城鎮中送 bless', [['a', 'bless', 'atk', 0, 0]])
    for key in ('zzz', 'msg', 'craft', 'gear', 'pview', '__proto__', 'constructor'):
        c, j = run(A, [['a', 'openM', key, 0, 0]])
        c2, j2 = run(A, SH + [['a', 'shTab', 'item', 0, 0]])
        ok('偽造 openM %s 後角色仍可正常操作' % key, c2 == 200 and not (j2.get('res') or {}).get('err'), (info(c, j), info(c2, j2)))
    # ---- 2. 介面狀態 SMCL／SMGZ 怪值 ----
    for v in ('abc', '[object Object]', '1e308', '-5', 'NaN', '99999999999999999999', '10.5', '', 'Infinity', '0x10', '{"a":1}', '__proto__'):
        b = snap(A); c, j = run(A, SM + [['a', 'smTab', 'craft', 0, 0], ['a', 'smCl', v, 0, 0], ['a', 'smTab', 'sock', 0, 0], ['a', 'smGz', v, 0, 0], ['a', 'smTab', 'craft', 0, 0], ['x', 'craft6', k + '|' + v, 0, 0], ['a', 'smTab', 'sock', 0, 0], ['x', 'gemMake', 'GEM01|' + v, 0, 0]])
        ok('SMCL／SMGZ 怪值 %r：不拋錯、不放行' % v, snap(A) == b and not (j.get('res') or {}).get('err') and c in (200, 409), info(c, j))
    ui = json.loads(q('SELECT ui FROM chars WHERE acc_id=?', (A.aid,))[0]['ui'] or '{}')
    ok('怪值未寫入伺服器保存的介面狀態（SMCL／SMGZ 仍為預設）', ui.get('SMCL') is None and ui.get('SMGZ') is None, (ui.get('SMCL'), ui.get('SMGZ')))
    b = S(A); c, j = run(A, SM + [['a', 'smTab', 'craft', 0, 0], ['a', 'smCl', '1', 0, 0], ['x', 'craft6', k + '|1', 0, 0]]); a = S(A)
    ok('對照：怪值之後，按「最低」Lv.1 合法製作仍成功', c == 200 and len(a['gear']) == len(b['gear']) + 1 and a['items'][mid(0, 1)] == b['items'][mid(0, 1)] - 4, info(c, j))
    b = S(A); c, j = run(A, SM + [['a', 'smTab', 'sock', 0, 0], ['x', 'gemMake', 'GEM01|0', 0, 0]]); a = S(A)
    ok('對照：怪值之後，草原寶石合法製作仍成功', c == 200 and a['items'].get('GEM01', 0) == b['items'].get('GEM01', 0) + 1 and a['items'][mid(0, 3)] == b['items'][mid(0, 3)] - 3, info(c, j))
    # 伺服器保存的介面狀態被直接竄改成怪值（模擬資料異常；客戶端無法直接寫入這個欄位）
    for bad in ('abc', {'a': 1}, 1e300, -7, 'NaN', [1, 2], 10.7, True):
        ui = json.loads(q('SELECT ui FROM chars WHERE acc_id=?', (A.aid,))[0]['ui'] or '{}'); ui.update(SMCL=bad, SMGZ=bad, MODAL={'k': 'smith'}, SMTAB='craft'); dbw('UPDATE chars SET ui=? WHERE acc_id=?', (json.dumps(ui), A.aid))
        b = snap(A); c, j = run(A, [['a', 'smTab', 'sock', 0, 0], ['a', 'smTab', 'craft', 0, 0], ['x', 'craft6', k + '|99', 0, 0], ['x', 'craft6', k + '|' + str(bad), 0, 0], ['a', 'smTab', 'sock', 0, 0], ['x', 'gemMake', 'GEM01|5', 0, 0]])
        ok('保存的 SMCL／SMGZ=%r：重播不拋錯、不放行非法製作' % (bad,), snap(A) == b and not (j.get('res') or {}).get('err'), info(c, j))
        c, j = run(A, [['a', 'smTab', 'craft', 0, 0], ['a', 'smTab', 'sock', 0, 0], ['a', 'closeM', None, 0, 0]]); ok('　→ 頁面仍可渲染與操作', c == 200 and not (j.get('res') or {}).get('err') and not (j.get('res') or {}).get('bad'), info(c, j))
    ui = json.loads(q('SELECT ui FROM chars WHERE acc_id=?', (A.aid,))[0]['ui'] or '{}'); ui.update(SMCL=None, SMGZ=None, MODAL=None); dbw('UPDATE chars SET ui=? WHERE acc_id=?', (json.dumps(ui), A.aid))
    # worker 共用：A 選了 Lv.5 之後建立的新角色／缺欄位的舊角色不可沿用 A 的介面狀態（3.0 每 5 級一階：Lv.14 預設 Lv.10）
    c, j = run(A, SM + [['a', 'smTab', 'craft', 0, 0], ['a', 'smCl', '5', 0, 0], ['a', 'smTab', 'sock', 0, 0], ['a', 'smGz', '0', 0, 0]])
    L = mk('sxL'); ui = json.loads(q('SELECT ui FROM chars WHERE acc_id=?', (L.aid,))[0]['ui'] or '{}')
    ok('新角色的介面狀態不沿用上一個帳號（SMCL／SMGZ／SMTAB 為預設）', c == 200 and ui.get('SMCL') is None and ui.get('SMGZ') is None and ui.get('SMTAB') == 'enh', (c, ui.get('SMCL'), ui.get('SMGZ'), ui.get('SMTAB')))
    run(A, SM + [['a', 'smTab', 'craft', 0, 0]]); dbw("UPDATE chars SET ui='{}' WHERE acc_id=?", (L.aid,)); kl = [g for g in S(L)['gear'] if g['u'] == S(L)['eq']['main']][0]['k']
    b = S(L); c, j = run(L, SM + [['a', 'smTab', 'craft', 0, 0], ['x', 'craft6', kl + '|10', 0, 0]]); a = S(L)
    ok('缺欄位的舊介面狀態：以預設值重播（Lv.14 預設 Lv.10 製作成功，未沿用他人的 Lv.5）', c == 200 and len(a['gear']) == len(b['gear']) + 1, info(c, j))
    # ---- 3. 同一 bid 重送不重複結算 ----
    mu = S(A)['eq']['main']
    for nm, log in [('enh', SM + [['a', 'smTab', 'enh', 0, 0], ['a', 'smSel', str(mu), 0, 0], ['x', 'enh', str(mu), 0, 0]]),
                    ('gemMake', SM + [['a', 'smTab', 'sock', 0, 0], ['a', 'smGz', '0', 0, 0], ['x', 'gemMake', 'GEM02|0', 0, 0]]),
                    ('craft6', CR + [['x', 'craft6', k + '|10', 0, 0]])]:
        if nm == 'craft6': lvsel(A, 10)
        b0 = snap(A); st0 = A.st(); body = A.b(base=st0['ver'], ep=st0['ep'], log=log, h='x', gv=st0['gv'], bid='dup-' + nm)
        c1, j1 = post('/api/char/sync', body); b1 = snap(A); v1 = A.st()['ver']
        c2, j2 = post('/api/char/sync', body); b2 = snap(A); v2 = A.st()['ver']
        st1 = A.st(); c3, j3 = post('/api/char/sync', A.b(base=st1['ver'], ep=st1['ep'], log=log[-1:], h='x', gv=st1['gv'], bid='dup-' + nm)); b3 = snap(A)
        ok('重送 %s：第一次有結算' % nm, c1 == 200 and b1 != b0, info(c1, j1))
        ok('重送 %s：同 bid 同內容不重複結算' % nm, b2 == b1 and v2 == v1, info(c2, j2))
        ok('重送 %s：同 bid 換新版本號仍不重複結算' % nm, b3 == b1, info(c3, j3))
    # ---- 4. 負數／小數／超長字串參數 ----
    LONG = 'A' * 70; XL = 'B' * 5000
    cases = []
    for bad in ('-1', '0', '1.5', '1e3', '100', '999999999', 'NaN', LONG, XL, '-0', ' 1', '0x1'):
        cases.append(('buyN8 數量 %s' % bad[:12], SH + [['a', 'shTab', 'item', 0, 0]], ['a', 'buyN8', 'IT011|' + bad, 0, 0]))
        cases.append(('gemMake 區域 %s' % (bad if bad != '0' else '00')[:12], SM + [['a', 'smTab', 'sock', 0, 0]], ['x', 'gemMake', 'GEM01|' + (bad if bad != '0' else '00'), 0, 0]))
        cases.append(('craft6 等級 %s' % bad[:12], SM + [['a', 'smTab', 'craft', 0, 0]], ['x', 'craft6', k + '|' + bad, 0, 0]))
    for bad in ('IT011|-1', mid(0, 1) + '|-5', LONG, XL, '-1', '1.5', 'm_gel|-3', 'constructor', '__proto__', 'toString|all'):
        cases.append(('sellItem %s' % bad[:14], SH + [['a', 'shTab', 'sell', 0, 0]], ['a', 'sellItem', bad, 0, 0]))
        cases.append(('shopSellItem %s' % bad[:14], SH + [['a', 'shTab', 'sell', 0, 0]], ['a', 'shopSellItem', bad, 0, 0]))
        cases.append(('whItem8 %s' % bad[:14], SH + [['a', 'shTab', 'wh', 0, 0]], ['a', 'whItem8', bad, 0, 0]))
    for bad in (mid(0, 1) + '|in|x', mid(0, 1) + '|-1', mid(0, 1) + '|out', mid(0, 1) + '|1.5', 'IT011|in', mid(5, 1) + '|in'):
        cases.append(('whItem8 %s' % bad[:16], SH + [['a', 'shTab', 'wh', 0, 0]], ['a', 'whItem8', bad, 0, 0]))
    for v in (-1, 1.5, 10 ** 12):
        cases.append(('buyN8 值為數字 %r' % v, SH + [['a', 'shTab', 'item', 0, 0]], ['a', 'buyN8', v, 0, 0])); cases.append(('craft6 值為數字 %r' % v, SM + [['a', 'smTab', 'craft', 0, 0]], ['x', 'craft6', v, 0, 0]))
    for v in ([1, 2], {'a': 1}, True):
        cases.append(('gemMake 值為 %s' % type(v).__name__, SM + [['a', 'smTab', 'sock', 0, 0]], ['x', 'gemMake', v, 0, 0]))
    PU = [mk('sxP%d' % i) for i in range(3)]   # 同步頻率上限 120 次／分：分散到多個帳號
    for i, (nm, pre, e) in enumerate(cases):
        same(PU[i // 40], '怪參數拒絕：' + nm, [e if 'craft6' not in nm else [e[0], e[1], e[2] if not isinstance(e[2], str) else e[2], 0, 0]], pre)
    A = mk('sxQ')
    b = S(A); c, j = run(A, SH + [['a', 'shTab', 'item', 0, 0], ['a', 'buyN8', 'IT011|1', 0, 0]]); a = S(A)
    ok('對照：合法 buyN8 IT011×1 成功', c == 200 and a['items'].get('IT011', 0) == b['items'].get('IT011', 0) + 1 and a['gold'] < b['gold'], info(c, j))
    b = S(A); c, j = run(A, SH + [['a', 'shTab', 'sell', 0, 0], ['a', 'shopSellItem', 'm_gel', 0, 0]]); a = S(A)
    ok('對照：舊素材 m_gel 仍可出售（+8 G）', c == 200 and a['items'].get('m_gel', 0) == 4 and a['gold'] == b['gold'] + 8, info(c, j))
    b = S(A); c, j = run(A, SH + [['a', 'shTab', 'wh', 0, 0], ['a', 'whItem8', mid(0, 2) + '|in', 0, 0]]); a = S(A)
    ok('對照：合法 whItem8 存入素材', c == 200 and mid(0, 2) not in a['items'] and ((a.get('npc') or {}).get('wh') or {}).get('i', {}).get(mid(0, 2)) == 40, info(c, j))
    # ---- 5. 背包已滿 craft6 不扣資源 ----
    Bf = mk('sxB'); s = S(Bf); kb = [g for g in s['gear'] if g['u'] == s['eq']['main']][0]['k']
    lvsel(Bf, 10); c, j = run(Bf, CR + [['x', 'craft6', kb + '|10', 0, 0]] * 6)
    n = len(S(Bf)['gear']); tries = 0
    while n < 100 and tries < 40:
        Bf.fix(gold=500000, items=dict(S(Bf)['items'], **{mid(0, 1): 400, mid(0, 4): 400})); tries += 1
        c, j = run(Bf, CR + [['x', 'craft6', kb + '|10', 0, 0]] * min(18, 100 - n)); n = len(S(Bf)['gear'])
    ok('前置：以合法製作把背包補到 100 件', n == 100, (n, info(c, j)))
    c, j = same(Bf, '背包已滿：craft6 不扣素材與金幣、不產生裝備', [['x', 'craft6', kb + '|10', 0, 0]], CR)
    ok('　→ 被閘門拒絕或製作函式拒絕（409 或 200 無變化）', c in (200, 409), info(c, j))
    # ---- 6. 舊存檔（缺 S.npc 與新欄位）----
    Cc = mk('sxC'); s = S(Cc)
    for f in ('npc', 'sup7', 'bagf', 'fort', 'lbuy', 'ord', 'food'): s.pop(f, None)
    Cc.fix(**{f: None for f in ()}); dbw('UPDATE chars SET S=? WHERE acc_id=?', (json.dumps(s, ensure_ascii=False), Cc.aid))
    ok('舊存檔前置：S.npc 已移除', 'npc' not in S(Cc), list(S(Cc).keys())[:40])
    kc = [g for g in s['gear'] if g['u'] == s['eq']['main']][0]['k']
    PAGES = [('smith', 'smTab', ['enh', 'reforge', 'refine', 'sock', 'craft', 'dis', 'order']), ('shop', 'shTab', ['mat', 'item', 'weapon', 'armor', 'sell', 'wh', 'supply']), ('inn', 'inTab', ['cook', 'rest', 'intel']),
             ('temple', 'tpTab', ['adv', 'reset', 'skill', 'trial8', 'dummy']), ('altar', 'alTab', ['fort', 'rare', 'drop', 'src', 'event']), ('guild', None, [])]
    for fac, tabA, tabs in PAGES:
        log = [['a', 'tab', 'town', 0, 0], ['a', 'fac', fac, 0, 0]] + [['a', tabA, t, 0, 0] for t in tabs]
        c, j = run(Cc, log); ok('舊存檔：%s 各分頁可開啟、無錯誤' % fac, c == 200 and not (j.get('res') or {}).get('err') and not (j.get('res') or {}).get('bad'), info(c, j))
    b = S(Cc); c, j = run(Cc, SH + [['a', 'shTab', 'item', 0, 0], ['a', 'buyN8', 'IT011|1', 0, 0]]); a = S(Cc); ok('舊存檔：商店購買', c == 200 and a['gold'] < b['gold'], info(c, j))
    b = S(Cc); c, j = run(Cc, SH + [['a', 'shTab', 'wh', 0, 0], ['a', 'whItem8', mid(0, 2) + '|in', 0, 0]]); a = S(Cc); ok('舊存檔：倉庫存入', c == 200 and mid(0, 2) not in a['items'], info(c, j))
    lvsel(Cc, 10); b = S(Cc); c, j = run(Cc, CR + [['x', 'craft6', kc + '|10', 0, 0]]); a = S(Cc); ok('舊存檔：鐵匠製作', c == 200 and len(a['gear']) == len(b['gear']) + 1, info(c, j))
    b = S(Cc); c, j = run(Cc, SM + [['a', 'smTab', 'sock', 0, 0], ['a', 'smGz', '0', 0, 0], ['x', 'gemMake', 'GEM01|0', 0, 0]]); a = S(Cc); ok('舊存檔：寶石製作', c == 200 and a['items'].get('GEM01', 0) == b['items'].get('GEM01', 0) + 1, info(c, j))
    c, j = run(Cc, [['a', 'tab', 'town', 0, 0], ['a', 'fac', 'altar', 0, 0], ['a', 'alTab', 'fort', 0, 0], ['x', 'fortune', None, 0, 0]]); ok('舊存檔：星象台占卜', c == 200 and not (j.get('res') or {}).get('err'), info(c, j))
    ok('舊存檔：操作後 S.npc 已自動建立', isinstance(S(Cc).get('npc'), dict), type(S(Cc).get('npc')).__name__)
    # ---- 7. 冒險中送城鎮經濟操作 ----
    D = mk('sxD'); kd = [g for g in S(D)['gear'] if g['u'] == S(D)['eq']['main']][0]['k']; run(D, [['a', 'tab', 'adv', 0, 0]]); b0 = snap(D); st = D.st()
    c, s0 = post('/api/play/start', D.b(base=st['ver'], act=['startRun', '0', 0])); runid = s0.get('run'); ok('冒險前置：開始探索', c == 200 and runid, (c, s0.get('error'), s0.get('res'), s0.get('run')))
    kk = 0
    def step(acts, want=0):
        global_k = q('SELECT k FROM play_runs WHERE acc_id=?', (D.aid,)); k1 = (global_k[0]['k'] if global_k else 0) + 1
        return post('/api/play/step', D.b(run=runid, k=k1, acts=acts, want=want))
    for a_ in (['craft6', kd + '|10', 0], ['gemMake', 'GEM01|0', 0], ['enh', str(S(D)['eq']['main']), 0], ['cook8', 'R1', 0], ['dis', '1', 0]):
        c, j = step([a_]); ok('冒險中：伺服器擲骰操作 %s 被拒（400 bad action）' % a_[0], c == 400, (c, j.get('error')))
    def wh0(x): x = list(x); x[3] = 'null' if x[3] in ('null', '{"g": [], "i": {}}') else x[3]; return tuple(x)
    for nm, acts in [('craft（已移除）', [['craft', '0', 0]]), ('buyN8 未切分頁', [['openM', 'shop', 0], ['buyN8', 'IT011|1', 0]]),
                     ('buyN8 道具（先切到道具分頁）', [['openM', 'shop', 0], ['shTab', 'item', 0], ['buyN8', 'IT011|1', 0]]),
                     ('buyN8 素材', [['openM', 'shop', 0], ['shTab', 'mat', 0], ['buyN8', mid(0, 1) + '|1', 0]]),
                     ('shopSellItem 舊素材', [['openM', 'shop', 0], ['shTab', 'sell', 0], ['shopSellItem', 'm_ore', 0]]),
                     ('shopSellItem 全部', [['openM', 'shop', 0], ['shTab', 'sell', 0], ['shopSellItem', mid(0, 1) + '|all', 0]]),
                     ('shopSellAll', [['openM', 'shop', 0], ['shTab', 'sell', 0], ['shopSellAll', '1', 0, [1]]]),
                     ('whItem8 存入', [['openM', 'shop', 0], ['shTab', 'wh', 0], ['whItem8', mid(0, 1) + '|in', 0]]),
                     ('buySp8', [['openM', 'shop', 0], ['shTab', 'item', 0], ['buySp8', '0', 0]]),
                     ('sellItem', [['openM', 'shop', 0], ['sellItem', 'm_ice', 0]]),
                     ('templeReset', [['openM', 'temple', 0], ['tpTab', 'reset', 0], ['templeReset', 'attr', 0, [1]]]),
                     ('rest', [['openM', 'inn', 0], ['inTab', 'rest', 0], ['rest', None, 0]]),
                     ('smTab+sockIn', [['openM', 'smith', 0], ['smTab', 'sock', 0], ['sockIn', str(S(D)['eq']['main']) + '|GEM01', 0]])]:
        c, j = step(acts); res = (j.get('chunk') or {}).get('res') or {}; c2, ps = post('/api/play/state', D.b())
        ok('冒險中：%s 無效果（閘門或操作本身拒絕）' % nm, c in (200, 400, 409) and not j.get('replay') and not res.get('err'), (c, j.get('error'), res, (j.get('chunk') or {}).get('end')))
    step([['closeM', None, 0]]); e1 = []
    for acts in ([['retreatAsk', None, 0, [1]]], [['retreat', None, 0, [1]]], [['goHome', None, 0, [1]]], [['retreat', None, 0]], [['goHome', None, 0]]):
        if not q('SELECT 1 FROM play_runs WHERE acc_id=?', (D.aid,)): break
        c, j = step(acts, 2000); e1.append((acts[0][0], c, j.get('error'), (j.get('chunk') or {}).get('end')))
    done = not q('SELECT 1 FROM play_runs WHERE acc_id=?', (D.aid,)); b1 = snap(D)
    ok('冒險結束後：金幣、道具、倉庫、裝備與出發前相同（未戰鬥撤退）', done and wh0(b1) == wh0(b0), (done, e1, c, j.get('error'), b0[0], b1[0], b0[1] == b1[1], b0[2], b1[2]))
finally:
    P.terminate()
    try: P.wait(5)
    except Exception: P.kill()
    shutil.rmtree(tmp, ignore_errors=True)
print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
