"""authoritative1 C：play/start、play/step、play/state 伺服器端測試（假 worker：tests/play_server_fakeworker.py）
執行：python3 tests/play_server_test.py（需 node：建角與城鎮批次仍用真正的 sim_worker）"""
import json, os, shutil, sqlite3, subprocess, sys, tempfile, time, base64, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp(); shutil.copy(ROOT + '/tools/rank_server.py', tmp)
FAKE = tmp + '/play_server_fakeworker.py'; shutil.copy(ROOT + '/tests/play_server_fakeworker.py', FAKE)
BAD = tmp + '/bad_open'
open(tmp + '/flags.json', 'w').write('{"auth": true, "play": true, "daily": true, "market": true}')
PORT = '8861'; API = 'http://127.0.0.1:' + PORT
def h36(j):
    h = 0; b = j.encode('utf-16-le')
    for i in range(0, len(b), 2): h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def code(o):
    j = json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    return 'AO1.' + base64.b64encode(j.encode()).decode() + '.' + h36(j)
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
def post(p, b):
    b = _gv303(p, b)
    r = urllib.request.Request(API + p, data=json.dumps(b).encode(), headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(r, timeout=60) as x: return x.status, json.loads(x.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
env = dict(os.environ, RANK_PORT=PORT, RANK_GAME_DIR=ROOT, RANK_WORKERS='1', RANK_PLAY_WORKER=FAKE, RANK_SEED_TEST='1',
           RANK_PLAY_IDLE='3', RANK_PLAY_MAX='1', FAKE_BAD_OPEN=BAD)
P = subprocess.Popen([sys.executable, tmp + '/rank_server.py'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(90):
    time.sleep(.5)
    try:
        if json.loads(urllib.request.urlopen(API + '/api/config', timeout=3).read()).get('sim'): break
    except Exception: pass
R = []
def ok(n, c, i=''):
    c = bool(c); R.append(c); print('PASS' if c else 'FAIL', n, '' if c else i)
def kill_worker():
    subprocess.run(['pkill', '-f', FAKE]); time.sleep(.3)
try:
    toks = {}
    for nm in ('pluser', 'pluser2'):
        toks[nm] = post('/api/acc/register', {'name': nm, 'pw': 'secret1', 'data': code({'name': nm, 'lv': 1})})[1].get('token')
        post('/api/char/create', {'name': nm, 'token': toks[nm], 'cname': nm[:6], 'cls': 'swordsman', 'sex': 'm'})
    tok = toks['pluser']
    A = lambda sid='tA', **k: dict({'name': 'pluser', 'token': tok, 'sid': sid}, **k)
    st = post('/api/char/state', A())[1]; ok('建角＋取得操作權', st.get('exists') and not st.get('sbusy'), st)
    c, j = post('/api/char/sync', A(base=st['ver'], ep=st['ep'], log=[['a', 'tab', 'bag', 0, 0]], h='x', gv=st['gv'], bid='t1'))
    ok('城鎮批次照常（play 旗標開啟）', c == 200, (c, j))
    st = post('/api/char/state', A())[1]; ver0, gold0 = st['ver'], st['gold']
    c, j = post('/api/char/ticket', A(base=ver0)); ok('play 開啟時不發新票券', c == 409 and j.get('error') == 'use play', (c, j))
    c, j = post('/api/play/start', A(base=ver0, act=['tab', 'bag', 0])); ok('start 只接受 RUNSTART', c == 400, (c, j))
    c, j = post('/api/play/start', A(base=ver0 - 1, act=['startRun', None, 0])); ok('start base 過期 → stale', c == 409 and j.get('error') == 'stale', (c, j))
    c, j = post('/api/play/start', A('tB', base=ver0, act=['startRun', None, 0])); ok('start 其他工作階段 → session', c == 409 and j.get('error') == 'session', (c, j))
    c, s0 = post('/api/play/start', A(base=ver0, act=['startRun', None, 0]))
    ok('start 成功：k=0、段以 k 開頭', c == 200 and s0['k'] == 0 and s0['chunk']['log'][0][0] == 'k' and s0['chunk']['end'] == 'more', (c, s0))
    run = s0.get('run')
    c, j = post('/api/play/start', A(base=ver0, act=['startRun', None, 0])); ok('重複 start → in run', c == 409 and j.get('error') == 'in run' and j['play']['run'] == run, (c, j))
    B = {'name': 'pluser2', 'token': toks['pluser2'], 'sid': 'x2'}
    s2 = post('/api/char/state', B)[1]
    c, j = post('/api/play/start', dict(B, base=s2['ver'], act=['startRun', None, 0])); ok('worker 已滿 → 503 busy', c == 503 and j.get('error') == 'busy', (c, j))
    st = post('/api/char/state', A())[1]; ok('char/state 附 play', st.get('play') == {'run': run, 'k': 0}, st.get('play'))
    c, j = post('/api/char/sync', A(base=ver0, ep=st['ep'], log=[['a', 'tab', 'bag', 0, 0]], h='x', gv=st['gv'], bid='t2'))
    ok('探索中城鎮批次 → in run', c == 409 and j.get('error') == 'in run' and j.get('play'), (c, j.get('error')))
    c, j = post('/api/char/ticket', A(base=ver0)); ok('探索中票券 → in run', c == 409 and j.get('error') == 'in run', (c, j.get('error')))
    c, j = post('/api/daily/claim', A(base=ver0, rid='d1')); ok('探索中每日獎勵 → in run（char_mutate）', c == 409 and j.get('error') == 'in run' and j.get('play'), (c, j))
    gear = [g for g in (json.loads(st['S']).get('gear') or []) if isinstance(g, dict) and 'u' in g]
    if gear:
        c, j = post('/api/market/sell', A(base=ver0, u=gear[0]['u'], price=10)); ok('探索中交易所上架 → in run', c == 409 and j.get('error') == 'in run', (c, j))
    c, j = post('/api/play/step', A(run=run, k=2, acts=[], want=1000)); ok('跳段 → order', c == 409 and j.get('error') == 'order', (c, j))
    c, j = post('/api/play/step', A('tB', run=run, k=1, acts=[], want=1000)); ok('step 其他工作階段 → session', c == 409 and j.get('error') == 'session', (c, j))
    c, j = post('/api/play/step', A(run=run, k=1, acts=[['enh', '1', 0]], want=1000)); ok('step 拒絕伺服器擲骰操作（enh）', c == 400, (c, j))
    c, s1 = post('/api/play/step', A(run=run, k=1, acts=[], want=1000)); ok('step k=1', c == 200 and s1['k'] == 1 and s1['chunk']['vt'] == 1000, (c, s1))
    c, s1b = post('/api/play/step', A(run=run, k=1, acts=[['goHome', None, 0]], want=1000))
    ok('重送 k=1 → 原回應（不重算）', c == 200 and s1b.get('replay') and s1b['chunk'] == s1['chunk'], (c, s1b))
    ok('每段新種子', s1['chunk']['log'][0][1] != s0['chunk']['log'][0][1])
    c, j = post('/api/play/step', A(run=run, k=0, acts=[], want=1000)); ok('更舊的段 → order', c == 409 and j.get('error') == 'order', (c, j))
    c, ps = post('/api/play/state', A()); r0 = ps.get('run') or {}
    ok('play/state 完整紀錄', c == 200 and r0.get('id') == run and r0['k'] == 1 and r0['log'] == s0['chunk']['log'] + s1['chunk']['log'] and len(r0['tm']) == len(r0['log']) and r0['S0'] and r0['h'] == s1['chunk']['h'], (c, ps))
    c, j = post('/api/play/state', A('tB')); ok('play/state 其他工作階段 → session', c == 409, c)
    k = 1; code429 = None
    for _ in range(15):
        c, j = post('/api/play/step', A(run=run, k=k + 1, acts=[], want=2000))
        if c != 200: code429 = (c, j); break
        k += 1
    ok('虛擬時間超過實際＋15 秒 → 429 too fast', code429 and code429[0] == 429 and code429[1].get('error') == 'too fast', code429)
    c, j = post('/api/play/step', A(run=run, k=k + 1, acts=[['illegal', None, 0]], want=0))
    ok('want=0 不受限、非法操作計入 gate 不執行', c == 200 and j['chunk']['end'] == 'input' and j['chunk']['res']['gate'] == 1, (c, j)); k += 1
    c, j = post('/api/play/step', A(run=run, k=k + 1, acts=[['needConfirm', None, 0]], want=0))
    ok('需要確認 → end=confirm、段不提交', c == 200 and j['chunk']['end'] == 'confirm' and j['k'] == k + 1 and post('/api/play/state', A())[1]['run']['k'] == k, (c, j))
    c, j = post('/api/play/step', A(run=run, k=k + 1, acts=[['needConfirm', None, 0, [1]]], want=0))
    ok('帶 cq 重送同一段', c == 200 and j['chunk']['end'] == 'input' and j['k'] == k + 1, (c, j)); k += 1
    hk = j['chunk']['h']
    kill_worker()
    c, j = post('/api/play/step', A(run=run, k=k + 1, acts=[], want=0)); ok('worker 當掉 → open(S0+log) 重建後繼續', c == 200 and j['k'] == k + 1, (c, j)); k += 1
    time.sleep(5)
    c, j = post('/api/play/step', A(run=run, k=k + 1, acts=[], want=0)); ok('閒置回收後重建繼續', c == 200 and j['k'] == k + 1, (c, j)); k += 1
    open(BAD, 'w').close(); kill_worker()
    c, j = post('/api/play/step', A(run=run, k=k + 1, acts=[], want=0)); ok('重建 h 不一致 → 拒絕（503 replay mismatch，不以不同規則默默繼續；v24.5 起）、段號不前進', c == 503 and j.get('error') == 'replay mismatch', (c, j))
    dbc = sqlite3.connect(tmp + '/game.db')
    ok('mismatch 表有 reopen 紀錄', dbc.execute("SELECT COUNT(*) FROM mismatch WHERE diff LIKE '%reopen%'").fetchone()[0] >= 1)
    os.remove(BAD)
    c, j = post('/api/play/step', A(run=run, k=k + 1, acts=[], want=0)); ok('恢復後繼續', c == 200, (c, j)); k += 1
    ps = post('/api/play/state', A())[1]['run']; vgold = None
    c, sq = post('/api/play/step', A(run=run, k=k + 1, acts=[['goHome', None, 0]], want=1000)); k += 1
    se = (sq.get('chunk') or {}).get('settled') or {}
    ok('回城 → quiet＋settled（ver+1）', c == 200 and sq['chunk']['end'] == 'quiet' and se.get('ver') == ver0 + 1 and se.get('gold') > gold0 and isinstance(se.get('S'), str), (c, sq))
    c, sq2 = post('/api/play/step', A(run=run, k=k, acts=[['goHome', None, 0]], want=1000))
    ok('結算段重送 → 原回應、不重複結算', c == 200 and sq2.get('replay') and sq2['chunk']['settled'] == se, (c, sq2))
    st = post('/api/char/state', A())[1]
    ok('角色寫入一次', st['ver'] == ver0 + 1 and st['gold'] == se['gold'] and 'play' not in st, (st['ver'], st['gold'], st.get('play')))
    n = dbc.execute("SELECT COUNT(*) FROM ledger WHERE kind='play' AND ref LIKE ?", ('run ' + run + '%',)).fetchone()[0]
    ok('ledger 恰一筆 play 結算', n == 1, n)
    ok('play_runs 已清除', dbc.execute('SELECT COUNT(*) FROM play_runs').fetchone()[0] == 0)
    c, j = post('/api/play/step', A(run=run, k=k + 1, acts=[], want=1000)); ok('結算後再 step → no run', c == 409 and j.get('error') == 'no run', (c, j))
    c, j = post('/api/play/state', A()); ok('play/state → run null', c == 200 and j.get('run') is None, j)
    c, j = post('/api/daily/claim', A(base=st['ver'], rid='d2')); ok('結算後每日獎勵可領', c == 200, (c, j))
    st = post('/api/char/state', A())[1]
    c, j = post('/api/char/sync', A(base=st['ver'], ep=st['ep'], log=[['a', 'tab', 'bag', 0, 0]], h='x', gv=st['gv'], bid='t3'))
    ok('結算後城鎮批次照常', c == 200, (c, j))
    c, j = post('/api/char/sync', A(base=st['ver'], ep=st['ep'], log=[['a', 'tab', 'bag', 0, 0]], h='x', gv=st['gv'], bid='t3'))
    ok('批次去重保留', c == 200 and j.get('dup'), (c, j))
    s2 = post('/api/char/state', B)[1]
    c, j = post('/api/play/start', dict(B, base=s2['ver'], act=['startRun', None, 0])); ok('worker 釋放後其他角色可開局', c == 200, (c, j))
    open(tmp + '/flags.json', 'w').write('{"auth": true, "daily": true}')
    c, j = post('/api/play/state', B); ok('play 旗標關閉 → play/state 仍可讀（唯讀查詢，讓玩家看得到進行中的探索）', c == 200, c)
    s3 = post('/api/char/state', B)[1]
    c, j = post('/api/play/start', dict(B, base=s3['ver'], act=['startRun', None, 0])); ok('play 旗標關閉 → play/start feature off', c == 403 and j.get('error') == 'feature off', (c, j))
    print('%d/%d' % (sum(R), len(R)))
finally:
    P.terminate(); subprocess.run(['pkill', '-f', FAKE]); shutil.rmtree(tmp, ignore_errors=True)
