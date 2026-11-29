"""蒼藍誓約 Online 伺服器（Python 標準函式庫＋SQLite，零預算：個人電腦＋免費 Cloudflare 通道）
資料庫：game.db（SQLite，WAL）。第一次啟動會把舊的 JSON 資料（accounts/、rank_data.json、xfer、feedback、stats）匯入，原檔不刪。

既有 API（相容）：
GET  /api/top /api/fb /api/ping
POST /api/acc/register|login|load|save|logout     雲端帳號與存檔（token 30 天到期，可撤銷）
POST /api/acc/sessions|revoke                     工作階段清單、撤銷（單一或全部其他裝置）
POST /api/xfer /api/xfer/get /api/fb /api/fb/reply /api/ev /api/stats /api/gm/login /api/gm/check
POST /api/submit                                  競爭排行榜：功能開關 rank 關閉時拒絕（可信結算完成前）
新增（v22 線上第一階段）：
GET  /api/config                                  伺服器時間、台灣日期、功能開關
POST /api/poll                                    長輪詢事件通道（聊天、私訊、好友、公會）
POST /api/chat/send /api/report                   世界／公會聊天、檢舉
POST /api/friend/list|request|accept|decline|remove|block|unblock
POST /api/dm/send|history                         私人訊息（僅限好友、封鎖優先）
POST /api/guild/create|info|list|apply|cancel|approve|reject|leave|kick|promote|demote|transfer|disband|notice
所有會改資料的線上 API 支援 rid（冪等鍵）：同一帳號重送同一 rid 只執行一次並回傳原結果。
"""
import json, os, re, threading, time, sqlite3, hashlib, hmac, base64
import secrets as _sec
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

HERE = os.path.dirname(os.path.abspath(__file__))
DBP = os.environ.get('RANK_DB') or os.path.join(HERE, 'game.db')
PORT = int(os.environ.get('RANK_PORT', '8787'))
ORIGINS = {'https://as20394569.github.io', 'http://localhost:8765', 'http://127.0.0.1:8765'}
VER = 'online-1'
SESS_DAYS = 30
LOCK = threading.Lock()          # 只保護記憶體中的限流表
EVC = threading.Condition()      # 長輪詢喚醒
DEFAULT_FLAGS = {'chat': True, 'friends': True, 'dm': True, 'guild': True, 'poll': True,
                 'rank': False, 'market': False, 'worldboss': False}  # 競爭排行榜、交易所、世界首領：可信結算前關閉

def flags():
    f = dict(DEFAULT_FLAGS)
    try:
        with open(os.path.join(HERE, 'flags.json'), encoding='utf-8') as fp:
            for k, v in json.load(fp).items():
                if k in f:
                    f[k] = bool(v)
    except Exception:
        pass
    return f

# ---------------- 資料庫 ----------------
TL = threading.local()
def db():
    c = getattr(TL, 'c', None)
    if c is None:
        c = sqlite3.connect(DBP, timeout=10, isolation_level=None, check_same_thread=False)
        c.row_factory = sqlite3.Row
        c.execute('PRAGMA journal_mode=WAL'); c.execute('PRAGMA busy_timeout=10000'); c.execute('PRAGMA foreign_keys=ON')
        TL.c = c
    return c

@contextmanager
def tx():
    """寫入交易：BEGIN IMMEDIATE 讓寫入序列化，失敗整筆回滾"""
    c = db()
    c.execute('BEGIN IMMEDIATE')
    try:
        yield c
        c.execute('COMMIT')
    except Exception:
        c.execute('ROLLBACK')
        raise

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, salt TEXT, hash TEXT,
  data TEXT, ts INTEGER, dev TEXT, created INTEGER, tag TEXT UNIQUE, disp TEXT, lv INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, acc_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  dev TEXT, created INTEGER, expires INTEGER, last INTEGER);
CREATE INDEX IF NOT EXISTS ix_sess_acc ON sessions(acc_id);
CREATE TABLE IF NOT EXISTS rank(pid TEXT PRIMARY KEY, acc_id INTEGER, power INTEGER, ts INTEGER, row TEXT);
CREATE TABLE IF NOT EXISTS xfer(code TEXT PRIMARY KEY, pid TEXT, data TEXT, exp REAL, n TEXT, lv INTEGER);
CREATE TABLE IF NOT EXISTS feedback(id INTEGER PRIMARY KEY, pid TEXT, name TEXT, cls TEXT, lv INTEGER, cat TEXT, text TEXT, ts INTEGER UNIQUE, reply TEXT);
CREATE TABLE IF NOT EXISTS stats(pid TEXT PRIMARY KEY, j TEXT);
CREATE TABLE IF NOT EXISTS rel(a INTEGER NOT NULL, b INTEGER NOT NULL, state TEXT NOT NULL, ts INTEGER, PRIMARY KEY(a,b));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, ch TEXT NOT NULL, from_id INTEGER, to_id INTEGER, text TEXT, ts INTEGER);
CREATE INDEX IF NOT EXISTS ix_msg_ch ON messages(ch, id);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, scope TEXT NOT NULL, kind TEXT, from_id INTEGER, payload TEXT, ts INTEGER);
CREATE INDEX IF NOT EXISTS ix_ev ON events(scope, id);
CREATE TABLE IF NOT EXISTS guilds(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, leader INTEGER, notice TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS gmembers(acc_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, gid INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE, role TEXT NOT NULL, joined INTEGER);
CREATE TABLE IF NOT EXISTS gapps(gid INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE, acc_id INTEGER NOT NULL, ts INTEGER, PRIMARY KEY(gid, acc_id));
CREATE TABLE IF NOT EXISTS idem(acc_id INTEGER NOT NULL, rid TEXT NOT NULL, code INTEGER, resp TEXT, ts INTEGER, PRIMARY KEY(acc_id, rid));
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, reporter INTEGER, target INTEGER, msg_id INTEGER, reason TEXT, ts INTEGER);
"""
def now_ms():
    return int(time.time() * 1000)
def tw_day(t=None):
    return time.strftime('%Y%m%d', time.gmtime((t or time.time()) + 8 * 3600))
def day_add(day, n):
    import datetime
    return (datetime.datetime.strptime(day, '%Y%m%d') + datetime.timedelta(days=n)).strftime('%Y%m%d')
def clean(s, n):
    s = re.sub(r'[\x00-\x1f<>"\'`]', '', str(s or ''))
    return s[:n]
def text_clean(s, n):
    """聊天文字：去掉控制字元與 < > `，只存純文字；客戶端顯示時仍會再跳脫"""
    return re.sub(r'[\x00-\x09\x0b-\x1f\x7f<>`]', '', str(s or '')).strip()[:n]
def save_meta(code):
    try:
        b = code.split('.')[1]
        o = json.loads(base64.b64decode(b + '=' * (-len(b) % 4)).decode('utf-8'))
        return str(o.get('name') or '')[:16], max(1, min(100, int(o.get('lv') or 1)))
    except Exception:
        return None, None
def acc_ok_name(n):
    return isinstance(n, str) and re.fullmatch(r'[A-Za-z0-9_一-鿿]{3,16}', n) is not None
def save_hash36(j):
    h = 0
    b = j.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    n, out = h, ''
    while True:
        n, r = divmod(n, 36); out = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + out
        if not n:
            return out
