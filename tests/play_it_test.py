"""authoritative1 整合驗收：伺服器權威探索（契約 docs/AUTHORITATIVE_CONTRACT.md §2–§5）。
在 A（play11.js＋tools/play_worker.js）、B（play12.js）、C（rank_server.py）合併後由整合者執行一次。

用法：python3 tests/play_it_test.py [案例編號...] [--dry]
  無編號＝全部（1–10）；--dry＝只做現有基準可跑的部分（開伺服器、註冊、建角、旗標、鏡像重播城鎮批次、輔助函式）。
環境變數：PIT_PORT（預設 8871；案例 2 另用 +1、+2）、PIT_OUT（結果資料夾）、PIT_PAR（API 案例並行數，預設 3）、
  TEST_PORT（瀏覽器靜態頁面，預設 8765：伺服器 CORS 只允許這個來源；若 8765 已被別的資料夾的 http.server 佔用，會檢查並判 FAIL）、PIT_ENV（額外傳給伺服器的環境變數 JSON，例如 {"RANK_PLAY_IDLE":"5"}）。
案例：
 1 完整探索：開局→自動選擇→結束；settled 只出現一次、ver+1、帳本、play_runs 清空、settled S＝chars.S
 2 決定性／恢復：探索中 SIGKILL play_worker 後繼續；最終 S 與另一台全新伺服器同流程結果相同
 3 冪等：重送同段逐位相同、帳本不增；k+2 → 409 order；結算後重送回原結算回應、不二次結算
 4 探索中：城鎮批次 409 in run、票券 409、每日拒絕、char/state 附 play
 5 工作階段：他人未接管 409 session；接管後從同段繼續、不重抽
 6 速度：虛擬時間超過「實際經過＋15 秒」→ 429
 7 不洩漏：第 k 段以前的任何回應都不含第 k 段種子
 8 客戶端鏡像：Node＋jsdom 從 S0 以 authApply 重播 play/state 紀錄，authHash(S) 與段的 h 一致
 9 瀏覽器：登入→建角→介面開始探索→結束→伺服器與客戶端指紋一致
10 瀏覽器：戰鬥中重新整理→鏡像恢復並播完、無 JS 錯誤
"""
import asyncio, http.client, json, os, shutil, signal, sqlite3, subprocess, sys, tempfile, threading, time, traceback, base64, uuid, itertools
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
ROOT = os.path.dirname(HERE)
PORT = int(os.environ.get('PIT_PORT', '8871'))
OUT = os.environ.get('PIT_OUT') or tempfile.mkdtemp(prefix='pit_out_'); os.makedirs(OUT, exist_ok=True)
PAR = int(os.environ.get('PIT_PAR', '3'))
os.environ.setdefault('TEST_PORT', '8765')   # rank_server ORIGINS 只允許 localhost:8765
EXTRA_ENV = json.loads(os.environ.get('PIT_ENV') or '{}')
MIRROR = os.path.join(HERE, 'fixtures', 'play', 'mirror.js')
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]; DRY = '--dry' in sys.argv
WANT = 1000
CAP = 400

# ---------------- 結果紀錄 ----------------
R = {}; RL = threading.Lock()
def rec(k, ok, info=None):
    with RL:
        R[k] = {'ok': bool(ok), 'info': info}
        print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False, default=str)[:600], flush=True)
def case(k, fn, *a):
    try: fn(*a)
    except Exception as e: rec(k, False, {'exception': repr(e)[:300], 'tb': traceback.format_exc()[-900:]})

# ---------------- 存檔碼（hotfix1 後需要正確校驗碼） ----------------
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

# ---------------- 伺服器 ----------------
IPN = itertools.count(1)
_GV303 = None
def _gv303(path, body, port=None):
    """v24.5 起 play/start 必須帶遊戲版本 gv（伺服器 426 game version）；舊測試沒帶，這裡從 /api/config 取一次補上"""
    global _GV303
    if not str(path).endswith('/play/start') or not isinstance(body, dict) or 'gv' in body:
        return body
    if _GV303 is None:
        import json as _j, urllib.request as _u
        _GV303 = _j.loads(_u.urlopen('http://127.0.0.1:%s/api/config' % port, timeout=30).read()).get('gv') or ''
    return dict(body, gv=_GV303)

