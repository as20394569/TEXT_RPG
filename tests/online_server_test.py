"""線上第一階段伺服器測試：SQLite 遷移與相容、工作階段、功能開關、聊天、好友、私訊、公會、冪等、併發、長輪詢、備份還原、安全。
用法：python3 tests/online_server_test.py（在暫存資料夾啟動 tools/rank_server.py）"""
import json, os, shutil, subprocess, sys, tempfile, time, base64, urllib.request, sqlite3, threading, hashlib
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp()
for f in ('rank_server.py', 'db_admin.py'):
    shutil.copy(os.path.join(ROOT, 'tools', f), tmp)
PORT = '8798'
def _h36(j):
    h = 0
    b = j.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def _code(o):
    j = json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    return 'AO1.' + base64.b64encode(j.encode('utf-8')).decode() + '.' + _h36(j)

R = []
def chk(n, ok, info=''):
    R.append((n, bool(ok))); print(('PASS ' if ok else 'FAIL ') + n, str(info)[:220], flush=True)
def code(name, lv):
    return _code({'name': name, 'lv': lv, 'v': 3})
def post(path, body, raw=None):
    data = raw if raw is not None else json.dumps(body).encode()
    req = urllib.request.Request(f'http://127.0.0.1:{PORT}{path}', data=data, headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=40) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
def get(path):
    with urllib.request.urlopen(f'http://127.0.0.1:{PORT}{path}') as r: return json.loads(r.read())
