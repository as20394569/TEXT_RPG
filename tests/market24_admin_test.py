"""v24 冒險者交易所：管理工具／到期／資料庫升級／驗收清單補充測試（標準函式庫；建角需要 node）
執行：python3 tests/market24_admin_test.py     （拋棄式伺服器與資料庫；預設埠 8985／8986，可用 MKA_PORT 改，會用到 PORT 與 PORT+1）
選用環境變數：MK_REF＝前一版 repo（預設 /tmp/mk_ref，沒有就略過「前一版伺服器建庫」案例）
              MK_PROD_DB＝正式庫副本來源（預設 /tmp/bg_db/game.db，唯讀：只複製後在副本上測；沒有就略過）
              MK_WHITELIST＝白名單 JSON（預設 /tmp/mk/WHITELIST.json，沒有就略過對照）
測試角色的等級、金幣、裝備、物品是直接改拋棄式資料庫的 chars.S，正式伺服器沒有任何對應的 API。"""
import json, os, re, shutil, subprocess, sys, tempfile, time, base64, sqlite3, hashlib, http.client
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('MKA_PORT', '8985'))
REF = os.environ.get('MK_REF', '/tmp/mk_ref'); PROD = os.environ.get('MK_PROD_DB', '/tmp/bg_db/game.db'); WL = os.environ.get('MK_WHITELIST', '/tmp/mk/WHITELIST.json')
tmp = tempfile.mkdtemp(prefix='mk24a_')
for f in ('rank_server.py', 'db_admin.py'):
    shutil.copy(os.path.join(ROOT, 'tools', f), tmp)
FLAGS = os.path.join(tmp, 'flags.json'); DBF = os.path.join(tmp, 'game.db')
with open(FLAGS, 'w') as fp:
    json.dump({'auth': True, 'market': True}, fp)
ENV = dict(os.environ, RANK_PORT=str(PORT), RANK_GAME_DIR=ROOT, RANK_WORKERS='1', RANK_DB=DBF, RANK_TEST_MK_NORL='1')
PROCS = []
R = []
def ok(n, c, i=''):
    c = bool(c); R.append((n, c)); print(('PASS ' if c else 'FAIL ') + n, '' if c else str(i)[:500], flush=True)
