"""v24.4 蜜可：製藥／商店區域／每日特殊商品——經伺服器結算的合法與偽造請求。
用法：python3 tests/shop244_test.py（SH_PORT 預設 8961）"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, urllib.request, http.client
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = int(os.environ.get('SH_PORT', '8961'))
tmp = tempfile.mkdtemp(); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp)
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": true, "daily": true, "guildfee": true, "market": true, "rank": true, "play": true}')
DBF = os.path.join(tmp, 'game.db')
SRV = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=dict(os.environ, RANK_PORT=str(PORT), RANK_GAME_DIR=ROOT, RANK_WORKERS='1'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
    mid = lambda z, t: 'MAT%02d%d' % (z + 1, t); cid = lambda z, t: 'IT%02d%d' % (z + 1, t)
    js = open(os.path.join(ROOT, 'npc8.js'), encoding='utf8').read(); import re
    FEE = json.loads(re.search(r"fee:(\[\[.*?\]\])\}", js, re.S).group(1)); OUT = json.loads(re.search(r"brew:\{batch:\[1,5,10\],out:(\[[^\]]*\])", js).group(1))
    GEMP = int(re.search(r"gemPrice:(\d+)", js).group(1))
    V6 = json.loads(open(os.path.join(ROOT, 'v6data.js'), encoding='utf8').read().split('const V6=', 1)[1].strip().rstrip(';'))
    # v24.6 生活職業：製藥等級每級減少製作費 1%（brewInfo8）；這幾項只驗原價扣款，所以把生活職業經驗歸零
    NOLIFE = {}
    A = U('shA')
    S0 = json.loads(A.st()['S']); k = [g for g in S0['gear'] if g['u'] == S0['eq']['main']][0]['k']
    def fresh(n):   # 每段換新帳號：同步頻率上限是每帳號 120 次／60 秒
        global A
        A = U(n)
    SH = [['a', 'tab', 'town', 0, 0], ['a', 'fac', 'shop', 0, 0]]
    def tab(t, z=None): return SH + [['a', 'shTab', t, 0, 0]] + ([['a', 'shZone8', str(z), 0, 0]] if z is not None else [])
    def SV(u=None): return json.loads((u or A).st()['S'])
    CL = [['a', 'closeM', None, 0, 0]]
    def snap(u=None):
        s = SV(u); return json.dumps([s['gold'], s['items'], sorted(g['u'] for g in s['gear']), (s.get('npc') or {}).get('sp')], sort_keys=True)
    N = [0]
    def run(log, u=None):
        N[0] += 1; return (u or A).sync(log, 'sh244-%d' % N[0])
    def why(c, j): return (c, j.get('error'), (j.get('res') or {}).get('gate'), (j.get('res') or {}).get('bad'))
    def mats(n=40): return {mid(z, t): n for z in range(10) for t in (1, 2, 3, 4)}
    ok('伺服器畫面有 SHZ8（AUTH_UIV）與 brew8（AUTH_TOWNECO）', "'SHZ8'" in open(os.path.join(ROOT, 'auth10.js'), encoding='utf8').read() and '|brew8|' in open(os.path.join(ROOT, 'auth10.js'), encoding='utf8').read())

    # ================= 製藥 =================
    A.fix(lv=14, gold=50000, items=mats(), cleared={'0': 1})
    c, j = run(tab('brew') + [['a', 'brew8', cid(1, 1) + '|1', 0, 0]]); s = SV()
    ok('製藥：預設最高已解鎖區（森林）生命藥 ×1：草藥 -2、製作費、得 %d 瓶' % OUT[1], c == 200 and s['items'][mid(1, 2)] == 38 and s['items'].get(cid(1, 1)) == OUT[1] and s['gold'] == 50000 - FEE[1][0], why(c, j))
    c, j = run(tab('brew', 0) + [['a', 'brew8', cid(0, 3) + '|5', 0, 0]]); s = SV()
    ok('製藥：改選草原，淨化劑 ×5：草藥 -10、魔晶 -5', c == 200 and s['items'][mid(0, 2)] == 30 and s['items'][mid(0, 3)] == 35 and s['items'].get(cid(0, 3)) == 5 * OUT[0] and s['gold'] == 50000 - FEE[1][0] - 5 * FEE[0][2], why(c, j))
    c, j = run(tab('brew', 1) + [['a', 'brew8', cid(1, 4) + '|10', 0, 0], ['a', 'brew8', cid(1, 2) + '|1', 0, 0]]); s = SV()
    ok('製藥：守護藥 ×10＋魔力藥 ×1（同一批）', c == 200 and s['items'][mid(1, 4)] == 30 and s['items'][mid(1, 2)] == 38 - 10 - 1 and s['items'][mid(1, 3)] == 39 and s['items'].get(cid(1, 4)) == 10 * OUT[1] and s['items'].get(cid(1, 2)) == OUT[1], why(c, j))
    for nm, pre, v, kind in [('畫面選的是森林卻送草原配方', tab('brew', 1), cid(0, 1) + '|1', 'a'), ('未解鎖區域（峽谷）直接送出', tab('brew'), cid(2, 1) + '|1', 'a'), ('先偽造選區 shZone8=2 再送', tab('brew', 2), cid(2, 1) + '|1', 'a'), ('區域 9', tab('brew', 9), cid(9, 4) + '|10', 'a'),
                             ('不存在 ID', tab('brew'), 'IT999|1', 'a'), ('不存在種類 5', tab('brew'), 'IT025|1', 'a'), ('負數', tab('brew'), cid(1, 1) + '|-1', 'a'), ('零', tab('brew'), cid(1, 1) + '|0', 'a'), ('小數', tab('brew'), cid(1, 1) + '|1.5', 'a'),
                             ('非批次數量 2', tab('brew'), cid(1, 1) + '|2', 'a'), ('超大數量', tab('brew'), cid(1, 1) + '|999999999', 'a'), ('科學記號 1e1', tab('brew'), cid(1, 1) + '|1e1', 'a'), ('沒有數量', tab('brew'), cid(1, 1), 'a'), ('寶石', tab('brew'), 'GEM01|1', 'a'),
                             ('素材當成品', tab('brew'), mid(1, 2) + '|1', 'a'), ('沒開商店就送', [['a', 'tab', 'town', 0, 0]] + CL, cid(1, 1) + '|1', 'a'), ('在別的分頁（道具）送製藥', tab('item'), cid(1, 1) + '|1', 'a'), ('走伺服器擲骰通道', tab('brew'), cid(1, 1) + '|1', 'x'), ('數值型參數', tab('brew'), 5, 'a')]:
        s0 = snap(); c, j = run(pre + [[kind, 'brew8', v, 0, 0]]); ok('製藥偽造拒絕：' + nm, snap() == s0 and c != 200, why(c, j))
    it = mats(); it[mid(1, 2)] = 1; A.fix(items=it, gold=50000); s0 = snap(); c, j = run(tab('brew') + [['a', 'brew8', cid(1, 1) + '|1', 0, 0]]); ok('素材不足：拒絕、不扣任何東西', snap() == s0 and c != 200, why(c, j))
    it = mats(); it[mid(1, 2)] = 9; A.fix(items=it, gold=50000); s0 = snap(); c, j = run(tab('brew') + [['a', 'brew8', cid(1, 1) + '|5', 0, 0]]); ok('批次 ×5 素材只夠 4 次：整批拒絕（不會做 4 次）', snap() == s0 and c != 200, why(c, j))
    it = mats(); it[mid(1, 3)] = 0; A.fix(items=it, gold=50000); s0 = snap(); c, j = run(tab('brew') + [['a', 'brew8', cid(1, 3) + '|1', 0, 0]]); ok('第二種素材（魔晶）不足：草藥與金幣都不扣', snap() == s0 and c != 200, why(c, j))
    A.fix(items=mats(), gold=FEE[1][0] - 1, life=NOLIFE); s0 = snap(); c, j = run(tab('brew') + [['a', 'brew8', cid(1, 1) + '|1', 0, 0]]); ok('金幣不足：素材、金幣都不扣、沒有成品（無效動作只提示，不整批拒絕）', snap() == s0, why(c, j))
    A.fix(items=mats(), gold=FEE[1][0], life=NOLIFE); c, j = run(tab('brew') + [['a', 'brew8', cid(1, 1) + '|1', 0, 0]]); s = SV(); ok('金幣剛好：成功、金幣歸 0', c == 200 and s['gold'] == 0 and s['items'].get(cid(1, 1)) == OUT[1], why(c, j))
    # 重複請求：同一批（同 bid、同 base）重送
    A.fix(items=mats(), gold=50000, life=NOLIFE); st = A.st(); body = A.b(base=st['ver'], ep=st['ep'], log=tab('brew') + [['a', 'brew8', cid(1, 1) + '|10', 0, 0]], h='x', gv=st['gv'], bid='sh244-dup')
    c1, j1 = post('/api/char/sync', body); s1 = snap(); c2, j2 = post('/api/char/sync', body); c3, j3 = post('/api/char/sync', dict(body, bid='sh244-dup2')); s = SV()
    ok('重複請求：同一 bid 重送不重複製作；換 bid 重播舊批次 → stale', c1 == 200 and c2 == 200 and j2.get('dup') and c3 == 409 and j3.get('error') == 'stale' and snap() == s1 and s['items'].get(cid(1, 1)) == 10 * OUT[1] and s['items'][mid(1, 2)] == 20 and s['gold'] == 50000 - 10 * FEE[1][0], (c1, c2, j2.get('dup'), c3, j3.get('error'), s['gold']))

    # ================= 商店區域：道具／素材 =================
    fresh('shB')
    A.fix(lv=14, gold=100000, items={}, cleared={'0': 1})
    PR = lambda z: 20 * (z + 1) ** 2
    c, j = run(tab('item') + [['a', 'buyN8', cid(1, 1) + '|5', 0, 0]]); s = SV(); ok('道具：預設森林，生命藥 ×5', c == 200 and s['items'].get(cid(1, 1)) == 5 and s['gold'] == 100000 - 5 * PR(1), why(c, j))
    c, j = run(tab('item', 0) + [['a', 'buyN8', cid(0, 2) + '|10', 0, 0]]); s = SV(); ok('道具：Lv.14 仍可選草原買草原魔力藥 ×10（低等區不消失）', c == 200 and s['items'].get(cid(0, 2)) == 10 and s['gold'] == 100000 - 5 * PR(1) - 10 * PR(0), why(c, j))
    g0 = SV()['gold']; c, j = run(tab('mat', 1) + [['a', 'buyN8', mid(1, 2) + '|5', 0, 0], ['a', 'shZone8', '0', 0, 0], ['a', 'buyN8', mid(0, 4) + '|1', 0, 0], ['a', 'buyN8', 'ING01|1', 0, 0]]); s = SV()
    ok('素材：森林草藥 ×5（賣價×3）＋草原魔物素材 ×1＋食材（3.0 起商店不賣強化石，只能分解取得）', c == 200 and s['items'].get(mid(1, 2)) == 5 and s['items'].get(mid(0, 4)) == 1 and s['items'].get('ING01') == 1 and g0 - s['gold'] == 5 * 60 + 60 + 24, why(c, j) + (g0 - s['gold'],))
    for nm, pre, a, v in [('未解鎖區域道具（峽谷）', tab('item'), 'buyN8', cid(2, 1) + '|1'), ('偽造選區後買未解鎖道具', tab('item', 2), 'buyN8', cid(2, 1) + '|1'), ('古城道具', tab('item', 9), 'buyN8', cid(9, 1) + '|1'), ('未解鎖區域素材', tab('mat', 2), 'buyN8', mid(2, 5) + '|1'),
                          ('畫面在森林卻買草原道具', tab('item', 1), 'buyN8', cid(0, 1) + '|1'), ('首領印記', tab('mat', 0), 'buyN8', mid(0, 6) + '|1'), ('寶石', tab('mat'), 'buyN8', 'GEM01|1'), ('舊制寶石', tab('mat'), 'buyN8', 'gem_r|1'), ('不存在 ID', tab('item'), 'buyN8', 'IT999|1'),
                          ('負數', tab('item'), 'buyN8', cid(1, 1) + '|-1'), ('小數', tab('item'), 'buyN8', cid(1, 1) + '|1.5'), ('非批次數量 3', tab('item'), 'buyN8', cid(1, 1) + '|3'), ('超大數量', tab('item'), 'buyN8', cid(1, 1) + '|99999999'), ('數量 99', tab('item'), 'buyN8', cid(1, 1) + '|99'),
                          ('舊入口 buyItem（已解鎖商品，畫面沒有這顆按鈕）', tab('item'), 'buyItem', cid(1, 1)), ('舊入口 buyItem 未解鎖商品', tab('item'), 'buyItem', cid(8, 1)), ('舊入口 buyItem 寶石', tab('item'), 'buyItem', 'GEM01'), ('舊入口 buyItem 數值', tab('item'), 'buyItem', 3)]:
        s0 = snap(); c, j = run(pre + [['a', a, v, 0, 0]]); ok('購買偽造拒絕：' + nm, snap() == s0 and c != 200, why(c, j))
    A.fix(gold=PR(1) * 5 - 1, items={}); s0 = snap(); c, j = run(tab('item') + [['a', 'buyN8', cid(1, 1) + '|5', 0, 0]]); ok('金幣不足 ×5：拒絕、不扣', snap() == s0 and c != 200, why(c, j))

    # ================= 商店區域：裝備 =================
    fresh('shC')
    A.fix(lv=14, gold=100000, items={}, cleared={'0': 1}); n0 = len(SV()['gear'])
    T = lambda kk, lv: '%s_%03d' % (kk, lv)
    c, j = run(tab('weapon') + [['a', 'buyGear', T(k, 10), 0, 0]]); G = SV()['gear']; ok('裝備：預設森林＝Lv.10（min(14,20)＝14，3.0 每 5 級一階 → Lv.10）普通裝備', c == 200 and len(G) == n0 + 1 and G[-1]['lv'] == 10 and G[-1]['r'] == 0 and G[-1]['k'] == k, why(c, j))
    c, j = run(tab('weapon', 0) + [['a', 'buyGear', T(k, 10), 0, 0]]); G = SV()['gear']; ok('裝備：選草原＝Lv.10（min(14,10)）', c == 200 and len(G) == n0 + 2 and G[-1]['lv'] == 10 and G[-1]['r'] == 0, why(c, j))
    c, j = run(tab('armor', 0) + [['a', 'buyGear', 'RING_010', 0, 0]]); G = SV()['gear']; ok('防具分頁：草原戒指 Lv.10', c == 200 and len(G) == n0 + 3 and G[-1]['k'] == 'RING' and G[-1]['lv'] == 10, why(c, j))
    for nm, pre, v in [('高於角色等級 Lv.15', tab('weapon'), T(k, 15)), ('森林上限 Lv.20', tab('weapon'), T(k, 20)), ('非商店等級 Lv.12', tab('weapon'), T(k, 12)), ('畫面在草原卻買 Lv.14', tab('weapon', 0), T(k, 14)), ('未解鎖區域 Lv.30', tab('weapon', 2), T(k, 30)), ('Lv.100', tab('weapon', 9), T(k, 100)),
                       ('他職類型', tab('weapon'), 'STAFF_014'), ('他職防具', tab('armor'), 'H_CLOTH_014'), ('進階專屬武器', tab('weapon'), 'AXE_030'), ('不存在模板', tab('weapon'), 'NOPE_014'), ('武器分頁買防具（按鈕不在畫面）', tab('weapon'), 'RING_014'), ('小寫 ID', tab('weapon'), T(k, 14).lower())]:
        s0 = snap(); c, j = run(pre + [['a', 'buyGear', v, 0, 0]]); ok('裝備偽造拒絕：' + nm, snap() == s0 and c != 200, why(c, j))

    # ================= 等級超前但區域未解鎖 =================
    fresh('shD')
    A.fix(lv=14, gold=100000, items=mats(), cleared={})
    for nm, pre, a, v in [('森林道具', tab('item'), 'buyN8', cid(1, 1) + '|1'), ('森林道具（偽造選區）', tab('item', 1), 'buyN8', cid(1, 1) + '|1'), ('森林素材', tab('mat', 1), 'buyN8', mid(1, 1) + '|1'), ('Lv.14 裝備', tab('weapon'), 'buyGear', T(k, 14)), ('森林製藥', tab('brew', 1), 'brew8', cid(1, 1) + '|1'), ('森林每日強化石', tab('mat', 1), 'buySp8', '1|1')]:
        s0 = snap(); c, j = run(pre + [['a', a, v, 0, 0]]); ok('Lv.14 未通關草原：拒絕' + nm, snap() == s0 and c != 200, why(c, j))
    g0 = SV()['gold']; ng = len(SV()['gear'])
    c, j = run(tab('item') + [['a', 'buyN8', cid(0, 1) + '|1', 0, 0], ['a', 'shTab', 'weapon', 0, 0], ['a', 'buyGear', T(k, 10), 0, 0], ['a', 'shTab', 'brew', 0, 0], ['a', 'brew8', cid(0, 1) + '|1', 0, 0]]); s = SV()
    ok('Lv.14 未通關草原：草原道具、Lv.10 裝備、草原製藥都正常', c == 200 and s['items'].get(cid(0, 1)) == 1 + OUT[0] and len(s['gear']) == ng + 1 and s['gear'][-1]['lv'] == 10, why(c, j))
    A.fix(items={}, gold=100000, sup7={'tHp': 3, 'tMp': 2}); c, j = run(tab('supply') + [['a', 'supFill', None, 0, 0]]); s = SV()
    ok('自動補給：Lv.14 未通關草原 → 買草原藥（不再買到未解鎖的森林藥）', c == 200 and s['items'] == {cid(0, 1): 3, cid(0, 2): 2} and s['gold'] == 100000 - 5 * PR(0), why(c, j) + (s['items'],))
    A.fix(items={}, gold=100000, cleared={'0': 1}); c, j = run(tab('supply') + [['a', 'supFill', None, 0, 0]]); s = SV()
    ok('自動補給：通關後 → 買森林藥（與原本相同）', c == 200 and s['items'] == {cid(1, 1): 3, cid(1, 2): 2}, why(c, j) + (s['items'],))

    # ================= 等級矩陣（伺服器端抽查） =================
    fresh('shE')
    for lv, cl, top in [(1, 0, 0), (10, 0, 0), (11, 1, 1), (14, 1, 1), (20, 1, 1), (29, 2, 2), (30, 2, 2), (50, 4, 4), (50, 1, 1), (100, 9, 9), (100, 3, 3)]:
        A.fix(lv=lv, gold=10 ** 7, items={}, cleared={str(i): 1 for i in range(cl)}, gear=[g for g in SV()['gear'] if g['u'] in SV()['eq'].values()]); L = min(lv, (top + 1) * 10); L = 1 if L < 5 else L // 5 * 5; n0 = len(SV()['gear'])   # 3.0：每 5 級一階
        log = tab('item') + [['a', 'buyN8', cid(top, 1) + '|1', 0, 0], ['a', 'shZone8', '0', 0, 0], ['a', 'buyN8', cid(0, 4) + '|1', 0, 0], ['a', 'shTab', 'weapon', 0, 0], ['a', 'shZone8', str(top), 0, 0], ['a', 'buyGear', T(k, L), 0, 0]]
        c, j = run(log); s = SV(); good = c == 200 and s['items'].get(cid(top, 1)) == 1 and s['items'].get(cid(0, 4)) == 1 and len(s['gear']) == n0 + 1 and s['gear'][-1]['lv'] == L
        bad = True
        if top < 9:
            s0 = snap(); c2, j2 = run(tab('item', top + 1) + [['a', 'buyN8', cid(top + 1, 1) + '|1', 0, 0]]); c3, j3 = run(tab('weapon', top + 1) + [['a', 'buyGear', T(k, min(100, max(lv, (top + 1) * 10 + 1))), 0, 0]]) if min(100, max(lv, (top + 1) * 10 + 1)) != L else (409, {}); bad = snap() == s0 and c2 != 200 and c3 != 200
        ok('矩陣 Lv.%d／通關 %d 區：最高區 %d 道具、草原道具、Lv.%d 裝備可買；下一區拒絕' % (lv, cl, top, L), good and bad, why(c, j))

    # ================= 每日特殊商品 =================
    now = int(time.time() * 1000)
    B = U('shG')
    for lv, cl in [(14, 1), (50, 4), (100, 9)]:
        B.fix(lv=lv, gold=5000, items={}, cleared={str(i): 1 for i in range(cl)}, npc={'v': 1})
        c, j = run(tab('mat') + [['a', 'buySp8', '0', 0, now]], B); s = SV(B); gems = {i: n for i, n in s['items'].items() if i.startswith('GEM')}
        ok('每日特殊寶石 Lv.%d：固定 %d G、得 1 顆' % (lv, GEMP), c == 200 and s['gold'] == 5000 - GEMP and sum(gems.values()) == 1 and s['npc']['sp']['b'].get('0') == 1, why(c, j) + (s['gold'], gems))
    fresh('shF'); A.fix(lv=50, gold=100000, items={}, cleared={str(i): 1 for i in range(4)}, npc={'v': 1})
    c, j = run(tab('mat') + [['a', 'buySp8', '0', 0, now]]); s = SV(); day = s['npc']['sp']['d']
    ok('寶石限購：第一顆成功，紀錄寫進存檔 S.npc.sp（日期＝伺服器台灣日期 %s）' % day, c == 200 and s['npc']['sp']['b'].get('0') == 1 and day == time.strftime('%Y-%m-%d', time.gmtime(time.time() + 8 * 3600)), why(c, j))
    s0 = snap(); c, j = run(tab('mat') + [['a', 'buySp8', '0', 0, now]]); ok('寶石限購：同日第二顆拒絕', snap() == s0 and c != 200, why(c, j))
    lg = post('/api/acc/login', {'name': A.n, 'pw': 'secret1'})[1]; A.tok = lg.get('token') or A.tok; A.sid = 'sid_relogin'; post('/api/char/state', A.b(claim=1))
    c, j = run(tab('mat') + [['a', 'buySp8', '0', 0, now]]); ok('重新登入（新 token、新工作階段）後仍拒絕', snap() == s0 and c != 200, why(c, j))
    for nm, ts in [('本機時間調到 3 天後', now + 3 * 86400000), ('本機時間調到明天', now + 86400000), ('本機時間調回昨天', now - 86400000), ('時間 0', 0), ('時間負數', -1), ('超大時間', 10 ** 15)]:
        c, j = run([['a', 'tab', 'town', 0, ts], ['a', 'fac', 'shop', 0, ts], ['a', 'shTab', 'mat', 0, ts], ['a', 'buySp8', '0', 0, ts]]); ok('改時間戳拒絕：' + nm, snap() == s0 and c != 200 and SV()['npc']['sp']['d'] == day, why(c, j))
    st = A.st(); body = A.b(base=st['ver'], ep=st['ep'], log=tab('mat', 3) + [['a', 'buySp8', '1|3', 0, now]], h='x', gv=st['gv'], bid='sh244-sp'); c1, j1 = post('/api/char/sync', body); s1 = snap(); c2, j2 = post('/api/char/sync', body); c3, j3 = post('/api/char/sync', dict(body, bid='sh244-sp2'))
    ok('每日強化石：選雪山買 1 個；同一批重送不重複', c1 == 200 and c2 == 200 and j2.get('dup') and c3 == 409 and snap() == s1 and SV()['items'].get(mid(3, 5)) == 1 and SV()['npc']['sp']['b'].get('1') == 1, (c1, c2, c3))
    c, j = run(tab('mat', 0) + [['a', 'buySp8', '1|0', 0, now], ['a', 'shZone8', '2', 0, now], ['a', 'buySp8', '1|2', 0, now]]); s = SV()
    ok('每日強化石：換區再買 2 個（共 3 個，價格照各區賣價×3）', c == 200 and s['items'].get(mid(0, 5)) == 1 and s['items'].get(mid(2, 5)) == 1 and s['npc']['sp']['b'].get('1') == 3, why(c, j))
    for z in (0, 1, 3):
        s0 = snap(); c, j = run(tab('mat', z) + [['a', 'buySp8', '1|%d' % z, 0, now]]); ok('每日強化石：3 個買完後換到區域 %d 也拒絕（名額各區共用）' % z, snap() == s0 and c != 200, why(c, j))
    fresh('shH'); A.fix(lv=50, gold=100000, items={}, cleared={str(i): 1 for i in range(4)})
    for nm, pre, v in [('不存在的格子 2', tab('mat'), '2'), ('負數', tab('mat'), '-1'), ('未解鎖區域強化石', tab('mat'), '1|5'), ('偽造選區後買未解鎖強化石', tab('mat', 5), '1|5'), ('寶石帶區域參數', tab('mat'), '0|3'), ('不在素材分頁', tab('item'), '0')]:
        A.fix(npc={'v': 1}); s0 = snap(); c, j = run(pre + [['a', 'buySp8', v, 0, now]]); ok('特殊商品偽造拒絕：' + nm, snap() == s0 and c != 200, why(c, j))
    # 舊存檔：沒有 S.npc
    Sx = json.loads(q('SELECT S FROM chars WHERE acc_id=?', (A.aid,))[0]['S']); Sx.pop('npc', None); Sx.pop('sup7', None); Sx['items'] = mats(); Sx['gold'] = 100000
    dbw('UPDATE chars SET S=?, gold=?, ver=ver+1 WHERE acc_id=?', (json.dumps(Sx, ensure_ascii=False), 100000, A.aid))
    c, j = run(tab('mat', 3) + [['a', 'buySp8', '0', 0, now], ['a', 'shTab', 'brew', 0, now], ['a', 'brew8', cid(3, 1) + '|1', 0, now], ['a', 'shTab', 'item', 0, now], ['a', 'buyN8', cid(3, 1) + '|1', 0, now]]); s = SV()
    ok('舊存檔（沒有 S.npc、沒有 sup7）：特殊寶石、製藥、購買都正常，欄位自動補上', c == 200 and s['npc']['sp']['b'].get('0') == 1 and s['items'].get(cid(3, 1)) == OUT[3] + 1 and s['gold'] == 100000 - GEMP - FEE[3][0] - PR(3), why(c, j))
    ok('全程沒有產生舊制寶石', not any(x.startswith('gem_') for x in SV()['items']))

    # ================= 觀察（不計分）：久未上線的角色能否補買過去幾天的每日名額 =================
    Z = U('shZ'); Z.fix(lv=14, gold=5000, items={}, cleared={'0': 1}); dbw('UPDATE chars SET lastT=? WHERE acc_id=?', (now - 3 * 86400000, Z.aid)); got = []
    for d in (2.5, 1.5, 0.5, 0):
        ts = int(now - d * 86400000); c, j = run([['a', 'tab', 'town', 0, ts], ['a', 'fac', 'shop', 0, ts], ['a', 'shTab', 'mat', 0, ts], ['a', 'buySp8', '0', 0, ts]], Z); got.append(c)
    gz = sum(n for i, n in SV(Z)['items'].items() if i.startswith('GEM'))
    print('INFO 上次操作在 3 天前的角色，依序送出 3 天前～今天的時間戳：買到 %d 顆（每個日曆日 1 顆；既有時間夾限機制的行為，見報告）' % gz, got, flush=True)
    s0 = snap(Z); ts = int(now - 2.5 * 86400000); c, j = run([['a', 'tab', 'town', 0, ts], ['a', 'fac', 'shop', 0, ts], ['a', 'shTab', 'mat', 0, ts], ['a', 'buySp8', '0', 0, ts]], Z)
    ok('時間只能往前：買過今天之後，再送過去的時間戳也買不到', snap(Z) == s0 and c != 200, why(c, j))
    # ================= 冒險中 =================
    C = U('shRun'); C.fix(lv=14, gold=50000, items=mats(), cleared={'0': 1}); run([['a', 'tab', 'adv', 0, 0]], C); st = C.st(); s0 = snap(C)
    c, pj = post('/api/play/start', C.b(base=st['ver'], act=['startRun', '0', 0])); rid = (pj.get('run') or (pj.get('play') or {}).get('run'))
    if c == 200 and rid:
        c1, j1 = run(tab('brew') + [['a', 'brew8', cid(1, 1) + '|1', 0, 0]], C); c2, j2 = run(tab('item') + [['a', 'buyN8', cid(1, 1) + '|1', 0, 0]], C)
        ok('冒險中：城鎮批次（製藥／購買）→ in run，資產不變', c1 == 409 and j1.get('error') == 'in run' and c2 == 409 and snap(C) == s0, (c1, j1.get('error'), c2))
        kq = int(pj.get('k') or 0); res = []
        for a in [['brew8', cid(1, 1) + '|1', 0], ['buyN8', cid(1, 1) + '|1', 0], ['buySp8', '0', 0], ['buyGear', T(k, 14), 0], ['buyItem', cid(1, 1), 0]]:
            c3, j3 = post('/api/play/step', C.b(run=rid, k=kq + 1, acts=[a], want=0)); res.append((a[0], c3, (j3.get('chunk') or {}).get('end'), j3.get('error')))
            if c3 == 200 and j3.get('k') == kq + 1: kq += 1
        sp = post('/api/play/state', C.b())[1]; Sr = json.loads(((sp.get('run') or {}).get('S')) or C.st()['S'])
        ok('冒險中：探索通道送製藥／購買 → 不改變金幣與道具', Sr.get('gold') == 50000 and Sr.get('items') == mats() and not any(i.startswith('IT') for i in Sr.get('items', {})), res)
    else:
        ok('冒險中：無法在測試環境開始探索（略過，函式層由 jsdom 測試涵蓋）', False, (c, pj))
finally:
    SRV.terminate()
    try: SRV.wait(5)
    except Exception: SRV.kill()
    shutil.rmtree(tmp, ignore_errors=True)
print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
