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
GET|POST /api/acct/cos   {owned, sel}            帳號外觀（GET 用標頭 X-Acc／Authorization: Bearer；POST 用 name＋token）
POST /api/acct/cos/sel {cid|null}                切換外觀（必須已持有）；發放只能用伺服器工具 tools/db_admin.py cos-grant，沒有發放 API
POST /api/acct/titles (GET 亦可)                 帳號永久稱號收藏 {owned:[tid], show}
POST /api/acct/title/show {tid|null}              顯示稱號（必須已擁有）；排行榜 /api/top 與聊天訊息帶 ttl
POST /api/market/search|mine|sell|cancel|buy|pending|claim|log|hist   v24（v24.6：hist 價格歷史、每日上架上限） 冒險者交易所（託管＋待領取；search／sell／buy 受 flags.market 控制）
所有會改資料的線上 API 支援 rid（冪等鍵）：同一帳號重送同一 rid 只執行一次並回傳原結果。
"""
import json, os, re, sys, threading, time, sqlite3, hashlib, hmac, base64
import secrets as _sec, ipaddress
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

HERE = os.path.dirname(os.path.abspath(__file__))
DBP = os.environ.get('RANK_DB') or os.path.join(HERE, 'game.db')
PORT = int(os.environ.get('RANK_PORT', '8787'))
ORIGINS = {'https://as20394569.github.io', 'http://localhost:8765', 'http://127.0.0.1:8765'}
VER = 'online-2'
LISTEN = '127.0.0.1'                                              # security1：只聽本機，對外一律經 cloudflared 通道（不提供環境變數改成 0.0.0.0）
TRUSTED_PROXIES = {'127.0.0.1', '::1'}                            # 只信任本機代理送來的 CF-Connecting-IP
SESS_DAYS = 30
LOCK = threading.Lock()          # 只保護記憶體中的限流表
EVC = threading.Condition()      # 長輪詢喚醒
DEFAULT_FLAGS = {'chat': True, 'friends': True, 'dm': True, 'guild': True, 'poll': True,
                 'auth': False, 'daily': False, 'guildfee': False,    # 第二階段：重播一致性未通過驗收，預設關閉（測試時以 flags.json 開啟）
                 'market': False, 'rank': False,                      # 交易所、競爭排行榜：安全驗收通過前不開放
                 'worldboss': False,                                  # 世界首領：尚未實作可信結算
                 'play': False,                                       # 伺服器權威探索（authoritative1）：驗收前關閉
                 'maintenance': False}                                # 維修期間阻擋資產變更，不重置或切回舊帳號存檔

def maintenance_blocks(path):
    """Mutation boundary, checked before body parsing, authentication or DB work."""
    if path in ('/api/char/create', '/api/char/sync', '/api/char/ticket',
                '/api/play/start', '/api/play/step', '/api/acc/save',
                '/api/xfer', '/api/xfer/get', '/api/submit',
                '/api/acct/cos/sel', '/api/acct/title/show'):
        return True
    if path.startswith(('/api/market/', '/api/mail/', '/api/daily/', '/api/coop/', '/api/field/', '/api/party/')):   # 3.0.3：共鬥房間、野外動態／喊話、組隊候選也在維修時關閉
        # Some read-like market calls expire listings and enqueue returns.
        return True
    if path.startswith('/api/guild/') and path not in ('/api/guild/info', '/api/guild/list'):
        return True
    return False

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
    c.executescript(SCHEMA2)
    c.executescript(SCHEMA3)
    c.executescript(SCHEMA4)                                            # v24 交易所：只新增表／索引／觸發器，不動既有資料
    with tx() as c2:
        market_legacy_migrate(c2)                                       # 舊交易所殘留的 open 掛單退回賣家信箱（可重複執行）
        items_repair(c2)                                                # v24.1.1：待領箱／倉庫裝備接回永久追蹤識別（可重複執行）
        # Legacy owned gems remain player assets. Destructive cleanup requires an
        # explicitly approved admin migration; startup must never purge them.
    cols = {r['name'] for r in c.execute('PRAGMA table_info(chars)')}
    for col in ('sess_ts',):
        if col not in cols:
            c.execute('ALTER TABLE chars ADD COLUMN %s INTEGER' % col)
    if 'sess' not in cols:
        c.execute('ALTER TABLE chars ADD COLUMN sess TEXT')                # 單一操作工作階段（分頁／裝置）
    for col in ('tbud', 'tbT', 'tick_ep', 'tick_ver'):                # security1：戰鬥時間預算；探索票券（開局即登記）
        if col not in cols:
            c.execute('ALTER TABLE chars ADD COLUMN %s INTEGER' % col)
    pcols = {r['name'] for r in c.execute('PRAGMA table_info(play_runs)')}   # authoritative1：play_runs 舊庫補欄位
    for col in ('ver0 INTEGER', 'S0 TEXT', 'ui0 TEXT', 'rng0 TEXT', 'seed0 TEXT', 'tseq0 INTEGER', 'lastT0 INTEGER', 'log TEXT', 'tm TEXT',
                'k INTEGER', 'last TEXT', 'vt INTEGER', 'started INTEGER', 'updated INTEGER', 'rkey TEXT', 'rules_version TEXT'):
        if col.split()[0] not in pcols:
            c.execute('ALTER TABLE play_runs ADD COLUMN ' + col)
    if 'tgt' not in {r['name'] for r in c.execute('PRAGMA table_info(coop_rooms)')}:   # 3.0.2 共鬥目標：'' = 大區首領；'地點|格位' = 地圖上的精英／稀有／首領（只新增欄位）
        c.execute("ALTER TABLE coop_rooms ADD COLUMN tgt TEXT NOT NULL DEFAULT ''")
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
        if len(RL) > 50000:                                       # security1：清掉過期的鍵，限流表不會無限成長
            for k2 in [k2 for k2, v2 in RL.items() if not v2 or t - v2[-1] > 3600]:
                RL.pop(k2, None)
        return False

# ---------------- 線上功能（在交易內執行，回傳 (code, obj)） ----------------
class Err(Exception):
    def __init__(self, code, msg, extra=None):
        self.code, self.msg, self.extra = code, msg, extra
def need(cond, code, msg, extra=None):
    if not cond:
        raise Err(code, msg, extra)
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
    emit(c, scope, 'chat', {'mid': cur.lastrowid, 'ch': ch, 'from': dict(pubx(c, me), ttl=title_shown(c, me['id'])), 'text': text}, me['id'])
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
    pm = prof_map(c, [f['id'] for L in out.values() for f in L])          # 3.2.17：頭像、外框、角色等級
    for L in out.values():
        for f in L:
            p = pm.get(f['id'], {}); f.update(p)
            if 'clv' in p: f['lv'] = p['clv']
    return out

def f_friend(c, me, d, act):
    if act == 'list':
        return 200, dict(friends_of(c, me['id']), me=pubx(c, me))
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
    try:   # 3.0.4 每週貢獻：從成員正式存檔（伺服器重播結果）加總本週點數，只供顯示
        wk = (now_ms() + 8 * 3600000 - 4 * 86400000) // 604800000; tot = 0
        for r in c.execute('SELECT c.S FROM gmembers m JOIN chars c ON c.acc_id=m.acc_id WHERE m.gid=?', (gid,)):
            gw = (json.loads(r['S'] or '{}') or {}).get('gw37') or {}
            if isinstance(gw, dict) and gw.get('w') == wk:
                tot += max(0, min(100000, int(gw.get('p') or 0)))
        o['gw'] = tot
    except Exception:
        pass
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
        name = text_clean(d.get('gname'), 12); need(re.fullmatch(r'[A-Za-z0-9_一-鿿]{2,12}', name or ''), 400, 'bad name')
        need(not c.execute('SELECT 1 FROM guilds WHERE name=?', (name,)).fetchone(), 409, 'name taken')
        st = None
        if flags().get('auth'):                                        # 線上權威角色：等級以伺服器角色為準，並收建立費用
            ch = char_row(c, aid); need(ch, 403, 'no character'); need(ch['lv'] >= 20, 403, 'need lv20')
            if flags().get('guildfee'):
                def fee(S):
                    need(int(S.get('gold') or 0) >= GFEE, 409, 'not enough gold'); S['gold'] = int(S['gold']) - GFEE
                st = char_mutate(c, aid, d.get('base'), fee, 'guild_fee', 'guild %s' % name)
        else:
            need(me['lv'] >= 20, 403, 'need lv20')                     # 舊模式：等級取自雲端存檔，只作門檻
        cur = c.execute('INSERT INTO guilds(name,leader,notice,created) VALUES(?,?,?,?)', (name, aid, '', now_ms()))
        c.execute("INSERT INTO gmembers VALUES(?,?,'leader',?)", (aid, cur.lastrowid, now_ms()))
        c.execute('DELETE FROM gapps WHERE acc_id=?', (aid,))
        return 200, {'ok': True, 'guild': ginfo(c, cur.lastrowid, aid), 'char': st}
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
        return e.code, dict(e.extra or {}, error=e.msg)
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
        tt = titles_shown_map(c, {r['aid'] for r in hist}); pm = prof_map(c, {r['aid'] for r in hist})
        msgs = [{'mid': r['id'], 'ch': 'world', 'from': dict({'id': r['aid'], 'tag': r['tag'], 'name': r['disp'] or r['aname'], 'lv': r['lv'], 'ttl': tt.get(r['aid'])}, **{k: v for k, v in pm.get(r['aid'], {}).items() if k != 'clv'}, **({'lv': pm[r['aid']]['clv']} if 'clv' in pm.get(r['aid'], {}) else {})), 'text': r['text'], 'ts': r['ts']} for r in hist if r['aid'] not in blk][::-1]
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
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Acc')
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
        """只有直接連線端是受信任代理（本機 cloudflared）時才採用 CF-Connecting-IP，且必須是合法 IP；IPv6 以 /64 網段計算，避免換位址繞過"""
        peer = self.client_address[0]
        a = peer
        if peer in TRUSTED_PROXIES:
            h = (self.headers.get('CF-Connecting-IP') or '').strip()
            try:
                a = str(ipaddress.ip_address(h))
            except ValueError:
                a = peer
        if ':' in a:
            try:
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
                return self.reply(200, {'ok': True, 'ver': VER, 'time': now_ms(), 'day': tw_day(), 'flags': flags(), 'gv': SIM.ver, 'sim': SIM.ok,
                                        'fee': {'guild': GFEE, 'market': MK_TAX, 'list': MK_MAX, 'days': MK_HOURS // 24},
                                        'market': {'lv': MK_LV, 'max': MK_MAX, 'day': MK_DAY, 'hours': MK_HOURS, 'listFee': MK_FEE, 'tax': MK_TAX, 'minTotal': MK_MIN_TOTAL, 'maxQty': MK_MAX_QTY,
                                                   'maxUnit': MK_MAX_UNIT, 'maxTotal': MK_MAX_TOTAL, 'page': MK_PAGE, 'bag': MK_BAG},
                                        'gcid': google_cid() or None})
            if u.path == '/api/top':
                if not flags().get('rank'):
                    return self.reply(200, [])
                if flags().get('auth'):                                # 只列伺服器權威角色（戰力由伺服器重播程式計算）
                    return self.reply(200, top_auth(max(1, min(300, int(q.get('n', ['50'])[0])))))
                n = max(1, min(300, int(q.get('n', ['50'])[0])))
                rs_ = db().execute('SELECT acc_id, row FROM rank ORDER BY power DESC LIMIT ?', (n,)).fetchall()
                cos = cos_sel_map(db(), [r['acc_id'] for r in rs_])
                tt = titles_shown_map(db(), [r['acc_id'] for r in rs_])
                rows = []
                for r in rs_:
                    o = json.loads(r['row'])
                    o['ttl'] = tt.get(r['acc_id'])
                    if r['acc_id'] in cos:
                        o['cos'] = cos[r['acc_id']]
                    rows.append(o)
                return self.reply(200, rows)
            if u.path == '/api/fb':
                n = max(1, min(100, int(q.get('n', ['50'])[0])))
                rows = db().execute('SELECT name,cls,lv,cat,text,ts,reply FROM feedback ORDER BY id DESC LIMIT ?', (n,)).fetchall()
                return self.reply(200, [{k: r[k] for k in r.keys() if r[k] is not None} for r in rows])
            if u.path == '/api/acct/cos':
                h = self.headers.get('Authorization', '')
                return self.reply(*acct_cos({'name': self.headers.get('X-Acc', ''), 'token': h[7:] if h.startswith('Bearer ') else ''}, 'get'))
            if u.path == '/api/acct/titles':                          # 帳號稱號（GET 也接受 name/token 查詢參數；客戶端用 POST，token 不進網址）
                try:
                    return self.reply(*acct_titles_get({'name': q.get('name', [''])[0], 'token': q.get('token', [''])[0]}))
                except Err as e:
                    return self.reply(e.code, {'error': e.msg})
            if u.path == '/api/ping':
                return self.reply(200, {'ok': True, 'players': db().execute('SELECT COUNT(*) n FROM accounts').fetchone()['n']})
        except ValueError:
            return self.reply(400, {'error': 'bad request'})
        self.reply(404, {'error': 'not found'})

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            if flags().get('maintenance') and maintenance_blocks(path):
                return self.reply(503, {'error': 'maintenance', 'maintenance': True})
            if path.startswith('/api/acc/'):
                return self.reply(*self.acc(path[len('/api/acc/'):], self.body(800000)))
            if path == '/api/poll':
                return self.reply(*poll(self.body(2048)))
            if path in ('/api/acct/cos', '/api/acct/cos/sel'):
                return self.reply(*acct_cos(self.body(2048), 'get' if path == '/api/acct/cos' else 'sel'))
            if path == '/api/acct/titles':
                return self.reply(*acct_titles_get(self.body(2048)))
            if path == '/api/acct/title/show':
                return self.reply(*acct_title_show(self.body(2048)))
            k = path[len('/api/'):]
            if k in ONLINE:
                return self.reply(*run_online(k, self.body(4096)))
            if k in ECON:
                return self.reply(*run_econ(k, self.body(8192)))
            if k in ('play/start', 'play/step', 'play/state'):
                d = self.body(65536)
                return self.reply(*{'play/start': play_start, 'play/step': play_step, 'play/state': play_state}[k](d))
            if k in ('char/state', 'char/create', 'char/sync', 'char/mismatch', 'char/ticket'):
                ln = int(self.headers.get('Content-Length', '0'))
                d = self.body(LOG_MAX)
                return self.reply(*{'char/state': lambda: char_get(d), 'char/create': lambda: char_create(d), 'char/sync': lambda: char_sync(d, ln), 'char/mismatch': lambda: char_mismatch(d), 'char/ticket': lambda: char_ticket(d)}[k]())
            fn = {'/api/xfer': self.xfer, '/api/xfer/get': self.xfer_get, '/api/fb': self.fb, '/api/ev': self.ev, '/api/stats': self.stats,
                  '/api/gm/login': self.gm, '/api/gm/check': self.gm, '/api/fb/reply': self.fb_reply, '/api/submit': self.submit}.get(path)
            if not fn:
                return self.reply(404, {'error': 'not found'})
            return self.reply(*fn(path))
        except Err as e:
            return self.reply(e.code, dict(e.extra or {}, error=e.msg))
        except Exception:
            return self.reply(400, {'error': 'bad request'})

    def acc(self, act, d):
        name, now, ip = d.get('name'), time.time(), self.ip()
        if act == 'google':
            return acc_google(d, ip)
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
            if db().execute("SELECT 1 FROM meta WHERE k='reset_epoch'").fetchone():   # 進度重置後不再接受舊式帳號存檔上傳（避免帶回舊進度）
                return 403, {'error': 'save disabled'}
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
        if not flags().get('rank') or flags().get('auth'):           # 線上權威模式：不接受客戶端上傳的戰力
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

# ================= 線上第二階段：伺服器權威角色、經濟、交易所 =================
# 角色資料只存在伺服器。客戶端送「操作紀錄」（點擊、戰鬥時間步、計時器），伺服器用同一份遊戲程式（Node＋jsdom，tools/sim_worker.js）
# 以伺服器發的亂數種子重播，得到正式結果；客戶端算出的數字只用來顯示，不一致時以伺服器為準。
import subprocess, queue, shutil, urllib.request
GAME_DIR = os.environ.get('RANK_GAME_DIR') or os.path.join(HERE, 'game')
RAW = os.environ.get('RANK_RAW') or 'https://raw.githubusercontent.com/as20394569/TEXT_RPG/main/'
NODE = os.environ.get('RANK_NODE') or shutil.which('node') or r'C:\Program Files\nodejs\node.exe'
NWORK = int(os.environ.get('RANK_WORKERS', '2'))
GFEE = 3000                      # 公會建立費用（金幣）
LOG_MAX, ENT_MAX = 2_000_000, 80_000
SCHEMA2 = """
CREATE TABLE IF NOT EXISTS chars(acc_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, S TEXT NOT NULL, ui TEXT, rng TEXT, tseq INTEGER,
  ver INTEGER NOT NULL, ep INTEGER NOT NULL, seeds TEXT, lastT INTEGER, srvT INTEGER, lv INTEGER, gold INTEGER, power INTEGER, name TEXT, cls TEXT,
  rankrow TEXT, gv TEXT, created INTEGER, updated INTEGER);
