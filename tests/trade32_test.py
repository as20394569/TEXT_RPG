"""3.2.14 面對面交易（trade/*）：伺服器端測試（標準函式庫；建角需要 node）
執行：python3 tests/market24_test.py            （拋棄式伺服器，預設埠 8951，可用 MK_PORT 改）
      python3 tests/market24_test.py --serve [埠]  只開測試伺服器並建立 mkA／mkB 兩個 Lv.20 測試角色（給 UI／其他測試用），Ctrl+C 結束
測試角色的等級、金幣、裝備、物品是直接改拋棄式資料庫的 chars.S（見 U.fix／U.give），正式伺服器沒有任何對應的 API。"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, threading, http.client
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVE = '--serve' in sys.argv
PORT = int(sys.argv[sys.argv.index('--serve') + 1]) if SERVE and len(sys.argv) > sys.argv.index('--serve') + 1 else int(os.environ.get('TR_PORT', '8957'))
tmp = tempfile.mkdtemp(prefix='tr32_')
for f in ('rank_server.py', 'db_admin.py'):
    shutil.copy(os.path.join(ROOT, 'tools', f), tmp)
FLAGS = os.path.join(tmp, 'flags.json'); DBF = os.path.join(tmp, 'game.db')
def set_flags(**kw):
    f = {'auth': True, 'market': True, 'daily': True, 'chat': True, 'friends': True, 'dm': True}; f.update(kw)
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
    RID[0] += 1; return 'tr32-%d-%d' % (os.getpid(), RID[0])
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

def tg(u):
    return q('SELECT tag FROM accounts WHERE id=?', (u.aid,))[0]['tag']
def tr(u, act, **k):
    return post('/api/trade/' + act, u.b(**k))
def main():
    A = U('trA'); B = U('trB', 'mage'); C = U('trC'); D = U('trD')
    ok('建角成功', all(x.created[0] == 200 for x in (A, B, C, D)), A.created)
    A.fix(lv=20, gold=10000); B.fix(lv=20, gold=5000); D.fix(lv=20, gold=100)
    ua = A.give(gear('SWORD', 12, 2), gear('RING', 15, 5, my='MY01'), gear('NECK', 14, 3, lock=True), items={'MAT011': 50, 'tok': 3})
    ub = B.give(gear('STAFF', 10, 1), items={'IT011': 20})
    G0 = A.gold() + B.gold(); IA0 = A.S()['items'].get('IT011', 0)
    # 等級
    c, j = tr(C, 'req', target=tg(A)); ok('Lv1 不能發起（3.2.23 起 Lv.2 開放）', (c, j.get('error')) == (403, 'level'), (c, j))
    c, j = tr(A, 'req', target=tg(A)); ok('不能和自己交易', j.get('error') == 'self', j)
    c, j = tr(A, 'req', target=tg(C)); tid = (j.get('trade') or {}).get('id')
    ok('可以邀請（接受時才檢查對方等級）', c == 200 and tid, j)
    c, j = tr(C, 'accept'); ok('Lv1 不能接受', j.get('error') == 'level', j)
    c, j = tr(D, 'req', target=tg(A)); ok('對方交易中 → partner busy', j.get('error') == 'partner busy', j)
    c, j = tr(A, 'cancel'); ok('取消', c == 200 and j.get('trade') is None, j)
    C.fix(lv=2); c, j = tr(C, 'req', target=tg(D)); ok('Lv.2 可以發起交易', c == 200, j); tr(C, 'cancel')
    # 正式流程 A ↔ B
    c, j = tr(A, 'req', target=tg(B)); ok('A 邀請 B', c == 200 and j['trade']['state'] == 'req', j)
    ev = q("SELECT payload FROM events WHERE scope=? AND kind='trade' ORDER BY id DESC LIMIT 1", ('a:%d' % B.aid,))
    ok('B 收到邀請事件', ev and json.loads(ev[0]['payload'])['st'] == 'req', ev)
    c, j = tr(A, 'set', gold=0, items={}, gear=[]); ok('未接受前不能放東西', j.get('error') == 'bad state', j)
    c, j = tr(B, 'accept'); ok('B 接受', c == 200 and j['trade']['state'] == 'open', j)
    c, j = tr(A, 'set', gold=0, items={}, gear=[ua[2]]); ok('鎖定裝備不能放', j.get('error') == 'locked', j)
    c, j = tr(A, 'set', gold=0, items={'tok': 1}, gear=[]); ok('非白名單物品不能放', j.get('error') == 'not tradable', j)
    c, j = tr(A, 'set', gold=99999, items={}, gear=[]); ok('金幣不足', j.get('error') == 'not enough gold', j)
    c, j = tr(A, 'set', gold=-5, items={}, gear=[]); ok('負數金幣拒絕', c == 400, j)
    c, j = tr(A, 'set', gold=1500, items={'MAT011': 20}, gear=[ua[0], ua[1]])
    ok('A 放上 2 件裝備＋物品＋金幣', c == 200 and len(j['trade']['me']['gear']) == 2, j)
    c, j = tr(B, 'get'); ok('B 看得到 A 的提案（含裝備內容）', c == 200 and len(j['trade']['them']['gear']) == 2 and j['trade']['them']['gold'] == 1500, j)
    c, j = tr(B, 'set', gold=200, items={'IT011': 5}, gear=[ub[0]]); ok('B 放上東西', c == 200, j)
    c, j = tr(A, 'lock', base=A.ver() - 1); ok('版本不符不能確認', j.get('error') == 'stale', j)
    c, j = tr(A, 'lock', base=A.ver()); ok('A 確認', c == 200 and j['trade']['ok_me'] and not j['trade']['ok_them'], j)
    c, j = tr(B, 'set', gold=300, items={'IT011': 5}, gear=[ub[0]]); ok('B 改內容 → 雙方確認清除', c == 200 and not j['trade']['ok_them'] and not j['trade']['ok_me'], j)
    c, j = tr(A, 'lock', base=A.ver()); c2, j2 = tr(B, 'lock', base=B.ver())
    ok('雙方確認 → 成交', c2 == 200 and (j2.get('trade') or {}).get('state') == 'done' and j2.get('S'), (c2, j2.get('error'), j2.get('trade')))
    SA, SB = A.S(), B.S()
    ok('A 收到 B 的裝備、物品、金幣', any(g['k'] == 'STAFF' and g['lv'] == 10 for g in SA['gear']) and SA['items'].get('IT011') == IA0 + 5 and SA['gold'] == 10000 - 1500 + 300, (SA['gold'], SA['items']))
    ok('A 交出的裝備已移除', not any(g['u'] in (ua[0], ua[1]) for g in SA['gear']) and SA['items'].get('MAT011') == 30, SA['items'])
    ok('B 收到 A 的裝備（含神話詞條）', any(g['k'] == 'RING' and g.get('my') == 'MY01' for g in SB['gear']) and any(g['k'] == 'SWORD' for g in SB['gear']) and SB['items'].get('MAT011') == 20 and SB['gold'] == 5000 - 300 + 1500, (SB['gold'], SB['items']))
    ok('金幣總量守恆', A.gold() + B.gold() == G0, (A.gold(), B.gold(), G0))
    ok('新裝備 u 不重複', len({g['u'] for g in SB['gear']}) == len(SB['gear']) and len({g['u'] for g in SA['gear']}) == len(SA['gear']))
    it = q("SELECT acc_id, state FROM items WHERE gid IN (SELECT gid FROM item_log WHERE action='trade')")
    ok('裝備唯一 ID 跟著移動（item_log）', len(it) == 3 and sum(1 for x in it if x['acc_id'] == B.aid) == 2 and all(x['state'] == 'own' for x in it), it)
    c, j = tr(A, 'get'); ok('成交後沒有進行中的交易', j.get('trade') is None, j)
    # 確認後又改存檔 → stale
    c, j = tr(A, 'req', target=tg(B)); tr(B, 'accept')
    tr(A, 'set', gold=10, items={}, gear=[]); tr(A, 'lock', base=A.ver())
    A.fix(gold=A.S()['gold'] - 0)           # 模擬 A 確認後又玩了（版本 +1）
    c, j = tr(B, 'lock', base=B.ver()); ok('一方確認後版本變動 → stale，確認被清除', c == 409 and j.get('error') == 'stale' and not j['trade']['ok_me'] and not j['trade']['ok_them'], (c, j))
    g1 = A.gold() + B.gold()
    c, j = tr(A, 'lock', base=A.ver()); c, j = tr(B, 'lock', base=B.ver()); ok('重新確認後成交', (j.get('trade') or {}).get('state') == 'done', j)
    ok('第二筆金幣守恆', A.gold() + B.gold() == g1)
    # 裝備在確認後被穿上 → 整筆失敗
    c, j = tr(A, 'req', target=tg(B)); tr(B, 'accept'); sb = B.S(); u0 = [g['u'] for g in sb['gear'] if g['k'] == 'SWORD'][0]
    tr(B, 'set', gold=0, items={}, gear=[u0]); tr(B, 'lock', base=B.ver())
    sb = B.S(); sb.setdefault('eq', {})['weapon'] = u0; B.put(sb)
    tr(B, 'lock', base=B.ver()); c, j = tr(A, 'lock', base=A.ver())
    ok('裝備確認後被穿上 → 整筆拒絕、不轉移', c == 409 and j.get('error') == 'equipped' and any(g['u'] == u0 for g in B.S()['gear']), (c, j))
    tr(A, 'cancel')
    # 3.2.18：聊天顯示角色名稱（不是帳號舊的顯示名稱）
    dbw("UPDATE accounts SET disp='開服測試' WHERE id=?", (D.aid,))
    c, j = post('/api/daily/claim', D.b(base=D.ver(), rid=rid()))
    c2, j2 = post('/api/chat/send', D.b(ch='world', text='嗨', rid=rid()))
    ev = q("SELECT payload FROM events WHERE kind='chat' ORDER BY id DESC LIMIT 1")
    nm = json.loads(ev[0]['payload'])['from']['name'] if ev else None
    ok('世界聊天顯示角色名稱', nm == D.S().get('name') and nm != '開服測試', (c, j.get('error'), c2, j2, nm, D.S().get('name')))
    # 市場關閉
    set_flags(market=False); time.sleep(1.2)
    c, j = tr(A, 'get'); ok('交易所關閉時 trade/* 關閉', (c, j.get('error')) == (403, 'feature off'), (c, j))
    set_flags()
    bad = [n for n, c in R if not c]
    print('\n%d/%d PASS' % (len(R) - len(bad), len(R)))
    sys.exit(1 if bad else 0)
def serve():
    A = U('trA'); B = U('trB', 'mage')
    A.fix(lv=20, gold=10000); B.fix(lv=20, gold=5000)
    A.give(gear('SWORD', 12, 2), gear('RING', 15, 5, my='MY01'), items={'MAT011': 50})
    B.give(gear('STAFF', 10, 3), items={'IT011': 20})
    post('/api/friend/request', A.b(target=tg(B))); post('/api/friend/request', B.b(target=tg(A)))
    print(json.dumps({'api': 'http://127.0.0.1:%d' % PORT, 'db': DBF, 'accounts': [{'name': x.n, 'token': x.tok, 'id': x.aid, 'tag': tg(x)} for x in (A, B)]}), flush=True)
    while True:
        time.sleep(3600)
try:
    if not wait_up():
        ok('伺服器啟動', False); sys.exit(1)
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
