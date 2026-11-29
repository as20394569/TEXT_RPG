"""帳號稱號測試：伺服器只從正式角色資料（char_store 寫入的重播結果）發放稱號、紀念稱號無法自行取得、
不能顯示未擁有的稱號、排行榜與聊天帶顯示中的稱號、角色刪除（重置）後收藏保留。
用法：python3 tests/titles_test.py  （暫存資料夾＋獨立連接埠啟動 rank_server.py；不跑戰鬥模擬）"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, urllib.request, urllib.error
def _h36(j):
    h = 0; b = j.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def code():
    j = json.dumps({'name': 'x', 'lv': 1, 'v': 3}, separators=(',', ':')); return 'AO1.' + base64.b64encode(j.encode()).decode() + '.' + _h36(j)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp()
for f in ('rank_server.py', 'titles_spec.json'):
    shutil.copy(os.path.join(ROOT, 'tools', f), tmp)
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": true, "rank": true, "chat": true, "poll": true}')
PORT = '8823'; DB = os.path.join(tmp, 'game.db')
env = dict(os.environ, RANK_GAME_DIR=ROOT, RANK_WORKERS='1', RANK_PORT=PORT, RANK_DB=DB)
p = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=env, stdout=subprocess.DEVNULL, stderr=open(os.path.join(tmp, 'err.txt'), 'w'))
def post(path, body):
    req = urllib.request.Request(f'http://127.0.0.1:{PORT}{path}', data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
def get(path):
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{PORT}{path}', timeout=30) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
R = []
def chk(n, ok, info=''):
    R.append((n, ok)); print(('PASS ' if ok else 'FAIL ') + n, '' if ok else info)
try:
    for _ in range(60):                                                   # 等伺服器與重播程式就緒
        try:
            if get('/api/config')[1].get('sim'): break
        except Exception: pass
        time.sleep(.5)
    s, j = post('/api/acc/register', {'name': 'ttla01', 'pw': 'secret1', 'data': code()}); ta = j.get('token')
    s, j = post('/api/acc/register', {'name': 'ttlb01', 'pw': 'secret2', 'data': code()}); tb = j.get('token')
    A, Bq = {'name': 'ttla01', 'token': ta}, {'name': 'ttlb01', 'token': tb}
    s, j = post('/api/char/create', dict(A, cname='稱號甲', cls='swordsman', sex='m')); chk('建立線上角色', s == 200, (s, j))
    s, j = post('/api/acct/titles', A); chk('新角色沒有稱號', s == 200 and j['owned'] == [] and j['show'] is None, j)
    s, j = post('/api/acct/titles', {'name': 'ttla01', 'token': 'bad'}); chk('token 錯誤被拒', s == 403, s)
    s, j = get('/api/acct/titles?name=ttla01&token=' + ta); chk('GET 也可讀取', s == 200 and j['owned'] == [], (s, j))
    # 伺服器端寫入正式角色資料（等同重播結果經 char_store 儲存）：S.ach 新增的成就 → 帳號稱號；紀念稱號與不明 id 不發放
    sys.path.insert(0, tmp); os.environ['RANK_DB'] = DB
    import rank_server as rs
    with rs.tx() as c:
        aid = c.execute("SELECT id FROM accounts WHERE name='ttla01'").fetchone()['id']
        r = rs.char_row(c, aid); S = json.loads(r['S'])
        S['ach'] = dict(S.get('ach') or {}, lv10=1, jb_knight=1, ACH0101=1, pioneer=1, nm1=1, **{'BAD id': 1})
        rs.char_store(c, aid, r, json.dumps(S, ensure_ascii=False), json.loads(r['ui'] or '{}'), json.loads(r['rng']), r['tseq'], r['ver'] + 1, r['ep'],
                      json.loads(r['seeds'] or '{}'), r['lastT'], None, 'play', 'titles test')
    s, j = post('/api/acct/titles', A); own = set(j.get('owned') or [])
    chk('正式角色資料的成就發放為帳號稱號', {'lv10', 'jb_knight', 'ACH0101'} <= own, own)
    chk('紀念稱號 pioneer 不能從角色資料取得', 'pioneer' not in own, own)
    chk('已移除／不明的 id 不發放（nm1、格式錯誤）', 'nm1' not in own and 'BAD id' not in own, own)
    s, j = post('/api/acct/title/show', dict(A, tid='pioneer')); chk('不能顯示未擁有的稱號（pioneer）', s == 403 and j.get('error') == 'not owned', (s, j))
    s, j = post('/api/acct/title/show', dict(Bq, tid='lv10')); chk('不能顯示別人擁有的稱號', s == 403, (s, j))
    s, j = post('/api/acct/title/show', dict(A, tid='jb_knight')); chk('顯示已擁有的稱號', s == 200 and j['show'] == 'jb_knight', (s, j))
    s, top = get('/api/top?n=10'); me = [x for x in top if x.get('id') == 'o%d' % aid]
    chk('排行榜列帶顯示中的稱號', me and me[0].get('ttl') == 'jb_knight', top)
    s, j = post('/api/chat/send', dict(A, ch='world', text='hello')); chk('聊天送出', s == 200, (s, j))
    s, j = post('/api/poll', dict(Bq, init=1)); m = [x for x in j.get('world', []) if x['text'] == 'hello']
    chk('聊天訊息帶發言者的稱號', m and m[0]['from'].get('ttl') == 'jb_knight', j)
    with rs.tx() as c:                                                    # 伺服器工具發放紀念稱號
        rs.title_grant_srv(c, aid, 'pioneer')
    s, j = post('/api/acct/title/show', dict(A, tid='pioneer')); chk('伺服器工具發放後可顯示 pioneer', s == 200 and j['show'] == 'pioneer', (s, j))
    s, j = post('/api/acct/title/show', dict(A, tid=None)); chk('取消顯示', s == 200 and j['show'] is None, (s, j))
    with rs.tx() as c:                                                    # 角色重置：刪除 chars，帳號收藏仍保留
        c.execute('DELETE FROM chars WHERE acc_id=?', (aid,))
    s, j = post('/api/acct/titles', A); chk('角色重置後稱號收藏保留', {'lv10', 'jb_knight', 'pioneer'} <= set(j['owned']), j)
finally:
    p.terminate(); shutil.rmtree(tmp, ignore_errors=True)
sys.exit(0 if R and all(ok for _, ok in R) else 1)