CREATE INDEX IF NOT EXISTS ix_chars_pow ON chars(power);
CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY, acc_id INTEGER, ver INTEGER, kind TEXT, delta INTEGER, gold INTEGER, ref TEXT, ts INTEGER);
CREATE INDEX IF NOT EXISTS ix_ledger_acc ON ledger(acc_id, id);
CREATE TABLE IF NOT EXISTS items(gid TEXT PRIMARY KEY, acc_id INTEGER, u INTEGER, code TEXT, r INTEGER, lv INTEGER, state TEXT, bind INTEGER DEFAULT 0, created INTEGER, updated INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS ix_items_au ON items(acc_id, u) WHERE state IN ('own','market');
CREATE TABLE IF NOT EXISTS item_log(id INTEGER PRIMARY KEY, gid TEXT, from_acc INTEGER, to_acc INTEGER, action TEXT, ver INTEGER, ts INTEGER);
CREATE TABLE IF NOT EXISTS market(id INTEGER PRIMARY KEY, seller INTEGER, gid TEXT UNIQUE, item TEXT, code TEXT, r INTEGER, lv INTEGER, price INTEGER, state TEXT, buyer INTEGER, created INTEGER, expires INTEGER, closed INTEGER);
CREATE INDEX IF NOT EXISTS ix_market_open ON market(state, expires);
CREATE TABLE IF NOT EXISTS mail(id INTEGER PRIMARY KEY, acc_id INTEGER, kind TEXT, gold INTEGER DEFAULT 0, item TEXT, gid TEXT, note TEXT, state TEXT, created INTEGER, claimed INTEGER);
CREATE INDEX IF NOT EXISTS ix_mail_acc ON mail(acc_id, state);
CREATE TABLE IF NOT EXISTS daily(acc_id INTEGER, day TEXT, gold INTEGER, streak INTEGER, ts INTEGER, PRIMARY KEY(acc_id, day));
CREATE TABLE IF NOT EXISTS settle(day TEXT PRIMARY KEY, ts INTEGER, stats TEXT);
CREATE TABLE IF NOT EXISTS legacy(acc_id INTEGER PRIMARY KEY, data TEXT, lv INTEGER, name TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS batches(acc_id INTEGER, bid TEXT, ver INTEGER, ts INTEGER, PRIMARY KEY(acc_id, bid));
CREATE TABLE IF NOT EXISTS google_accounts(sub TEXT PRIMARY KEY, acc_id INTEGER UNIQUE, email TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS mismatch(id INTEGER PRIMARY KEY, acc_id INTEGER, ver INTEGER, diff TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS play_runs(acc_id INTEGER PRIMARY KEY, run TEXT NOT NULL, ver0 INTEGER, S0 TEXT, ui0 TEXT, rng0 TEXT, seed0 TEXT, tseq0 INTEGER, lastT0 INTEGER,
  log TEXT, tm TEXT, k INTEGER, last TEXT, vt INTEGER, started INTEGER, updated INTEGER, rkey TEXT, rules_version TEXT);
CREATE TABLE IF NOT EXISTS play_done(acc_id INTEGER PRIMARY KEY, run TEXT, k INTEGER, resp TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS acct_cos(acc_id INTEGER, cid TEXT, ts INTEGER, PRIMARY KEY(acc_id,cid));
CREATE TABLE IF NOT EXISTS acct_cos_sel(acc_id INTEGER PRIMARY KEY, cid TEXT);
"""
# 帳號永久稱號收藏：角色重置（刪除 chars）後仍保留。只由伺服器寫入：
#   一般稱號＝伺服器重播得到的正式角色資料 S.ach（char_store 時同步）；紀念稱號（source=server）只由伺服器工具發放。
SCHEMA3 = """
CREATE TABLE IF NOT EXISTS acct_titles(acc_id INTEGER, tid TEXT, ts INTEGER, PRIMARY KEY(acc_id,tid));
CREATE TABLE IF NOT EXISTS acct_show(acc_id INTEGER PRIMARY KEY, tid TEXT);
"""
TID_RE = re.compile(r'[A-Za-z][A-Za-z0-9_]{0,23}')
def _title_spec():
    """tools/titles_spec.json：source=ach 的才可由角色資料發放；source=server 只能由伺服器工具發放。檔案不在時：除了紀念稱號以外的合法 id 都可由角色資料發放"""
    ach, srv = None, {'pioneer'}
    try:
        with open(os.path.join(HERE, 'titles_spec.json'), encoding='utf-8') as f:
            L = json.load(f)['titles']
        ach = {t['id'] for t in L if t.get('source') == 'ach'}
        srv |= {t['id'] for t in L if t.get('source') != 'ach'}
        ach -= srv
    except Exception:
        pass
    return ach, srv
TITLE_ACH, TITLE_SRV = _title_spec()
def title_ok_ach(t):
    return isinstance(t, str) and bool(TID_RE.fullmatch(t)) and t not in TITLE_SRV and (TITLE_ACH is None or t in TITLE_ACH or bool(re.fullmatch(r'nmz\d{1,2}', t)))   # nmz*＝惡夢征服稱號（V7.7 新增，舊 spec 檔沒有也可發放）
def titles_from_S(c, aid, S):
    """正式角色資料的成就 → 帳號稱號（INSERT OR IGNORE：新增的才寫入，已有的保留最早取得時間）"""
    ach = S.get('ach') if isinstance(S, dict) else None
    if not isinstance(ach, dict):
        return 0
    n, t = 0, now_ms()
    for k, v in ach.items():
        if v and title_ok_ach(k):
            n += c.execute('INSERT OR IGNORE INTO acct_titles VALUES(?,?,?)', (aid, k, t)).rowcount
    return n
def title_grant_srv(c, aid, tid):
    """只供伺服器工具（db_admin.py）呼叫：發放紀念稱號"""
    need(isinstance(tid, str) and TID_RE.fullmatch(tid) and (tid in TITLE_SRV or title_ok_ach(tid)), 400, 'bad title')
    need(acc_by_id(c, aid), 404, 'no such account')
    return c.execute('INSERT OR IGNORE INTO acct_titles VALUES(?,?,?)', (aid, tid, now_ms())).rowcount
def title_shown(c, aid):
    r = c.execute('SELECT s.tid FROM acct_show s JOIN acct_titles t ON t.acc_id=s.acc_id AND t.tid=s.tid WHERE s.acc_id=?', (aid,)).fetchone()
    return r['tid'] if r else None
# 3.2.17 頭像外框：擁有特定稱號的帳號自動獲得（純外觀，不影響能力）；排行榜、好友、聊天、玩家資訊都會帶 frm
FRAME_BY_TITLE = (('beta3', 'beta3'),)
def prof_map(c, ids):
    """帳號 → {'frm': 外框, 'hk': 角色頭像鍵, 'clv': 角色等級}（沒有角色就沒有 hk／clv）"""
    ids = sorted({int(i) for i in ids if i is not None})
    out = {i: {} for i in ids}
    if not ids:
        return out
    q = ','.join('?' * len(ids)); tids = [x[0] for x in FRAME_BY_TITLE]; fm = dict(FRAME_BY_TITLE)
    for r in c.execute('SELECT acc_id, tid FROM acct_titles WHERE acc_id IN (%s) AND tid IN (%s)' % (q, ','.join('?' * len(tids))), ids + tids):
        out[r['acc_id']]['frm'] = fm[r['tid']]
    for r in c.execute('SELECT acc_id, lv, rankrow FROM chars WHERE acc_id IN (%s)' % q, ids):
        o = out[r['acc_id']]; o['clv'] = r['lv']
        try:
            hk = json.loads(r['rankrow'] or '{}').get('hk')
            if isinstance(hk, str) and re.fullmatch(r'class_[a-z0-9]+_[mf]', hk):
                o['hk'] = hk
        except Exception:
            pass
    return out
def pubx(c, r):
    o = pub(r); p = prof_map(c, [r['id']])[r['id']]; o.update(p)
    if 'clv' in p: o['lv'] = p['clv']
    return o
def titles_shown_map(c, ids):
    ids = [int(i) for i in ids if i is not None]
    if not ids:
        return {}
    q = ','.join('?' * len(ids))
    return {r['acc_id']: r['tid'] for r in c.execute('SELECT s.acc_id, s.tid FROM acct_show s JOIN acct_titles t ON t.acc_id=s.acc_id AND t.tid=s.tid WHERE s.acc_id IN (%s)' % q, ids)}
def acct_titles_get(d):
    me = auth(d); need(me, 403, 'login required')
    c = db()
    owned = [r['tid'] for r in c.execute('SELECT tid FROM acct_titles WHERE acc_id=? ORDER BY ts, tid', (me['id'],))]
    return 200, {'owned': owned, 'show': title_shown(c, me['id'])}
def acct_title_show(d):
    me = auth(d); need(me, 403, 'login required')
    need(not limited(('ttl', me['id']), 10, 10), 429, 'too fast')
    tid = d.get('tid')
    with tx() as c:
        if tid is None or tid == '':
            c.execute('DELETE FROM acct_show WHERE acc_id=?', (me['id'],))
        else:
            need(isinstance(tid, str) and TID_RE.fullmatch(tid), 400, 'bad title')
            need(c.execute('SELECT 1 FROM acct_titles WHERE acc_id=? AND tid=?', (me['id'], tid)).fetchone(), 403, 'not owned')
            c.execute('INSERT INTO acct_show VALUES(?,?) ON CONFLICT(acc_id) DO UPDATE SET tid=excluded.tid', (me['id'], tid))
        show = title_shown(c, me['id'])
    return 200, {'ok': True, 'show': show}
ACC_LOCKS, ACC_LOCKS_L = {}, threading.Lock()
# ---------- Google 登入（Google Identity Services ID token；不需要 Client Secret） ----------
def google_cid():
    v = os.environ.get('RANK_GOOGLE_CLIENT_ID') or ''
    if not v:
        try:
            v = open(os.path.join(HERE, 'google_client_id.txt'), encoding='utf-8').read()
        except Exception:
            v = ''
    v = v.strip()
    return v if re.fullmatch(r'[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com', v) else ''
def google_verify(cred):
    import urllib.parse, urllib.request, urllib.error
    cid = google_cid(); need(cid, 503, 'google off')
    need(isinstance(cred, str) and 20 < len(cred) < 4096, 400, 'bad credential')
    try:
        with urllib.request.urlopen('https://oauth2.googleapis.com/tokeninfo?id_token=' + urllib.parse.quote(cred), timeout=10) as r:
            j = json.loads(r.read())
    except urllib.error.HTTPError:
        raise Err(403, 'bad credential')
    except Exception:
        raise Err(503, 'google unreachable')
    need(j.get('aud') == cid, 403, 'bad audience')
    need(j.get('iss') in ('accounts.google.com', 'https://accounts.google.com'), 403, 'bad issuer')
    need(int(j.get('exp') or 0) > time.time(), 403, 'expired')
    need(str(j.get('email_verified')).lower() == 'true', 403, 'email not verified')
    need(re.fullmatch(r'[0-9]{5,40}', str(j.get('sub') or '')), 403, 'bad subject')
    return j
def acc_google(d, ip):
    """Google 登入：伺服器向 Google 驗證 ID token（aud＝本遊戲 Client ID）。第一次登入自動建立帳號，之後讀取同一帳號（角色在伺服器）。"""
    if limited(('accg', ip), 20, 600):
        return 429, {'error': 'too many tries'}
    j = google_verify(d.get('credential')); sub = str(j['sub']); email = str(j.get('email') or '')[:120]
    row = db().execute('SELECT a.* FROM google_accounts g JOIN accounts a ON a.id=g.acc_id WHERE g.sub=?', (sub,)).fetchone()
    if row:
        with tx() as c:
            tok = new_session(c, row['id'], d.get('dev'))
        return 200, {'token': tok, 'ts': row['ts'], 'data': row['data'], 'name': row['name'], 'new': False}
    base = re.sub(r'[^A-Za-z0-9_]', '', email.split('@')[0])[:10] or 'player'
    if len(base) < 3:
        base = (base + 'player')[:6]
    js = json.dumps({'name': base, 'lv': 1, 'v': 3}); data = 'AO1.' + base64.b64encode(js.encode()).decode() + '.' + save_hash36(js)
    salt = _sec.token_hex(16); h = acc_hash(_sec.token_urlsafe(24), salt)    # 隨機密碼：Google 帳號只能用 Google 登入
    for i in range(20):
        name = base if i == 0 else '%s%d' % (base[:12], _sec.randbelow(9000) + 1000)
        if not acc_ok_name(name):
            continue
        try:
            with tx() as c:
                if c.execute('SELECT 1 FROM google_accounts WHERE sub=?', (sub,)).fetchone():
                    break
                if c.execute('SELECT 1 FROM accounts WHERE name=?', (name,)).fetchone():
                    continue
                cur = c.execute('INSERT INTO accounts(name,salt,hash,data,ts,dev,created,tag,disp,lv) VALUES(?,?,?,?,?,?,?,?,?,?)',
                                (name, salt, h, data, now_ms(), clean(d.get('dev'), 24), now_ms(), new_tag(c), name, 1))
                c.execute('INSERT INTO google_accounts VALUES(?,?,?,?)', (sub, cur.lastrowid, email, now_ms()))
                tok = new_session(c, cur.lastrowid, d.get('dev'))
                ts = c.execute('SELECT ts FROM accounts WHERE id=?', (cur.lastrowid,)).fetchone()['ts']
            return 200, {'token': tok, 'ts': ts, 'data': data, 'name': name, 'new': True}
        except sqlite3.IntegrityError:
            continue
    row = db().execute('SELECT a.* FROM google_accounts g JOIN accounts a ON a.id=g.acc_id WHERE g.sub=?', (sub,)).fetchone()
    need(row, 409, 'name taken')
    with tx() as c:
        tok = new_session(c, row['id'], d.get('dev'))
    return 200, {'token': tok, 'ts': row['ts'], 'data': row['data'], 'name': row['name'], 'new': False}
def acc_lock(aid):
    with ACC_LOCKS_L:
        return ACC_LOCKS.setdefault(aid, threading.Lock())

def js_hash(s):
    """與 auth10.js authHash 相同：UTF-16 碼元 FNV-1a＋長度"""
    h = 0x811c9dc5; b = s.encode('utf-16-le'); n = len(b) // 2
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8); h = (h * 0x01000193) & 0xffffffff
    return '%08x%x' % (h, n)

# ---------- 遊戲檔案（伺服器重播用，從 GitHub 自動下載，與玩家同版本） ----------
GAME_LOCK = threading.Lock(); GAME_T = [0]
def game_files_sync(force=False):
    if os.environ.get('RANK_GAME_DIR'):
        return False
    with GAME_LOCK:
        if not force and time.time() - GAME_T[0] < 300:
            return False
        GAME_T[0] = time.time()
        def get(p):
            with urllib.request.urlopen(RAW + p + '?t=%d' % int(time.time()), timeout=30) as r:
                return r.read()
        try:
            idx = get('index.html')
            files = {'index.html': idx}
            for src in re.findall(rb'<script src="([^"?]+)', idx):
                s = src.decode()
                if re.fullmatch(r'[A-Za-z0-9_./-]+\.js', s) and '..' not in s:
                    files[s] = get(s)
            files['art/list.json'] = get('art/list.json')
            for p in ('tools/sim_worker.js', 'tools/jsdom_bundle.js', 'tools/play_worker.js'):
                files[p] = get(p)
        except Exception:
            return False
        changed = False
        for p, b in files.items():
            f = os.path.join(GAME_DIR, *p.split('/'))
            os.makedirs(os.path.dirname(f), exist_ok=True)
            if os.path.exists(f) and open(f, 'rb').read() == b:
                continue
            with open(f + '.tmp', 'wb') as fp:
                fp.write(b)
            os.replace(f + '.tmp', f); changed = True
        return changed

# ---------- 重播程式（Node 子程序池） ----------
class Worker:
    def __init__(self):
        self.p = None; self.q = queue.Queue(); self.n = 0; self.ver = ''
    def start(self):
        wjs = os.path.join(GAME_DIR, 'tools', 'sim_worker.js')
        self.p = subprocess.Popen([NODE, wjs, GAME_DIR], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                  text=True, encoding='utf-8', bufsize=1, cwd=os.path.join(GAME_DIR, 'tools'))
        self.q = queue.Queue()
        def rd(p, q):
            for line in p.stdout:
                q.put(line)
            q.put(None)
        threading.Thread(target=rd, args=(self.p, self.q), daemon=True).start()
        first = self.q.get(timeout=60)
        if not first:
            raise RuntimeError('worker failed')
        self.ver = json.loads(first).get('ver', '')
    def call(self, job, timeout):
        if not self.p or self.p.poll() is not None:
            self.start()
        self.n += 1; job = dict(job, id=self.n)
        self.p.stdin.write(json.dumps(job, ensure_ascii=False) + '\n'); self.p.stdin.flush()
        while True:
            line = self.q.get(timeout=timeout)
            if line is None:
                self.p = None; raise RuntimeError('worker exited')
            r = json.loads(line)
            if r.get('id') == self.n:
                return r
    def stop(self):
        try:
            if self.p:
                self.p.kill()
        except Exception:
            pass
        self.p = None
class Sim:
    def __init__(self):
        self.free = queue.Queue(); self.all = []; self.ver = ''; self.ok = False; self.err = ''
    def start(self):
        try:
            if not os.path.exists(os.path.join(GAME_DIR, 'index.html')):
                game_files_sync(True)
            for _ in range(NWORK):
                w = Worker(); w.start(); self.all.append(w); self.free.put(w)
            self.ver = self.all[0].ver; self.ok = True
        except Exception as e:
            self.ok = False; self.err = str(e)[:200]
    def call(self, job, timeout=40):
        if not self.ok:
            raise Err(503, 'sim unavailable')
        w = self.free.get(timeout=60)
        try:
            r = w.call(job, timeout)
            self.ver = w.ver or self.ver
            return r
        except Exception:
            w.stop()
            raise Err(503, 'sim error')
        finally:
            self.free.put(w)
    def reload(self):
        """遊戲更新後重新載入（逐一換掉，不中斷服務）"""
        for _ in range(len(self.all)):
            w = self.free.get(timeout=120)
            try:
                w.stop(); w.start(); self.ver = w.ver
            except Exception:
                pass
            self.free.put(w)
SIM = Sim()
def game_update_check():
    if game_files_sync() and SIM.ok:
        SIM.reload()

# ---------- 角色 ----------
def char_row(c, aid):
    return c.execute('SELECT * FROM chars WHERE acc_id=?', (aid,)).fetchone()
SEED_TEST = [0] if os.environ.get('RANK_SEED_TEST') == '1' else None   # 只供測試：可重現的種子序列
SEED_L = threading.Lock()
def new_seed():
    if SEED_TEST is not None:
        with SEED_L:
            SEED_TEST[0] += 1
            return hashlib.sha256(b'seedtest:%d' % SEED_TEST[0]).hexdigest()[:32]
    return _sec.token_hex(16)
def play_seeds(rkey, k):
    """探索第 k 段的秘密種子：由這趟探索的秘密金鑰（只存在伺服器）與段號決定。
    同一段重算（worker 中斷後重試、確認框重送）一定拿到同一組種子，不會重抽；舊探索（沒有金鑰）沿用每次新種子。"""
    if not rkey:
        return new_seed(), new_seed()
    h = lambda t: hashlib.sha256(('%s:%s:%d' % (rkey, t, k)).encode()).hexdigest()[:32]
    return h('s'), h('d')
def char_state(r, full=True):
    seeds = json.loads(r['seeds'] or '{}'); ne = max(int(k) for k in seeds) if seeds else r['ep']
    o = {'ver': r['ver'], 'ep': r['ep'], 'next': {'ep': ne, 'seed': seeds.get(str(ne))} if seeds else None, 'gv': SIM.ver, 'lv': r['lv'], 'gold': r['gold']}
    if full:
        o.update({'S': r['S'], 'ui': json.loads(r['ui'] or '{}'), 'rng': json.loads(r['rng']), 'tseq': r['tseq'], 'h': js_hash(r['S'])})
    return o
def gear_of(S):
    """角色持有的全部裝備（背包＋待領箱 gbox＋倉庫 npc.wh.g）。v24.1.1：待領箱與倉庫也算持有，永久追蹤識別 gid 不因搬移而中斷"""
    out = {}
    wh = ((S.get('npc') or {}).get('wh') or {}) if isinstance(S.get('npc'), dict) else {}
    for L in (S.get('gear'), S.get('gbox'), wh.get('g') if isinstance(wh, dict) else None):
        for g in (L or []):
            if isinstance(g, dict) and isinstance(g.get('u'), int) and not isinstance(g.get('u'), bool):
                out.setdefault(int(g['u']), g)
    return out
def item_own(c, aid, u, g, ver, why, t):
    """確保 (帳號,u) 有一筆 own 紀錄：先找同一件的舊紀錄（u 不重複使用，同帳號同 u 即同一件）接回，否則新建"""
    if c.execute("SELECT 1 FROM items WHERE acc_id=? AND u=? AND state IN ('own','market')", (aid, u)).fetchone():
        return None
    r = c.execute("SELECT gid FROM items WHERE acc_id=? AND u=? AND state='gone' ORDER BY updated DESC, rowid DESC LIMIT 1", (aid, u)).fetchone()
    if r:
        c.execute("UPDATE items SET state='own', updated=? WHERE gid=?", (t, r['gid']))
        c.execute('INSERT INTO item_log(gid,from_acc,to_acc,action,ver,ts) VALUES(?,?,?,?,?,?)', (r['gid'], aid, aid, 'restore:' + why, ver, t))
        return r['gid']
    gid = 'G%d-%d' % (aid, u)
    if c.execute('SELECT 1 FROM items WHERE gid=?', (gid,)).fetchone():
        gid = 'G%d-%d-%d' % (aid, u, ver)
    c.execute("INSERT INTO items VALUES(?,?,?,?,?,?,'own',?,?,?)", (gid, aid, u, str(g.get('id'))[:24], int(g.get('r') or 0), int(g.get('lv') or 0), 1 if g.get('bind') else 0, t, t))
    c.execute('INSERT INTO item_log(gid,from_acc,to_acc,action,ver,ts) VALUES(?,?,?,?,?,?)', (gid, None, aid, 'obtain:' + why, ver, t))
    return gid
OLD_GEMS = ('gem_r', 'gem_b', 'gem_g', 'gem_y', 'gem_w')                # v24.2：舊制寶石（紅玉、藍玉、翠玉、黃玉、月石）全面移除
def oldgem_purge(c):
    """一次性清理（可重複執行）：移除所有角色背包、倉庫的舊制寶石與鑲嵌在裝備上的舊制寶石（只清孔位，裝備本身不動），
    以及交易所託管／待領取中的舊制寶石。不兌換、不補償。每個角色實際移除數量寫入 mk_admin 稽核。"""
    total = 0
    for r in c.execute('SELECT acc_id, S FROM chars').fetchall():
        try:
            S = json.loads(r['S'])
        except Exception:
            continue
        got = {}
        wh = ((S.get('npc') or {}).get('wh') or {}) if isinstance(S.get('npc'), dict) else {}
        for bag, tag in ((S.get('items'), 'bag'), (wh.get('i') if isinstance(wh, dict) else None, 'wh')):
            if isinstance(bag, dict):
                for k in OLD_GEMS:
                    if k in bag:
                        n = bag.pop(k)
                        got['%s:%s' % (tag, k)] = n if isinstance(n, int) else 0
        for L in (S.get('gear'), S.get('gbox'), wh.get('g') if isinstance(wh, dict) else None):
            for g in (L or []):
                if isinstance(g, dict) and isinstance(g.get('sock'), list) and any(x in OLD_GEMS for x in g['sock']):
                    got['socket'] = got.get('socket', 0) + sum(1 for x in g['sock'] if x in OLD_GEMS)
                    g['sock'] = [None if x in OLD_GEMS else x for x in g['sock']]
        if got:
            c.execute('UPDATE chars SET S=? WHERE acc_id=?', (json.dumps(S, ensure_ascii=False, separators=(',', ':')), r['acc_id']))
            c.execute('INSERT INTO mk_admin(ts,actor,action,listing,acc_id,detail) VALUES(?,?,?,?,?,?)', (now_ms(), 'system', 'oldgem-purge', None, r['acc_id'], json.dumps(got, ensure_ascii=False)[:500]))
            total += sum(v for v in got.values() if isinstance(v, int))
    for tb in ('mk_pending', 'mk_listings'):                             # 交易所內的舊制寶石（正式服為 0 筆；有才處理）
        try:
            rows = c.execute("SELECT id, code, qty FROM %s WHERE code IN (%s)" % (tb, ','.join('?' * len(OLD_GEMS))), OLD_GEMS).fetchall()
        except sqlite3.Error:
            rows = []
        for x in rows:
            c.execute('INSERT INTO mk_admin(ts,actor,action,listing,acc_id,detail) VALUES(?,?,?,?,?,?)', (now_ms(), 'system', 'oldgem-market-found', x['id'] if tb == 'mk_listings' else None, None, '%s id=%d code=%s qty=%s（未自動刪除，請人工處理）' % (tb, x['id'], x['code'], x['qty'])))
    return total
def items_repair(c):
    """一次性修復（可重複執行）：把待領箱／倉庫裡被舊規則標成 gone 的裝備接回原本的追蹤識別"""
    n = 0; t = now_ms()
    for r in c.execute('SELECT acc_id, S, ver FROM chars').fetchall():
        try:
            S = json.loads(r['S'])
        except Exception:
            continue
        bag = {g.get('u') for g in (S.get('gear') or []) if isinstance(g, dict)}
        for u, g in gear_of(S).items():
            if u in bag:                                               # 背包裡的裝備維持原本的建檔時機，這裡只補待領箱與倉庫
                continue
            if item_own(c, r['acc_id'], u, g, r['ver'], 'repair', t):
                n += 1
    return n
def items_sync(c, aid, ver, old_S, new_S, why):
    """裝備唯一 ID：每件裝備 gid＝G帳號-u，記錄新增、消耗（販售、分解、材料）"""
    og, ng = gear_of(old_S), gear_of(new_S); t = now_ms()
    for u, g in ng.items():
        if u not in og:
            item_own(c, aid, u, g, ver, why, t)
    for u in og:
        if u not in ng:
            r = c.execute("SELECT gid FROM items WHERE acc_id=? AND u=? AND state='own'", (aid, u)).fetchone()
            if r:
                c.execute("UPDATE items SET state='gone', updated=? WHERE gid=?", (t, r['gid']))
                c.execute('INSERT INTO item_log(gid,from_acc,to_acc,action,ver,ts) VALUES(?,?,?,?,?,?)', (r['gid'], aid, None, 'consume:' + why, ver, t))
def char_store(c, aid, r, S_str, ui, rng, tseq, ver, ep, seeds, lastT, info, kind, why, items=True):
    old = json.loads(r['S']) if r else {}
    S = json.loads(S_str)
    g0, g1 = int(old.get('gold') or 0), int(S.get('gold') or 0)
    rowj = json.dumps(info.get('row'), ensure_ascii=False) if info and info.get('row') else (r['rankrow'] if r else None)
    c.execute('''INSERT INTO chars(acc_id,S,ui,rng,tseq,ver,ep,seeds,lastT,srvT,lv,gold,power,name,cls,rankrow,gv,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(acc_id) DO UPDATE SET S=excluded.S,ui=excluded.ui,rng=excluded.rng,tseq=excluded.tseq,ver=excluded.ver,ep=excluded.ep,seeds=excluded.seeds,lastT=excluded.lastT,
      srvT=excluded.srvT,lv=excluded.lv,gold=excluded.gold,power=excluded.power,name=excluded.name,cls=excluded.cls,rankrow=excluded.rankrow,gv=excluded.gv,updated=excluded.updated''',
              (aid, S_str, json.dumps(ui, ensure_ascii=False), json.dumps(rng), tseq, ver, ep, json.dumps(seeds), lastT, now_ms(), int(S.get('lv') or 1), g1,
               int((info or {}).get('power') or (r['power'] if r else 0) or 0), clean(S.get('name'), 16), clean(S.get('cls'), 16), rowj, SIM.ver, r['created'] if r else now_ms(), now_ms()))
    if g1 != g0 or kind != 'play':
        c.execute('INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)', (aid, ver, kind, g1 - g0, g1, why[:200], now_ms()))
    if items:
        items_sync(c, aid, ver, old, S, kind)
    titles_from_S(c, aid, S)                                            # 帳號稱號：只從伺服器重播後的正式資料發放
    c.execute('UPDATE accounts SET lv=?, disp=COALESCE(?, disp) WHERE id=?', (int(S.get('lv') or 1), clean(S.get('name'), 16) or None, aid))   # 3.2.18：線上顯示名稱一律用角色名稱（聊天、好友、交易）

# ---------- security1：戰鬥時間預算（伺服器累計，寬限只給一次） ----------
TB_GRACE = 30000                  # 建角／首次啟用時給一次的寬限（毫秒）
TB_CAP = 12 * 3600 * 1000         # 預算累積上限：離線最多存 12 小時，避免閒置囤積後一次灌入
def tb_now(r, t):
    """目前可用的戰鬥時間預算（毫秒，現實時間）"""
    if r['tbT'] is None:          # 舊資料：以上次伺服器寫入時間起算，加一次寬限
        base, since = TB_GRACE, (r['srvT'] or t)
    else:
        base, since = int(r['tbud'] or 0), int(r['tbT'])
    return min(TB_CAP, base + max(0, t - since))
def tb_cost(steps):
    return steps * 50 / 3         # 每步 0.05 秒、最快 3 倍速

def need_auth_flag():
    need(flags().get('auth'), 403, 'feature off')
# ---------- 探索票券：開始探索／副本／試煉前才發種子；票券存在伺服器，重新整理或換裝置都拿回同一張 ----------
RUNSTART = {'startRun', 'startNm', 'startDg', 'startTower', 'trial', 'nstStart', 'coopStart'}
def char_ticket(d):
    need_auth_flag(); me = auth(d); need(me, 403, 'login required')
    with acc_lock(me['id']):
        with tx() as c:
            r = char_row(c, me['id']); need(r, 404, 'no character')
            if not sess_ok(r, d):
                return 409, dict(char_state(r), error='session')
            pi = play_info(c, me['id'])
            if pi:                                                      # authoritative1：伺服器權威探索進行中，不發票券
                return 409, dict(char_state(r), error='in run', play=pi)
            seeds = json.loads(r['seeds'] or '{}')
            if r['tick_ep'] is not None and str(r['tick_ep']) in seeds:   # 票券還沒用掉（重新整理、斷線、換裝置）：發回同一張，不重抽、不扣金
                return 200, {'ep': r['tick_ep'], 'seed': seeds[str(r['tick_ep'])], 'ver': r['ver'], 'resume': True}
            if int(d.get('base') if d.get('base') is not None else -1) != r['ver']:
                return 409, dict(char_state(r), error='stale')
            if flags().get('play'):                                    # authoritative1：探索改走 play/start，不再發新票券（否則客戶端權威探索仍可用）
                return 409, dict(char_state(r), error='use play')
            seeds = json.loads(r['seeds'] or '{}'); mx = max([int(k) for k in seeds] + [r['ep']]) + 1; sd = new_seed()
            c.execute('UPDATE chars SET seeds=?, tick_ep=?, tick_ver=? WHERE acc_id=?', (json.dumps({str(mx): sd}), mx, r['ver'], me['id']))
    return 200, {'ep': mx, 'seed': sd, 'ver': r['ver']}
SESS_IDLE = 10 * 60 * 1000
def sess_ok(r, d):
    """同一角色只允許一個有效操作工作階段；沒有登記或已閒置超過 10 分鐘時視為空出"""
    sid = str(d.get('sid') or '')[:40]
    return not r['sess'] or r['sess'] == sid or now_ms() - (r['sess_ts'] or 0) > SESS_IDLE
def sess_touch(c, aid, d):
    sid = str(d.get('sid') or '')[:40]
    if sid:
        c.execute('UPDATE chars SET sess=?, sess_ts=? WHERE acc_id=?', (sid, now_ms(), aid))
def char_get(d):
    need_auth_flag(); me = auth(d); need(me, 403, 'login required')
    r = char_row(db(), me['id'])
    if not r:
        return 200, {'exists': False, 'legacy': bool(me['data']), 'gv': SIM.ver, 'sim': SIM.ok}
    # security1：fresh 不再換發新種子。換發等於讓客戶端放棄不理想的結果後重抽一組新亂數；
    # 保留同一顆種子時，重來得到的是同一串亂數，沒有重抽效果。只在沒有可用種子時補發。
    maintenance = flags().get('maintenance')
    if not maintenance and d.get('fresh') and not json.loads(r['seeds'] or '{}'):
        with acc_lock(me['id']):
            with tx() as c:
                r = char_row(c, me['id']); seeds = json.loads(r['seeds'] or '{}')
                if not seeds:
                    c.execute('UPDATE chars SET seeds=? WHERE acc_id=?', (json.dumps({str(r['ep'] + 1): new_seed()}), me['id']))
                    r = char_row(c, me['id'])
    sid = str(d.get('sid') or '')[:40]
    busy = bool(r['sess'] and sid and r['sess'] != sid and now_ms() - (r['sess_ts'] or 0) <= SESS_IDLE)
    if not maintenance and sid and (d.get('claim') or not busy):       # 維修只讀，不補種子或接管遊玩工作階段
        with tx() as c:
            sess_touch(c, me['id'], d)
        busy = False
    out = dict(char_state(r), exists=True, sbusy=busy)
    pi = play_info(db(), me['id'])
    if pi:
        out['play'] = pi
    return 200, out
def char_create(d):
    need_auth_flag(); me = auth(d); need(me, 403, 'login required')
    name = text_clean(d.get('cname'), 8); need(re.fullmatch(r'[A-Za-z0-9_一-鿿]{1,8}', name or ''), 400, 'bad name')
    cls = str(d.get('cls') or ''); need(cls in ('swordsman', 'mage', 'ranger', 'cleric'), 400, 'bad class')
    sex = 'f' if d.get('sex') == 'f' else 'm'
    with acc_lock(me['id']):
        need(not char_row(db(), me['id']), 409, 'exists')
        seed = new_seed(); t = now_ms()
        r = SIM.call({'op': 'new', 'name': name, 'cls': cls, 'sex': sex, 'seed': seed, 't': t, 'pid': 'o' + me['tag']})
        need(r.get('ok'), 500, 'create failed')
        with tx() as c:
            need(not char_row(c, me['id']), 409, 'exists')
            if me['data']:     # 舊雲端存檔：只保存快照供日後補償判斷，不轉成任何線上資產
                nm, lv = save_meta(me['data'])
                c.execute('INSERT OR IGNORE INTO legacy VALUES(?,?,?,?,?)', (me['id'], me['data'], lv or 1, nm or '', t))
            seeds = {'1': new_seed()}
            char_store(c, me['id'], None, r['S'], r['ui'], r['rng'], r['tseq'], 1, 0, seeds, t, r.get('info'), 'create', 'new character')
            row = char_row(c, me['id'])
    return 200, dict(char_state(row), exists=True)
# ---------- security1：操作紀錄格式驗證 ----------
# 與 auth10.js authRec 的紀錄格式一致：
#   ['a'|'x', 動作名, 值(null|有限數字|字串≤80), 輸入欄(0|{id:字串≤60|true}), 時間]
#   ['s', 步數 1..STEP_MAX 的整數]   ['t', 計時器序號(正整數), 時間]   ['w', 時間]   ['c', 0|1|null|字串≤40]   ['b']
# 任何一筆不合格（浮點步數、負數、布林、超限、缺欄位、多欄位、未知類型）整批拒絕，不做部分接受。
STEP_MAX = 200000                 # 與重播程式單筆上限相同
T_MAX = 4102444800000             # 時間欄位上限（2100 年，毫秒）
ACT_RE = re.compile(r'[A-Za-z][A-Za-z0-9_]{0,39}')
RETIRED_ACTIONS = frozenset({'setTitle', 'craft', 'lbuy', 'bAtk', 'bGuard', 'bFlee', 'bSkill', 'bItem', 'bMenu', 'bAuto'})   # v24.5：新請求關閉；歷史紀錄由 worker 的相容分支重建
INP_RE = re.compile(r'[A-Za-z0-9_.:-]{1,40}')
def _is_int(v):
    return type(v) is int
def _is_num(v):
    return (type(v) is int or type(v) is float) and v == v and v not in (float('inf'), float('-inf'))
def _is_time(v):
    return _is_num(v) and 0 <= v <= T_MAX
def log_check(log):
    """回傳 (戰鬥時間步總數, 伺服器擲骰筆數)；格式不合格丟 Err(400)"""
    steps = nx = 0
    for e in log:
        need(type(e) is list and e and type(e[0]) is str, 400, 'bad log')
        k = e[0]
        if k in ('a', 'x'):
            need(len(e) == 5, 400, 'bad log')
            need(type(e[1]) is str and ACT_RE.fullmatch(e[1]), 400, 'bad action')
            need(e[1] != 'k', 400, 'reserved action')             # 種子／規則版本標記只能由伺服器產生
            need(e[1] not in RETIRED_ACTIONS, 400, 'retired action')
            v = e[2]
            need(v is None or _is_num(v) or (type(v) is str and len(v) <= 80), 400, 'bad value')
            inp = e[3]
            if inp != 0 or type(inp) is not int:
                need(type(inp) is dict and len(inp) <= 40, 400, 'bad input')
                for ik, iv in inp.items():
                    need(INP_RE.fullmatch(ik) and (iv is True or (type(iv) is str and len(iv) <= 60)), 400, 'bad input')
            need(_is_time(e[4]), 400, 'bad time')
            if k == 'x':
                nx += 1
        elif k == 's':
            need(len(e) == 2 and _is_int(e[1]) and 1 <= e[1] <= STEP_MAX, 400, 'bad steps')
            steps += e[1]
        elif k == 't':
            need(len(e) == 3 and _is_int(e[1]) and e[1] >= 1 and _is_time(e[2]), 400, 'bad timer')   # 計時器必須帶有效時間
        elif k == 'w':
            need(len(e) == 2 and _is_time(e[1]), 400, 'bad watchdog')
        elif k == 'c':
            need(len(e) == 2 and (e[1] is None or e[1] in (0, 1) and type(e[1]) is int or (type(e[1]) is str and len(e[1]) <= 40)), 400, 'bad confirm')
        elif k == 'b':
            need(len(e) == 1, 400, 'bad log')
        else:
            raise Err(400, 'bad log')
    return steps, nx

def char_sync(d, raw_len):
    need_auth_flag(); me = auth(d); need(me, 403, 'login required')
    need(raw_len <= LOG_MAX, 413, 'log too large')
    log = d.get('log'); need(isinstance(log, list) and len(log) <= ENT_MAX, 400, 'bad log')
    try:
        steps, nx = log_check(log)                                    # security1：統一格式驗證（型別、範圍、未知操作一律整批拒絕）
    except Err as e:
        r0 = char_row(db(), me['id'])                                 # 回 409＋伺服器資料：客戶端丟棄這批並採用伺服器狀態，不會無限重送
        return (409, dict(char_state(r0), error=e.msg)) if r0 else (e.code, {'error': e.msg})
    gv = str(d.get('gv') or '')
    if SIM.ok and gv != SIM.ver:
        if gv > SIM.ver:
            threading.Thread(target=game_update_check, daemon=True).start()
        return 426, {'error': 'game version', 'gv': SIM.ver}
    if limited(('sync', me['id']), 120, 60):                         # security1：同步頻率上限（回 503，客戶端退避後保留這批重送）
        return 503, {'error': 'busy'}
    with acc_lock(me['id']):
        r = char_row(db(), me['id']); need(r, 404, 'no character')
        bid = str(d.get('bid') or '')[:40]
        if bid:                                                        # 批次識別：同一批已提交過 → 直接回報已提交結果，不重新執行
            done = db().execute('SELECT ver FROM batches WHERE acc_id=? AND bid=?', (me['id'], bid)).fetchone()
            if done:
                return 200, dict(char_state(r), match=False, dup=True, cver=done['ver'])
        if not sess_ok(r, d):                                          # 其他分頁／裝置已接管：這批不採用（客戶端保留為孤兒紀錄）
            return 409, dict(char_state(r), error='session')
        pi = play_info(db(), me['id'])
        if pi:                                                         # authoritative1：探索進行中不接受城鎮批次（含 SROLL）
            return 409, dict(char_state(r), error='in run', play=pi)
        if int(d.get('base') or -1) != r['ver']:
            return 409, dict(char_state(r), error='stale')
        ep = int(d.get('ep') or 0); seeds = json.loads(r['seeds'] or '{}')
        if ep == r['ep']:
            rng, seed = json.loads(r['rng']), None
        elif str(ep) in seeds and ep > r['ep']:
            rng, seed = None, seeds[str(ep)]
        else:
            return 409, dict(char_state(r), error='bad epoch')
        has_run = any(e[0] in ('a', 'x') and e[1] in RUNSTART for e in log)
        if r['tick_ep'] is not None and ep == r['tick_ep']:            # 票券種子只能用在開局：第一個動作必須是開始探索，不能先做別的事消耗亂數來挑結果
            fa = next((e for e in log if e[0] in ('a', 'x')), None)
            if not fa or fa[1] not in RUNSTART:
                return 409, dict(char_state(r), error='illegal', res={'ticket': 'first'})
        if has_run and ep != r['tick_ep']:                             # 開始探索的批次必須用票券發的種子
            return 409, dict(char_state(r), error='illegal', res={'ticket': 'missing'})
        t = now_ms()
        bud = tb_now(r, t); cost = tb_cost(steps)                      # security1：預算由伺服器累計，每批扣除，不再每次給 30 秒寬限
        if cost > bud:
            return 429, dict(char_state(r), error='too fast')
        need(nx <= 20, 400, 'too many rolls')
        xseeds = [new_seed() for _ in range(nx)]
        dseed = new_seed()                       # 伺服器擲骰：每筆用新的秘密種子，客戶端事先無法得知
        res = SIM.call({'op': 'job', 'S': r['S'], 'ui': {k: v for k, v in json.loads(r['ui'] or '{}').items() if k not in ('HELP6', 'COOP6')}, 'rng': rng, 'seed': seed, 'tseq': r['tseq'], 'log': log,
                        'tmin': r['lastT'] or 0, 'tmax': t, 'now': t, 'info': 1, 'gate': 'enforce', 'xseeds': xseeds, 'dseed': dseed})   # now：worker 視窗邏輯外 Date 的基準（伺服器時間）   # 掉落用秘密種子
        need(res.get('ok'), 500, 'replay failed')
        if os.environ.get('RANK_KEEPLOG'):                             # 除錯：保存每批重播輸入與客戶端逐筆狀態
            try:
                kd = os.environ['RANK_KEEPLOG']; os.makedirs(kd, exist_ok=True)
                json.dump({'job': {'S': r['S'], 'ui': json.loads(r['ui'] or '{}'), 'rng': rng, 'seed': seed, 'tseq': r['tseq'], 'log': log, 'tmin': r['lastT'] or 0, 'tmax': t, 'gate': 'enforce', 'xseeds': xseeds, 'dseed': dseed},
                           'client': {'h': d.get('h'), 'hc': d.get('hc'), 'dbgT': d.get('dbgT'), 'S': d.get('dbgS')}, 'res': {'h': js_hash(res['S']), 'hcore': res.get('hcore'), 'res': res.get('res')}},
                          open(os.path.join(kd, '%d_%d.json' % (me['id'], r['ver'])), 'w'), ensure_ascii=False)
            except Exception:
                pass
        S1 = json.loads(res['S']); S0 = json.loads(r['S'])
        need(S1.get('name') == S0.get('name') and S1.get('cls') == S0.get('cls') and S1.get('pid') == S0.get('pid'), 500, 'replay invalid')
        rr = res.get('res') or {}
        if rr.get('bad') or rr.get('gate') or rr.get('early'):          # 非法操作：整批拒絕，版本、種子、時間預算、資產都不變
            with tx() as c:
                c.execute('INSERT INTO mismatch(acc_id,ver,diff,ts) VALUES(?,?,?,?)', (me['id'], r['ver'], json.dumps({'reject': 'illegal', 'res': rr}, ensure_ascii=False)[:20000], now_ms()))
            return 409, dict(char_state(r), error='illegal', res={k: rr.get(k) for k in ('bad', 'gate', 'early')})
        if (res.get('res') or {}).get('open'):                        # security1：批次結尾仍在探索／戰鬥：正常客戶端只在安靜時送出，
            with tx() as c:                                            # 不採用（避免預知戰敗時中途送出、讓戰鬥被丟棄而逃過結果）
                c.execute('INSERT INTO mismatch(acc_id,ver,diff,ts) VALUES(?,?,?,?)', (me['id'], r['ver'], json.dumps({'reject': 'open', 'res': res.get('res')}, ensure_ascii=False)[:20000], now_ms()))
            return 409, dict(char_state(r), error='open')
        ver = r['ver'] + 1; nep = ep
        mx = max([int(k) for k in seeds] + [nep]); seeds = {k: v for k, v in seeds.items() if int(k) > nep}; seeds[str(mx + 1)] = new_seed()
        acts = {}
        for e in log:
            if e[0] == 'a':
                acts[str(e[1])] = acts.get(str(e[1]), 0) + 1
        why = ','.join('%s×%d' % kv for kv in sorted(acts.items(), key=lambda x: -x[1])[:6]) + (' steps=%d' % steps if steps else '')
        with tx() as c:
            cur = char_row(c, me['id'])
            if cur['ver'] != r['ver']:                                     # 重播期間角色被交易所等改動：要求客戶端重新同步
                return 409, dict(char_state(cur), error='stale')
            char_store(c, me['id'], r, res['S'], res['ui'], res['rng'], res['tseq'], ver, nep, seeds, res.get('lastT') or t, res.get('info'), 'play', why or 'idle')
            drop_announce(c, me, S0, S1)
            if bid:
                c.execute('INSERT OR IGNORE INTO batches VALUES(?,?,?,?)', (me['id'], bid, ver, now_ms()))
            if r['tick_ep'] is not None and ep == r['tick_ep']:
                c.execute('UPDATE chars SET tick_ep=NULL, tick_ver=NULL WHERE acc_id=?', (me['id'],))
            c.execute('DELETE FROM batches WHERE acc_id=? AND ts<?', (me['id'], now_ms() - 7 * 86400000))
            c.execute('UPDATE chars SET tbud=?, tbT=? WHERE acc_id=?', (int(bud - cost), t, me['id']))
            sess_touch(c, me['id'], d)
            row = char_row(c, me['id'])
    wake()
    h = js_hash(res['S']); match = h == str(d.get('h') or '') and not nx
    out = dict(char_state(row, full=not match), match=match, h=h, hcore=res.get('hcore'), res={k: res['res'].get(k) for k in ('a', 's', 't', 'bad', 'open', 'x', 'w', 'gate', 'early') if k in res['res']})
    if not match and isinstance(d.get('dbgS'), str) and len(d['dbgS']) < 400000:   # 除錯：客戶端附上自己的資料時回報差異欄位
        try:
            cS = json.loads(d['dbgS'])
            out['diffk'] = {k: [str(cS.get(k))[:200], str(S1.get(k))[:200]] for k in set(cS) | set(S1) if json.dumps(cS.get(k), sort_keys=True) != json.dumps(S1.get(k), sort_keys=True)}
            out['diffk']['_res'] = res['res']
        except Exception:
            pass
    return 200, out

def drop_announce(c, me, S0, S1):
    """3.2.14：伺服器重播後的新裝備（uid 比舊存檔的計數器大）若是史詩／神話，發世界公告。每件只公告一次。"""
    try:
        if not flags().get('chat'):
            return
        u0 = int(S0.get('uid') or 0); n = 0
        for g in S1.get('gear') or []:
            if not isinstance(g, dict) or int(g.get('u') or 0) < u0 or int(g.get('r') or 0) not in (3, 5) or n >= 3:
                continue
            if c.execute('INSERT OR IGNORE INTO drop_ann(acc_id,u,ts) VALUES(?,?,?)', (me['id'], int(g['u']), now_ms())).rowcount != 1:
                continue
            n += 1
            gi = {k: g.get(k) for k in ('id', 'k', 'lv', 'r', 'my')}
            text = '\u0001drop:' + json.dumps({'g': gi, 'name': S1.get('name')}, ensure_ascii=False, separators=(',', ':'))
            cur = c.execute('INSERT INTO messages(ch,from_id,text,ts) VALUES(?,?,?,?)', ('world', me['id'], text, now_ms()))
            emit(c, 'world', 'chat', {'mid': cur.lastrowid, 'ch': 'world', 'from': dict(pubx(c, me), ttl=title_shown(c, me['id'])), 'text': text, 'sys': 1}, None)
    except Exception as e:
        print('drop_announce', e)
def char_mismatch(d):
    """客戶端與伺服器結果不同時，客戶端附上自己的資料；伺服器只記錄差異欄位（除錯用，不採用客戶端資料）"""
    need_auth_flag(); me = auth(d); need(me, 403, 'login required')
    need(not limited(('mism', me['id']), 5, 3600), 429, 'too fast')
    r = char_row(db(), me['id']); need(r, 404, 'no character')
    try:
        cS = json.loads(str(d.get('S') or '')[:400000]); sS = json.loads(r['S'])
    except Exception:
        raise Err(400, 'bad data')
    diff = {k: [str(cS.get(k))[:300], str(sS.get(k))[:300]] for k in set(cS) | set(sS) if json.dumps(cS.get(k), sort_keys=True) != json.dumps(sS.get(k), sort_keys=True)}
    with tx() as c:
        c.execute('INSERT INTO mismatch(acc_id,ver,diff,ts) VALUES(?,?,?,?)', (me['id'], int(d.get('ver') or 0), json.dumps({'diff': diff, 'res': d.get('res')}, ensure_ascii=False)[:20000], now_ms()))
    return 200, {'ok': True, 'n': len(diff)}

def char_mutate(c, aid, base, fn, kind, why):
    """伺服器端改動角色（交易所、信箱、每日獎勵、公會費用）：客戶端必須已同步（base＝目前版本）"""
    r = char_row(c, aid); need(r, 404, 'no character')
    pi = play_info(c, aid)
    need(not pi, 409, 'in run', {'play': pi})                         # authoritative1：探索進行中，經濟操作一律拒絕（避免狀態分叉）
    need(int(base if base is not None else -1) == r['ver'], 409, 'stale')
    S = json.loads(r['S'])
    extra = fn(S) or {}
    s = json.dumps(S, ensure_ascii=False, separators=(',', ':'))
    seeds = json.loads(r['seeds'] or '{}')
    char_store(c, aid, r, s, json.loads(r['ui'] or '{}'), json.loads(r['rng']), r['tseq'], r['ver'] + 1, r['ep'], seeds, r['lastT'], None, kind, why, items=False)   # 裝備移動由呼叫端明確記錄
    row = char_row(c, aid)
    return dict(char_state(row), **extra)

def gear_take(S, u):
    L = S.get('gear') or []
    for i, g in enumerate(L):
        if isinstance(g, dict) and g.get('u') == u:
            need(u not in (S.get('eq') or {}).values(), 409, 'equipped')
            need(not g.get('lock'), 409, 'locked')
            need(not g.get('bind'), 409, 'bound')
            return L.pop(i)
    raise Err(404, 'no item')
def gear_give(S, g):
    need(len(S.get('gear') or []) < 300, 409, 'bag full')
    g = dict(g); S['uid'] = int(S.get('uid') or 1); g['u'] = S['uid']; S['uid'] += 1
    S.setdefault('gear', []).append(g); return g
def item_move(c, gid, from_acc, to_acc, u, state, action):
    t = now_ms()
    c.execute('UPDATE items SET acc_id=?, u=?, state=?, updated=? WHERE gid=?', (to_acc, u, state, t, gid))
    c.execute('INSERT INTO item_log(gid,from_acc,to_acc,action,ver,ts) VALUES(?,?,?,?,?,?)', (gid, from_acc, to_acc, action, None, t))
def gid_of(c, aid, u):
    r = c.execute("SELECT gid FROM items WHERE acc_id=? AND u=? AND state='own'", (aid, u)).fetchone()
    need(r, 404, 'no item'); return r['gid']

# ================= v24.0 冒險者交易所（market24）=================
# 唯一的一套交易所：掛單 mk_listings、待領取 mk_pending、紀錄 mk_log、管理稽核 mk_admin。
# ・託管：裝備＝掛單內保存完整物件＋items.state='market'（同一個 gid）；物品＝掛單的 code／qty（已從賣家存檔扣除）
# ・成交、下架、到期、強制下架一律只寫入 mk_pending（待領取），不直接改任何人的存檔；只有 market/claim 經 char_mutate 把資產放進領取者的存檔
# ・狀態只能從 open 轉出一次：UPDATE … WHERE id=? AND state='open' 並檢查 rowcount；資料庫另有觸發器與唯一索引擋下重複成交／重複退回／重複領取
# ・所有資產操作都在 run_econ 開的同一個 tx() 內，任何失敗整筆回滾（含買家扣款）
# 舊交易所（market 表＋信箱寄送）已移除程式；market 表保留不刪，殘留的 open 掛單在 init_db 時退回賣家信箱（正式庫為 0 筆）。
MK_LV, MK_MAX, MK_HOURS = 2, 10, 72                                 # 3.2.23：交易所 Lv.2 起（原 Lv.15）
MK_DAY = 20                                                          # v24.6：每帳號 24 小時內最多上架 20 次（含已下架、已售出）
MK_HIST_DAYS = 14                                                    # v24.6：價格歷史只看最近 14 天的成交
MK_FEE, MK_TAX = 0.01, 0.05                                          # 僅供 /api/config 顯示；實際計算用整數（mk_fee／mk_tax）
MK_MIN_TOTAL, MK_MAX_UNIT, MK_MAX_TOTAL, MK_MAX_QTY = 10, 99_999_999, 999_999_999, 999
MK_PAGE = 20
MK_BAG = 100                                                         # 背包裝備上限（與遊戲 bagAdd 相同）；滿了留在待領取
MK_STACK = 999_999                                                   # 單一物品持有上限（遊戲本身沒有上限，這裡只是安全界線）
MK_GOLD_MAX = 9_007_199_254_740_991                                  # JS 安全整數
MK_NORL = os.environ.get('RANK_TEST_MK_NORL') == '1'                 # 只供測試：關閉交易所限流（併發測試用）
# 下列三張表由正式遊戲資料產生（jsdom 載入 index.html＋v6data.js＋v6_gear.js 後傾印 ITEMS、V6.EQ、canUseType；同一份清單在 WHITELIST.json）
# 物品分類規則：gem／gem6→gem；use→use（HP／MP 藥水、淨化劑、守護藥）；mat→mat（強化石、魔晶、怪物素材、礦石、草藥、食材）
# 排除：tok（活動徽章）、dust（洗練用星塵）、MATzz6（首領印記）、mark6（終局印記）；遊戲日後新增的 code 沒加進表內之前一律不可交易
MK_TYPES = {   # 22 類裝備：k → (名稱表[每 10 級一個], cat)；來源 V6.EQ（slot→cat：主手/副手=weapon、項鍊/戒指=acc、頭/身/腳=armor）
    'H_HEAVY': (["舊頭盔", "銅頭盔", "鐵頭盔", "鋼頭盔", "精鋼頭盔", "銀鋼頭盔", "黑鐵頭盔", "合金頭盔", "秘銀頭盔", "龍鋼頭盔"], 'armor'),
    'B_HEAVY': (["舊鎧甲", "銅鎧甲", "鐵鎧甲", "鋼鎧甲", "精鋼鎧甲", "銀鋼鎧甲", "黑鐵鎧甲", "合金鎧甲", "秘銀鎧甲", "龍鋼鎧甲"], 'armor'),
    'F_HEAVY': (["舊戰靴", "銅戰靴", "鐵戰靴", "鋼戰靴", "精鋼戰靴", "銀鋼戰靴", "黑鐵戰靴", "合金戰靴", "秘銀戰靴", "龍鋼戰靴"], 'armor'),
    'H_LIGHT': (["舊皮帽", "粗製皮帽", "硬皮皮帽", "厚皮皮帽", "獸皮皮帽", "強化皮帽", "黑皮皮帽", "龍皮皮帽", "精製皮帽", "重製皮帽"], 'armor'),
    'B_LIGHT': (["舊皮甲", "粗製皮甲", "硬皮皮甲", "厚皮皮甲", "獸皮皮甲", "強化皮甲", "黑皮皮甲", "龍皮皮甲", "精製皮甲", "重製皮甲"], 'armor'),
    'F_LIGHT': (["舊皮靴", "粗製皮靴", "硬皮皮靴", "厚皮皮靴", "獸皮皮靴", "強化皮靴", "黑皮皮靴", "龍皮皮靴", "精製皮靴", "重製皮靴"], 'armor'),
    'H_CLOTH': (["舊布帽", "粗布布帽", "棉布布帽", "麻布布帽", "絲布布帽", "精織布帽", "魔紋布帽", "銀絲布帽", "魔絲布帽", "高級布帽"], 'armor'),
    'B_CLOTH': (["舊法袍", "粗布法袍", "棉布法袍", "麻布法袍", "絲布法袍", "精織法袍", "魔紋法袍", "銀絲法袍", "魔絲法袍", "高級法袍"], 'armor'),
    'F_CLOTH': (["舊布靴", "粗布布靴", "棉布布靴", "麻布布靴", "絲布布靴", "精織布靴", "魔紋布靴", "銀絲布靴", "魔絲布靴", "高級布靴"], 'armor'),
    'SWORD': (["舊長劍", "銅長劍", "鐵長劍", "鋼長劍", "精鋼長劍", "銀鋼長劍", "黑鐵長劍", "合金長劍", "秘銀長劍", "龍鋼長劍"], 'weapon'),
    'GREATSWORD': (["舊巨劍", "銅巨劍", "鐵巨劍", "鋼巨劍", "精鋼巨劍", "銀鋼巨劍", "黑鐵巨劍", "合金巨劍", "秘銀巨劍", "龍鋼巨劍"], 'weapon'),
    'AXE': (["舊戰斧", "銅戰斧", "鐵戰斧", "鋼戰斧", "精鋼戰斧", "銀鋼戰斧", "黑鐵戰斧", "合金戰斧", "秘銀戰斧", "龍鋼戰斧"], 'weapon'),
    'DAGGER': (["舊匕首", "銅匕首", "鐵匕首", "鋼匕首", "精鋼匕首", "銀鋼匕首", "黑鐵匕首", "合金匕首", "秘銀匕首", "龍鋼匕首"], 'weapon'),
    'BOW': (["木長弓", "橡木長弓", "鐵木長弓", "水晶長弓", "銀長弓", "魔晶長弓", "黑木長弓", "秘銀長弓", "龍骨長弓", "精製長弓"], 'weapon'),
    'STAFF': (["木法杖", "橡木法杖", "鐵木法杖", "水晶法杖", "銀法杖", "魔晶法杖", "黑木法杖", "秘銀法杖", "龍骨法杖", "精製法杖"], 'weapon'),
    'WAND': (["木短杖", "橡木短杖", "鐵木短杖", "水晶短杖", "銀短杖", "魔晶短杖", "黑木短杖", "秘銀短杖", "龍骨短杖", "精製短杖"], 'weapon'),
    'BOOK': (["木魔法書", "橡木魔法書", "鐵木魔法書", "水晶魔法書", "銀魔法書", "魔晶魔法書", "黑木魔法書", "秘銀魔法書", "龍骨魔法書", "精製魔法書"], 'weapon'),
    'HOLY': (["木聖杖", "橡木聖杖", "鐵木聖杖", "水晶聖杖", "銀聖杖", "魔晶聖杖", "黑木聖杖", "秘銀聖杖", "龍骨聖杖", "精製聖杖"], 'weapon'),
    'MACE': (["舊戰錘", "銅戰錘", "鐵戰錘", "鋼戰錘", "精鋼戰錘", "銀鋼戰錘", "黑鐵戰錘", "合金戰錘", "秘銀戰錘", "龍鋼戰錘"], 'weapon'),
    'SHIELD': (["舊盾牌", "銅盾牌", "鐵盾牌", "鋼盾牌", "精鋼盾牌", "銀鋼盾牌", "黑鐵盾牌", "合金盾牌", "秘銀盾牌", "龍鋼盾牌"], 'weapon'),
    'NECK': (["銅項鍊", "鐵項鍊", "銀項鍊", "金項鍊", "水晶項鍊", "白銀項鍊", "黑曜石項鍊", "翡翠項鍊", "秘銀項鍊", "鑽石項鍊"], 'acc'),
    'RING': (["銅戒指", "鐵戒指", "銀戒指", "金戒指", "水晶戒指", "白銀戒指", "黑曜石戒指", "翡翠戒指", "秘銀戒指", "鑽石戒指"], 'acc'),
}
MK_JOBS = {    # 職業（S.adv 優先，其次 S.cls）→ 可穿戴的裝備類別；來源 v6_gear.js canUseType（V6.JOBEQ＋MAINALT／OFFALT）
    'swordsman': ["H_HEAVY", "B_HEAVY", "F_HEAVY", "SWORD", "GREATSWORD", "SHIELD", "NECK", "RING"],
    'mage': ["H_CLOTH", "B_CLOTH", "F_CLOTH", "STAFF", "NECK", "RING"],
    'ranger': ["H_LIGHT", "B_LIGHT", "F_LIGHT", "BOW", "NECK", "RING"],
    'cleric': ["H_CLOTH", "B_CLOTH", "F_CLOTH", "HOLY", "NECK", "RING"],
    'dual': ["H_LIGHT", "B_LIGHT", "F_LIGHT", "SWORD", "NECK", "RING"],
    'knight': ["H_HEAVY", "B_HEAVY", "F_HEAVY", "SWORD", "SHIELD", "NECK", "RING"],
    'berserker': ["H_HEAVY", "B_HEAVY", "F_HEAVY", "GREATSWORD", "AXE", "NECK", "RING"],
    'archmage': ["H_CLOTH", "B_CLOTH", "F_CLOTH", "STAFF", "NECK", "RING"],
    'warlock': ["H_CLOTH", "B_CLOTH", "F_CLOTH", "WAND", "BOOK", "NECK", "RING"],
    'sniper': ["H_LIGHT", "B_LIGHT", "F_LIGHT", "BOW", "NECK", "RING"],
    'assassin': ["H_LIGHT", "B_LIGHT", "F_LIGHT", "DAGGER", "NECK", "RING"],
    'bishop': ["H_CLOTH", "B_CLOTH", "F_CLOTH", "HOLY", "NECK", "RING"],
    'templar': ["H_HEAVY", "B_HEAVY", "F_HEAVY", "MACE", "SHIELD", "NECK", "RING"],
}
MK_ITEMS = {   # 可交易物品白名單 code → (名稱, cat)；不在表內一律拒絕
    'pot': ("治療藥水", 'use'), 'pot2': ("高級治療藥水", 'use'), 'pot3': ("特級治療藥水", 'use'), 'eth': ("魔力藥水", 'use'),
    'eth2': ("高級魔力藥水", 'use'), 'stone': ("強化石", 'mat'), 'm_gel': ("史萊姆凝膠", 'mat'),
    'm_fang': ("黑狼之牙", 'mat'), 'm_ore': ("魔像礦石", 'mat'), 'm_ice': ("永凍冰晶", 'mat'), 'm_dark': ("蝕霧碎片", 'mat'),
    'm_gear': ("雷擊齒輪", 'mat'), 'm_page': ("泡水的檔案頁", 'mat'), 'MAT011': ("草原礦石", 'mat'), 'MAT012': ("草原草藥", 'mat'),
    'MAT013': ("草原魔晶", 'mat'), 'MAT014': ("草原獸材", 'mat'), 'MAT015': ("草原強化石", 'mat'), 'MAT021': ("森林礦石", 'mat'),
    'MAT022': ("森林草藥", 'mat'), 'MAT023': ("森林魔晶", 'mat'), 'MAT024': ("森林獸材", 'mat'), 'MAT025': ("森林強化石", 'mat'),
    'MAT031': ("岩石峽谷礦石", 'mat'), 'MAT032': ("岩石峽谷草藥", 'mat'), 'MAT033': ("岩石峽谷魔晶", 'mat'), 'MAT034': ("岩石峽谷獸材", 'mat'),
    'MAT035': ("岩石峽谷強化石", 'mat'), 'MAT041': ("沼澤礦石", 'mat'), 'MAT042': ("沼澤草藥", 'mat'), 'MAT043': ("沼澤魔晶", 'mat'),
    'MAT044': ("沼澤獸材", 'mat'), 'MAT045': ("沼澤強化石", 'mat'), 'MAT051': ("雪山礦石", 'mat'), 'MAT052': ("雪山草藥", 'mat'),
    'MAT053': ("雪山魔晶", 'mat'), 'MAT054': ("雪山獸材", 'mat'), 'MAT055': ("雪山強化石", 'mat'), 'MAT061': ("荒原礦石", 'mat'),
    'MAT062': ("荒原草藥", 'mat'), 'MAT063': ("荒原魔晶", 'mat'), 'MAT064': ("荒原獸材", 'mat'), 'MAT065': ("荒原強化石", 'mat'),
    'MAT071': ("古代遺跡礦石", 'mat'), 'MAT072': ("古代遺跡草藥", 'mat'), 'MAT073': ("古代遺跡魔晶", 'mat'), 'MAT074': ("古代遺跡獸材", 'mat'),
    'MAT075': ("古代遺跡強化石", 'mat'), 'MAT081': ("龍之山谷礦石", 'mat'), 'MAT082': ("龍之山谷草藥", 'mat'), 'MAT083': ("龍之山谷魔晶", 'mat'),
    'MAT084': ("龍之山谷獸材", 'mat'), 'MAT085': ("龍之山谷強化石", 'mat'), 'MAT091': ("地下裂谷礦石", 'mat'), 'MAT092': ("地下裂谷草藥", 'mat'),
    'MAT093': ("地下裂谷魔晶", 'mat'), 'MAT094': ("地下裂谷獸材", 'mat'), 'MAT095': ("地下裂谷強化石", 'mat'), 'MAT101': ("古城礦石", 'mat'),
    'MAT102': ("古城草藥", 'mat'), 'MAT103': ("古城魔晶", 'mat'), 'MAT104': ("古城獸材", 'mat'), 'MAT105': ("古城強化石", 'mat'),
    'IT011': ("草原生命藥", 'use'), 'IT012': ("草原魔力藥", 'use'), 'IT013': ("草原淨化劑", 'use'), 'IT014': ("草原守護藥", 'use'),
    'IT021': ("森林生命藥", 'use'), 'IT022': ("森林魔力藥", 'use'), 'IT023': ("森林淨化劑", 'use'), 'IT024': ("森林守護藥", 'use'),
    'IT031': ("岩石峽谷生命藥", 'use'), 'IT032': ("岩石峽谷魔力藥", 'use'), 'IT033': ("岩石峽谷淨化劑", 'use'), 'IT034': ("岩石峽谷守護藥", 'use'),
    'IT041': ("沼澤生命藥", 'use'), 'IT042': ("沼澤魔力藥", 'use'), 'IT043': ("沼澤淨化劑", 'use'), 'IT044': ("沼澤守護藥", 'use'),
    'IT051': ("雪山生命藥", 'use'), 'IT052': ("雪山魔力藥", 'use'), 'IT053': ("雪山淨化劑", 'use'), 'IT054': ("雪山守護藥", 'use'),
    'IT061': ("荒原生命藥", 'use'), 'IT062': ("荒原魔力藥", 'use'), 'IT063': ("荒原淨化劑", 'use'), 'IT064': ("荒原守護藥", 'use'),
    'IT071': ("古代遺跡生命藥", 'use'), 'IT072': ("古代遺跡魔力藥", 'use'), 'IT073': ("古代遺跡淨化劑", 'use'), 'IT074': ("古代遺跡守護藥", 'use'),
    'IT081': ("龍之山谷生命藥", 'use'), 'IT082': ("龍之山谷魔力藥", 'use'), 'IT083': ("龍之山谷淨化劑", 'use'), 'IT084': ("龍之山谷守護藥", 'use'),
    'IT091': ("地下裂谷生命藥", 'use'), 'IT092': ("地下裂谷魔力藥", 'use'), 'IT093': ("地下裂谷淨化劑", 'use'), 'IT094': ("地下裂谷守護藥", 'use'),
    'IT101': ("古城生命藥", 'use'), 'IT102': ("古城魔力藥", 'use'), 'IT103': ("古城淨化劑", 'use'), 'IT104': ("古城守護藥", 'use'),
    'GEM01': ("赤晶", 'gem'), 'GEM02': ("翠晶", 'gem'), 'GEM03': ("藍晶", 'gem'), 'GEM04': ("風晶", 'gem'),
    'GEM05': ("星晶", 'gem'), 'GEM06': ("銳晶", 'gem'), 'GEM07': ("秘晶", 'gem'), 'GEM08': ("盾晶", 'gem'),
    'GEM09': ("靈晶", 'gem'), 'GEM10': ("生命晶", 'gem'), 'ING01': ("野菜", 'mat'), 'ING02': ("生肉", 'mat'),
    'ING03': ("香草", 'mat'), 'ING04': ("河魚", 'mat'), 'ING05': ("麥穗", 'mat'), 'ING06': ("野菇", 'mat'),
}
# 3.0.3：防具統一（重甲／輕甲／布甲都是「防具」，所有職業可穿；與 eq37.js canUseType 相同）
_ARM303 = [p + '_' + t for p in ('H', 'B', 'F') for t in ('HEAVY', 'LIGHT', 'CLOTH')]
for _j in MK_JOBS:
    MK_JOBS[_j] = [k for k in _ARM303] + [k for k in MK_JOBS[_j] if k not in _ARM303]
# 3.0.3：晶石 8 種 × 20 級（eq37.js GM37；id＝GS＋種類＋兩位數等級）
for _t, _n in (('A', '戰魂晶石'), ('B', '魔導晶石'), ('C', '鷹眼晶石'), ('D', '破滅晶石'), ('E', '血月晶石'), ('F', '疾風晶石'), ('G', '穿透晶石'), ('H', '護體晶石')):
    for _lv in range(1, 21):
        MK_ITEMS['GS%s%02d' % (_t, _lv)] = ('%s Lv%d' % (_n, _lv), 'gem')
# 3.0.3：湖畔釣魚的魚（life303.js FW37；id＝FS＋地區＋1～5）
for _a, _L in enumerate((('草原溪鯽', '斑紋泥鰍', '金鱗鯉', '風笛魚', '晨星錦鯉'), ('霧沼鯰', '青苔鱸', '孢子蝦', '幽光燈籠魚', '樹王古鱘'), ('盲眼洞魚', '礦石蟹', '熔岩鰻', '晶鱗魚', '鑽岩巨鯰'),
                         ('冰湖鱒', '雪白鮭', '霜鬚鱈', '極光鱗魚', '冰龍鱘'), ('黑霧鰻', '鐵甲鯰', '影鱗魚', '齒輪蟹', '霧之鱘王'), ('灰石鯉', '運河鱸', '墓園幽魚', '驛站金魚', '王冠錦鯉'),
                         ('書頁魚', '墨汁鰻', '鏡面魚', '封印龜', '時之鱘'), ('溫泉鱒', '火鱗魚', '龍鬚鯉', '雷紋鰻', '幼龍魚'), ('虛空魚', '魔眼鯰', '深淵鰻', '灰晶蝦', '深淵古魚'),
                         ('古城鯉', '誓約鱸', '碎晶魚', '蒼藍鱗魚', '霧之門守魚'))):
    for _i, _n in enumerate(_L):
        MK_ITEMS['FS%d%d' % (_a, _i + 1)] = (_n, 'mat')
# 3.0.3：挖寶（dig303.js）藏寶圖、古代遺物（id＝RL＋地區＋1～5）
MK_ITEMS['MAP37'] = ('藏寶圖', 'mat')
for _a, _L in enumerate([["晨風石斧", "古代牧笛", "風車齒輪", "褪色的旗幟", "野獸王的牙"], ["精靈木雕", "發光的種子", "石環碎片", "騎士團靴釘", "樹王年輪"], ["矮人錘頭", "礦工名牌", "古老壁畫片", "霧晶原石", "巨蟲鱗片"], ["遠征隊營旗", "冰封懷錶", "雪巫面具", "神殿鐘舌", "霜龍鱗"], ["氣候齒輪", "黑騎士徽", "舊肖像框", "引擎核心片", "澤諾斯的筆記頁"], ["王國運糧單", "驛站鈴鐺", "空墓碑拓本", "灰冠十字", "機兵照片"], ["抄寫員羽毛筆", "封存蠟印", "名冊夾頁", "時之懷錶", "守門人斷筆"], ["守燈人提燈", "龍鱗路標", "骨龍指節", "雷鳥羽毛", "巨龍的鱗"], ["工人名牌", "鑽頭碎片", "三百年前的錢幣", "魔眼結晶", "灰白晶石"], ["禁衛隊佩劍", "誓約盔甲片", "碎晶神殿鞋", "灰冠王冠", "門縫的藍光"]]):
    for _i, _n in enumerate(_L):
        MK_ITEMS['RL%d%d' % (_a, _i + 1)] = (_n, 'mat')
def _mk30():
    """3.0 新增可交易：魔物素材 MAT3、珍稀草藥 MAT0z7、地區料理 IT0z5、地區秘藥 IT0z6（從 v6data.js 讀取）"""
    try:
        gd = os.environ.get('RANK_GAME_DIR') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
        raw = open(os.path.join(gd, 'v6data.js'), encoding='utf8').read()
        V = json.loads(raw.split('const V6=', 1)[1].strip().rstrip(';'))
        for x in V.get('MAT3', []):
            MK_ITEMS[x['id']] = (x['n'], 'mat')
        for x in V.get('MAT', []):
            if x['id'].endswith('7'):
                MK_ITEMS[x['id']] = (x['n'], 'mat')
        for x in V.get('CONS', []):
            if x['id'][-1] in '56':
                MK_ITEMS[x['id']] = (x['n'], 'use')
    except Exception as e:
        print('MK 3.0 whitelist load failed', e)
_mk30()
MK_EXCLUDED = ["MAT016", "MAT026", "MAT036", "MAT046", "MAT056", "MAT066", "MAT076", "MAT086", "MAT096", "MAT106", "dust", "mark6", "tok"]   # 明確排除（活動徽章、洗練星塵、首領印記、終局印記）
SCHEMA4 = """
CREATE TABLE IF NOT EXISTS mk_listings(id INTEGER PRIMARY KEY AUTOINCREMENT, seller INTEGER NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('gear','item')),
  gid TEXT, item TEXT NOT NULL, code TEXT NOT NULL, n TEXT NOT NULL, cat TEXT NOT NULL, k TEXT, r INTEGER NOT NULL DEFAULT 0, lv INTEGER NOT NULL DEFAULT 0, setid TEXT, myth TEXT,
  qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 999), unit INTEGER NOT NULL CHECK(unit BETWEEN 1 AND 99999999),
  total INTEGER NOT NULL CHECK(total BETWEEN 10 AND 999999999 AND total=unit*qty), fee INTEGER NOT NULL CHECK(fee>=1), tax INTEGER NOT NULL CHECK(tax>=1 AND tax<total),
  state TEXT NOT NULL CHECK(state IN ('open','sold','cancel','expired')), ver INTEGER NOT NULL DEFAULT 1, buyer INTEGER,
  created INTEGER NOT NULL, expires INTEGER NOT NULL, closed INTEGER, why TEXT,
  CHECK((kind='gear' AND gid IS NOT NULL AND qty=1) OR (kind='item' AND gid IS NULL)),
  CHECK((state='open' AND closed IS NULL) OR (state<>'open' AND closed IS NOT NULL)),
  CHECK((state='sold') = (buyer IS NOT NULL)), CHECK(buyer IS NULL OR buyer<>seller));
CREATE UNIQUE INDEX IF NOT EXISTS ux_mkl_gid ON mk_listings(gid) WHERE state='open';
CREATE INDEX IF NOT EXISTS ix_mkl_open ON mk_listings(state, expires);
CREATE INDEX IF NOT EXISTS ix_mkl_seller ON mk_listings(seller, state);
CREATE TABLE IF NOT EXISTS mk_pending(id INTEGER PRIMARY KEY AUTOINCREMENT, acc_id INTEGER NOT NULL, listing INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK(reason IN ('sold','bought','cancel','expired','admin')), kind TEXT NOT NULL CHECK(kind IN ('gold','gear','item')),
  gold INTEGER NOT NULL DEFAULT 0, item TEXT, gid TEXT, code TEXT, n TEXT, qty INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'new' CHECK(state IN ('new','done')), ts INTEGER NOT NULL, claimed INTEGER,
  CHECK((kind='gold' AND gold>0 AND reason='sold') OR (kind<>'gold' AND gold=0 AND reason<>'sold' AND qty>=1)),
  CHECK((state='new' AND claimed IS NULL) OR (state='done' AND claimed IS NOT NULL)),
  UNIQUE(listing, acc_id, reason));
CREATE UNIQUE INDEX IF NOT EXISTS ux_mkp_goods ON mk_pending(listing) WHERE kind<>'gold';
CREATE UNIQUE INDEX IF NOT EXISTS ux_mkp_gold ON mk_pending(listing) WHERE kind='gold';
CREATE UNIQUE INDEX IF NOT EXISTS ux_mkp_gid ON mk_pending(gid) WHERE state='new' AND gid IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_mkp_acc ON mk_pending(acc_id, state);
CREATE TABLE IF NOT EXISTS mk_log(id INTEGER PRIMARY KEY AUTOINCREMENT, acc_id INTEGER NOT NULL, type TEXT NOT NULL, listing INTEGER, pending INTEGER,
  n TEXT, qty INTEGER, unit INTEGER, total INTEGER, fee INTEGER, tax INTEGER, other INTEGER, note TEXT, ts INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_mklog_acc ON mk_log(acc_id, id);
CREATE TABLE IF NOT EXISTS coop_rooms(id INTEGER PRIMARY KEY AUTOINCREMENT, host INTEGER NOT NULL, guest INTEGER NOT NULL, area INTEGER NOT NULL, mx INTEGER, state TEXT NOT NULL, dmg TEXT NOT NULL DEFAULT '{}', dead TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS field_mobs(area INTEGER NOT NULL, loc INTEGER NOT NULL, slot INTEGER NOT NULL, state TEXT NOT NULL, owner INTEGER, cid INTEGER, until INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(area, loc, slot));
CREATE TABLE IF NOT EXISTS field_presence(acc_id INTEGER PRIMARY KEY, area INTEGER NOT NULL, loc INTEGER NOT NULL, ts INTEGER NOT NULL, name TEXT, lv INTEGER, cls TEXT);
CREATE TABLE IF NOT EXISTS field_msgs(id INTEGER PRIMARY KEY AUTOINCREMENT, area INTEGER NOT NULL, loc INTEGER NOT NULL, kind TEXT NOT NULL, from_id INTEGER, who TEXT, slot INTEGER, text TEXT, ts INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_field_msgs ON field_msgs(area, loc, id);
CREATE TABLE IF NOT EXISTS field_gather(area INTEGER, loc INTEGER, slot INTEGER, uses INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(area, loc, slot));
CREATE TABLE IF NOT EXISTS field_parts(cid INTEGER NOT NULL, acc_id INTEGER NOT NULL, area INTEGER, loc INTEGER, slot INTEGER, dmg INTEGER NOT NULL DEFAULT 0, mx INTEGER, done INTEGER NOT NULL DEFAULT 0, ts INTEGER, PRIMARY KEY(cid, acc_id));
CREATE INDEX IF NOT EXISTS ix_field_parts_acc ON field_parts(acc_id, done);
CREATE TABLE IF NOT EXISTS trades(id INTEGER PRIMARY KEY AUTOINCREMENT, a INTEGER NOT NULL, b INTEGER NOT NULL, state TEXT NOT NULL, oa TEXT NOT NULL DEFAULT '{}', ob TEXT NOT NULL DEFAULT '{}', ca INTEGER, cb INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_trades_a ON trades(a, state);
CREATE INDEX IF NOT EXISTS ix_trades_b ON trades(b, state);
CREATE TABLE IF NOT EXISTS drop_ann(acc_id INTEGER NOT NULL, u INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(acc_id, u));
CREATE TABLE IF NOT EXISTS help_log(day TEXT NOT NULL, helper INTEGER NOT NULL, user INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(day, helper, user));
CREATE TABLE IF NOT EXISTS mk_admin(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, actor TEXT, action TEXT NOT NULL, listing INTEGER, acc_id INTEGER, detail TEXT);
CREATE TRIGGER IF NOT EXISTS tg_mkl_closed BEFORE UPDATE ON mk_listings WHEN OLD.state<>'open'
  BEGIN SELECT RAISE(ABORT, 'mk listing closed'); END;
CREATE TRIGGER IF NOT EXISTS tg_mkl_nodel BEFORE DELETE ON mk_listings WHEN OLD.state='open'
  BEGIN SELECT RAISE(ABORT, 'mk listing open'); END;
CREATE TRIGGER IF NOT EXISTS tg_mkp_done BEFORE UPDATE ON mk_pending WHEN OLD.state<>'new'
  BEGIN SELECT RAISE(ABORT, 'mk pending claimed'); END;
CREATE TRIGGER IF NOT EXISTS tg_mkp_nodel BEFORE DELETE ON mk_pending WHEN OLD.state='new'
  BEGIN SELECT RAISE(ABORT, 'mk pending unclaimed'); END;
"""
def mk_fee(total):
    return max(1, (total + 99) // 100)                               # ceil(1%)，最低 1
def mk_tax(total):
    return max(1, (total * 5 + 99) // 100)                           # ceil(5%)，最低 1
def mk_int(v, lo, hi):
    return type(v) is int and lo <= v <= hi                          # 只接受真正的整數（布林、浮點、字串一律拒絕）
def mk_rl(aid, key, n, sec=60):
    need(MK_NORL or not limited(('mk', key, aid), n, sec), 429, 'rate')
def mk_rid(d):
    rid = d.get('rid')
    need(isinstance(rid, str) and 1 <= len(rid) <= 40, 400, 'bad request')    # 資產操作必帶冪等鍵
def mk_gear_info(g):
    """裝備是否為正式模板；回傳掛單顯示欄位（全部由伺服器從裝備物件推導）"""
    if not isinstance(g, dict):
        return None
    k, lv, r = g.get('k'), g.get('lv'), g.get('r')
    t = MK_TYPES.get(k) if isinstance(k, str) else None
    if not t or type(lv) is not int or not 1 <= lv <= 100 or type(r) is not int or not 0 <= r <= 5:
        return None
    if g.get('id') != '%s_%03d' % (k, lv) or type(g.get('u')) is not int:
        return None
    p = g.get('p')
    return {'code': g['id'], 'n': t[0][min(9, (lv - 1) // 10)] + (' +%d' % p if type(p) is int and 0 < p < 100 else ''), 'cat': t[1], 'k': k, 'r': r, 'lv': lv,
            'set': g.get('set') if isinstance(g.get('set'), str) and g.get('set') else None, 'myth': g.get('my') if isinstance(g.get('my'), str) and g.get('my') else None}
def mk_lv(S):
    return S.get('lv') if type(S.get('lv')) is int else 0
def mk_job_types(S):
    return MK_JOBS.get(S.get('adv')) if isinstance(S.get('adv'), str) and S.get('adv') in MK_JOBS else MK_JOBS.get(S.get('cls') if isinstance(S.get('cls'), str) else '', [])
def mk_gate(c, aid, base, lv=True, check_base=True):
    """資產操作的共同前置：有角色、不在探索中、版本相符、不在掛機、等級足夠（順序固定）"""
    r = char_row(c, aid); need(r, 404, 'no character')
    pi = play_info(c, aid)
    need(not pi, 409, 'in run', {'play': pi})
    if check_base:
        need(type(base) is int and base == r['ver'], 409, 'stale')
    S = json.loads(r['S'])
    need(not S.get('idle'), 409, 'idle')
    if lv:
        need(mk_lv(S) >= MK_LV, 403, 'level')
    return r, S
def mk_name(c, aid, cache=None):
    if cache is not None and aid in cache:
        return cache[aid]
    r = c.execute('SELECT c.name cn, a.disp, a.name FROM accounts a LEFT JOIN chars c ON c.acc_id=a.id WHERE a.id=?', (aid,)).fetchone()
    n = (r['cn'] or r['disp'] or r['name']) if r else '?'
    if cache is not None:
        cache[aid] = n
    return n
def mk_pub(c, r, me_id, cache=None):
    return {'id': r['id'], 'kind': r['kind'], 'item': json.loads(r['item']), 'code': r['code'], 'n': r['n'], 'cat': r['cat'], 'r': r['r'], 'lv': r['lv'],
            'set': r['setid'], 'myth': r['myth'], 'qty': r['qty'], 'unit': r['unit'], 'total': r['total'], 'fee': r['fee'], 'tax': r['tax'], 'state': r['state'], 'ver': r['ver'],
            'seller': {'id': r['seller'], 'name': mk_name(c, r['seller'], cache)}, 'created': r['created'], 'expires': r['expires'], 'closed': r['closed'], 'mine': r['seller'] == me_id}
def mk_log_put(c, aid, typ, m, pending=None, other=None, note=None, t=None, **kw):
    v = {k: (m[k] if m is not None else None) for k in ('n', 'qty', 'unit', 'total', 'fee', 'tax')}; v.update(kw)
    c.execute('INSERT INTO mk_log(acc_id,type,listing,pending,n,qty,unit,total,fee,tax,other,note,ts) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
              (aid, typ, m['id'] if m is not None else kw.get('listing'), pending, v['n'], v['qty'], v['unit'], v['total'], v['fee'], v['tax'], other, note, t or now_ms()))
def mk_gid(c, aid, u, g, ver):
    """賣家這件裝備的唯一 ID；索引缺漏時依正式存檔補登（存檔才是權威）"""
    r = c.execute("SELECT gid FROM items WHERE acc_id=? AND u=? AND state='own'", (aid, u)).fetchone()
    if r:
        return r['gid']
    t = now_ms(); gid = 'G%d-%d' % (aid, u)
    if c.execute('SELECT 1 FROM items WHERE gid=?', (gid,)).fetchone():
        gid = 'G%d-%d-%d' % (aid, u, ver)
        need(not c.execute('SELECT 1 FROM items WHERE gid=?', (gid,)).fetchone(), 409, 'conflict')
    c.execute("INSERT INTO items VALUES(?,?,?,?,?,?,'own',?,?,?)", (gid, aid, u, str(g.get('id'))[:24], int(g.get('r') or 0), int(g.get('lv') or 0), 0, t, t))
    c.execute('INSERT INTO item_log(gid,from_acc,to_acc,action,ver,ts) VALUES(?,?,?,?,?,?)', (gid, None, aid, 'obtain:market_backfill', ver, t))
    return gid
def mk_goods_pending(c, m, acc, reason, t):
    """把掛單的商品放進 acc 的待領取（每張掛單的商品只能離開託管一次：ux_mkp_goods）"""
    cur = c.execute("INSERT INTO mk_pending(acc_id,listing,reason,kind,gold,item,gid,code,n,qty,state,ts) VALUES(?,?,?,?,0,?,?,?,?,?,'new',?)",
                    (acc, m['id'], reason, m['kind'], m['item'], m['gid'], m['code'], m['n'], m['qty'], t))
    if m['kind'] == 'gear':
        n = c.execute("UPDATE items SET acc_id=?, u=NULL, state='pending', updated=? WHERE gid=? AND state='market'", (acc, t, m['gid'])).rowcount
        need(n == 1, 409, 'conflict')
        c.execute('INSERT INTO item_log(gid,from_acc,to_acc,action,ver,ts) VALUES(?,?,?,?,?,?)', (m['gid'], m['seller'], acc, 'market_' + reason, None, t))
    return cur.lastrowid
def mk_close(c, m, state, reason, t, why=None):
    """open → cancel／expired（商品退回賣家待領取）；只會成功一次"""
    n = c.execute("UPDATE mk_listings SET state=?, closed=?, ver=ver+1, why=? WHERE id=? AND state='open'", (state, t, why, m['id'])).rowcount
    need(n == 1, 409, 'sold out')
    pid = mk_goods_pending(c, m, m['seller'], reason, t)
    mk_log_put(c, m['seller'], {'cancel': 'cancel', 'expired': 'expire', 'admin': 'admin'}[reason], m, pending=pid, note=why, t=t)
    return pid
def market_expire(c, t=None, limit=1000):
    """到期掃描（只看伺服器時間）：到期的 open 掛單 → expired，商品進賣家待領取。可重複呼叫，同一張掛單只會處理一次。"""
    t = t or now_ms(); n = 0
    for m in c.execute("SELECT * FROM mk_listings WHERE state='open' AND expires<=? ORDER BY id LIMIT ?", (t, limit)).fetchall():
        mk_close(c, m, 'expired', 'expired', t); n += 1
    return n
def market_legacy_migrate(c):
    """舊交易所（market 表）殘留的 open 掛單：照舊規則退回賣家信箱（mail/claim 仍可領）。資料不刪。"""
    n = 0
    for m in c.execute("SELECT * FROM market WHERE state='open'").fetchall():
        if c.execute("UPDATE market SET state='cancel', closed=? WHERE id=? AND state='open'", (now_ms(), m['id'])).rowcount == 1:
            mail_put(c, m['seller'], 'market_return', 0, m['item'], m['gid'], '交易所改版退回'); n += 1
    return n

def mk_search(c, me, d):
    aid = me['id']; mk_rl(aid, 'search', 90)
    r = char_row(c, aid); need(r, 404, 'no character')
    S = json.loads(r['S']); need(mk_lv(S) >= MK_LV, 403, 'level')
    market_expire(c)
    t = now_ms(); q = ["state='open'", 'expires>?']; a = [t]
    cat = d.get('cat')
    if cat not in (None, '', 'all'):
        need(cat in ('weapon', 'armor', 'acc', 'mat', 'gem', 'use', 'gear', 'item'), 400, 'bad request')
        if cat in ('gear', 'item'):
            q.append('kind=?')
        else:
            q.append('cat=?')
        a.append(cat)
    kw = d.get('q')
    if kw not in (None, ''):
        need(isinstance(kw, str), 400, 'bad request')
        kw = kw.strip()[:20]
        if kw:
            q.append("n LIKE ? ESCAPE '\\'"); a.append('%' + kw.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%')
    gear_only = False
    for key, sql, lo, hi in (('lvMin', 'lv>=?', 0, 100), ('lvMax', 'lv<=?', 0, 100), ('r', 'r>=?', 0, 5)):
        v = d.get(key)
        if v not in (None, ''):
            need(mk_int(v, lo, hi), 400, 'bad request')
            if not (key in ('lvMin', 'r') and v == 0):
                q.append(sql); a.append(v); gear_only = True
    for key, col in (('set', 'setid'), ('myth', 'myth')):
        v = d.get(key)
        need(v in (None, True, False, 0, 1), 400, 'bad request')
        if v:
            q.append(col + ' IS NOT NULL'); gear_only = True
    w = d.get('wear'); need(w in (None, True, False, 0, 1), 400, 'bad request')
    if w:
        ks = mk_job_types(S) or []
        q.append('k IN (%s)' % (','.join('?' * len(ks)) or "''")); a += ks
        q.append('lv<=?'); a.append(mk_lv(S)); gear_only = True
    if gear_only:
        q.append("kind='gear'")                                      # 等級／稀有度／套裝／神話／可穿戴條件只對裝備有意義
    sort = d.get('sort') or 'new'; need(sort in ('new', 'pa', 'pd'), 400, 'bad request')
    order = {'new': 'id DESC', 'pa': 'unit ASC, id ASC', 'pd': 'unit DESC, id ASC'}[sort]
    page = d.get('page'); page = 0 if page in (None, '') else page
    need(mk_int(page, 0, 100000), 400, 'bad request')
    where = ' AND '.join(q)
    total = c.execute('SELECT COUNT(*) n FROM mk_listings WHERE ' + where, a).fetchone()['n']
    rows = c.execute('SELECT * FROM mk_listings WHERE %s ORDER BY %s LIMIT ? OFFSET ?' % (where, order), a + [MK_PAGE, page * MK_PAGE]).fetchall()
    cache = {}
    return 200, {'list': [mk_pub(c, x, aid, cache) for x in rows], 'page': page, 'pages': (total + MK_PAGE - 1) // MK_PAGE, 'total': total, 'now': t}
def mk_mine(c, me, d):
    aid = me['id']; mk_rl(aid, 'mine', 90)
    market_expire(c)
    rows = c.execute("SELECT * FROM mk_listings WHERE seller=? AND (state='open' OR closed>?) ORDER BY (state='open') DESC, id DESC LIMIT 60", (aid, now_ms() - 7 * 86400000)).fetchall()
    cache = {}
    return 200, {'list': [mk_pub(c, x, aid, cache) for x in rows], 'open': sum(1 for x in rows if x['state'] == 'open'), 'max': MK_MAX, 'now': now_ms()}
def mk_sell(c, me, d):
    aid = me['id']; mk_rl(aid, 'sell', 30)
    row, S0 = mk_gate(c, aid, d.get('base'))
    mk_rid(d)
    kind = d.get('kind'); need(kind in ('gear', 'item'), 400, 'not tradable')
    unit = d.get('unit'); need(mk_int(unit, 1, MK_MAX_UNIT), 400, 'bad price')
    if kind == 'gear':
        need(d.get('qty') is None or d.get('qty') == 1 and type(d.get('qty')) is int, 400, 'bad qty'); qty = 1
    else:
        qty = d.get('qty'); need(mk_int(qty, 1, MK_MAX_QTY), 400, 'bad qty')
    total = unit * qty; need(MK_MIN_TOTAL <= total <= MK_MAX_TOTAL, 400, 'bad price')
    fee, tax = mk_fee(total), mk_tax(total)
    need(c.execute("SELECT COUNT(*) n FROM mk_listings WHERE seller=? AND state='open'", (aid,)).fetchone()['n'] < MK_MAX, 409, 'too many listings')
    need(c.execute('SELECT COUNT(*) n FROM mk_listings WHERE seller=? AND created>?', (aid, now_ms() - 86400000)).fetchone()['n'] < (MK_DAY if not MK_NORL else 10 ** 9), 409, 'daily listing limit')   # 測試旗標 MK_NORL 一併關閉每日上架上限（併發測試需要大量上架）
    box = {}
    def pay(S):
        g0 = S.get('gold'); need(type(g0) is int and g0 >= fee, 409, 'not enough gold')
        S['gold'] = g0 - fee
    if kind == 'gear':
        u = d.get('u'); need(type(u) is int and u > 0, 404, 'no item')
        def fn(S):
            need(not S.get('idle'), 409, 'idle')
            g = gear_take(S, u)                                      # 未穿戴、未鎖定、未綁定
            info = mk_gear_info(g); need(info, 400, 'not tradable')
            js = json.dumps(g, ensure_ascii=False, separators=(',', ':')); need(len(js) <= 6000, 400, 'not tradable')
            pay(S); box.update(g=g, info=info, js=js)
        st = char_mutate(c, aid, d.get('base'), fn, 'market_fee', 'list gear u%d @%d fee %d' % (u, total, fee))
        info = box['info']; gid = mk_gid(c, aid, u, box['g'], row['ver'])
        vals = (aid, 'gear', gid, box['js'], info['code'], info['n'], info['cat'], info['k'], info['r'], info['lv'], info['set'], info['myth'])
    else:
        code = d.get('code'); need(isinstance(code, str) and code in MK_ITEMS, 400, 'not tradable')
        def fn(S):
            need(not S.get('idle'), 409, 'idle')
            items = S.get('items'); have = items.get(code) if isinstance(items, dict) else None
            need(type(have) is int and have > 0, 404, 'no item'); need(have >= qty, 409, 'bad qty')
            if have == qty:
                del items[code]
            else:
                items[code] = have - qty
            pay(S)
        st = char_mutate(c, aid, d.get('base'), fn, 'market_fee', 'list %s x%d @%d fee %d' % (code, qty, total, fee))
        nm, cat = MK_ITEMS[code]
        vals = (aid, 'item', None, json.dumps({'code': code, 'n': nm}, ensure_ascii=False, separators=(',', ':')), code, nm, cat, None, 0, 0, None, None)
    t = now_ms()
    cur = c.execute("INSERT INTO mk_listings(seller,kind,gid,item,code,n,cat,k,r,lv,setid,myth,qty,unit,total,fee,tax,state,ver,created,expires) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'open',1,?,?)",
                    vals + (qty, unit, total, fee, tax, t, t + MK_HOURS * 3600000))
    lid = cur.lastrowid
    if kind == 'gear':
        n = c.execute("UPDATE items SET u=NULL, state='market', updated=? WHERE gid=? AND state='own' AND acc_id=?", (t, vals[2], aid)).rowcount
        need(n == 1, 409, 'conflict')
        c.execute('INSERT INTO item_log(gid,from_acc,to_acc,action,ver,ts) VALUES(?,?,?,?,?,?)', (vals[2], aid, aid, 'market_list', st['ver'], t))
    m = c.execute('SELECT * FROM mk_listings WHERE id=?', (lid,)).fetchone()
    mk_log_put(c, aid, 'list', m, t=t)
    return 200, dict(st, listing=lid, fee=fee)
def mk_hist(c, me, d):
    """v24.6 價格歷史（唯讀）：同一個代碼（道具代碼或裝備模板）最近 14 天的成交，依台灣日期分組。只讀已成交的掛單，不含買賣雙方身分。"""
    aid = me['id']; mk_rl(aid, 'hist', 60)
    code = d.get('code'); need(isinstance(code, str) and 0 < len(code) <= 40, 400, 'bad request')
    t = now_ms()
    rows = c.execute("SELECT qty, unit, closed FROM mk_listings WHERE state='sold' AND code=? AND closed>? ORDER BY closed DESC LIMIT 500", (code, t - MK_HIST_DAYS * 86400000)).fetchall()
    days = {}
    for r in rows:
        k = (r['closed'] // 1000 + 8 * 3600) // 86400
        x = days.setdefault(k, {'n': 0, 'qty': 0, 'sum': 0, 'min': None, 'max': None})
        x['n'] += 1; x['qty'] += r['qty']; x['sum'] += r['unit'] * r['qty']
        x['min'] = r['unit'] if x['min'] is None else min(x['min'], r['unit']); x['max'] = r['unit'] if x['max'] is None else max(x['max'], r['unit'])
    out = []
    for k in sorted(days, reverse=True):
        x = days[k]
        out.append({'day': time.strftime('%m-%d', time.gmtime(k * 86400)), 'n': x['n'], 'qty': x['qty'], 'avg': (x['sum'] + x['qty'] // 2) // x['qty'], 'min': x['min'], 'max': x['max']})
    return 200, {'code': code, 'days': out, 'recent': [{'unit': r['unit'], 'qty': r['qty'], 'ts': r['closed']} for r in rows[:10]], 'span': MK_HIST_DAYS}
def mk_cancel(c, me, d):
    aid = me['id']; mk_rl(aid, 'cancel', 30)
    mk_gate(c, aid, d.get('base'), lv=False, check_base=d.get('base') is not None)     # 下架不改存檔：base 有帶才比對
    mk_rid(d)
    lid = d.get('id'); need(mk_int(lid, 1, 2 ** 62), 400, 'bad request')
    m = c.execute('SELECT * FROM mk_listings WHERE id=?', (lid,)).fetchone()
    need(m and m['seller'] == aid, 404, 'no item')
    need(m['state'] == 'open', 409, 'expired' if m['state'] == 'expired' else 'sold out')
    t = now_ms()
    if m['expires'] <= t:                                             # 已過期但尚未掃描：照到期處理（商品一樣回到賣家待領取）
        pid = mk_close(c, m, 'expired', 'expired', t); return 200, {'ok': True, 'pending': pid, 'state': 'expired'}
    pid = mk_close(c, m, 'cancel', 'cancel', t)
    return 200, {'ok': True, 'pending': pid, 'state': 'cancel'}
def mk_buy(c, me, d):
    aid = me['id']; mk_rl(aid, 'buy', 40)
    mk_gate(c, aid, d.get('base'))
    mk_rid(d)
    lid = d.get('id'); need(mk_int(lid, 1, 2 ** 62), 400, 'bad request')
    need(mk_int(d.get('total'), 1, MK_MAX_TOTAL), 400, 'bad price'); need(mk_int(d.get('ver'), 0, 2 ** 31), 400, 'bad request')
    m = c.execute('SELECT * FROM mk_listings WHERE id=?', (lid,)).fetchone()
    need(m, 409, 'sold out')
    t = now_ms()
    if m['state'] == 'expired':
        raise Err(409, 'expired')
    if m['state'] == 'open' and m['expires'] <= t:                    # 尚未掃描也不能買；順便完成到期退回（回傳而非丟例外，讓退回一併提交）
        mk_close(c, m, 'expired', 'expired', t)
        return 409, {'error': 'expired'}
    need(m['state'] == 'open', 409, 'sold out')
    need(m['seller'] != aid, 409, 'self')
    need(d['total'] == m['total'] and d['ver'] == m['ver'], 409, 'price changed', {'total': m['total'], 'ver': m['ver']})
    total, tax = m['total'], m['tax']
    # 先搶下掛單（條件更新，只有一個交易能成功），之後任何失敗（金幣不足、版本不符…）都會整筆回滾
    n = c.execute("UPDATE mk_listings SET state='sold', buyer=?, closed=?, ver=ver+1 WHERE id=? AND state='open' AND ver=? AND total=? AND expires>? AND seller<>?",
                  (aid, t, lid, m['ver'], total, t, aid)).rowcount
    need(n == 1, 409, 'sold out')
    def fn(S):
        need(not S.get('idle'), 409, 'idle')
        g0 = S.get('gold'); need(type(g0) is int and g0 >= total, 409, 'not enough gold')
        S['gold'] = g0 - total
    st = char_mutate(c, aid, d.get('base'), fn, 'market_buy', 'buy #%d %s x%d @%d from %d' % (lid, m['code'], m['qty'], total, m['seller']))
    pid = mk_goods_pending(c, m, aid, 'bought', t)
    cur = c.execute("INSERT INTO mk_pending(acc_id,listing,reason,kind,gold,item,gid,code,n,qty,state,ts) VALUES(?,?,'sold','gold',?,NULL,NULL,?,?,?,'new',?)",
                    (m['seller'], lid, total - tax, m['code'], m['n'], m['qty'], t))
    mk_log_put(c, aid, 'buy', m, pending=pid, other=m['seller'], t=t)
    mk_log_put(c, m['seller'], 'sell', m, pending=cur.lastrowid, other=aid, t=t)
    emit(c, 'a:%d' % m['seller'], 'market', {'kind': 'sold', 'listing': lid, 'n': m['n'], 'gold': total - tax}, aid)
    return 200, dict(st, pending=pid)
def mk_pend_pub(r):
    return {'id': r['id'], 'kind': r['kind'], 'gold': r['gold'], 'item': json.loads(r['item']) if r['item'] else None, 'code': r['code'], 'n': r['n'], 'qty': r['qty'],
            'reason': r['reason'], 'listing': r['listing'], 'ts': r['ts']}
def mk_pending(c, me, d):
    aid = me['id']; mk_rl(aid, 'pending', 90)
    rows = c.execute("SELECT * FROM mk_pending WHERE acc_id=? AND state='new' ORDER BY id LIMIT 200", (aid,)).fetchall()
    return 200, {'list': [mk_pend_pub(r) for r in rows]}
def mk_claim(c, me, d):
    aid = me['id']; mk_rl(aid, 'claim', 40)
    mk_gate(c, aid, d.get('base'), lv=False)
    mk_rid(d)
    ids = d.get('ids'); missing = []
    if ids == 'all':
        rows = c.execute("SELECT * FROM mk_pending WHERE acc_id=? AND state='new' ORDER BY id LIMIT 50", (aid,)).fetchall()
    else:
        need(isinstance(ids, list) and 1 <= len(ids) <= 50 and all(mk_int(i, 1, 2 ** 62) for i in ids) and len(set(ids)) == len(ids), 400, 'bad request')
        rows = c.execute("SELECT * FROM mk_pending WHERE acc_id=? AND state='new' AND id IN (%s) ORDER BY id" % ','.join('?' * len(ids)), [aid] + ids).fetchall()
        have = {r['id'] for r in rows}; missing = [{'id': i, 'why': 'gone'} for i in ids if i not in have]
    need(rows, 404, 'no item')
    done = []; left = []
    def fn(S):
        need(not S.get('idle'), 409, 'idle')
        for r in rows:
            if r['kind'] == 'gold':
                g0 = S.get('gold'); g0 = g0 if type(g0) is int else int(g0 or 0)
                if g0 + r['gold'] > MK_GOLD_MAX:
                    left.append({'id': r['id'], 'why': 'gold cap'}); continue
                S['gold'] = g0 + r['gold']; done.append((r, None))
            elif r['kind'] == 'gear':
                if not isinstance(S.get('gear'), list):
                    S['gear'] = []
                if len(S['gear']) >= MK_BAG:
                    left.append({'id': r['id'], 'why': 'bag full'}); continue
                g = gear_give(S, json.loads(r['item'])); done.append((r, g['u']))     # 物件原樣放回，只重新指定 u
            else:
                if not isinstance(S.get('items'), dict):
                    S['items'] = {}
                cur = S['items'].get(r['code']); cur = cur if type(cur) is int and cur > 0 else 0
                if cur + r['qty'] > MK_STACK:
                    left.append({'id': r['id'], 'why': 'bag full'}); continue
                S['items'][r['code']] = cur + r['qty']; done.append((r, None))
        need(done, 409, 'bag full', {'left': left})                    # 一件都放不進去：不改存檔、待領取原封不動
    st = char_mutate(c, aid, d.get('base'), fn, 'market_claim', 'claim %s' % ','.join(str(r['id']) for r in rows)[:150])
    t = now_ms()
    for r, u in done:
        n = c.execute("UPDATE mk_pending SET state='done', claimed=? WHERE id=? AND acc_id=? AND state='new'", (t, r['id'], aid)).rowcount
        need(n == 1, 409, 'conflict')
        if r['kind'] == 'gear':
            n = c.execute("UPDATE items SET acc_id=?, u=?, state='own', updated=? WHERE gid=? AND state='pending' AND acc_id=?", (aid, u, t, r['gid'], aid)).rowcount
            need(n == 1, 409, 'conflict')
            c.execute('INSERT INTO item_log(gid,from_acc,to_acc,action,ver,ts) VALUES(?,?,?,?,?,?)', (r['gid'], aid, aid, 'market_claim', st['ver'], t))
        mk_log_put(c, aid, 'claim', None, pending=r['id'], note=r['reason'], t=t, listing=r['listing'], n=r['n'], qty=r['qty'], total=r['gold'] or None)
    return 200, dict(st, done=[r['id'] for r, u in done], left=left + missing)
def mk_log(c, me, d):
    aid = me['id']; mk_rl(aid, 'log', 90)
    rows = c.execute('SELECT l.*, p.state ps FROM mk_log l LEFT JOIN mk_pending p ON p.id=l.pending WHERE l.acc_id=? ORDER BY l.id DESC LIMIT 100', (aid,)).fetchall()
    cache = {}; out = []
    for r in rows:
        o = {'id': r['id'], 'type': r['type'], 'n': r['n'], 'qty': r['qty'], 'unit': r['unit'], 'total': r['total'], 'fee': r['fee'], 'tax': r['tax'], 'ts': r['ts'],
             'listing': r['listing'], 'claimed': r['type'] == 'claim' or r['ps'] == 'done'}
        if r['other']:
            o['other'] = {'name': mk_name(c, r['other'], cache)}
        if r['note']:
            o['note'] = r['note']
        out.append(o)
    return 200, {'list': out}

# ---------- 交易所管理（tools/db_admin.py 使用；每個動作都寫 mk_admin 稽核列） ----------
def mk_admin_put(c, actor, action, listing=None, acc=None, detail=None):
    c.execute('INSERT INTO mk_admin(ts,actor,action,listing,acc_id,detail) VALUES(?,?,?,?,?,?)', (now_ms(), str(actor)[:40], action, listing, acc, (detail or '')[:500]))
def market_admin_delist(c, lid, reason, actor='cli'):
    """強制下架：商品退回賣家待領取（reason='admin'），不沒收、不退上架費"""
    m = c.execute('SELECT * FROM mk_listings WHERE id=?', (int(lid),)).fetchone()
    need(m, 404, 'no item'); need(m['state'] == 'open', 409, 'sold out')
    pid = mk_close(c, m, 'cancel', 'admin', now_ms(), why=('admin: ' + str(reason))[:200])
    mk_admin_put(c, actor, 'delist', m['id'], m['seller'], str(reason))
    return pid
def market_pause(on, actor='cli'):
    """暫停＝把 flags.json 的 market 設為 false（託管與待領取完全不動；pending／claim／cancel 仍可用）"""
    p = os.path.join(HERE, 'flags.json')
    try:
        with open(p, encoding='utf-8') as fp:
            f = json.load(fp)
        if not isinstance(f, dict):
            f = {}
    except Exception:
        f = {}
    f['market'] = not on
    with open(p + '.tmp', 'w', encoding='utf-8') as fp:
        json.dump(f, fp)
    os.replace(p + '.tmp', p)
    with tx() as c:
        mk_admin_put(c, actor, 'pause' if on else 'resume', detail='flags.market=%s' % (not on))
    return flags().get('market')
def market_stats(c):
    g = lambda s, a=(): c.execute(s, a).fetchone()[0] or 0
    fees = g('SELECT SUM(fee) FROM mk_listings'); taxes = g("SELECT SUM(tax) FROM mk_listings WHERE state='sold'")
    return {'listings': g('SELECT COUNT(*) FROM mk_listings'), 'open': g("SELECT COUNT(*) FROM mk_listings WHERE state='open'"),
            'sold': g("SELECT COUNT(*) FROM mk_listings WHERE state='sold'"), 'cancel': g("SELECT COUNT(*) FROM mk_listings WHERE state='cancel'"),
            'expired': g("SELECT COUNT(*) FROM mk_listings WHERE state='expired'"),
            'volume': g("SELECT SUM(total) FROM mk_listings WHERE state='sold'"), 'fees': fees, 'taxes': taxes, 'recycled': fees + taxes,
            'escrow_gear': g("SELECT COUNT(*) FROM mk_listings WHERE state='open' AND kind='gear'"), 'escrow_item_qty': g("SELECT SUM(qty) FROM mk_listings WHERE state='open' AND kind='item'"),
            'escrow_ask': g("SELECT SUM(total) FROM mk_listings WHERE state='open'"),
            'pending_rows': g("SELECT COUNT(*) FROM mk_pending WHERE state='new'"), 'pending_gold': g("SELECT SUM(gold) FROM mk_pending WHERE state='new'"),
            'pending_gear': g("SELECT COUNT(*) FROM mk_pending WHERE state='new' AND kind='gear'"), 'pending_item_qty': g("SELECT SUM(qty) FROM mk_pending WHERE state='new' AND kind='item'"),
            'claimed_gold': g("SELECT SUM(gold) FROM mk_pending WHERE state='done'")}
def market_flagged(c, gold=500000, pair=3, freq=20):
    """異常交易標記（只列出，不處分）：高價成交、同一對買賣雙方 24 小時內多次成交、單一帳號 1 小時內高頻成交"""
    out = []
    for m in c.execute("SELECT * FROM mk_listings WHERE state='sold' AND total>=? ORDER BY id DESC LIMIT 200", (gold,)):
        out.append({'flag': 'high price', 'listing': m['id'], 'seller': m['seller'], 'buyer': m['buyer'], 'n': m['n'], 'qty': m['qty'], 'total': m['total'], 'ts': m['closed']})
    t = now_ms()
    for r in c.execute("SELECT seller, buyer, COUNT(*) n, SUM(total) g FROM mk_listings WHERE state='sold' AND closed>? GROUP BY seller, buyer HAVING n>=? ORDER BY n DESC LIMIT 200", (t - 86400000, pair)):
        out.append({'flag': 'pair frequency', 'seller': r['seller'], 'buyer': r['buyer'], 'trades': r['n'], 'total': r['g']})
    for col in ('seller', 'buyer'):
        for r in c.execute("SELECT %s a, COUNT(*) n, SUM(total) g FROM mk_listings WHERE state='sold' AND closed>? GROUP BY %s HAVING n>=? ORDER BY n DESC LIMIT 200" % (col, col), (t - 3600000, freq)):
            out.append({'flag': 'high frequency ' + col, 'acc': r['a'], 'trades': r['n'], 'total': r['g']})
    return out
def market_audit(c):
    """資產守恆檢查。回傳 {'ok', 'issues':[…], 'warn':[…], 'stats':{…}}
    1 open 掛單：託管存在（裝備 items.state='market' 且屬於賣家；物品數量與白名單）且沒有任何待領取列
    2 已關閉掛單：sold＝賣家金幣列（total−tax）＋買家商品列各一；cancel／expired＝賣家商品退回列一筆；內容與掛單一致
    3 裝備 gid 不會同時出現在兩處（open 掛單／未領取列／玩家持有）
    4 金幣：ledger 中交易所相關金流總和 ＝ −(上架費＋成交稅) − 未領取的賣家所得；待領取金幣總額＝Σ(total−tax)"""
    bad = []; warn = []
    P = {}
    for p in c.execute('SELECT * FROM mk_pending'):
        P.setdefault(p['listing'], []).append(p)
    L = {}
    for m in c.execute('SELECT * FROM mk_listings'):
        L[m['id']] = m; ps = P.get(m['id'], [])
        if m['fee'] != mk_fee(m['total']) or m['tax'] != mk_tax(m['total']) or m['total'] != m['unit'] * m['qty']:
            bad.append('listing %d fee/tax/total arithmetic' % m['id'])
        if m['state'] == 'open':
            if ps:
                bad.append('open listing %d has pending rows' % m['id'])
            if m['kind'] == 'gear':
                it = c.execute('SELECT * FROM items WHERE gid=?', (m['gid'],)).fetchone()
                if not it or it['state'] != 'market' or it['acc_id'] != m['seller']:
                    bad.append('open listing %d escrow gear %s not in market state' % (m['id'], m['gid']))
                if not mk_gear_info(json.loads(m['item'])):
                    bad.append('open listing %d gear object invalid' % m['id'])
            elif m['code'] not in MK_ITEMS:
                bad.append('open listing %d item %s not whitelisted' % (m['id'], m['code']))
            continue
        goods = [p for p in ps if p['kind'] != 'gold']; gold = [p for p in ps if p['kind'] == 'gold']
        if len(goods) != 1:
            bad.append('closed listing %d has %d goods rows' % (m['id'], len(goods))); continue
        g = goods[0]
        if g['kind'] != m['kind'] or g['qty'] != m['qty'] or g['code'] != m['code'] or g['item'] != m['item'] or g['gid'] != m['gid']:
            bad.append('listing %d goods row differs from listing' % m['id'])
        if m['state'] == 'sold':
            if g['acc_id'] != m['buyer'] or g['reason'] != 'bought':
                bad.append('sold listing %d goods not with buyer' % m['id'])
            if len(gold) != 1 or gold[0]['acc_id'] != m['seller'] or gold[0]['gold'] != m['total'] - m['tax'] or gold[0]['reason'] != 'sold':
                bad.append('sold listing %d proceeds row wrong' % m['id'])
            if m['buyer'] == m['seller']:
                bad.append('sold listing %d self trade' % m['id'])
        else:
            if gold:
                bad.append('unsold listing %d has gold row' % m['id'])
            want = ('expired',) if m['state'] == 'expired' else ('cancel', 'admin')
            if g['acc_id'] != m['seller'] or g['reason'] not in want:
                bad.append('%s listing %d goods not returned to seller' % (m['state'], m['id']))
    for lid in P:
        if lid not in L:
            bad.append('pending rows for unknown listing %d' % lid)
    # 裝備位置
    open_g = {}
    for m in L.values():
        if m['state'] == 'open' and m['kind'] == 'gear':
            if m['gid'] in open_g:
                bad.append('gid %s in two open listings' % m['gid'])
            open_g[m['gid']] = m['id']
    pend_g = {}
    for ps in P.values():
        for p in ps:
            if p['kind'] == 'gear' and p['state'] == 'new':
                if p['gid'] in pend_g or p['gid'] in open_g:
                    bad.append('gid %s in two places' % p['gid'])
                pend_g[p['gid']] = p
                it = c.execute('SELECT * FROM items WHERE gid=?', (p['gid'],)).fetchone()
                if not it or it['state'] != 'pending' or it['acc_id'] != p['acc_id']:
                    bad.append('pending %d gear %s not in pending state' % (p['id'], p['gid']))
    legacy = {r['gid'] for r in c.execute("SELECT gid FROM mail WHERE state='new' AND gid IS NOT NULL")} | {r['gid'] for r in c.execute("SELECT gid FROM market WHERE state='open'")}
    for it in c.execute("SELECT gid, state FROM items WHERE state IN ('market','pending')"):
        if it['state'] == 'market' and it['gid'] not in open_g and it['gid'] not in legacy:
            bad.append('items %s state market without open listing' % it['gid'])
        if it['state'] == 'pending' and it['gid'] not in pend_g:
            bad.append('items %s state pending without pending row' % it['gid'])
    for r in c.execute("SELECT acc_id, S FROM chars"):
        try:
            _S = json.loads(r['S']); _wh = ((_S.get('npc') or {}).get('wh') or {}) if isinstance(_S.get('npc'), dict) else {}
            us = [g.get('u') for L in (_S.get('gear'), _S.get('gbox'), _wh.get('g') if isinstance(_wh, dict) else None) for g in (L or []) if isinstance(g, dict)]   # v24.1.1：背包＋待領箱＋倉庫
        except Exception:
            bad.append('char %d save unreadable' % r['acc_id']); continue
        if len(us) != len(set(us)):
            bad.append('char %d duplicate gear u' % r['acc_id'])
        own = {x['u'] for x in c.execute("SELECT u FROM items WHERE acc_id=? AND state='own'", (r['acc_id'],))}
        if own - set(us):
            bad.append('char %d items index lists gear not in save: %s' % (r['acc_id'], sorted(own - set(us))[:5]))
        if set(us) - own:
            warn.append('char %d has %d gear without items index row' % (r['acc_id'], len(set(us) - own)))
    # 金幣
    g = lambda s: c.execute(s).fetchone()[0] or 0
    led = g("SELECT SUM(delta) FROM ledger WHERE kind IN ('market_fee','market_buy','market_claim')")
    fees = g('SELECT SUM(fee) FROM mk_listings'); taxes = g("SELECT SUM(tax) FROM mk_listings WHERE state='sold'"); vol = g("SELECT SUM(total) FROM mk_listings WHERE state='sold'")
    pg_new = g("SELECT SUM(gold) FROM mk_pending WHERE state='new'"); pg_done = g("SELECT SUM(gold) FROM mk_pending WHERE state='done'")
    if pg_new + pg_done != vol - taxes:
        bad.append('proceeds rows %d != volume-taxes %d' % (pg_new + pg_done, vol - taxes))
    if led != -(fees + taxes) - pg_new:
        bad.append('ledger market sum %d != -(fees %d + taxes %d) - unclaimed %d' % (led, fees, taxes, pg_new))
    for k, s in (('market_fee', "SELECT -SUM(fee) FROM mk_listings"), ('market_buy', "SELECT -SUM(total) FROM mk_listings WHERE state='sold'"), ('market_claim', "SELECT SUM(gold) FROM mk_pending WHERE state='done'")):
        a = g("SELECT SUM(delta) FROM ledger WHERE kind='%s'" % k); b = g(s)
        if a != b:
            bad.append('ledger %s sum %d != %d' % (k, a, b))
    return {'ok': not bad, 'issues': bad, 'warn': warn,
            'stats': {'ledger': led, 'fees': fees, 'taxes': taxes, 'volume': vol, 'unclaimed_gold': pg_new, 'claimed_gold': pg_done, 'open': len([1 for m in L.values() if m['state'] == 'open']), 'listings': len(L)}}

def mail_put(c, aid, kind, gold, item, gid, note):
    c.execute("INSERT INTO mail(acc_id,kind,gold,item,gid,note,state,created) VALUES(?,?,?,?,?,?,'new',?)", (aid, kind, int(gold or 0), item, gid, note, now_ms()))
def f_mail(c, me, d, act):
    aid = me['id']
    if act == 'list':
        rows = c.execute("SELECT * FROM mail WHERE acc_id=? AND state='new' ORDER BY id LIMIT 50", (aid,)).fetchall()
        return 200, {'list': [{'id': r['id'], 'kind': r['kind'], 'gold': r['gold'], 'item': json.loads(r['item']) if r['item'] else None, 'note': r['note'], 'ts': r['created']} for r in rows]}
    if act == 'claim':
        rows = c.execute("SELECT * FROM mail WHERE acc_id=? AND state='new' ORDER BY id LIMIT 20", (aid,)).fetchall()
        need(rows, 404, 'empty'); got = []
        def fn(S):
            for r in rows:
                if r['gold']:
                    S['gold'] = int(S.get('gold') or 0) + r['gold']
                if r['item']:
                    g = gear_give(S, json.loads(r['item'])); got.append((r, g))
        st = char_mutate(c, aid, d.get('base'), fn, 'mail', 'claim %d' % len(rows))
        for r, g in got:
            if r['gid']:
                item_move(c, r['gid'], aid, aid, g['u'], 'own', 'mail')
        c.execute("UPDATE mail SET state='done', claimed=? WHERE id IN (%s)" % ','.join(str(r['id']) for r in rows), (now_ms(),))
        return 200, dict(st, n=len(rows))
    raise Err(404, 'not found')

def f_daily(c, me, d, act):
    aid = me['id']; day = tw_day()
    if act == 'info':
        r = c.execute('SELECT * FROM daily WHERE acc_id=? AND day=?', (aid, day)).fetchone()
        return 200, {'day': day, 'claimed': bool(r)}
    need(not c.execute('SELECT 1 FROM daily WHERE acc_id=? AND day=?', (aid, day)).fetchone(), 409, 'claimed')
    prev = c.execute('SELECT streak FROM daily WHERE acc_id=? AND day=?', (aid, day_add(day, -1))).fetchone()
    streak = (prev['streak'] if prev else 0) % 7 + 1; box = {}
    def fn(S):
        g = (50 + int(S.get('lv') or 1) * 10) * (2 if streak == 7 else 1)
        S['gold'] = int(S.get('gold') or 0) + g; box['g'] = g
    st = char_mutate(c, aid, d.get('base'), fn, 'daily', 'day %s streak %d' % (day, streak))
    c.execute('INSERT INTO daily VALUES(?,?,?,?,?)', (aid, day, box['g'], streak, now_ms()))
    return 200, dict(st, reward=box['g'], streak=streak)

ERRLOG_MAX = 1_000_000
def srv_err_log(api, aid, rid, e):
    """伺服器端錯誤紀錄：時間、操作、帳號 id、請求 ID、錯誤原因與精簡堆疊。不記錄 token、密碼、金鑰與請求內容；超過 1MB 輪替一次（只保留一份舊檔）"""
    try:
        import traceback
        p = os.path.join(HERE, 'server_errors.log')
        try:
            if os.path.getsize(p) > ERRLOG_MAX:
                os.replace(p, p + '.1')
        except OSError:
            pass
        tb = traceback.extract_tb(e.__traceback__)[-4:]
        line = json.dumps({'ts': time.strftime('%Y-%m-%d %H:%M:%S'), 'api': str(api)[:40], 'acc': int(aid) if aid else None, 'rid': (str(rid)[:40] if rid else None),
                           'err': type(e).__name__, 'msg': re.sub(r'(?i)(token|password|passwd|secret|key|authorization|cookie)\s*[=:]\s*\S+', r'\1=[redacted]', str(e))[:300], 'at': ['%s:%d %s' % (os.path.basename(x.filename), x.lineno, x.name) for x in tb]}, ensure_ascii=False)
        with open(p, 'a', encoding='utf-8') as fp:
            fp.write(line + '\n')
    except Exception:
        pass
# ---------- v24.6 組隊副本（好友快照）：只借用好友或同公會成員的「等級與職業」，戰鬥由 AI 操作 ----------
HELP_DAY = 5                                                         # 每位玩家每天最多領 5 次支援獎勵（不同借用者）
HELP_ROLE = {'knight': 'tank', 'templar': 'tank', 'swordsman': 'tank', 'cleric': 'heal', 'bishop': 'heal'}
def help_cands(c, aid):
    ids = [r['b'] for r in c.execute("SELECT b FROM rel WHERE a=? AND state='ok'", (aid,))]
    gm = c.execute('SELECT gid FROM gmembers WHERE acc_id=?', (aid,)).fetchone()
    if gm:
        ids += [r['acc_id'] for r in c.execute('SELECT acc_id FROM gmembers WHERE gid=?', (gm['gid'],))]
    out, seen, day = [], set(), tw_day()
    for h in ids:
        if h == aid or h in seen or blocked_either(c, aid, h):
            continue
        seen.add(h)
        r = c.execute('SELECT c.S, a.name FROM chars c JOIN accounts a ON a.id=c.acc_id WHERE c.acc_id=?', (h,)).fetchone()
        if not r:
            continue
        try:
            S = json.loads(r['S']); lv = int(S.get('lv') or 1); job = str(S.get('adv') or S.get('cls') or '')
        except Exception:
            continue
        if not (1 <= lv <= 100) or not re.fullmatch(r'[a-z]{3,12}', job):
            continue
        used = c.execute('SELECT COUNT(*) n FROM help_log WHERE day=? AND helper=?', (day, h)).fetchone()['n']
        out.append({'id': h, 'n': clean(S.get('name') or r['name'], 16) or '冒險者', 'lv': lv, 'cls': job, 'role': HELP_ROLE.get(job, 'dps'), 'used': used})
    return out
def help_snap(c, aid, hid):
    need(type(hid) is int and hid > 0, 400, 'bad help')
    for x in help_cands(c, aid):
        if x['id'] == hid:
            return {'id': x['id'], 'n': x['n'], 'lv': x['lv'], 'cls': x['cls'], 'role': x['role']}
    raise Err(403, 'not friend')
def help_reward(c, aid, snap, t):
    """借用成功：被借用者每天最多 5 位不同借用者各領一次支援獎勵（金幣，透過信箱領取）"""
    day = tw_day()
    if c.execute('SELECT 1 FROM help_log WHERE day=? AND helper=? AND user=?', (day, snap['id'], aid)).fetchone():
        return False
    if c.execute('SELECT COUNT(*) n FROM help_log WHERE day=? AND helper=?', (day, snap['id'])).fetchone()['n'] >= HELP_DAY:
        return False
    c.execute('INSERT INTO help_log(day,helper,user,ts) VALUES(?,?,?,?)', (day, snap['id'], aid, t))
    mail_put(c, snap['id'], 'help', 30 * snap['lv'], None, None, '%s 借用你的角色挑戰副本（支援獎勵）' % field_name(c, aid))
    return True
def f_help_cands(c, me, d):
    return 200, {'list': help_cands(c, me['id']), 'day': HELP_DAY}
# ---------- v24.6 兩人即時共鬥首領：首領 HP 由伺服器合計，兩人各自用單機版引擎戰鬥 ----------
COOP_TTL = 30 * 60 * 1000                                            # 房間 30 分鐘沒更新就失效
COOP_MUL = 2.2                                                       # 共鬥首領 HP ＝ 一般首領 ×2.2（遊戲端套用；伺服器只記錄房主開打時的實際值）
def coop_room(c, rid, aid):
    r = c.execute('SELECT * FROM coop_rooms WHERE id=?', (rid,)).fetchone()
    need(r and aid in (r['host'], r['guest']), 404, 'no room')
    return r
def coop_active(c, aid):
    return c.execute("SELECT * FROM coop_rooms WHERE (host=? OR guest=?) AND state IN ('wait','ready','fight') AND updated>? ORDER BY id DESC LIMIT 1", (aid, aid, now_ms() - COOP_TTL)).fetchone()
def coop_pub(c, r, aid):
    other = r['guest'] if aid == r['host'] else r['host']
    dmg = json.loads(r['dmg']); tot = sum(int(v) for v in dmg.values())
    return {'id': r['id'], 'host': aid == r['host'], 'partner': {'id': other, 'n': field_name(c, other)}, 'area': r['area'], 'tgt': r['tgt'] if 'tgt' in r.keys() else '', 'state': r['state'],
            'max': r['mx'], 'hp': max(0, (r['mx'] or 0) - tot) if r['mx'] else None, 'mine': int(dmg.get(str(aid), 0)), 'dead': json.loads(r['dead']), 'updated': r['updated']}
def coop_cleared(c, aid, area):
    r = c.execute('SELECT S FROM chars WHERE acc_id=?', (aid,)).fetchone()
    try:
        cl = json.loads(r['S']).get('cleared') or {}
    except Exception:
        return False
    return bool(cl.get(str(area)) or (isinstance(cl, list) and area < len(cl) and cl[area]))
def f_coop(c, me, d, act):
    aid = me['id']; t = now_ms()
    if act == 'list':
        r = coop_active(c, aid)
        return 200, {'room': coop_pub(c, r, aid) if r else None}
    if act == 'create':
        fid = d.get('friend'); area = d.get('area'); tgt = d.get('tgt') or ''
        need(type(area) is int and 0 <= area <= 9, 400, 'bad area')
        need(isinstance(tgt, str) and (tgt == '' or re.fullmatch(r'[0-5]\|\d{1,2}', tgt)), 400, 'bad target')
        need(type(fid) is int and any(x['id'] == fid for x in help_cands(c, aid)), 403, 'not friend')
        need(not coop_active(c, aid), 409, 'in room'); need(not coop_active(c, fid), 409, 'partner busy')
        if not tgt:
            need(coop_cleared(c, aid, area) and coop_cleared(c, fid, area), 409, 'not cleared')   # 大區首領：兩人都要打倒過；地圖精英以上不限
        cur = c.execute("INSERT INTO coop_rooms(host,guest,area,tgt,state,created,updated) VALUES(?,?,?,?,'wait',?,?)", (aid, fid, area, tgt, t, t))
        emit(c, 'a:%d' % fid, 'coop', {'room': cur.lastrowid, 'from': pub(acc_by_id(c, aid))}, aid)   # 對方的線上通知（online9 收到後提示）
        return 200, {'room': coop_pub(c, c.execute('SELECT * FROM coop_rooms WHERE id=?', (cur.lastrowid,)).fetchone(), aid)}
    rid = d.get('id'); need(type(rid) is int, 400, 'bad request'); r = coop_room(c, rid, aid)
    need(r['updated'] > t - COOP_TTL, 409, 'expired')
    if act == 'join':
        need(aid == r['guest'] and r['state'] == 'wait', 409, 'bad state')
        c.execute("UPDATE coop_rooms SET state='ready', updated=? WHERE id=?", (t, rid))
    elif act == 'leave':
        need(r['state'] in ('wait', 'ready'), 409, 'in fight')
        c.execute("UPDATE coop_rooms SET state='cancel', updated=? WHERE id=?", (t, rid))
    else:
        raise Err(404, 'not found')
    return 200, {'room': coop_pub(c, c.execute('SELECT * FROM coop_rooms WHERE id=?', (rid,)).fetchone(), aid)}
def coop_start_snap(c, aid, rid):
    """play_start(coopStart)：房主先開打（確定首領 HP），隊員在房主開打後才能進場"""
    need(type(rid) is int, 400, 'bad coop'); r = coop_room(c, rid, aid)
    need(r['state'] in ('ready', 'fight') and r['updated'] > now_ms() - COOP_TTL, 409, 'bad state')
    if aid == r['host']:
        need(r['state'] == 'ready', 409, 'bad state')
    else:
        need(r['state'] == 'fight' and r['mx'], 409, 'wait host')
        need(str(aid) not in json.loads(r['dmg']) and str(aid) not in json.loads(r['dead']), 409, 'bad state')   # 每人只能進場一次
    other = r['guest'] if aid == r['host'] else r['host']
    return {'room': r['id'], 'area': r['area'], 'tgt': r['tgt'] if 'tgt' in r.keys() else '', 'max': r['mx'], 'n': field_name(c, other), 'host': aid == r['host']}
def coop_after_step(aid, snap, view):
    """每段結束：記下自己對首領的累計傷害；房主第一段記下首領 HP 上限；勝利或兩人都倒下就結束房間"""
    cv = (view or {}).get('coop') if isinstance(view, dict) else None
    if not isinstance(cv, dict):
        return
    with tx() as c:
        r = c.execute('SELECT * FROM coop_rooms WHERE id=?', (snap['room'],)).fetchone()
        if not r or r['state'] not in ('ready', 'fight'):
            return
        dmg = json.loads(r['dmg']); dead = json.loads(r['dead'])
        dv = cv.get('d'); mx = cv.get('max')
        if type(dv) is int and 0 <= dv:
            dmg[str(aid)] = max(int(dmg.get(str(aid), 0)), dv)
        if cv.get('dead'):
            dead[str(aid)] = 1
        st = 'fight'; mxv = r['mx']
        if aid == r['host'] and not mxv and type(mx) is int and mx > 0:
            mxv = mx
        if mxv and sum(int(v) for v in dmg.values()) >= mxv:
            st = 'win'
        elif len(dead) >= 2:
            st = 'fail'
        c.execute('UPDATE coop_rooms SET mx=?, state=?, dmg=?, dead=?, updated=? WHERE id=?', (mxv, st, json.dumps(dmg), json.dumps(dead), now_ms(), r['id']))
def coop_partner_dmg(aid, snap):
    with tx() as c:
        r = c.execute('SELECT * FROM coop_rooms WHERE id=?', (snap['room'],)).fetchone()
        if not r:
            return None
        other = r['guest'] if aid == r['host'] else r['host']
        return '%d|%d' % (int(json.loads(r['dmg']).get(str(other), 0)), 1 if str(other) in json.loads(r['dead']) else 0)   # 3.0.2：附帶隊友是否倒下（首領只會攻擊還站著的人）
# ---------- v24.6 MMO 野外：全服共用的魔物實體（伺服器只記狀態；怪物種類與等級由遊戲依格位決定） ----------
FIELD_LAYOUT = {j: 'N' * 27 + ('EE' if j >= 4 else 'E') + 'SB' + 'GG' for j in range(6)}   # GG＝礦脈、藥草叢（全服共用，採完 10 分鐘重生）
FIELD_LAYOUT[7] = 'N' * 27 + 'E' + 'SB' + 'GG'                         # 3.0.4：地點 7＝岔路區域（map304b.js FIELDLAY6[7]）
FIELD_LAYOUT[6] = 'W'                                                # 地點 6＝世界首領（每 2 小時輪到一個大地區，出現 30 分鐘，全服一起打）
WB_PERIOD, WB_OPEN, WB_PARTY = 7200000, 1800000, 20
FIELD_GATHER_USES = 3
def wb_state(area, t):
    """世界首領排程：回傳 (現在開放中?, 本次結束時間, 下次開放時間)"""
    w = t // WB_PERIOD; ws = w * WB_PERIOD
    if w % 10 == area and t - ws < WB_OPEN:
        return True, ws + WB_OPEN, ws
    k = 1
    while (w + k) % 10 != area:
        k += 1
    return False, 0, (w + k) * WB_PERIOD   # 地點 5＝隱藏區域   # 3.0：每大地區 5 個區域＝地點；與 npc8.js FIELDLAY6 相同（N 普通、E 精英、S 稀有、B 首領）
FIELD_RESPAWN = {'N': 60000, 'E': 300000, 'S': 1800000, 'B': 900000, 'W': WB_PERIOD, 'G': 600000}   # 打倒後重生時間（毫秒）：稀有 30 分鐘
FIELD_LOCK = 10 * 60 * 1000                                          # 鎖定上限：戰鬥卡住或斷線時最多 10 分鐘自動釋放
def field_key(v):
    """'area|loc|slot' → (area, loc, slot)；格式或範圍不對回傳 None"""
    try:
        a, l, sl = (int(x) for x in str(v).split('|')[:3])
    except Exception:
        return None
    if not (0 <= a <= 9 and l in FIELD_LAYOUT and 0 <= sl < len(FIELD_LAYOUT[l])):
        return None
    return a, l, sl
def field_rows(c, area, loc, t):
    out = []
    for sl, kd in enumerate(FIELD_LAYOUT[loc]):
        r = c.execute('SELECT * FROM field_mobs WHERE area=? AND loc=? AND slot=?', (area, loc, sl)).fetchone()
        st, own, until = (r['state'], r['owner'], r['until']) if r else ('alive', None, 0)
        if st in ('fight', 'dead') and until <= t:
            st, own = 'alive', None
        if kd == 'W':
            op, end, nxt = wb_state(area, t)
            if not op:
                st, own, until = 'dead', None, nxt
            elif st == 'dead' and until > end:
                until = end
        row = {'slot': sl, 'k': kd, 'st': st, 'own': own, 'left': max(0, until - t) if st == 'dead' else 0}
        if kd == 'G':                                                # 採集點：可採 3 次才枯竭
            g = c.execute('SELECT uses FROM field_gather WHERE area=? AND loc=? AND slot=?', (area, loc, sl)).fetchone()
            row['left_uses'] = FIELD_GATHER_USES - (g['uses'] if g and st != 'dead' else 0)
        out.append(row)
    return out
FIELD_PARTY = 4                                                      # 同一隻魔物最多 4 人一起打
def field_claim(aid, key):
    """搶怪：活著且沒人在打才鎖給這位玩家（同時登記為第一位參與者）；回傳 claim id 或 None"""
    a, l, sl = key; t = now_ms()
    with tx() as c:
        st = field_rows(c, a, l, t)[sl]
        if st['st'] != 'alive':
            return None
        cid = t * 10 + (aid % 10)
        c.execute("INSERT OR REPLACE INTO field_mobs(area,loc,slot,state,owner,cid,until) VALUES(?,?,?,'fight',?,?,?)", (a, l, sl, aid, cid, t + FIELD_LOCK))
        c.execute('INSERT OR REPLACE INTO field_parts(cid,acc_id,area,loc,slot,dmg,done,ts) VALUES(?,?,?,?,?,0,0,?)', (cid, aid, a, l, sl, t))
        return cid
def field_join(aid, key):
    """加入別人正在打的魔物：同一隻、HP 上限已知、人數未滿；回傳 (cid, 上限) 或 None"""
    a, l, sl = key; t = now_ms()
    with tx() as c:
        r = c.execute("SELECT * FROM field_mobs WHERE area=? AND loc=? AND slot=? AND state='fight' AND until>?", (a, l, sl, t)).fetchone()
        if not r or r['owner'] == aid:
            return None
        ps = c.execute('SELECT * FROM field_parts WHERE cid=?', (r['cid'],)).fetchall()
        mx = next((p['mx'] for p in ps if p['mx']), None)
        if not mx or len(ps) >= (WB_PARTY if FIELD_LAYOUT[l][sl] == 'W' else FIELD_PARTY) or any(p['acc_id'] == aid for p in ps) or not any(not p['done'] for p in ps):
            return None
        c.execute('INSERT INTO field_parts(cid,acc_id,area,loc,slot,dmg,mx,done,ts) VALUES(?,?,?,?,?,0,?,0,?)', (r['cid'], aid, a, l, sl, mx, t))
        return r['cid'], mx
def field_sync(aid):
    """這位玩家目前一起打的魔物：其他人的累計傷害（插在這段最前面，寫進紀錄）"""
    with tx() as c:
        p = c.execute('SELECT * FROM field_parts WHERE acc_id=? AND done=0 ORDER BY ts DESC LIMIT 1', (aid,)).fetchone()
        if not p:
            return None
        n = c.execute('SELECT COUNT(*) n, COALESCE(SUM(dmg),0) s FROM field_parts WHERE cid=? AND acc_id<>?', (p['cid'], aid)).fetchone()
        return (p['cid'], int(n['s'])) if n['n'] else None
def field_after(aid, view, quiet=False):
    """每段結束：遊戲回報打贏的 claim、目前在打的 claim、自己造成的累計傷害與 HP 上限。
    打贏 → 那隻死亡（開始重生計時）；不在打了 → 退出；一隻魔物所有參與者都退出才解除鎖定"""
    fv = (view or {}).get('field') if isinstance(view, dict) else None
    won = set(int(x) for x in (fv or {}).get('won', []) if type(x) is int)
    cur = (fv or {}).get('cur') if not quiet else None
    dv, mx = (fv or {}).get('d'), (fv or {}).get('max')
    t = now_ms()
    with tx() as c:
        for p in c.execute('SELECT * FROM field_parts WHERE acc_id=? AND done=0', (aid,)).fetchall():
            cid = p['cid']
            if cid == cur and type(dv) is int and dv >= 0:
                c.execute('UPDATE field_parts SET dmg=MAX(dmg,?), mx=COALESCE(mx,?) WHERE cid=? AND acc_id=?', (dv, mx if type(mx) is int and mx > 0 else None, cid, aid))
            if cid in won or cid != cur:
                c.execute('UPDATE field_parts SET done=? WHERE cid=? AND acc_id=?', (2 if cid in won else 1, cid, aid))
            r = c.execute("SELECT * FROM field_mobs WHERE cid=? AND state='fight'", (cid,)).fetchone()
            if not r:
                continue
            if cid in won:
                kd = FIELD_LAYOUT[r['loc']][r['slot']]
                if kd == 'G':                                        # 採一次扣一次，3 次才枯竭
                    key3 = (r['area'], r['loc'], r['slot'])
                    c.execute('INSERT INTO field_gather(area,loc,slot,uses) VALUES(?,?,?,1) ON CONFLICT(area,loc,slot) DO UPDATE SET uses=uses+1', key3)
                    u = c.execute('SELECT uses FROM field_gather WHERE area=? AND loc=? AND slot=?', key3).fetchone()['uses']
                    if u < FIELD_GATHER_USES:
                        c.execute("UPDATE field_mobs SET state='alive', owner=NULL, until=0 WHERE area=? AND loc=? AND slot=?", key3)
                        continue
                    c.execute('UPDATE field_gather SET uses=0 WHERE area=? AND loc=? AND slot=?', key3)
                c.execute("UPDATE field_mobs SET state='dead', owner=NULL, until=? WHERE area=? AND loc=? AND slot=?", (t + FIELD_RESPAWN[kd], r['area'], r['loc'], r['slot']))
                if kd not in ('G', 'N'):                            # 3.2.24：地點頻道只公告精英以上的討伐
                    field_msg(c, r['area'], r['loc'], 'kill', aid, slot=r['slot'])
            elif cid != cur and not c.execute('SELECT 1 FROM field_parts WHERE cid=? AND done=0', (cid,)).fetchone():
                c.execute("UPDATE field_mobs SET state='alive', owner=NULL, until=0 WHERE area=? AND loc=? AND slot=?", (r['area'], r['loc'], r['slot']))
FIELD_HERE = 60000                                                   # 在場判定：60 秒內有回報
def field_name(c, aid):
    """野外顯示名稱：角色名稱（3.2.20；原本誤用帳號登入名稱）"""
    r = c.execute('SELECT c.name cn, a.disp, a.name FROM accounts a LEFT JOIN chars c ON c.acc_id=a.id WHERE a.id=?', (aid,)).fetchone()
    return clean(r['cn'] or r['disp'] or r['name'], 16) if r else '冒險者'
def field_msg(c, area, loc, kind, aid, slot=None, text=None):
    c.execute('INSERT INTO field_msgs(area,loc,kind,from_id,who,slot,text,ts) VALUES(?,?,?,?,?,?,?,?)', (area, loc, kind, aid, field_name(c, aid) if aid else None, slot, text, now_ms()))
def field_here(c, aid, area, loc):
    """心跳：記下玩家目前所在地點（順便存等級、職業，給別人顯示）"""
    t = now_ms(); r = c.execute('SELECT * FROM field_presence WHERE acc_id=?', (aid,)).fetchone()
    if r and r['area'] == area and r['loc'] == loc and t - r['ts'] < 20000:
        c.execute('UPDATE field_presence SET ts=? WHERE acc_id=?', (t, aid)); return
    lv, cls = 1, ''
    ch = c.execute('SELECT S FROM chars WHERE acc_id=?', (aid,)).fetchone()
    if ch:
        try:
            S = json.loads(ch['S']); lv = int(S.get('lv') or 1); cls = str(S.get('adv') or S.get('cls') or '')[:12]
        except Exception:
            pass
    c.execute('INSERT OR REPLACE INTO field_presence(acc_id,area,loc,ts,name,lv,cls) VALUES(?,?,?,?,?,?,?)', (aid, area, loc, t, field_name(c, aid), lv, cls))
def f_field_say(c, me, d):
    a, l = d.get('area'), d.get('loc')
    need(type(a) is int and 0 <= a <= 9 and l in FIELD_LAYOUT, 400, 'bad request')
    text = text_clean(d.get('text'), 100); need(text, 400, 'empty')
    need(not limited(('fsay', me['id']), 4, 10), 429, 'too fast')
    p = c.execute('SELECT * FROM field_presence WHERE acc_id=?', (me['id'],)).fetchone()
    need(p and p['area'] == a and p['loc'] == l and now_ms() - p['ts'] < FIELD_HERE, 403, 'not here')
    field_msg(c, a, l, 'say', me['id'], text=text)
    return 200, {'ok': True}
def f_field_loc(c, me, d):
    a, l = d.get('area'), d.get('loc')
    need(type(a) is int and 0 <= a <= 9 and l in FIELD_LAYOUT, 400, 'bad request')
    rows = field_rows(c, a, l, now_ms()); names = {}
    for x in rows:
        if x['own']:
            if x['own'] not in names:
                names[x['own']] = field_name(c, x['own'])
            x['by'] = names[x['own']]; x['mine'] = x['own'] == me['id']
        x.pop('own', None)
    if d.get('here'):
        field_here(c, me['id'], a, l)
    t = now_ms(); fights = {}                                        # 誰正在打哪一格
    for r in c.execute("SELECT owner, slot FROM field_mobs WHERE area=? AND loc=? AND state='fight' AND until>?", (a, l, t)):
        fights[r['owner']] = r['slot']
    players = [{'id': r['acc_id'], 'n': r['name'], 'lv': r['lv'], 'cls': r['cls'], 'fight': fights.get(r['acc_id']), 'me': r['acc_id'] == me['id']}
               for r in c.execute('SELECT * FROM field_presence WHERE area=? AND loc=? AND ts>? ORDER BY ts DESC LIMIT 12', (a, l, t - FIELD_HERE))]
    msgs = [{'id': r['id'], 'k': r['kind'], 'who': r['who'], 'slot': r['slot'], 'text': r['text'], 'ts': r['ts']}
            for r in c.execute('SELECT * FROM field_msgs WHERE area=? AND loc=? AND ts>? ORDER BY id DESC LIMIT 15', (a, l, t - 30 * 60000))][::-1]
    return 200, {'area': a, 'loc': l, 'slots': rows, 'players': players, 'msgs': msgs}
def run_econ(key, d):
    flag, fn = ECON[key]
    if not flags().get('auth') or not flags().get(flag):
        return 403, {'error': 'feature off'}
    me = auth(d)
    if not me:
        return 403, {'error': 'login required'}
    rid = str(d.get('rid'))[:40] if d.get('rid') else None
    try:
        with acc_lock(me['id']):
            with tx() as c:
                api = 'econ/' + key
                bh = hashlib.sha256(json.dumps({k: v for k, v in d.items() if k not in ('rid', 'token', 'name')}, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:24]
                if rid:                                                # 冪等鍵綁定帳號＋API＋請求內容（與 hotfix1 同一張表、同一規則）
                    r = c.execute('SELECT code, resp, api, bh FROM idem WHERE acc_id=? AND rid=?', (me['id'], rid)).fetchone()
                    if r:
                        if (r['api'] or api) != api or (r['bh'] or bh) != bh:
                            return 409, {'error': 'rid reused'}
                        return r['code'], dict(json.loads(r['resp']), replay=True)
                try:
                    code, obj = fn(c, me, d)
                except (Err, sqlite3.IntegrityError):
                    raise
                except Exception as e:                                 # v24.1.1：非預期錯誤留紀錄（交易仍整筆回滾，客戶端只收到一般錯誤）
                    srv_err_log(api, me['id'], rid, e); raise
                if rid and code == 200:
                    c.execute('INSERT INTO idem(acc_id,rid,code,resp,ts,api,bh) VALUES(?,?,?,?,?,?,?)', (me['id'], rid, code, json.dumps(obj, ensure_ascii=False), now_ms(), api, bh))
    except Err as e:
        return e.code, dict(e.extra or {}, error=e.msg)
    except sqlite3.IntegrityError:
        return 409, {'error': 'conflict'}
    wake()
    return code, obj

# ================= 3.2.14 玩家面對面交易（trade/*）；3.2.15／3.2.16 只改客戶端（伺服器重新啟動以載入新版遊戲檔） =================
# 流程：發起（req）→ 對方接受（open）→ 雙方各自放東西（set，任何改動都會清掉雙方的確認）→ 雙方都按確認（lock，附上自己目前的存檔版本）
# → 第二個人確認時在同一個交易（tx）裡用 char_mutate 同時改兩邊的存檔；任何一項不合法（裝備已穿上、鎖定、綁定、數量不足、背包滿、版本過期）整筆回滾。
# 可交易的東西與交易所相同：裝備依 mk_gear_info，物品依 MK_ITEMS 白名單；雙方都要 Lv15 以上；裝備的唯一 ID（items 表）跟著移動並記錄 item_log。
TR_TTL = 15 * 60 * 1000; TR_LV = 2; TR_GEAR = 6; TR_ITEMS = 10; TR_GOLD = 999_999_999
def tr_active(c, aid):
    return c.execute("SELECT * FROM trades WHERE (a=? OR b=?) AND state IN ('req','open') AND updated>? ORDER BY id DESC LIMIT 1", (aid, aid, now_ms() - TR_TTL)).fetchone()
def tr_side(r, aid):
    return 'a' if r['a'] == aid else 'b'
def tr_offer_ok(S, o):
    """檢查自己的提案：裝備在背包、沒穿、沒鎖、沒綁、可交易；物品在白名單且數量足夠；金幣足夠"""
    gold = o.get('gold', 0); need(type(gold) is int and 0 <= gold <= TR_GOLD, 400, 'bad gold'); need(type(S.get('gold')) is int and S['gold'] >= gold, 409, 'not enough gold')
    items = o.get('items') or {}; need(isinstance(items, dict) and len(items) <= TR_ITEMS, 400, 'too many items')
    have = S.get('items') or {}
    for k, q in items.items():
        need(isinstance(k, str) and k in MK_ITEMS, 400, 'not tradable'); need(type(q) is int and 1 <= q <= MK_MAX_QTY, 400, 'bad qty')
        need(type(have.get(k)) is int and have[k] >= q, 409, 'not enough items')
    gear = o.get('gear') or []; need(isinstance(gear, list) and len(gear) <= TR_GEAR and len(set(gear)) == len(gear), 400, 'too many gear')
    eqd = set((S.get('eq') or {}).values()); out = []
    for u in gear:
        need(type(u) is int and u > 0, 400, 'bad gear')
        g = next((x for x in (S.get('gear') or []) if isinstance(x, dict) and x.get('u') == u), None)
        need(g, 404, 'no item'); need(u not in eqd, 409, 'equipped'); need(not g.get('lock'), 409, 'locked'); need(not g.get('bind'), 409, 'bound')
        need(mk_gear_info(g), 400, 'not tradable'); out.append(g)
    return out
def tr_pub(c, r, aid):
    if not r:
        return None
    me_side = tr_side(r, aid); ot = r['b'] if me_side == 'a' else r['a']
    def show(o, owner):
        o = json.loads(o or '{}'); S = json.loads((char_row(c, owner) or {'S': '{}'})['S']) if o.get('gear') else {}
        gs = [g for g in (S.get('gear') or []) if isinstance(g, dict) and g.get('u') in (o.get('gear') or [])]
        return {'gold': o.get('gold', 0), 'items': o.get('items') or {}, 'gear': gs}
    return {'id': r['id'], 'state': r['state'], 'me': show(r['oa'] if me_side == 'a' else r['ob'], aid), 'them': show(r['ob'] if me_side == 'a' else r['oa'], ot),
            'ok_me': (r['ca'] if me_side == 'a' else r['cb']) is not None, 'ok_them': (r['cb'] if me_side == 'a' else r['ca']) is not None,
            'other': pubx(c, acc_by_id(c, ot)), 'mine_req': r['a'] == aid}
def tr_lv_ok(c, aid):
    r = char_row(c, aid); need(r, 404, 'no character')
    need(mk_lv(json.loads(r['S'])) >= TR_LV, 403, 'level')   # 3.2.23：面對面交易 Lv.2 起（交易所仍 Lv.15）
def f_trade(c, me, d, act):
    aid = me['id']; t = now_ms()
    if act == 'get':
        return 200, {'trade': tr_pub(c, tr_active(c, aid), aid)}
    if act == 'req':
        o = find_target(c, d); bid = o['id']; need(bid != aid, 400, 'self')
        need(not blocked_either(c, aid, bid), 403, 'blocked')
        need(not limited(('trq', aid), 6, 60), 429, 'too fast')
        tr_lv_ok(c, aid); need(not tr_active(c, aid), 409, 'in trade'); need(not tr_active(c, bid), 409, 'partner busy')
        cur = c.execute("INSERT INTO trades(a,b,state,created,updated) VALUES(?,?,'req',?,?)", (aid, bid, t, t))
        emit(c, 'a:%d' % bid, 'trade', {'id': cur.lastrowid, 'st': 'req', 'from': pub(me)}, aid)
        return 200, {'trade': tr_pub(c, c.execute('SELECT * FROM trades WHERE id=?', (cur.lastrowid,)).fetchone(), aid)}
    r = tr_active(c, aid); need(r, 404, 'no trade'); tid = r['id']; side = tr_side(r, aid); ot = r['b'] if side == 'a' else r['a']
    def ev(st):
        emit(c, 'a:%d' % ot, 'trade', {'id': tid, 'st': st, 'from': pub(me)}, aid)
    if act == 'cancel':
        c.execute("UPDATE trades SET state='cancel', updated=? WHERE id=?", (t, tid)); ev('cancel'); return 200, {'trade': None}
    if act == 'accept':
        need(r['state'] == 'req' and r['b'] == aid, 409, 'bad state'); tr_lv_ok(c, aid)
        c.execute("UPDATE trades SET state='open', updated=? WHERE id=?", (t, tid)); ev('open')
        return 200, {'trade': tr_pub(c, c.execute('SELECT * FROM trades WHERE id=?', (tid,)).fetchone(), aid)}
    need(r['state'] == 'open', 409, 'bad state')
    if act == 'set':
        o = {'gold': d.get('gold', 0), 'items': d.get('items') or {}, 'gear': d.get('gear') or []}
        tr_offer_ok(json.loads(char_row(c, aid)['S']), o)
        c.execute('UPDATE trades SET %s=?, ca=NULL, cb=NULL, updated=? WHERE id=?' % ('oa' if side == 'a' else 'ob'), (json.dumps(o, separators=(',', ':')), t, tid)); ev('set')
        return 200, {'trade': tr_pub(c, c.execute('SELECT * FROM trades WHERE id=?', (tid,)).fetchone(), aid)}
    if act == 'lock':
        base = d.get('base'); need(type(base) is int, 400, 'bad request')
        mine = char_row(c, aid); need(mine['ver'] == base, 409, 'stale')
        c.execute('UPDATE trades SET %s=?, updated=? WHERE id=?' % ('ca' if side == 'a' else 'cb'), (base, t, tid))
        r = c.execute('SELECT * FROM trades WHERE id=?', (tid,)).fetchone()
        if r['ca'] is None or r['cb'] is None:
            ev('lock'); return 200, {'trade': tr_pub(c, r, aid)}
        L = acc_lock(ot)                                                 # 兩邊都確認了：鎖住對方帳號（拿不到就請客戶端重試，不會卡死）
        if not L.acquire(timeout=3):
            c.execute('UPDATE trades SET %s=NULL WHERE id=?' % ('ca' if side == 'a' else 'cb'), (tid,)); raise Err(409, 'busy')
        try:
            A, Bb = r['a'], r['b']; oa, ob = json.loads(r['oa'] or '{}'), json.loads(r['ob'] or '{}')
            rA, rB = char_row(c, A), char_row(c, Bb)
            if rA['ver'] != r['ca'] or rB['ver'] != r['cb']:              # 有人在確認後又玩了：清掉確認，請雙方重新確認
                c.execute('UPDATE trades SET ca=NULL, cb=NULL, updated=? WHERE id=?', (t, tid)); ev('stale'); return 409, {'error': 'stale', 'trade': tr_pub(c, c.execute('SELECT * FROM trades WHERE id=?', (tid,)).fetchone(), aid)}
            gA = tr_offer_ok(json.loads(rA['S']), oa); gB = tr_offer_ok(json.loads(rB['S']), ob)
            gidA = {g['u']: mk_gid(c, A, g['u'], g, rA['ver']) for g in gA}; gidB = {g['u']: mk_gid(c, Bb, g['u'], g, rB['ver']) for g in gB}
            def move(S, give_o, give_g, take_o):
                for u in take_o.get('gear') or []:
                    gear_take(S, u)
                items = S.setdefault('items', {})
                for k, q in (take_o.get('items') or {}).items():
                    need(type(items.get(k)) is int and items[k] >= q, 409, 'not enough items')
                    items[k] -= q
                    if items[k] <= 0: del items[k]
                need(S['gold'] >= take_o.get('gold', 0), 409, 'not enough gold'); S['gold'] -= take_o.get('gold', 0)
                S['gold'] = min(MK_GOLD_MAX, S['gold'] + give_o.get('gold', 0))
                for k, q in (give_o.get('items') or {}).items():
                    items[k] = min(MK_STACK, int(items.get(k) or 0) + q)
                need(len(S.get('gear') or []) + len(give_g) <= MK_BAG, 409, 'bag full')
                return {'new': [gear_give(S, g)['u'] for g in give_g]}
            box = {}
            def fA(S):
                box['A'] = move(S, ob, gB, oa)
            def fB(S):
                box['B'] = move(S, oa, gA, ob)
            char_mutate(c, A, r['ca'], fA, 'trade', 'trade #%d with %d' % (tid, Bb))
            char_mutate(c, Bb, r['cb'], fB, 'trade', 'trade #%d with %d' % (tid, A))
            for g, nu in zip(gB, box['A']['new']):
                item_move(c, gidB[g['u']], Bb, A, nu, 'own', 'trade')
            for g, nu in zip(gA, box['B']['new']):
                item_move(c, gidA[g['u']], A, Bb, nu, 'own', 'trade')
            c.execute("UPDATE trades SET state='done', updated=? WHERE id=?", (t, tid)); ev('done')
        finally:
            L.release()
        row = char_row(c, aid)
        return 200, dict(char_state(row), trade={'id': tid, 'state': 'done'})
    raise Err(404, 'unknown')
ECON = {}
# 交易所：search／sell／buy 受 market 開關控制；mine／cancel／pending／claim／log 只需 auth——暫停交易所時玩家仍能下架並領回資產
for a, fl, f in (('search', 'market', mk_search), ('sell', 'market', mk_sell), ('buy', 'market', mk_buy), ('mine', 'auth', mk_mine), ('cancel', 'auth', mk_cancel),
                 ('pending', 'auth', mk_pending), ('claim', 'auth', mk_claim), ('log', 'auth', mk_log), ('hist', 'auth', mk_hist)):
    ECON['market/' + a] = (fl, f)
ECON['party/cands'] = ('auth', f_help_cands)
ECON['field/loc'] = ('auth', f_field_loc)
ECON['field/say'] = ('auth', f_field_say)
for a in ('list', 'create', 'join', 'leave'):
    ECON['coop/' + a] = ('auth', (lambda a: lambda c, me, d: f_coop(c, me, d, a))(a))
for a in ('get', 'req', 'accept', 'cancel', 'set', 'lock'):
    ECON['trade/' + a] = ('market', (lambda a: lambda c, me, d: f_trade(c, me, d, a))(a))
for a in ('list', 'claim'):
    ECON['mail/' + a] = ('auth', (lambda a: lambda c, me, d: f_mail(c, me, d, a))(a))
for a in ('info', 'claim'):
    ECON['daily/' + a] = ('daily', (lambda a: lambda c, me, d: f_daily(c, me, d, a))(a))

# ================= authoritative1：伺服器權威探索（play/start、play/step、play/state） =================
# 探索（開局→回城）全部在伺服器的遊戲視窗（tools/play_worker.js，每個進行中的角色一個 Node 子程序）執行。
# 每段開頭用新的秘密種子重設亂數，算完才把結果送給客戶端播放。每段在單一交易內追加到 play_runs；回城（end='quiet'）時
# 同一交易寫入 chars（kind='play'）並刪除 play_runs，結算只會發生一次（重送回傳已儲存的回應）。
PLAY_MAX = int(os.environ.get('RANK_PLAY_MAX', '6'))
PLAY_IDLE = float(os.environ.get('RANK_PLAY_IDLE', '180'))         # 秒：閒置回收
PLAY_WANT, PLAY_SLACK = 2000, min(15000, int(os.environ.get('RANK_PLAY_SLACK') or 15000))   # 測試可調小（只能更嚴格）
if SEED_TEST is not None and os.environ.get('RANK_PLAY_SLACK_TEST'):   # 只在可重現種子的測試模式：放寬實際時間預算，讓兩台測試伺服器的分段一致
    PLAY_SLACK = int(os.environ['RANK_PLAY_SLACK_TEST'])
#                                 # 每段最多 2 秒虛擬時間；虛擬時間累計 ≤ 實際經過＋15 秒
PLAY_ACTS, PLAY_CQ = 40, 20
PLAY_ENDS = ('more', 'input', 'quiet', 'confirm')
def play_cmd():
    w = os.environ.get('RANK_PLAY_WORKER') or os.path.join(GAME_DIR, 'tools', 'play_worker.js')
    return ([sys.executable, w] if w.endswith('.py') else [NODE, w]) + [GAME_DIR], os.path.dirname(os.path.abspath(w))
class PlayWorker(Worker):
    """一個角色的即時遊戲視窗。run/k/h：目前視窗內的進度（與 play_runs 不一致時以 open 重建）"""
    def __init__(self, aid):
        super().__init__(); self.aid = aid; self.run = None; self.k = -1; self.t = time.time()
    def start(self):
        cmd, cwd = play_cmd()
        self.p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                  text=True, encoding='utf-8', bufsize=1, cwd=cwd)
        self.q = queue.Queue(); self.run = None; self.k = -1
        def rd(p, q):
            for line in p.stdout:
                q.put(line)
            q.put(None)
        threading.Thread(target=rd, args=(self.p, self.q), daemon=True).start()
        first = self.q.get(timeout=60)
        if not first:
            raise RuntimeError('play worker failed')
        self.ver = json.loads(first).get('ver', '')
    def call(self, job, timeout):
        self.t = time.time()
        if not self.p or self.p.poll() is not None:
            self.start()
        try:
            return super().call(job, timeout)
        finally:
            self.t = time.time()
    def stop(self):
        try:
            if self.p and self.p.poll() is None:
                try:
                    self.p.stdin.write(json.dumps({'id': 0, 'op': 'close'}) + '\n'); self.p.stdin.flush()
                except Exception:
                    pass
        finally:
            super().stop(); self.run = None; self.k = -1
PLAYW, PLAYW_L = {}, threading.Lock()
def play_worker(aid):
    """取得（必要時建立）這個角色的 worker；呼叫端必須持有 acc_lock(aid)"""
    with PLAYW_L:
        w = PLAYW.get(aid)
        if w is None:
            if len(PLAYW) >= PLAY_MAX:
                raise Err(503, 'busy')
            w = PLAYW[aid] = PlayWorker(aid)
    if not w.p or w.p.poll() is not None:
        try:
            w.start()
        except Exception:
            play_kill(aid)
            raise Err(503, 'play unavailable')
    return w
def play_kill(aid):
    with PLAYW_L:
        w = PLAYW.pop(aid, None)
    if w:
        w.stop()
def play_reap_once():
    with PLAYW_L:
        ws = list(PLAYW.items())
    for aid, w in ws:
        if time.time() - w.t > PLAY_IDLE:
            lk = acc_lock(aid)
            if lk.acquire(blocking=False):                             # 使用中（持有帳號鎖）的不回收
                try:
                    if time.time() - w.t > PLAY_IDLE:
                        play_kill(aid)
                finally:
                    lk.release()
def play_reap_loop():
    while True:
        time.sleep(max(0.5, min(15, PLAY_IDLE / 3)))
        try:
            play_reap_once()
        except Exception:
            pass
def play_info(c, aid):
    r = c.execute('SELECT run, k FROM play_runs WHERE acc_id=?', (aid,)).fetchone()
    return {'run': r['run'], 'k': r['k']} if r else None
def play_gate(d, read_only=False):
    """旗標、登入、角色、單一工作階段；回傳 (帳號, 角色列) 或丟 Err"""
    f = flags(); need(f.get('auth') and (f.get('play') or read_only), 403, 'feature off')
    me = auth(d); need(me, 403, 'login required')
    return me
PLAY_SROLL = {'enh', 'refine', 'reforge', 'gemMake', 'craft6', 'bcraft6', 'dis', 'disAll', 'disSel', 'sockOut', 'lbuy', 'cook8', 'fortune', 'ordDo8', 'advance', 'advFix'}   # 與 auth10.js AUTH_SROLL 相同
PLAY_RETREAT = {'retreat', 'retreatAsk'}                              # 撤退：沿用遊戲本身的撤退（finish(false)：保留已入帳戰利品、不給完成獎勵、不扣金幣）
def _cq_ok(cq):
    return isinstance(cq, list) and len(cq) <= PLAY_CQ and all(x is None or (type(x) is int and x in (0, 1)) or (type(x) is str and len(x) <= 40) for x in cq)
def play_act(a, start=False):
    """[name, v, inputs, cq?] → 驗證後回傳正規化的 act；格式與 log_check 的 'a' 紀錄相同"""
    need(isinstance(a, list) and len(a) in (3, 4), 400, 'bad act')
    log_check([['a', a[0], a[1], a[2], 0]])
    cq = a[3] if len(a) == 4 else []
    need(cq is None or _cq_ok(cq), 400, 'bad confirm')
    need(a[0] not in PLAY_SROLL, 400, 'bad action')                 # 伺服器擲骰的城鎮操作不能在探索中執行
    need(a[0] not in ('coopSync', 'fieldOk', 'fieldSync'), 400, 'bad action')   # v24.6 共鬥同步、野外搶怪結果、一起打同步只能由伺服器插入
    if start:
        need(a[0] in RUNSTART, 400, 'not run start')
    return [a[0], a[1], a[2], cq or []]
def play_chunk(r):
    """worker 回傳 → chunk；格式不對視為 worker 故障"""
    need(isinstance(r, dict) and r.get('ok'), 503, 'play error')
    end = r.get('end'); need(end in PLAY_ENDS, 503, 'play error')
    if end == 'confirm':
        return {'end': 'confirm', 'ask': str(r.get('ask') or '')[:200], 'ai': int(r['ai']) if isinstance(r.get('ai'), int) else None, 'res': r.get('res') or {}}
    log, tm = r.get('log'), r.get('tm')
    need(isinstance(log, list) and log and log[0][:1] == ['k'] and isinstance(tm, list) and len(tm) == len(log), 503, 'play error')
    ch = {k: r.get(k) for k in ('log', 'tm', 'vt', 'end', 'h', 'hcore', 'res', 'view')}
    if isinstance(r.get('ve'), (int, float)) and not isinstance(r.get('ve'), bool):
        ch['ve'] = r['ve']                                              # 段結束的精確虛擬時間：下一段帶回 worker（重建後補回閒置推進）
    ch['vt'] = max(0, int(ch['vt'] or 0))
    if r.get('ask'):
        ch['ask'] = str(r['ask'])[:200]
    if end == 'quiet':
        st = r.get('state'); need(isinstance(st, dict) and isinstance(st.get('S'), str) and isinstance(st.get('rng'), list), 503, 'play error')
    return ch
PLAY_RULES_VERSIONS = frozenset(('24.6', '24.5', '24.4', '24.1', '24.1.1'))

def play_open(w, pr):
    """Reconstruct committed state exactly; only server-owned rows select legacy rules."""
    known = pr['rules_version'] if 'rules_version' in pr.keys() else None
    if w.run == pr['run'] and w.k == pr['k'] and known in PLAY_RULES_VERSIONS:
        return
    want = (json.loads(pr['last'])['chunk'] or {}).get('h') if pr['last'] else None
    # A committed run must have its authoritative checkpoint. Missing or unknown metadata
    # must not silently default to a different set of economic rules.
    need(want is not None and (known is None or known in PLAY_RULES_VERSIONS), 503, 'replay mismatch')
    r = w.call({'op': 'open', 'S': pr['S0'], 'ui': json.loads(pr['ui0'] or '{}'), 'rng': json.loads(pr['rng0']) if pr['rng0'] else None,
                'seed': pr['seed0'], 'tseq': pr['tseq0'], 'lastT': pr['lastT0'], 'log': json.loads(pr['log'] or '[]'),
                'expectedH': want, 'rulesVersion': known}, 60)
    resolved = r.get('rulesVersion')
    if not r.get('ok') and known in (None, '24.6', '24.5'):
        # 3.2.25：遊戲更新後重播結果不同（例如升級經驗調整）：用目前版本的伺服器重播結果接續這趟探索，
        # 不讓玩家卡在 503（進度仍完全由伺服器依同一份操作紀錄計算；結果寫回檢查點）
        r2 = w.call({'op': 'open', 'S': pr['S0'], 'ui': json.loads(pr['ui0'] or '{}'), 'rng': json.loads(pr['rng0']) if pr['rng0'] else None,
                     'seed': pr['seed0'], 'tseq': pr['tseq0'], 'lastT': pr['lastT0'], 'log': json.loads(pr['log'] or '[]'),
                     'expectedH': None, 'rulesVersion': known}, 60)
        if r2.get('ok') and isinstance(r2.get('h'), str) and r2.get('rulesVersion') in PLAY_RULES_VERSIONS and not (known and known != r2.get('rulesVersion')):
            with tx() as c:
                L = json.loads(pr['last']); ch = L.get('chunk') or {}; ch['h'] = r2['h']
                if r2.get('hcore') is not None: ch['hcore'] = r2['hcore']
                L['chunk'] = ch; nl = json.dumps(L, ensure_ascii=False, separators=(',', ':'))
                cur = c.execute('UPDATE play_runs SET last=?, rules_version=? WHERE acc_id=? AND run=? AND k=? AND log=? AND last=?',
                                (nl, r2['rulesVersion'], pr['acc_id'], pr['run'], pr['k'], pr['log'], pr['last']))
                c.execute('INSERT INTO mismatch(acc_id,ver,diff,ts) VALUES(?,?,?,?)', (pr['acc_id'], pr['ver0'], json.dumps({'play': 'reopen-rebased', 'k': pr['k'], 'want': want, 'got': r2['h']}), now_ms()))
                if cur.rowcount != 1:
                    w.run, w.k = None, -1
                    raise Err(409, 'stale')
            w.run, w.k = pr['run'], pr['k']
            return
        r = r2 if r2.get('h') else r
        # 新版本也重播不出這趟探索（操作紀錄依舊版規則錄製）：結束這趟探索，角色回到出發前的正式存檔，玩家不會一直卡住
        with tx() as c:
            cur = c.execute('DELETE FROM play_runs WHERE acc_id=? AND run=? AND k=? AND log=? AND last=?', (pr['acc_id'], pr['run'], pr['k'], pr['log'], pr['last']))
            c.execute('INSERT INTO mismatch(acc_id,ver,diff,ts) VALUES(?,?,?,?)', (pr['acc_id'], pr['ver0'], json.dumps({'play': 'reopen-reset', 'k': pr['k'], 'want': want, 'got': r.get('h'), 'deleted': cur.rowcount}), now_ms()))
        w.run, w.k = None, -1
        raise Err(409, 'run reset')
    if not r.get('ok') or r.get('h') != want or resolved not in PLAY_RULES_VERSIONS or (known and known != resolved):
        with tx() as c:
            c.execute('INSERT INTO mismatch(acc_id,ver,diff,ts) VALUES(?,?,?,?)', (pr['acc_id'], pr['ver0'], json.dumps({'play': 'reopen-rejected', 'k': pr['k'], 'want': want, 'got': r.get('h'), 'ok': r.get('ok')})[:20000], now_ms()))
        w.run, w.k = None, -1
        raise Err(503, 'replay mismatch')
    if known is None:
        with tx() as c:
            cur = c.execute('UPDATE play_runs SET rules_version=? WHERE acc_id=? AND run=? AND k=? AND rules_version IS NULL AND log=? AND last=?',
                            (resolved, pr['acc_id'], pr['run'], pr['k'], pr['log'], pr['last']))
            need(cur.rowcount == 1, 409, 'stale')
    w.run, w.k = pr['run'], pr['k']

def play_settle(c, aid, r, ch, st, run, k):
    """end='quiet'：寫入角色（kind='play'），清除 play_runs，回傳 settled（同 char_state）"""
    S1, S0 = json.loads(st['S']), json.loads(r['S'])
    need(S1.get('name') == S0.get('name') and S1.get('cls') == S0.get('cls') and S1.get('pid') == S0.get('pid'), 500, 'replay invalid')
    seeds = json.loads(r['seeds'] or '{}')
    char_store(c, aid, r, st['S'], st.get('ui') or {}, st['rng'], int(st.get('tseq') or 0), r['ver'] + 1, r['ep'], seeds,
               int(st.get('lastT') or now_ms()), st.get('info'), 'play', 'run %s k=%d' % (run, k))
    c.execute('UPDATE chars SET tick_ep=NULL, tick_ver=NULL WHERE acc_id=?', (aid,))
    c.execute('DELETE FROM play_runs WHERE acc_id=?', (aid,))
    return char_state(char_row(c, aid))
def play_commit(aid, run, k, ch, st, d, new=None):
    """單一交易：追加這一段（或建立 play_runs），quiet 時同時結算；回傳回應物件"""
    try:
        with tx() as c:
            r = char_row(c, aid)
            if new is not None:
                need(not play_info(c, aid), 409, 'in run', {'play': play_info(c, aid)})
                need(r['ver'] == new['ver0'], 409, 'stale')
                pr = None; log, tm, vt = [], [], 0
            else:
                pr = c.execute('SELECT * FROM play_runs WHERE acc_id=?', (aid,)).fetchone()
                need(pr and pr['run'] == run and pr['k'] == k - 1, 409, 'order')
                log, tm, vt = json.loads(pr['log'] or '[]'), json.loads(pr['tm'] or '[]'), int(pr['vt'] or 0)
            log += ch['log']; tm += ch['tm']; vt += ch['vt']
            out = {'run': run, 'k': k, 'chunk': ch}
            t = now_ms()
            if new is not None:
                c.execute('INSERT INTO play_runs(acc_id,run,ver0,S0,ui0,rng0,seed0,tseq0,lastT0,log,tm,k,last,vt,started,updated,rkey,rules_version) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                          (aid, run, new['ver0'], new['S0'], new['ui0'], new['rng0'], new['seed0'], new['tseq0'], new['lastT0'], '[]', '[]', 0, None, 0, new['started'], t, new.get('rkey'), '24.6'))
            if ch['end'] == 'quiet':
                ch['settled'] = play_settle(c, aid, r, ch, st, run, k)
                c.execute('INSERT OR REPLACE INTO play_done(acc_id,run,k,resp,ts) VALUES(?,?,?,?,?)', (aid, run, k, json.dumps(out, ensure_ascii=False), t))
            else:
                c.execute('UPDATE play_runs SET log=?, tm=?, k=?, last=?, vt=?, updated=? WHERE acc_id=?',
                          (json.dumps(log, ensure_ascii=False), json.dumps(tm), k, json.dumps(out, ensure_ascii=False), vt, t, aid))
            sess_touch(c, aid, d)
    except Exception:
        play_kill(aid)                                                  # 視窗已前進但沒有寫入：丟掉，下一次以 open 重建
        raise
    if ch['end'] == 'quiet':
        play_kill(aid)
    return out
def play_start(d):
    me = play_gate(d); aid = me['id']
    need(SIM.ok and str(d.get('gv') or '') == SIM.ver, 426, 'game version', {'gv': SIM.ver})
    act = play_act(d.get('act'), start=True)
    if d.get('cq') is not None:
        need(_cq_ok(d['cq']), 400, 'bad confirm'); act[3] = d['cq']
    want = max(0, min(PLAY_WANT, int(d.get('want') if d.get('want') is not None else 1000)))
    with acc_lock(aid):
        c = db(); r = char_row(c, aid); need(r, 404, 'no character')
        if not sess_ok(r, d):
            return 409, dict(char_state(r), error='session')
        pi = play_info(c, aid)
        if pi:
            return 409, {'error': 'in run', 'play': pi}
        if int(d.get('base') if d.get('base') is not None else -1) != r['ver']:
            return 409, dict(char_state(r), error='stale')
        if r['tick_ep'] is not None and str(r['tick_ep']) in json.loads(r['seeds'] or '{}'):
            return 409, dict(char_state(r), error='ticket')
        snap = help_snap(c, aid, d.get('help')) if d.get('help') is not None and act[0] == 'startDg' else None   # v24.6 只有副本能借人；資料由伺服器從好友的正式角色讀出
        ui = json.loads(r['ui'] or '{}'); ui['HELP6'] = snap                # 一律覆寫：客戶端不能自己塞隊友
        csnap = coop_start_snap(c, aid, d.get('coop')) if act[0] == 'coopStart' else None   # v24.6 共鬥：房間資料由伺服器提供
        ui['COOP6'] = csnap
        t = now_ms(); run = _sec.token_hex(8)
        t0 = max(t, int(r['lastT'] or 0))   # 探索的虛擬時鐘從伺服器現在時間起算（不是上次城鎮操作時間），每日判定與伺服器同一天
        new = {'ver0': r['ver'], 'S0': r['S'], 'ui0': json.dumps(ui, ensure_ascii=False), 'rng0': r['rng'], 'seed0': None, 'tseq0': r['tseq'], 'lastT0': t0, 'started': t, 'rkey': new_seed()}
        sd0, dd0 = play_seeds(new['rkey'], 0)
        w = play_worker(aid)
        try:
            o = w.call({'op': 'open', 'S': r['S'], 'ui': ui, 'rng': json.loads(r['rng']), 'seed': None, 'tseq': r['tseq'], 'lastT': t0, 'log': []}, 60)
            need(o.get('ok'), 503, 'play error')
            w.run, w.k = None, -1
            res = w.call({'op': 'step', 'acts': [act], 'want': want, 'seed': sd0, 'dseed': dd0, 'now': t0}, 60)
        except Err:
            play_kill(aid); raise
        except Exception:
            play_kill(aid); raise Err(503, 'play error')
        ch = play_chunk(res)
        if ch['end'] == 'confirm':
            play_kill(aid)
            return 200, {'run': None, 'k': 0, 'chunk': ch}
        rr = ch.get('res') or {}
        if rr.get('gate') or rr.get('bad') or rr.get('err'):           # 開局操作不合法（不在城鎮、條件不足）：不建立探索
            play_kill(aid)
            with tx() as c:
                c.execute('INSERT INTO mismatch(acc_id,ver,diff,ts) VALUES(?,?,?,?)', (aid, r['ver'], json.dumps({'reject': 'play start', 'res': rr}, ensure_ascii=False)[:20000], now_ms()))
            return 409, dict(char_state(r), error='illegal', res=rr)
        out = play_commit(aid, run, 0, ch, res.get('state'), d, new)
        if csnap:
            with tx() as c2:
                if csnap['host']:
                    c2.execute("UPDATE coop_rooms SET state='fight', updated=? WHERE id=? AND state='ready'", (now_ms(), csnap['room']))
            coop_after_step(aid, csnap, ch.get('view'))
            out = dict(out, coop=csnap)
        if snap:
            try:
                with tx() as c2:
                    help_reward(c2, aid, snap, t)
            except Exception:
                pass
            out = dict(out, help=snap)
        if ch['end'] != 'quiet':
            w.run, w.k = run, 0
        return 200, out
def play_step(d):
    me = play_gate(d); aid = me['id']
    run = str(d.get('run') or '')[:40]; k = d.get('k')
    need(type(k) is int and k >= 0, 400, 'bad k')
    acts = d.get('acts') or []
    need(isinstance(acts, list) and len(acts) <= PLAY_ACTS, 400, 'bad acts')
    acts = [play_act(a) for a in acts]
    w0 = d.get('want'); need(w0 is None or _is_num(w0), 400, 'bad want')
    want = max(0, min(PLAY_WANT, int(w0 if w0 is not None else 1000)))
    with acc_lock(aid):
        c = db(); r = char_row(c, aid); need(r, 404, 'no character')
        if not sess_ok(r, d):
            return 409, dict(char_state(r), error='session')
        pr = c.execute('SELECT * FROM play_runs WHERE acc_id=?', (aid,)).fetchone()
        if not pr:
            dn = c.execute('SELECT * FROM play_done WHERE acc_id=?', (aid,)).fetchone()
            if dn and dn['run'] == run and dn['k'] == k:                 # 結算段重送：回傳已儲存的回應，不再結算
                return 200, dict(json.loads(dn['resp']), replay=True)
            return 409, dict(char_state(r), error='no run')
        if pr['run'] != run:
            return 409, {'error': 'order', 'play': {'run': pr['run'], 'k': pr['k']}}
        if k == pr['k'] and pr['last']:                                 # 冪等重送：不重算
            return 200, dict(json.loads(pr['last']), replay=True)
        if k != pr['k'] + 1:
            return 409, {'error': 'order', 'play': {'run': pr['run'], 'k': pr['k']}}
        if r['ver'] != pr['ver0']:
            return 409, dict(char_state(r), error='stale', play={'run': pr['run'], 'k': pr['k']})
        if any(x[0] in PLAY_RETREAT for x in acts):                    # 撤退只能在戰鬥外：戰鬥中不能用撤退逃過正在進行的戰鬥結果
            lv = (json.loads(pr['last']).get('chunk') or {}).get('view') if pr['last'] else None
            if not lv or lv.get('battle') or not lv.get('run'):
                return 409, {'error': 'in battle', 'play': {'run': pr['run'], 'k': pr['k']}}
        t = now_ms(); left = (t - pr['started']) + PLAY_SLACK - int(pr['vt'] or 0)
        if left < 50 and want > 0:
            return 429, {'error': 'too fast', 'wait': 50 - left, 'play': {'run': pr['run'], 'k': pr['k']}}
        want = min(want, max(0, int(left)))
        csnap = (json.loads(pr['ui0'] or '{}') or {}).get('COOP6')       # v24.6 共鬥：把隊友目前的累計傷害插在這段最前面（寫進紀錄，可重播）
        if isinstance(csnap, dict) and csnap.get('room'):
            pd = coop_partner_dmg(aid, csnap)
            if pd is not None:
                acts = [['coopSync', pd, 0, []]] + acts[:PLAY_ACTS - 1]
        else:
            csnap = None
        fmiss = []                                                      # v24.6 野外搶怪：伺服器先鎖定，成功才把 fieldOk 插在玩家操作前；被搶走的操作丟掉並回報
        if any(x[0] in ('mapFight6', 'mapDo6', 'mapJoin6', 'mapGather6') for x in acts):
            na = []
            for x in acts:
                if x[0] == 'mapJoin6':
                    key = field_key(x[1]); jn = field_join(aid, key) if key else None
                    if not jn:
                        fmiss.append(str(x[1])[:20]); continue
                    na.append(['fieldOk', '%d|%d|%d|%d|%d' % (key + jn), 0, []]); na.append(x); continue
                if x[0] in ('mapFight6', 'mapGather6') or (x[0] == 'mapDo6' and str(x[1]).startswith('boss|')):
                    key = field_key(str(x[1]).split('boss|')[-1] if x[0] == 'mapDo6' else x[1])
                    cid = field_claim(aid, key) if key else None
                    if not cid:
                        fmiss.append(str(x[1])[:20]); continue
                    na.append(['fieldOk', '%d|%d|%d|%d' % (key + (cid,)), 0, []])
                na.append(x)
            acts = na[:PLAY_ACTS]
        fs = field_sync(aid)                                            # 一起打：其他人的累計傷害
        if fs:
            acts = [['fieldSync', '%d|%d' % fs, 0, []]] + acts[:PLAY_ACTS - 1]
        w = play_worker(aid)
        try:
            play_open(w, pr)
            v0 = ((json.loads(pr['last']) or {}).get('chunk') or {}).get('ve') if pr['last'] else None
            sd, dd = play_seeds(pr['rkey'] if 'rkey' in pr.keys() else None, k)
            res = w.call({'op': 'step', 'acts': acts, 'want': want, 'seed': sd, 'dseed': dd, 'now': max(pr['started'], pr['lastT0'] or 0) + int(pr['vt'] or 0), 'v0': v0}, 60)
        except Err:
            raise
        except Exception:
            play_kill(aid); raise Err(503, 'play error')
        try:
            ch = play_chunk(res)
        except Err:
            play_kill(aid); raise
        if ch['end'] == 'confirm':                                      # worker 已自行回復到上一段結尾；這段不提交
            return 200, {'run': run, 'k': k, 'chunk': ch}
        out = play_commit(aid, run, k, ch, res.get('state'), d)
        field_after(aid, ch.get('view'), ch['end'] == 'quiet')
        if fmiss:
            out = dict(out, field_miss=fmiss)
        if csnap:
            coop_after_step(aid, csnap, ch.get('view'))
        if ch['end'] != 'quiet':
            w.run, w.k = run, k
        return 200, out
def play_state(d):
    me = play_gate(d, read_only=True); aid = me['id']
    with acc_lock(aid):
        c = db(); r = char_row(c, aid); need(r, 404, 'no character')
        if not sess_ok(r, d):
            return 409, dict(char_state(r), error='session')
        pr = c.execute('SELECT * FROM play_runs WHERE acc_id=?', (aid,)).fetchone()
        if not pr:
            return 200, {'run': None}
        # Resolve and verify using server-owned committed data before exposing a profile.
        # Never consume a rules/profile field from the caller.
        try:
            play_open(play_worker(aid), pr)
        except Err as e:
            if e.msg == 'run reset':
                return 200, {'run': None, 'reset': True}
            raise
        pr = c.execute('SELECT * FROM play_runs WHERE acc_id=?', (aid,)).fetchone()
        need(pr and pr['rules_version'] in PLAY_RULES_VERSIONS, 503, 'replay mismatch')
        last = json.loads(pr['last']) if pr['last'] else None
        return 200, {'run': {'id': pr['run'], 'k': pr['k'], 'S0': pr['S0'], 'ui0': json.loads(pr['ui0'] or '{}'), 'rng0': json.loads(pr['rng0']) if pr['rng0'] else None,
                             'seed0': pr['seed0'], 'tseq0': pr['tseq0'], 'lastT0': pr['lastT0'], 'log': json.loads(pr['log'] or '[]'), 'tm': json.loads(pr['tm'] or '[]'),
                             'rulesVersion': pr['rules_version'],
                             'vt': pr['vt'], 'h': (last or {}).get('chunk', {}).get('h'), 'end': (last or {}).get('chunk', {}).get('end')}}

# ---------- 伺服器日期結算（台灣時間每日 00:00） ----------
def settle_once(c, day):
    if c.execute('SELECT 1 FROM settle WHERE day=?', (day,)).fetchone():
        return False
    t = now_ms(); n = market_expire(c, t)                              # 交易所到期退回（另由 settle_loop 每分鐘、以及 search／mine／buy 即時處理）
    st = {'expired': n, 'chars': c.execute('SELECT COUNT(*) n FROM chars').fetchone()['n'],
          'gold': c.execute('SELECT COALESCE(SUM(gold),0) g FROM chars').fetchone()['g'],
          'open': c.execute("SELECT COUNT(*) n FROM mk_listings WHERE state='open'").fetchone()['n'],
          'active': c.execute('SELECT COUNT(*) n FROM chars WHERE updated>?', (t - 86400000,)).fetchone()['n']}
    c.execute('INSERT INTO settle VALUES(?,?,?)', (day, t, json.dumps(st)))
    return True
def settle_loop():
    while True:
        try:
            with tx() as c:
                market_expire(c)                                        # 交易所到期掃描：每分鐘一次（獨立交易）
        except Exception:
            pass
        try:
            with tx() as c:
                settle_once(c, tw_day())
            game_update_check()
        except Exception:
            pass
        time.sleep(60)
def top_auth(n):
    c = db()
    rows = c.execute('SELECT acc_id, rankrow, power, lv, updated FROM chars WHERE rankrow IS NOT NULL ORDER BY power DESC LIMIT ?', (n,)).fetchall()
    tt = titles_shown_map(c, [r['acc_id'] for r in rows])
    out = []
    cos = cos_sel_map(db(), [r['acc_id'] for r in rows]); pm = prof_map(c, [r['acc_id'] for r in rows])
    for r in rows:
        o = json.loads(r['rankrow']); o.update({'id': 'o%d' % r['acc_id'], 'acc': 1, 'auth': 1, 'power': r['power'], 'lv': r['lv'], 'ts': r['updated'], 'ttl': tt.get(r['acc_id'])})
        if pm.get(r['acc_id'], {}).get('frm'):
            o['frm'] = pm[r['acc_id']]['frm']
        if r['acc_id'] in cos:
            o['cos'] = cos[r['acc_id']]
        out.append(o)
    return out

# ---------------- 帳號外觀（限定立繪；純外觀：不寫進角色資料 S、不影響能力／戰力、不可交易、沒有發放 API） ----------------
COS_SETS = {'azure': '蒼藍誓約'}                                   # 外觀系列 id → 名稱（tools/cosmetics_spec.json）
def cos_get(c, aid):
    owned = [r['cid'] for r in c.execute('SELECT cid FROM acct_cos WHERE acc_id=? ORDER BY ts', (aid,)) if r['cid'] in COS_SETS]
    r = c.execute('SELECT cid FROM acct_cos_sel WHERE acc_id=?', (aid,)).fetchone()
    return {'owned': owned, 'sel': r['cid'] if r and r['cid'] in owned else None}
def cos_sel_map(c, ids):
    """排行榜用：帳號 id → 目前選用且仍持有的外觀"""
    ids = [int(i) for i in ids if i is not None]
    if not ids:
        return {}
    q = ','.join('?' * len(ids))
    return {r['acc_id']: r['cid'] for r in c.execute('SELECT s.acc_id, s.cid FROM acct_cos_sel s JOIN acct_cos o ON o.acc_id=s.acc_id AND o.cid=s.cid WHERE s.acc_id IN (%s)' % q, ids) if r['cid'] in COS_SETS}
def cos_grant(name, cid='azure', revoke=False):
    """伺服器工具專用（tools/db_admin.py cos-grant／cos-revoke）：依帳號名稱發放或收回外觀"""
    if cid not in COS_SETS:
        raise ValueError('unknown cosmetic: %s' % cid)
    with tx() as c:
        a = c.execute('SELECT id FROM accounts WHERE name=?', (name,)).fetchone()
        if not a:
            raise ValueError('no such account: %s' % name)
        if revoke:
            c.execute('DELETE FROM acct_cos WHERE acc_id=? AND cid=?', (a['id'], cid))
            c.execute('DELETE FROM acct_cos_sel WHERE acc_id=? AND cid=?', (a['id'], cid))
        else:
            c.execute('INSERT OR IGNORE INTO acct_cos(acc_id,cid,ts) VALUES(?,?,?)', (a['id'], cid, now_ms()))
        return dict(cos_get(c, a['id']), acc_id=a['id'])
def acct_cos(d, act):
    me = auth(d)
    if not me:
        return 403, {'error': 'login required'}
    if act == 'get':
        return 200, dict(cos_get(db(), me['id']), ok=True)
    if limited(('cos', me['id']), 20, 60):
        return 429, {'error': 'too fast'}
    cid = d.get('cid')
    if cid is not None and (not isinstance(cid, str) or cid not in COS_SETS):
        return 400, {'error': 'bad cosmetic'}
    with tx() as c:
        if cid is None:
            c.execute('DELETE FROM acct_cos_sel WHERE acc_id=?', (me['id'],))
        else:
            if not c.execute('SELECT 1 FROM acct_cos WHERE acc_id=? AND cid=?', (me['id'], cid)).fetchone():
                return 403, {'error': 'not owned'}
            c.execute('INSERT OR REPLACE INTO acct_cos_sel(acc_id,cid) VALUES(?,?)', (me['id'], cid))
        return 200, dict(cos_get(c, me['id']), ok=True)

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
    try:
        with tx() as _c:
            market_expire(_c)                                           # 啟動時先處理停機期間到期的掛單
    except Exception as _e:
        print('market_expire failed', _e, flush=True)
    print(f'rank server on 127.0.0.1:{PORT}  db={DBP}', flush=True)
    threading.Thread(target=backup_loop, daemon=True).start()
    def _sim():
        SIM.start(); print('sim', SIM.ok, SIM.ver, SIM.err, flush=True)
    threading.Thread(target=_sim, daemon=True).start()
    threading.Thread(target=settle_loop, daemon=True).start()
    threading.Thread(target=play_reap_loop, daemon=True).start()
    ThreadingHTTPServer.daemon_threads = True
    ThreadingHTTPServer((LISTEN, PORT), H).serve_forever()