def start(script=None, env=None):
    p = subprocess.Popen([sys.executable, script or os.path.join(tmp, 'rank_server.py')], env=env or ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    PROCS.append(p); return p
def stop(p):
    p.terminate()
    try: p.wait(8)
    except Exception: p.kill(); p.wait(5)
def post(path, body, port=None):
    c = http.client.HTTPConnection('127.0.0.1', port or PORT, timeout=60)
    try:
        c.request('POST', path, json.dumps(body), {'Content-Type': 'application/json'}); r = c.getresponse(); return r.status, json.loads(r.read() or b'{}')
    finally:
        c.close()
def get(path, port=None):
    c = http.client.HTTPConnection('127.0.0.1', port or PORT, timeout=20)
    try:
        c.request('GET', path); return json.loads(c.getresponse().read())
    finally:
        c.close()
def wait_up(port=None, sim=True):
    for _ in range(160):
        time.sleep(.25)
        try:
            j = get('/api/config', port)
            if j.get('sim') or not sim: return True
        except Exception: pass
    return False
def h36(j):
    h = 0; b = j.encode('utf-16-le')
    for i in range(0, len(b), 2): h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def code(n, lv):
    j = json.dumps({'name': n, 'lv': lv, 'v': 3}); return 'AO1.' + base64.b64encode(j.encode()).decode() + '.' + h36(j)
def q(s, a=(), db=None):
    c = sqlite3.connect(db or DBF, timeout=20); c.row_factory = sqlite3.Row
    try: return [dict(x) for x in c.execute(s, a).fetchall()]
    finally: c.close()
def dbw(s, a=(), db=None):
    c = sqlite3.connect(db or DBF, timeout=20)
    try:
        c.execute(s, a); c.commit()
    finally:
        c.close()
def admin(*a, db=None):
    p = subprocess.run([sys.executable, os.path.join(tmp, 'db_admin.py')] + [str(x) for x in a], env=dict(ENV, RANK_DB=db or DBF), capture_output=True, text=True, timeout=60)
    return p.returncode, p.stdout + p.stderr
def jl(out):
    """db_admin 輸出中的 JSON 列"""
    o = []
    for l in out.splitlines():
        if l.startswith('{'):
            try: o.append(json.loads(l))
            except Exception: pass
    return o
def pyrun(src, *a, db=None):
    p = subprocess.run([sys.executable, '-c', src, tmp] + [str(x) for x in a], env=dict(ENV, RANK_DB=db or DBF), capture_output=True, text=True, timeout=60)
    return p.stdout.strip(), p.stderr
def dump(db, tables=None, cols=None):
    """各表逐列內容的雜湊（依 rowid）；cols 指定時只取那些欄位（升級後新增欄位不影響比對）"""
    c = sqlite3.connect(db, timeout=20); out = {}; colmap = {}
    try:
        for t in tables or [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]:
            cs = (cols or {}).get(t) or [r[1] for r in c.execute('PRAGMA table_info("%s")' % t)]
            colmap[t] = cs
            rows = c.execute('SELECT %s FROM "%s" ORDER BY rowid' % (','.join('"%s"' % x for x in cs), t)).fetchall()
            out[t] = (len(rows), hashlib.sha256(repr(rows).encode('utf-8', 'surrogatepass')).hexdigest())
    finally:
        c.close()
    return out, colmap
FEE = lambda t: max(1, -(-t // 100)); TAX = lambda t: max(1, -(-t * 5 // 100))
RID = [0]
def rid():
    RID[0] += 1; return 'mka-%d-%d' % (os.getpid(), RID[0])
def gear(k='SWORD', lv=12, r=2, **kw):
    g = {'u': 0, 'id': '%s_%03d' % (k, lv), 'k': k, 'lv': lv, 'r': r, 'p': 0, 'af': [{'id': 'LUK', 't': 1, 'v': 1}, {'id': 'PEN', 't': 0, 'v': 0.66}], 'sock': [None], 'set': None, 'my': None, 'lock': False}
    g.update(kw); return g
RICH = {'u': 0, 'id': 'STAFF_030', 'k': 'STAFF', 'lv': 30, 'r': 5, 'p': 7,                      # 強化 +7
        'af': [{'id': 'INT', 't': 2, 'v': 17}, {'id': 'CRIT', 't': 1, 'v': 3.25}, {'id': 'PEN', 't': 0, 'v': 0.66}, {'id': 'FIRE', 't': 2, 'v': 12.5}, {'id': 'MPREG', 't': 1, 'v': 4}],
        'sock': ['GEM01', None],                                                                # 兩孔：一顆寶石、一個空孔
        'set': 'SET05', 'my': 'MY03', 'lock': False,
        'rf': 3, 'rfv': [1.5, 0.25, 2], 'reroll': 4, 'note': '測試★裝備', 'x': {'a': [1, {'b': None}], 'f': 1e-07, 'big': 9007199254740991}}   # 洗鍊／其他欄位：伺服器必須原樣保存
def nou(g):
    return json.dumps({k: v for k, v in g.items() if k != 'u'}, ensure_ascii=False, separators=(',', ':'))
class U:
    def __init__(s, n, cls='swordsman', port=None, pw='secret1'):
        s.n = n; s.port = port; s.pw = pw
        s.tok = post('/api/acc/register', {'name': n, 'pw': pw, 'data': code(n, 1)}, port)[1]['token']; s.sid = 'sid_' + n
        s.created = post('/api/char/create', s.b(cname=n[:6], cls=cls, sex='m'), port); s.aid = None
    def bind(s, db=None):
        s.db = db or DBF; s.aid = q('SELECT id FROM accounts WHERE name=?', (s.n,), s.db)[0]['id']; return s
    def b(s, **k): return dict({'name': s.n, 'token': s.tok, 'sid': s.sid}, **k)
    def S(s): return json.loads(q('SELECT S FROM chars WHERE acc_id=?', (s.aid,), s.db)[0]['S'])
    def ver(s): return q('SELECT ver FROM chars WHERE acc_id=?', (s.aid,), s.db)[0]['ver']
    def gold(s): return q('SELECT gold FROM chars WHERE acc_id=?', (s.aid,), s.db)[0]['gold']
    def put(s, S):
        js = json.dumps(S, ensure_ascii=False, separators=(',', ':'))
        dbw('UPDATE chars SET S=?, gold=?, lv=?, ver=ver+1 WHERE acc_id=?', (js, int(S.get('gold') or 0), int(S.get('lv') or 1), s.aid), s.db)
        dbw("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)", (s.aid, 0, 'fixture', 0, int(S.get('gold') or 0), 'test', 0), s.db)
    def fix(s, **kw):
        S = s.S(); S.update(kw); s.put(S)
    def give(s, *gs, items=None):
        S = s.S(); us = []
        for g in gs:
            g = dict(g); g['u'] = int(S.get('uid') or 1); S['uid'] = g['u'] + 1; S.setdefault('gear', []).append(g); us.append(g['u'])
        for k, v in (items or {}).items():
            S.setdefault('items', {})[k] = int(S['items'].get(k) or 0) + v
        s.put(S); return us
    def mk(s, api, **k): return post('/api/market/' + api, s.b(**k), s.port)
    def sell_gear(s, u, unit, **k): return s.mk('sell', **dict(dict(kind='gear', u=u, unit=unit, rid=rid(), base=s.ver()), **k))
    def sell_item(s, c, qty, unit, **k): return s.mk('sell', **dict(dict(kind='item', code=c, qty=qty, unit=unit, rid=rid(), base=s.ver()), **k))
    def buy(s, lid, total, ver=1, **k): return s.mk('buy', **dict(dict(id=lid, total=total, ver=ver, rid=rid(), base=s.ver()), **k))
    def claim(s, ids='all'): return s.mk('claim', ids=ids, rid=rid(), base=s.ver())
    def pend(s): return s.mk('pending')[1].get('list', [])
    def cnt(s, c): return int((s.S().get('items') or {}).get(c) or 0)
MKT = ('mk_listings', 'mk_pending', 'items')

# ============================================================ 資料庫升級（前一版 → v24）
def upgrade_from_ref():
    """前一版伺服器建庫（2 帳號＋角色，有金幣、裝備、物品、信箱、帳本）→ 新版伺服器啟動兩次"""
    if not os.path.exists(os.path.join(REF, 'tools', 'rank_server.py')):
        print('SKIP 前一版 repo 不存在：' + REF); return
    d = tempfile.mkdtemp(prefix='mk24a_old_'); db = os.path.join(d, 'game.db'); p2 = PORT + 1
    shutil.copy(os.path.join(REF, 'tools', 'rank_server.py'), d)
    with open(os.path.join(d, 'flags.json'), 'w') as fp:
        json.dump({'auth': True}, fp)
    env = dict(os.environ, RANK_PORT=str(p2), RANK_GAME_DIR=REF, RANK_WORKERS='1', RANK_DB=db)
    old = start(os.path.join(d, 'rank_server.py'), env)
    try:
        if not wait_up(p2):
            ok('升級：前一版伺服器啟動', False); return
        X = U('upgA', port=p2).bind(db); Y = U('upgB', 'mage', port=p2).bind(db)
        X.fix(lv=22, gold=43210); Y.fix(lv=17, gold=987)
        X.give(dict(RICH), gear('SWORD', 12, 2), items={'MAT011': 77, 'GEM01': 3, 'pot': 9}); Y.give(gear('RING', 15, 5, my='MY01'), items={'MAT013': 5})
        dbw("INSERT INTO mail(acc_id,kind,gold,item,gid,note,state,created) VALUES(?,?,?,?,?,?,'new',?)", (Y.aid, 'gift', 55, None, None, '測試信件', 1), db)
        pre_tabs = {r['name'] for r in q("SELECT name FROM sqlite_master WHERE type='table'", db=db)}
    finally:
        stop(old)
    ok('升級：前一版資料庫沒有 mk_* 表、有 2 個角色', not [t for t in pre_tabs if t.startswith('mk_')] and len(q('SELECT 1 FROM chars', db=db)) == 2, pre_tabs)
    upgrade_check('前一版建庫', db, [(X, 43210, 22), (Y, 987, 17)], p2)
def upgrade_check(label, db, users, p2):
    core = ('chars', 'accounts', 'items', 'ledger', 'mail')
    before, cols = dump(db); pre = set(before)
    gold0 = q('SELECT acc_id, gold, lv, ver, S FROM chars ORDER BY acc_id', db=db)
    d = tempfile.mkdtemp(prefix='mk24a_new_')                       # 新版伺服器；flags.json 與正式服相同：只開 auth，沒有 market 鍵（＝預設關閉）
    for f in ('rank_server.py', 'db_admin.py'):
        shutil.copy(os.path.join(ROOT, 'tools', f), d)
    with open(os.path.join(d, 'flags.json'), 'w') as fp:
        json.dump({'auth': True}, fp)
    env = dict(os.environ, RANK_PORT=str(p2), RANK_GAME_DIR=ROOT, RANK_WORKERS='1', RANK_DB=db)
    mids = []
    for i in range(3 if users else 2):                              # 啟動兩次（不發任何玩家請求）後比對；第三次才做登入檢查（登入／接管工作階段本來就會寫 sessions、chars.sess）
        p = start(os.path.join(d, 'rank_server.py'), env)
        try:
            up = wait_up(p2, sim=False); cfg = get('/api/config', p2) if up else {}
            if i == 0:
                first = (up, cfg)
            if i == 2:
                if users:
                    X = users[0][0]
                    lg = post('/api/acc/login', {'name': X.n, 'pw': X.pw}, p2)
                    tok = lg[1].get('token'); st = post('/api/char/state', {'name': X.n, 'token': tok, 'sid': 's2'}, p2)
                    sr = post('/api/market/search', {'name': X.n, 'token': tok}, p2); pe = post('/api/market/pending', {'name': X.n, 'token': tok}, p2)
        finally:
            stop(p)
        if i < 2:
            mids.append(dump(db, [t for t in before], cols)[0])
    after = mids[-1]
    tabs = {r['name'] for r in q("SELECT name FROM sqlite_master WHERE type IN ('table','index','trigger')", db=db)}
    diff_core = [t for t in core if t in before and before[t] != after[t]]
    diff_other = sorted(t for t in before if t not in core and before[t] != after[t])
    ok('升級（%s）：新版啟動正常、market 開關仍為關閉' % label, first[0] and first[1].get('flags', {}).get('market') is False and first[1].get('market', {}).get('lv') == 15, first)
    ok('升級（%s）：chars／accounts／items／ledger／mail 既有資料列逐位元組相同（啟動兩次）' % label, not diff_core and all(t in before for t in core) and mids[0] == mids[1],
       (diff_core, {t: (before[t], after[t]) for t in diff_core}))
    allowed = {'settle', 'sessions', 'meta', 'events', 'idem'}        # 啟動本身會寫的管理表（每日結算列、登入測試的 session）
    ok('升級（%s）：其他既有資料表只有管理性質的表可能變動：%s' % (label, diff_other or '無'), set(diff_other) <= allowed, diff_other)
    ok('升級（%s）：新增 mk_* 表、索引、觸發器' % label, {'mk_listings', 'mk_pending', 'mk_log', 'mk_admin', 'ux_mkl_gid', 'ux_mkp_goods', 'ux_mkp_gold', 'ux_mkp_gid', 'tg_mkl_closed', 'tg_mkl_nodel', 'tg_mkp_done', 'tg_mkp_nodel'} <= tabs
       and not [t for t in pre if t not in tabs], sorted(t for t in tabs if 'mk' in t))
    gold1 = q('SELECT acc_id, gold, lv, ver, S FROM chars ORDER BY acc_id', db=db)
    ok('升級（%s）：玩家金幣、等級、版本、存檔（含裝備與物品）不變；mk 表為空' % label, gold0 == gold1 and all(not q('SELECT 1 FROM %s' % t, db=db) for t in ('mk_listings', 'mk_pending', 'mk_log')), len(gold1))
    if users:
        okg = all(x.gold() == g and x.S().get('lv') == lv for x, g, lv in users)
        S = json.loads(st[1].get('S') or '{}')
        ok('升級（%s）：舊帳號可登入新版，角色狀態與金幣、豐富裝備物件完整；交易所關閉時 search 回 feature off、pending 可查' % label,
           okg and lg[0] == 200 and st[0] == 200 and st[1].get('gold') == users[0][1] and any(nou(g) == nou(RICH) for g in S.get('gear', [])) and S['items'].get('MAT011') == 77
           and (sr[0], sr[1].get('error')) == (403, 'feature off') and pe[0] == 200 and pe[1].get('list') == [], (lg[0], st[0], sr, pe))
    rc, out = admin('market-audit', db=db)
    ok('升級（%s）：升級後 market-audit 通過' % label, rc == 0 and 'market-audit ok' in out, out[-300:])
def upgrade_from_prod():
    if not os.path.exists(PROD):
        print('SKIP 正式庫副本來源不存在：' + PROD); return
    d = tempfile.mkdtemp(prefix='mk24a_prod_'); db = os.path.join(d, 'game.db')
    sig = lambda: [(f, os.path.getsize(f), os.path.getmtime(f), hashlib.sha256(open(f, 'rb').read()).hexdigest()) for f in (PROD, PROD + '-wal') if os.path.exists(f)]
    s0 = sig()
    for ext in ('', '-wal'):                                        # 來源唯讀：只複製（不對來源開 sqlite 連線）
        if os.path.exists(PROD + ext):
            shutil.copy(PROD + ext, db + ext)
    upgrade_check('正式庫副本', db, None, PORT + 1)
    ok('升級（正式庫副本）：來源檔未被更動', sig() == s0)

# ============================================================ 主流程
def main():
    T = {'list': [], 'sold': [], 'unclaimed': {}}                    # 自己的帳：所有成功上架的 total、成交的 total、各賣家未領所得
    def sell(x, kind, *a, **k):
        c, j = (x.sell_gear if kind == 'gear' else x.sell_item)(*a, **k)
        if c == 200:
            T['list'].append(a[-1] * (a[1] if kind == 'item' else 1))
        return c, j
    def buy(x, seller, lid, total, **k):
        c, j = x.buy(lid, total, **k)
        if c == 200:
            T['sold'].append(total); T['unclaimed'][seller.n] = T['unclaimed'].get(seller.n, 0) + total - TAX(total)
        return c, j
    def claim(x, ids='all'):
        c, j = x.claim(ids)
        if c == 200 and ids == 'all' and not j.get('left'):
            T['unclaimed'][x.n] = 0
        return c, j
    A = U('mkaA').bind(); B = U('mkaB', 'mage').bind(); C = U('mkaC').bind(); D = U('mkaD').bind()
    ok('建角成功', all(x.created[0] == 200 for x in (A, B, C, D)), A.created)
    for x in (A, B, C):
        x.fix(lv=20, gold=1_000_000)
    D.fix(lv=20, gold=50)
    ALLU = (A, B, C, D); G0 = sum(x.gold() for x in ALLU)
    # ---------- 定期掃描用的掛單：先建立並把期限改到過去，之後不呼叫任何會即時掃描的 API，直到確認背景掃描處理 ----------
    A.give(items={'MAT011': 2000, 'IT011': 50})
    c, j = sell(A, 'item', 'MAT011', 10, 5); Lsw = j.get('listing')
    dbw('UPDATE mk_listings SET expires=? WHERE id=?', (int(time.time() * 1000) - 5000, Lsw)); t_sw = time.time()
    upgrade_from_ref(); upgrade_from_prod()                         # 這段時間主伺服器沒有任何交易所請求
    row = None
    while time.time() - t_sw < 75:
        row = q('SELECT state FROM mk_listings WHERE id=?', (Lsw,))[0]
        if row['state'] != 'open': break
        time.sleep(1)
    pe = q('SELECT * FROM mk_pending WHERE listing=?', (Lsw,))
    ok('到期：背景定期掃描（每分鐘，無任何玩家請求）把過期掛單退回賣家待領取（%.0f 秒內）' % (time.time() - t_sw), row['state'] == 'expired' and len(pe) == 1 and pe[0]['acc_id'] == A.aid and pe[0]['reason'] == 'expired' and pe[0]['qty'] == 10, (row, pe))

    # ---------- 1／3／4：裝備上架→購買→雙方領取；全部屬性保存；賣家離線 ----------
    uR, uG2, uG3, uLock = A.give(dict(RICH), gear('B_HEAVY', 20, 3, p=3), gear('RING', 15, 4), gear('SWORD', 12, 2, lock=True))
    rich = [g for g in A.S()['gear'] if g['u'] == uR][0]
    c, j = sell(A, 'gear', uR, 12345); L1 = j.get('listing')
    ok('[1] 裝備上架：上架費 ceil(123.45)=124', c == 200 and j.get('fee') == 124 == FEE(12345), (c, str(j)[:200]))
    lo = post('/api/acc/logout', A.b()); va, ga = A.ver(), A.gold()
    off = A.mk('mine')
    ok('[4] 賣家登出（離線）：權杖失效', off[0] in (401, 403) and not q('SELECT 1 FROM sessions WHERE acc_id=?', (A.aid,)), (lo, off))
    c, j = B.mk('search', cat='weapon', sort='new'); row = [x for x in j.get('list', []) if x['id'] == L1]
    ok('[3] search 顯示的裝備物件與原物件 JSON 完全相同（強化、每條詞條 id／值、孔與寶石、套裝、神話、模板 id、洗鍊等其他欄位）',
       row and json.dumps(row[0]['item'], ensure_ascii=False) == json.dumps(rich, ensure_ascii=False) and (row[0]['code'], row[0]['set'], row[0]['myth'], row[0]['r'], row[0]['lv']) == ('STAFF_030', 'SET05', 'MY03', 5, 30) and '+7' in row[0]['n'], row)
    gb = B.gold(); c, j = buy(B, A, L1, 12345); pid = j.get('pending')
    pl = [p for p in B.pend() if p['id'] == pid]
    ok('[1] 買家購買：扣 12345、商品進買家待領取（物件相同）', c == 200 and B.gold() == gb - 12345 and pl and json.dumps(pl[0]['item'], ensure_ascii=False) == json.dumps(rich, ensure_ascii=False), (c, str(j)[:200]))
    ok('[4] 賣家離線成交：賣家存檔版本與金幣完全沒動、所得 11727 在待領取', A.ver() == va and A.gold() == ga and q("SELECT gold FROM mk_pending WHERE listing=? AND kind='gold' AND state='new'", (L1,)) == [{'gold': 12345 - 618}] and TAX(12345) == 618)
    c, j = claim(B); got = [g for g in B.S()['gear'] if g.get('id') == 'STAFF_030' and g.get('p') == 7]
    ok('[1][3] 買家領取：背包內的裝備除 u 外逐位元組相同、欄位順序相同', c == 200 and len(got) == 1 and nou(got[0]) == nou(rich) and list(got[0]) == list(rich) and got[0]['u'] != 0, (c, got))
    lg = post('/api/acc/login', {'name': A.n, 'pw': 'secret1'}); A.tok = lg[1].get('token')
    c, j = claim(A)
    ok('[4] 賣家重新登入後領取所得 +11727', lg[0] == 200 and c == 200 and A.gold() == ga + 11727 + 0 and A.cnt('MAT011') == 2000, (lg[0], c, A.gold() - ga, str(j)[:200]))   # 同時領回定期掃描退回的 10 個 MAT011
    # ---------- 2：批量素材 ----------
    ga, gb, mb = A.gold(), B.gold(), B.cnt('MAT011')
    c, j = sell(A, 'item', 'MAT011', 999, 3); L2 = j.get('listing')
    c2, j2 = buy(B, A, L2, 2997, qty=1, unit=1)                     # 多帶的 qty／unit 不會造成拆單或改價
    c3, j3 = claim(B); c4, j4 = claim(A)
    ok('[2] 批量素材 999 個×3：整筆成交（不拆單），買家 +999、賣家 −999，金流 −30 上架費、+2847 所得', (c, c2, c3, c4) == (200,) * 4 and j.get('fee') == 30 and B.cnt('MAT011') == mb + 999 and A.cnt('MAT011') == 2000 - 999
       and B.gold() == gb - 2997 and A.gold() == ga - 30 + 2997 - 150, (c, c2, c3, c4, B.cnt('MAT011'), A.gold() - ga))
    c, j = sell(A, 'item', 'MAT011', 1000, 3)
    ok('[2] 數量 1000（超過單筆上限 999）拒絕', (c, j.get('error')) == (400, 'bad qty'), (c, j))
    # ---------- 5：下架與到期退回（裝備原物件） ----------
    g2 = [g for g in A.S()['gear'] if g['u'] == uG2][0]; ga = A.gold()
    c, j = sell(A, 'gear', uG2, 500); L3 = j.get('listing'); c2, j2 = A.mk('cancel', id=L3, rid=rid()); c3, j3 = claim(A)
    back = [g for g in A.S()['gear'] if nou(g) == nou(g2)]
    ok('[5] 下架：商品回賣家待領取，領回後物件相同；上架費 5 不退', (c, c2, c3) == (200,) * 3 and j2.get('state') == 'cancel' and len(back) == 1 and A.gold() == ga - 5, (c, j2, c3))
    c, j = sell(A, 'gear', back[0]['u'], 500); L4 = j.get('listing'); dbw('UPDATE mk_listings SET expires=? WHERE id=?', (int(time.time() * 1000) - 1, L4))
    mine = A.mk('mine')[1]; st4 = [x['state'] for x in mine['list'] if x['id'] == L4]
    c3, j3 = claim(A); back = [g for g in A.S()['gear'] if nou(g) == nou(g2)]
    ok('[5] 到期（賣家開啟「我的上架」時即時處理）：expired、商品回待領取、領回後物件相同、上架費不退', st4 == ['expired'] and c3 == 200 and len(back) == 1 and A.gold() == ga - 10, (st4, c3))
    uG2 = back[0]['u']
    # ---------- 6：背包已滿 ----------
    c, j = sell(A, 'gear', uG2, 700); L5 = j.get('listing'); c, j = buy(C, A, L5, 700); pidC = j.get('pending')
    S = C.S(); n0 = len(S['gear']); S['gear'] += [dict(gear('RING', 5, 0), u=800000 + i) for i in range(100 - n0)]; C.put(S)
    snap = q('SELECT * FROM mk_pending WHERE id=?', (pidC,)); c, j = claim(C)
    ok('[6] 背包已滿：409 bag full，待領取列完全不變、物品仍在', (c, j.get('error')) == (409, 'bag full') and q('SELECT * FROM mk_pending WHERE id=?', (pidC,)) == snap and len(C.pend()) == 1 and len(C.S()['gear']) == 100, (c, j))
    S = C.S(); S['gear'] = [g for g in S['gear'] if g['u'] < 800000]; C.put(S); c, j = claim(C)
    ok('[6] 清出空間後領取成功、物件相同', c == 200 and [1 for g in C.S()['gear'] if nou(g) == nou(g2)] == [1] and not C.pend(), (c, str(j)[:200]))
    # ---------- 7：金幣不足 ----------
    c, j = sell(A, 'item', 'IT011', 3, 17); L6 = j.get('listing')    # total 51
    sD = (D.gold(), D.ver(), D.S()); c, j = D.buy(L6, 51)
    ok('[7] 金幣不足（50 < 51）：409 not enough gold，買家存檔不變、掛單仍 open、沒有待領取', (c, j.get('error')) == (409, 'not enough gold') and (D.gold(), D.ver(), D.S()) == sD
       and q('SELECT state FROM mk_listings WHERE id=?', (L6,))[0]['state'] == 'open' and not q('SELECT 1 FROM mk_pending WHERE listing=?', (L6,)), (c, j))
    D.fix(gold=51); G0 += 1; c, j = buy(D, A, L6, 51)
    ok('[7] 金幣剛好足夠（51）：成交、餘額 0', c == 200 and D.gold() == 0, (c, str(j)[:200]))
    D.fix(gold=500); G0 += 500; claim(D)
    # ---------- 8：不可交易 ----------
    try:
        W = json.load(open(WL, encoding='utf-8'))
    except Exception:
        W = None
    exc = sorted(W['excluded']) if W else ['MAT016', 'MAT026', 'MAT036', 'MAT046', 'MAT056', 'MAT066', 'MAT076', 'MAT086', 'MAT096', 'MAT106', 'dust', 'mark6', 'tok']
    D.give(items=dict({k: 5 for k in exc}, MAT011=5)); S0 = D.S(); n0 = len(q('SELECT 1 FROM mk_listings')); bad = []
    for cd in exc + ['UNKNOWN_X', 'mat011', 'MAT011 ', 'MAT0111', '__proto__', 'constructor', 'gold', 'title_pioneer', 'cos_azure']:
        for qty in (1, 5):
            c, j = D.sell_item(cd, qty, 50)
            if (c, j.get('error')) != (400, 'not tradable'): bad.append((cd, qty, c, j))
    ok('[8] 每個排除代碼（%d 個：活動徽章 tok、終局印記 mark6、星塵 dust、10 個首領印記 MATzz6）與未知代碼全部拒絕 not tradable，存檔不變、沒有掛單' % len(exc),
       not bad and len(exc) == 13 and {'tok', 'mark6', 'dust'} <= set(exc) and len([x for x in exc if re.fullmatch(r'MAT\d\d6', x)]) == 10 and D.S() == S0 and len(q('SELECT 1 FROM mk_listings')) == n0, bad)
    out, err = pyrun("import sys,json;sys.path.insert(0,sys.argv[1]);import rank_server as rs;print(json.dumps({'items':{k:list(v) for k,v in rs.MK_ITEMS.items()},'exc':sorted(rs.MK_EXCLUDED),'types':{k:v[1] for k,v in rs.MK_TYPES.items()}},ensure_ascii=False))")
    try: SV = json.loads(out.splitlines()[-1])
    except Exception: SV = None
    if W and SV:
        ok('[8] 伺服器白名單＝WHITELIST.json：物品 %d 個（代碼、名稱、分類）、排除 13 個、裝備 22 類；白名單與排除清單不重疊' % len(SV['items']),
           {k: [v['n'], v['cat']] for k, v in W['items'].items()} == SV['items'] and sorted(W['excluded']) == SV['exc'] and {k: v['cat'] for k, v in W['gear']['types'].items()} == SV['types'] and len(SV['types']) == 22
           and not set(SV['items']) & set(SV['exc']), (len(W['items']), len(SV['items'])))
    else:
        print('SKIP 白名單對照（找不到 %s 或無法匯入伺服器表）' % WL, err[-200:])
    # ---------- 9：穿戴中／鎖定 ----------
    SA = A.S(); eq_u = [u for u in (SA.get('eq') or {}).values() if u]
    r1 = A.sell_gear(eq_u[0], 100) if eq_u else (0, {}); r2 = A.sell_gear(uLock, 100)
    ok('[9] 穿戴中 equipped、鎖定 locked 拒絕；裝備仍在背包', eq_u and (r1[0], r1[1].get('error')) == (409, 'equipped') and (r2[0], r2[1].get('error')) == (409, 'locked') and A.S() == SA, (r1, r2))
    # ---------- 15：負數／非法數字 ----------
    c, j = sell(A, 'gear', uG3, 900); L7 = j.get('listing'); bad = []; snapA, snapB = (A.gold(), A.S()), (B.gold(), B.S())
    for v in (-1, 0, 1.5, '5', True, None, [1], {'a': 1}, 10 ** 30, -10 ** 30, 2 ** 63):
        c, j = B.buy(v, 900);
        if c == 200 or j.get('error') not in ('bad request', 'no item', 'sold out'): bad.append(('buy id', v, c, j))
        c, j = B.buy(L7, v)
        if c == 200 or j.get('error') not in ('bad price', 'price changed'): bad.append(('buy total', v, c, j))
        c, j = B.buy(L7, 900, ver=v)
        if c == 200 or j.get('error') not in ('bad request', 'price changed'): bad.append(('buy ver', v, c, j))
        c, j = A.mk('cancel', id=v, rid=rid())
        if c == 200: bad.append(('cancel id', v, c, j))
        c, j = B.claim([v])
        if c == 200: bad.append(('claim id', v, c, j))
        c, j = A.sell_gear(v, 100)
        if c == 200: bad.append(('sell u', v, c, j))
        c, j = A.sell_item('MAT011', v, 50)
        if c == 200 and v != 1: bad.append(('sell qty', v, c, j))
        c, j = A.sell_item('MAT011', 5, v)
        if c == 200: bad.append(('sell unit', v, c, j))
        c, j = A.mk('sell', kind='item', code='MAT011', qty=5, unit=50, rid=rid(), base=v)
        if c == 200: bad.append(('sell base', v, c, j))
    for body in ('{"id":%d,"total":-900,"ver":1}', '{"id":%d,"total":9e2,"ver":1}', '{"id":%d,"total":Infinity,"ver":1}', '{"id":%d,"total":-Infinity,"ver":1}', '{"id":%d,"total":NaN,"ver":1}', '{"id":%d,"total":900,"ver":1e0}'):
        raw = '{"name":"%s","token":"%s","rid":"%s","base":%d,%s' % (B.n, B.tok, rid(), B.ver(), (body % L7)[1:])
        hc = http.client.HTTPConnection('127.0.0.1', PORT, timeout=20); hc.request('POST', '/api/market/buy', raw, {'Content-Type': 'application/json'}); rr = hc.getresponse(); rb = rr.read(); hc.close()
        if rr.status == 200: bad.append(('raw', body, rb[:100]))
    ok('[15] 負數、零、小數、字串、布林、null、陣列、物件、超大數、NaN／Infinity 用在 id／total／ver／u／qty／unit／base／領取 id：全部拒絕',
       not bad and (A.gold(), A.S()) == snapA and (B.gold(), B.S()) == snapB and q('SELECT state FROM mk_listings WHERE id=?', (L7,))[0]['state'] == 'open', bad[:6])
    # ---------- 伺服器時間 ----------
    src = open(os.path.join(tmp, 'rank_server.py'), encoding='utf-8').read()
    seg = src[src.index('v24.0 冒險者交易所'):src.index('def mail_put(')]
    keys = set(re.findall(r"""\bd\.get\(\s*['"]([^'"]+)['"]""", seg)) | set(re.findall(r"""\bd\[\s*['"]([^'"]+)['"]\s*\]""", seg))
    timey = {k for k in keys if re.search(r'time|ts$|^t$|now|expire|created|closed|date|clock|hours', k, re.I)}
    ok('到期只用伺服器時間：交易所程式讀取的請求欄位＝%s，沒有任何時間欄位' % sorted(keys), keys and not timey and keys <= {'cat', 'q', 'lvMin', 'lvMax', 'r', 'set', 'myth', 'wear', 'sort', 'page', 'kind', 'u', 'unit', 'code', 'qty', 'rid', 'base', 'id', 'total', 'ver', 'ids'}, (keys, timey))
    far = int(time.time() * 1000) + 10 ** 12; t0 = int(time.time() * 1000)
    c, j = sell(A, 'item', 'MAT011', 10, 6, now=far, ts=far, t=far, created=1, expires=far, closed=1, hours=99999, time=far); L8 = j.get('listing'); t1 = int(time.time() * 1000)
    r8 = q('SELECT created, expires FROM mk_listings WHERE id=?', (L8,))[0]
    ok('客戶端送 now／ts／created／expires／hours 無效：created＝伺服器時間、expires＝created+72h', c == 200 and t0 <= r8['created'] <= t1 and r8['expires'] - r8['created'] == 72 * 3600000, (c, r8))
    dbw('UPDATE mk_listings SET expires=? WHERE id=?', (int(time.time() * 1000) - 1, L8))
    gb = B.gold(); c, j = B.buy(L8, 60, now=1, ts=1, t=1, expires=far, time=1)
    ok('已過期的掛單：客戶端謊報較早的時間仍買不到（expired，不扣款）', (c, j.get('error')) == (409, 'expired') and B.gold() == gb and q('SELECT state FROM mk_listings WHERE id=?', (L8,))[0]['state'] == 'expired', (c, j))
    c, j = claim(A)
    # ---------- 到期掃描可重複 ----------
    c, j = sell(A, 'item', 'MAT011', 10, 7); L9 = j.get('listing'); c, j = sell(A, 'item', 'MAT011', 10, 8); L10 = j.get('listing')
    dbw('UPDATE mk_listings SET expires=? WHERE id IN (?,?)', (int(time.time() * 1000) - 1, L9, L10))
    SW = "import sys;sys.path.insert(0,sys.argv[1]);import rank_server as rs\nfor i in range(3):\n with rs.tx() as c:\n  print(rs.market_expire(c))"
    out, err = pyrun(SW)
    ok('到期掃描連續執行 3 次：第一次處理 2 張，之後回 0；每張掛單恰好一筆退回', out.split() == ['2', '0', '0'] and q('SELECT listing, COUNT(*) n FROM mk_pending WHERE listing IN (?,?) GROUP BY listing', (L9, L10)) == [{'listing': L9, 'n': 1}, {'listing': L10, 'n': 1}], (out, err[-300:]))
    c, j = claim(A)
    # ---------- 18：關閉交易所 ----------
    c, j = sell(A, 'item', 'MAT011', 20, 9); L11 = j.get('listing'); c, j = sell(A, 'item', 'MAT011', 20, 10); L12 = j.get('listing')
    c, j = buy(B, A, L12, 200)                                       # B 有未領商品、A 有未領所得
    snap = dump(DBF, MKT)[0]; golds = [x.gold() for x in ALLU]; n_adm = len(q('SELECT 1 FROM mk_admin'))
    rc, o = admin('market-pause', 'on'); cfg = get('/api/config')
    ok('[18] market-pause on：開關關閉；mk_listings／mk_pending／items 逐列不變、玩家金幣不變、寫入稽核列', rc == 0 and cfg['flags']['market'] is False and dump(DBF, MKT)[0] == snap and [x.gold() for x in ALLU] == golds
       and q('SELECT action FROM mk_admin ORDER BY id DESC LIMIT 1')[0]['action'] == 'pause' and len(q('SELECT 1 FROM mk_admin')) == n_adm + 1, (rc, o))
    r_ = {'search': C.mk('search'), 'sell': A.sell_item('MAT011', 10, 5), 'buy': C.buy(L11, 180)}
    ok('[18] 關閉時 search／sell／buy 回 feature off，資產不變', all(v[0] == 403 and v[1].get('error') == 'feature off' for v in r_.values()) and dump(DBF, MKT)[0] == snap and [x.gold() for x in ALLU] == golds, r_)
    m = A.mk('mine'); p = B.mk('pending'); lgx = B.mk('log'); mb = B.cnt('MAT011'); ga = A.gold()
    c1, j1 = claim(B); c2, j2 = claim(A); c, j = sell(A, 'item', 'MAT011', 20, 11) if False else (0, {})
    ok('[18] 關閉時 mine／pending／log 可查、買家可領商品、賣家可領所得', (m[0], p[0], lgx[0], c1, c2) == (200,) * 5 and B.cnt('MAT011') == mb + 20 and A.gold() == ga + 190 and any(x['id'] == L11 and x['state'] == 'open' for x in m[1]['list']), (m[0], p[0], c1, c2))
    snap2 = dump(DBF, MKT)[0]
    rc, o = admin('market-pause', 'off'); cfg = get('/api/config')
    ok('[18] market-pause off：恢復後 open 掛單仍在且可購買；切換本身不動託管與待領取', rc == 0 and cfg['flags']['market'] is True and dump(DBF, MKT)[0] == snap2 and q('SELECT action FROM mk_admin ORDER BY id DESC LIMIT 1')[0]['action'] == 'resume'
       and buy(C, A, L11, 180)[0] == 200, (rc, o))
    rc, o = admin('market-pause', 'maybe'); ok('market-pause 參數錯誤 → 用法說明、結束碼 1、開關不變', rc == 1 and get('/api/config')['flags']['market'] is True, (rc, o))
    # ---------- 管理：list／log／pending／stats ----------
    c, j = sell(A, 'item', 'MAT011', 5, 100); L13 = j.get('listing')    # open：L7（裝備 900）＋L13（物品 5×100）
    sts = {s: admin('market-list', s) for s in ('open', 'sold', 'cancel', 'expired', 'all')}
    dbn = {s: q("SELECT COUNT(*) n FROM mk_listings WHERE state=?", (s,))[0]['n'] for s in ('open', 'sold', 'cancel', 'expired')}
    ok('market-list open|sold|cancel|expired|all：筆數與狀態正確', all(v[0] == 0 for v in sts.values()) and all(len(jl(sts[s][1])) == dbn[s] and all(x['state'] == s for x in jl(sts[s][1])) for s in dbn)
       and len(jl(sts['all'][1])) == sum(dbn.values()) and len(jl(admin('market-list', 'all', 3)[1])) == 3 and sorted(x['id'] for x in jl(sts['open'][1])) == [L7, L13], {s: (v[0], len(jl(v[1]))) for s, v in sts.items()})
    la = admin('market-log'); lb = admin('market-log', B.n); lb2 = admin('market-log', B.n, 2); lx = admin('market-log', 'nobody_here')
    ok('market-log [帳號] [n]：全部／指定帳號／筆數上限；不存在的帳號不會當成「全部」', la[0] == 0 and lb[0] == 0 and len(jl(la[1])) == min(100, len(q('SELECT 1 FROM mk_log'))) and jl(lb[1]) and all(x['acc_id'] == B.aid for x in jl(lb[1]))
       and len(jl(lb[1])) == len(q('SELECT 1 FROM mk_log WHERE acc_id=?', (B.aid,))) and len(jl(lb2[1])) == 2 and not jl(lx[1]), (la[0], lb[0], lx))
    pa = admin('market-pending'); pc = admin('market-pending', C.n); pb = admin('market-pending', B.n)
    ok('market-pending [帳號]：只列未領取；C 有一筆商品、A 有一筆所得、B 沒有', pa[0] == 0 and len(jl(pa[1])) == len(q("SELECT 1 FROM mk_pending WHERE state='new'")) == 2 and [(x['acc_id'], x['kind'], x['qty']) for x in jl(pc[1])] == [(C.aid, 'item', 20)] and not jl(pb[1]), (pa, pc, pb))
    rc, o = admin('market-stats'); st = (jl(o) or [{}])[0]
    fees = sum(FEE(t) for t in T['list']); taxes = sum(TAX(t) for t in T['sold']); unc = sum(T['unclaimed'].values())
    exp = {'listings': len(T['list']), 'sold': len(T['sold']), 'open': 2, 'volume': sum(T['sold']), 'fees': fees, 'taxes': taxes, 'recycled': fees + taxes, 'escrow_gear': 1, 'escrow_item_qty': 5, 'escrow_ask': 1400,
           'pending_rows': 2, 'pending_gold': unc, 'pending_gear': 0, 'pending_item_qty': 20, 'claimed_gold': sum(T['sold']) - taxes - unc, 'flag_market': True}
    ok('market-stats：成交量 %d、回收金幣 %d（上架費 %d＋成交稅 %d）、open 2、託管與待領取總量——與測試自己記的帳一致' % (exp['volume'], exp['recycled'], fees, taxes),
       rc == 0 and all(st.get(k) == v for k, v in exp.items()) and st['cancel'] + st['expired'] == len(T['list']) - len(T['sold']) - 2 and unc == 171, {k: (st.get(k), v) for k, v in exp.items() if st.get(k) != v})
    G1 = sum(x.gold() for x in ALLU)
    ok('全體金幣守恆（自己記帳）：期末 ＝ 期初 − 上架費 − 成交稅 − 未領所得', G1 == G0 - fees - taxes - unc, (G0, G1, fees, taxes, unc))
    # ---------- 管理：flag（只標記） ----------
    for i in range(3):                                               # 同一對買賣 3 次成交 → pair frequency
        c, j = sell(A, 'item', 'IT011', 1, 600000 if i == 0 else 20); buy(B, A, j.get('listing'), 600000 if i == 0 else 20)
    snapF = dump(DBF, ('mk_listings', 'mk_pending', 'items', 'chars', 'ledger', 'mk_log', 'accounts'))[0]; n_adm = len(q('SELECT 1 FROM mk_admin'))
    rc, o = admin('market-flag'); fl = jl(o); rc2, o2 = admin('market-flag', 10 ** 9); rc3, o3 = admin('market-flag', 1)
    ok('market-flag：標出高價成交（≥500000）與同一對買賣頻繁成交；門檻可調', rc == 0 and [x['total'] for x in fl if x['flag'] == 'high price'] == [600000] and any(x['flag'] == 'pair frequency' and (x['seller'], x['buyer']) == (A.aid, B.aid) and x['trades'] >= 3 for x in fl)
       and not [x for x in jl(o2) if x['flag'] == 'high price'] and len([x for x in jl(o3) if x['flag'] == 'high price']) == len(T['sold']), (rc, o[:400]))
    ok('market-flag 只標記：掛單、待領取、裝備索引、角色、帳本、交易紀錄、帳號逐列不變（沒有沒收任何資產），只多 3 筆稽核列', dump(DBF, tuple(snapF))[0] == snapF and len(q("SELECT 1 FROM mk_admin WHERE action='flag'")) >= 3 and len(q('SELECT 1 FROM mk_admin')) == n_adm + 3)
    # ---------- 管理：delist ----------
    sold_id = q("SELECT id FROM mk_listings WHERE state='sold' LIMIT 1")[0]['id']; snapD = dump(DBF, MKT + ('mk_admin', 'mk_log'))[0]
    rs_ = [admin('market-delist', sold_id, 'x'), admin('market-delist', L3, 'x'), admin('market-delist', L4, 'x'), admin('market-delist', 999999, 'x')]
    ru = [admin('market-delist', L13), admin('market-delist', 'abc', 'x'), admin('market-delist', '-1', 'x'), admin('market-delist')]
    ok('market-delist：已售出／已下架／已到期／不存在的掛單拒絕（結束碼 2）；缺原因或非數字 id → 用法（結束碼 1）；資料完全不變', [x[0] for x in rs_] == [2, 2, 2, 2] and [x[0] for x in ru] == [1, 1, 1, 1] and dump(DBF, tuple(snapD))[0] == snapD, (rs_, ru))
    c, j = sell(A, 'gear', uG3, 900) if False else (0, {})           # L7 仍 open（裝備 uG3）
    g3 = json.loads(q('SELECT item FROM mk_listings WHERE id=?', (L7,))[0]['item']); gA, vA = A.gold(), A.ver()
    rc, o = admin('market-delist', L7, '測試', '違規', '價格'); pd = q('SELECT * FROM mk_pending WHERE listing=?', (L7,)); ad = q("SELECT * FROM mk_admin WHERE action='delist' AND listing=?", (L7,))
    m7 = q('SELECT * FROM mk_listings WHERE id=?', (L7,))[0]
    ok('market-delist（open 裝備）：退回「原賣家」待領取恰好一筆（reason=admin）、不沒收、不動賣家存檔、稽核列含原因', rc == 0 and len(pd) == 1 and pd[0]['acc_id'] == A.aid == m7['seller'] and pd[0]['reason'] == 'admin' and pd[0]['kind'] == 'gear' and pd[0]['state'] == 'new'
       and m7['state'] == 'cancel' and '測試 違規 價格' in (m7['why'] or '') and len(ad) == 1 and ad[0]['detail'] == '測試 違規 價格' and ad[0]['acc_id'] == A.aid and (A.gold(), A.ver()) == (gA, vA)
       and q('SELECT state, acc_id FROM items WHERE gid=?', (m7['gid'],)) == [{'state': 'pending', 'acc_id': A.aid}], (rc, o, pd, ad))
    rc2, o2 = admin('market-delist', L7, 'again'); c, j = B.buy(L7, 900)
    ok('market-delist 重複執行拒絕、仍只有一筆待領取、一筆稽核列；被下架的掛單買不到', rc2 == 2 and len(q('SELECT 1 FROM mk_pending WHERE listing=?', (L7,))) == 1 and len(q("SELECT 1 FROM mk_admin WHERE action='delist' AND listing=?", (L7,))) == 1 and (c, j.get('error')) == (409, 'sold out'), (rc2, o2, c, j))
    lgA = A.mk('log')[1]['list']; c, j = claim(A)
    ok('被強制下架的賣家：交易紀錄有 admin 一筆、可領回原裝備（物件相同）', [x for x in lgA if x['type'] == 'admin' and x['listing'] == L7] and c == 200 and [1 for g in A.S()['gear'] if nou(g) == nou(g3)] == [1], (c, str(j)[:200]))
    rc, o = admin('market-admin-log'); rc2, o2 = admin('market-admin-log', 2); al = jl(o)
    ok('market-admin-log [n]：新到舊列出 pause／resume／flag／delist，筆數上限有效', rc == 0 and rc2 == 0 and {x['action'] for x in al} == {'pause', 'resume', 'flag', 'delist'} and len(al) == len(q('SELECT 1 FROM mk_admin')) and len(jl(o2)) == 2 and al[0]['id'] > al[-1]['id'], o[:300])
    rc, o = admin('market-nope'); ok('未知的 market-* 指令 → 用法說明、結束碼 1', rc == 1, (rc, o[:100]))
    # ---------- 管理：audit（健康＋故意破壞副本） ----------
    c, j = sell(A, 'gear', [g['u'] for g in A.S()['gear'] if nou(g) == nou(g3)][0], 900); L14 = j.get('listing')     # open 裝備掛單（託管中）
    c, j = sell(A, 'item', 'IT011', 2, 40); buy(B, A, j.get('listing'), 80)                                           # 留下未領取的賣家所得與買家商品
    rc, o = admin('market-audit'); ok('market-audit：健康資料庫通過（結束碼 0）', rc == 0 and 'market-audit ok' in o and 'ISSUE' not in o, o[-400:])
    gidB = q("SELECT gid FROM items WHERE acc_id=? AND state='own' LIMIT 1", (B.aid,))[0]['gid']; gid14 = q('SELECT gid FROM mk_listings WHERE id=?', (L14,))[0]['gid']
    pnew = q("SELECT id FROM mk_pending WHERE state='new' AND kind='gold' LIMIT 1")[0]['id']
    cases = {
        '刪除未領取的待領取列（先移除保護觸發器）': ['DROP TRIGGER tg_mkp_nodel', 'DELETE FROM mk_pending WHERE id=%d' % pnew],
        '託管中的裝備同時回到賣家名下（items.state 改 own＝裝備複製）': ["UPDATE items SET state='own', u=987654 WHERE gid='%s'" % gid14],
        '同一件裝備 gid 出現第二張 open 掛單': ['DROP INDEX ux_mkl_gid', "INSERT INTO mk_listings(seller,kind,gid,item,code,n,cat,k,r,lv,qty,unit,total,fee,tax,state,ver,created,expires) SELECT seller,kind,gid,item,code,n,cat,k,r,lv,qty,unit,total,fee,tax,state,ver,created,expires FROM mk_listings WHERE id=%d" % L14],
        '玩家持有的裝備 gid 同時出現在未領取列': ["INSERT INTO mk_pending(acc_id,listing,reason,kind,gold,item,gid,code,n,qty,state,ts) SELECT %d,id,'expired','gear',0,item,'%s',code,n,1,'new',1 FROM mk_listings WHERE id=%d" % (A.aid, gidB, L14)],
        '賣家所得被加大（金幣憑空增加）': ['DROP TRIGGER tg_mkp_done', "UPDATE mk_pending SET gold=gold+1000 WHERE id=%d" % pnew],
        '已售出掛單的買家商品列消失': ['DROP TRIGGER tg_mkp_nodel', 'DROP TRIGGER tg_mkp_done', "DELETE FROM mk_pending WHERE kind<>'gold' AND listing=%d" % sold_id],
        '帳本少一筆購買扣款': ["DELETE FROM ledger WHERE id=(SELECT MAX(id) FROM ledger WHERE kind='market_buy')"],
        '已關閉掛單被改回 open（先移除保護觸發器）': ['DROP TRIGGER tg_mkl_closed', "UPDATE mk_listings SET state='open', closed=NULL, buyer=NULL WHERE id=%d" % sold_id],
        '掛單的稅額被改小': ['DROP TRIGGER tg_mkl_closed', 'UPDATE mk_listings SET tax=1 WHERE id=%d' % sold_id],
    }
    res = {}
    cd = tempfile.mkdtemp(prefix='mk24a_cor_')
    for i, (name, sqls) in enumerate(cases.items()):
        cp = os.path.join(cd, 'c%d.db' % i); src_c = sqlite3.connect(DBF, timeout=20); dst = sqlite3.connect(cp)
        with dst: src_c.backup(dst)
        src_c.close()
        try:
            for s in sqls: dst.execute(s)
            dst.commit(); err = None
        except sqlite3.DatabaseError as e:
            err = str(e)
        dst.close()
        rc, o = admin('market-audit', db=cp); iss = [l for l in o.splitlines() if l.startswith('ISSUE')][:2]
        if rc not in (0, 3) and 'UNIQUE constraint failed' in o:      # 唯一索引被移除後的重複資料：init_db 重建索引時就失敗（工具與伺服器都拒絕啟動），同樣是非零結束碼
            rc, iss = 3, ['（init_db 重建唯一索引失敗，拒絕啟動）' + [l for l in o.splitlines() if 'UNIQUE' in l][-1].strip()]
        res[name] = (rc, err, iss)
    ok('market-audit：%d 種故意破壞的資料庫副本全部被偵測（非零結束碼＋問題說明）' % len(cases), all(v[0] == 3 and v[2] and not v[1] for v in res.values()), {k: v for k, v in res.items() if v[0] != 3 or v[1]})
    for k, v in res.items():
        print('      audit 偵測：%s → rc=%s %s' % (k, v[0], (v[2] or [v[1]])[0]))
    rc, o = admin('market-audit'); ok('破壞的是副本：原資料庫仍通過 market-audit', rc == 0, o[-300:])
    # ---------- 到期：停機跨過期限、重啟後處理；已售出不會重開 ----------
    c, j = sell(A, 'item', 'MAT011', 10, 12); L15 = j.get('listing'); c, j = sell(A, 'item', 'MAT011', 10, 13); L16 = j.get('listing')
    dbw('UPDATE mk_listings SET expires=? WHERE id=?', (int(time.time() * 1000) + 2500, L15))                    # 2.5 秒後到期
    c, j = B.buy(L15, 120, ver=1) if False else (0, {})
    sold_rows = q("SELECT * FROM mk_listings WHERE state='sold' ORDER BY id"); pend_rows = q('SELECT * FROM mk_pending ORDER BY id'); closed_rows = q("SELECT * FROM mk_listings WHERE state<>'open' ORDER BY id")
    st15 = q('SELECT state FROM mk_listings WHERE id=?', (L15,))[0]['state']
    stop(SRV[0]); time.sleep(3.2)                                                                                 # 伺服器停機期間到期
    down = q('SELECT state FROM mk_listings WHERE id=?', (L15,))[0]['state']
    SRV[0] = start()
    up = wait_up(sim=False)                                                                                       # 只等 HTTP 起來；不發任何交易所請求
    r15 = q('SELECT state, closed, expires FROM mk_listings WHERE id=?', (L15,))[0]; p15 = q('SELECT * FROM mk_pending WHERE listing=?', (L15,))
    ok('到期：伺服器停機跨過期限 → 重啟時（尚無任何請求）退回賣家待領取恰好一筆', st15 == 'open' and down == 'open' and up and r15['state'] == 'expired' and r15['closed'] >= r15['expires'] and len(p15) == 1 and p15[0]['acc_id'] == A.aid and p15[0]['reason'] == 'expired', (st15, down, up, r15, p15))
    ok('重啟後：已售出／已下架／已到期的掛單逐列不變（不會重新開放）、既有待領取逐列不變、未到期的掛單仍 open', q("SELECT * FROM mk_listings WHERE state='sold' ORDER BY id") == sold_rows and [r for r in q("SELECT * FROM mk_listings WHERE state<>'open' ORDER BY id") if r['id'] != L15] == closed_rows
       and [r for r in q('SELECT * FROM mk_pending ORDER BY id') if r['listing'] != L15] == pend_rows and q('SELECT state FROM mk_listings WHERE id=?', (L16,))[0]['state'] == 'open')
    wait_up()
    stop(SRV[0]); SRV[0] = start(); wait_up()                                                                     # 再重啟一次
    out, err = pyrun(SW); a1 = admin('settle'); a2 = admin('settle')
    ok('再次重啟＋掃描 3 次＋結算 2 次：沒有任何新的退回（同一張掛單不會退兩次）', out.split() == ['0', '0', '0'] and len(q('SELECT 1 FROM mk_pending WHERE listing=?', (L15,))) == 1 and a1[0] == 0 and a2[0] == 0
       and len(q('SELECT 1 FROM mk_pending')) == len(pend_rows) + 1, (out, err[-200:]))
    lg = post('/api/acc/login', {'name': B.n, 'pw': 'secret1'}); c, j = B.buy(sold_rows[0]['id'], sold_rows[0]['total'], ver=sold_rows[0]['ver']); c2, j2 = buy(B, A, L16, 130); c3, j3 = claim(A); c4, j4 = claim(B); c5, j5 = claim(C)
    ok('重啟後：已售出的掛單買不到（sold out）、open 掛單可正常成交、所有人領完待領取', (c, j.get('error')) == (409, 'sold out') and (c2, c3, c4, c5) == (200,) * 4 and not q("SELECT 1 FROM mk_pending WHERE state='new'"), (c, j, c2, c3, c4, c5))
    rc, o = admin('market-audit'); G1 = sum(x.gold() for x in ALLU); fees = sum(FEE(t) for t in T['list']); taxes = sum(TAX(t) for t in T['sold'])
    ok('結尾：market-audit 通過；全部領完後 全體金幣 ＝ 期初 − 上架費 %d − 成交稅 %d' % (fees, taxes), rc == 0 and G1 == G0 - fees - taxes, (o[-300:], G0, G1, fees, taxes))
SRV = [None]
try:
    SRV[0] = start()
    if not wait_up():
        ok('伺服器啟動（需要 node 與 tools/sim_worker.js）', False); sys.exit(1)
    main()
finally:
    for p in PROCS:
        if p.poll() is None:
            try: stop(p)
            except Exception: pass
    subprocess.run(['pkill', '-f', tmp], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
bad = [n for n, c in R if not c]
print('\nmarket24_admin: %d/%d passed' % (len(R) - len(bad), len(R)), ('FAILED: ' + '; '.join(bad)) if bad else '')
sys.exit(1 if bad else 0)
