"""v24.4 首領裝備製作：經伺服器結算的合法與偽造請求。
用法：python3 tests/bosscraft244_test.py（BC_PORT 預設 8965）"""
import json, os, re, shutil, subprocess, sys, tempfile, time, base64, sqlite3, urllib.request, http.client
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = int(os.environ.get('BC_PORT', '8965'))
tmp = tempfile.mkdtemp(); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp)
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": true, "daily": true, "guildfee": true, "market": true, "rank": true, "play": true}')
DBF = os.path.join(tmp, 'game.db')
P = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=dict(os.environ, RANK_PORT=str(PORT), RANK_GAME_DIR=ROOT, RANK_WORKERS='1'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
R = []
def ok(n, c, i=''):
    c = bool(c); R.append(c); print(('PASS ' if c else 'FAIL ') + n, '' if c else str(i)[:300], flush=True)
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
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=120)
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
        s.n = n; s.tok = post('/api/acc/register', {'name': n, 'pw': 'secret1', 'data': code(n, 1)})[1]['token']; s.sid = 'sid_' + n; s.N = 0
        post('/api/char/create', s.b(cname=n[:6], cls=cls, sex='m')); s.aid = q('SELECT id FROM accounts WHERE name=?', (n,))[0]['id']
    def b(s, **k): return dict({'name': s.n, 'token': s.tok, 'sid': s.sid}, **k)
    def st(s): return post('/api/char/state', s.b())[1]
    def S(s): return json.loads(s.st()['S'])
    def fix(s, **kw):
        S = json.loads(q('SELECT S FROM chars WHERE acc_id=?', (s.aid,))[0]['S']); S.update(kw)
        dbw('UPDATE chars SET S=?, gold=?, lv=?, ver=ver+1 WHERE acc_id=?', (json.dumps(S, ensure_ascii=False), int(S.get('gold') or 0), int(S.get('lv') or 1), s.aid))
        dbw("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)", (s.aid, 0, 'fixture', 0, int(S.get('gold') or 0), 'test', 0))
    def body(s, log, bid):
        st = s.st(); return s.b(base=st['ver'], ep=st['ep'], log=log, h='x', gv=st['gv'], bid=bid)
    def run(s, log):
        s.N += 1; return post('/api/char/sync', s.body(log, 'bc244-%s-%d' % (s.n, s.N)))
    def snap(s):
        S = s.S(); return (S['items'], S['gold'], len(S['gear']), len(S.get('gbox') or []))
js = open(os.path.join(ROOT, 'v6_gear.js'), encoding='utf8').read(); z2 = re.search(r"const z2=([^;]+);", js).group(1)
pad = 2 if 'padStart(2' in z2 else 1; off = 1 if '+1' in z2 else 0
mid = lambda z, t: 'MAT' + str(z + off).zfill(pad) + str(t)
def bp(lv): return int(60 + 12 * lv ** 1.4 + .5)
def fee(lv, pm): return int(bp(lv) * pm * 1.5 + .5)
def mats(zs, n=40):
    o = {}
    for z in zs:
        for t in (1, 4, 6): o[mid(z, t)] = n
    return o