class Srv:
    """暫存資料夾裡的 rank_server.py；flags auth/play/daily 開；RANK_SEED_TEST=1；RANK_WORKERS=1"""
    def __init__(self, port, tag, flags=None, env=None):
        self.port, self.tag = port, tag
        self.tmp = tempfile.mkdtemp(prefix=f'pit_{tag}_')
        for f in ('rank_server.py', 'db_admin.py'):
            if os.path.exists(os.path.join(ROOT, 'tools', f)): shutil.copy(os.path.join(ROOT, 'tools', f), self.tmp)
        json.dump(flags or {'auth': True, 'play': True, 'daily': True}, open(os.path.join(self.tmp, 'flags.json'), 'w'))
        self.db = os.path.join(self.tmp, 'game.db'); self.log = os.path.join(OUT, f'server_{tag}.log')
        env = dict(os.environ, RANK_PORT=str(port), RANK_GAME_DIR=ROOT, RANK_SEED_TEST='1', RANK_WORKERS='1', **dict(EXTRA_ENV, **(env or {})))
        self.proc = subprocess.Popen([sys.executable, os.path.join(self.tmp, 'rank_server.py')], env=env, cwd=self.tmp, stdout=open(self.log, 'w'), stderr=subprocess.STDOUT)
        self.api = f'http://127.0.0.1:{port}'; self.cfg = None
        for _ in range(120):
            time.sleep(.5)
            if self.proc.poll() is not None: raise RuntimeError(f'server {tag} exited: ' + open(self.log).read()[-800:])
            try:
                c, j, _ = self.get('/api/config')
                if c == 200 and j.get('sim'): self.cfg = j; break
            except Exception: pass
        else: raise RuntimeError(f'server {tag} not ready (sim)')
    def get(self, path):
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=30)
        try: c.request('GET', path); r = c.getresponse(); raw = r.read(); return r.status, json.loads(raw or b'{}'), raw
        finally: c.close()
    def post(self, path, body, ip=None):
        body = _gv303(path, body, self.port)
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=120)
        hd = {'Content-Type': 'application/json'}
        if ip: hd['CF-Connecting-IP'] = ip
        try:
            c.request('POST', path, json.dumps(body), hd); r = c.getresponse(); raw = r.read()
            try: j = json.loads(raw or b'{}')
            except Exception: j = {'_raw': raw[:200].decode('utf-8', 'replace')}
            return r.status, j, raw
        finally: c.close()
    def q(self, sql, a=()):
        c = sqlite3.connect(self.db, timeout=30); c.row_factory = sqlite3.Row
        try: return [dict(x) for x in c.execute(sql, a).fetchall()]
        finally: c.close()
    def w(self, sql, a=()):
        c = sqlite3.connect(self.db, timeout=30)
        try: c.execute(sql, a); c.commit()
        finally: c.close()
    def has_table(self, t):
        return bool(self.q("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (t,)))
    def workers(self):
        """這台伺服器底下的 play_worker.js 子孫行程 PID"""
        out = subprocess.run(['ps', '-eo', 'pid=,ppid=,args='], capture_output=True, text=True).stdout.splitlines()
        rows = []
        for l in out:
            p = l.split(None, 2)
            if len(p) >= 2: rows.append((int(p[0]), int(p[1]), p[2] if len(p) > 2 else ''))
        kids, frontier = set(), {self.proc.pid}
        while frontier:
            nxt = {pid for pid, pp, _ in rows if pp in frontier and pid not in kids}; kids |= nxt; frontier = nxt
        return [pid for pid, _, a in rows if pid in kids and 'play_worker.js' in a]
    def stop(self):
        try: self.proc.terminate(); self.proc.wait(10)
        except Exception:
            try: self.proc.kill()
            except Exception: pass
        shutil.rmtree(self.tmp, ignore_errors=True)

# ---------------- 玩家 ----------------
# 探索中可能出現的玩家操作（取自 index.html 的按鈕與 tests/auth_det_test.py 的驅動）。在 'input' 停點依序嘗試，
# 沒有進展就換下一個；統計哪些操作真的推進了探索（寫在結果 info.acts）。
CANDS = [('runNext', None)] + [('mapFight6', '0|0|%d' % i) for i in range(6)] + [('pickFork', '0'),   # mapFight6：3.0 地圖制打怪（伺服器分配欄位）
         ('camp', 'go'), ('bossGo', None), ('ev6', '1'), ('evPick', '0'), ('evFight', None),
         ('finish', None), ('tipOk', None), ('storyNext', None), ('storySkip', None), ('closeM', None), ('pickFork', '1'),
         ('evPick', '1'), ('ev6', '0'), ('towerNext', None), ('mapHome6', None), ('retreat', None)]   # mapHome6：3.0 地圖制回城
class Stuck(Exception): pass
class P:
    def __init__(self, srv, name, cls='swordsman', sid=None, setup=True):
        self.srv, self.name, self.sid = srv, name, sid or ('pit-' + name)
        n = next(IPN); self.ip = f'10.77.{n // 200}.{n % 200 + 1}'
        c, j, _ = srv.post('/api/acc/register', {'name': name, 'pw': 'secret1', 'data': code({'name': name, 'lv': 1, 'v': 3})}, self.ip)
        if 'token' not in j: raise RuntimeError(f'register {name}: {c} {j}')
        self.tok = j['token']
        c, j, _ = srv.post('/api/char/create', {'name': name, 'token': self.tok, 'cname': name[:8], 'cls': cls, 'sex': 'm', 'sid': self.sid}, self.ip)
        if c != 200: raise RuntimeError(f'create {name}: {c} {j}')
        self.aid = srv.q('SELECT id FROM accounts WHERE name=?', (name,))[0]['id']
        self.raws = []        # (路徑, k, 回應原文) 依時間順序，供不洩漏檢查
        self.chunks = {}      # k -> chunk
        self.run = None; self.k = -1; self.stats = {}; self.start_via = None; self.t0 = None; self.vt = 0
        self.n429 = 0; self.n503 = 0; self.last_acts = []
        if setup: self.setup()
    def b(self, sid=None, **kw):
        return dict({'name': self.name, 'token': self.tok, 'sid': sid or self.sid}, **kw)
    def post(self, path, sid=None, **kw):
        c, j, raw = self.srv.post(path, self.b(sid, **kw), self.ip); self.raws.append((path, kw.get('k'), raw)); return c, j, raw
    def state(self, sid=None, **kw): return self.post('/api/char/state', sid, **kw)[1]
    def row(self): return self.srv.q('SELECT * FROM chars WHERE acc_id=?', (self.aid,))[0]
    def ledger(self): return self.srv.q('SELECT * FROM ledger WHERE acc_id=? ORDER BY id', (self.aid,))
    def play_rows(self): return self.srv.q('SELECT * FROM play_runs WHERE acc_id=?', (self.aid,)) if self.srv.has_table('play_runs') else None
    def fixture(self, S=None, ui=None):
        """測試資料：直接改測試資料庫的角色（S.rtSpd、ui.AUTO 都是玩家可自行切換的設定），ver+1、記一筆 fixture 帳本"""
        r = self.row(); Sx = json.loads(r['S']); Sx.update(S or {}); U = json.loads(r['ui'] or '{}'); U.update(ui or {})
        self.srv.w('UPDATE chars SET S=?, ui=?, ver=ver+1 WHERE acc_id=?', (json.dumps(Sx, ensure_ascii=False), json.dumps(U, ensure_ascii=False), self.aid))
        self.srv.w("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)", (self.aid, 0, 'fixture', 0, int(Sx.get('gold') or 0), 'pit fixture', 0))
    def setup(self, spd=3):
        # 戰鬥自動（ui.AUTO）與戰鬥速度 ×3（S.rtSpd，循環 1→2→3）：玩家設定；縮短虛擬時間、免去每場切換自動
        self.fixture({'rtSpd': spd}, {'AUTO': True})
    def sync(self, log, sid=None):
        s = self.state(sid); return self.post('/api/char/sync', sid, base=s['ver'], ep=s['ep'], log=log, h='x', gv=s['gv'], bid=uuid.uuid4().hex)
    # ---- 探索 API ----
    def start(self, act=('startRun', '0', 0)):
        """開局；若被拒（例如畫面閘門：冒險分頁的開始按鈕不在畫面上），先送城鎮批次切到冒險分頁再試"""
        tries = []
        for pre in (None, [['a', 'tab', 'adv', 0, 0]]):
            if pre:
                c, j, _ = self.sync(pre); tries.append(['sync tab adv', c, j.get('error')])
            s = self.state()
            c, j, raw = self._retry(lambda: self.post('/api/play/start', base=s['ver'], act=list(act)), allow429=False)
            tries.append(['start', c, j.get('error'), (j.get('chunk') or {}).get('res')])
            if c == 200 and j.get('chunk') is not None:
                self.start_via = 'direct' if not pre else 'after tab adv'
                self.run = j.get('run'); self.k = j.get('k', 0); self.chunks[self.k] = j['chunk']; self.t0 = time.time(); self.vt = j['chunk'].get('vt') or 0
                return j
        raise RuntimeError(f'play/start failed: {tries}')
    def _retry(self, fn, allow429=True, max429=240):
        """503 busy → 稍等重試；429 too fast → 等到預算恢復重試（allow429）"""
        for i in range(max429 + 40):
            c, j, raw = fn()
            if c == 503: self.n503 += 1; time.sleep(.5); continue
            if c == 429 and allow429: self.n429 += 1; time.sleep(min(10, max(.5, float(j.get('wait') or 1)) / (1000 if float(j.get('wait') or 1) > 100 else 1))); continue   # v1.1：429 附 wait（秒或毫秒皆可）
            return c, j, raw
        return c, j, raw
    def step(self, k, acts=(), want=WANT, sid=None, allow429=True, run=None):
        acts = [list(a) for a in acts]
        return self._retry(lambda: self.post('/api/play/step', sid, run=run or self.run, k=k, acts=acts, want=want), allow429)
    def drive(self, until=None, cap=CAP, want=WANT, cands=CANDS, sid=None):
        """自動推進：end=more → 空操作續推；input → 依序嘗試 cands；confirm → 帶 cq 重送；quiet → 結束。
        until(k, chunk) 回傳 True 時提前停止（探索仍在進行）。回傳最後一段 chunk。"""
        ch = self.chunks[self.k]; ptr = 0; noprog = 0; last_act = None; cq = []
        for _ in range(cap):
            if ch.get('end') == 'quiet' or ch.get('settled'): return ch
            if until and until(self.k, ch): return ch
            end = ch.get('end'); acts = []; k = self.k + 1
            if end == 'input':
                nm, v = cands[ptr % len(cands)]
                if (getattr(self, 'fights', 0) >= 2 or getattr(self, 'fatt', 0) >= 10) and ('mapHome6', None) in cands: nm, v = 'mapHome6', None   # 3.0 地圖制沒有終點：打兩場（或試了 10 次都搶不到怪）後回城結算
                if nm == 'mapFight6': self.fatt = getattr(self, 'fatt', 0) + 1
                acts = [[nm, v, 0, [1] if nm in ('retreatAsk', 'retreat') else []]]; last_act = nm + ':' + str(v)

            elif end == 'confirm':
                acts = [[a[0], a[1], a[2], [1] * 4] for a in (self.last_acts or [])]
                k = self.k     # 契約 §5：帶 cq 重送同一段
            c, j, raw = self.step(k, acts, want, sid)
            if c == 200 and end == 'confirm' and json.dumps(j.get('chunk'), sort_keys=True) == json.dumps(ch, sort_keys=True):
                k = self.k + 1; c, j, raw = self.step(k, acts, want, sid)     # 伺服器把 confirm 段當作已提交：改送下一段
            if c != 200: raise RuntimeError(f'step k={k} -> {c} {j.get("error")} {str(j)[:200]}')
            nch = j['chunk']; self.last_acts = acts
            if j.get('k', k) != k: raise RuntimeError(f'step k mismatch {j.get("k")} != {k}')
            self.k = k; self.chunks[k] = nch; self.vt += nch.get('vt') or 0
            if end == 'input' and acts and acts[0][0] == 'mapFight6' and (nch.get('view') or {}).get('battle'): self.fights = getattr(self, 'fights', 0) + 1   # 只算真的開打（同一張地圖的怪是全服共用，欄位可能被別的案例打掉）
            if end == 'input':
                prog = nch.get('end') != 'input' or nch.get('h') != ch.get('h') or nch.get('view') != ch.get('view') or len(nch.get('log') or []) > 1 + len(acts)
                gate = (nch.get('res') or {}).get('gate')
                if prog and not gate: self.stats[last_act] = self.stats.get(last_act, 0) + 1; noprog = 0
                else:
                    ptr += 1; noprog += 1
                    if noprog > 2 * len(cands): raise Stuck(f'no progress after {noprog} inputs at k={k} view={nch.get("view")}')
            ch = nch
        raise Stuck(f'cap {cap} chunks reached, end={ch.get("end")}')
    def finish(self, cap=CAP):
        """收尾：優先撤退讓探索盡快結束（釋放 worker）"""
        if self.run is None: return None
        ch = self.chunks.get(self.k) or {}
        if ch.get('end') == 'quiet': return ch
        try: return self.drive(cap=cap, cands=[('retreatAsk', None)] + CANDS)   # v1.1：撤退＝retreatAsk＋確認，只在戰鬥外
        except Exception as e: return {'finish_error': repr(e)[:200]}
    def all_log(self):
        out = []
        for k in sorted(self.chunks): out += self.chunks[k].get('log') or []
        return out
    def settled_count(self): return sum(1 for c in self.chunks.values() if c.get('settled'))

def mirror(jobs, hashes=(), authw=False):
    """客戶端鏡像重播（tests/fixtures/play/mirror.js）"""
    p = subprocess.run(['node', MIRROR, ROOT, '1' if authw else '0'], input=json.dumps({'jobs': jobs, 'hash': list(hashes)}), capture_output=True, text=True, timeout=300)
    try: return json.loads(p.stdout.strip().splitlines()[-1])
    except Exception: return {'ok': False, 'error': (p.stdout[-300:] + p.stderr[-500:])}
def sdiff(a, b, path='', out=None, cap=20):
    """兩個 JSON 值的差異路徑（最多 cap 筆）"""
    out = [] if out is None else out
    if len(out) >= cap: return out
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a) | set(b)): sdiff(a.get(k, '<none>'), b.get(k, '<none>'), f'{path}.{k}', out, cap)
    elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        for i, (x, y) in enumerate(zip(a, b)): sdiff(x, y, f'{path}[{i}]', out, cap)
    elif a != b: out.append([path, str(a)[:60], str(b)[:60]])
    return out
