"""整合追加測試：非法紀錄整批拒絕、批次識別防重複、伺服器擲骰只扣一次"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp(); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp)
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": true}')
PORT = '8792'; API = f'http://127.0.0.1:{PORT}'; R = []
def rec(k, ok, info=''):
    R.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + k, str(info)[:220], flush=True)
def post(path, body):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
p = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=dict(os.environ, RANK_PORT=PORT, RANK_GAME_DIR=ROOT, RANK_WORKERS='1'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(60):
    time.sleep(.5)
    try:
        if json.loads(urllib.request.urlopen(API + '/api/config', timeout=3).read()).get('sim'): break
    except Exception: pass
try:
    tok = post('/api/acc/register', {'name': 'integu1', 'pw': 'secret1', 'data': 'AO1.e30=.' + '0'})[1].get('token')
    if not tok:  # 雲端存檔驗證可能拒絕假存檔：改用最小合法格式
        j = '{}'; h = 0
        for ch in j: h = (h * 31 + ord(ch)) & 0xffffffff
        n, o = h, ''
        while True:
            n, rr = divmod(n, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[rr] + o
            if not n: break
        tok = post('/api/acc/register', {'name': 'integu2', 'pw': 'secret1', 'data': 'AO1.' + base64.b64encode(j.encode()).decode() + '.' + o})[1]['token']; NM = 'integu2'
    else:
        NM = 'integu1'
    s, st = post('/api/char/create', {'name': NM, 'token': tok, 'cname': '測試', 'cls': 'swordsman', 'sex': 'm'})
    st = post('/api/char/state', {'name': NM, 'token': tok})[1]
    def sync(log, bid=None, base=None, ep=None):
        return post('/api/char/sync', {'name': NM, 'token': tok, 'base': st['ver'] if base is None else base, 'ep': st['ep'] if ep is None else ep, 'log': log, 'h': 'x', 'gv': st['gv'], 'bid': bid})
    s, j = sync([['a', 'tab', 'town', 0, 0], ['a', 'gmGold', None, 0, 0]], 'b1')
    st2 = post('/api/char/state', {'name': NM, 'token': tok})[1]
    rec('非法操作：整批拒絕，版本與亂數狀態不變', s == 409 and j.get('error') == 'illegal' and st2['ver'] == st['ver'] and st2['rng'] == st['rng'] and st2['next'] == st['next'], [s, j.get('error'), st['ver'], st2['ver']])
    s1, j1 = sync([['a', 'tab', 'town', 0, 0]], 'b2')
    s2, j2 = sync([['a', 'tab', 'town', 0, 0]], 'b2')
    st3 = post('/api/char/state', {'name': NM, 'token': tok})[1]
    rec('同一批重送（批次識別）：回報已提交，不重複執行', s1 == 200 and s2 == 200 and j2.get('dup') and st3['ver'] == st['ver'] + 1, [s1, s2, j2.get('dup'), st3['ver']])
    s3, j3 = sync([['a', 'tab', 'town', 0, 0]], 'b3')
    rec('不同批次用舊版本：真正衝突 409', s3 == 409 and j3.get('error') == 'stale', [s3, j3.get('error')])
    st = st3; S = json.loads(st['S'])
    g0 = S['gold']; u = S['eq']['main']
    log = [['a', 'tab', 'town', 0, 0], ['a', 'fac', 'smith', 0, 0], ['a', 'smTab', 'enh', 0, 0], ['x', 'enh', str(u), 0, 0]]
    s4, j4 = sync(log, 'b4'); s5, j5 = sync(log, 'b4')
    st5 = post('/api/char/state', {'name': NM, 'token': tok})[1]; g1 = json.loads(st5['S'])['gold']
    rec('伺服器擲骰重送：只執行一次（金幣只扣一次或未扣）', s5 == 200 and j5.get('dup') and st5['ver'] == st['ver'] + (1 if s4 == 200 else 0), [s4, j4.get('error'), s5, g0, g1])
finally:
    p.terminate(); shutil.rmtree(tmp, ignore_errors=True)
print(f'{sum(R)}/{len(R)}')