SM = [['a', 'tab', 'town', 0, 0], ['a', 'fac', 'smith', 0, 0], ['a', 'smTab', 'bcraft', 0, 0]]
try:
    for _ in range(90):
        time.sleep(.5)
        try:
            if get('/api/config').get('sim'): break
        except Exception: pass
    A = U('bcA')
    S0 = A.S(); k = [g for g in S0['gear'] if g['u'] == S0['eq']['main']][0]['k']; PM = 1.5
    MK = 30   # v24.5 起首領裝備製作要 30 個印記（BCN6.mark）
    A.fix(lv=20, gold=500000, items=mats([0, 1], 100), cleared={'0': 1})   # 3.0：裝備每 5 級一階，森林可選 Lv.15／20
    # ---- 合法製作 ----
    s0 = A.snap(); c, j = A.run(SM + [['x', 'bcraft6', k + '|20', 0, 0]]); S1 = A.S(); new = [g for g in S1['gear'] if g['lv'] == 20 and g['k'] == k]
    ok('合法：Lv.20 預設（森林）製作成功，扣印記 30、礦石 8、獸材 4、金幣', c == 200 and len(S1['gear']) == s0[2] + 1 and new and S1['items'][mid(1, 6)] == 100 - MK and S1['items'][mid(1, 1)] == 92 and S1['items'][mid(1, 4)] == 96 and S1['items'][mid(0, 6)] == 100 and S1['gold'] == s0[1] - fee(20, PM), (c, j.get('error'), (j.get('res') or {}).get('gate'), len(S1['gear']) - s0[2], S1['items'], s0[1] - S1['gold'], fee(20, PM)))
    g = new[0] if new else {}
    ok('成品：稀有以上、強化 +0、不綁定、非入門裝、未鎖定', g.get('r', 0) >= 2 and g.get('p') == 0 and not g.get('bind') and not g.get('st') and not g.get('lock'), g)
    ok('成品：詞條符合品質、孔數 0～2（3.0.3 起掉落時隨機開孔）', len(g.get('af') or []) >= 2 and len(g.get('sock') or []) in (0, 1, 2) and bool(g.get('my')) == (g.get('r') == 5), g)
    ok('成品：標記為製作品（不能交每週訂單）', g.get('craft8') == 1, g)
    s0 = A.snap(); c, j = A.run(SM + [['a', 'smBl', '10', 0, 0], ['x', 'bcraft6', k + '|10', 0, 0]]); S1 = A.S()
    ok('合法：改選草原 Lv.10，扣草原素材', c == 200 and len(S1['gear']) == s0[2] + 1 and S1['items'][mid(0, 6)] == 100 - MK and S1['items'][mid(0, 1)] == 92 and S1['items'][mid(0, 4)] == 96 and S1['items'][mid(1, 6)] == 100 - MK and S1['gold'] == s0[1] - fee(10, PM), (c, j.get('error'), (j.get('res') or {}).get('gate'), S1['items']))
    s0 = A.snap(); c, j = A.run(SM + [['a', 'smBl', '20', 0, 0], ['a', 'smBl', '15', 0, 0], ['x', 'bcraft6', k + '|15', 0, 0]])
    ok('合法：選該區內其他等級 Lv.15', c == 200 and A.snap()[2] == s0[2] + 1 and A.S()['items'][mid(1, 6)] == 100 - 2 * MK, (c, j.get('error'), (j.get('res') or {}).get('gate')))
    # ---- 偽造：失敗不扣資源 ----
    def rej(nm, v, pre=(), u=None):
        u = u or A; s0 = u.snap(); c, j = u.run(SM + list(pre) + [['x', 'bcraft6', v, 0, 0]])
        gate = (j.get('res') or {}).get('gate') or []
        ok('偽造拒絕：' + nm, u.snap() == s0, (c, j.get('error'), gate, v))
        return [x for x in gate if not x.startswith('bcraft6:')]
    rej('超過角色等級 Lv.25', k + '|25', [['a', 'smBl', '20', 0, 0]]); rej('超過角色等級（偽造選擇）', k + '|25', [['a', 'smBl', '25', 0, 0]]); rej('非階段等級 Lv.17', k + '|17', [['a', 'smBl', '17', 0, 0]]); rej('Lv.100', k + '|100', [['a', 'smBl', '100', 0, 0]])
    rej('畫面未選該等級卻送出', k + '|15', [['a', 'smBl', '20', 0, 0]]); rej('小數', k + '|10.5', [['a', 'smBl', '10', 0, 0]]); rej('負數', k + '|-10', [['a', 'smBl', '-10', 0, 0]]); rej('零', k + '|0', [['a', 'smBl', '0', 0, 0]])
    rej('非數字', k + '|abc', [['a', 'smBl', 'abc', 0, 0]]); rej('缺等級', k, [['a', 'smBl', '14', 0, 0]]); rej('空值', '', [['a', 'smBl', '14', 0, 0]]); rej('數值型別', 10, [['a', 'smBl', '10', 0, 0]]); rej('null', None, [['a', 'smBl', '14', 0, 0]]); rej('多一段', k + '|10|9', [['a', 'smBl', '10', 0, 0]])
    rej('不存在類型', 'ZZZ|10', [['a', 'smBl', '10', 0, 0]]); rej('他職類型 STAFF', 'STAFF|10', [['a', 'smBl', '10', 0, 0]]); rej('他職類型（偽造選類型）', 'BOW|10', [['a', 'smCk', 'BOW', 0, 0], ['a', 'smBl', '10', 0, 0]])
    rej('未轉職專屬武器 AXE|30', 'AXE|30', [['a', 'smBl', '14', 0, 0]]); rej('未轉職專屬武器（偽造選類型）', 'AXE|14', [['a', 'smCk', 'AXE', 0, 0]])
    # 等級不在該區：只剩草原素材，要求森林等級
    A.fix(items=mats([0])); rej('只有草原素材卻要求森林等級 Lv.15', k + '|15', [['a', 'smBl', '15', 0, 0]]); rej('只有草原素材卻要求 Lv.20', k + '|20', [['a', 'smBl', '20', 0, 0]])
    # 區域未解鎖
    A.fix(items=mats([0, 1]), cleared={}); rej('未解鎖區域（森林，未通關草原）', k + '|20', [['a', 'smBl', '20', 0, 0]]); rej('未解鎖區域直接送出', k + '|15', [['a', 'smBl', '10', 0, 0]])
    s0 = A.snap(); c, j = A.run(SM + [['a', 'smBl', '10', 0, 0], ['x', 'bcraft6', k + '|10', 0, 0]]); ok('未解鎖森林時預設為草原 Lv.10，可製作', c == 200 and A.snap()[2] == s0[2] + 1, (c, j.get('error'), (j.get('res') or {}).get('gate')))
    # ---- 資源不足 ----
    A.fix(cleared={'0': 1})
    for nm, it, gold in [('印記差 1', dict(mats([1]), **{mid(1, 6): MK - 1}), 500000), ('礦石 7', dict(mats([1]), **{mid(1, 1): 7}), 500000), ('獸材 3', dict(mats([1]), **{mid(1, 4): 3}), 500000), ('金幣差 1', mats([1]), fee(20, PM) - 1), ('完全沒有素材', {}, 500000)]:
        A.fix(items=it, gold=gold); rej('資源不足：' + nm, k + '|20', [['a', 'smBl', '20', 0, 0]])
    A.fix(items={mid(1, 6): MK, mid(1, 1): 8, mid(1, 4): 4}, gold=fee(20, PM)); s0 = A.snap(); c, j = A.run(SM + [['a', 'smBl', '20', 0, 0], ['x', 'bcraft6', k + '|20', 0, 0]]); S1 = A.S()
    ok('資源剛好足夠：成功，金幣與素材歸零', c == 200 and len(S1['gear']) == s0[2] + 1 and S1['gold'] == 0 and not any(S1['items'].get(mid(1, t)) for t in (1, 4, 6)), (c, j.get('error'), S1['gold'], S1['items']))
    # ---- 重複請求：同一批（同 bid）重送 ----
    A.fix(items=mats([1]), gold=500000); body = A.body(SM + [['a', 'smBl', '20', 0, 0], ['x', 'bcraft6', k + '|20', 0, 0]], 'bc244-dup'); s0 = A.snap()
    c1, j1 = post('/api/char/sync', body); s1 = A.snap(); c2, j2 = post('/api/char/sync', body); s2 = A.snap(); c3, j3 = post('/api/char/sync', dict(body, base=A.st()['ver'])); s3 = A.snap()
    ok('重複請求：第一次成功', c1 == 200 and s1[2] == s0[2] + 1 and s1[0][mid(1, 6)] == 40 - MK, (c1, j1.get('error')))
    ok('重複請求：同 bid 重送不再製作、不再扣資源', s2 == s1 and s3 == s1, (c2, j2.get('error'), c3, j3.get('error'), s2[2] - s1[2], s3[2] - s1[2]))
    # ---- 成品可上架市場 ----
    A.fix(lv=20); S1 = A.S(); gm = [x for x in S1['gear'] if x.get('craft8') and x['u'] not in S1['eq'].values()][-1]; st = A.st()
    c, j = post('/api/market/sell', A.b(kind='gear', u=gm['u'], unit=5000, rid='bc244-mk1', base=st['ver']))
    ok('成品可上架交易所（不綁定）', c == 200 and not any(x['u'] == gm['u'] for x in A.S()['gear']), (c, j))
    lst = q("SELECT * FROM mk_listings WHERE seller=?", (A.aid,)) if q("SELECT name FROM sqlite_master WHERE name='mk_listings'") else []
    ok('交易所掛單已建立', len(lst) == 1, lst[:1] and list(lst[0].keys()))
    st = A.st(); c, j = post('/api/market/sell', A.b(kind='item', code=mid(1, 6), qty=1, unit=100, rid='bc244-mk2', base=st['ver']))
    ok('首領印記仍不可上架', c != 200 and A.S()['items'].get(mid(1, 6)) == s1[0][mid(1, 6)], (c, j.get('error')))
    # ---- 品質分布（伺服器擲骰，每批 20 件）----
    cnt = [0] * 6; tot = 0; bad = 0; sets = 0
    for i in range(15):
        A.fix(items=mats([0], 20 * MK), gold=10 ** 7, gear=[x for x in A.S()['gear'] if x['u'] in A.S()['eq'].values()], gbox=[])
        n0 = len(A.S()['gear']); c, j = A.run(SM + [['a', 'smBl', '10', 0, 0]] + [['x', 'bcraft6', k + '|10', 0, 0]] * 20); S1 = A.S()
        ng = [x for x in S1['gear'] if x.get('craft8')]
        if c != 200 or len(ng) != 20 or S1['items'].get(mid(0, 6), 0) != 0: bad += 1
        for x in ng:
            cnt[x['r']] += 1; tot += 1; sets += 1 if x.get('set') else 0
            if x.get('p') or x.get('bind') or x.get('st') or x['lv'] != 10 or x['k'] != k: bad += 1
    ok('分布：300 件全部成功且結構正確', tot == 300 and not bad, (tot, bad))
    ok('分布：全部稀有以上', cnt[0] == 0 and cnt[1] == 0, cnt)
    ok('分布：稀有約 61.5%、史詩約 35%（±4σ）', abs(cnt[2] / max(1, tot) - .615) < .115 and abs(cnt[3] / max(1, tot) - .35) < .112, cnt)
    ok('分布：傳說＋神話不超過 10%（期望 3.5%）', (cnt[4] + cnt[5]) / max(1, tot) < .10, cnt)
    ok('武器不帶套裝（套裝只在防具飾品）', sets == 0, sets)
    print('INFO 伺服器抽樣 300 件品質分布 [普通,精良,稀有,史詩,傳說,神話] =', cnt, flush=True)
    # ---- 背包已滿 ----
    S1 = A.S(); base = [x for x in S1['gear'] if x['u'] in S1['eq'].values()]; proto = base[0]; uid = int(S1['uid']); full = list(base)
    while len(full) < 100:
        x = dict(proto); x['u'] = uid; uid += 1; full.append(x)
    A.fix(gear=full, uid=uid, items=mats([0]), gold=500000, gbox=[])
    s0 = A.snap(); c, j = A.run(SM + [['a', 'smBl', '10', 0, 0], ['x', 'bcraft6', k + '|10', 0, 0]])
    ok('背包已滿（100 件）：拒絕、不扣資源、不進暫存箱', s0[2] == 100 and A.snap() == s0, (c, j.get('error'), (j.get('res') or {}).get('gate'), s0[2], A.snap()[2:]))
    A.fix(gear=full[:99]); s0 = A.snap(); c, j = A.run(SM + [['a', 'smBl', '10', 0, 0], ['x', 'bcraft6', k + '|10', 0, 0]])
    ok('背包 99 件：可製作第 100 件', c == 200 and A.snap()[2] == 100, (c, j.get('error'), A.snap()[2]))
    # ---- 轉職後專屬武器：Lv.29 拒絕、Lv.30 成功 ----
    B = U('bcB'); B.fix(lv=50, adv='berserker', gold=10 ** 7, items=mats([2, 4]), cleared={str(i): 1 for i in range(5)})
    PRE = [['a', 'smCk', 'AXE', 0, 0]]
    rej('Lv.29 專屬武器（已轉職）', 'AXE|29', PRE + [['a', 'smBl', '29', 0, 0]], B); rej('Lv.21 專屬武器（已轉職）', 'AXE|21', PRE + [['a', 'smBl', '21', 0, 0]], B); rej('Lv.1 專屬武器', 'AXE|1', PRE + [['a', 'smBl', '1', 0, 0]], B)
    rej('他系專屬武器 DAGGER|30', 'DAGGER|30', [['a', 'smCk', 'DAGGER', 0, 0], ['a', 'smBl', '30', 0, 0]], B)
    s0 = B.snap(); c, j = B.run(SM + PRE + [['a', 'smBl', '30', 0, 0], ['x', 'bcraft6', 'AXE|30', 0, 0]]); S1 = B.S()
    ok('已轉職：Lv.30 專屬武器可製作，扣礦坑素材', c == 200 and any(x['k'] == 'AXE' and x['lv'] == 30 and x['r'] >= 2 for x in S1['gear']) and S1['items'][mid(2, 6)] == 40 - MK, (c, j.get('error'), (j.get('res') or {}).get('gate')))
    ok('沒有生成低於 Lv.30 的專屬武器', not any(x['k'] in ('AXE', 'DAGGER', 'WAND', 'BOOK', 'MACE') and x['lv'] < 30 and x.get('craft8') for x in S1['gear']))
    C0 = U('bcC'); C0.fix(lv=50, gold=10 ** 7, items=mats([4]), cleared={str(i): 1 for i in range(5)})
    rej('未轉職 Lv.50：AXE|50', 'AXE|50', [['a', 'smBl', '50', 0, 0]], C0); rej('未轉職 Lv.50：偽造選類型 AXE', 'AXE|50', [['a', 'smCk', 'AXE', 0, 0]], C0); rej('未轉職 Lv.50：MACE|30', 'MACE|30', [['a', 'smBl', '50', 0, 0]], C0)
    # ---- 冒險中 ----
    D = U('bcD'); D.fix(lv=10, gold=500000, items=mats([0])); st = D.st(); s0 = D.snap()
    D.run([['a', 'tab', 'adv', 0, 0]]); st = D.st(); c, j = post('/api/play/start', D.b(base=st['ver'], act=['startRun', '0', 0])); print('INFO play/start', c, str(j)[:300])
    started = c == 200
    c1, j1 = D.run(SM + [['x', 'bcraft6', k + '|10', 0, 0]]); c2, j2 = post('/api/play/step', D.b(run=(j.get('run') if isinstance(j, dict) else None), k=(j.get('k') if isinstance(j, dict) else 0), acts=[['bcraft6', k + '|10', 0]]))
    s1 = D.snap()
    ok('冒險中：探索已開始', started, (c, j.get('error') if isinstance(j, dict) else j))
    ok('冒險中：製作被拒絕、不扣資源', c1 != 200 and s1[0] == s0[0] and s1[2] == s0[2] and s1[1] == s0[1], (c1, j1.get('error'), c2, j2.get('error') if isinstance(j2, dict) else j2))
    ok('冒險中：探索通道不接受 bcraft6', c2 != 200, (c2, j2))
    ok('舊制寶石未生成', not any(x.startswith('gem_') for x in A.S()['items']))
finally:
    P.terminate()
    try: P.wait(5)
    except Exception: P.kill()
    shutil.rmtree(tmp, ignore_errors=True)
print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