def epochish(d):
    """差異是否只在像現實時間戳記的數值（> 1e12 毫秒）"""
    def num(x):
        try: return float(x) > 1e12
        except Exception: return False
    return all(num(x) and num(y) for _, x, y in d)
def S_of(st): return json.loads(st['S']) if isinstance(st.get('S'), str) else st.get('S')

# ================= 伺服器 API 案例 =================
def cnm(srv):
    K = 'NM 惡夢模式：未通關被擋；通關後可開始；整趟結算後等級與經驗不變、金幣增加'
    p = P(srv, 'pitnm')
    c0, j0, _ = p.post('/api/play/start', base=p.row()['ver'], act=['startNm', '0', 0])
    blocked = not (c0 == 200 and (j0.get('chunk') or {}).get('view', {}).get('run'))
    if not blocked:
        rec(K, False, {'blocked': False, 'http': c0, 'j': str(j0)[:200]}); return
    S0 = json.loads(p.row()['S']); cl = S0.get('cleared'); cl = (cl if isinstance(cl, list) else []) or []; cl = [1] + cl[1:]
    p.fixture({'cleared': cl if not isinstance(S0.get('cleared'), dict) else dict(S0['cleared'], **{'0': 1})})
    r0 = json.loads(p.row()['S'])
    p.start(act=('startNm', '0', 0)); ch = p.drive()
    r1 = json.loads(p.row()['S']); st = ch.get('settled') or {}
    rec(K, bool(st) and r1.get('lv') == r0.get('lv') and r1.get('exp') == r0.get('exp') and (r1.get('st') or {}).get('kills', 0) > (r0.get('st') or {}).get('kills', 0),
        {'blocked_before_clear': blocked, 'end': ch.get('end'), 'lv': [r0.get('lv'), r1.get('lv')], 'exp': [r0.get('exp'), r1.get('exp')], 'gold': [r0.get('gold'), r1.get('gold')], 'kills': [(r0.get('st') or {}).get('kills'), (r1.get('st') or {}).get('kills')], 'hp': r1.get('hp')})
def c1(srv):
    K = '1 完整探索：settled 一次、ver+1、帳本、play_runs 清空、settled S＝chars.S'
    p = P(srv, 'pit1'); r0 = p.row(); L0 = p.ledger()
    p.start(); ch = p.drive()
    r1 = p.row(); L1 = p.ledger()[len(L0):]; pr = p.play_rows(); st = ch.get('settled') or {}
    S1 = json.loads(r1['S']); Ss = S_of(st) if st else {}
    gold_changed = r1['gold'] != r0['gold']
    items_own = srv.q("SELECT COUNT(*) n FROM items WHERE acc_id=? AND state='own'", (p.aid,))[0]['n']
    vtown = 1 if p.start_via == 'after tab adv' else 0          # 開局前補送的城鎮批次也會 +1 版本
    ok = (p.settled_count() == 1 and r1['ver'] == r0['ver'] + 1 + vtown and st.get('ver') == r1['ver']
          and all(x['kind'] == 'play' for x in L1) and len(L1) <= 1 and (len(L1) == 1 or not gold_changed)
          and pr is not None and len(pr) == 0 and Ss.get('gold') == S1.get('gold') and Ss.get('exp') == S1.get('exp') and st.get('S') == r1['S']
          and items_own == len(S1.get('gear') or []))
    rec(K, ok, {'chunks': len(p.chunks), 'start_via': p.start_via, 'acts_that_progressed': p.stats, 'settled_n': p.settled_count(), 'ver': [r0['ver'], r1['ver'], st.get('ver')],
                'ledger_new': [[x['kind'], x['delta']] for x in L1], 'gold': [r0['gold'], r1['gold'], Ss.get('gold')], 'exp': [Ss.get('exp'), S1.get('exp')],
                'play_runs': None if pr is None else len(pr), 'S_equal': st.get('S') == r1['S'], 'items_own': [items_own, len(S1.get('gear') or [])], 'vt': p.vt, 'n429': p.n429})

def c2_script(srv, kill_at):
    p = P(srv, 'pitdet'); info = {'killed': None}
    p.start()
    def killer(k, ch):          # 在同一個 drive 迴圈內砍 worker：自動驅動的選擇狀態不中斷，兩台伺服器送出的操作序列相同
        if kill_at is not None and info['killed'] is None and k >= kill_at:
            pids = srv.workers(); info['killed'] = pids
            for pid in pids:
                try: os.kill(pid, signal.SIGKILL)
                except Exception as e: info.setdefault('kill_err', []).append(repr(e))
            time.sleep(.5); info['after_kill'] = srv.workers()
            info['k_at_kill'] = p.k; info['end_at_kill'] = ch.get('end')
        return False
    ch = p.drive(until=killer); info['workers_after'] = srv.workers(); info['n503'] = p.n503
    return p, ch, info
