"""v24 冒險者交易所：伺服器端測試（標準函式庫；建角需要 node）
執行：python3 tests/market24_test.py            （拋棄式伺服器，預設埠 8951，可用 MK_PORT 改）
      python3 tests/market24_test.py --serve [埠]  只開測試伺服器並建立 mkA／mkB 兩個 Lv.20 測試角色（給 UI／其他測試用），Ctrl+C 結束
測試角色的等級、金幣、裝備、物品是直接改拋棄式資料庫的 chars.S（見 U.fix／U.give），正式伺服器沒有任何對應的 API。"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, threading, http.client
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVE = '--serve' in sys.argv
PORT = int(sys.argv[sys.argv.index('--serve') + 1]) if SERVE and len(sys.argv) > sys.argv.index('--serve') + 1 else int(os.environ.get('MK_PORT', '8951'))
tmp = tempfile.mkdtemp(prefix='mk24_')
for f in ('rank_server.py', 'db_admin.py'):
    shutil.copy(os.path.join(ROOT, 'tools', f), tmp)
FLAGS = os.path.join(tmp, 'flags.json'); DBF = os.path.join(tmp, 'game.db')
def set_flags(**kw):
    f = {'auth': True, 'market': True, 'daily': True}; f.update(kw)
    with open(FLAGS + '.t', 'w') as fp:
        json.dump(f, fp)
    os.replace(FLAGS + '.t', FLAGS)
set_flags()
ENV = dict(os.environ, RANK_PORT=str(PORT), RANK_GAME_DIR=ROOT, RANK_WORKERS='1', RANK_DB=DBF)
if SERVE:
    ENV['RANK_TEST_MK_NORL'] = '1'
import signal
def _term(*a):
    raise KeyboardInterrupt
signal.signal(signal.SIGTERM, _term)                              # 被 kill 時也會關掉測試伺服器
P = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
R = []
def ok(n, c, i=''):
    c = bool(c); R.append((n, c)); print(('PASS ' if c else 'FAIL ') + n, '' if c else str(i)[:400], flush=True)
def post(path, body):
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=60)
    try:
        c.request('POST', path, json.dumps(body), {'Content-Type': 'application/json'}); r = c.getresponse(); return r.status, json.loads(r.read() or b'{}')
    finally:
        c.close()
def get(path):
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=20)
    try:
        c.request('GET', path); return json.loads(c.getresponse().read())
    finally:
        c.close()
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
    c = sqlite3.connect(DBF, timeout=20); c.row_factory = sqlite3.Row
    try: return [dict(x) for x in c.execute(s, a).fetchall()]
    finally: c.close()
def dbw(s, a=()):
    c = sqlite3.connect(DBF, timeout=20)
    try:
        c.execute(s, a); c.commit()
    finally:
        c.close()
def admin(*a):
    p = subprocess.run([sys.executable, os.path.join(tmp, 'db_admin.py')] + list(a), env=ENV, capture_output=True, text=True, timeout=60)
    return p.returncode, p.stdout + p.stderr
RID = [0]
def rid():
    RID[0] += 1; return 'mk24-%d-%d' % (os.getpid(), RID[0])
def gear(k='SWORD', lv=12, r=2, **kw):
    """與遊戲 genGear 相同形狀的裝備物件（u 由 U.give 指定）"""
    g = {'u': 0, 'id': '%s_%03d' % (k, lv), 'k': k, 'lv': lv, 'r': r, 'p': 0, 'af': [{'id': 'LUK', 't': 1, 'v': 1}, {'id': 'PEN', 't': 0, 'v': 0.66}], 'sock': [None], 'set': None, 'my': None, 'lock': False}
    g.update(kw); return g
class U:
    def __init__(s, n, cls='swordsman'):
        s.n = n; s.tok = post('/api/acc/register', {'name': n, 'pw': 'secret1', 'data': code(n, 1)})[1]['token']; s.sid = 'sid_' + n
        s.created = post('/api/char/create', s.b(cname=n[:6], cls=cls, sex='m')); s.aid = q('SELECT id FROM accounts WHERE name=?', (n,))[0]['id']
    def b(s, **k): return dict({'name': s.n, 'token': s.tok, 'sid': s.sid}, **k)
    def st(s): return post('/api/char/state', s.b())[1]
    def S(s): return json.loads(q('SELECT S FROM chars WHERE acc_id=?', (s.aid,))[0]['S'])
    def ver(s): return q('SELECT ver FROM chars WHERE acc_id=?', (s.aid,))[0]['ver']
    def gold(s): return q('SELECT gold FROM chars WHERE acc_id=?', (s.aid,))[0]['gold']
    def put(s, S):
        js = json.dumps(S, ensure_ascii=False, separators=(',', ':'))
        dbw('UPDATE chars SET S=?, gold=?, lv=?, ver=ver+1 WHERE acc_id=?', (js, int(S.get('gold') or 0), int(S.get('lv') or 1), s.aid))
        dbw("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)", (s.aid, 0, 'fixture', 0, int(S.get('gold') or 0), 'test', 0))
    def fix(s, **kw):
        S = s.S(); S.update(kw); s.put(S)
    def give(s, *gs, items=None):
        """直接把裝備／物品放進測試角色的存檔；回傳各裝備的 u"""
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
    def claim(s, ids='all', r=None): return s.mk('claim', ids=ids, rid=r or rid(), base=s.ver())
    def pend(s): return s.mk('pending')[1].get('list', [])
def wait_up():
    for _ in range(120):
        time.sleep(.5)
        try:
            if get('/api/config').get('sim'): return True
        except Exception: pass
    return False
def serve():
    A = U('mkA'); B = U('mkB', 'mage')
    A.fix(lv=20, gold=50000); B.fix(lv=20, gold=50000)
    A.give(gear('SWORD', 12, 2), gear('B_HEAVY', 20, 3), gear('RING', 15, 5, my='MY01'), gear('STAFF', 18, 4, set='SET01'), items={'MAT011': 50, 'MAT015': 20, 'GEM01': 5, 'IT011': 30})
    B.give(gear('STAFF', 10, 1), gear('NECK', 14, 2), items={'MAT013': 40, 'pot': 10})
    print(json.dumps({'api': 'http://127.0.0.1:%d' % PORT, 'db': DBF, 'dir': tmp, 'accounts': [{'name': x.n, 'pw': 'secret1', 'token': x.tok, 'id': x.aid} for x in (A, B)]}), flush=True)
    while True:
        time.sleep(3600)
def main():
    cfg = get('/api/config')
    ok('config：flags.market 與 market 常數', cfg['flags'].get('market') is True and all(cfg.get('market', {}).get(k) == v for k, v in
       {'lv': 2, 'max': 10, 'hours': 72, 'listFee': 0.01, 'tax': 0.05, 'minTotal': 10, 'maxQty': 999}.items()), cfg.get('market'))
    A = U('mkA'); B = U('mkB', 'mage'); C = U('mkC'); D = U('mkD'); E = U('mkE', 'ranger'); F = U('mkF')
    ok('建角成功', all(x.created[0] == 200 for x in (A, B, C, D, E, F)), A.created)
    for x, g in ((A, 3000), (B, 6000), (D, 500), (E, 6000), (F, 3000)):
        x.fix(lv=20, gold=g)
    G0 = sum(x.gold() for x in (A, B, C, D, E, F))
    # ---- 等級 ----
    C.give(items={'MAT011': 20})
    c1, j1 = C.mk('search', sort='new', page=0); c2, j2 = C.sell_item('MAT011', 10, 5)
    ok('Lv1：search／sell 拒絕 level（3.2.23 起 Lv.2）', (c1, j1.get('error'), c2, j2.get('error')) == (403, 'level', 403, 'level'), (c1, j1, c2, j2))
    # ---- 非法數字（D） ----
    D.give(items={'MAT011': 100, 'MAT016': 5, 'tok': 5, 'dust': 5, 'mark6': 5})
    g0, v0, S0 = D.gold(), D.ver(), D.S()
    bad = []
    for unit in (-1, 0, 1.5, '100', True, None, 100_000_000, 10 ** 30, [5], 1e3):
        c, j = D.sell_item('MAT011', 10, unit)
        if (c, j.get('error')) != (400, 'bad price'): bad.append(('unit', unit, c, j))
    for qty in (0, -1, 1.5, '2', True, None, 1000, 10 ** 20):
        c, j = D.sell_item('MAT011', qty, 50)
        if (c, j.get('error')) != (400, 'bad qty'): bad.append(('qty', qty, c, j))
    for qty, unit in ((3, 3), (11, 99_999_999)):
        c, j = D.sell_item('MAT011', qty, unit)
        if (c, j.get('error')) != (400, 'bad price'): bad.append(('total', qty, unit, c, j))
    raw = '{"name":"mkD","token":"%s","kind":"item","code":"MAT011","qty":5,"unit":NaN,"rid":"nan-1","base":%d}' % (D.tok, D.ver())
    hc = http.client.HTTPConnection('127.0.0.1', PORT, timeout=20); hc.request('POST', '/api/market/sell', raw, {'Content-Type': 'application/json'}); rr = hc.getresponse(); rb = rr.read(); hc.close()
    if rr.status == 200: bad.append(('NaN', rr.status, rb))
    ok('非法數字全部拒絕（負、零、小數、字串、布林、null、超限、NaN、total 太小／太大）', not bad, bad)
    ok('拒絕後存檔與金幣不變、沒有掛單', (D.gold(), D.ver(), D.S()) == (g0, v0, S0) and not q('SELECT 1 FROM mk_listings WHERE seller=?', (D.aid,)))
    # ---- 白名單 ----
    bad = []
    for cd in ('MAT016', 'tok', 'dust', 'mark6', 'nope', '', None, 5):
        c, j = D.mk('sell', kind='item', code=cd, qty=1, unit=50, rid=rid(), base=D.ver())
        if (c, j.get('error')) != (400, 'not tradable'): bad.append((cd, c, j))
    ok('非白名單物品（首領印記、活動徽章、星塵、終局印記、未知 code）拒絕', not bad and D.S() == S0, bad)
    S = A.S(); eq_u = [u for u in (S.get('eq') or {}).values() if u]
    uL, uB, uT, uOK, uOK2, uOK3 = A.give(gear(lock=True), gear(bind=1), gear(id='SWORD_099'), gear('SWORD', 12, 2), gear('B_CLOTH', 18, 4, set='SET01'), gear('BOW', 30, 5, my='MY05'))
    res = {'equipped': A.sell_gear(eq_u[0], 100) if eq_u else (409, {'error': 'equipped'}), 'locked': A.sell_gear(uL, 100), 'bound': A.sell_gear(uB, 100)}
    ok('穿戴中／鎖定／綁定的裝備拒絕', all(v[0] == 409 and v[1].get('error') == k for k, v in res.items()), res)
    c1, j1 = A.sell_gear(uT, 100); c2, j2 = A.sell_gear(999999, 100); c3, j3 = A.mk('sell', kind='gear', u=uOK, unit=100, rid=rid(), base=A.ver() - 1)
    ok('非正式模板 not tradable、不存在 no item、舊版本 stale', (c1, j1.get('error'), c2, j2.get('error'), c3, j3.get('error')) == (400, 'not tradable', 404, 'no item', 409, 'stale'), (j1, j2, j3))
    c, j = A.mk('sell', kind='gear', u=uOK, unit=100, base=A.ver())
    ok('資產操作沒帶 rid 拒絕', c == 400 and j.get('error') == 'bad request', (c, j))
    # ---- 裝備上架 ----
    gobj = [g for g in A.S()['gear'] if g['u'] == uOK][0]; g0 = A.gold(); r1 = rid(); base = A.ver()
    c, j = A.mk('sell', kind='gear', u=uOK, unit=1000, rid=r1, base=base); L1 = j.get('listing')
    SA = A.S()
    ok('裝備上架：扣上架費 ceil(1%)=10、裝備離開背包、回傳 char_state', c == 200 and j.get('fee') == 10 and A.gold() == g0 - 10 and all(g['u'] != uOK for g in SA['gear']) and j.get('ver') == base + 1 and json.loads(j['S']) == SA, (c, str(j)[:300]))
    it = q("SELECT * FROM items WHERE state='market' AND acc_id=?", (A.aid,))
    ok('裝備託管：items.state=market、item_log 有紀錄', len(it) == 1 and q("SELECT 1 FROM item_log WHERE gid=? AND action='market_list'", (it[0]['gid'],)))
    c2, j2 = A.mk('sell', kind='gear', u=uOK, unit=1000, rid=r1, base=base)
    ok('rid 重送：回原結果、不重複扣費／上架', c2 == 200 and j2.get('replay') and j2.get('listing') == L1 and A.gold() == g0 - 10 and len(q('SELECT 1 FROM mk_listings WHERE seller=?', (A.aid,))) == 1, (c2, str(j2)[:200]))
    c3, j3 = A.mk('sell', kind='gear', u=uOK2, unit=1000, rid=r1, base=A.ver())
    ok('rid 用在不同內容 → rid reused', c3 == 409 and j3.get('error') == 'rid reused', (c3, j3))
    c, j = B.mk('search', sort='new', page=0); row = (j.get('list') or [{}])[0]
    ok('search：Listing 欄位齊全且由伺服器推導', c == 200 and j['total'] == 1 and j['pages'] == 1 and row.get('id') == L1 and row['kind'] == 'gear' and row['item'] == gobj and row['code'] == 'SWORD_012' and row['n'] == '銅長劍'
       and row['cat'] == 'weapon' and (row['r'], row['lv'], row['qty'], row['unit'], row['total'], row['fee'], row['tax'], row['state'], row['ver'], row['mine']) == (2, 12, 1, 1000, 1000, 10, 50, 'open', 1, False)
       and row['seller']['id'] == A.aid and row['expires'] - row['created'] == 72 * 3600000, row)
    c, j = A.mk('mine')
    ok('mine：open=1、max=10、mine=true', c == 200 and j['open'] == 1 and j['max'] == 10 and j['list'][0]['mine'] is True, j)
    # ---- 購買前檢查 ----
    c1, j1 = B.buy(L1, 999); c2, j2 = B.buy(L1, 1000, ver=2); c3, j3 = A.buy(L1, 1000); c4, j4 = D.buy(L1, 1000)
    ok('價格／版本不符 price changed；自買 self；金幣不足 not enough gold', (j1.get('error'), j2.get('error'), j3.get('error'), j4.get('error')) == ('price changed', 'price changed', 'self', 'not enough gold') and c4 == 409, (j1, j2, j3, j4))
    ok('失敗的購買不改任何資產：掛單仍 open、買家金幣不變', q('SELECT state FROM mk_listings WHERE id=?', (L1,))[0]['state'] == 'open' and D.gold() == 500 and not q('SELECT 1 FROM mk_pending'))
    bad = []
    for tot in (-1000, 0, 1000.0, '1000', True, None):
        c, j = B.buy(L1, tot)
        if c == 200 or j.get('error') not in ('bad price',): bad.append((tot, c, j))
    ok('購買的 total 非法型別拒絕', not bad and B.gold() == 6000, bad)
    # ---- 成交（賣家離線：A 不做任何事） ----
    va = A.ver(); ga = A.gold(); rb1 = rid(); bb = B.ver()
    c, j = B.mk('buy', id=L1, total=1000, ver=1, rid=rb1, base=bb); pidB = j.get('pending')
    ok('購買成功：買家扣 1000、商品進待領取（尚未進背包）', c == 200 and B.gold() == 5000 and pidB and not any(g.get('id') == 'SWORD_012' and g.get('af') == gobj['af'] for g in B.S()['gear']), (c, str(j)[:200]))
    ok('賣家離線成交：賣家存檔完全沒動，所得在待領取', A.ver() == va and A.gold() == ga and q("SELECT gold FROM mk_pending WHERE acc_id=? AND reason='sold' AND state='new'", (A.aid,))[0]['gold'] == 950)
    c2, j2 = B.mk('buy', id=L1, total=1000, ver=1, rid=rb1, base=bb)
    ok('購買 rid 重送：不重複扣款', c2 == 200 and j2.get('replay') and j2.get('pending') == pidB and B.gold() == 5000, (c2, str(j2)[:200]))
    c3, j3 = E.buy(L1, 1000); c4, j4 = B.buy(L1, 1000, ver=2)
    ok('已售出再買 → sold out、不扣款', c3 == 409 and j3.get('error') == 'sold out' and E.gold() == 6000 and j4.get('error') == 'sold out' and B.gold() == 5000, (j3, j4))
    pl = B.pend()
    ok('pending：買家看到裝備（完整物件）', len(pl) == 1 and pl[0]['id'] == pidB and pl[0]['kind'] == 'gear' and pl[0]['item'] == gobj and pl[0]['reason'] == 'bought' and pl[0]['listing'] == L1, pl)
    rc = rid(); bb = B.ver(); c, j = B.mk('claim', ids=[pidB], rid=rc, base=bb)
    got = [g for g in B.S()['gear'] if g.get('id') == 'SWORD_012' and g.get('af') == gobj['af']]
    same = bool(got) and json.dumps({k: v for k, v in got[0].items() if k != 'u'}, ensure_ascii=False, separators=(',', ':')) == json.dumps({k: v for k, v in gobj.items() if k != 'u'}, ensure_ascii=False, separators=(',', ':')) and list(got[0]) == list(gobj)
    ok('claim：裝備進買家背包，除 u 外逐位元組相同（含欄位順序）', c == 200 and j.get('done') == [pidB] and j.get('left') == [] and same and B.gold() == 5000, (c, str(j)[:200], got))
    itb = q("SELECT * FROM items WHERE gid=?", (it[0]['gid'],))[0]
    ok('裝備 gid 轉給買家（own，u 為新編號）', itb['state'] == 'own' and itb['acc_id'] == B.aid and got and itb['u'] == got[0]['u'], itb)
    c2, j2 = B.mk('claim', ids=[pidB], rid=rc, base=bb); c3, j3 = B.claim([pidB])
    ok('claim 重送不重複入帳；換 rid 再領 → no item', c2 == 200 and j2.get('replay') and len([g for g in B.S()['gear'] if g.get('af') == gobj['af'] and g.get('id') == 'SWORD_012']) == 1 and c3 == 404 and j3.get('error') == 'no item', (c2, c3, j3))
    c, j = A.claim()
    ok('賣家領取所得：+950（成交稅 ceil(5%)=50）', c == 200 and A.gold() == ga + 950 and len(j.get('done')) == 1, (c, str(j)[:200]))
    lg = A.mk('log')[1].get('list', []); lgb = B.mk('log')[1].get('list', [])
    ok('log：賣家有 list／sell／claim，買家有 buy／claim，對象名稱與已領取標記', {x['type'] for x in lg} >= {'list', 'sell', 'claim'} and {x['type'] for x in lgb} >= {'buy', 'claim'}
       and [x for x in lg if x['type'] == 'sell'][0].get('other', {}).get('name') and [x for x in lg if x['type'] == 'sell'][0]['claimed'] is True and [x for x in lgb if x['type'] == 'buy'][0]['tax'] == 50, (lg, lgb))
    # ---- 物品批量、手續費算術 ----
    A.give(items={'MAT011': 50, 'IT011': 30, 'GEM01': 5})
    ga = A.gold(); c, j = A.sell_item('MAT011', 30, 7); L2 = j.get('listing')
    ok('物品上架：30 個×7=210，上架費 ceil(2.1)=3，存檔扣 30 個', c == 200 and j.get('fee') == 3 and A.gold() == ga - 3 and A.S()['items']['MAT011'] == 20, (c, str(j)[:200]))
    c, j = A.sell_item('IT011', 10, 1); L3 = j.get('listing'); c2, j2 = A.sell_item('GEM01', 1, 101); L4 = j2.get('listing')
    rows = {r['id']: r for r in q('SELECT * FROM mk_listings WHERE id IN (?,?,?)', (L2, L3, L4))}
    ok('手續費／稅：最低 1 與無條件進位（total 10→1/1；101→2/6；210→3/11）', (rows[L3]['fee'], rows[L3]['tax'], rows[L4]['fee'], rows[L4]['tax'], rows[L2]['fee'], rows[L2]['tax']) == (1, 1, 2, 6, 3, 11), rows)
    c, j = A.sell_item('MAT011', 21, 5)
    ok('數量超過持有 → bad qty', c == 409 and j.get('error') == 'bad qty', (c, j))
    gb = B.gold(); c, j = B.buy(L2, 210); c2, j2 = B.buy(L3, 10)
    mb = (B.S().get('items') or {}).get('MAT011', 0)
    c3, j3 = B.claim()
    Sb = B.S()['items']
    ok('物品整筆成交＋領取：買家 +30 MAT011、+10 IT011，扣 220', c == 200 and c2 == 200 and c3 == 200 and Sb.get('MAT011') == mb + 30 and Sb.get('IT011', 0) >= 10 and B.gold() == gb - 220, (c, c2, c3, str(j3)[:200]))
    ga = A.gold(); c, j = A.claim()
    ok('賣家所得：210−11＋10−1=208', c == 200 and A.gold() == ga + 208, (c, A.gold() - ga))
    c, j = B.mk('search', cat='gem', sort='pa'); c2, j2 = B.mk('search', q='赤', sort='pd'); c3, j3 = B.mk('search', cat='weapon')
    ok('search 篩選：分類、關鍵字', j.get('total') == 1 and j['list'][0]['code'] == 'GEM01' and j['list'][0]['item'] == {'code': 'GEM01', 'n': '赤晶'} and j2.get('total') == 1 and j3.get('total') == 0, (j, j2, j3))
    # ---- 下架 ----
    ga = A.gold(); rc = rid(); c, j = A.mk('cancel', id=L4, rid=rc); c2, j2 = A.mk('cancel', id=L4, rid=rc); c3, j3 = A.mk('cancel', id=L4, rid=rid()); c4, j4 = B.mk('cancel', id=L4, rid=rid())
    ok('下架：ok、重送同結果、再下架 sold out、他人下架 no item、上架費不退', c == 200 and j.get('ok') is True and c2 == 200 and j2.get('replay') and (c3, j3.get('error')) == (409, 'sold out') and (c4, j4.get('error')) == (404, 'no item') and A.gold() == ga, (j, j2, j3, j4))
    pl = A.pend(); g1 = (A.S().get('items') or {}).get('GEM01', 0); c, j = A.claim()
    ok('下架的商品進賣家待領取（cancel），領回後數量恢復', len(pl) == 1 and pl[0]['reason'] == 'cancel' and pl[0]['kind'] == 'item' and pl[0]['qty'] == 1 and c == 200 and A.S()['items'].get('GEM01') == g1 + 1, (pl, c, j))
    c, j = B.buy(L4, 101); ok('已下架的商品不能買', c == 409 and j.get('error') == 'sold out', (c, j))
    # ---- 到期 ----
    c, j = A.sell_gear(uOK2, 500); L5 = j.get('listing'); c, j = A.sell_gear(uOK3, 800); L6 = j.get('listing')
    c, j = E.mk('search', set=True); c2, j2 = E.mk('search', myth=True); c3, j3 = E.mk('search', wear=True); c4, j4 = E.mk('search', r=5, lvMin=25, lvMax=40); c5, j5 = B.mk('search', wear=True)
    J3WANT = [L5] if E.S().get('lv', 0) >= 18 else []   # 3.0.3：防具所有職業都能穿，只看等級
    ok('search 篩選：套裝、神話、可穿戴（依職業與等級）、等級與稀有度', [x['id'] for x in j['list']] == [L5] and [x['id'] for x in j2['list']] == [L6] and [x['id'] for x in j3['list']] == J3WANT and [x['id'] for x in j4['list']] == [L6] and [x['id'] for x in j5['list']] == [L5]
       and j['list'][0]['set'] == 'SET01' and j2['list'][0]['myth'] == 'MY05' and j['list'][0]['cat'] == 'armor', (j, j2, j3, j4, j5))
    past = int(time.time() * 1000) - 1000
    dbw('UPDATE mk_listings SET expires=? WHERE id=?', (past, L5))
    ge = E.gold(); c, j = E.buy(L5, 500)
    ok('過期商品不能買（尚未掃描也拒絕 expired）、不扣款', c == 409 and j.get('error') == 'expired' and E.gold() == ge, (c, j))
    ok('過期 → 賣家待領取恰好一筆（expired）', q('SELECT state FROM mk_listings WHERE id=?', (L5,))[0]['state'] == 'expired' and len(q('SELECT 1 FROM mk_pending WHERE listing=?', (L5,))) == 1)
    dbw('UPDATE mk_listings SET expires=? WHERE id=?', (past, L6))
    for _ in range(2):
        E.mk('search'); A.mk('mine')
    rc1, out1 = admin('settle'); rc2, out2 = admin('settle')
    pe = q('SELECT * FROM mk_pending WHERE listing IN (?,?)', (L5, L6))
    ok('到期掃描可重複執行：每張掛單只退回一次', len(pe) == 2 and all(p['reason'] == 'expired' and p['acc_id'] == A.aid for p in pe) and rc1 == 0 and rc2 == 0, (pe, out1, out2))
    c, j = A.mk('cancel', id=L6, rid=rid()); ok('已到期的掛單不能再下架（不會重複退回）', c == 409 and j.get('error') == 'expired' and len(q('SELECT 1 FROM mk_pending WHERE listing=?', (L6,))) == 1, (c, j))
    try:
        dbw("UPDATE mk_listings SET state='open', closed=NULL WHERE id=?", (L6,)); trig = False
    except sqlite3.DatabaseError:
        trig = True
    try:
        dbw("INSERT INTO mk_pending(acc_id,listing,reason,kind,gold,item,gid,code,n,qty,state,ts) VALUES(?,?,'cancel','gear',0,'{}','x','c','n',1,'new',1)", (A.aid, L6)); uniq = False
    except sqlite3.DatabaseError:
        uniq = True
    ok('資料庫層：已關閉掛單不能改回 open、同一掛單商品不能產生第二筆待領取', trig and uniq)
    # ---- 背包已滿 ----
    S = A.S(); keep = len(S['gear']); S['gear'] += [dict(gear('RING', 5, 0), u=900000 + i) for i in range(100 - keep)]; A.put(S)
    c, j = A.claim(); n_new = len(q("SELECT 1 FROM mk_pending WHERE acc_id=? AND state='new'", (A.aid,)))
    ok('背包已滿：409 bag full、待領取原封不動', c == 409 and j.get('error') == 'bag full' and len(j.get('left', [])) == 2 and n_new == 2 and len(A.S()['gear']) == 100, (c, j, n_new))
    S = A.S(); S['gear'].pop(); A.put(S)
    c, j = A.claim()
    ok('只剩一格：領一件、另一件留在待領取並說明原因', c == 200 and len(j['done']) == 1 and len(j['left']) == 1 and j['left'][0]['why'] == 'bag full' and len(A.pend()) == 1 and len(A.S()['gear']) == 100, (c, str(j)[-300:]))
    S = A.S(); S['gear'] = [g for g in S['gear'] if g['u'] < 900000]; A.put(S)
    c, j = A.claim(); ok('清出空間後領回', c == 200 and not A.pend(), (c, str(j)[-200:]))
    # ---- 掛機／探索中／版本 ----
    A.fix(idle={'area': 'z1', 'start': 1}); u7 = [g['u'] for g in A.S()['gear'] if g.get('id') == 'BOW_030'][0]
    c, j = A.sell_gear(u7, 300); c2, j2 = A.buy(L3, 10)
    ok('掛機中：上架／購買拒絕 idle', (c, j.get('error'), c2, j2.get('error')) == (409, 'idle', 409, 'idle'), (j, j2))
    A.fix(idle=None)
    dbw("INSERT INTO play_runs(acc_id, run, k) VALUES(?, 'testrun', 0)", (A.aid,))
    c, j = A.sell_gear(u7, 300); c2, j2 = A.claim(); c3, j3 = A.mk('pending')
    dbw('DELETE FROM play_runs WHERE acc_id=?', (A.aid,))
    ok('探索中：上架／領取拒絕 in run；pending 仍可查看', (c, j.get('error'), c2, j2.get('error'), c3) == (409, 'in run', 409, 'in run', 200), (j, j2, c3))
    # ---- 上限 10 ----
    F.give(items={'MAT012': 200}); rs_ = [F.sell_item('MAT012', 10, 5) for _ in range(11)]
    ok('同時上架上限 10：第 11 筆 too many listings', all(x[0] == 200 for x in rs_[:10]) and rs_[10][0] == 409 and rs_[10][1].get('error') == 'too many listings' and F.gold() == 3000 - 10, [x[1].get('error') for x in rs_])
    # ---- 金幣不足付上架費 ----
    G0 -= C.gold(); C.fix(lv=20, gold=0); c, j = C.sell_item('MAT011', 10, 5)
    ok('金幣不足付上架費 → not enough gold，物品不動', c == 409 and j.get('error') == 'not enough gold' and C.S()['items']['MAT011'] == 20, (c, j))
    # ---- 兩個買家同時搶 ----
    c, j = A.sell_gear(u7, 2000); L7 = j.get('listing'); out = {}
    gb, ge = B.gold(), E.gold(); bar = threading.Barrier(2)
    def race(x):
        body = x.b(id=L7, total=2000, ver=1, rid=rid(), base=x.ver()); bar.wait(); out[x.n] = post('/api/market/buy', body)
    ts = [threading.Thread(target=race, args=(x,)) for x in (B, E)]; [t.start() for t in ts]; [t.join() for t in ts]
    win = [n for n, v in out.items() if v[0] == 200]; lose = [n for n, v in out.items() if v[0] != 200]
    ok('兩人同時購買：只有一人成功，另一人 sold out 且金幣原封不動', len(win) == 1 and len(lose) == 1 and out[lose[0]][1].get('error') == 'sold out' and (gb - B.gold()) + (ge - E.gold()) == 2000
       and len(q("SELECT 1 FROM mk_pending WHERE listing=? AND kind='gear'", (L7,))) == 1 and len(q("SELECT 1 FROM mk_pending WHERE listing=? AND kind='gold'", (L7,))) == 1, out)
    # ---- 暫停交易所：待領取仍可領 ----
    set_flags(market=False); cfg = get('/api/config')
    r_ = {k: B.mk(k, **v) for k, v in {'search': {}, 'sell': dict(kind='item', code='MAT011', qty=1, unit=50, rid=rid(), base=B.ver()), 'buy': dict(id=L3, total=10, ver=1, rid=rid(), base=B.ver())}.items()}
    ok('market 關閉：search／sell／buy 回 feature off', not cfg['flags']['market'] and all(v[0] == 403 and v[1].get('error') == 'feature off' for v in r_.values()), r_)
    w = B if win == ['mkB'] else E
    c1, j1 = w.mk('pending'); c2, j2 = w.claim(); c3, j3 = A.claim(); fl = F.mk('mine')[1]['list'][0]['id']; c4, j4 = F.mk('cancel', id=fl, rid=rid()); c5, j5 = F.claim(); c6, j6 = F.mk('log')
    ok('market 關閉：pending／claim／cancel／mine／log 照常，資產不會卡住', (c1, c2, c3, c4, c5, c6) == (200,) * 6 and len(j1['list']) == 1 and not w.pend() and not A.pend(), (c1, c2, c3, c4, c5, c6, j2.get('error'), j3.get('error'), j4, j5.get('error')))
    set_flags()
    # ---- 管理工具 ----
    fl2 = F.mk('mine')[1]['list'][0]['id']
    rc, out_ = admin('market-delist', str(fl2), 'test', 'reason')
    pa = q("SELECT * FROM mk_pending WHERE listing=?", (fl2,))
    ok('db_admin market-delist：退回賣家待領取（admin）、寫稽核列', rc == 0 and len(pa) == 1 and pa[0]['reason'] == 'admin' and pa[0]['acc_id'] == F.aid and q("SELECT 1 FROM mk_admin WHERE action='delist' AND listing=?", (fl2,)), (rc, out_))
    rc2, o2 = admin('market-delist', str(fl2), 'again'); ok('重複強制下架被拒絕', rc2 == 2 and len(q('SELECT 1 FROM mk_pending WHERE listing=?', (fl2,))) == 1, (rc2, o2))
    rc, o = admin('market-pause', 'on'); off = get('/api/config')['flags']['market']; rc2, o2 = admin('market-pause', 'off'); on = get('/api/config')['flags']['market']
    ok('db_admin market-pause on／off 切換開關、不動託管與待領取', rc == 0 and rc2 == 0 and off is False and on is True and len(q("SELECT 1 FROM mk_admin WHERE action IN ('pause','resume')")) == 2, (o, o2))
    outs = [admin(x) for x in ('market-list', 'market-log', 'market-pending', 'market-stats', 'market-flag', 'market-admin-log')]
    st = json.loads([l for l in outs[3][1].splitlines() if l.startswith('{')][0])
    ok('db_admin market-list／log／pending／stats／flag 可執行', all(x[0] == 0 for x in outs) and st['open'] == q("SELECT COUNT(*) n FROM mk_listings WHERE state='open'")[0]['n'] and st['recycled'] == st['fees'] + st['taxes'], [x[1][:150] for x in outs])
    c, j = F.claim(); ok('強制下架的商品可領回', c == 200 and not F.pend(), (c, j.get('error')))
    # ---- 限流 ----
    codes = [C.mk('log')[0] for _ in range(100)]
    ok('限流：同帳號短時間大量請求回 429 rate', 429 in codes and codes[0] == 200 and C.mk('log')[1].get('error') == 'rate', codes[-5:])
    # ---- 守恆 ----
    rc, o = admin('market-audit')
    ok('market-audit：資產守恆檢查通過', rc == 0 and 'market-audit ok' in o, o)
    fees = q('SELECT COALESCE(SUM(fee),0) s FROM mk_listings')[0]['s']; taxes = q("SELECT COALESCE(SUM(tax),0) s FROM mk_listings WHERE state='sold'")[0]['s']
    unc = q("SELECT COALESCE(SUM(gold),0) s FROM mk_pending WHERE state='new'")[0]['s']
    G1 = sum(x.gold() for x in (A, B, C, D, E, F)) + 0
    ok('全體金幣守恆：期末 = 期初 − (上架費＋成交稅) − 未領取所得', G1 == G0 - fees - taxes - unc, (G0, G1, fees, taxes, unc))
    dup = q("SELECT gid, COUNT(*) n FROM items WHERE state IN ('own','market','pending') GROUP BY gid HAVING n>1")
    led = q("SELECT acc_id, gold FROM ledger WHERE id IN (SELECT MAX(id) FROM ledger GROUP BY acc_id)")
    ok('帳本最後一筆餘額＝角色金幣；沒有重複的裝備 gid', not dup and all(l['gold'] == q('SELECT gold FROM chars WHERE acc_id=?', (l['acc_id'],))[0]['gold'] for l in led), (dup, led))
    # ---- v24.1：可穿戴篩選（職業＋等級＋轉職）、未轉職可買不可穿、綁定拒絕、高強化裝備完整保存（放在守恆檢查之後，使用獨立帳號） ----
    X = U('mkX', 'ranger'); Y = U('mkY', 'ranger'); Z = U('mkZ')
    X.fix(lv=40, gold=900000); Y.fix(lv=35, gold=900000); Z.fix(lv=35, gold=5000)
    rich = gear('B_LIGHT', 30, 5, p=12, af=[{'id': 'LUK', 't': 1, 'v': 3}, {'id': 'PEN', 't': 0, 'v': 0.66}, {'id': 'CRIT', 't': 2, 'v': 2.5}, {'id': 'HP', 't': 1, 'v': 41}, {'id': 'DEF', 't': 0, 'v': 7}],
                sock=['GEM01', 'GEM02'], set='SET05', my='MY03', rf=2)
    uD, uD38, uR, uBd, uBd2 = X.give(gear('DAGGER', 30, 2), gear('DAGGER', 38, 2), rich, gear('DAGGER', 30, 1, bind=1), gear('RING', 30, 5, p=12, bind=True, my='MY01'))
    Sx = X.S(); c, j = X.sell_gear(uBd, 100); c2, j2 = X.sell_gear(uBd2, 100)
    ok('v24.1 綁定裝備（bind:1／true）上架被拒絕 bound，存檔與金幣不變、沒有產生掛單', (c, j.get('error'), c2, j2.get('error')) == (409, 'bound', 409, 'bound') and X.S() == Sx and not q("SELECT 1 FROM mk_listings WHERE seller=?", (X.aid,)), (j, j2))
    LD = X.sell_gear(uD, 300)[1].get('listing'); LD38 = X.sell_gear(uD38, 300)[1].get('listing'); c, j = X.sell_gear(uR, 500000); LR = j.get('listing')
    mine = lambda u: {x['id'] for x in u.mk('search', wear=True)[1].get('list', [])} & {LD, LD38, LR}
    w0 = mine(Y)                                    # 遊俠 Lv.35 未轉職：只有輕甲
    Y.fix(adv='assassin'); w1 = mine(Y)             # 刺客 Lv.35：匕首 Lv.30＋輕甲；Lv.38 匕首等級不足
    Y.fix(lv=29); w2 = mine(Y)                      # 刺客 Lv.29：全部等級不足
    Y.fix(lv=35); w3 = mine(Z)                      # 劍士 Lv.35：3.0.3 防具統一後輕甲也能穿（匕首仍不行）
    ok('v24.1 wear 篩選：職業類型＋等級 ≤ 自己＋專屬類型需已轉職（S.adv）', LD and LD38 and LR and w0 == {LR} and w1 == {LD, LR} and w2 == set() and w3 == {LR}, (LD, LD38, LR, w0, w1, w2, w3))
    lst = {x['id']: x for x in Z.mk('search', lvMin=30, lvMax=38)[1].get('list', [])}
    ok('v24.1 掛單欄位：lv、r、set、myth、名稱含強化值', LR in lst and lst[LR]['lv'] == 30 and lst[LR]['r'] == 5 and lst[LR]['set'] == 'SET05' and lst[LR]['myth'] == 'MY03' and '+12' in lst[LR]['n'] and lst[LR]['item'] == dict(rich, u=uR), lst.get(LR))
    c, j = Z.buy(LD, 300); pz = j.get('pending'); c2, j2 = Z.claim([pz]); zg = [g for g in Z.S()['gear'] if g.get('id') == 'DAGGER_030']
    ok('v24.1 未轉職玩家可以購買 Lv.30 專屬裝備（能買、能領，只是不能穿）', c == 200 and c2 == 200 and len(zg) == 1 and not Z.S().get('adv'), (c, j, c2, j2))
    c, j = Y.buy(LR, 500000); py = j.get('pending'); c2, j2 = Y.claim([py]); got = [g for g in Y.S()['gear'] if g.get('id') == 'B_LIGHT_030' and g.get('p') == 12]
    src = dict(rich, u=uR); dj = lambda g: json.dumps({k: v for k, v in g.items() if k != 'u'}, ensure_ascii=False, separators=(',', ':'))
    ok('v24.1 高強化裝備（+12、5 詞條、2 孔寶石、套裝、神話、重鑄次數）上架→購買→領取：除 u 外 JSON 完全相同（含欄位順序），賣家背包已移除',
       c == 200 and c2 == 200 and len(got) == 1 and dj(got[0]) == dj(src) and list(got[0]) == list(src) and not any(g.get('u') == uR for g in X.S()['gear']), (c, j, c2, j2, got))
    rc, o = admin('market-audit'); ok('v24.1 追加交易後 market-audit 仍通過', rc == 0 and 'market-audit ok' in o, o)
UPG = r"""
import os, sys, json, sqlite3
sys.path.insert(0, sys.argv[1]); os.environ['RANK_DB'] = sys.argv[2]
import rank_server as rs
c = rs.db(); c.executescript(rs.SCHEMA); c.executescript(rs.SCHEMA2); c.executescript(rs.SCHEMA3)      # 舊版資料庫（沒有 mk_* 表）
c.execute("INSERT INTO items VALUES('G1-5',1,NULL,'SWORD_012',2,12,'market',0,1,1)")
c.execute("INSERT INTO market(seller,gid,item,code,r,lv,price,state,created,expires) VALUES(1,'G1-5','{\"u\":5}','SWORD_012',2,12,99,'open',1,2)")
c.execute("INSERT INTO market(seller,gid,item,code,r,lv,price,state,created,expires,closed) VALUES(1,'G1-6','{}','X',0,1,5,'sold',1,2,3)")
c.execute("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(1,1,'create',0,100,'x',1)")
before = [tuple(r) for r in c.execute('SELECT * FROM ledger')] + [tuple(r) for r in c.execute('SELECT * FROM items')]
rs.init_db(); rs.init_db()
tabs = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type IN ('table','trigger','index')")}
after = [tuple(r) for r in c.execute('SELECT * FROM ledger')] + [tuple(r) for r in c.execute('SELECT * FROM items')]
with rs.tx() as c2:
    a = rs.market_audit(c2)
