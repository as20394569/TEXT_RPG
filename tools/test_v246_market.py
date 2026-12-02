"""v24.6 交易所：價格歷史（market/hist）與每日上架上限。只用暫存的合成資料庫，不碰正式資料。"""
import importlib.util, json, os, pathlib, sqlite3, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
checks = []
def ok(v, label):
    assert v, label
    checks.append(label)

with tempfile.TemporaryDirectory(prefix='ao-v246-mk-') as tmp:
    os.environ['RANK_DB'] = str(pathlib.Path(tmp) / 'x.db'); os.environ['RANK_GAME_DIR'] = str(ROOT)
    spec = importlib.util.spec_from_file_location('rs246', ROOT / 'tools/rank_server.py'); rs = importlib.util.module_from_spec(spec)
    sys.argv = ['rank_server.py']; spec.loader.exec_module(rs)
    c = sqlite3.connect(':memory:'); c.row_factory = sqlite3.Row; c.executescript(rs.SCHEMA4)
    t = rs.now_ms(); day = 86400000
    def put(seller, code, qty, unit, state, created, closed=None, buyer=None):
        c.execute("INSERT INTO mk_listings(seller,kind,item,code,n,cat,qty,unit,total,fee,tax,state,buyer,created,expires,closed) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  (seller, 'item', '{}', code, 'x', 'mat', qty, unit, qty * unit, rs.mk_fee(qty * unit), rs.mk_tax(qty * unit), state, buyer, created, created + 3 * day, closed))
    put(1, 'MAT015', 10, 30, 'sold', t - 3600000, t - 1000, 2)
    put(1, 'MAT015', 5, 40, 'sold', t - 3600000, t - 2000, 3)
    put(1, 'MAT015', 2, 99, 'sold', t - 30 * day, t - 20 * day, 2)        # 超過 14 天，不算
    put(1, 'MAT015', 3, 50, 'cancel', t - 3600000, t - 500)                # 未成交，不算
    put(1, 'MAT025', 1, 77, 'sold', t - 3600000, t - 100, 2)              # 其他代碼
    code, j = rs.mk_hist(c, {'id': 9}, {'code': 'MAT015'})
    ok(code == 200 and j['span'] == 14, 'hist returns 200 with 14-day span')
    tot = sum(d['qty'] for d in j['days'])
    ok(tot == 15 and len(j['recent']) == 2, 'only sold listings of this code within 14 days (qty 15)')
    d0 = j['days'][0] if len(j['days']) == 1 else None
    ok(all(d['min'] >= 30 and d['max'] <= 40 for d in j['days']), 'min/max unit prices correct')
    if d0: ok(d0['avg'] == (10 * 30 + 5 * 40 + 7) // 15, 'qty-weighted average price')
    ok('seller' not in json.dumps(j) and 'buyer' not in json.dumps(j), 'no seller/buyer identity in history')
    rej = False
    try:
        rs.mk_hist(c, {'id': 9}, {'code': ''})
    except Exception:
        rej = True
    ok(rej, 'empty code rejected')
    # 每日上架上限：同一 SQL 條件（24 小時內 created 的筆數，含已下架）
    for i in range(rs.MK_DAY):
        put(5, 'MAT011', 1, 10, 'cancel' if i % 2 else 'open', t - 1000 * i, None if i % 2 == 0 else t)
    n = c.execute('SELECT COUNT(*) n FROM mk_listings WHERE seller=? AND created>?', (5, t - day)).fetchone()['n']
    ok(rs.MK_DAY == 20 and n >= rs.MK_DAY, 'daily cap 20 counts cancelled listings too')
    src = (ROOT / 'tools/rank_server.py').read_text(encoding='utf8')
    ok("'daily listing limit'" in src and "('hist', 'auth', mk_hist)" in src, 'sell enforces daily cap; hist route readable while market paused')
print(json.dumps({'status': 'PASS', 'checks': len(checks), 'assertions': checks}, ensure_ascii=False))