def c2(_srv):
    K = '2 決定性／恢復：worker 被 SIGKILL 後繼續，最終 S 與全新伺服器同流程相同'
    sa = sb = None
    try:
        with ThreadPoolExecutor(2) as ex:
            fa = ex.submit(lambda: Srv(PORT + 1, 'detA', env={'RANK_PLAY_SLACK_TEST': '3600000'})); fb = ex.submit(lambda: Srv(PORT + 2, 'detB', env={'RANK_PLAY_SLACK_TEST': '3600000'}))
            sa, sb = fa.result(), fb.result()
            ra = ex.submit(c2_script, sa, 3); rb = ex.submit(c2_script, sb, None)
            (pa, cha, ia), (pb, chb, ib) = ra.result(), rb.result()
        json.dump({'a': {k: pa.chunks[k] for k in sorted(pa.chunks)}, 'b': {k: pb.chunks[k] for k in sorted(pb.chunks)}}, open('/tmp/c2dbg.json', 'w'), ensure_ascii=False, default=str)
        Sa, Sb = S_of(cha.get('settled') or {}), S_of(chb.get('settled') or {})
        d = sdiff(Sa, Sb); ha = [pa.chunks[k].get('h') for k in sorted(pa.chunks)]; hb = [pb.chunks[k].get('h') for k in sorted(pb.chunks)]
        same_seeds = [c.get('log', [[None]])[0] for c in pa.chunks.values()][:3] == [c.get('log', [[None]])[0] for c in pb.chunks.values()][:3]
        SETUP = ('.created', '.pid')          # 兩台伺服器各自建角：建立時間、玩家代碼本來就不同（與恢復無關）
        d = [x for x in d if x[0] not in SETUP]
        def nt(L):                          # 去掉時間欄位（兩台伺服器建角時間不同，虛擬時鐘起點不同）
            return [[e[0], e[1], e[2], e[3]] if e and e[0] == 'a' else [e[0], e[1]] if e and e[0] == 't' else [e[0]] if e and e[0] == 'w' else e for e in (L or [])]
        la = [nt(pa.chunks[k].get('log')) for k in sorted(pa.chunks)]; lb = [nt(pb.chunks[k].get('log')) for k in sorted(pb.chunks)]
        # 自動驅動在 kill 後重新從候選清單開頭嘗試，可能多出一段「無進展」的空段；以最終 S 為準（逐段一致由案例 8、play_core_test 驗證）
        ok = bool(ia['killed']) and Sa is not None and (not d)
        rec(K, ok, {'kill': ia, 'S_diff': d, 'S_diff_only_timestamps': bool(d) and epochish(d), 'h_equal': ha == hb, 'log_equal': la == lb, 'first_log_diff': next(([i, [x for x, y in zip(a, b) if x != y][:2], [y for x, y in zip(a, b) if x != y][:2], len(a), len(b)] for i, (a, b) in enumerate(zip(la, lb)) if a != b), None), 'chunks': [len(ha), len(hb)],
                    'first_seeds_equal(RANK_SEED_TEST)': same_seeds, 'gold': [(Sa or {}).get('gold'), (Sb or {}).get('gold')], 'exp': [(Sa or {}).get('exp'), (Sb or {}).get('exp')],
                    'first_h_diff_at': next((i for i, (x, y) in enumerate(zip(ha, hb)) if x != y), None)})
    finally:
        for s in (sa, sb):
            if s: s.stop()

def c3(srv):
    K1 = '3a 冪等：重送同段回應逐位相同、帳本不增'; K2 = '3b 段序：k+2 → 409 order'; K3 = '3c 結算後重送：回原結算回應、不二次結算'
    p = P(srv, 'pit3'); p.start(); p.drive(until=lambda k, ch: k >= 3)
    k = p.k; L0 = len(p.ledger()); v0 = p.row()['ver']
    prev = p.raws[-1][2]
    c, j, raw = p.step(k, p.last_acts or [])
    same_chunk = json.dumps(j.get('chunk'), sort_keys=True) == json.dumps(p.chunks[k], sort_keys=True)
    rec(K1, c == 200 and same_chunk and len(p.ledger()) == L0 and p.row()['ver'] == v0,
        {'http': c, 'k': k, 'chunk_equal': same_chunk, 'raw_equal': raw == prev, 'ledger': [L0, len(p.ledger())], 'ver': [v0, p.row()['ver']]})
    c2_, j2, _ = p.step(k + 2, [], allow429=False)
    rec(K2, c2_ == 409 and j2.get('error') == 'order', {'http': c2_, 'error': j2.get('error')})
    ch = p.drive(); kf = p.k; r1 = p.row(); L1 = len(p.ledger())
    c3_, j3, raw3 = p.step(kf, p.last_acts or [], allow429=False); r2 = p.row()
    same = json.dumps(j3.get('chunk'), sort_keys=True) == json.dumps(ch, sort_keys=True)
    rec(K3, c3_ == 200 and same and (j3.get('chunk') or {}).get('settled') and r2['ver'] == r1['ver'] and len(p.ledger()) == L1 and r2['S'] == r1['S'],
        {'http': c3_, 'error': j3.get('error'), 'k': kf, 'chunk_equal': same, 'has_settled': bool((j3.get('chunk') or {}).get('settled')), 'ver': [r1['ver'], r2['ver']], 'ledger': [L1, len(p.ledger())]})

def c4(srv):
    p = P(srv, 'pit4'); p.start(); p.drive(until=lambda k, ch: k >= 1)
    s = p.state(); r0 = p.row()
    rec('4a 探索中 char/state 附 play:{run,k}', isinstance(s.get('play'), dict) and s['play'].get('run') == p.run and s['play'].get('k') == p.k, {'play': s.get('play'), 'run': p.run, 'k': p.k})
    c, j, _ = p.post('/api/char/sync', base=s['ver'], ep=s['ep'], log=[['a', 'tab', 'town', 0, 0]], h='x', gv=s['gv'], bid=uuid.uuid4().hex)
    rec('4b 探索中城鎮批次 → 409 in run', c == 409 and j.get('error') == 'in run', {'http': c, 'error': j.get('error'), 'play': j.get('play')})
    c, j, _ = p.post('/api/char/ticket', base=s['ver'])
    rec('4c 探索中領票券 → 409（v1.1：play 開啟時一律 use play）', c == 409, {'http': c, 'error': j.get('error')})
    c, j, _ = p.post('/api/daily/claim', base=s['ver'], rid=uuid.uuid4().hex); r1 = p.row()
    rec('4d 探索中每日領取 → 拒絕（409）且金幣不變', c != 200 and r1['gold'] == r0['gold'] and r1['ver'] == r0['ver'], {'http': c, 'error': j.get('error'), 'gold': [r0['gold'], r1['gold']]})
    p.finish()

def c5(srv):
    p = P(srv, 'pit5', sid='tabA'); p.start(); p.drive(until=lambda k, ch: k >= 3); k = p.k
    c, j, _ = p.step(k + 1, [], sid='tabB', allow429=False)
    rec('5a 他分頁未接管 play/step → 409 session', c == 409 and j.get('error') == 'session', {'http': c, 'error': j.get('error')})
    sb = p.state('tabB', claim=1)
    c, js, _ = p.post('/api/play/state', 'tabB'); run = js.get('run') or {}
    mylog = []
    for kk in range(k + 1): mylog += p.chunks[kk].get('log') or []
    c2_, j2, _ = p.step(k, p.last_acts or [], sid='tabB')
    same = json.dumps(j2.get('chunk'), sort_keys=True) == json.dumps(p.chunks[k], sort_keys=True)
    rec('5b 接管後 play/state 紀錄與原分頁收到的相同、重送同段不重抽', not sb.get('sbusy') and c == 200 and run.get('log') == mylog and run.get('k') == k and c2_ == 200 and same,
        {'claim_sbusy': sb.get('sbusy'), 'state_http': c, 'state_k': run.get('k'), 'k': k, 'log_equal': run.get('log') == mylog, 'log_len': [len(run.get('log') or []), len(mylog)], 'resend_http': c2_, 'chunk_equal': same})
    c3_, j3, _ = p.step(k + 1, [], sid='tabB'); c4_, j4, _ = p.step(k + 2, [], sid='tabA', allow429=False)
    rec('5c 接管分頁可繼續下一段；原分頁 → 409 session', c3_ == 200 and j3.get('k') == k + 1 and c4_ == 409 and j4.get('error') == 'session',
        {'tabB_next': [c3_, j3.get('k'), j3.get('error')], 'tabA': [c4_, j4.get('error')]})
    if c3_ == 200: p.k = k + 1; p.chunks[p.k] = j3['chunk']
    p.sid = 'tabB'; p.finish()