def _num(o, k, lo, hi, intonly=False):
    if k not in o or o[k] is None:
        return True
    v = o[k]
    if isinstance(v, bool) or not isinstance(v, (int, float)) or (intonly and not isinstance(v, int)):
        return False
    return lo <= v <= hi
def acc_ok_data(d):
    """雲端存檔驗證：格式 AO1.<base64 JSON>.<校驗碼>、容量、必要欄位型別與數值範圍（舊存檔缺欄位可通過）"""
    if not isinstance(d, str) or not d.startswith('AO1.') or len(d) > 780000:
        return False
    p = d.split('.')
    if len(p) != 3 or not re.fullmatch(r'[A-Za-z0-9+/=]+', p[1]) or not re.fullmatch(r'[0-9a-z]{1,8}', p[2]):
        return False
    try:
        j = base64.b64decode(p[1], validate=True).decode('utf-8'); o = json.loads(j)
    except Exception:
        return False
    if not isinstance(o, dict) or save_hash36(j) != p[2]:
        return False
    if not isinstance(o.get('name', ''), str) or len(o.get('name', '')) > 16:
        return False
    if not (_num(o, 'lv', 1, 100, True) and _num(o, 'exp', 0, 1e9) and _num(o, 'gold', 0, 2e9) and _num(o, 'v', 0, 1000) and _num(o, 'uid', 0, 1e9)):
        return False
    g = o.get('gear', [])
    if not isinstance(g, list) or len(g) > 2000 or any(not isinstance(x, dict) or not _num(x, 'lv', 0, 200) or not _num(x, 'p', 0, 30) or not _num(x, 'r', 0, 10) for x in g):
        return False
    it = o.get('items', {})
    if not isinstance(it, dict) or len(it) > 3000 or any(not isinstance(v, (int, float)) or isinstance(v, bool) or not (-1e6 <= v <= 1e7) for v in it.values()):
        return False
    return True
def acc_hash(pw, salt):
    return hashlib.pbkdf2_hmac('sha256', pw.encode('utf-8'), bytes.fromhex(salt), 120000).hex()
TAGCH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
def new_tag(c):
    while True:
        t = ''.join(_sec.choice(TAGCH) for _ in range(5))
        if not c.execute('SELECT 1 FROM accounts WHERE tag=?', (t,)).fetchone():
            return t

def init_db():
    c = db()
    c.executescript(SCHEMA)
    for col in ('api TEXT', 'bh TEXT'):                                   # 冪等表補欄位（舊庫相容）
        try:
            c.execute('ALTER TABLE idem ADD COLUMN ' + col)
        except sqlite3.OperationalError:
            pass
    if not c.execute("SELECT v FROM meta WHERE k='migrated'").fetchone():
        migrate_json(c)
    if not c.execute("SELECT v FROM meta WHERE k='created'").fetchone():
        c.execute("INSERT OR REPLACE INTO meta VALUES('created',?)", (str(now_ms()),))

def migrate_json(c):
    """舊 JSON → SQLite（只補不覆蓋；原檔保留）"""
    def jl(fn, d):
        try:
            with open(os.path.join(HERE, fn), encoding='utf-8') as f:
                return json.load(f)
        except Exception:
            return d
    n = {'acc': 0, 'tok': 0, 'rank': 0, 'xf': 0, 'fb': 0, 'st': 0}
    c.execute('BEGIN IMMEDIATE')
    try:
        adir = os.path.join(HERE, 'accounts')
        exp = now_ms() + SESS_DAYS * 86400000
        if os.path.isdir(adir):
            for fn in sorted(os.listdir(adir)):
                if not fn.endswith('.json'):
                    continue
                try:
                    with open(os.path.join(adir, fn), encoding='utf-8') as f:
                        a = json.load(f)
                except Exception:
                    continue
                if not acc_ok_name(a.get('name')) or c.execute('SELECT 1 FROM accounts WHERE name=?', (a['name'],)).fetchone():
                    continue
                nm, lv = save_meta(a.get('data', ''))
                cur = c.execute('INSERT INTO accounts(name,salt,hash,data,ts,dev,created,tag,disp,lv) VALUES(?,?,?,?,?,?,?,?,?,?)',
                                (a['name'], a.get('salt'), a.get('hash'), a.get('data'), int(a.get('ts') or 0), a.get('dev', ''), int(a.get('ts') or now_ms()), new_tag(c), nm or a['name'], lv or 1))
                n['acc'] += 1
                for t in (a.get('toks') or [])[-8:]:
                    c.execute('INSERT OR IGNORE INTO sessions VALUES(?,?,?,?,?,?)', (t, cur.lastrowid, 'migrated', now_ms(), exp, now_ms())); n['tok'] += 1
        for pid, r in (jl('rank_data.json', {}) or {}).items():
            c.execute('INSERT OR IGNORE INTO rank VALUES(?,?,?,?,?)', (pid, None, int(r.get('power', 0)), int(r.get('ts', 0)), json.dumps(r, ensure_ascii=False))); n['rank'] += 1
        for code, v in (jl('xfer_data.json', {}) or {}).items():
            c.execute('INSERT OR IGNORE INTO xfer VALUES(?,?,?,?,?,?)', (code, v.get('id'), v.get('d'), v.get('exp', 0), v.get('n', ''), int(v.get('lv', 1)))); n['xf'] += 1
        for r in (jl('feedback_data.json', []) or []):
            c.execute('INSERT OR IGNORE INTO feedback(pid,name,cls,lv,cat,text,ts,reply) VALUES(?,?,?,?,?,?,?,?)',
                      (r.get('pid'), r.get('name'), r.get('cls'), r.get('lv'), r.get('cat'), r.get('text'), r.get('ts'), r.get('reply'))); n['fb'] += 1
        for pid, r in (jl('stats_data.json', {}) or {}).items():
            c.execute('INSERT OR IGNORE INTO stats VALUES(?,?)', (pid, json.dumps(r, ensure_ascii=False))); n['st'] += 1
        c.execute("INSERT OR REPLACE INTO meta VALUES('migrated',?)", (json.dumps(n),))
        c.execute('COMMIT')
    except Exception:
        c.execute('ROLLBACK')
        raise
    return n

# ---------------- 帳號、工作階段 ----------------
def auth(d):
    """name＋token → 帳號列；token 過期或撤銷回傳 None"""
    name, tok = (d.get('acc') if d.get('acc') is not None else d.get('name')), d.get('token')
    if not acc_ok_name(name) or not isinstance(tok, str) or not tok:
        return None
    c = db()
    r = c.execute('SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.acc_id WHERE s.token=? AND s.expires>? AND a.name=?', (tok, now_ms(), name)).fetchone()
    if r:
        c.execute('UPDATE sessions SET last=? WHERE token=?', (now_ms(), tok))
    return r
def new_session(c, acc_id, dev):
    tok = _sec.token_hex(24)
    c.execute('INSERT INTO sessions VALUES(?,?,?,?,?,?)', (tok, acc_id, clean(dev, 24), now_ms(), now_ms() + SESS_DAYS * 86400000, now_ms()))
    old = c.execute('SELECT token FROM sessions WHERE acc_id=? ORDER BY created DESC LIMIT -1 OFFSET 8', (acc_id,)).fetchall()
    for o in old:
        c.execute('DELETE FROM sessions WHERE token=?', (o['token'],))
    return tok
def pub(r):
    return {'id': r['id'], 'tag': r['tag'], 'name': r['disp'] or r['name'], 'lv': r['lv']}
def acc_by_id(c, i):
    return c.execute('SELECT * FROM accounts WHERE id=?', (i,)).fetchone()