# ---- 舊 JSON 資料（v21.x 格式）----
salt = 'ab' * 16
h = hashlib.pbkdf2_hmac('sha256', b'oldpass1', bytes.fromhex(salt), 120000).hex()
os.makedirs(os.path.join(tmp, 'accounts'))
old = {'name': 'oldhero', 'salt': salt, 'hash': h, 'toks': ['tokOLD123'], 'data': code('老勇者', 33), 'ts': 1700000000000, 'dev': 'pc'}
json.dump(old, open(os.path.join(tmp, 'accounts', 'x.json'), 'w'))
json.dump({'aold': {'id': 'aold', 'name': '老勇者', 'power': 777, 'ts': 1}}, open(os.path.join(tmp, 'rank_data.json'), 'w'))
json.dump({'ABCDEF': {'id': 'p1234', 'd': code('轉移', 5), 'exp': time.time() + 3600, 'n': '轉移', 'lv': 5}}, open(os.path.join(tmp, 'xfer_data.json'), 'w'))
json.dump([{'pid': 'p1234', 'name': 'x', 'cls': 'c', 'lv': 1, 'cat': 'bug', 'text': '舊回報內容', 'ts': int(time.time() * 1000) - 86400000}], open(os.path.join(tmp, 'feedback_data.json'), 'w'))
json.dump({'p1234': {'f': '20261101', 'd': ['20261101'], 'm': {}}}, open(os.path.join(tmp, 'stats_data.json'), 'w'))
open(os.path.join(tmp, 'fb_token.txt'), 'w').write('devkey123')
BASEF = '{"auth": false, "rank": false, "market": false, "daily": false, "guildfee": false}'  # 第一階段測試：舊模式
open(os.path.join(tmp, 'flags.json'), 'w').write(BASEF)
env = dict(os.environ, RANK_PORT=PORT, RANK_GAME_DIR=ROOT, RANK_WORKERS='1')
p = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=env, stdout=subprocess.DEVNULL, stderr=open('/tmp/os_err.txt', 'w'))
time.sleep(1.5)
DBF = os.path.join(tmp, 'game.db')
try:
    # 1 遷移與相容
    s, j = post('/api/acc/load', {'name': 'oldhero', 'token': 'tokOLD123'})
    chk('遷移：舊帳號舊 token 可讀雲端存檔、ts 保留', s == 200 and j.get('ts') == 1700000000000 and j.get('data') == old['data'], (s, j.get('ts')))
    s, j = post('/api/acc/login', {'name': 'OLDHERO', 'pw': 'oldpass1'}); tko = j.get('token')
    chk('遷移：舊密碼可登入（帳號不分大小寫）', s == 200 and tko, s)
    s, j = post('/api/acc/save', {'name': 'oldhero', 'token': tko, 'data': code('老勇者', 34), 'base': 1}); chk('存檔衝突檢查（base 不符 → 409）', s == 409 and j.get('ts') == 1700000000000, (s, j))
    s, j = post('/api/acc/save', {'name': 'oldhero', 'token': tko, 'data': code('老勇者', 34), 'base': 1700000000000}); chk('存檔：base 正確可寫入', s == 200 and j['ts'] > 1700000000000, (s, j))
    s, j = post('/api/xfer/get', {'code': 'ABCDEF'}); chk('遷移：舊轉移碼可取回', s == 200 and j.get('lv') == 5, (s, j))
    fb = get('/api/fb?n=5'); chk('遷移：舊意見回報保留', any(r.get('text') == '舊回報內容' for r in fb), fb)
    chk('遷移：舊 JSON 原檔保留未刪', all(os.path.exists(os.path.join(tmp, f)) for f in ('rank_data.json', 'xfer_data.json', 'accounts/x.json')))
    c = sqlite3.connect(DBF); mig = json.loads(c.execute("SELECT v FROM meta WHERE k='migrated'").fetchone()[0]); c.close()
    chk('遷移紀錄：帳號、token、排行、轉移碼、回報、統計皆匯入', mig == {'acc': 1, 'tok': 1, 'rank': 1, 'xf': 1, 'fb': 1, 'st': 1}, mig)
    # 2 設定與功能開關
    cfg = get('/api/config'); chk('/api/config：伺服器時間、台灣日期、功能開關（rank／market／worldboss 預設關閉）', cfg['flags']['chat'] and not cfg['flags']['rank'] and not cfg['flags']['market'] and not cfg['flags']['worldboss'] and len(cfg['day']) == 8 and abs(cfg['time'] - time.time() * 1000) < 5000, cfg)
    s, j = post('/api/submit', {'acc': 'oldhero', 'token': tko, 'power': 10}); chk('競爭排行榜關閉：上榜被拒、榜單為空', s == 403 and get('/api/top') == [], (s, j))
    # 帳號
    T = {}
    for nm, ch, lv in [('alice01', '艾莉絲', 40), ('bobby01', '鮑伯', 25), ('carol01', '卡蘿', 10), ('dave001', '戴夫', 30), ('erin001', '艾琳', 22)]:
        s, j = post('/api/acc/register', {'name': nm, 'pw': 'secret1', 'data': code(ch, lv)}); T[nm] = j['token']
    A = lambda n, **k: dict(name=n, token=T[n], **k)
    tag = {n: post('/api/friend/list', A(n))[1]['me']['tag'] for n in T}
    # 3 工作階段
    s, j = post('/api/acc/login', {'name': 'alice01', 'pw': 'secret1', 'dev': 'phone'}); t2 = j['token']
    s, j = post('/api/acc/sessions', A('alice01')); chk('工作階段清單（含目前裝置標記）', s == 200 and len(j['sessions']) == 2 and sum(x['current'] for x in j['sessions']) == 1, j)
    s, j = post('/api/acc/revoke', A('alice01', others=1)); s2, _ = post('/api/acc/load', {'name': 'alice01', 'token': t2, 'meta': 1})
    chk('撤銷其他裝置：其他 token 立即失效', s == 200 and j['revoked'] == 1 and s2 == 403, (j, s2))
    c = sqlite3.connect(DBF); c.execute("UPDATE sessions SET expires=1 WHERE token=?", (tko,)); c.commit(); c.close()
    s, _ = post('/api/acc/load', {'name': 'oldhero', 'token': tko, 'meta': 1}); chk('token 過期即拒絕', s == 403, s)
    s, j = post('/api/acc/login', {'name': 'oldhero', 'pw': 'oldpass1'}); tko = j['token']; s, _ = post('/api/acc/logout', {'name': 'oldhero', 'token': tko}); s2, _ = post('/api/acc/load', {'name': 'oldhero', 'token': tko, 'meta': 1})
    chk('登出撤銷 token', s2 == 403, s2)
    # 4 聊天
    s, j = post('/api/poll', A('bobby01', since=0, init=1)); since_b = j['since']
    s, j = post('/api/chat/send', A('alice01', text='<script>alert(1)</script>大家好\x07' + 'x' * 300))
    s2, j2 = post('/api/poll', A('bobby01', since=since_b))
    ev = [e for e in j2['events'] if e['kind'] == 'chat']
    chk('世界聊天：送出、他人收到；去除 < > 與控制字元、限 200 字', s == 200 and ev and '<' not in ev[0]['p']['text'] and '\x07' not in ev[0]['p']['text'] and len(ev[0]['p']['text']) <= 200 and ev[0]['p']['from']['tag'] == tag['alice01'], ev[:1])
    since_b = j2['since']
    codes = [post('/api/chat/send', A('carol01', text=f'm{i}'))[0] for i in range(6)]; chk('聊天限流：10 秒 5 則', codes[:5] == [200] * 5 and codes[5] == 429, codes)
    s, j = post('/api/chat/send', A('dave001', text='重送測試', rid='r-1')); s2, j2 = post('/api/chat/send', A('dave001', text='重送測試', rid='r-1'))
    c = sqlite3.connect(DBF); n = c.execute("SELECT COUNT(*) FROM messages WHERE text='重送測試'").fetchone()[0]; c.close()
    chk('冪等：同一 rid 重送只寫入一次、回傳原結果', n == 1 and j2.get('replay') and j2['mid'] == j['mid'], (n, j2))
    s, j = post('/api/chat/send', A('alice01', text='x', ch='guild')); chk('沒有公會不能用公會頻道', s == 403, (s, j))
    s, j = post('/api/chat/send', {'name': 'alice01', 'token': 'bad', 'text': 'x'}); chk('無效 token 不能發言', s == 403, s)
    # 5 好友
    s, j = post('/api/friend/request', A('alice01', target='艾莉絲#' + tag['bobby01'])); s2, j2 = post('/api/friend/list', A('bobby01'))
    chk('好友申請（用公開代碼）→ 對方收到', s == 200 and any(x['tag'] == tag['alice01'] for x in j2['in']), (s, j2))
    s, j = post('/api/friend/accept', A('bobby01', target=tag['alice01'])); s2, j2 = post('/api/friend/list', A('alice01'))
    chk('接受好友 → 雙方成為好友', s == 200 and any(x['tag'] == tag['bobby01'] for x in j2['friends']), j2)
    post('/api/friend/request', A('carol01', target=tag['dave001'])); s, j = post('/api/friend/request', A('dave001', target=tag['carol01']))
    chk('雙方互相申請自動成為好友', s == 200 and j.get('state') == 'ok', j)
    post('/api/friend/request', A('erin001', target=tag['alice01'])); s, _ = post('/api/friend/decline', A('alice01', target=tag['erin001'])); s2, j2 = post('/api/friend/list', A('erin001'))
    chk('拒絕好友申請', s == 200 and not j2['out'], j2)
    s, j = post('/api/friend/request', A('alice01', target=tag['alice01'])); chk('不能加自己', s == 400, s)
    s, j = post('/api/friend/request', A('alice01', target='ZZZZZ')); chk('不存在的代碼', s == 404, s)
    # 6 私訊
    s, j = post('/api/poll', A('bobby01', since=0, init=1)); sb = j['since']
    s, j = post('/api/dm/send', A('alice01', target=tag['bobby01'], text='私訊你好')); s2, j2 = post('/api/poll', A('bobby01', since=sb))
    chk('私訊：好友可傳，對方輪詢收到', s == 200 and any(e['kind'] == 'dm' and e['p']['text'] == '私訊你好' for e in j2['events']), j2['events'][:2])
    s, j = post('/api/dm/history', A('bobby01', target=tag['alice01'])); chk('私訊紀錄', s == 200 and j['msgs'][-1]['text'] == '私訊你好', j)
    s, j = post('/api/dm/send', A('alice01', target=tag['erin001'], text='hi')); chk('非好友不能私訊', s == 403, s)
    # 封鎖
    s, _ = post('/api/friend/block', A('bobby01', target=tag['alice01']))
    s1, _ = post('/api/dm/send', A('alice01', target=tag['bobby01'], text='還在嗎')); s2, _ = post('/api/friend/request', A('alice01', target=tag['bobby01']))
    s, j = post('/api/poll', A('bobby01', since=0, init=1)); sb = j['since']; post('/api/chat/send', A('alice01', text='被封鎖者的世界發言')); s3, j3 = post('/api/poll', A('bobby01', since=sb))
    chk('封鎖：解除好友、不能私訊、不能申請、世界聊天過濾', s1 == 403 and s2 == 403 and not any(e['kind'] == 'chat' and e['p']['from']['tag'] == tag['alice01'] for e in j3['events']), (s1, s2, j3['events']))
    s, _ = post('/api/friend/unblock', A('bobby01', target=tag['alice01'])); chk('解除封鎖', s == 200, s)
    c = sqlite3.connect(DBF); aid = c.execute("SELECT id FROM accounts WHERE name='erin001'").fetchone()[0]
    c.executemany("INSERT INTO rel VALUES(?,?,'ok',0)", [(aid, 9000 + i) for i in range(100)]); c.commit(); c.close()
    s, j = post('/api/friend/request', A('erin001', target=tag['dave001'])); chk('好友上限 100', s == 409 and j.get('error') == 'friend limit', (s, j))
    c = sqlite3.connect(DBF); c.execute('DELETE FROM rel WHERE b>=9000'); c.commit(); c.close()
    # 7 公會
    s, j = post('/api/guild/create', A('carol01', gname='弱小公會')); chk('建立公會需要 Lv20（取自雲端存檔）', s == 403, (s, j))
    s, j = post('/api/guild/create', A('alice01', gname='晨星騎士團')); gid = (j.get('guild') or {}).get('id'); chk('建立公會', s == 200 and gid, (s, j))
    s, j = post('/api/guild/create', A('dave001', gname='晨星騎士團')); chk('公會名重複', s == 409, (s, j))
    s, j = post('/api/guild/create', A('alice01', gname='第二公會')); chk('一人只能一個公會', s == 409, (s, j))
    for n in ('bobby01', 'dave001', 'erin001'):
        post('/api/guild/apply', A(n, gid=gid))
    s, j = post('/api/guild/info', A('alice01')); chk('會長看得到申請', s == 200 and len(j['guild']['apps']) == 3, j)
    s, _ = post('/api/guild/approve', A('alice01', target=tag['bobby01'])); s2, _ = post('/api/guild/approve', A('alice01', target=tag['dave001'])); s3, _ = post('/api/guild/reject', A('alice01', target=tag['erin001']))
    s4, j4 = post('/api/guild/info', A('bobby01')); chk('核准、拒絕申請；成員資料', s == s2 == s3 == 200 and len(j4['guild']['members']) == 3 and 'apps' not in j4['guild'], j4)
    s, _ = post('/api/guild/kick', A('bobby01', target=tag['dave001'])); chk('一般成員不能踢人', s == 403, s)
    s, _ = post('/api/guild/promote', A('bobby01', target=tag['dave001'])); chk('一般成員不能升職', s == 403, s)
    s, _ = post('/api/guild/promote', A('alice01', target=tag['bobby01'])); s2, _ = post('/api/guild/kick', A('bobby01', target=tag['alice01']))
    chk('會長升幹部；幹部不能踢會長', s == 200 and s2 == 403, (s, s2))
    s, j = post('/api/poll', A('dave001', since=0, init=1)); sd = j['since']; post('/api/chat/send', A('bobby01', text='公會頻道測試', ch='guild')); s2, j2 = post('/api/poll', A('dave001', since=sd)); s3, j3 = post('/api/poll', A('erin001', since=sd))
    chk('公會頻道只有成員收到', any(e['p'].get('text') == '公會頻道測試' for e in j2['events']) and not any(e['p'].get('text') == '公會頻道測試' for e in j3['events']), (j2['events'][-1:], j3['events']))
    s, _ = post('/api/guild/leave', A('alice01')); chk('會長有其他成員時不能直接離開', s == 409, s)
    s, _ = post('/api/guild/transfer', A('alice01', target=tag['bobby01'])); s2, j2 = post('/api/guild/info', A('alice01'))
    chk('轉讓會長：原會長變幹部', s == 200 and next(m for m in j2['guild']['members'] if m['tag'] == tag['bobby01'])['role'] == 'leader' and next(m for m in j2['guild']['members'] if m['tag'] == tag['alice01'])['role'] == 'officer', j2)
    s, _ = post('/api/guild/kick', A('alice01', target=tag['dave001'])); s2, j2 = post('/api/guild/info', A('dave001')); chk('幹部可踢一般成員', s == 200 and j2['guild'] is None, (s, j2))
    c = sqlite3.connect(DBF); c.execute('PRAGMA foreign_keys=ON')
    for i in range(28): c.execute("INSERT INTO accounts(name,tag,disp,lv) VALUES(?,?,?,1)", (f'fill{i:03d}', f'F{i:04d}', 'x'))
    ids = [r[0] for r in c.execute("SELECT id FROM accounts WHERE name LIKE 'fill%'")][:28]
    for i in ids[:28]: c.execute("INSERT INTO gmembers VALUES(?,?,'member',0)", (i, gid))
    c.commit(); c.close()
    post('/api/guild/apply', A('dave001', gid=gid)); s, j = post('/api/guild/approve', A('bobby01', target=tag['dave001']))
    chk('公會人數上限 30', s == 409 and j.get('error') == 'guild full', (s, j))
    c = sqlite3.connect(DBF); c.execute("DELETE FROM gmembers WHERE acc_id IN (SELECT id FROM accounts WHERE name LIKE 'fill%')"); c.commit(); c.close()
    # 8 併發
    s, j = post('/api/guild/create', A('erin001', gname='第二公會')); gid2 = j['guild']['id']
    post('/api/guild/apply', A('dave001', gid=gid)); post('/api/guild/apply', A('dave001', gid=gid2))
    with ThreadPoolExecutor(8) as ex:
        fs = [ex.submit(post, '/api/guild/approve', A(n, target=tag['dave001'])) for n in ['bobby01', 'erin001'] * 3]
        rs = [f.result()[0] for f in fs]
    c = sqlite3.connect(DBF); n = c.execute("SELECT COUNT(*) FROM gmembers WHERE acc_id=(SELECT id FROM accounts WHERE name='dave001')").fetchone()[0]; c.close()
    chk('併發：兩個公會同時核准同一人 → 只加入一個', n == 1 and rs.count(200) == 1, rs)
    s, j = post('/api/acc/load', A('carol01', meta=1)); base = j['ts']
    with ThreadPoolExecutor(10) as ex:
        rs = [f.result()[0] for f in [ex.submit(post, '/api/acc/save', A('carol01', data=code('卡蘿', 11 + i), base=base)) for i in range(10)]]
    chk('併發：同一 base 同時存檔 → 只有一筆成功，其餘 409', rs.count(200) == 1 and rs.count(409) == 9, rs)
    with ThreadPoolExecutor(10) as ex:
        rs = [f.result() for f in [ex.submit(post, '/api/chat/send', A('erin001', text='併發冪等', rid='same-rid')) for _ in range(10)]]
    c = sqlite3.connect(DBF); n = c.execute("SELECT COUNT(*) FROM messages WHERE text='併發冪等'").fetchone()[0]; c.close()
    chk('併發：同一 rid 同時重送 10 次 → 只寫入一次', n == 1 and all(r[0] in (200, 409) for r in rs), (n, [r[0] for r in rs]))
    post('/api/friend/request', A('carol01', target=tag['erin001']))
    with ThreadPoolExecutor(6) as ex:
        rs = [f.result()[0] for f in [ex.submit(post, '/api/friend/accept', A('erin001', target=tag['carol01'])) for _ in range(6)]]
    c = sqlite3.connect(DBF); n = c.execute("SELECT COUNT(*) FROM rel r JOIN accounts a ON a.id=r.a WHERE a.name IN ('carol01','erin001') AND r.state='ok' AND r.b IN (SELECT id FROM accounts WHERE name IN ('carol01','erin001'))").fetchone()[0]; c.close()
    chk('併發：同時接受好友 6 次 → 只建立一組好友關係', n == 2 and rs.count(200) == 1, rs)
    # 9 長輪詢
    s, j = post('/api/poll', A('bobby01', since=0, init=1)); sb = j['since']; out = {}
    def lp():
        t = time.time(); out['r'] = post('/api/poll', A('bobby01', since=sb, wait=10)); out['t'] = time.time() - t
    th = threading.Thread(target=lp); th.start(); time.sleep(1.0); post('/api/chat/send', A('alice01', text='喚醒長輪詢')); th.join(15)
    chk('長輪詢：有新事件時立即返回（不等滿 10 秒）', out.get('t', 99) < 3 and any(e['p'].get('text') == '喚醒長輪詢' for e in out['r'][1]['events']), out.get('t'))
    t = time.time(); s, j = post('/api/poll', A('bobby01', since=10 ** 9, wait=2)); chk('長輪詢：沒有事件時等到逾時後返回空結果', 1.8 < time.time() - t < 6 and j['events'] == [], time.time() - t)
    # 10 安全
    s, j = post('/api/friend/request', {'name': "alice01' OR '1'='1", 'token': T['alice01'], 'target': 'X'}); chk('非法帳號名（SQL 字串）被拒', s == 400 or s == 403, s)
    s, j = post('/api/chat/send', None, raw=b'x' * 9000); chk('過大請求被拒', s == 400, s)
    s, j = post('/api/chat/send', None, raw=b'[1,2]'); chk('非物件 JSON 被拒', s == 400, s)
    open(os.path.join(tmp, 'flags.json'), 'w').write(BASEF[:-1] + ', "chat": false}')
    s, j = post('/api/chat/send', A('alice01', text='關閉後')); chk('功能開關即時生效（聊天關閉 → 403 feature off）', s == 403 and j.get('error') == 'feature off', (s, j))
    open(os.path.join(tmp, 'flags.json'), 'w').write(BASEF)
    # 11 備份與還原
    r = subprocess.run([sys.executable, os.path.join(tmp, 'db_admin.py'), 'backup', os.path.join(tmp, 'bk.db')], capture_output=True, text=True, env=env)
    bk = sqlite3.connect(os.path.join(tmp, 'bk.db')); nacc = bk.execute('SELECT COUNT(*) FROM accounts').fetchone()[0]; integ = bk.execute('PRAGMA integrity_check').fetchone()[0]; bk.close()
    chk('線上備份：伺服器運作中可備份、完整性 ok', r.returncode == 0 and integ == 'ok' and nacc >= 6, (r.stdout, r.stderr[-200:], nacc))
finally:
    p.terminate(); p.wait()
try:
    env2 = dict(os.environ, RANK_DB=os.path.join(tmp, 'restored.db'))
    r = subprocess.run([sys.executable, os.path.join(tmp, 'db_admin.py'), 'restore', os.path.join(tmp, 'bk.db')], capture_output=True, text=True, env=env2)
    c = sqlite3.connect(os.path.join(tmp, 'restored.db')); n = c.execute("SELECT COUNT(*) FROM accounts WHERE name='alice01'").fetchone()[0]; c.close()
    chk('還原：從備份還原到新資料庫，資料一致', r.returncode == 0 and n == 1, (r.stdout, r.stderr[-200:]))
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print(f"{sum(ok for _, ok in R)}/{len(R)}")
sys.exit(0 if all(ok for _, ok in R) else 1)