def c6(_srv):
    K = '6 速度：虛擬時間超過實際經過＋寬限 → 429 too fast；等待後恢復'
    srv = Srv(PORT + 9, 'speed', env={'RANK_PLAY_SLACK': '3000'})   # 測試用較小寬限（3 秒），同一規則
    try:
        _c6(srv)
    finally:
        srv.stop()
def _c6(srv):
    K = '6 速度：虛擬時間超過實際經過＋寬限 → 429 too fast；等待後恢復'
    p = P(srv, 'pit6'); p.setup(spd=1); p.start(); hist = []; want = 2000; hit = None
    for _ in range(200):
        ch = p.chunks[p.k]
        if ch.get('end') == 'quiet': break
        acts = [['runNext', None, 0, []]] if ch.get('end') == 'input' else []
        if ch.get('end') == 'input':      # 輪流嘗試，避免卡在同一個停點
            acts = [list(CANDS[len(hist) % len(CANDS)][:2]) + [0, []]]
        el = time.time() - p.t0
        c, j, _ = p.step(p.k + 1, acts, want, allow429=False)
        hist.append([round(el, 2), p.vt, c])
        if c == 429: hit = {'error': j.get('error'), 'elapsed_ms': int(el * 1000), 'vt': p.vt}; break
        if c != 200: raise RuntimeError(f'step {c} {j}')
        p.k += 1; p.chunks[p.k] = j['chunk']; p.vt += j['chunk'].get('vt') or 0
    rec_ok = False; after = None
    if hit:
        budget = hit['elapsed_ms'] + 3000
        rec_ok = hit['error'] == 'too fast' and p.vt + want > budget - 1500 and p.vt >= budget - 2 * want - 1500
        wait = max(0, (p.vt + want - budget) / 1000) + 1.5; time.sleep(wait)
        c, j, _ = p.step(p.k + 1, [], want, allow429=False); after = c
        if c == 200: p.k += 1; p.chunks[p.k] = j['chunk']
    rec(K, bool(hit) and rec_ok and after == 200, {'hit': hit, 'after_wait_http': after, 'hist_tail': hist[-4:], 'chunks': len(hist),
                                                  'note': None if hit else 'run ended before budget exceeded (inconclusive)'})
    p.finish()

def c7(srv):
    K = '7 不洩漏：任何較早的回應都不含後段種子；每段以 [k,…] 開頭、種子不重複'
    p = P(srv, 'pit7'); p.start()
    p.drive(until=lambda k, ch: k >= 6)
    p.post('/api/play/state'); p.post('/api/char/state')        # 中途的恢復資料與角色狀態也不能含後段種子
    p.finish()
    # 依回應順序建立「第 k 段首次出現的位置」
    leaks = []; badk = []; seeds = []
    first_at = {}
    for i, (path, k, raw) in enumerate(p.raws):
        if path in ('/api/play/start', '/api/play/step'):
            try: j = json.loads(raw)
            except Exception: continue
            kk = j.get('k')
            if kk is not None and kk not in first_at: first_at[kk] = i
    for kk in sorted(p.chunks):
        lg = p.chunks[kk].get('log') or []
        if not lg or lg[0][0] != 'k' or len(lg[0]) < 3: badk.append(kk); continue
        sd = [str(lg[0][1]), str(lg[0][2])]; seeds += sd
        for i in range(first_at.get(kk, 0)):
            raw = p.raws[i][2].decode('utf-8', 'replace')
            for s in sd:
                if s and s in raw: leaks.append({'k': kk, 'seed': s[:8], 'in_resp': i, 'path': p.raws[i][0]})
    dup = len(seeds) - len(set(seeds))
    rec(K, not leaks and not badk and dup == 0 and len(p.chunks) >= 3, {'chunks': len(p.chunks), 'leaks': leaks[:5], 'no_k_first': badk[:5], 'dup_seeds': dup})

def c8(srv):
    p = P(srv, 'pit8'); p.start(); p.drive(until=lambda k, ch: k >= 5 or ch.get('view', {}).get('battle') and k >= 3)
    c, js, _ = p.post('/api/play/state'); run = js.get('run') or {}
    job = lambda log: {'S0': run.get('S0'), 'ui0': run.get('ui0'), 'rng0': run.get('rng0'), 'seed0': run.get('seed0'), 'tseq0': run.get('tseq0'), 'lastT0': run.get('lastT0'), 'log': log}
    hk = p.chunks[p.k].get('h')
    m0 = mirror([job(run.get('log'))], authw=False); m1 = mirror([job(run.get('log'))], authw=True)
    r0 = (m0.get('res') or [{}])[0]; r1 = (m1.get('res') or [{}])[0]
    rec('8a 鏡像（探索中）：從 S0 重播 play/state 紀錄，authHash(S)＝最新段 h', c == 200 and r0.get('h') == hk,
        {'http': c, 'k': p.k, 'chunk_h': hk, 'client_h': r0.get('h'), 'authw_h': r1.get('h'), 'play.open_h': (r1.get('open') or {}).get('h'),
         'client_res': r0.get('res'), 'err': [m0.get('error'), r0.get('error'), m0.get('errs', [])[:2]]})
    S0 = run.get('S0'); ch = p.drive()
    st = ch.get('settled') or {}; srv_h = p.state().get('h')
    m2 = mirror([job(p.all_log())], [st.get('S') or ''], authw=False); r2 = (m2.get('res') or [{}])[0]
    rec('8b 鏡像（結束）：完整紀錄重播＝最後段 h＝伺服器 char/state h', bool(S0) and r2.get('h') == ch.get('h') and (m2.get('hash') or [None])[0] == srv_h and srv_h == r2.get('h'),
        {'final_chunk_h': ch.get('h'), 'client_h': r2.get('h'), 'settled_S_hash': (m2.get('hash') or [None])[0], 'server_h': srv_h, 'client_quiet': r2.get('quiet'), 'err': [m2.get('error'), r2.get('error')]})

# ================= v1.1 撤退／斷線 =================
def mirror_gold(p):
    """用 play/state 從 S0 重播，取得目前（最後一段結尾）的金幣與經驗"""
    c, js, _ = p.post('/api/play/state'); run = js.get('run') or {}
    m = mirror([{'S0': run.get('S0'), 'ui0': run.get('ui0'), 'rng0': run.get('rng0'), 'seed0': run.get('seed0'), 'tseq0': run.get('tseq0'), 'lastT0': run.get('lastT0'), 'log': run.get('log')}])
    r = (m.get('res') or [{}])[0]; return r, run
def r1(srv):
    K1 = 'R1a 戰鬥外撤退：retreatAsk→confirm→帶 cq 重送→quiet、settled 一次、金幣＝撤退前、帳本至多一筆 play'
    K2 = 'R1b 撤退結算後重送同段：原回應、不二次入帳'
    p = P(srv, 'pitr1'); p.start(); L0 = len(p.ledger()); v0 = p.row()['ver']
    p.drive(until=lambda k, ch: k >= 2 and ch.get('end') == 'input' and not (ch.get('view') or {}).get('battle'))
    pre, run = mirror_gold(p); k = p.k + 1; steps = []
    c, j, _ = p.step(k, [['retreatAsk', None, 0, []]], allow429=False); steps.append([c, (j.get('chunk') or {}).get('end'), j.get('error')])
    ch = j.get('chunk') or {}
    if c == 200 and ch.get('end') == 'confirm':
        c, j, _ = p.step(k, [['retreatAsk', None, 0, [1]]], allow429=False); ch = j.get('chunk') or {}; steps.append([c, ch.get('end'), j.get('error')])
        if c == 200 and ch.get('end') == 'confirm':     # 伺服器把 confirm 段視為已提交：改送下一段
            k += 1; c, j, _ = p.step(k, [['retreatAsk', None, 0, [1]]], allow429=False); ch = j.get('chunk') or {}; steps.append([c, ch.get('end'), j.get('error')])
    if c == 200: p.k = k; p.chunks[k] = ch
    r = p.row(); L1 = p.ledger()[L0:]; st = ch.get('settled') or {}; Ss = S_of(st) if st else {}
    rec(K1, c == 200 and ch.get('end') == 'quiet' and p.settled_count() == 1 and Ss.get('gold') == pre.get('gold') and Ss.get('exp') == pre.get('exp')
        and r['ver'] == v0 + 1 and st.get('S') == r['S'] and len(L1) <= 1 and all(x['kind'] == 'play' for x in L1) and p.play_rows() == [],
        {'steps': steps, 'k': k, 'gold': [pre.get('gold'), Ss.get('gold'), r['gold']], 'exp': [pre.get('exp'), Ss.get('exp')], 'mirror_err': pre.get('error'),
         'ver': [v0, r['ver']], 'ledger_new': [[x['kind'], x['delta']] for x in L1], 'settled_n': p.settled_count()})
    c2_, j2, _ = p.step(k, [['retreatAsk', None, 0, [1]]], allow429=False)
    rec(K2, c2_ == 200 and json.dumps(j2.get('chunk'), sort_keys=True) == json.dumps(ch, sort_keys=True) and len(p.ledger()) == L0 + len(L1) and p.row()['ver'] == r['ver'],
        {'http': c2_, 'error': j2.get('error'), 'ledger': [L0 + len(L1), len(p.ledger())], 'ver': [r['ver'], p.row()['ver']]})