# ---------------- 事件 ----------------
def emit(c, scope, kind, payload, from_id=None):
    c.execute('INSERT INTO events(scope,kind,from_id,payload,ts) VALUES(?,?,?,?,?)', (scope, kind, from_id, json.dumps(payload, ensure_ascii=False), now_ms()))
def wake():
    with EVC:
        EVC.notify_all()
def prune(c):
    lim = now_ms() - 7 * 86400000
    c.execute('DELETE FROM events WHERE ts<?', (lim,))
    c.execute("DELETE FROM messages WHERE ch='world' AND id < (SELECT COALESCE(MAX(id),0)-2000 FROM messages WHERE ch='world')")
    c.execute('DELETE FROM idem WHERE ts<?', (now_ms() - 2 * 86400000,))
    c.execute('DELETE FROM xfer WHERE exp<?', (time.time(),))                       # 過期轉移碼
    c.execute("DELETE FROM feedback WHERE ts<?", (now_ms() - 180 * 86400000,))
    for r in c.execute('SELECT pid, j FROM stats').fetchall():                       # 統計：180 天沒出現就刪
        try:
            dd = json.loads(r['j']).get('d') or []
            if dd and dd[-1] < day_add(tw_day(), -180):
                c.execute('DELETE FROM stats WHERE pid=?', (r['pid'],))
        except Exception:
            pass

# ---------------- 限流 ----------------
RL = {}
def limited(key, n, sec):
    t = time.time()
    with LOCK:
        h = [x for x in RL.get(key, []) if t - x < sec]
        if len(h) >= n:
            RL[key] = h
            return True
        h.append(t); RL[key] = h
        return False

# ---------------- 線上功能（在交易內執行，回傳 (code, obj)） ----------------
class Err(Exception):
    def __init__(self, code, msg):
        self.code, self.msg = code, msg
def need(cond, code, msg):
    if not cond:
        raise Err(code, msg)
def rel(c, a, b):
    r = c.execute('SELECT state FROM rel WHERE a=? AND b=?', (a, b)).fetchone()
    return r['state'] if r else None
def blocked_either(c, a, b):
    return rel(c, a, b) == 'block' or rel(c, b, a) == 'block'
def find_target(c, d):
    t = str(d.get('target') or '').strip().upper()
    m = re.search(r'([A-Z2-9]{5})$', t)
    r = c.execute('SELECT * FROM accounts WHERE tag=?', (m.group(1),)).fetchone() if m else None
    if not r and str(d.get('id', '')).isdigit():
        r = acc_by_id(c, int(d['id']))
    need(r, 404, 'no such player')
    return r
def my_guild(c, aid):
    return c.execute('SELECT * FROM gmembers WHERE acc_id=?', (aid,)).fetchone()

def f_chat_send(c, me, d):
    ch = d.get('ch', 'world')
    text = text_clean(d.get('text'), 200)
    need(text, 400, 'empty')
    need(not limited(('chat', me['id']), 5, 10), 429, 'too fast')
    if ch == 'world':
        scope = 'world'
    elif ch == 'guild':
        g = my_guild(c, me['id']); need(g, 403, 'no guild'); scope = 'g:%d' % g['gid']
    else:
        raise Err(400, 'bad channel')
    cur = c.execute('INSERT INTO messages(ch,from_id,text,ts) VALUES(?,?,?,?)', (scope if scope != 'world' else 'world', me['id'], text, now_ms()))
    emit(c, scope, 'chat', {'mid': cur.lastrowid, 'ch': ch, 'from': pub(me), 'text': text}, me['id'])
    return 200, {'ok': True, 'mid': cur.lastrowid}

def f_report(c, me, d):
    need(not limited(('rep', me['id']), 10, 3600), 429, 'too fast')
    mid = int(d.get('mid') or 0); m = c.execute('SELECT * FROM messages WHERE id=?', (mid,)).fetchone()
    need(m, 404, 'no message')
    c.execute('INSERT INTO reports(reporter,target,msg_id,reason,ts) VALUES(?,?,?,?,?)', (me['id'], m['from_id'], mid, text_clean(d.get('reason'), 100), now_ms()))
    return 200, {'ok': True}

def friends_of(c, aid):
    out = {'friends': [], 'in': [], 'out': [], 'blocked': []}
    for r in c.execute('SELECT r.b, r.state, a.* FROM rel r JOIN accounts a ON a.id=r.b WHERE r.a=?', (aid,)):
        k = {'ok': 'friends', 'req': 'out', 'block': 'blocked'}.get(r['state'])
        if k:
            out[k].append(pub(r))
    for r in c.execute("SELECT a.* FROM rel r JOIN accounts a ON a.id=r.a WHERE r.b=? AND r.state='req'", (aid,)):
        out['in'].append(pub(r))
    return out

def f_friend(c, me, d, act):
    if act == 'list':
        return 200, dict(friends_of(c, me['id']), me=pub(me))
    t = find_target(c, d); need(t['id'] != me['id'], 400, 'self')
    a, b = me['id'], t['id']
    if act == 'request':
        need(not limited(('freq', a), 20, 3600), 429, 'too fast')
        need(not blocked_either(c, a, b), 403, 'blocked')
        need(rel(c, a, b) != 'ok', 409, 'already friends')
        if rel(c, b, a) == 'req':          # 對方也申請過：直接成為好友
            act = 'accept'
        else:
            cnt = c.execute("SELECT COUNT(*) n FROM rel WHERE a=? AND state='ok'", (a,)).fetchone()['n']
            need(cnt < 100, 409, 'friend limit')
            c.execute("INSERT OR REPLACE INTO rel VALUES(?,?,'req',?)", (a, b, now_ms()))
            emit(c, 'a:%d' % b, 'friend_req', {'from': pub(me)}, a)
            return 200, {'ok': True, 'state': 'req'}
    if act == 'accept':
        need(rel(c, b, a) == 'req', 404, 'no request')
        need(not blocked_either(c, a, b), 403, 'blocked')
        for x in (a, b):
            cnt = c.execute("SELECT COUNT(*) n FROM rel WHERE a=? AND state='ok'", (x,)).fetchone()['n']
            need(cnt < 100, 409, 'friend limit')
        c.execute("INSERT OR REPLACE INTO rel VALUES(?,?,'ok',?)", (a, b, now_ms()))
        c.execute("INSERT OR REPLACE INTO rel VALUES(?,?,'ok',?)", (b, a, now_ms()))
        emit(c, 'a:%d' % b, 'friend_ok', {'from': pub(me)}, a)
        return 200, {'ok': True, 'state': 'ok'}
    if act == 'decline':
        need(rel(c, b, a) == 'req', 404, 'no request')
        c.execute('DELETE FROM rel WHERE a=? AND b=?', (b, a))
        return 200, {'ok': True}
    if act == 'remove':
        need(rel(c, a, b) in ('ok', 'req'), 404, 'not friends')
        c.execute("DELETE FROM rel WHERE ((a=? AND b=?) OR (a=? AND b=?)) AND state IN ('ok','req')", (a, b, b, a))
        emit(c, 'a:%d' % b, 'friend_rm', {'from': pub(me)}, a)
        return 200, {'ok': True}
    if act == 'block':
        c.execute("DELETE FROM rel WHERE a=? AND b=? AND state IN ('ok','req')", (b, a))
        c.execute("INSERT OR REPLACE INTO rel VALUES(?,?,'block',?)", (a, b, now_ms()))
        return 200, {'ok': True, 'state': 'block'}
    if act == 'unblock':
        need(rel(c, a, b) == 'block', 404, 'not blocked')
        c.execute('DELETE FROM rel WHERE a=? AND b=?', (a, b))
        return 200, {'ok': True}
    raise Err(404, 'unknown')