print(json.dumps({'tabs': sorted(t for t in tabs if t.startswith(('mk_', 'ux_mk', 'tg_mk'))), 'same': before == after, 'market': [dict(r) for r in c.execute('SELECT id,state FROM market')],
                  'mail': [dict(r) for r in c.execute('SELECT acc_id,kind,gid,state FROM mail')], 'audit': a['ok'], 'issues': a['issues']}))
"""
def upgrade_test():
    d2 = tempfile.mkdtemp(prefix='mk24u_')
    p = subprocess.run([sys.executable, '-c', UPG, tmp, os.path.join(d2, 'old.db')], capture_output=True, text=True, timeout=60)
    try:
        o = json.loads(p.stdout.strip().splitlines()[-1])
    except Exception:
        ok('舊資料庫就地升級', False, p.stdout + p.stderr); return
    ok('舊資料庫就地升級：新增 mk_* 表／索引／觸發器、既有資料列不變、init_db 可重複執行', o['same'] and {'mk_listings', 'mk_pending', 'mk_log', 'mk_admin', 'ux_mkl_gid', 'ux_mkp_goods', 'tg_mkl_closed', 'tg_mkp_done'} <= set(o['tabs']), o)
    ok('舊交易所殘留的 open 掛單只退回賣家信箱一次（資料不刪）、稽核通過', [m['state'] for m in o['market']] == ['cancel', 'sold'] and o['mail'] == [{'acc_id': 1, 'kind': 'market_return', 'gid': 'G1-5', 'state': 'new'}] and o['audit'], o)
try:
    if not SERVE:
        upgrade_test()
    if not wait_up():
        ok('伺服器啟動（需要 node 與 tools/sim_worker.js）', False); sys.exit(1)
    if SERVE:
        serve()
    main()
except KeyboardInterrupt:
    pass
finally:
    P.terminate()
    try: P.wait(5)
    except Exception: P.kill()
    subprocess.run(['pkill', '-f', tmp], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
if not SERVE:
    bad = [n for n, c in R if not c]
    print('\nmarket24: %d/%d passed' % (len(R) - len(bad), len(R)), ('FAILED: ' + '; '.join(bad)) if bad else '')
    sys.exit(1 if bad else 0)