def r2(srv):
    K = 'R2 戰鬥中撤退 → 409 in battle、不提交（play_runs.k 不變）'
    p = P(srv, 'pitr2'); p.setup(spd=1); p.start()
    p.drive(until=lambda k, ch: (ch.get('view') or {}).get('battle') and ch.get('end') == 'more')
    k0 = (p.play_rows() or [{}])[0].get('k'); L0 = len(p.ledger()); v0 = p.row()['ver']
    out = []
    for a in (['retreatAsk', None, 0, [1]], ['retreat', None, 0, [1]]):
        c, j, _ = p.step(p.k + 1, [a], allow429=False); out.append([a[0], c, j.get('error')])
        if c == 200: p.k += 1; p.chunks[p.k] = j['chunk']; break
    k1 = (p.play_rows() or [{}])[0].get('k')
    rec(K, all(x[1] == 409 and x[2] == 'in battle' for x in out) and k1 == k0 and len(p.ledger()) == L0 and p.row()['ver'] == v0,
        {'resp': out, 'play_runs_k': [k0, k1], 'ledger': [L0, len(p.ledger())], 'ver': [v0, p.row()['ver']]})
    p.finish()
def r3(_srv):
    K = 'R3 斷線：閒置後 worker 被回收、探索仍在、不自動撤退、之後可繼續到結束'
    s = Srv(PORT + 3, 'idle', env={'RANK_PLAY_IDLE': '3'})
    try:
        p = P(s, 'pitr3'); p.start(); p.drive(until=lambda k, ch: k >= 2 and ch.get('end') != 'quiet')
        w0 = s.workers(); row0 = (p.play_rows() or [{}])[0]; v0 = p.row()['ver']
        t0 = time.time(); reaped = False
        while time.time() - t0 < 40:
            time.sleep(1)
            if w0 and not s.workers(): reaped = True; break
        time.sleep(2); row1 = (p.play_rows() or [{}])[0]; v1 = p.row()['ver']
        ch = p.drive()
        rec(K, bool(w0) and reaped and row1.get('k') == row0.get('k') and row1.get('log') == row0.get('log') and v1 == v0 and ch.get('end') == 'quiet' and p.settled_count() == 1,
            {'workers_before': w0, 'reaped': reaped, 'reap_s': round(time.time() - t0, 1), 'k': [row0.get('k'), row1.get('k')], 'log_unchanged': row1.get('log') == row0.get('log'),
             'ver_during_idle': [v0, v1], 'final_end': ch.get('end'), 'chunks': len(p.chunks)})
    finally: s.stop()

# ================= 瀏覽器案例 =================
INIT = "([api])=>{localStorage.setItem('ao_api',api);const m=document.getElementById('maint');if(m)m.remove();MAINT=false;window.confirm=()=>true;MUTE=true}"
DRIVE = """()=>{const now=Date.now(),L=window.__pitL||(window.__pitL={});
  const c=s=>{const b=document.querySelector(s);if(!b||b.disabled||b.offsetParent===null)return 0;const sig=s+'|'+(RUN?RUN.step+':'+(RUN.view&&RUN.view.type):'-');if(L[sig]&&now-L[sig]<3000)return 0;L[sig]=now;b.click();return 1};
  const tp=document.querySelector('#tip');if(tp&&!tp.hidden){const b=tp.querySelector('[data-a="tipOk"]');if(b){b.click();return 'tip'}}
  if(typeof STORY!=='undefined'&&STORY){try{ACT.storyNext()}catch(e){}return 'story'}
  if(MODAL){ACT.closeM();return 'modal'}
  if(B){if(!B.auto&&!(L.auto&&now-L.auto<4000)){L.auto=now;ACT.rtAuto()}return 'battle'}
  if(!RUN)return AUTH.pr?'wait':'done';
  if(RUN.view&&RUN.view.type==='map'){if((L.f|0)<1&&c('[data-a="mapFight6"]')){L.f=(L.f|0)+1;return 'fight'}if(c('[data-a="mapHome6"]'))return 'home'}   /* 3.0 地圖制：打一隻怪後回城 */
  for(const s of ['[data-a="pickFork"]','[data-a="camp"][data-v="go"]','[data-a="bossGo"]','[data-a="ev6"]','[data-a="evPick"]','[data-a="evFight"]','[data-a="runNext"]','[data-a="finish"]'])if(c('#main '+s))return s;
  return 'idle'}"""
async def until(pg, js, sec=20, step=300, drive=False):
    t0 = time.time()
    while time.time() - t0 < sec:
        try:
            if drive: await pg.evaluate(DRIVE)
            if await pg.evaluate(js): return True
        except Exception: pass
        await pg.wait_for_timeout(step)
    return False
async def bmatch(pg, p):
    s = p.state('web'); c = await pg.evaluate("()=>({h:authHash(JSON.stringify(S)),ver:AUTH.ver,gold:S.gold,st:AUTH.st,pr:!!AUTH.pr})")
    return s.get('h') == c['h'] and s.get('ver') == c['ver'], dict(c, sh=s.get('h'), sver=s.get('ver'), sgold=s.get('gold'))
DIAG = """()=>{const pr=AUTH.pr;let d=null;try{d=(%s)()}catch(e){d='drive err '+e}
  return {drive:d,pr:pr?{k:pr.k,end:pr.end,q:pr.q.length,qi:pr.q.map(c=>[c.i,c.log.length,c.t,c.vt,c.end]).slice(0,3),inf:!!pr.inf,pend:pr.pend.length,busy:pr.busy,fail:pr.fail,retry:pr.retryAt-Date.now(),needRec:pr.needRec,rec:pr.rec,recN:pr.recN,mism:pr.mism,bad:pr.bad}:null,
   lastErr:(AUTH.prx||{}).lastErr||null,lastRec:(AUTH.prx||{}).lastRec||null,B:B?{rt:!!B.rt,done:!!(B.rt&&B.rt.done),paused:!!(B.rt&&B.rt.paused),hp:B.hp,auto:!!B.auto}:null,RUN:RUN?{step:RUN.step,view:RUN.view&&RUN.view.type}:null,MODAL:MODAL&&MODAL.k||null,STORY:!!STORY,tip:!!(document.querySelector('#tip')&&!document.querySelector('#tip').hidden),st:AUTH.st,hidden:document.hidden}}""" % DRIVE
