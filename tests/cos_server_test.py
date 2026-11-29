"""帳號外觀（蒼藍誓約限定立繪）伺服器測試：未持有不能選用、只能用伺服器工具發放、排行榜列帶 cos、外觀不進角色資料。
用法：python3 tests/cos_server_test.py  （會在暫存資料夾啟動一份 rank_server.py）"""
import json, os, shutil, sqlite3, subprocess, sys, tempfile, time, base64, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp(); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp); shutil.copy(os.path.join(ROOT, 'tools', 'db_admin.py'), tmp)
FL = os.path.join(tmp, 'flags.json'); open(FL, 'w').write('{"rank": true, "auth": false}')
PORT = '8796'; DBF = os.path.join(tmp, 'game.db'); env = dict(os.environ, RANK_GAME_DIR=ROOT, RANK_WORKERS='1', RANK_PORT=PORT, RANK_DB=DBF)
p = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2)
def post(path, body):
    req = urllib.request.Request(f'http://127.0.0.1:{PORT}{path}', data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
def get(path, hd=None):
    req = urllib.request.Request(f'http://127.0.0.1:{PORT}{path}', headers=hd or {})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
def _h36(j):
    h = 0; b = j.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def code(name, lv):
    j = json.dumps({'name': name, 'lv': lv, 'v': 3}, ensure_ascii=False, separators=(',', ':'))
    return 'AO1.' + base64.b64encode(j.encode('utf-8')).decode() + '.' + _h36(j)
def tool(*a):
    return subprocess.run([sys.executable, os.path.join(tmp, 'db_admin.py'), *a], env=env, capture_output=True, text=True)
R = []
def chk(n, ok, info=''):
    R.append((n, ok)); print(('PASS ' if ok else 'FAIL ') + n, info)
try:
    s, j = post('/api/acc/register', {'name': 'cosa01', 'pw': 'secret1', 'data': code('艾莉絲', 30)}); ta = j.get('token')
    s, j = post('/api/acc/register', {'name': 'cosb01', 'pw': 'secret2', 'data': code('鮑伯', 20)}); tb = j.get('token')
    A, B = {'name': 'cosa01', 'token': ta}, {'name': 'cosb01', 'token': tb}
    s, j = post('/api/acct/cos', {'name': 'cosa01', 'token': 'bad'}); chk('未登入讀取被拒', s == 403, s)
    s, j = post('/api/acct/cos', A); chk('初始沒有外觀', s == 200 and j['owned'] == [] and j['sel'] is None, j)
    s, j = post('/api/acct/cos/sel', dict(A, cid='azure')); chk('未持有不能選用', s == 403 and j.get('error') == 'not owned', (s, j))
    s, j = post('/api/acct/cos/sel', dict(A, cid='gold')); chk('不存在的外觀被拒', s == 400, (s, j))
    s, j = post('/api/acct/cos/grant', dict(A, cid='azure')); chk('沒有發放 API', s == 404, s)
    r = tool('cos-grant', 'cosa01'); chk('伺服器工具發放成功', r.returncode == 0 and "'azure'" in r.stdout, (r.stdout, r.stderr[-300:]))
    s, j = post('/api/acct/cos', A); chk('發放後持有', j['owned'] == ['azure'] and j['sel'] is None, j)
    s, j = post('/api/acct/cos/sel', dict(A, cid='azure')); chk('持有後可選用', s == 200 and j['sel'] == 'azure', (s, j))
    s, j = get('/api/acct/cos', {'X-Acc': 'cosa01', 'Authorization': 'Bearer ' + ta}); chk('GET（標頭驗證）回傳 owned/sel', s == 200 and j['sel'] == 'azure', (s, j))
    s, j = post('/api/acct/cos/sel', dict(B, cid='azure')); chk('別的帳號仍不能選用', s == 403, (s, j))
    post('/api/submit', dict(acc='cosa01', token=ta, cls='劍士', power=800, hk='class_swordsman_f'))
    post('/api/submit', dict(acc='cosb01', token=tb, cls='劍士', power=500, hk='class_mage_m'))
    s, top = get('/api/top?n=50'); a = [x for x in top if x['name'] == '艾莉絲']; b = [x for x in top if x['name'] == '鮑伯']
    chk('排行榜列帶 cos（選用者）', a and a[0].get('cos') == 'azure' and b and 'cos' not in b[0], top)
    c = sqlite3.connect(DBF)
    for aid, pw in ((1, 900), (2, 400)):
        c.execute('INSERT INTO chars(acc_id,S,ver,ep,power,lv,rankrow) VALUES(?,?,?,?,?,?,?)', (aid, '{}', 1, 1, pw, 10, json.dumps({'name': 'n%d' % aid, 'hk': 'class_knight_m'})))
    c.commit()
    open(FL, 'w').write('{"rank": true, "auth": true}')
    s, top = get('/api/top?n=50'); chk('權威排行榜列帶 cos', [x.get('cos') for x in top] == ['azure', None], top)
    S = c.execute('SELECT S FROM chars WHERE acc_id=1').fetchone()[0]; chk('外觀不寫進角色資料 S', S == '{}', S)
    chk('外觀不在道具／交易所表', c.execute("SELECT COUNT(*) FROM items").fetchone()[0] == 0 and c.execute("SELECT COUNT(*) FROM market").fetchone()[0] == 0)
    c.close()
    s, j = post('/api/acct/cos/sel', dict(A, cid=None)); chk('可換回普通', s == 200 and j['sel'] is None, j)
    post('/api/acct/cos/sel', dict(A, cid='azure'))
    r = tool('cos-revoke', 'cosa01'); s, j = post('/api/acct/cos', A); chk('收回後同時取消選用', j['owned'] == [] and j['sel'] is None, j)
    s, top = get('/api/top?n=50'); chk('收回後排行榜不再帶 cos', all('cos' not in x for x in top), top)
    r = tool('cos-grant', 'nobody99'); chk('工具：不存在的帳號報錯', r.returncode != 0)
finally:
    p.terminate(); shutil.rmtree(tmp, ignore_errors=True)
sys.exit(0 if all(ok for _, ok in R) else 1)
