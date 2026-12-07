"""開服前檢查：系統信（db_admin mail-send）寄送與領取、開服元老稱號（db_admin title beta3 existing）。
用法：python3 tests/launch_mail_title_test.py"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, urllib.request, http.client
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = int(os.environ.get('MAILT_PORT', '8886'))
tmp = tempfile.mkdtemp(); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp); shutil.copy(os.path.join(ROOT, 'tools', 'titles_spec.json'), tmp)
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": true, "daily": true, "guildfee": true, "market": true, "rank": true, "play": true}')
DBF = os.path.join(tmp, 'game.db')
P = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=dict(os.environ, RANK_PORT=str(PORT), RANK_GAME_DIR=ROOT, RANK_WORKERS='1'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
def adm(*a):
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'db_admin.py')] + list(a), env=dict(os.environ, RANK_DB=DBF), capture_output=True, text=True, timeout=60)
    return r.returncode, (r.stdout + r.stderr).strip()
try:
    for _ in range(90):
        time.sleep(.5)
        try:
            if get('/api/config').get('sim'): break
        except Exception: pass
    A = U('mailtest1'); Bu = U('mailtest2')
    g0 = A.st()['gold']
    rc, out = adm('mail-send', str(A.aid), '5000', '開服紀念'); ok('db_admin mail-send 寄出', rc == 0 and 'to 1 accounts' in out, out)
    c, j = post('/api/mail/list', A.b()); ok('信箱看得到系統信', c == 200 and len(j.get('list', [])) == 1 and j['list'][0]['gold'] == 5000 and j['list'][0]['note'] == '開服紀念', j)
    c, j = post('/api/mail/list', Bu.b()); ok('別人的信箱沒有這封', c == 200 and not j.get('list'), j)
    st = A.st(); c, j = post('/api/mail/claim', A.b(base=st['ver'])); ok('一鍵領取', c == 200 and j.get('n') == 1, j)
    ok('金幣入帳', A.st()['gold'] == g0 + 5000, A.st()['gold'])
    c, j = post('/api/mail/list', A.b()); ok('領完信箱清空', c == 200 and not j.get('list'), j)
    st = A.st(); c, j = post('/api/mail/claim', A.b(base=st['ver'])); ok('重複領取不會再入帳', c != 200 and A.st()['gold'] == g0 + 5000, (c, j))
    rc, out = adm('mail-send', 'all', '1000', '全服測試'); ok('全服寄信', rc == 0 and 'to 2 accounts' in out, out)
    rc, out = adm('mail-list'); ok('mail-list', rc == 0 and '2 unclaimed' in out, out[-80:])
    rc, out = adm('mail-send', str(A.aid), '0', 'x'); ok('金幣 0 拒絕', rc != 0, out)
    rc, out = adm('title', 'beta3', 'existing'); ok('發放開服元老給所有既有帳號', rc == 0 and 'to 2 of 2' in out, out)
    c, j = post('/api/acct/titles', A.b()); ok('帳號稱號收藏有開服元老', c == 200 and 'beta3' in (j.get('owned') or []), j)
    rc, out = adm('title', 'beta3', 'existing'); ok('重複發放不重複', rc == 0 and 'to 0 of 2' in out, out)
    c, j = post('/api/acct/title/show', A.b(tid='beta3')); ok('可以設成顯示稱號', c == 200 and j.get('show') == 'beta3', j)
finally:
    P.terminate()
print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