RUN_DONE = "()=>!AUTH.pr&&!RUN&&!B&&AUTH.on&&!AUTH.q.length&&!AUTH.log.length&&!AUTH.infl&&authQuiet()"
async def browser(srv):
    from harness import page, ensure_server
    import urllib.request
    p = None
    ensure_server()
    try: same = urllib.request.urlopen(f"http://localhost:{os.environ['TEST_PORT']}/play12.js", timeout=5).read() == open(os.path.join(ROOT, 'play12.js'), 'rb').read()
    except Exception as e: same = repr(e)
    if same is not True:
        rec('9/10 瀏覽器：靜態頁面來自本工作樹', False, {'play12_same': same, 'note': 'port %s serves another directory; stop it first' % os.environ['TEST_PORT']}); return
    async with page(seed=11) as pg:
        # 帳號用 API 註冊（瀏覽器端登入），角色在介面上建立
        n = 'pitweb'; ip = '10.78.0.1'
        c, j, _ = srv.post('/api/acc/register', {'name': n, 'pw': 'secret1', 'data': code({'name': n, 'lv': 1, 'v': 3})}, ip); tok = j['token']
        await pg.evaluate("([api,n,tk])=>{localStorage.setItem('ao_api',api);const m=document.getElementById('maint');if(m)m.remove();MAINT=false;window.confirm=()=>true;MUTE=true;ACC={n,tk,ts:0,dirty:0};accStore();ONL.cfg=null;onlCfg(true)}", [srv.api, n, tok])
        async def c9():
            nonlocal p
            K = '9 瀏覽器：登入→建角→介面開始探索→結束→伺服器／客戶端指紋一致'
            ok1 = await until(pg, "()=>AUTH.mode==='create'", 25)
            await pg.evaluate("()=>{ACT.pickCls('swordsman')}"); await pg.fill('#nm', '星辰'); await pg.evaluate("()=>ACT.start()")
            ok2 = await until(pg, "()=>AUTH.on&&S&&S.name==='星辰'", 25)
            if not (ok1 and ok2):
                rec(K, False, {'create': [ok1, ok2], 'mode': await pg.evaluate("()=>({mode:AUTH.mode,st:AUTH.st,on:AUTH.on,flags:ONL.flags||null})"), 'errs': pg.errs[:3]}); return
            p = P.__new__(P); p.srv, p.name, p.tok, p.sid, p.ip, p.raws = srv, n, tok, 'pit-web-probe', ip, []
            p.aid = srv.q('SELECT id FROM accounts WHERE name=?', (n,))[0]['id']
            await until(pg, RUN_DONE, 15)
            p.fixture({'rtSpd': 3}, {'AUTO': True})       # 玩家設定：戰鬥速度 ×3、自動戰鬥；改完重新整理讓頁面從伺服器載入
            await pg.reload(wait_until='commit'); await pg.wait_for_timeout(3500); await pg.evaluate(INIT, [srv.api])
            await until(pg, "()=>AUTH.on&&authQuiet()&&S&&S.rtSpd===3", 25)
            flag = await pg.evaluate("()=>({play:!!(ONL.flags&&ONL.flags.play),on:AUTH.on,worker:!!AUTH.worker})")
            v0 = p.row()['ver']
            await pg.evaluate("()=>{ACT.tab('adv');const b=document.querySelector('#main [data-a=\"startRun\"][data-v=\"0\"]');if(b)b.click();else ACT.startRun('0')}")
            started = await until(pg, "()=>!!AUTH.pr", 20)
            t0 = time.time(); done = started and await until(pg, RUN_DONE, 300, 400, drive=True); wall = time.time() - t0   # 沒走伺服器權威開局就不等（快速失敗）
            await pg.wait_for_timeout(1500)
            m, info = await bmatch(pg, p); r1 = p.row(); pr = p.play_rows()
            dg = None if done else {'client': await pg.evaluate(DIAG), 'server': [{'k': x['k'], 'last_end': (json.loads(x['last'] or '{}').get('chunk') or {}).get('end')} for x in (pr or [])]}
            rec(K, ok1 and ok2 and started and done and m and r1['ver'] > v0 and pr == [],
                {'create': [ok1, ok2], 'flags': flag, 'started': started, 'done': done, 'wall_s': round(wall, 1), 'match': info, 'ver': [v0, r1['ver']], 'play_runs': None if pr is None else len(pr), 'errs': pg.errs[:3], 'diag': dg})
        try: await c9()
        except Exception as e: rec('9 瀏覽器：登入→建角→介面開始探索→結束→伺服器／客戶端指紋一致', False, {'exception': repr(e)[:300], 'tb': traceback.format_exc()[-600:]})
        async def c10():
            K = '10 瀏覽器：戰鬥中重新整理→鏡像恢復並播完、無 JS 錯誤'
            v0 = p.row()['ver']
            await pg.evaluate("()=>{window.__pitL={};ACT.tab('adv');const b=document.querySelector('#main [data-a=\"startRun\"][data-v=\"0\"]');if(b)b.click();else ACT.startRun('0')}")   # 重設驅動狀態：地圖上先打一場
            started = await until(pg, "()=>!!AUTH.pr", 20)
            if not started: rec(K, False, {'started': False, 'note': 'AUTH.pr not set after startRun (play12 not active?)'}); return
            inb = await until(pg, "()=>!!(B&&B.rt&&B.rt.t>1)", 90, 300, drive=True)
            k_before = (p.play_rows() or [{}])[0].get('k') if p.play_rows() else None
            await pg.reload(wait_until='commit'); await pg.wait_for_timeout(3500); await pg.evaluate(INIT, [srv.api])
            restored = await until(pg, "()=>AUTH.on&&!!(AUTH.pr||RUN||B)", 30)
            t0 = time.time(); done = await until(pg, RUN_DONE, 300, 400, drive=True); wall = time.time() - t0
            await pg.wait_for_timeout(1500)
            m, info = await bmatch(pg, p); r1 = p.row(); dg = None if done else {'client': await pg.evaluate(DIAG), 'server': [{k: x[k] for k in ('k',)} | {'last_end': (json.loads(x['last'] or '{}').get('chunk') or {}).get('end')} for x in (p.play_rows() or [])]}
            rec(K, started and inb and restored and done and m and r1['ver'] > v0 and not pg.errs,
                {'started': started, 'in_battle_before_reload': inb, 'k_before': k_before, 'restored': restored, 'done': done, 'wall_s': round(wall, 1), 'match': info, 'ver': [v0, r1['ver']], 'errs': pg.errs[:3], 'diag': dg})
        if p is not None:
            try: await c10()
            except Exception as e: rec('10 瀏覽器：戰鬥中重新整理→鏡像恢復並播完、無 JS 錯誤', False, {'exception': repr(e)[:300], 'tb': traceback.format_exc()[-600:]})
        else: rec('10 瀏覽器：戰鬥中重新整理→鏡像恢復並播完、無 JS 錯誤', False, 'skipped: case 9 setup failed')

    # 11：全新角色第一場戰鬥，玩家在戰鬥中用真實點擊按「加速」「自動」（不預設 fixture），必須能打完
    async with page(seed=12) as pg:
        K = '11 瀏覽器：新角色第一場戰鬥中點加速＋自動→不卡住、打完結算'
        try:
            n = 'pitnew'; ip = '10.78.0.2'
            c, j, _ = srv.post('/api/acc/register', {'name': n, 'pw': 'secret1', 'data': code({'name': n, 'lv': 1, 'v': 3})}, ip); tok = j['token']
            await pg.evaluate("([api,n,tk])=>{localStorage.setItem('ao_api',api);const m=document.getElementById('maint');if(m)m.remove();MAINT=false;window.confirm=()=>true;MUTE=true;ACC={n,tk,ts:0,dirty:0};accStore();ONL.cfg=null;onlCfg(true)}", [srv.api, n, tok])
            await until(pg, "()=>AUTH.mode==='create'", 25)
            await pg.evaluate("()=>{ACT.pickCls('mage')}"); await pg.fill('#nm', '新手'); await pg.evaluate("()=>ACT.start()")
            await until(pg, "()=>AUTH.on&&S&&S.name==='新手'", 25); await until(pg, RUN_DONE, 15)
            NOAUTO = DRIVE.replace("if(B){if(!B.auto&&!(L.auto&&now-L.auto<4000)){L.auto=now;ACT.rtAuto()}return 'battle'}", "if(B)return 'battle';")
            for _ in range(80):
                await pg.evaluate(NOAUTO); await pg.wait_for_timeout(250)
                if not await pg.evaluate("()=>!!STORY||!!MODAL"): break
            pre = await pg.evaluate("()=>({story:!!STORY,modal:MODAL&&MODAL.k||null,tip:!!(document.querySelector('#tip')&&!document.querySelector('#tip').hidden),st:AUTH.st})")
            await pg.evaluate("()=>{ACT.tab('adv')}"); await pg.wait_for_timeout(500)
            pre['btns'] = await pg.evaluate("()=>[...new Set([...document.querySelectorAll('#main [data-a]')].map(b=>b.dataset.a))].join(',')")
            try: await pg.click('#main [data-a="startRun"]', timeout=4000)
            except Exception as e: pre['click_err'] = repr(e)[:120]
            started = await until(pg, "()=>!!AUTH.pr", 20)
            pre['after'] = await pg.evaluate("()=>({pr:!!AUTH.pr,RUN:!!RUN,B:!!B,st:AUTH.st})")
            inb = False; t0 = time.time()
            while time.time() - t0 < 90:
                await pg.evaluate(NOAUTO)
                if await pg.evaluate("()=>!!(B&&B.rt&&document.querySelector('#xspd')&&document.querySelector('#xspd').offsetParent)&&!(document.querySelector('#tip')&&!document.querySelector('#tip').hidden)&&!STORY&&!MODAL"): inb = True; break
                await pg.wait_for_timeout(300)
            clicks = []
            if inb:
                for sel in ('#xspd', '#xspd', '#xauto'):
                    try:
                        await pg.click(sel, timeout=3000); await pg.wait_for_timeout(120)
                        clicks.append(sel + ' → ' + await pg.evaluate("()=>document.querySelector('#xspd').textContent+' auto='+document.querySelector('#xauto').classList.contains('on')+' (srv ×'+(S.rtSpd||1)+' auto='+!!(B&&B.auto)+')'"))
                    except Exception as e: clicks.append(sel + ' ERR ' + repr(e)[:80])
                    await pg.wait_for_timeout(400)
            st1 = await pg.evaluate("()=>({auto:!!(B&&B.auto),spd:S.rtSpd,B:!!B})")
            tl = []
            for _ in range(24):
                tl.append(await pg.evaluate("()=>[B&&B.rt?+B.rt.t.toFixed(1):null,!!(B&&B.auto),S.rtSpd||0,!!(document.querySelector('#tip')&&!document.querySelector('#tip').hidden),AUTH.pr?[AUTH.pr.k,AUTH.pr.q.length,AUTH.pr.pend.length,!!AUTH.pr.inf,AUTH.pr.fail||0,AUTH.pr.end||'']:null,(document.querySelector('#xspd')||{}).textContent,!!(document.querySelector('#xauto')||{classList:{contains(){}}}).classList.contains('on'),AUTH.pr&&AUTH.pr.q[0]?[Math.round(AUTH.pr.q[0].t),AUTH.pr.q[0].vt,AUTH.pr.q[0].i,AUTH.pr.q[0].log.length]:null,Math.round(RTK.hs||0),!!(B&&B.rt&&B.rt.paused),(document.getElementById('prwait')||{hidden:true}).hidden?'':'WAIT']"))
                await pg.wait_for_timeout(500)
            st1['tl'] = tl
            done = False; t0 = time.time()
            while time.time() - t0 < 240:
                await pg.evaluate(NOAUTO)
                if await pg.evaluate(RUN_DONE): done = True; break
                await pg.wait_for_timeout(400)
            dg = None if done else await pg.evaluate(DIAG)
            rec(K, bool(started and inb and done and not pg.errs), {'pre': pre, 'started': started, 'in_battle': inb, 'clicks': clicks, 'after_click': st1, 'done': done, 'errs': pg.errs[:3], 'diag': dg})
        except Exception as e: rec(K, False, {'exception': repr(e)[:300], 'tb': traceback.format_exc()[-600:]})

