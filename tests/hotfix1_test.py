"""hotfix1 安全修正測試（伺服器 API，不開瀏覽器）"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, urllib.request
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp(); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp)
PORT = '8793'; API = f'http://127.0.0.1:{PORT}'
R = []
def rec(k, ok, info=''):
    R.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + k, str(info)[:200], flush=True)
def h36(j):
    h = 0; b = j.encode('utf-16-le')
    for i in range(0, len(b), 2): h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def code(o, bad_sum=False):
    j = json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    return 'AO1.' + base64.b64encode(j.encode()).decode() + '.' + ('zz' if bad_sum else h36(j))
def post(path, body, ip=None):
    hd = {'Content-Type': 'application/json'}
    if ip: hd['CF-Connecting-IP'] = ip
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(), headers=hd)
    try:
        with urllib.request.urlopen(req, timeout=40) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
p = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=dict(os.environ, RANK_PORT=PORT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.5)
try:
    good = code({'name': '勇者', 'lv': 30, 'v': 3, 'gold': 500, 'gear': [{'u': 1, 'lv': 30, 'r': 2, 'p': 5}], 'items': {'IT011': 3}})
    s, a = post('/api/acc/register', {'name': 'hfuser1', 'pw': 'secret1', 'data': good}, ip='10.0.0.1')
    rec('合法存檔可註冊', s == 200, s); tok = a.get('token')
    bads = {'校驗碼錯誤': code({'name': 'x', 'lv': 3}, True), '等級超出': code({'name': 'x', 'lv': 999}), '金幣負數': code({'name': 'x', 'lv': 3, 'gold': -5}),
            '強化值超出': code({'name': 'x', 'lv': 3, 'gear': [{'p': 99}]}), '不是物件': 'AO1.' + base64.b64encode(b'[1,2]').decode() + '.' + h36('[1,2]'), '格式錯誤': 'AO1.@@@.x'}
    for n, dd in bads.items():
        s, _ = post('/api/acc/save', {'name': 'hfuser1', 'token': tok, 'data': dd, 'force': 1})
        rec('雲端存檔拒絕：' + n, s == 400, s)
    s, _ = post('/api/acc/save', {'name': 'hfuser1', 'token': tok, 'data': code({'name': '舊', 'lv': 12}), 'force': 1})
    rec('舊格式（缺欄位）合法存檔仍可儲存', s == 200, s)
    # xfer
    s, x = post('/api/xfer', {'id': 'abcd1234', 'data': good, 'acc': 'hfuser1', 'token': 'bad'}, ip='10.0.0.2')
    rec('轉移碼：帶錯誤登入被拒', s == 403, s)
    s, x = post('/api/xfer', {'id': 'abcd1234', 'data': good, 'name': '勇者', 'lv': 30}, ip='10.0.0.2'); cd = x.get('code')
    rec('轉移碼建立', s == 200 and cd, s)
    s, j = post('/api/xfer/get', {'code': cd}, ip='10.0.0.3')
    rec('預覽不回傳存檔內容', s == 200 and 'data' not in j and j.get('lv') == 30, j)
    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(lambda i: post('/api/xfer/get', {'code': cd, 'take': 1}, ip='10.0.1.%d' % i)[0], range(6)))
    rec('同時領取 6 次：只成功 1 次', res.count(200) == 1, res)
    s, x = post('/api/xfer', {'id': 'zzzz9999', 'data': code({'lv': 1000})}, ip='10.0.0.4')
    rec('轉移碼拒絕不合法存檔', s == 400, s)
    n429 = [post('/api/xfer/get', {'code': 'AAAAAA'}, ip='2001:db8:1:2::%x' % i)[0] for i in range(12)]
    rec('IPv6 同 /64 網段換位址仍被限流', 429 in n429, n429[-3:])
    # 登入雙重限流
    rr = [post('/api/acc/login', {'name': 'hfuser1', 'pw': 'wrong12'}, ip='10.9.0.%d' % i)[0] for i in range(12)]
    rec('同帳號換 IP 登入仍被限流', 429 in rr, rr[-3:])
    # 公會
    toks = {}
    for n in ('gleader', 'gmember'):
        toks[n] = post('/api/acc/register', {'name': n, 'pw': 'secret1', 'data': code({'name': n, 'lv': 30})}, ip='10.3.0.%d' % len(toks))[1]['token']
    s, g = post('/api/guild/create', {'name': 'gleader', 'token': toks['gleader'], 'gname': '測試團', 'rid': 'r1'})
    gid = g['guild']['id']
    post('/api/guild/apply', {'name': 'gmember', 'token': toks['gmember'], 'gid': gid, 'rid': 'a1'})
    ml = post('/api/friend/list', {'name': 'gmember', 'token': toks['gmember']})[1]['me']['tag']
    post('/api/guild/approve', {'name': 'gleader', 'token': toks['gleader'], 'target': ml, 'rid': 'ap1'})
    s1, j1 = post('/api/guild/leave', {'name': 'gleader', 'token': toks['gleader'], 'force': 1, 'rid': 'l1'})
    s2, j2 = post('/api/guild/disband', {'name': 'gleader', 'token': toks['gleader'], 'rid': 'd1'})
    rec('會長有成員時不能離開（force 無效）、也不能解散', s1 == 409 and s2 == 409 and j2.get('error') == 'members remain', [s1, j1, s2, j2])
    post('/api/guild/leave', {'name': 'gmember', 'token': toks['gmember'], 'rid': 'l2'})
    s3, _ = post('/api/guild/disband', {'name': 'gleader', 'token': toks['gleader'], 'rid': 'd2'})
    rec('沒有其他成員時可解散', s3 == 200, s3)
    # 冪等鍵綁定
    s1, _ = post('/api/chat/send', {'name': 'gleader', 'token': toks['gleader'], 'text': '第一句', 'rid': 'same1'})
    s2, j2 = post('/api/chat/send', {'name': 'gleader', 'token': toks['gleader'], 'text': '不同內容', 'rid': 'same1'})
    s3, j3 = post('/api/chat/send', {'name': 'gleader', 'token': toks['gleader'], 'text': '第一句', 'rid': 'same1'})
    s4, j4 = post('/api/report', {'name': 'gleader', 'token': toks['gleader'], 'mid': 1, 'rid': 'same1'})
    rec('冪等鍵：同內容重送回原結果、不同內容或不同 API 拒絕', s1 == 200 and s2 == 409 and j3.get('replay') and s4 == 409, [s1, s2, j3.get('replay'), s4])
    s5, _ = post('/api/chat/send', {'name': 'gmember', 'token': toks['gmember'], 'text': '別人的同鍵', 'rid': 'same1'})
    rec('冪等鍵依帳號分開', s5 == 200, s5)
    # 長輪詢上限
    last = post('/api/poll', {'name': 'gmember', 'token': toks['gmember'], 'init': 1})[1]['since']
    def pw(_):
        return post('/api/poll', {'name': 'gmember', 'token': toks['gmember'], 'since': last, 'wait': 3})[0]
    with ThreadPoolExecutor(4) as ex:
        res = list(ex.map(pw, range(4)))
    rec('長輪詢每帳號最多 2 條連線', res.count(429) >= 1 and res.count(200) >= 1, res)
    # 意見回報限流
    fr = [post('/api/fb', {'id': 'pid%04d' % i, 'text': '回報內容測試', 'cat': 'bug'}, ip='10.5.5.5')[0] for i in range(7)]
    rec('意見回報同來源限流', 429 in fr, fr)
    # 未驗收功能維持關閉
    cfg = json.loads(urllib.request.urlopen(API + '/api/config').read())['flags']
    rec('排行榜、交易所、世界首領維持關閉', not cfg.get('rank') and not cfg.get('market') and not cfg.get('worldboss'), cfg)
finally:
    p.terminate(); shutil.rmtree(tmp, ignore_errors=True)
print(f'{sum(R)}/{len(R)}')