def f_dm(c, me, d, act):
    t = find_target(c, d); a, b = me['id'], t['id']
    if act == 'history':
        rows = c.execute("SELECT * FROM messages WHERE ch='dm' AND ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?)) ORDER BY id DESC LIMIT 50", (a, b, b, a)).fetchall()
        return 200, {'with': pub(t), 'msgs': [{'mid': r['id'], 'from': r['from_id'], 'text': r['text'], 'ts': r['ts']} for r in rows][::-1]}
    if act == 'send':
        need(not blocked_either(c, a, b), 403, 'blocked')
        need(rel(c, a, b) == 'ok', 403, 'not friends')
        text = text_clean(d.get('text'), 200); need(text, 400, 'empty')
        need(not limited(('dm', a), 5, 10), 429, 'too fast')
        cur = c.execute("INSERT INTO messages(ch,from_id,to_id,text,ts) VALUES('dm',?,?,?,?)", (a, b, text, now_ms()))
        p = {'mid': cur.lastrowid, 'from': pub(me), 'to': pub(t), 'text': text}
        emit(c, 'a:%d' % b, 'dm', p, a); emit(c, 'a:%d' % a, 'dm', p, a)
        return 200, {'ok': True, 'mid': cur.lastrowid}
    raise Err(404, 'unknown')

GMAX = 30
def ginfo(c, gid, me_id=None):
    g = c.execute('SELECT * FROM guilds WHERE id=?', (gid,)).fetchone()
    if not g:
        return None
    mem = [dict(pub(r), role=r['role']) for r in c.execute('SELECT m.role, a.* FROM gmembers m JOIN accounts a ON a.id=m.acc_id WHERE m.gid=? ORDER BY m.joined', (gid,))]
    o = {'id': g['id'], 'name': g['name'], 'notice': g['notice'] or '', 'members': mem, 'max': GMAX}
    me = next((m for m in mem if m['id'] == me_id), None)
    if me and me['role'] in ('leader', 'officer'):
        o['apps'] = [pub(r) for r in c.execute('SELECT a.* FROM gapps p JOIN accounts a ON a.id=p.acc_id WHERE p.gid=? ORDER BY p.ts', (gid,))]
    return o
def f_guild(c, me, d, act):
    aid = me['id']; mg = my_guild(c, aid)
    def role():
        return mg['role'] if mg else None
    def target_member():
        t = find_target(c, d); tm = my_guild(c, t['id'])
        need(tm and mg and tm['gid'] == mg['gid'], 404, 'not member'); return t, tm
    def gev(kind, p):
        emit(c, 'g:%d' % mg['gid'], kind, p, aid)
    if act == 'info':
        return 200, {'guild': ginfo(c, mg['gid'], aid) if mg else None, 'apps': [r['gid'] for r in c.execute('SELECT gid FROM gapps WHERE acc_id=?', (aid,))]}
    if act in ('list', 'search'):
        q = '%' + text_clean(d.get('q'), 16) + '%'
        rows = c.execute('SELECT g.id, g.name, COUNT(m.acc_id) n FROM guilds g LEFT JOIN gmembers m ON m.gid=g.id WHERE g.name LIKE ? GROUP BY g.id ORDER BY n DESC LIMIT 50', (q,)).fetchall()
        return 200, {'guilds': [{'id': r['id'], 'name': r['name'], 'n': r['n'], 'max': GMAX} for r in rows]}
    if act == 'create':
        need(not mg, 409, 'already in guild')
        need(me['lv'] >= 20, 403, 'need lv20')                         # 等級取自雲端存檔，只作門檻（非經濟用途）
        name = text_clean(d.get('gname'), 12); need(re.fullmatch(r'[A-Za-z0-9_一-鿿]{2,12}', name or ''), 400, 'bad name')
        need(not c.execute('SELECT 1 FROM guilds WHERE name=?', (name,)).fetchone(), 409, 'name taken')
        cur = c.execute('INSERT INTO guilds(name,leader,notice,created) VALUES(?,?,?,?)', (name, aid, '', now_ms()))
        c.execute("INSERT INTO gmembers VALUES(?,?,'leader',?)", (aid, cur.lastrowid, now_ms()))
        c.execute('DELETE FROM gapps WHERE acc_id=?', (aid,))
        return 200, {'ok': True, 'guild': ginfo(c, cur.lastrowid, aid)}
    if act == 'apply':
        need(not mg, 409, 'already in guild')
        gid = int(d.get('gid') or 0); need(c.execute('SELECT 1 FROM guilds WHERE id=?', (gid,)).fetchone(), 404, 'no guild')
        need(c.execute('SELECT COUNT(*) n FROM gapps WHERE acc_id=?', (aid,)).fetchone()['n'] < 5, 409, 'too many applications')
        c.execute('INSERT OR IGNORE INTO gapps VALUES(?,?,?)', (gid, aid, now_ms()))
        emit(c, 'g:%d' % gid, 'g_app', {'from': pub(me)}, aid)
        return 200, {'ok': True}
    if act == 'cancel':
        c.execute('DELETE FROM gapps WHERE acc_id=? AND gid=?', (aid, int(d.get('gid') or 0)))
        return 200, {'ok': True}
    need(mg, 403, 'no guild')
    gid = mg['gid']
    if act in ('approve', 'reject'):
        need(role() in ('leader', 'officer'), 403, 'no permission')
        t = find_target(c, d)
        need(c.execute('SELECT 1 FROM gapps WHERE gid=? AND acc_id=?', (gid, t['id'])).fetchone(), 404, 'no application')
        c.execute('DELETE FROM gapps WHERE gid=? AND acc_id=?', (gid, t['id']))
        if act == 'reject':
            emit(c, 'a:%d' % t['id'], 'g_reject', {'gid': gid}, aid)
            return 200, {'ok': True}
        need(not my_guild(c, t['id']), 409, 'already in guild')
        n = c.execute('SELECT COUNT(*) n FROM gmembers WHERE gid=?', (gid,)).fetchone()['n']; need(n < GMAX, 409, 'guild full')
        c.execute("INSERT INTO gmembers VALUES(?,?,'member',?)", (t['id'], gid, now_ms()))
        c.execute('DELETE FROM gapps WHERE acc_id=?', (t['id'],))
        emit(c, 'a:%d' % t['id'], 'g_join', {'gid': gid}, aid); gev('g_member', {'join': pub(t)})
        return 200, {'ok': True}
    if act == 'leave':
        if role() == 'leader':
            others = c.execute("SELECT acc_id, role FROM gmembers WHERE gid=? AND acc_id<>? ORDER BY CASE role WHEN 'officer' THEN 0 ELSE 1 END, joined", (gid, aid)).fetchall()
            need(not others, 409, 'transfer leadership first')            # 會長要先合法轉讓才能離開
            if not others:
                c.execute('DELETE FROM guilds WHERE id=?', (gid,))
                return 200, {'ok': True, 'disbanded': True}
        c.execute('DELETE FROM gmembers WHERE acc_id=?', (aid,))
        gev('g_member', {'leave': pub(me)})
        return 200, {'ok': True}
    if act == 'kick':
        t, tm = target_member(); need(t['id'] != aid, 400, 'self')
        need(role() == 'leader' or (role() == 'officer' and tm['role'] == 'member'), 403, 'no permission')
        c.execute('DELETE FROM gmembers WHERE acc_id=?', (t['id'],))
        emit(c, 'a:%d' % t['id'], 'g_kick', {'gid': gid}, aid); gev('g_member', {'kick': pub(t)})
        return 200, {'ok': True}
    if act in ('promote', 'demote'):
        need(role() == 'leader', 403, 'no permission'); t, tm = target_member(); need(t['id'] != aid, 400, 'self')
        c.execute('UPDATE gmembers SET role=? WHERE acc_id=?', ('officer' if act == 'promote' else 'member', t['id']))
        gev('g_member', {'role': pub(t)})
        return 200, {'ok': True}
    if act == 'transfer':
        need(role() == 'leader', 403, 'no permission'); t, tm = target_member(); need(t['id'] != aid, 400, 'self')
        c.execute("UPDATE gmembers SET role='officer' WHERE acc_id=?", (aid,))
        c.execute("UPDATE gmembers SET role='leader' WHERE acc_id=?", (t['id'],))
        c.execute('UPDATE guilds SET leader=? WHERE id=?', (t['id'], gid))
        gev('g_member', {'leader': pub(t)})
        return 200, {'ok': True}
    if act == 'disband':
        need(role() == 'leader', 403, 'no permission')
        need(not c.execute('SELECT 1 FROM gmembers WHERE gid=? AND acc_id<>?', (gid, aid)).fetchone(), 409, 'members remain')   # 沒有其他成員才能解散
        for r in c.execute('SELECT acc_id FROM gmembers WHERE gid=?', (gid,)).fetchall():
            emit(c, 'a:%d' % r['acc_id'], 'g_disband', {'gid': gid}, aid)
        c.execute('DELETE FROM guilds WHERE id=?', (gid,))
        return 200, {'ok': True}
    if act == 'notice':
        need(role() in ('leader', 'officer'), 403, 'no permission')
        c.execute('UPDATE guilds SET notice=? WHERE id=?', (text_clean(d.get('text'), 120), gid))
        gev('g_notice', {})
        return 200, {'ok': True}
    raise Err(404, 'unknown')