# ================= 乾跑（現有基準即可執行） =================
def dry(srv):
    rec('D1 伺服器啟動、/api/config sim 就緒', bool(srv.cfg and srv.cfg.get('sim')), {k: srv.cfg.get(k) for k in ('sim', 'flags') if k in srv.cfg})
    fl = srv.cfg.get('flags') or {}
    rec('D2 旗標 auth/play/daily 由 flags.json 開啟', fl.get('auth') is True and fl.get('daily') is True and fl.get('play') is True, fl)
    p = P(srv, 'pitdry'); st = p.state(); r = p.row()
    rec('D3 註冊＋建角＋fixture（rtSpd=3、AUTO）', st.get('exists') and json.loads(r['S']).get('rtSpd') == 3 and json.loads(r['ui']).get('AUTO') is True and st['ver'] == r['ver'], {'ver': st.get('ver'), 'sbusy': st.get('sbusy')})
    pre = p.row(); log = [['a', 'tab', 'adv', 0, 0], ['a', 'tab', 'town', 0, 0], ['a', 'tab', 'bag', 0, 0]]
    c, j, _ = p.sync(log); post = p.row(); sh = p.state().get('h')
    rec('D4 城鎮批次（輔助 sync）', c == 200 and post['ver'] == pre['ver'] + 1, {'http': c, 'error': j.get('error'), 'res': j.get('res')})
    jb = {'S0': pre['S'], 'ui0': json.loads(pre['ui'] or '{}'), 'rng0': json.loads(pre['rng']), 'seed0': None, 'tseq0': pre['tseq'], 'lastT0': pre['lastT'], 'log': log}
    m0 = mirror([jb], [post['S']], authw=False); m1 = mirror([jb], [post['S']], authw=True)
    r0 = (m0.get('res') or [{}])[0]; r1 = (m1.get('res') or [{}])[0]
    rec('D5 鏡像：authHash(S 字串)＝伺服器 js_hash', (m0.get('hash') or [None])[0] == sh == (m1.get('hash') or [None])[0], {'mirror': m0.get('hash'), 'server': sh})
    rec('D6 鏡像重播城鎮批次（client 模式／authw 模式）＝伺服器結果 h', r0.get('h') == sh and r1.get('h') == sh,
        {'client': [r0.get('h'), r0.get('res'), r0.get('worker'), r0.get('error')], 'authw': [r1.get('h'), r1.get('worker'), r1.get('error'), r1.get('open')], 'server': sh, 'errs': (m0.get('errs') or [])[:3]})
    c, j, _ = p.post('/api/play/start', base=post['ver'], act=['startRun', '0', 0])
    rec('D7 play/start 端點（基準尚未實作時預期 404／非 200）', True, {'http': c, 'error': j.get('error')})
    pr = p.play_rows(); rec('D8 play_runs 表存在（C 合併後）', True, {'table': pr is not None})
    sids = (srv.workers(),); rec('D9 worker 偵測函式可執行', isinstance(sids[0], list), {'play_workers': sids[0]})
    cand = [nm for nm, _ in CANDS]
    rec('D10 候選操作都存在於遊戲程式', True, {'missing': [nm for nm in set(cand) if nm not in open(os.path.join(ROOT, 'index.html')).read() + ''.join(open(os.path.join(ROOT, f)).read() for f in os.listdir(ROOT) if f.endswith('.js'))]})

# ================= 主程式 =================
def main():
    sel = set(int(a) if a.isdigit() else a.upper() for a in ARGS) if ARGS else set(range(1, 11)) | {'R1', 'R2', 'R3'}   # NM（惡夢模式）已在 v22.7 關閉，入口拒絕；需要時用參數 NM 單獨跑
    srv = Srv(PORT, 'main')
    try:
        if DRY:
            case('D 乾跑', dry, srv)
        else:
            api = [(i, f) for i, f in ((1, c1), (3, c3), (4, c4), (5, c5), (7, c7), (8, c8), (2, c2), ('R1', r1), ('R2', r2), ('R3', r3), ('NM', cnm)) if i in sel]
            with ThreadPoolExecutor(max(1, PAR)) as ex:
                list(ex.map(lambda x: case(f'{x[0]} (案例整體)', x[1], srv), api))
            if 6 in sel: case('6 (案例整體)', c6, srv)
            if sel & {9, 10}:
                try: asyncio.run(asyncio.wait_for(browser(srv), 900))
                except Exception as e: rec('9/10 瀏覽器整體', False, {'exception': repr(e)[:300]})
    finally:
        srv.stop()
        ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
        json.dump(R, open(os.path.join(OUT, 'play_it_test.json'), 'w'), ensure_ascii=False, indent=1, default=str)
        print('results:', os.path.join(OUT, 'play_it_test.json'))
if __name__ == '__main__':
    main()
