"""v24 冒險者交易所：資產安全／對抗測試（標準函式庫；真實 HTTP、真實執行緒；建角需要 node）
執行：python3 tests/market24_sec_test.py            （拋棄式伺服器與資料庫，預設埠 8971，可用 MKS_PORT 改；會多次重啟／SIGKILL 自己開的伺服器）
不重複 tests/market24_test.py 的功能測試；這裡只測「能不能把金幣或物品變多／變不見」。
守恆由測試自己獨立計算（不靠伺服器的 market_audit），另外也要求 market_audit 通過。"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, threading, http.client, random, signal
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('MKS_PORT', '8971'))
tmp = tempfile.mkdtemp(prefix='mk24s_')
for f in ('rank_server.py', 'db_admin.py'):
    shutil.copy(os.path.join(ROOT, 'tools', f), tmp)
FLAGS = os.path.join(tmp, 'flags.json'); DBF = os.path.join(tmp, 'game.db')
def set_flags(**kw):
    f = {'auth': True, 'market': True, 'daily': True, 'play': True, 'guild': True}; f.update(kw)
    with open(FLAGS + '.t', 'w') as fp:
        json.dump(f, fp)
    os.replace(FLAGS + '.t', FLAGS)
set_flags()
ENV = dict(os.environ, RANK_PORT=str(PORT), RANK_GAME_DIR=ROOT, RANK_WORKERS='1', RANK_DB=DBF)
P = [None]
def get(path):
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=20)
    try:
        c.request('GET', path); return json.loads(c.getresponse().read())
    finally:
        c.close()
def srv_start(norl=True):
    env = dict(ENV)
    if norl:
        env['RANK_TEST_MK_NORL'] = '1'
    P[0] = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=env, stdout=subprocess.DEVNULL, stderr=open(os.path.join(tmp, 'server.err'), 'a'))
    for _ in range(160):
        time.sleep(.25)
        try:
            if get('/api/config').get('sim'): return True
        except Exception: pass
    return False
def srv_stop(kill=False):
    p = P[0]
    if not p: return
    if kill:
        p.send_signal(signal.SIGKILL)
    else:
        p.terminate()
    try: p.wait(8)
    except Exception: p.kill(); p.wait(5)
    P[0] = None
    subprocess.run(['pkill', '-9', '-f', tmp + '/'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)   # node 子程序
    time.sleep(.3)
R = []
def ok(n, c, i=''):
    c = bool(c); R.append((n, c)); print(('PASS ' if c else 'FAIL ') + n, '' if c else str(i)[:700], flush=True)
def raw(path, data, timeout=60):
    """原始位元組 POST：回傳 (status, obj|None)；連線中斷回 (0, None)"""
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=timeout)
    try:
        c.request('POST', path, data, {'Content-Type': 'application/json'}); r = c.getresponse(); b = r.read()
        try: return r.status, json.loads(b or b'{}')
        except Exception: return r.status, {}
    except Exception:
        return 0, {}
    finally:
        c.close()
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
    return raw(path, json.dumps(body))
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
    c = sqlite3.connect(DBF, timeout=30); c.row_factory = sqlite3.Row
    try: return [dict(x) for x in c.execute(s, a).fetchall()]
    finally: c.close()
def dbw(s, a=()):
    c = sqlite3.connect(DBF, timeout=30)
    try:
        c.execute(s, a); c.commit()
    finally:
        c.close()
def admin(*a):
    p = subprocess.run([sys.executable, os.path.join(tmp, 'db_admin.py')] + list(a), env=ENV, capture_output=True, text=True, timeout=90)
    return p.returncode, p.stdout + p.stderr
RID = [0]; RIDL = threading.Lock()
def rid():
    with RIDL:
        RID[0] += 1; return 'sec-%d-%d' % (os.getpid(), RID[0])
GSEQ = [0]
def gear(k='SWORD', lv=12, r=2, **kw):
    """與遊戲 genGear 相同形狀；af 的 v 帶唯一序號，讓每件裝備的 JSON 都不同（守恆檢查靠它辨識）"""
    GSEQ[0] += 1
    g = {'u': 0, 'id': '%s_%03d' % (k, lv), 'k': k, 'lv': lv, 'r': r, 'p': 0, 'af': [{'id': 'LUK', 't': 1, 'v': GSEQ[0]}, {'id': 'PEN', 't': 0, 'v': 0.66}], 'sock': [None], 'set': None, 'my': None, 'lock': False}
    g.update(kw); return g
class U:
    def __init__(s, n, cls='swordsman', char=True):
        s.n = n; s.reg = post('/api/acc/register', {'name': n, 'pw': 'secret1', 'data': code(n, 1)}); s.tok = s.reg[1].get('token'); s.sid = 'sid_' + n
        s.aid = q('SELECT id FROM accounts WHERE name=?', (n,))[0]['id']
        s.created = post('/api/char/create', s.b(cname=n[:6], cls=cls, sex='m')) if char else None
    def b(s, **k): return dict({'name': s.n, 'token': s.tok, 'sid': s.sid}, **k)
    def st(s): return post('/api/char/state', s.b())[1]
    def row(s): return q('SELECT S, ver, gold FROM chars WHERE acc_id=?', (s.aid,))[0]
    def S(s): return json.loads(s.row()['S'])
    def ver(s): return s.row()['ver']
    def gold(s): return s.row()['gold']
    def put(s, S):
        js = json.dumps(S, ensure_ascii=False, separators=(',', ':'))
        dbw('UPDATE chars SET S=?, gold=?, lv=?, ver=ver+1 WHERE acc_id=?', (js, int(S.get('gold') or 0), int(S.get('lv') or 1), s.aid))
        dbw("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)", (s.aid, 0, 'fixture', 0, int(S.get('gold') or 0), 'test', 0))
    def fix(s, **kw):
        S = s.S(); S.update(kw); s.put(S)
    def give(s, *gs, items=None):
        S = s.S(); us = []
        for g in gs:
            g = dict(g); g['u'] = int(S.get('uid') or 1); S['uid'] = g['u'] + 1; S.setdefault('gear', []).append(g); us.append(g['u'])
        for k, v in (items or {}).items():
            S.setdefault('items', {})[k] = int(S['items'].get(k) or 0) + v
        s.put(S); return us
    def mk(s, api, **k): return post('/api/market/' + api, s.b(**k))
    def sell_gear(s, u, unit, r=None): return s.mk('sell', kind='gear', u=u, unit=unit, rid=r or rid(), base=s.ver())
    def sell_item(s, c, qty, unit, r=None): return s.mk('sell', kind='item', code=c, qty=qty, unit=unit, rid=r or rid(), base=s.ver())
    def buy(s, lid, total, ver=1, r=None): return s.mk('buy', id=lid, total=total, ver=ver, rid=r or rid(), base=s.ver())
    def cancel(s, lid, r=None): return s.mk('cancel', id=lid, rid=r or rid())
    def claim(s, ids='all', r=None): return s.mk('claim', ids=ids, rid=r or rid(), base=s.ver())
    def pend(s): return s.mk('pending')[1].get('list', [])
    def free_gear(s):
        S = s.S(); eq = set(v for v in (S.get('eq') or {}).values() if v)
        return [g for g in S.get('gear') or [] if g['u'] not in eq and not g.get('lock') and not g.get('bind') and g.get('af') and g['af'][0].get('id') == 'LUK']
    def sync(s, log, bid, base=None, **kw):
        st = s.st(); return post('/api/char/sync', s.b(base=st['ver'] if base is None else base, ep=st['ep'], log=log, h='x', gv=st['gv'], bid=bid, **kw))
def par(fns):
    """多個執行緒在同一瞬間（barrier）送出；回傳各自的結果（順序同 fns）"""
    bar = threading.Barrier(len(fns)); out = [None] * len(fns)
    def run(i):
        try:
            bar.wait(20); out[i] = fns[i]()
        except Exception as e:
            out[i] = (-1, {'error': repr(e)})
    ts = [threading.Thread(target=run, args=(i,)) for i in range(len(fns))]
    [t.start() for t in ts]; [t.join(120) for t in ts]
    return out
def req(u, api, **k):
    """預先組好 body（含 base、rid）的請求，交給 par 同時送出"""
    body = json.dumps(u.b(**k))
    return lambda: raw('/api/market/' + api, body)

# ---------------- 獨立守恆檢查 ----------------
def fp(g):
    g = dict(g); g.pop('u', None); return json.dumps(g, sort_keys=True, ensure_ascii=False)
def world():
    """目前全部資產的位置：金幣、物品（依 code）、裝備（依 JSON 指紋，忽略 u）"""
    gold = 0; items = {}; gears = []; colbad = []
    for r in q('SELECT acc_id, S, gold FROM chars'):
        S = json.loads(r['S']); gold += int(S.get('gold') or 0)
        if int(S.get('gold') or 0) != r['gold']: colbad.append(r['acc_id'])
        for k, v in (S.get('items') or {}).items():
            items[k] = items.get(k, 0) + v
        us = [g['u'] for g in S.get('gear') or []]
        if len(us) != len(set(us)): colbad.append(('dup u', r['acc_id']))
        gears += [fp(g) for g in S.get('gear') or []]
    pend_gold = 0
    for p in q("SELECT * FROM mk_pending WHERE state='new'"):
        if p['kind'] == 'gold': pend_gold += p['gold']
        elif p['kind'] == 'item': items[p['code']] = items.get(p['code'], 0) + p['qty']
        else: gears.append(fp(json.loads(p['item'])))
    sink = 0
    for m in q('SELECT * FROM mk_listings'):
        sink += m['fee'] + (m['tax'] if m['state'] == 'sold' else 0)
        if m['state'] == 'open':
            if m['kind'] == 'item': items[m['code']] = items.get(m['code'], 0) + m['qty']
            else: gears.append(fp(json.loads(m['item'])))
    return {'gold': gold + pend_gold + sink, 'items': {k: v for k, v in items.items() if v}, 'gears': sorted(gears), 'colbad': colbad}
BASE = [None]
def rebase():
    BASE[0] = world(); BASE[0]['ledger_id'] = (q('SELECT MAX(id) m FROM ledger') or [{'m': 0}])[0]['m'] or 0
def conserved(name, audit=True):
    w = world(); b = BASE[0]; why = []
    # 探索結算（kind='play'）可能合法地產生金幣（例如途中解鎖成就的金幣獎勵），以帳本記錄的增減計入預期值
    made = sum(r['delta'] for r in q("SELECT delta FROM ledger WHERE kind='play' AND id>?", (b.get('ledger_id', 0),)))
    if w['gold'] != b['gold'] + made: why.append(('gold', b['gold'], made, w['gold']))
    if w['items'] != b['items']: why.append(('items', {k: (b['items'].get(k), w['items'].get(k)) for k in set(b['items']) | set(w['items']) if b['items'].get(k) != w['items'].get(k)}))
    if w['gears'] != b['gears']: why.append(('gears', len(b['gears']), len(w['gears']), [x for x in set(w['gears']) if w['gears'].count(x) != b['gears'].count(x)][:3], [x for x in set(b['gears']) - set(w['gears'])][:3]))
    mk = [x for x in w['gears'] if '"LUK"' in x]                      # 測試發的裝備每件 JSON 都不同：出現兩次就是複製
    if len(set(mk)) != len(mk): why.append(('duplicate gear', [x for x in set(mk) if mk.count(x) > 1][:2]))
    if w['colbad']: why.append(('chars.gold column / dup u', w['colbad']))
    # items 表：每個 gid 只有一個有效位置，且與掛單／待領取一致
    for m in q("SELECT id, gid, seller FROM mk_listings WHERE state='open' AND kind='gear'"):
        it = q('SELECT state, acc_id FROM items WHERE gid=?', (m['gid'],))
        if not it or it[0]['state'] != 'market': why.append(('open listing gear not market', m['id'], it))
    for p in q("SELECT id, gid, acc_id FROM mk_pending WHERE state='new' AND kind='gear'"):
        it = q('SELECT state, acc_id FROM items WHERE gid=?', (p['gid'],))
        if not it or it[0]['state'] != 'pending' or it[0]['acc_id'] != p['acc_id']: why.append(('pending gear state', p['id'], it))
    dup = q("SELECT listing, COUNT(*) cnt FROM mk_pending WHERE kind<>'gold' GROUP BY listing HAVING COUNT(*)>1") + q("SELECT listing, COUNT(*) cnt FROM mk_pending WHERE kind='gold' GROUP BY listing HAVING COUNT(*)>1")
    if dup: why.append(('dup pending', dup))
    half = q("SELECT id, state FROM mk_listings m WHERE state<>'open' AND (SELECT COUNT(*) FROM mk_pending p WHERE p.listing=m.id AND p.kind<>'gold')<>1") + \
        q("SELECT id, state FROM mk_listings m WHERE (state='sold') <> ((SELECT COUNT(*) FROM mk_pending p WHERE p.listing=m.id AND p.kind='gold')=1)") + \
        q("SELECT id, state FROM mk_listings m WHERE state='open' AND EXISTS(SELECT 1 FROM mk_pending p WHERE p.listing=m.id)")
    if half: why.append(('half-applied listing', half[:5]))
    if audit:
        rc, o = admin('market-audit')
        if rc != 0: why.append(('market_audit', o[-500:]))
    ok('守恆：' + name, not why, why)
    return not why
def cleanup(us):
    for u in us:
        for l in q("SELECT id FROM mk_listings WHERE seller=? AND state='open'", (u.aid,)): u.cancel(l['id'])
    for u in us:
        for _ in range(4):
            if u.claim()[0] != 200: break
def errs(res):
    return [(c, j.get('error')) for c, j in res]

# ================= 測試 =================
def t_buy_race(A, B, C, Ds):
    """★1 同一張掛單同時被 2／8 人購買"""
    bad = []; t0 = time.time()
    us = [g['u'] for g in A.free_gear()]
    for rnd in range(30):
        buyers = [B, C] if rnd % 2 == 0 else Ds
        if rnd % 5 == 0 and us:
            c, j = A.sell_gear(us.pop(), 37)
        else:
            c, j = A.sell_item('MAT011', 2, 9)
        if c != 200: bad.append(('sell', rnd, c, j.get('error'))); continue
        lid = j['listing']; tot = q('SELECT total FROM mk_listings WHERE id=?', (lid,))[0]['total']
        g0 = {x.n: x.gold() for x in buyers}; v0 = {x.n: x.ver() for x in buyers}
        res = par([req(x, 'buy', id=lid, total=tot, ver=1, rid=rid(), base=v0[x.n]) for x in buyers])
        wins = [i for i, (c, j) in enumerate(res) if c == 200]
        if len(wins) != 1: bad.append(('wins', rnd, errs(res))); continue
        for i, x in enumerate(buyers):
            want = g0[x.n] - (tot if i == wins[0] else 0)
            if x.gold() != want or x.ver() != v0[x.n] + (1 if i == wins[0] else 0): bad.append(('gold/ver', rnd, x.n, g0[x.n], x.gold()))
            if i != wins[0] and res[i] != (409, {'error': 'sold out'}): bad.append(('loser code', rnd, res[i]))
        ps = q('SELECT kind, acc_id, gold FROM mk_pending WHERE listing=?', (lid,))
        m = q('SELECT state, buyer, tax FROM mk_listings WHERE id=?', (lid,))[0]
        if sorted(p['kind'] != 'gold' for p in ps) != [False, True] or m['state'] != 'sold' or m['buyer'] != buyers[wins[0]].aid: bad.append(('pending', rnd, ps, m))
        if [p for p in ps if p['kind'] == 'gold'][0] != {'kind': 'gold', 'acc_id': A.aid, 'gold': tot - m['tax']}: bad.append(('proceeds', rnd, ps))
        if [p for p in ps if p['kind'] != 'gold'][0]['acc_id'] != buyers[wins[0]].aid: bad.append(('goods owner', rnd, ps))
    ok('★1 同時購買 30 回合（2 人／8 人輪流，含裝備）：每回合只有一人成功、輸家金幣與版本不變、商品列與貨款列各一', not bad, bad[:6])
    conserved('同時購買後')
    for x in [A, B, C] + Ds:
        x.claim()
    conserved('同時購買後全部領取')

def t_dup(A, B):
    """★2 重複請求"""
    u = A.free_gear()[0]['u']
    # sell：循序重送
    r1 = rid(); body = A.b(kind='gear', u=u, unit=55, rid=r1, base=A.ver()); g0 = A.gold()
    a = post('/api/market/sell', body); b = post('/api/market/sell', body)
    ok('★2 sell 同 rid 循序重送：回原結果（replay）、只上架一次、只扣一次上架費', a[0] == 200 and b[0] == 200 and b[1].get('replay') and b[1]['listing'] == a[1]['listing'] and A.gold() == g0 - 1
       and len(q("SELECT 1 FROM mk_listings WHERE seller=? AND state='open'", (A.aid,))) == 1, (a[0], b))
    lid = a[1]['listing']
    c = post('/api/market/sell', dict(body, unit=56)); d = post('/api/market/sell', dict(body, base=A.ver()))
    e = post('/api/market/cancel', A.b(id=lid, rid=r1))
    ok('★2 同 rid 不同內容（改價／改 base／改用在別的 API）→ 409 rid reused，掛單不變', (c[0], c[1].get('error'), d[0], d[1].get('error'), e[0], e[1].get('error')) == (409, 'rid reused') * 3
       and q('SELECT state, unit FROM mk_listings WHERE id=?', (lid,)) == [{'state': 'open', 'unit': 55}], (c, d, e))
    # sell：同時重送（物品）
    r2 = rid(); n0 = A.S()['items']['MAT011']; g0 = A.gold()
    res = par([req(A, 'sell', kind='item', code='MAT011', qty=3, unit=20, rid=r2, base=A.ver())] * 2)
    ls = q("SELECT id FROM mk_listings WHERE seller=? AND state='open' AND kind='item'", (A.aid,))
    ok('★2 sell 同 rid 同時重送：兩個回應都是同一張掛單、物品只扣一次', [x[0] for x in res] == [200, 200] and res[0][1]['listing'] == res[1][1]['listing'] and len(ls) == 1 and A.S()['items']['MAT011'] == n0 - 3 and A.gold() == g0 - 1, errs(res))
    lid2 = ls[0]['id']
    # 沒有 rid
    bad = []
    for api, kw in (('sell', dict(kind='item', code='MAT011', qty=1, unit=10, base=A.ver())), ('cancel', dict(id=lid)), ('buy', dict(id=lid, total=55, ver=1, base=B.ver())), ('claim', dict(ids='all', base=B.ver()))):
        who = A if api in ('sell', 'cancel') else B
        for rv in ('__none__', '', None, 5, ['x'], {'a': 1}, 'x' * 41, True):
            k = dict(kw)
            if rv != '__none__': k['rid'] = rv
            c_, j_ = who.mk(api, **k)
            if (c_, j_.get('error')) != (400, 'bad request'): bad.append((api, rv, c_, j_.get('error')))
    ok('★2 資產操作沒帶 rid／rid 型別不對／太長 → 400 bad request，沒有任何效果', not bad and q('SELECT state FROM mk_listings WHERE id IN (?,?)', (lid, lid2)) == [{'state': 'open'}] * 2, bad[:5])
    # buy：同時＋循序重送
    r3 = rid(); g0 = B.gold(); f = req(B, 'buy', id=lid, total=55, ver=1, rid=r3, base=B.ver())
    res = par([f, f]); again = f()
    ok('★2 buy 同 rid 同時重送兩次＋事後再送一次：只扣一次款、同一筆待領取', [x[0] for x in res] == [200, 200] and again[0] == 200 and again[1].get('replay') and len({x[1]['pending'] for x in res + [again]}) == 1
       and B.gold() == g0 - 55 and len(q('SELECT 1 FROM mk_pending WHERE listing=?', (lid,))) == 2, errs(res))
    x = post('/api/market/buy', B.b(id=lid2, total=60, ver=1, rid=r3, base=B.ver()))
    ok('★2 buy 的 rid 拿去買另一張掛單 → rid reused，不扣款', (x[0], x[1].get('error')) == (409, 'rid reused') and B.gold() == g0 - 55, x)
    # cancel：同時重送
    r4 = rid(); f = req(A, 'cancel', id=lid2, rid=r4)
    res = par([f, f]); again = f()
    ok('★2 cancel 同 rid 同時重送：只退回一筆', [x[0] for x in res] == [200, 200] and again[1].get('replay') and len({x[1]['pending'] for x in res + [again]}) == 1 and len(q('SELECT 1 FROM mk_pending WHERE listing=?', (lid2,))) == 1, errs(res))
    # claim：同時重送
    r5 = rid(); g0 = A.gold(); n0 = A.S()['items'].get('MAT011', 0); f = req(A, 'claim', ids='all', rid=r5, base=A.ver())
    res = par([f, f]); again = f(); S = A.S()
    ok('★2 claim 同 rid 同時重送：金幣與物品只入帳一次', [x[0] for x in res] == [200, 200] and again[1].get('replay') and A.gold() == g0 + 55 - 3 and S['items']['MAT011'] == n0 + 3 and not A.pend(), (errs(res), g0, A.gold()))
    x = post('/api/market/claim', A.b(ids='all', rid=r5, base=A.ver()))
    ok('★2 claim 的舊 rid 配新的 base 重送 → rid reused（不會再領一次）', (x[0], x[1].get('error')) == (409, 'rid reused'), x)
    B.claim()
    conserved('重複請求後')

def t_claim_race(A, B, A2tok):
    """★3 重複領取"""
    bad = []
    for rnd in range(8):
        c, j = A.sell_item('MAT011', 1, 100); lid = j.get('listing'); c2, j2 = B.buy(lid, 100)
        if (c, c2) != (200, 200): bad.append(('setup', rnd, c, j.get('error'), c2, j2.get('error'))); continue
        pid = [p['id'] for p in A.pend() if p['listing'] == lid][0]; g0 = A.gold(); v = A.ver()
        b1 = json.dumps(A.b(ids=[pid], rid=rid(), base=v)); b2 = json.dumps(dict(A.b(ids=[pid] if rnd % 2 else 'all', rid=rid(), base=v), token=A2tok, sid='sid_dev2'))
        res = par([lambda: raw('/api/market/claim', b1), lambda: raw('/api/market/claim', b2)])
        if sorted(x[0] for x in res) != [200, 409] or A.gold() != g0 + 95 or A.ver() != v + 1: bad.append(('double', rnd, errs(res), g0, A.gold()))
        x = A.claim([pid])
        if x[0] != 404 or A.gold() != g0 + 95: bad.append(('third', rnd, x))
    ok('★3 同帳號兩個裝置（不同 token、不同 rid）同時領同一筆（單筆 vs 單筆、單筆 vs all）8 回合：只入帳一次', not bad, bad[:5])
    B.claim()
    bad = []
    for rnd in range(8):
        c, j = A.sell_item('MAT011', 1, 100); c2, j2 = B.buy(j['listing'], 100)                    # A 有一筆可領
        c3, j3 = A.sell_item('MAT011', 1, 200); lid = j3.get('listing')
        g0 = A.gold(); gb = B.gold()
        res = par([req(A, 'claim', ids='all', rid=rid(), base=A.ver()), req(B, 'buy', id=lid, total=200, ver=1, rid=rid(), base=B.ver())])
        newp = q("SELECT state FROM mk_pending WHERE listing=? AND kind='gold'", (lid,))
        got = A.gold() - g0
        if [x[0] for x in res] != [200, 200] or B.gold() != gb - 200 or len(newp) != 1 or got != 95 + (190 if newp[0]['state'] == 'done' else 0): bad.append((rnd, errs(res), got, newp))
        A.claim(); B.claim()
    ok('★3 領取（all）與新的成交同時發生 8 回合：兩邊都成功、新貨款不是已領就是還在待領取（不重複、不遺失）', not bad, bad[:5])
    conserved('領取競爭後')

def t_cancel_buy(A, B):
    """★4 下架 vs 購買"""
    bad = []; tally = {'buy': 0, 'cancel': 0}
    us = [g['u'] for g in A.free_gear()]
    for rnd in range(30):
        gearmode = rnd % 3 == 0 and us
        c, j = A.sell_gear(us.pop(), 80) if gearmode else A.sell_item('MAT015', 2, 40)
        if c != 200: bad.append(('sell', rnd, j.get('error'))); continue
        lid = j['listing']; gb = B.gold()
        res = par([req(A, 'cancel', id=lid, rid=rid()), req(B, 'buy', id=lid, total=80, ver=1, rid=rid(), base=B.ver())])
        m = q('SELECT state, gid FROM mk_listings WHERE id=?', (lid,))[0]; ps = q('SELECT kind, acc_id, reason FROM mk_pending WHERE listing=?', (lid,))
        if sorted(x[0] for x in res) != [200, 409]: bad.append(('outcome', rnd, errs(res))); continue
        if res[0][0] == 200:
            tally['cancel'] += 1
            if m['state'] != 'cancel' or ps != [{'kind': 'gear' if gearmode else 'item', 'acc_id': A.aid, 'reason': 'cancel'}] or B.gold() != gb or res[1][1].get('error') != 'sold out': bad.append(('cancel', rnd, m, ps, res[1]))
        else:
            tally['buy'] += 1
            if m['state'] != 'sold' or len(ps) != 2 or B.gold() != gb - 80 or res[0][1].get('error') != 'sold out': bad.append(('buy', rnd, m, ps, res[0]))
        if gearmode:
            it = q('SELECT state, acc_id FROM items WHERE gid=?', (m['gid'],))
            if it != [{'state': 'pending', 'acc_id': A.aid if res[0][0] == 200 else B.aid}]: bad.append(('items', rnd, it))
    ok('★4 下架 vs 購買 30 回合（含裝備）：每回合只有一個結果，商品只在一個地方（買 %d／下架 %d）' % (tally['buy'], tally['cancel']), not bad, bad[:5])
    conserved('下架／購買競爭後')
    A.claim(); B.claim(); A.claim(); B.claim()
    conserved('下架／購買競爭後全部領回')

def t_expiry(A, B, C):
    """★5 到期"""
    c, j = A.sell_item('MAT011', 2, 30); lid = j['listing']
    dbw('UPDATE mk_listings SET expires=? WHERE id=?', (int(time.time() * 1000) - 1, lid)); gb = B.gold()
    x = B.buy(lid, 60); m = q('SELECT state FROM mk_listings WHERE id=?', (lid,))[0]; ps = q('SELECT kind, acc_id, reason FROM mk_pending WHERE listing=?', (lid,))
    ok('★5 已過期但尚未掃描的掛單不能買：409 expired、不扣款、商品退回賣家待領取', (x[0], x[1].get('error')) == (409, 'expired') and B.gold() == gb and m['state'] == 'expired' and ps == [{'kind': 'item', 'acc_id': A.aid, 'reason': 'expired'}], (x, m, ps))
    y = B.buy(lid, 60); z = A.cancel(lid)
    ok('★5 到期後再買／再下架都被拒絕，待領取仍只有一筆', y[1].get('error') == 'expired' and z[1].get('error') == 'expired' and len(q('SELECT 1 FROM mk_pending WHERE listing=?', (lid,))) == 1, (y, z))
    # 到期瞬間：購買、下架、掃描（search／mine）四個執行緒同時
    bad = []; us = [g['u'] for g in A.free_gear()]
    for rnd in range(16):
        c, j = A.sell_gear(us.pop(), 70) if rnd % 4 == 0 and us else A.sell_item('MAT011', 1, 70)
        lid = j['listing']; gb = B.gold()
        dbw('UPDATE mk_listings SET expires=? WHERE id=?', (int(time.time() * 1000) + (12 if rnd % 2 else -1), lid))
        fns = [req(B, 'buy', id=lid, total=70, ver=1, rid=rid(), base=B.ver()), req(C, 'search', sort='new'), req(A, 'mine'), req(C, 'search', sort='pa')]
        if rnd % 3 == 0: fns.append(req(A, 'cancel', id=lid, rid=rid()))
        res = par(fns)
        m = q('SELECT state FROM mk_listings WHERE id=?', (lid,))[0]; ps = q('SELECT kind, acc_id, reason FROM mk_pending WHERE listing=?', (lid,))
        if m['state'] == 'open':
            A.mk('mine'); m = q('SELECT state FROM mk_listings WHERE id=?', (lid,))[0]; ps = q('SELECT kind, acc_id, reason FROM mk_pending WHERE listing=?', (lid,))
        goods = [p for p in ps if p['kind'] != 'gold']
        if any(x[0] not in (200, 409) for x in res) or len(goods) != 1: bad.append((rnd, errs(res), m, ps)); continue
        if m['state'] == 'sold':
            if res[0][0] != 200 or B.gold() != gb - 70 or goods[0]['acc_id'] != B.aid or len(ps) != 2: bad.append(('sold', rnd, errs(res), ps))
        elif res[0][0] == 200 or B.gold() != gb or goods[0]['acc_id'] != A.aid or len(ps) != 1 or m['state'] not in ('expired', 'cancel'): bad.append(('closed', rnd, errs(res), m, ps))
    ok('★5 到期瞬間同時購買／下架／掃描 16 回合：不是成交就是退回，絕不兩者都發生', not bad, bad[:5])
    # 掃描冪等：一批到期掛單，8 個執行緒同時觸發掃描
    A.claim(); A.claim(); B.claim()
    lids = []
    for i in range(6):
        c, j = A.sell_item('MAT015', 1, 50 + i); lids.append(j['listing'])
    dbw('UPDATE mk_listings SET expires=1 WHERE id IN (%s)' % ','.join(map(str, lids)))
    res = par([req(x, api, sort='new') for x in (A, B, C, A) for api in ('search', 'mine')])
    rows = q("SELECT listing, COUNT(*) n FROM mk_pending WHERE listing IN (%s) GROUP BY listing" % ','.join(map(str, lids)))
    ok('★5 到期掃描同時由 8 個執行緒觸發：每張掛單只退回一次', all(x[0] == 200 for x in res) and len(rows) == 6 and all(r['n'] == 1 for r in rows)
       and all(r['state'] == 'expired' for r in q('SELECT state FROM mk_listings WHERE id IN (%s)' % ','.join(map(str, lids)))), (errs(res), rows))
    rc, o = admin('market-audit'); A.mk('mine')
    ok('★5 掃描再跑幾次不會多退', len(q("SELECT 1 FROM mk_pending WHERE listing IN (%s)" % ','.join(map(str, lids)))) == 6)
    A.claim(); B.claim()
    conserved('到期測試後')

def play_start(u):
    u.sync([['a', 'tab', 'adv', 0, 0]], rid())
    return post('/api/play/start', u.b(base=u.ver(), act=['startRun', '0', 0], want=0))
def play_finish(u, run):
    """撤退回城並結算；回傳最後一段的 (code, obj)"""
    last = None
    for _ in range(40):
        pr = q('SELECT run, k FROM play_runs WHERE acc_id=?', (u.aid,))
        if not pr: return last
        st = post('/api/play/state', u.b())[1].get('run') or {}
        acts = [['retreat', None, 0]]
        last = post('/api/play/step', u.b(run=pr[0]['run'], k=pr[0]['k'] + 1, acts=acts, want=2000))
        if last[0] == 409 and last[1].get('error') == 'in battle':
            last = post('/api/play/step', u.b(run=pr[0]['run'], k=pr[0]['k'] + 1, acts=[], want=2000))
        elif last[0] == 200 and last[1].get('chunk', {}).get('end') == 'confirm':
            last = post('/api/play/step', u.b(run=pr[0]['run'], k=pr[0]['k'] + 1, acts=[['retreat', None, 0, [1]]], want=2000))
        if last[0] == 429: time.sleep(min(2, (last[1].get('wait') or 200) / 1000 + .05))
    return last

def t_stale(A, B, C, A2tok):
    """★6／★7 舊存檔覆蓋、探索中的交互"""
    g = A.free_gear()[0]; u = g['u']; mark = fp(g)
    S_old = A.S(); ver_old = A.ver(); st_old = A.st(); gold_old = A.gold()
    c, j = A.sell_gear(u, 500); lid = j['listing']; S_new = A.row()
    ok('準備：A 上架一件裝備（之後所有回滾攻擊都以「上架前」的舊狀態為彈藥）', c == 200 and all(fp(x) != mark for x in A.S()['gear']) and A.gold() == gold_old - 5, (c, j.get('error')))
    def intact(extra=None):
        r = A.row(); S = json.loads(r['S'])
        return all(fp(x) != mark for x in S.get('gear') or []) and q('SELECT state FROM items WHERE gid=(SELECT gid FROM mk_listings WHERE id=?)', (lid,))[0]['state'] != 'own' and (extra is None or extra(r, S))
    # (a) 舊式帳號存檔上傳
    old_blob = 'AO1.' + base64.b64encode(json.dumps(S_old).encode()).decode() + '.x'
    r1 = post('/api/acc/save', {'name': A.n, 'token': A.tok, 'data': code(A.n, 99), 'force': True})
    r2 = post('/api/acc/save', {'name': A.n, 'token': A.tok, 'data': old_blob, 'force': True, 'S': json.dumps(S_old), 'ver': ver_old})
    ok('★6a 舊式存檔上傳（/api/acc/save，含 force、夾帶舊 S）：角色存檔與版本完全不變', A.row() == S_new and intact(), (r1, r2[0]))
    lvA = q('SELECT lv FROM accounts WHERE id=?', (A.aid,))[0]['lv']
    # (b) 權威批次：舊 base、夾帶 S
    r3 = post('/api/char/sync', A.b(base=ver_old, ep=st_old['ep'], log=[['a', 'tab', 'adv', 0, 0]], h=st_old['h'], gv=st_old['gv'], bid=rid(), S=json.dumps(S_old), dbgS=json.dumps(S_old)))
    ok('★6b 權威批次帶舊 base（上架前的版本）＋夾帶舊 S → 409 stale，存檔不變', r3[0] == 409 and r3[1].get('error') == 'stale' and A.row() == S_new, (r3[0], r3[1].get('error')))
    r4 = A.sync([['a', 'tab', 'adv', 0, 0]], rid(), S=json.dumps(S_old), dbgS=json.dumps(S_old)); r = A.row()
    ok('★6b 權威批次帶正確 base＋夾帶舊 S：伺服器只重播自己的存檔，裝備不回來、金幣不還原', r4[0] == 200 and intact() and r['gold'] == gold_old - 5 and r['ver'] == S_new['ver'] + 1, (r4[0], r4[1].get('error')))
    r5 = post('/api/char/create', A.b(cname='again', cls='mage', sex='m'))
    ok('★6 重新建角（想用新角色蓋掉）被拒絕', r5[0] == 409 and intact(), r5)
    # (c) 探索：先開始探索 → 交易所資產操作全部拒絕
    c, j = play_start(A); run = j.get('run')
    ok('準備：A 開始伺服器權威探索', c == 200 and run and q('SELECT 1 FROM play_runs WHERE acc_id=?', (A.aid,)), (c, j.get('error'), j.get('res')))
    snap = A.row(); u2 = [x for x in A.free_gear()][0]['u']
    res = {'sell': A.sell_gear(u2, 100), 'sell_item': A.sell_item('MAT011', 1, 100), 'cancel': A.cancel(lid), 'claim': A.claim(), 'buy': A.buy(lid, 500)}
    ok('★6c 探索中：sell／buy／claim／cancel 全部 409 in run，存檔與掛單不變', all((c, j.get('error')) == (409, 'in run') for c, j in res.values()) and A.row() == snap
       and q('SELECT state FROM mk_listings WHERE id=?', (lid,))[0]['state'] == 'open', {k: (v[0], v[1].get('error')) for k, v in res.items()})
    # ★7 賣家探索中，別人照樣能買；賣家存檔不動，貨款只在待領取
    gb = B.gold(); x = B.buy(lid, 500); pg = q("SELECT acc_id, gold, state FROM mk_pending WHERE listing=? AND kind='gold'", (lid,))
    ok('★7 賣家探索中：買家成功購買、賣家存檔／版本／金幣完全沒動、貨款 475 只在賣家待領取', x[0] == 200 and B.gold() == gb - 500 and A.row() == snap and pg == [{'acc_id': A.aid, 'gold': 475, 'state': 'new'}], (x[0], x[1].get('error'), pg))
    y = A.claim()
    ok('★7 賣家探索中不能領取（409 in run），貨款留在待領取', (y[0], y[1].get('error')) == (409, 'in run') and A.row() == snap, y)
    # 探索中用「開局前」的舊 base 再送城鎮批次
    r6 = post('/api/char/sync', A.b(base=snap['ver'], ep=st_old['ep'], log=[['a', 'tab', 'adv', 0, 0]], h='x', gv=st_old['gv'], bid=rid()))
    ok('★6c 探索中送城鎮批次 → 409 in run', r6[0] == 409 and r6[1].get('error') == 'in run' and A.row() == snap, (r6[0], r6[1].get('error')))
    fin = play_finish(A, run); r = A.row()
    ok('★6c 探索結算（撤退回城）：結算後版本 +1、已賣出的裝備沒有回到背包、探索紀錄清除', fin and fin[0] == 200 and not q('SELECT 1 FROM play_runs WHERE acc_id=?', (A.aid,)) and r['ver'] == snap['ver'] + 1 and intact(),
       (fin[0] if fin else None, (fin[1].get('error') if fin else None), r['ver'], snap['ver']))
    gA = A.gold(); z = A.claim(); B.claim()
    ok('★7 探索結算後賣家可以領取貨款（一次）', z[0] == 200 and A.gold() == gA + 475 and A.claim()[0] == 404, (z[0], z[1].get('error'), gA, A.gold()))
    ok('★6 買家領到的裝備與賣家上架前的物件完全相同（只換 u）', any(fp(x) == mark for x in B.S()['gear']) and all(fp(x) != mark for x in A.S()['gear']))
    conserved('探索中成交＋結算後')
    # 先上架 → 再開始探索並結算：掛單與託管保留
    u3 = A.free_gear()[0]; c, j = A.sell_gear(u3['u'], 300); lid3 = j['listing']
    c, j = play_start(A); fin = play_finish(A, j.get('run'))
    ok('★6c 上架後才開始探索並結算：掛單仍 open、裝備仍在託管、沒有回到背包', c == 200 and fin and fin[0] == 200 and q('SELECT state FROM mk_listings WHERE id=?', (lid3,))[0]['state'] == 'open'
       and all(fp(x) != fp(u3) for x in A.S()['gear']) and q('SELECT state FROM items WHERE gid=(SELECT gid FROM mk_listings WHERE id=?)', (lid3,))[0]['state'] == 'market', (c, fin))
    conserved('上架→探索→結算後')
    # play/start 與 sell 同時（同一個 base）
    bad = []
    for rnd in range(6):
        A.sync([['a', 'tab', 'adv', 0, 0]], rid()); v = A.ver(); gg = A.free_gear()
        sb = json.dumps(_gv303('/api/play/start', A.b(base=v, act=['startRun', '0', 0], want=0)))
        res = par([lambda: raw('/api/play/start', sb), req(A, 'sell', kind='item', code='MAT011', qty=1, unit=10 + rnd, rid=rid(), base=v), req(A, 'cancel', id=lid3, rid=rid(), base=v) if rnd == 5 else req(A, 'mine')])
        pr = q('SELECT ver0, S0 FROM play_runs WHERE acc_id=?', (A.aid,)); r = A.row()
        if res[0][0] == 200 and res[1][0] == 200: bad.append(('both', rnd))
        if pr and (pr[0]['ver0'] != r['ver'] or pr[0]['S0'] != r['S']): bad.append(('run snapshot differs from save', rnd, pr[0]['ver0'], r['ver']))
        if pr: play_finish(A, None)
        if q('SELECT 1 FROM play_runs WHERE acc_id=?', (A.aid,)): bad.append(('stuck', rnd))
    ok('★6c 開始探索與上架同時送出（同 base）6 回合：只有一個成立；探索的開局快照一定等於目前存檔', not bad, bad[:5])
    conserved('探索／上架競爭後')
    for l in q("SELECT id FROM mk_listings WHERE seller=? AND state='open'", (A.aid,)): A.cancel(l['id'])
    A.claim()
    # (d) 第二裝置接管，第一裝置拿舊 token／舊版本繼續
    g = A.free_gear()[0]; v1 = A.ver(); st1 = A.st(); gold1 = A.gold()
    post('/api/char/state', dict(A.b(), token=A2tok, sid='sid_dev2', claim=1))
    c, j = post('/api/market/sell', dict(A.b(kind='gear', u=g['u'], unit=900, rid=rid(), base=v1), token=A2tok, sid='sid_dev2')); lid4 = j.get('listing')
    res = {'sell same u': post('/api/market/sell', A.b(kind='gear', u=g['u'], unit=1, rid=rid(), base=v1)),
           'sell same u new base': post('/api/market/sell', A.b(kind='gear', u=g['u'], unit=10, rid=rid(), base=A.ver())),
           'sync old': post('/api/char/sync', A.b(base=v1, ep=st1['ep'], log=[['a', 'tab', 'adv', 0, 0]], h=st1['h'], gv=st1['gv'], bid=rid())),
           'play old': post('/api/play/start', A.b(base=v1, act=['startRun', '0', 0], want=0)),
           'claim old': post('/api/market/claim', A.b(ids='all', rid=rid(), base=v1))}
    ok('★6d 第二裝置接管並上架後，第一裝置用舊 token／舊版本：重複上架、舊批次、舊 base 開局、舊 base 領取全部被拒，金幣不還原', c == 200 and all(v[0] in (404, 409) for v in res.values()) and A.gold() == gold1 - 9
       and len(q("SELECT 1 FROM mk_listings WHERE seller=? AND state='open'", (A.aid,))) == 1 and all(fp(x) != fp(g) for x in A.S()['gear']) and not q('SELECT 1 FROM play_runs WHERE acc_id=?', (A.aid,)),
       {k: (v[0], v[1].get('error')) for k, v in res.items()})
    # 買家付款後也不能用舊版本把金幣變回來
    vb = B.ver(); stb = B.st(); gb = B.gold(); x = B.buy(lid4, 900)
    r7 = post('/api/char/sync', B.b(base=vb, ep=stb['ep'], log=[['a', 'tab', 'adv', 0, 0]], h=stb['h'], gv=stb['gv'], bid=rid()))
    r8 = post('/api/play/start', B.b(base=vb, act=['startRun', '0', 0], want=0))
    ok('★6 買家付款後用付款前的版本送批次／開局 → stale，金幣不還原', x[0] == 200 and r7[1].get('error') == 'stale' and r8[1].get('error') == 'stale' and B.gold() == gb - 900 and not q('SELECT 1 FROM play_runs WHERE acc_id=?', (B.aid,)), (x[0], r7[1].get('error'), r8[1].get('error')))
    # 領取後用領取前版本
    va = A.ver(); sta = A.st(); x = A.claim(); r9 = post('/api/char/sync', A.b(base=va, ep=sta['ep'], log=[['a', 'tab', 'adv', 0, 0]], h=sta['h'], gv=sta['gv'], bid=rid())); y = post('/api/market/claim', A.b(ids='all', rid=rid(), base=va))
    ok('★6 領取後用領取前的版本送批次／再領一次 → 拒絕，待領取不會再生', x[0] == 200 and r9[0] == 409 and r9[1].get('error') in ('stale', 'session') and y[0] in (404, 409) and not A.pend(), (x[0], r9[1].get('error'), y))
    B.claim()
    # 賣家掛機中（S.idle）：別人可以買，賣家自己不能動資產
    g = A.free_gear()[0]; c, j = A.sell_gear(g['u'], 120); lid5 = j['listing']; A.fix(idle={'t': 1}); rebase_gold_only = A.row()
    x = B.buy(lid5, 120); y = A.claim(); z = A.sell_item('MAT011', 1, 10)
    ok('★7 賣家掛機中：別人可以買、賣家存檔不動；賣家自己領取／上架回 409 idle', x[0] == 200 and A.row() == rebase_gold_only and y[1].get('error') == 'idle' and z[1].get('error') == 'idle', (x[0], y, z[1].get('error')))
    A.fix(idle=None); A.claim(); B.claim()
    conserved('舊存檔覆蓋攻擊全部結束後')

def t_forged(A, B, C):
    """★8 偽造輸入"""
    snap = lambda: (A.row(), B.row(), C.row(), q('SELECT id, state, ver, buyer FROM mk_listings ORDER BY id'), q('SELECT id, state, acc_id FROM mk_pending ORDER BY id'))
    gb = B.free_gear()[0]
    S = A.S(); ga = A.free_gear(); eq_u = ga[0]['u']; lock_u = ga[1]['u']; bind_u = ga[2]['u']; free_u = ga[3]['u']
    slot = next(iter(S.get('eq') or {'wpn': None})); S.setdefault('eq', {})[slot] = eq_u
    for x in S['gear']:
        if x['u'] == lock_u: x['lock'] = True
        if x['u'] == bind_u: x['bind'] = 1
    A.put(S); rebase()
    c, j = B.sell_item('MAT013', 5, 40); lidB = j['listing']                 # B 的掛單（total 200）
    c, j = A.sell_item('MAT011', 1, 77); lidA = j['listing']                 # A 自己的掛單
    c, j = C.sell_item('MAT011', 1, 50); x = B.buy(j['listing'], 50); pidC = [p['id'] for p in C.pend()][0]; pidB = [p['id'] for p in B.pend()][0]
    s0 = snap(); bad = []
    def chk(tag, r, want):
        if (r[0], r[1].get('error')) not in want: bad.append((tag, r[0], r[1].get('error')))
    v = A.ver
    # 裝備 u
    chk('other u', A.mk('sell', kind='gear', u=99999, unit=100, rid=rid(), base=v()), [(404, 'no item')])
    for uu in (-1, 0, 1.0, float(free_u), str(free_u), True, None, [free_u], {'u': free_u}, 10 ** 30):
        chk('u=%r' % (uu,), A.mk('sell', kind='gear', u=uu, unit=100, rid=rid(), base=v()), [(404, 'no item')])
    chk('equipped', A.mk('sell', kind='gear', u=eq_u, unit=100, rid=rid(), base=v()), [(409, 'equipped')])
    chk('locked', A.mk('sell', kind='gear', u=lock_u, unit=100, rid=rid(), base=v()), [(409, 'locked')])
    chk('bound', A.mk('sell', kind='gear', u=bind_u, unit=100, rid=rid(), base=v()), [(409, 'bound')])
    chk('gear qty 2', A.mk('sell', kind='gear', u=free_u, qty=2, unit=100, rid=rid(), base=v()), [(400, 'bad qty')])
    for kind in ('GEAR', 'gold', None, 1, ['gear'], ''):
        chk('kind=%r' % (kind,), A.mk('sell', kind=kind, u=free_u, code='MAT011', qty=1, unit=100, rid=rid(), base=v()), [(400, 'not tradable')])
    # 物品 code
    for cd in ('mat011', 'MAT011 ', ' MAT011', 'MAT011\n', 'MAT011\x00', 'ＭAT011', 'MAT999', "MAT011' OR '1'='1", '__proto__', 'gold', 'uid', ['MAT011'], {'code': 'MAT011'}, 11, True):
        chk('code=%r' % (cd,), A.mk('sell', kind='item', code=cd, qty=1, unit=100, rid=rid(), base=v()), [(400, 'not tradable')])
    have = A.S()['items']['MAT011']
    chk('qty>owned', A.sell_item('MAT011', have + 1, 100), [(409, 'bad qty')])
    chk('no such item owned', A.sell_item('GEM05', 1, 100), [(404, 'no item')])
    for qty in (-5, 0, 2.0, 1e2, '3', True, None, [1], {}, 1000, 2 ** 63, 2 ** 64 + 1, 10 ** 400):
        chk('qty=%r' % (qty,), A.sell_item('MAT011', qty, 100), [(400, 'bad qty')])
    for unit in (-5, 0, 2.5, 1e2, '3', True, False, None, [1], {}, 100_000_000, 2 ** 31, 2 ** 63, 2 ** 64 + 5, -2 ** 63, 10 ** 400):
        chk('unit=%r' % (unit,), A.sell_item('MAT011', 1, unit), [(400, 'bad price')])
    chk('total overflow', A.sell_item('MAT011', 11, 99_999_999), [(400, 'bad price')]); chk('total<10', A.sell_item('MAT011', 3, 3), [(400, 'bad price')])
    for tok in ('NaN', 'Infinity', '-Infinity', '1e999', '-0', '1E2', '0x10', '1_0'):
        for field in ('unit', 'qty'):
            body = json.dumps(A.b(kind='item', code='MAT011', qty=1, unit=50, rid=rid(), base=v())).replace('"%s": %s' % (field, '50' if field == 'unit' else '1'), '"%s": %s' % (field, tok))
            r = raw('/api/market/sell', body)
            if r[0] == 200: bad.append(('raw ' + field + '=' + tok, r[0]))
    # 客戶端自己附的裝備物件／價格欄位必須被忽略
    fake = dict(gear('RING', 100, 5, my='MY01'), u=free_u)
    r = A.mk('sell', kind='gear', u=free_u, unit=100, rid=rid(), base=v(), item=fake, g=fake, gear=fake, total=1, fee=0, tax=0, seller=B.aid, acc_id=B.aid, aid=B.aid, id=B.aid, state='sold', gid='G%d-%d' % (B.aid, gb['u']), n='神器', r=5, lv=100, expires=9e15)
    m = q('SELECT * FROM mk_listings WHERE id=?', (r[1].get('listing') or 0,))
    real = [x for x in ga if x['u'] == free_u][0]
    ok('★8 上架時客戶端夾帶的裝備物件／gid／seller／fee／total／state 全部被忽略：掛單內容取自伺服器存檔', r[0] == 200 and m and fp(json.loads(m[0]['item'])) == fp(real) and m[0]['seller'] == A.aid and m[0]['total'] == 100 and m[0]['fee'] == 1 and m[0]['tax'] == 5
       and m[0]['state'] == 'open' and m[0]['gid'] != 'G%d-%d' % (B.aid, gb['u']) and m[0]['r'] == real['r'] and m[0]['lv'] == real['lv'], (r[0], r[1].get('error'), m))
    A.cancel(r[1].get('listing')); A.claim(); s0 = snap()
    # 偽造身分
    r = post('/api/market/sell', dict(B.b(kind='gear', u=free_u, unit=100, rid=rid(), base=A.ver()), acc_id=A.aid, id=A.aid, seller=A.aid, aid=A.aid, uid=A.aid)); chk('forged ids in body', r, [(409, 'stale'), (404, 'no item')])
    r = post('/api/market/sell', {'name': A.n, 'acc': B.n, 'token': B.tok, 'kind': 'gear', 'u': free_u, 'unit': 100, 'rid': rid(), 'base': A.ver()}); chk('acc vs name', r, [(409, 'stale'), (404, 'no item')])
    r = post('/api/market/sell', {'name': A.n, 'token': B.tok, 'kind': 'gear', 'u': free_u, 'unit': 100, 'rid': rid(), 'base': A.ver()}); chk('A name + B token', r, [(403, 'login required')])
    # 別人的掛單／待領取
    chk("cancel other's listing", A.cancel(lidB), [(404, 'no item')])
    chk("claim other's pending", A.claim([pidC]), [(404, 'no item')]); chk("claim other's pending 2", A.claim([pidB, pidC]), [(404, 'no item')])
    chk('self buy', A.buy(lidA, 77), [(409, 'self')])
    chk('self buy via acc field', post('/api/market/buy', dict(A.b(id=lidA, total=77, ver=1, rid=rid(), base=A.ver()), acc_id=B.aid, buyer=B.aid)), [(409, 'self')])
    # buy 參數
    for idv in (-1, 0, 1.0, float(lidB), str(lidB), True, None, [lidB], {'id': lidB}, 2 ** 63, 10 ** 30, '%d OR 1=1' % lidB):
        chk('buy id=%r' % (idv,), A.mk('buy', id=idv, total=200, ver=1, rid=rid(), base=v()), [(400, 'bad request')])
    chk('buy unknown id', A.buy(987654321, 200), [(409, 'sold out')])
    for tv in (-200, 0, 200.0, '200', True, None, [200], 10 ** 12, 2 ** 63):
        chk('buy total=%r' % (tv,), A.mk('buy', id=lidB, total=tv, ver=1, rid=rid(), base=v()), [(400, 'bad price')])
    for vv in (-1, 1.0, '1', True, None, [1], 2 ** 63):
        chk('buy ver=%r' % (vv,), A.mk('buy', id=lidB, total=200, ver=vv, rid=rid(), base=v()), [(400, 'bad request')])
    for tv, vv in ((199, 1), (1, 1), (40, 1), (201, 1), (200, 0), (200, 2)):
        r = A.mk('buy', id=lidB, total=tv, ver=vv, rid=rid(), base=v()); chk('price mismatch %r/%r' % (tv, vv), r, [(409, 'price changed')])
        if (r[1].get('total'), r[1].get('ver')) != (200, 1): bad.append(('price changed payload', r[1]))
    for bv in (-1, 0, v() + 1, v() - 1, float(v()), str(v()), True, None, [v()], 2 ** 63):
        chk('buy base=%r' % (bv,), A.mk('buy', id=lidB, total=200, ver=1, rid=rid(), base=bv), [(409, 'stale')])
        chk('sell base=%r' % (bv,), A.mk('sell', kind='item', code='MAT011', qty=1, unit=100, rid=rid(), base=bv), [(409, 'stale')])
        chk('claim base=%r' % (bv,), B.mk('claim', ids='all', rid=rid(), base=bv if bv not in (v() + 1, v() - 1) else -7), [(409, 'stale')])
    # claim ids
    for ids in (None, '', 'ALL', 'all ', [], [0], [-1], [1.0], ['1'], [True], [None], [[pidB]], {'0': pidB}, pidB, [pidB, pidB], list(range(1, 52)), [2 ** 63], 'all;DROP TABLE mk_pending'):
        chk('claim ids=%r' % (ids,), B.mk('claim', ids=ids, rid=rid(), base=B.ver()), [(400, 'bad request')])
    # cancel id
    for idv in (-1, 0, 1.5, str(lidA), True, None, [lidA], 2 ** 63):
        chk('cancel id=%r' % (idv,), A.mk('cancel', id=idv, rid=rid()), [(400, 'bad request')])
    chk('cancel wrong base', A.mk('cancel', id=lidA, rid=rid(), base=v() - 1), [(409, 'stale')])
    ok('★8 偽造輸入（別人的／不存在的裝備 u、穿戴／鎖定／綁定、型別亂填、NaN／Infinity／超大數、自買、價格／版本不符、別人的掛單與待領取、偽造帳號欄位）全部被拒絕', not bad, bad[:8])
    ok('★8 以上全部被拒後：三個角色的存檔、所有掛單與待領取完全不變', snap() == s0)
    # search 的字串欄位
    n0 = q('SELECT COUNT(*) n FROM mk_listings')[0]['n']; bad = []
    for kw in ("' OR 1=1 --", '"; DROP TABLE mk_listings; --', '%', '_', '\\', "\\' OR ''='", '%%%%%%%%', 'x' * 5000, "') UNION SELECT token,2,3 FROM sessions --", '\x00', '魔%晶'):
        r = A.mk('search', q=kw)
        if r[0] != 200 or (kw in ('%', '_', '\\') and r[1]['total'] != 0) or 'token' in json.dumps(r[1]): bad.append(('q', kw[:30], r[0], r[1].get('total')))
    for key, vals in (('cat', ("mat' OR '1'='1", 'mat;--', ['mat'], {'a': 1}, 5, 'MAT')), ('sort', ('id; DROP TABLE mk_listings', 'unit DESC', ['pa'], {'a': 1}, 5, 'PA')), ('page', (-1, 1.5, '0', [0], 10 ** 9, True)),
                      ('lvMin', (-1, 101, '5', 1.5, [1])), ('r', (-1, 6, '1', True)), ('set', ('1', 2, [1])), ('wear', ('yes', 2, {})), ('q', (5, ['a'], {'a': 1}, True))):
        for val in vals:
            r = A.mk('search', **{key: val})
            if (r[0], r[1].get('error')) != (400, 'bad request'): bad.append((key, val, r[0], r[1].get('error')))
    ok('★8 search 的 q／cat／sort／page 等欄位塞 SQL 片段與亂型別：查詢安全（LIKE 萬用字元被跳脫）、資料表完好', not bad and q('SELECT COUNT(*) n FROM mk_listings')[0]['n'] == n0 and q('SELECT COUNT(*) n FROM sessions')[0]['n'] > 0, bad[:6])
    # 過大的 body、非物件 body、壞 JSON
    big = json.dumps(A.b(kind='item', code='MAT011', qty=1, unit=100, rid=rid(), base=A.ver(), pad='x' * 20000))
    rs = [raw('/api/market/sell', big), raw('/api/market/sell', '[1,2,3]'), raw('/api/market/sell', '{"name":'), raw('/api/market/buy', '"x"'), raw('/api/market/claim', 'null'), raw('/api/market/sell', '')]
    deep = raw('/api/market/sell', '{"name":"%s","token":"%s","rid":"deep1","base":%d,"kind":"item","code":"MAT011","qty":1,"unit":%s1%s}' % (A.n, A.tok, A.ver(), '[' * 3000, ']' * 3000))
    ok('★8 過大／非物件／壞 JSON／超深巢狀 body：全部非 200，伺服器仍正常、存檔不變', all(r[0] != 200 for r in rs + [deep]) and get('/api/config').get('sim') and snap() == s0, [r[0] for r in rs + [deep]])
    # 第 11 張
    for l in q("SELECT id FROM mk_listings WHERE seller=? AND state='open'", (A.aid,)): A.cancel(l['id'])
    A.claim(); got = [A.sell_item('MAT011', 1, 10 + i)[0] for i in range(10)]; g0 = A.gold(); x = A.sell_item('MAT011', 1, 99)
    v_ = A.ver(); res = par([req(A, 'sell', kind='item', code='MAT011', qty=1, unit=30 + i, rid=rid(), base=v_) for i in range(4)])
    ok('★8 第 11 張上架被拒（循序與 4 個同時）且不扣上架費', got == [200] * 10 and (x[0], x[1].get('error')) == (409, 'too many listings') and all(r[0] == 409 for r in res) and A.gold() == g0
       and q("SELECT COUNT(*) n FROM mk_listings WHERE seller=? AND state='open'", (A.aid,))[0]['n'] == 10, (got, x, errs(res)))
    lids = [l['id'] for l in q("SELECT id FROM mk_listings WHERE seller=? AND state='open'", (A.aid,))]
    # 上限邊界：取消一張後同時送 4 張上架 → 只會多一張
    A.cancel(lids[0]); v_ = A.ver(); res = par([req(A, 'sell', kind='item', code='MAT011', qty=1, unit=30 + i, rid=rid(), base=v_) for i in range(4)])
    ok('★8 只剩一個空位時同時送 4 張上架：只成立一張（其餘 stale／too many）', sorted(r[0] for r in res) == [200, 409, 409, 409] and q("SELECT COUNT(*) n FROM mk_listings WHERE seller=? AND state='open'", (A.aid,))[0]['n'] == 10, errs(res))
    # 金幣不足
    C.fix(gold=5); rebase(); c, j = B.sell_item('MAT013', 1, 500); x = C.buy(j['listing'], 500); y = C.sell_item('MAT011', 100, 999)
    ok('★8 金幣不足：買不了（掛單仍 open、沒有待領取）、付不起上架費也不能上架', (x[0], x[1].get('error')) == (409, 'not enough gold') and q('SELECT state FROM mk_listings WHERE id=?', (j['listing'],))[0]['state'] == 'open'
       and not q('SELECT 1 FROM mk_pending WHERE listing=?', (j['listing'],)) and y[1].get('error') in ('not enough gold', 'bad qty') and C.gold() == 5, (x, y))
    C.fix(gold=20000); rebase()
    # 同一個買家同時買兩張不同掛單（同 base）：只成立一筆，不會只扣一次款拿兩件
    c, j1 = B.sell_item('MAT013', 1, 300); c, j2 = B.sell_item('MAT013', 1, 300); g0 = C.gold(); v_ = C.ver()
    res = par([req(C, 'buy', id=j1['listing'], total=300, ver=1, rid=rid(), base=v_), req(C, 'buy', id=j2['listing'], total=300, ver=1, rid=rid(), base=v_)])
    nsold = q("SELECT COUNT(*) n FROM mk_listings WHERE id IN (?,?) AND state='sold'", (j1['listing'], j2['listing']))[0]['n']
    ok('★8 同一買家用同一個 base 同時買兩張：成立幾張就扣幾次款', nsold == sum(1 for r in res if r[0] == 200) == 1 and C.gold() == g0 - 300 * nsold, (errs(res), nsold, g0, C.gold()))
    conserved('偽造輸入測試後')
    for x in (A, B, C):
        for l in q("SELECT id FROM mk_listings WHERE seller=? AND state='open'", (x.aid,)): x.cancel(l['id'])
        x.claim(); x.claim()
    # 還原穿戴／鎖定／綁定
    S = A.S(); S['eq'][slot] = None
    for x in S['gear']:
        x['lock'] = False; x.pop('bind', None)
    A.put(S); rebase()

def t_bagfull(A, B):
    """背包滿／物品上限：留在待領取，不刪、不重複"""
    S0 = B.S(); S = json.loads(json.dumps(S0)); pad = []
    while len(S['gear']) < 100:
        g = gear('DAGGER', 5, 0); g['u'] = S['uid']; S['uid'] += 1; S['gear'].append(g); pad.append(g['u'])
    S.setdefault('items', {})['MAT015'] = 999_990; B.put(S)
    ga = A.free_gear()[0]; c, j = A.sell_gear(ga['u'], 100); l1 = j['listing']; c, j = A.sell_item('MAT015', 20, 10); l2 = j['listing']
    B.buy(l1, 100); B.buy(l2, 200); v = B.ver()
    x = B.claim(); p = B.pend()
    ok('背包滿＋物品達上限：409 bag full，兩筆都留在待領取、存檔不變', (x[0], x[1].get('error')) == (409, 'bag full') and len(p) == 2 and B.ver() == v and len(x[1].get('left') or []) == 2, (x, len(p)))
    x2 = [B.claim() for _ in range(3)]
    S = B.S(); S['gear'] = [g for g in S['gear'] if g['u'] not in pad]; S['items']['MAT015'] = S0.get('items', {}).get('MAT015', 0); B.put(S)
    if not S['items']['MAT015']:
        S = B.S(); del S['items']['MAT015']; B.put(S)
    y = B.claim()
    ok('清出空間後可以領回，物件與上架前相同', y[0] == 200 and any(fp(g) == fp(ga) for g in B.S()['gear']) and B.S()['items'].get('MAT015') == S0.get('items', {}).get('MAT015', 0) + 20 and not B.pend(), (y[0], y[1].get('error')))
    A.claim()
    conserved('背包滿測試後')

def t_pause(A, B):
    """★10 交易所暫停"""
    g = A.free_gear()[0]; c, j = A.sell_gear(g['u'], 150); l1 = j['listing']; c, j = A.sell_item('MAT011', 2, 50); l2 = j['listing']
    c, j = A.sell_item('MAT011', 1, 60); B.buy(j['listing'], 60)                                     # A 有貨款待領、B 有商品待領
    before = (q('SELECT id, state, ver FROM mk_listings ORDER BY id'), q('SELECT id, state FROM mk_pending ORDER BY id'), A.row(), B.row())
    set_flags(market=False)
    r = {'search': B.mk('search'), 'sell': B.sell_item('MAT013', 1, 50), 'buy': B.buy(l1, 150)}
    ok('★10 暫停：search／sell／buy → 403 feature off；託管、待領取、存檔完全不變', all((c, j.get('error')) == (403, 'feature off') for c, j in r.values())
       and (q('SELECT id, state, ver FROM mk_listings ORDER BY id'), q('SELECT id, state FROM mk_pending ORDER BY id'), A.row(), B.row()) == before and get('/api/config')['flags']['market'] is False, r)
    gA = A.gold(); m = A.mk('mine'); p = A.mk('pending'); lg = A.mk('log'); cx = A.cancel(l2); cl = A.claim(); clb = B.claim()
    ok('★10 暫停中：mine／pending／log／cancel／claim 照常，貨款與退回的商品都領得到', all(x[0] == 200 for x in (m, p, lg, cx, cl, clb)) and A.gold() == gA + 57 and not A.pend() and not B.pend()
       and q('SELECT state FROM mk_listings WHERE id=?', (l1,))[0]['state'] == 'open', [(x[0], x[1].get('error')) for x in (m, p, lg, cx, cl, clb)])
    dbw('UPDATE mk_listings SET expires=1 WHERE id=?', (l1,)); A.mk('mine'); x = A.claim()
    ok('★10 暫停中到期的掛單照樣退回並可領取', q('SELECT state FROM mk_listings WHERE id=?', (l1,))[0]['state'] == 'expired' and x[0] == 200 and any(fp(y) == fp(g) for y in A.S()['gear']), x[0])
    conserved('暫停期間')
    set_flags(market=True)
    c, j = A.sell_item('MAT011', 1, 60); x = B.buy(j.get('listing'), 60); s = B.mk('search')
    ok('★10 重新開啟：search／sell／buy 恢復', c == 200 and x[0] == 200 and s[0] == 200, (c, x[0], s[0]))
    A.claim(); B.claim()
    conserved('重新開啟後')

def t_auth(A, B, Lo, Nc):
    """13／14 授權、等級、無角色"""
    apis = {'search': {}, 'mine': {}, 'pending': {}, 'log': {}, 'sell': dict(kind='item', code='MAT011', qty=1, unit=50, rid='x1', base=1), 'cancel': dict(id=1, rid='x2'),
            'buy': dict(id=1, total=50, ver=1, rid='x3', base=1), 'claim': dict(ids='all', rid='x4', base=1)}
    c, j = A.sell_item('MAT011', 1, 50); lid = j['listing']; s0 = (A.row(), B.row(), q('SELECT id, state FROM mk_listings ORDER BY id'))
    t3 = post('/api/acc/login', {'name': A.n, 'pw': 'secret1'})[1]['token']; post('/api/acc/logout', {'name': A.n, 'token': t3})
    t4 = post('/api/acc/login', {'name': A.n, 'pw': 'secret1'})[1]['token']; dbw('UPDATE sessions SET expires=? WHERE token=?', (int(time.time() * 1000) - 1000, t4))
    bad = []
    for api, kw in apis.items():
        kw = dict(kw)
        if 'id' in kw: kw['id'] = lid
        if 'base' in kw: kw['base'] = A.ver()
        for tag, cred in (('no token', {'name': A.n}), ('empty token', {'name': A.n, 'token': ''}), ('no name', {'token': A.tok}), ("B's token", {'name': A.n, 'token': B.tok}), ('logged out', {'name': A.n, 'token': t3}),
                          ('expired', {'name': A.n, 'token': t4}), ('garbage', {'name': A.n, 'token': 'f' * 48}), ('token list', {'name': A.n, 'token': [A.tok]}), ('name list', {'name': [A.n], 'token': A.tok}),
                          ('sql name', {'name': "x' OR '1'='1", 'token': A.tok}), ('acc override', {'name': A.n, 'acc': B.n, 'token': A.tok}), ('no creds', {})):
            r = post('/api/market/' + api, dict(kw, **cred))
            if (r[0], r[1].get('error')) != (403, 'login required'): bad.append((api, tag, r[0], r[1].get('error')))
    hc = http.client.HTTPConnection('127.0.0.1', PORT, timeout=20); hc.request('GET', '/api/market/pending?name=%s&token=%s' % (A.n, A.tok)); gr = hc.getresponse(); gb = gr.read(); hc.close()
    ok('13 八個端點 × 12 種無效憑證（沒 token、別人的 token、已登出、已過期、亂填型別…）全部 403 login required；GET 不提供', not bad and gr.status != 200 and (A.row(), B.row(), q('SELECT id, state FROM mk_listings ORDER BY id')) == s0, (bad[:6], gr.status))
    # 等級與無角色
    Lo.give(gear('SWORD', 5, 1), items={'MAT011': 20}); Lo.fix(gold=5000, lv=1); rebase()
    r = {'search': Lo.mk('search'), 'sell': Lo.sell_item('MAT011', 5, 10), 'sellg': Lo.sell_gear(Lo.free_gear()[0]['u'], 50), 'buy': Lo.buy(lid, 50)}
    ok('14 Lv.1（門檻 Lv.2）：search／sell／buy → 403 level，金幣與物品不變、掛單仍在', all((c, j.get('error')) == (403, 'level') for c, j in r.values()) and Lo.gold() == 5000 and Lo.S()['items']['MAT011'] == 20
       and q('SELECT state FROM mk_listings WHERE id=?', (lid,))[0]['state'] == 'open', {k: (v[0], v[1].get('error')) for k, v in r.items()})
    post('/api/acc/save', {'name': Lo.n, 'token': Lo.tok, 'data': code(Lo.n, 99), 'force': True}); r = Lo.buy(lid, 50)
    r2 = Lo.mk('sell', kind='item', code='MAT011', qty=5, unit=10, rid=rid(), base=Lo.ver(), lv=99, S=json.dumps({'lv': 99}))
    ok('14 用舊式存檔把帳號等級灌成 99／body 自稱 lv 99：等級門檻仍看伺服器角色存檔', (r[0], r[1].get('error'), r2[0], r2[1].get('error')) == (403, 'level', 403, 'level'), (r, r2))
    r = {a: post('/api/market/' + a, Nc.b(**dict(kw, base=1))) for a, kw in apis.items()}
    ok('14 沒有角色的帳號：資產操作與 search 回 404 no character；純查詢回空清單；不產生任何資料列', all((r[a][0], r[a][1].get('error')) == (404, 'no character') for a in ('search', 'sell', 'buy', 'claim', 'cancel'))
       and all(r[a][0] == 200 and not r[a][1]['list'] for a in ('mine', 'pending', 'log')) and not q('SELECT 1 FROM mk_listings WHERE seller=?', (Nc.aid,)) and not q('SELECT 1 FROM mk_pending WHERE acc_id=?', (Nc.aid,)),
       {k: (v[0], v[1].get('error')) for k, v in r.items()})
    A.cancel(lid); A.claim()
    conserved('授權／等級測試後')

def rand_ops(us, seed, n, tag):
    """★11 隨機混合操作（固定種子）"""
    rng = random.Random(seed); cnt = {}; unexpected = []
    codes = ['MAT011', 'MAT015', 'MAT013', 'GEM01', 'IT011', 'pot']
    for i in range(n):
        u = rng.choice(us); op = rng.choices(['sellg', 'selli', 'buy', 'cancel', 'expire', 'claim', 'claim1'], [3, 5, 8, 2, 2, 3, 2])[0]
        if op == 'sellg':
            fg = u.free_gear()
            if not fg: continue
            r = u.sell_gear(rng.choice(fg)['u'], rng.randint(10, 400)); allow = ('too many listings',)
        elif op == 'selli':
            it = [(k, v) for k, v in (u.S().get('items') or {}).items() if k in codes and v > 0]
            if not it: continue
            k, v = rng.choice(it); r = u.sell_item(k, rng.randint(1, min(v, 9)), rng.randint(10, 60)); allow = ('too many listings',)
        elif op == 'buy':
            ls = q("SELECT id, total, ver FROM mk_listings WHERE state='open' AND seller<>?", (u.aid,))
            if not ls: continue
            m = rng.choice(ls); r = u.buy(m['id'], m['total'], m['ver']); allow = ('not enough gold', 'expired')
        elif op == 'cancel':
            ls = q("SELECT id FROM mk_listings WHERE state='open' AND seller=?", (u.aid,))
            if not ls: continue
            r = u.cancel(rng.choice(ls)['id']); allow = ('expired',)
        elif op == 'expire':
            ls = q("SELECT id FROM mk_listings WHERE state='open'")
            if not ls: continue
            dbw('UPDATE mk_listings SET expires=1 WHERE id=?', (rng.choice(ls)['id'],)); r = rng.choice(us).mk(rng.choice(['mine', 'search'])); allow = ()
        elif op == 'claim':
            r = u.claim(); allow = ('no item', 'bag full')
        else:
            p = u.pend()
            if not p: continue
            r = u.claim([x['id'] for x in rng.sample(p, min(len(p), rng.randint(1, 3)))]); allow = ('bag full',)
        key = op + (':ok' if r[0] == 200 else ':' + str(r[1].get('error'))); cnt[key] = cnt.get(key, 0) + 1
        if r[0] != 200 and r[1].get('error') not in allow: unexpected.append((i, op, r[0], r[1].get('error')))
        if i % 60 == 59 and not conserved('%s 第 %d 步' % (tag, i + 1), audit=False): break
    ok('★11 %s：%d 步隨機操作沒有非預期錯誤 %s' % (tag, n, json.dumps(cnt, ensure_ascii=False)), not unexpected and sum(v for k, v in cnt.items() if k.endswith(':ok')) > n // 2, unexpected[:6])
    conserved(tag + ' 結束')

def t_crash(A, B, C):
    """★9 交易進行中 SIGKILL 伺服器、同一個資料庫重啟"""
    rng = random.Random(909)
    sold_before = [r['id'] for r in q("SELECT id FROM mk_listings WHERE state='sold'")]
    allok = True; kills = 0; done_ops = [0]
    for rnd in range(4):
        stop = threading.Event()
        def worker(u, others, seed):
            r_ = random.Random(seed)
            while not stop.is_set():
                try:
                    op = r_.choice(['sell', 'buy', 'buy', 'claim', 'cancel'])
                    if op == 'sell':
                        it = [(k, v) for k, v in (u.S().get('items') or {}).items() if v > 0 and k.startswith(('MAT01', 'GEM0', 'IT0', 'pot'))]; fg = u.free_gear()
                        if fg and r_.random() < .4: x = u.sell_gear(r_.choice(fg)['u'], r_.randint(10, 200))
                        elif it: x = u.sell_item(r_.choice(it)[0], 1, r_.randint(10, 50))
                        else: continue
                    elif op == 'buy':
                        ls = q("SELECT id, total, ver FROM mk_listings WHERE state='open' AND seller<>?", (u.aid,))
                        if not ls: continue
                        m = r_.choice(ls); x = u.buy(m['id'], m['total'], m['ver'])
                    elif op == 'claim': x = u.claim()
                    else:
                        ls = q("SELECT id FROM mk_listings WHERE state='open' AND seller=?", (u.aid,))
                        if not ls: continue
                        x = u.cancel(r_.choice(ls)['id'])
                    if x[0] == 200: done_ops[0] += 1
                except Exception:
                    time.sleep(.02)
        ts = [threading.Thread(target=worker, args=(u, None, rnd * 10 + i), daemon=True) for i, u in enumerate((A, B, C, A, B, C))]
        [t.start() for t in ts]
        time.sleep(rng.uniform(.25, 1.4)); srv_stop(kill=True); kills += 1; stop.set(); [t.join(30) for t in ts]
        w = world(); b = BASE[0]
        if (w['gold'], w['items'], w['gears']) != (b['gold'], b['items'], b['gears']): allok = False; print('   crash round', rnd, 'offline mismatch', w['gold'], b['gold'], flush=True)
        if not srv_start(): ok('★9 重啟失敗', False); return
        if not conserved('★9 第 %d 次 SIGKILL 重啟後（已完成 %d 筆操作）' % (rnd + 1, done_ops[0])): allok = False
    ok('★9 交易爆量中 SIGKILL %d 次：每次重啟後金幣／物品／裝備都沒有增減，沒有半套掛單' % kills, allok and done_ops[0] > 20, done_ops[0])
    # 重送：崩潰前已提交的 rid，重啟後重送不會再做一次
    cleanup((A, B, C))
    r1 = rid(); body = json.dumps(A.b(kind='item', code='MAT011', qty=1, unit=40, rid=r1, base=A.ver())); a = raw('/api/market/sell', body); g0 = A.gold()
    r2 = rid(); bb = json.dumps(B.b(id=a[1]['listing'], total=40, ver=1, rid=r2, base=B.ver())); b_ = raw('/api/market/buy', bb); gb = B.gold()
    srv_stop(kill=True); srv_start()
    a2 = raw('/api/market/sell', body); b2 = raw('/api/market/buy', bb)
    ok('★9 已成功的上架／購買在伺服器被殺掉重啟後用同一個 rid 重送：回原結果，不重複扣款', a2[0] == 200 and a2[1].get('replay') and b2[0] == 200 and b2[1].get('replay') and A.gold() == g0 and B.gold() == gb, (a2[0], b2[0], a2[1].get('error'), b2[1].get('error')))
    # 停機跨過到期時間
    lids = []
    for i in range(3):
        c, j = A.sell_item('MAT011', 1, 30 + i); lids.append(j['listing'])
    g = A.free_gear()[0]; c, j = A.sell_gear(g['u'], 99); lids.append(j['listing'])
    c, j = A.sell_item('MAT011', 1, 77); keep = j['listing']
    dbw('UPDATE mk_listings SET expires=? WHERE id IN (%s)' % ','.join(map(str, lids)), (int(time.time() * 1000) + 700,))
    srv_stop(kill=True); time.sleep(1.2); srv_start()
    st = q('SELECT id, state FROM mk_listings WHERE id IN (%s)' % ','.join(map(str, lids))); ps = q("SELECT listing, COUNT(*) n FROM mk_pending WHERE listing IN (%s) AND state='new' AND reason='expired' GROUP BY listing" % ','.join(map(str, lids)))
    ok('★9 停機期間到期的掛單：重啟時自動到期並退回賣家待領取（各一筆）；未到期的仍 open', all(x['state'] == 'expired' for x in st) and len(ps) == 4 and all(p['n'] == 1 for p in ps) and q('SELECT state FROM mk_listings WHERE id=?', (keep,))[0]['state'] == 'open', (st, ps))
    x = B.buy(lids[0], 30); y = B.buy(keep, 77)
    ok('★9 重啟後：到期的不能買、未到期的可以買', x[1].get('error') == 'expired' and y[0] == 200, (x, y[0]))
    now_open = {r['id'] for r in q("SELECT id FROM mk_listings WHERE state='open'")}
    ok('★9 重啟後已售出的掛單沒有變回 open（%d 張）' % len(sold_before), not (now_open & set(sold_before)) and all(r['state'] == 'sold' for r in q("SELECT state FROM mk_listings WHERE id IN (%s)" % (','.join(map(str, sold_before)) or '0'))))
    cleanup((A, B, C))
    conserved('★9 全部結束')

def t_db_guards():
    """資料庫層保護（唯一索引／觸發器）：直接用 SQL 試著重複成交、重複領取"""
    sold = q("SELECT id, seller FROM mk_listings WHERE state='sold' LIMIT 1")[0]; done = q("SELECT id FROM mk_pending WHERE state='done' LIMIT 1")[0]; new = q("SELECT * FROM mk_pending WHERE state='new' LIMIT 1")
    tries = [("UPDATE mk_listings SET state='open', closed=NULL, buyer=NULL WHERE id=%d" % sold['id']), ("UPDATE mk_listings SET buyer=999 WHERE id=%d" % sold['id']),
             ("UPDATE mk_pending SET state='new', claimed=NULL WHERE id=%d" % done['id']), ("UPDATE mk_pending SET gold=gold+1000 WHERE id=%d" % done['id']),
             ("INSERT INTO mk_pending(acc_id,listing,reason,kind,gold,qty,state,ts) VALUES(%d,%d,'sold','gold',5,1,'new',1)" % (sold['seller'], sold['id'])),
             ("INSERT INTO mk_pending(acc_id,listing,reason,kind,gold,item,code,n,qty,state,ts) VALUES(%d,%d,'cancel','item',0,'{}','MAT011','x',1,'new',1)" % (sold['seller'], sold['id'])),
             ("INSERT INTO mk_pending(acc_id,listing,reason,kind,gold,qty,state,ts) VALUES(1,%d,'sold','gold',-5,1,'new',1)" % 987654),
             ("INSERT INTO mk_listings(seller,kind,item,code,n,cat,qty,unit,total,fee,tax,state,created,expires) VALUES(1,'item','{}','MAT011','x','mat',2,10,21,1,2,'open',1,2)"),
             ("INSERT INTO mk_listings(seller,kind,item,code,n,cat,qty,unit,total,fee,tax,state,buyer,created,expires,closed) VALUES(1,'item','{}','MAT011','x','mat',2,10,20,1,1,'sold',1,1,2,3)"),
             ("UPDATE mk_listings SET state='sold', closed=1, buyer=seller WHERE id=(SELECT id FROM mk_listings WHERE state='open' LIMIT 1)")]
    if new: tries.append("DELETE FROM mk_pending WHERE id=%d" % new[0]['id'])
    got = []
    for s in tries:
        try:
            dbw(s); got.append(s)
        except sqlite3.Error:
            pass
    ok('資料庫保護：已售出掛單改回 open／改買家、已領取列改回 new／改金額、同一掛單第二筆貨款或商品列、負金額、total≠unit×qty、自買、刪除未領取列 → SQLite 全部拒絕', not got, got)

def t_rate(A, B):
    """12 限流（測試開關關閉）"""
    srv_stop(); srv_start(norl=False)
    R = U('skRt'); R.fix(lv=20, gold=3000); R.give(items={'MAT011': 60}); rebase()   # v24.6 每日上架上限 20：用新賣家，這裡只測每分鐘限流
    lids = []
    for i in range(10):
        c, j = R.sell_item('MAT011', 1, 20); lids.append(j.get('listing'))
    g0 = B.gold(); v = B.ver(); out = []
    for i in range(60):
        out.append(B.buy(lids[i % 10], 20))
    n200 = sum(1 for x in out if x[0] == 200); nrate = sum(1 for x in out if x[0] == 429 and x[1].get('error') == 'rate'); sold = q("SELECT COUNT(*) n FROM mk_listings WHERE id IN (%s) AND state='sold'" % ','.join(map(str, lids)))[0]['n']
    ok('12 限流：60 次連續購買 → 超過 40 次後回 429 rate；成功幾筆就扣幾筆（%d 成功／%d 被限流）' % (n200, nrate), n200 == 10 == sold and nrate == 20 and B.gold() == g0 - 20 * n200, (n200, nrate, sold))
    pre = [B.mk('claim', ids='all', rid=rid(), base=-1) for _ in range(40)]                          # 失敗的請求也計數
    x = B.claim()
    ok('12 被限流的請求沒有任何效果（claim 用完額度後，正確的領取回 429 rate，待領取原封不動、存檔不變）', all(p[1].get('error') == 'stale' for p in pre) and (x[0], x[1].get('error')) == (429, 'rate')
       and len(q("SELECT 1 FROM mk_pending WHERE acc_id=? AND state='new'", (B.aid,))) == 10 and B.ver() == v + 10, (x[0], x[1].get('error')))
    rr = [R.sell_item('MAT011', 1, 20) for _ in range(25)]
    ok('12 sell 連發：超過 30 次（含前面 10 次）後 429 rate，沒有多扣上架費', sum(1 for r in rr if r[1].get('error') == 'rate') >= 5 and all(r[0] in (200, 409, 429) for r in rr), errs(rr)[-6:])
    conserved('限流測試後')
    srv_stop(); srv_start()
    for u in (A, B, R):
        for l in q("SELECT id FROM mk_listings WHERE seller=? AND state='open'", (u.aid,)): u.cancel(l['id'])
        u.claim(); u.claim()
    conserved('限流測試清場後')

def main():
    A = U('skA'); B = U('skB', 'mage'); C = U('skC', 'ranger'); Ds = [U('skD%d' % i) for i in range(8)]
    ok('建角成功（11 個）', all(x.created[0] == 200 for x in [A, B, C] + Ds), A.created)
    A2tok = post('/api/acc/login', {'name': A.n, 'pw': 'secret1', 'dev': 'dev2'})[1].get('token')
    ok('第二裝置登入（同帳號第二個 token）', A2tok and A2tok != A.tok)
    for x, g in ((A, 60000), (B, 60000), (C, 60000)):
        x.fix(lv=20, gold=g)
    for x in Ds: x.fix(lv=20, gold=3000)
    A.give(*[gear(k, lv, r) for k, lv, r in (('SWORD', 12, 2), ('B_HEAVY', 20, 3), ('RING', 15, 5), ('STAFF', 18, 4), ('NECK', 14, 2), ('SWORD', 30, 1), ('RING', 22, 3), ('STAFF', 8, 0))] + [gear('SWORD', 10 + i, i % 5) for i in range(28)],
           items={'MAT011': 400, 'MAT015': 200, 'GEM01': 30, 'IT011': 60})
    B.give(*[gear('STAFF', 10 + i, i % 5) for i in range(8)], items={'MAT013': 200, 'pot': 40, 'MAT011': 50})
    C.give(*[gear('NECK', 10 + i, i % 5) for i in range(8)], items={'MAT011': 100, 'GEM01': 10})
    rebase()
    conserved('初始狀態')
    t_buy_race(A, B, C, Ds)
    t_dup(A, B)
    t_claim_race(A, B, A2tok)
    t_cancel_buy(A, B)
    t_expiry(A, B, C)
    t_stale(A, B, C, A2tok)
    t_forged(A, B, C)
    t_bagfull(A, B)
    t_pause(A, B)
    rand_ops([A, B, C], 24024, 300, '隨機 300 步（種子 24024）')
    t_db_guards()
    t_crash(A, B, C)                                                  # 內含多次重啟（同時重置註冊限流）
    Lo = U('skLo'); Nc = U('skNc', char=False)
    ok('重啟後建立低等級帳號與無角色帳號', Lo.created[0] == 200 and Nc.tok, (Lo.created, Nc.reg))
    rebase()
    t_auth(A, B, Lo, Nc)
    t_rate(A, B)
    rand_ops([A, B, C], 7, 120, '崩潰／重啟後再隨機 120 步（種子 7）')
    for u in (A, B, C):
        for l in q("SELECT id FROM mk_listings WHERE seller=? AND state='open'", (u.aid,)): u.cancel(l['id'])
        u.claim(); u.claim(); u.claim()
    w = world()
    ok('最終：全部下架並領回後，沒有任何 open 掛單或未領取列；資產全部回到角色存檔', not q("SELECT 1 FROM mk_listings WHERE state='open'") and not q("SELECT 1 FROM mk_pending WHERE state='new'") and not q("SELECT 1 FROM items WHERE state IN ('market','pending')"))
    conserved('最終')
    led = q("SELECT acc_id, gold FROM ledger WHERE id IN (SELECT MAX(id) FROM ledger GROUP BY acc_id)")
    ok('最終：帳本最後一筆餘額＝角色金幣', all(l['gold'] == q('SELECT gold FROM chars WHERE acc_id=?', (l['acc_id'],))[0]['gold'] for l in led), led)
    err = open(os.path.join(tmp, 'server.err')).read()
    ok('伺服器沒有未處理的例外（stderr 無 Traceback）', 'Traceback' not in err, err[-1500:])

if __name__ == '__main__':
    try:
        if not srv_start():
            ok('伺服器啟動（需要 node 與 tools/sim_worker.js）', False); sys.exit(1)
        main()
    except KeyboardInterrupt:
        pass
    except Exception as e:
        import traceback; traceback.print_exc(); ok('測試程式本身例外', False, repr(e))
    finally:
        srv_stop()
        if not os.environ.get('MKS_KEEP'):
            shutil.rmtree(tmp, ignore_errors=True)
    bad = [n for n, c in R if not c]
    print('\nmarket24_sec: %d/%d passed' % (len(R) - len(bad), len(R)), ('FAILED: ' + '; '.join(bad)) if bad else '')
    sys.exit(1 if bad else 0)