ONLINE = {'chat/send': ('chat', f_chat_send), 'report': ('chat', f_report)}
for a in ('list', 'request', 'accept', 'decline', 'remove', 'block', 'unblock'):
    ONLINE['friend/' + a] = ('friends', (lambda a: lambda c, me, d: f_friend(c, me, d, a))(a))
for a in ('send', 'history'):
    ONLINE['dm/' + a] = ('dm', (lambda a: lambda c, me, d: f_dm(c, me, d, a))(a))
for a in ('create', 'info', 'list', 'search', 'apply', 'cancel', 'approve', 'reject', 'leave', 'kick', 'promote', 'demote', 'transfer', 'disband', 'notice'):
    ONLINE['guild/' + a] = ('guild', (lambda a: lambda c, me, d: f_guild(c, me, d, a))(a))
READONLY = {'friend/list', 'dm/history', 'guild/info', 'guild/list', 'guild/search'}

def run_online(key, d):
    flag, fn = ONLINE[key]
    if not flags().get(flag):
        return 403, {'error': 'feature off'}
    me = auth(d)
    if not me:
        return 403, {'error': 'login required'}
    rid = d.get('rid')
    rid = str(rid)[:40] if rid else None
    try:
        with tx() as c:
            bh = hashlib.sha256(json.dumps({k: v for k, v in d.items() if k not in ('rid', 'token', 'name')}, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:24]
            if rid and key not in READONLY:                             # 冪等鍵綁定帳號＋API＋請求內容
                r = c.execute('SELECT code, resp, api, bh FROM idem WHERE acc_id=? AND rid=?', (me['id'], rid)).fetchone()
                if r:
                    if (r['api'] or key) != key or (r['bh'] or bh) != bh:
                        return 409, {'error': 'rid reused'}
                    return r['code'], dict(json.loads(r['resp']), replay=True)
            code, obj = fn(c, me, d)
            if rid and key not in READONLY:
                c.execute('INSERT INTO idem(acc_id,rid,code,resp,ts,api,bh) VALUES(?,?,?,?,?,?,?)', (me['id'], rid, code, json.dumps(obj, ensure_ascii=False), now_ms(), key, bh))
    except Err as e:
        return e.code, {'error': e.msg}
    except sqlite3.IntegrityError:
        return 409, {'error': 'conflict'}
    if key not in READONLY:
        wake()
    return code, obj

def poll(d):
    if not flags().get('poll'):
        return 403, {'error': 'feature off'}
    me = auth(d)
    if not me:
        return 403, {'error': 'login required'}
    try:
        since = max(0, int(d.get('since') or 0))
    except ValueError:
        since = 0
    wait = max(0, min(25, float(d.get('wait') or 0)))
    c = db()
    if d.get('init'):       # 第一次連線：回傳目前最新事件 id 與最近的世界聊天
        last = c.execute('SELECT COALESCE(MAX(id),0) m FROM events').fetchone()['m']
        hist = c.execute("SELECT m.*, a.tag, a.disp, a.name aname, a.lv, a.id aid FROM messages m JOIN accounts a ON a.id=m.from_id WHERE m.ch='world' ORDER BY m.id DESC LIMIT 30").fetchall()
        blk = {r['b'] for r in c.execute("SELECT b FROM rel WHERE a=? AND state='block'", (me['id'],))}
        msgs = [{'mid': r['id'], 'ch': 'world', 'from': {'id': r['aid'], 'tag': r['tag'], 'name': r['disp'] or r['aname'], 'lv': r['lv']}, 'text': r['text'], 'ts': r['ts']} for r in hist if r['aid'] not in blk][::-1]
        return 200, {'since': last, 'events': [], 'world': msgs, 'time': now_ms(), 'day': tw_day()}
    with LOCK:                                                          # 長輪詢連線上限：每帳號 2、全服 300
        n_me = POLLN.get(me['id'], 0)
        if wait > 0 and (n_me >= 2 or POLLN.get('*', 0) >= 300):
            return 429, {'error': 'too many connections'}
        POLLN[me['id']] = n_me + 1; POLLN['*'] = POLLN.get('*', 0) + 1
    try:
        return poll_wait(c, me, since, wait)
    finally:
        with LOCK:
            POLLN[me['id']] = POLLN.get(me['id'], 1) - 1; POLLN['*'] = POLLN.get('*', 1) - 1
            if POLLN[me['id']] <= 0:
                POLLN.pop(me['id'], None)
POLLN = {}
def poll_wait(c, me, since, wait):
    end = time.time() + wait
    while True:
        g = my_guild(c, me['id'])
        scopes = ['world', 'a:%d' % me['id']] + (['g:%d' % g['gid']] if g else [])
        rows = c.execute('SELECT * FROM events WHERE id>? AND scope IN (%s) ORDER BY id LIMIT 200' % ','.join('?' * len(scopes)), [since] + scopes).fetchall()
        if rows or time.time() >= end:
            break
        with EVC:
            EVC.wait(min(5, max(0.05, end - time.time())))
    blk = {r['b'] for r in c.execute("SELECT b FROM rel WHERE a=? AND state='block'", (me['id'],))}
    ev, last = [], since
    for r in rows:
        last = r['id']
        if r['kind'] == 'chat' and r['from_id'] in blk:
            continue
        ev.append({'id': r['id'], 'kind': r['kind'], 'p': json.loads(r['payload']), 'ts': r['ts']})
    if not rows:
        last = max(since, c.execute('SELECT COALESCE(MAX(id),0) m FROM events').fetchone()['m']) if since == 0 else since
    return 200, {'since': last, 'events': ev, 'time': now_ms()}

# ---------------- 既有功能的輔助 ----------------
GM_SESS, GM_TRY = {}, {}
FB_CATS = {'bug', 'idea', 'balance', 'art', 'other'}
XF_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
POWCAP = [[1, 377], [5, 490], [10, 605], [15, 747], [20, 923], [25, 1071], [30, 1333], [35, 1462], [40, 1648], [45, 1807], [50, 1989], [55, 2205], [60, 2346], [65, 2566], [70, 2678], [75, 2817], [80, 2974], [85, 3301], [90, 3311], [95, 3619], [100, 3712]]
def pow_cap(lv):
    lv = max(1, min(100, int(lv)))
    for (a, va), (b, vb) in zip(POWCAP, POWCAP[1:]):
        if a <= lv <= b:
            return (va + (vb - va) * (lv - a) / max(1, b - a)) * 1.3
    return POWCAP[-1][1] * 1.3
def gm_key():
    p = os.path.join(HERE, 'gm_key.txt')
    try:
        k = open(p, encoding='utf-8').read().strip()
        if k:
            return k
    except Exception:
        pass
    k = _sec.token_urlsafe(24)
    try:
        with open(p, 'w', encoding='utf-8') as f:
            f.write(k)
    except Exception:
        return ''
    return k
def fb_token():
    try:
        with open(os.path.join(HERE, 'fb_token.txt'), encoding='utf-8') as f:
            return f.read().strip()
    except Exception:
        return ''
def st_report():
    today = tw_day()
    days = [day_add(today, -i) for i in range(13, -1, -1)]
    rows = [json.loads(r['j']) for r in db().execute('SELECT j FROM stats')]
    out = {'today': today, 'total': len(rows), 'days': []}
    for dd in days:
        new = [r for r in rows if r.get('f') == dd]
        dau = sum(1 for r in rows if dd in r.get('d', []))
        def ret(n):
            t = day_add(dd, n)
            if t > today or not new:
                return None
            return round(100 * sum(1 for r in new if t in r.get('d', [])) / len(new))
        act = [r for r in rows if dd in r.get('d', [])]
        mins = round(sum((r.get('m') or {}).get(dd, 0) for r in act) / len(act)) if act else 0
        out['days'].append({'d': dd, 'new': len(new), 'dau': dau, 'd1': ret(1), 'd3': ret(3), 'd7': ret(7), 'min': mins})
    ch = {}
    for r in rows:
        k = str(min(99, int(r.get('ch', 0)))); ch[k] = ch.get(k, 0) + 1
    out['ch'] = ch
    gone = [r for r in rows if r.get('d') and r['d'][-1] <= day_add(today, -2)]
    lv = {}
    for r in gone:
        k = r.get('v') or '?'; lv[k] = lv.get(k, 0) + 1
    out['gone'] = len(gone); out['gone_view'] = dict(sorted(lv.items(), key=lambda x: -x[1])[:12])
    gl = {}
    for r in gone:
        k = str(int(r.get('lv', 1)) // 5 * 5); gl[k] = gl.get(k, 0) + 1
    out['gone_lv'] = gl
    out['ab'] = sorted((int(r.get('ab', 0)) for r in rows if r.get('ab')), reverse=True)[:20]
    return out

# ---------------- HTTP ----------------
class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.0'
    def cors(self):
        o = self.headers.get('Origin', '')
        if o in ORIGINS:
            self.send_header('Access-Control-Allow-Origin', o); self.send_header('Vary', 'Origin')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
    def reply(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code); self.cors()
        self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(b))); self.end_headers()
        try:
            self.wfile.write(b)
        except Exception:
            pass
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()
    def body(self, limit):
        ln = int(self.headers.get('Content-Length', '0'))
        if ln <= 0 or ln > limit:
            raise ValueError('bad size')
        d = json.loads(self.rfile.read(ln).decode('utf-8'))
        if not isinstance(d, dict):
            raise ValueError('bad json')
        return d
    def ip(self):
        """限流用的來源：IPv6 以 /64 網段計算，避免換位址繞過"""
        a = (self.headers.get('CF-Connecting-IP') or self.client_address[0] or '').strip()
        if ':' in a:
            try:
                import ipaddress
                return str(ipaddress.ip_network(a + '/64', strict=False).network_address) + '/64'
            except Exception:
                return a
        return a
    def log_message(self, *a):
        pass

    def do_GET(self):
        u = urlparse(self.path); q = parse_qs(u.query)
        try:
            if u.path == '/api/config':
                return self.reply(200, {'ok': True, 'ver': VER, 'time': now_ms(), 'day': tw_day(), 'flags': flags()})
            if u.path == '/api/top':
                if not flags().get('rank'):
                    return self.reply(200, [])
                n = max(1, min(300, int(q.get('n', ['50'])[0])))
                rows = [json.loads(r['row']) for r in db().execute('SELECT row FROM rank ORDER BY power DESC LIMIT ?', (n,))]
                return self.reply(200, rows)
            if u.path == '/api/fb':
                n = max(1, min(100, int(q.get('n', ['50'])[0])))
                rows = db().execute('SELECT name,cls,lv,cat,text,ts,reply FROM feedback ORDER BY id DESC LIMIT ?', (n,)).fetchall()
                return self.reply(200, [{k: r[k] for k in r.keys() if r[k] is not None} for r in rows])
            if u.path == '/api/ping':
                return self.reply(200, {'ok': True, 'players': db().execute('SELECT COUNT(*) n FROM accounts').fetchone()['n']})
        except ValueError:
            return self.reply(400, {'error': 'bad request'})
        self.reply(404, {'error': 'not found'})

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            if path.startswith('/api/acc/'):
                return self.reply(*self.acc(path[len('/api/acc/'):], self.body(800000)))
            if path == '/api/poll':
                return self.reply(*poll(self.body(2048)))
            k = path[len('/api/'):]
            if k in ONLINE:
                return self.reply(*run_online(k, self.body(4096)))
            fn = {'/api/xfer': self.xfer, '/api/xfer/get': self.xfer_get, '/api/fb': self.fb, '/api/ev': self.ev, '/api/stats': self.stats,
                  '/api/gm/login': self.gm, '/api/gm/check': self.gm, '/api/fb/reply': self.fb_reply, '/api/submit': self.submit}.get(path)
            if not fn:
                return self.reply(404, {'error': 'not found'})
            return self.reply(*fn(path))
        except Err as e:
            return self.reply(e.code, {'error': e.msg})
        except Exception:
            return self.reply(400, {'error': 'bad request'})

    def acc(self, act, d):
        name, now, ip = d.get('name'), time.time(), self.ip()
        if not acc_ok_name(name):
            return 400, {'error': 'bad name'}
        if act in ('register', 'login'):
            if limited(('acc', ip), 12, 600) or limited(('accn', name.lower()), 10, 600):   # 帳號＋來源雙重限流
                return 429, {'error': 'too many tries'}
            pw = d.get('pw')
            if not isinstance(pw, str) or not (6 <= len(pw) <= 64):
                return 400, {'error': 'bad password'}
            if act == 'register':
                if not acc_ok_data(d.get('data')):
                    return 400, {'error': 'bad data'}
                salt = _sec.token_hex(16); h = acc_hash(pw, salt)           # 雜湊在交易外計算，不卡住其他請求
                nm, lv = save_meta(d['data'])
                try:
                    with tx() as c:
                        if c.execute('SELECT 1 FROM accounts WHERE name=?', (name,)).fetchone():
                            return 409, {'error': 'exists'}
                        cur = c.execute('INSERT INTO accounts(name,salt,hash,data,ts,dev,created,tag,disp,lv) VALUES(?,?,?,?,?,?,?,?,?,?)',
                                        (name, salt, h, d['data'], now_ms(), clean(d.get('dev'), 24), now_ms(), new_tag(c), nm or name, lv or 1))
                        tok = new_session(c, cur.lastrowid, d.get('dev'))
                        ts = c.execute('SELECT ts FROM accounts WHERE id=?', (cur.lastrowid,)).fetchone()['ts']
                except sqlite3.IntegrityError:
                    return 409, {'error': 'exists'}
                return 200, {'token': tok, 'ts': ts}
            a = db().execute('SELECT * FROM accounts WHERE name=?', (name,)).fetchone()
            if not a:
                return 404, {'error': 'not found'}
            if not hmac.compare_digest(acc_hash(pw, a['salt']), a['hash']):
                return 403, {'error': 'wrong password'}
            with tx() as c:
                tok = new_session(c, a['id'], d.get('dev'))
            return 200, {'token': tok, 'ts': a['ts'], 'data': a['data'], 'dev': a['dev'] or ''}
        me = auth(d)
        if not me:
            if not db().execute('SELECT 1 FROM accounts WHERE name=?', (name,)).fetchone():
                return 404, {'error': 'not found'}
            return 403, {'error': 'bad token'}
        if act == 'load':
            if d.get('meta'):
                return 200, {'ts': me['ts'], 'dev': me['dev'] or ''}
            return 200, {'ts': me['ts'], 'data': me['data'], 'dev': me['dev'] or ''}
        if act == 'save':
            if not acc_ok_data(d.get('data')):
                return 400, {'error': 'bad data'}
            nm, lv = save_meta(d['data'])
            with tx() as c:
                cur = c.execute('SELECT ts FROM accounts WHERE id=?', (me['id'],)).fetchone()['ts']
                if not d.get('force') and int(d.get('base', 0)) != cur:
                    return 409, {'error': 'conflict', 'ts': cur, 'dev': me['dev'] or ''}
                ts = max(now_ms(), cur + 1)
                c.execute('UPDATE accounts SET data=?, ts=?, dev=?, disp=?, lv=? WHERE id=?', (d['data'], ts, clean(d.get('dev'), 24), nm or me['disp'], lv or me['lv'], me['id']))
            return 200, {'ts': ts}
        if act == 'logout':
            with tx() as c:
                c.execute('DELETE FROM sessions WHERE token=?', (d.get('token'),))
            return 200, {'ok': True}
        if act == 'sessions':
            rows = db().execute('SELECT token, dev, created, expires, last FROM sessions WHERE acc_id=? AND expires>? ORDER BY last DESC', (me['id'], now_ms())).fetchall()
            return 200, {'me': pub(me), 'sessions': [{'id': hashlib.sha256(r['token'].encode()).hexdigest()[:10], 'dev': r['dev'], 'created': r['created'], 'expires': r['expires'], 'last': r['last'], 'current': r['token'] == d.get('token')} for r in rows]}
        if act == 'revoke':
            with tx() as c:
                if d.get('others'):
                    n = c.execute('DELETE FROM sessions WHERE acc_id=? AND token<>?', (me['id'], d.get('token'))).rowcount
                else:
                    sid = str(d.get('sid', ''))
                    n = 0
                    for r in c.execute('SELECT token FROM sessions WHERE acc_id=?', (me['id'],)).fetchall():
                        if hashlib.sha256(r['token'].encode()).hexdigest()[:10] == sid:
                            n += c.execute('DELETE FROM sessions WHERE token=?', (r['token'],)).rowcount
            return 200, {'ok': True, 'revoked': n}
        return 404, {'error': 'unknown'}

    def xfer(self, path):
        d = self.body(800000); pid = str(d.get('id', '')); data = d.get('data')
        if not re.fullmatch(r'[a-z0-9]{4,16}', pid) or not acc_ok_data(data):
            return 400, {'error': 'bad data'}
        if d.get('acc') or d.get('token'):                              # 有帶帳號就必須是有效登入
            if not auth({'name': d.get('acc'), 'token': d.get('token')}):
                return 403, {'error': 'bad token'}
        if limited(('xf', pid), 1, 30) or limited(('xfip', self.ip()), 5, 3600):
            return 429, {'error': 'too fast'}
        now = time.time()
        with tx() as c:
            c.execute('DELETE FROM xfer WHERE pid=? OR exp<?', (pid, now))
            if c.execute('SELECT COUNT(*) n FROM xfer').fetchone()['n'] >= 5000:   # 全服容量上限
                return 503, {'error': 'busy'}
            while True:
                code = ''.join(_sec.choice(XF_CH) for _ in range(6))
                if not c.execute('SELECT 1 FROM xfer WHERE code=?', (code,)).fetchone():
                    break
            c.execute('INSERT INTO xfer VALUES(?,?,?,?,?,?)', (code, pid, data, now + 86400, clean(d.get('name'), 16), max(1, min(100, int(d.get('lv', 1))))))
        return 200, {'code': code, 'exp': int((now + 86400) * 1000)}
    def xfer_get(self, path):
        d = self.body(200); code = str(d.get('code', '')).upper().replace(' ', '')
        if not re.fullmatch(r'[A-Z0-9]{6}', code):
            return 400, {'error': 'bad code'}
        if limited(('xg', self.ip()), 10, 600) or limited(('xgall',), 300, 600):   # 單一來源＋全服（防分散猜碼）
            return 429, {'error': 'too many tries'}
        with tx() as c:
            v = c.execute('SELECT * FROM xfer WHERE code=? AND exp>?', (code, time.time())).fetchone()
            if not v:
                return 404, {'error': 'not found'}
            if not d.get('take'):                                       # 預覽只回名稱與等級，不給存檔內容
                return 200, {'name': v['n'] or '', 'lv': v['lv'], 'preview': True}
            n = c.execute('DELETE FROM xfer WHERE code=? AND exp>?', (code, time.time())).rowcount   # 原子單次使用
            if n != 1:
                return 404, {'error': 'not found'}
        return 200, {'data': v['data'], 'name': v['n'] or '', 'lv': v['lv']}
    def fb(self, path):
        d = self.body(4096); pid = str(d.get('id', ''))
        if not re.fullmatch(r'[a-z0-9]{4,16}', pid):
            return 400, {'error': 'bad id'}
        text = re.sub(r'[\x00-\x09\x0b-\x1f<>`]', '', str(d.get('text') or '')).strip()[:300]
        if len(text) < 4:
            return 400, {'error': 'too short'}
        if limited(('fb', pid), 1, 60) or limited(('fbip', self.ip()), 5, 3600) or limited(('fball',), 200, 3600):
            return 429, {'error': 'too fast'}
        cat = str(d.get('cat', 'other'))
        with tx() as c:
            ts = now_ms()
            while c.execute('SELECT 1 FROM feedback WHERE ts=?', (ts,)).fetchone():
                ts += 1
            c.execute('INSERT INTO feedback(pid,name,cls,lv,cat,text,ts) VALUES(?,?,?,?,?,?,?)', (pid, clean(d.get('name'), 16) or '冒險者', clean(d.get('cls'), 10), max(1, min(100, int(d.get('lv', 1)))), cat if cat in FB_CATS else 'other', text, ts))
            c.execute('DELETE FROM feedback WHERE id < (SELECT COALESCE(MAX(id),0)-1000 FROM feedback) OR ts<?', (now_ms() - 180 * 86400000,))   # 最多 1000 筆、保留 180 天
        return 200, {'ok': True}
    def fb_reply(self, path):
        d = self.body(4096); tok = fb_token()
        if not tok or not hmac.compare_digest(str(d.get('token', '')), tok):
            return 403, {'error': 'forbidden'}
        with tx() as c:
            c.execute('UPDATE feedback SET reply=? WHERE ts=?', (clean(d.get('reply'), 300), int(d.get('ts', 0))))
        return 200, {'ok': True}
    def ev(self, path):
        d = self.body(1024); pid = str(d.get('id', ''))
        if not re.fullmatch(r'[a-z0-9]{4,16}', pid):
            return 400, {'error': 'bad id'}
        if limited(('ev', pid), 1, 30) or limited(('evip', self.ip()), 120, 3600):
            return 200, {'ok': True}
        day = tw_day()
        with tx() as c:
            row = c.execute('SELECT j FROM stats WHERE pid=?', (pid,)).fetchone()
            if not row and c.execute('SELECT COUNT(*) n FROM stats').fetchone()['n'] >= 50000:
                return 200, {'ok': True}
            r = json.loads(row['j']) if row else {'f': day, 'd': [], 'm': {}}
            if day not in r['d']:
                r['d'] = (r['d'] + [day])[-90:]
            m = r.setdefault('m', {}); m[day] = min(1440, m.get(day, 0) + max(0, min(5, int(d.get('min', 0)))))
            for k in list(m.keys()):
                if k not in r['d']:
                    m.pop(k, None)
            r['ch'] = max(int(r.get('ch', 0)), max(0, min(99, int(d.get('ch', 0)))))
            r['lv'] = max(1, min(100, int(d.get('lv', 1))))
            r['ab'] = max(int(r.get('ab', 0)), max(0, min(9999, int(d.get('ab', 0)))))
            r['v'] = clean(d.get('view'), 24)
            c.execute('INSERT OR REPLACE INTO stats VALUES(?,?)', (pid, json.dumps(r, ensure_ascii=False)))
        return 200, {'ok': True}
    def stats(self, path):
        d = self.body(1024); tok = fb_token()
        if not tok or not hmac.compare_digest(str(d.get('token', '')), tok):
            return 403, {'error': 'forbidden'}
        return 200, st_report()
    def gm(self, path):
        d = self.body(512); now = time.time()
        for k in [k for k, t in GM_SESS.items() if t < now]:
            GM_SESS.pop(k, None)
        if path == '/api/gm/check':
            ok = str(d.get('sess', '')) in GM_SESS
            return (200 if ok else 403), {'gm': ok}
        if limited(('gm', self.ip()), 10, 600):
            return 429, {'error': 'too many tries'}
        key = gm_key()
        if not key or not hmac.compare_digest(str(d.get('key', '')), key):
            return 403, {'gm': False}
        sess = _sec.token_urlsafe(24); GM_SESS[sess] = now + 8 * 3600
        return 200, {'gm': True, 'sess': sess, 'exp': int((now + 8 * 3600) * 1000)}
    def submit(self, path):
        """競爭排行榜：可信結算完成前預設關閉（功能開關 rank）"""
        d = self.body(4096)
        if not flags().get('rank'):
            return 403, {'error': 'feature off'}
        a = auth(d)
        if not a:
            return 403, {'error': 'login required'}
        nm, lv = save_meta(a['data'] or '')
        if not nm:
            return 400, {'error': 'bad save'}
        if int(d.get('power', 0) or 0) > pow_cap(lv):
            return 403, {'error': 'power out of range'}
        pid = 'a' + hashlib.sha256(a['name'].lower().encode('utf-8')).hexdigest()[:12]
        if limited(('sub', pid), 1, 20):
            return 429, {'error': 'too fast'}
        row = {'id': pid, 'acc': 1, 'name': clean(nm, 16) or '冒險者', 'cls': clean(d.get('cls'), 10), 'lv': lv,
               'power': max(0, min(999999, int(d.get('power', 0)))), 'ts': now_ms()}
        hk = str(d.get('hk', ''))
        if re.fullmatch(r'class_[a-z]{3,12}_[mf]', hk):
            row['hk'] = hk
        eq = d.get('eq')
        if isinstance(eq, list) and len(eq) <= 8:
            row['eq'] = [[str(e[0])] + [max(-1, min(99, int(v))) for v in e[1:5]] if isinstance(e, list) and len(e) >= 3 and re.fullmatch(r'[a-z0-9_]{1,24}', str(e[0])) else None for e in eq]
        ex = d.get('ex')
        if isinstance(ex, dict):
            row['ex'] = {k: max(0, min(9999999, int(ex[k]))) for k in ('ch', 'kills', 'enh', 'nm', 'boss', 'ab', 'abw') if k in ex and str(ex[k]).lstrip('-').isdigit()}
        st = d.get('st')
        if isinstance(st, list) and len(st) <= 8:
            row['st'] = [max(0, min(9999999, int(v))) for v in st]
        with tx() as c:
            c.execute('DELETE FROM rank WHERE pid<>? AND ts<?', (pid, now_ms() - 45 * 86400000))
            c.execute('INSERT OR REPLACE INTO rank VALUES(?,?,?,?,?)', (pid, a['id'], row['power'], row['ts'], json.dumps(row, ensure_ascii=False)))
            rank = c.execute('SELECT COUNT(*)+1 n FROM rank WHERE power>?', (row['power'],)).fetchone()['n']
            total = c.execute('SELECT COUNT(*) n FROM rank').fetchone()['n']
        return 200, {'rank': rank, 'total': total}

# ---------------- 備份 ----------------
def backup_now(dest=None):
    bdir = os.path.join(HERE, 'backups'); os.makedirs(bdir, exist_ok=True)
    dest = dest or os.path.join(bdir, time.strftime('%Y%m%d') + '.db')
    tmp = dest + '.tmp'
    if os.path.exists(tmp):
        os.remove(tmp)
    out = sqlite3.connect(tmp)
    with out:
        db().backup(out)
    out.close(); os.replace(tmp, dest)
    old = sorted(f for f in os.listdir(bdir) if re.fullmatch(r'\d{8}\.db', f))
    for f in old[:-14]:
        os.remove(os.path.join(bdir, f))
    return dest
def backup_loop():
    while True:
        try:
            name = os.path.join(HERE, 'backups', time.strftime('%Y%m%d') + '.db')
            if not os.path.exists(name):
                backup_now(name)
            with tx() as c:
                prune(c)
        except Exception:
            pass
        time.sleep(3600)

if __name__ == '__main__':
    init_db()
    print(f'rank server on 127.0.0.1:{PORT}  db={DBP}', flush=True)
    threading.Thread(target=backup_loop, daemon=True).start()
    ThreadingHTTPServer.daemon_threads = True
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
