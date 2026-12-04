"""v24.4 六大 NPC：經伺服器結算（/api/char/sync 重播＋按鈕閘門）的重複領取、每日限制、料理、重置費用、訂單與舊請求。
用法：python3 tests/npc244_test.py（NPC_PORT 預設 8969）"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, urllib.request, http.client
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = int(os.environ.get('NPC_PORT', '8969'))
tmp = tempfile.mkdtemp(); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp)
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": true, "daily": true, "guildfee": true, "market": false, "rank": true, "play": true}')
DBF = os.path.join(tmp, 'game.db')
P = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=dict(os.environ, RANK_PORT=str(PORT), RANK_GAME_DIR=ROOT, RANK_WORKERS='1'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
R = []
def ok(n, c, i=''):
    c = bool(c); R.append(c); print(('PASS ' if c else 'FAIL ') + n, str(i)[:260], flush=True)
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
def post(path, body):
    body = _gv303(path, body)
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=90)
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
        post('/api/char/create', s.b(cname=n[:6], cls=cls, sex='m')); s.aid = q('SELECT id FROM accounts WHERE name=?', (n,))[0]['id']; s.nb = 0
    def b(s, **k): return dict({'name': s.n, 'token': s.tok, 'sid': s.sid}, **k)
    def st(s): return post('/api/char/state', s.b())[1]
    def S(s): return json.loads(s.st()['S'])
    def fix(s, **kw):
        S = json.loads(q('SELECT S FROM chars WHERE acc_id=?', (s.aid,))[0]['S']); S.update(kw)
        dbw('UPDATE chars SET S=?, gold=?, lv=?, ver=ver+1 WHERE acc_id=?', (json.dumps(S, ensure_ascii=False), int(S.get('gold') or 0), int(S.get('lv') or 1), s.aid))
        dbw("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)", (s.aid, 0, 'fixture', 0, int(S.get('gold') or 0), 'test', 0))
    def sync(s, log, bid=None):
        st = s.st()
        if bid is None: s.nb += 1; bid = 'n244-%s-%d' % (s.n, s.nb)
        c, j = post('/api/char/sync', s.b(base=st['ver'], ep=st['ep'], log=log, h='x', gv=st['gv'], bid=bid)); s.last = (st, log, bid); return c, j
def a(*x): return ['a', x[0], x[1] if len(x) > 1 else None, 0, 0]
def x(*y): return ['x', y[0], y[1] if len(y) > 1 else None, 0, 0]
def why(c, j): return (c, j.get('error'), (j.get('res') or {}).get('gate'), (j.get('res') or {}).get('bad'))
TOWN = [a('tab', 'town')]
try:
    for _ in range(90):
        time.sleep(.5)
        try:
            if get('/api/config').get('sim'): break
        except Exception: pass
    A = U('npA')
    S0 = A.S()
    # ---------- 1. 一次性任務重複領取（支線、一次性討伐委託） ----------
    A.fix(lv=12, gold=1000, side={'s1': {'prog': 5, 'done': False}}, q6={'Q3003': {'acc': 1, 'b': 0}}, dex=dict(S0.get('dex') or {}, m={'zwaam': 1}))   # 3.0：一次性委託 Q3003（打倒巨型稻草人），進度＝圖鑑擊殺數
    SIDE = TOWN + [a('fac', 'guild'), a('npcGo', 'q:side')]
    g0 = A.S()['gold']; c, j = A.sync(SIDE + [a('sqDone', 's1')]); S1 = A.S()
    gS = S1['gold']; ok('支線 s1 回報：伺服器發放 80 G（另含首次完成支線的成就獎金）、標記完成', c == 200 and gS >= g0 + 80 and S1['side']['s1']['done'] is True, why(c, j) + (gS - g0,))
    st, log, bid = A.last; c, j = post('/api/char/sync', A.b(base=st['ver'], ep=st['ep'], log=log, h='x', gv=st['gv'], bid=bid))
    ok('同一批（同 bid）重送：不重複結算', A.S()['gold'] == gS, why(c, j))
    c, j = A.sync(SIDE + [a('sqDone', 's1')]); ok('再送一次回報（新 bid）：按鈕已不存在 → 整批拒絕、金幣不變', c != 200 and A.S()['gold'] == gS, why(c, j))
    c, j = A.sync(SIDE + [a('sqAccept', 's1'), a('sqDone', 's1')]); ok('已完成的支線不能再接再領', A.S()['gold'] == gS, why(c, j))
    c, j = A.sync(SIDE + [a('sqAccept', 's13')]); ok('未到章節的支線（s13，第 6 章）不能接', 's13' not in A.S()['side'], why(c, j))
    BOARD = [a('tab', 'quest'), a('qTab', 'board'), a('bz6', '0')]   # 3.0：討伐委託在任務分頁
    g1 = A.S()['gold']; c, j = A.sync(BOARD + [a('q6done', 'Q3003')]); S2 = A.S()
    ok('一次性討伐委託 Q3003 回報：發放金幣、標記完成', c == 200 and S2['gold'] > g1 and S2['q6']['Q3003'].get('done') == 1, why(c, j) + (S2['gold'] - g1,))
    g2 = S2['gold']; c, j = A.sync(BOARD + [a('q6acc', 'Q3003')]); c2, j2 = A.sync(BOARD + [a('q6done', 'Q3003')])
    ok('一次性討伐委託：不可再接、不可再領', A.S()['gold'] == g2 and not A.S()['q6']['Q3003'].get('acc'), (why(c, j), why(c2, j2)))
    c, j = A.sync(BOARD + [a('q6acc', 'Q3000'), a('q6done', 'Q3000')]); ok('討伐委託 未達成就回報：拒絕', A.S()['gold'] == g2, why(c, j))
    # 每日任務：同日重複領取
    DAILY = TOWN + [a('npcGo', 'q:daily')]
    d = A.S()['daily']; d.update(kill=10, got={}); A.fix(daily=d)
    g3 = A.S()['gold']; c, j = A.sync(TOWN + [a('tab', 'quest'), a('qTab', 'daily'), a('dailyGet', 'kill')]); S3 = A.S()
    ok('每日任務 kill 領取：+800 G', c == 200 and S3['gold'] == g3 + 800 and S3['daily']['got'].get('kill'), why(c, j) + (S3['gold'] - g3,))
    c, j = A.sync(TOWN + [a('tab', 'quest'), a('qTab', 'daily'), a('dailyGet', 'kill')]); ok('每日任務 同日重複領：拒絕', A.S()['gold'] == g3 + 800, why(c, j))
    c, j = A.sync(TOWN + [a('tab', 'quest'), a('qTab', 'daily'), a('dailyGet', 'run')]); ok('每日任務 未達成就領：拒絕', A.S()['gold'] == g3 + 800, why(c, j))
    # ---------- 2. 每日占卜 ----------
    ALT = TOWN + [a('fac', 'altar'), a('alTab', 'fort')]
    A.fix(fort=None)
    c, j = A.sync(ALT + [x('fortune')]); f1 = A.S().get('fort')
    ok('每日占卜：伺服器擲骰抽出星象（不會是無效果的元素之星）、日期為台灣時間當日', c == 200 and f1 and f1['k'] in ('exp', 'gold', 'drop', 'crit') and f1['d'] == time.strftime('%a %b %d %Y', time.gmtime(time.time() + 8 * 3600)), why(c, j) + (f1,))
    c, j = A.sync(ALT + [x('fortune')]); ok('每日占卜 同日第二次：按鈕不存在 → 拒絕、星象不變', c != 200 and A.S().get('fort') == f1, why(c, j))
    c, j = A.sync(ALT + [a('fortune')]); ok('每日占卜 改走客戶端擲骰（a）：拒絕', c != 200 and A.S().get('fort') == f1, why(c, j))
    st, log, bid = A.last; fut = int(time.time() * 1000) + 3 * 86400000
    c, j = A.sync(TOWN + [['a', 'fac', 'altar', 0, fut], ['a', 'alTab', 'fort', 0, fut], ['x', 'fortune', None, 0, fut]]); ok('每日占卜 偽造未來時間（+3 天）：時間被伺服器限制在現在 → 仍是同一天、拒絕', A.S().get('fort') == f1, why(c, j))
    # 重新登入（新工作階段）後也不能再抽
    tok2 = post('/api/acc/login', {'name': A.n, 'pw': 'secret1'})[1].get('token')
    if tok2: A.tok = tok2
    A.sid = 'sid_relogin'; post('/api/char/state', A.b(claim=1))
    c, j = A.sync(ALT + [x('fortune')]); ok('每日占卜 重新登入（新工作階段接管）後再抽：按鈕不存在 → 拒絕', c == 409 and j.get('error') == 'illegal' and A.S().get('fort') == f1, why(c, j))
    # ---------- 3. 料理 ----------
    INN = TOWN + [a('fac', 'inn'), a('inTab', 'cook')]
    it = dict(A.S()['items']); it.update({'ING01': 4, 'ING02': 4}); A.fix(items=it, gold=5000, lv=12)
    c, j = A.sync(INN + [x('cook8', 'FD01')]); S4 = A.S()
    ok('料理 蔬菜湯：扣野菜×2、Lv×4＝48 G、狀態＝已準備', c == 200 and S4['items'].get('ING01') == 2 and S4['gold'] == 5000 - 48 and S4['npc']['food'] == {'pend': 'FD01', 'on': None}, why(c, j) + (S4['gold'], S4.get('npc', {}).get('food')))
    c, j = A.sync(INN + [x('cook8', 'FD02')]); S5 = A.S(); ok('料理 已有一道時再做（同種／他種）：拒絕、不扣', S5['gold'] == 5000 - 48 and S5['items'].get('ING02') == 4 and S5['npc']['food']['pend'] == 'FD01', why(c, j))
    c, j = A.sync(INN + [x('cook8', 'FD01')]); ok('料理 重複同一道：拒絕', A.S()['items'].get('ING01') == 2, why(c, j))
    c, j = A.sync(INN + [a('cook8', 'FD01')]); ok('料理 不經伺服器擲骰通道（a）：拒絕', A.S()['items'].get('ING01') == 2, why(c, j))
    # 冒險中料理：伺服器權威探索
    A.sync([a('closeM'), a('tab', 'adv')])
    st = A.st(); c, j = post('/api/play/start', A.b(base=st['ver'], act=['startRun', '0', 0], want=0)); run = j.get('run')
    ok('（前置）開始探索（play/start）', c == 200 and run, (c, j.get('error')))
    if run:
        k = j.get('k', 0)
        c, j = post('/api/play/step', A.b(run=run, k=k + 1, acts=[['cook8', 'FD02', 0]], want=0)); ok('冒險中料理（play/step）：伺服器拒絕', c == 400, (c, j.get('error')))
        c, j = A.sync(INN + [x('cook8', 'FD02')]); ok('冒險中經 char/sync 料理：拒絕（探索進行中）', c != 200, why(c, j))
        c, j = post('/api/play/step', A.b(run=run, k=k + 1, acts=[['bz8', '9', 0], ['bqAcc8', 'B', 0]], want=0)); kk = j.get('k', k)
        if c == 200 and (j.get('chunk') or {}).get('end') != 'confirm': k = kk
        ok('（前置）探索中送出 bz8=9＋bqAcc8（探索中不檢查按鈕）', c == 200, (c, j.get('error'), (j.get('chunk') or {}).get('end')))
        # 出發畫面直接撤退：料理退回「已準備」
        c, j = post('/api/play/step', A.b(run=run, k=k + 1, acts=[['retreat', None, 0]], want=0)); Sr = A.S()
        ok('探索中偽造懸賞區域（bz8=9，未開放）接懸賞：函式層拒絕', not ((Sr.get('npc') or {}).get('bq') or {}).get('act'), ((Sr.get('npc') or {}).get('bq')))
        ok('出發畫面直接撤退：探索結束、料理退回「已準備」（不會卡在生效中）', c == 200 and (j.get('chunk') or {}).get('end') == 'quiet' and Sr['npc']['food'] == {'pend': 'FD01', 'on': None}, (c, j.get('error'), (j.get('chunk') or {}).get('end'), Sr.get('npc', {}).get('food')))
    # ---------- 4. 屬性重置費用 ----------
    TP = TOWN + [a('fac', 'temple'), a('tpTab', 'reset')]
    S6 = A.S(); attr = dict(S6['attr']); k0 = sorted(attr)[0]
    A.fix(lv=12, gold=5000, pts=3, respec=0)
    c, j = A.sync(TOWN + [a('tab', 'char'), a('ctab', 'attr'), a('addPt', k0), a('addPt', k0)]); S7 = A.S(); ok('（前置）分配 2 點屬性', c == 200 and S7['pts'] == 1, why(c, j) + (S7['pts'],))
    c, j = A.sync(TP + [a('templeReset', 'attr'), a('templeReset', 'attr')]); S8 = A.S()
    ok('屬性重置 第一次：免費、退回 2 點', c == 200 and S8['gold'] == 5000 and S8['pts'] == 3 and S8.get('respec') == 1, why(c, j) + (S8['gold'], S8['pts'], S8.get('respec')))
    A.sync(TOWN + [a('tab', 'char'), a('ctab', 'attr'), a('addPt', k0)])
    c, j = A.sync(TP + [a('templeReset', 'attr'), a('templeReset', 'attr')]); S9 = A.S()
    ok('屬性重置 第二次：等級×20＝240 G', c == 200 and S9['gold'] == 5000 - 240 and S9['pts'] == 3, why(c, j) + (S9['gold'], S9['pts']))
    c, j = A.sync(TP + [a('templeReset', 'attr'), a('templeReset', 'attr')]); ok('屬性重置 沒有已分配點數：按鈕停用 → 拒絕、不扣', A.S()['gold'] == 5000 - 240, why(c, j))
    A.sync(TOWN + [a('tab', 'char'), a('ctab', 'attr'), a('addPt', k0)]); A.fix(gold=239)
    c, j = A.sync(TP + [a('templeReset', 'attr'), a('templeReset', 'attr')]); SA = A.S(); ok('屬性重置 金幣不足（239 G）：拒絕', SA['gold'] == 239 and SA['pts'] == 2, why(c, j))
    # 二次確認（再按一次確認）：兩次點擊分在兩批送出也要成立；不可被其他角色的第一次點擊帶過
    A.fix(gold=5000, respec=1); S0c = A.S()
    c, j = A.sync(TP + [a('templeReset', 'attr')]); mid = A.S(); c2, j2 = A.sync(TP + [a('templeReset', 'attr')]); SH = A.S()
    ok('屬性重置 兩次點擊分兩批：第一批不扣、第二批完成（240 G）', c == 200 and mid['gold'] == 5000 and mid['pts'] == S0c['pts'] and c2 == 200 and SH['gold'] == 5000 - 240 and SH['pts'] == S0c['pts'] + 1, (why(c, j), why(c2, j2), mid['gold'], SH['gold'], SH['pts']))
    Bq = U('npB'); Bq.fix(lv=12, gold=5000, pts=3, respec=1); Bq.sync(TOWN + [a('tab', 'char'), a('ctab', 'attr'), a('addPt', k0)])
    A.sync(TOWN + [a('tab', 'char'), a('ctab', 'attr'), a('addPt', k0)]); A.sync(TP + [a('templeReset', 'attr')])          # A 按第一次
    c, j = Bq.sync(TP + [a('templeReset', 'attr')]); SBq = Bq.S()                                                             # B 只按一次
    ok('屬性重置 其他角色剛按過第一次：自己只按一次不會直接生效', c == 200 and SBq['gold'] == 5000 and SBq['pts'] == 2, why(c, j) + (SBq['gold'], SBq['pts']))
    A.sync(TP + [a('templeReset', 'attr')])
    A.sync(TOWN + [a('tab', 'char'), a('ctab', 'attr'), a('addPt', k0)]); A.fix(lv=9, gold=5000); p9 = A.S()['pts']
    c, j = A.sync(TP + [a('templeReset', 'attr'), a('templeReset', 'attr')]); ok('屬性重置 Lv.9：未開放', c != 200 and A.S()['pts'] == p9 and A.S()['gold'] == 5000, why(c, j))
    # ---------- 5. 訂單 ----------
    SMO = TOWN + [a('fac', 'smith'), a('smTab', 'order')]
    A.fix(lv=15, gold=1000, cleared={}, npc={'v': 1})
    c, j = A.sync(SMO); O = A.S()['npc'].get('ord'); ok('訂單 Lv.15 未通關：產生 3 份、區域＝草原（已解鎖最高區）', c == 200 and O and len(O['list']) == 3 and all(o['z'] == 0 for o in O['list']), why(c, j) + (O,))
    m = O['list'][0]; it = dict(A.S()['items']); it[m['k']] = 25; A.fix(items=it)
    g = A.S()['gold']; c, j = A.sync(SMO + [x('ordDo8', m['id'])]); SB = A.S(); sell = {'1': 5, '2': 10, '3': 15, '4': 20}[m['k'][-1]]
    ok('素材訂單 交付：扣 10 個、+賣價×10×1.5', c == 200 and SB['items'][m['k']] == 15 and SB['gold'] == g + sell * 15 and SB['npc']['ord']['list'][0]['done'] == 1, why(c, j) + (SB['gold'] - g, sell * 15))
    c, j = A.sync(SMO + [x('ordDo8', m['id'])]); SC = A.S(); ok('素材訂單 再交付一次：拒絕、不扣不給', SC['items'][m['k']] == 15 and SC['gold'] == g + sell * 15, why(c, j))
    st, log, bid = A.last
    c, j = A.sync(SMO + [x('ordDo8', O['list'][1]['id'])]); ok('裝備訂單 沒有符合的裝備：拒絕', A.S()['gold'] == g + sell * 15, why(c, j))
    c, j = A.sync(SMO + [x('ordDo8', 'zzz')]); ok('不存在的訂單編號：拒絕', A.S()['gold'] == g + sell * 15, why(c, j))
    # 本週已產生但超過已解鎖區域的訂單（v24.3 之前產生）：只修正未交付項目
    wk = A.S()['npc']['ord']['wk']
    A.fix(npc={'v': 1, 'ord': {'wk': wk, 'list': [{'t': 'mat', 'k': 'MAT021', 'n': 10, 'id': wk + '-0', 'z': 1, 'done': 0}, {'t': 'gear', 'r': 0, 'n': 2, 'id': wk + '-1', 'z': 1, 'done': 1}, {'t': 'gear', 'r': 2, 'n': 1, 'id': wk + '-2', 'z': 1, 'done': 0}]}})
    it = dict(A.S()['items']); it['MAT011'] = 10; it['MAT021'] = 10; A.fix(items=it)
    g = A.S()['gold']; c, j = A.sync(SMO + [x('ordDo8', wk + '-0')]); SD = A.S(); L = SD['npc']['ord']['list']
    ok('超區訂單修正（伺服器端）：未交付→草原、素材換成草原礦石並可交付；已交付項目不動；id 不變', c == 200 and L[0]['z'] == 0 and L[0]['k'] == 'MAT011' and L[0]['done'] == 1 and L[1] == {'t': 'gear', 'r': 0, 'n': 2, 'id': wk + '-1', 'z': 1, 'done': 1} and L[2]['z'] == 0 and SD['items'].get('MAT021') == 10 and 'MAT011' not in SD['items'] and SD['gold'] == g + 75, why(c, j) + (L, SD['gold'] - g))
    # ---------- 6. 舊請求 ----------
    gear0 = json.dumps(A.S()['gear'], sort_keys=True); gold0 = A.S()['gold']
    for nm, log in [('inherit（a）', TOWN + [a('fac', 'smith'), a('smTab', 'enh'), a('inherit', '1|2')]), ('inherit（x）', TOWN + [a('fac', 'smith'), x('inherit', '1|2')]), ('enhInherit', TOWN + [a('fac', 'smith'), x('enhInherit', '1|2')]),
                    ('舊合成 craft（a）', TOWN + [a('craft', '0')]), ('不存在的分頁值 smTab=inherit 後強化', TOWN + [a('fac', 'smith'), a('smTab', 'inherit'), x('enh', '1')])]:
        c, j = A.sync(log); SS = A.S(); ok('舊請求拒絕：' + nm, c != 200 and json.dumps(SS['gear'], sort_keys=True) == gear0 and SS['gold'] == gold0, why(c, j))
    # ---------- 其他：偽造介面狀態 ----------
    A.fix(lv=5, cleared={}, npc={'v': 1})
    c, j = A.sync(TOWN + [a('fac', 'guild'), a('npcGo', 'bounty'), a('bz8', '9'), a('bqAcc8', 'B')]); bq = (A.S().get('npc') or {}).get('bq') or {'act': []}
    ok('懸賞 偽造區域（bz8=9，未開放）：不能接', not bq['act'], why(c, j) + (bq,))
    c, j = A.sync(TOWN + [a('fac', 'guild'), a('npcGo', 'bounty'), a('bqAcc8', 'N')]); bq = A.S()['npc']['bq']
    ok('懸賞 正常接受（草原）', c == 200 and len(bq['act']) == 1 and bq['act'][0]['a'] == 0, why(c, j))
    bid0 = bq['act'][0]['id']; c, j = A.sync(TOWN + [a('fac', 'guild'), a('npcGo', 'bounty'), a('bqDone8', bid0)]); ok('懸賞 未完成就領：拒絕', len(A.S()['npc']['bq']['act']) == 1, why(c, j))
    A.fix(lv=30, gold=0, cleared={'0': 1, '1': 1, '2': 1}, trial=0, adv=None, items={})
    c, j = A.sync(TOWN + [a('fac', 'temple'), a('trial')]); ok('轉職試煉 材料不足：不能開始', c != 200, why(c, j))
    A.fix(lv=35, gold=5000); c, j = A.sync(TOWN + [a('fac', 'inn'), a('inTab', 'rest'), a('rest')]); SE = A.S(); ok('休息：扣 等級×4＝140 G', c == 200 and SE['gold'] == 5000 - 140, why(c, j) + (SE['gold'],))
    A.fix(items={'mark6': 2, 'MAT011': 3}, gold=100)
    c, j = A.sync(TOWN + [a('fac', 'shop'), a('shTab', 'sell'), a('shopSellItem', 'MAT011|all')]); SF = A.S(); ok('出售 草原礦石×3：+15 G', c == 200 and SF['gold'] == 115 and 'MAT011' not in SF['items'], why(c, j) + (SF['gold'],))
    c, j = A.sync(TOWN + [a('fac', 'shop'), a('shTab', 'sell'), a('shopSellItem', 'mark6|all')]); SG = A.S(); ok('出售 終局印記（0 G）：不會被賣掉', SG['items'].get('mark6') == 2 and SG['gold'] == 115, why(c, j))
finally:
    P.terminate()
    try: P.wait(5)
    except Exception: P.kill()
    shutil.rmtree(tmp, ignore_errors=True)
print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
