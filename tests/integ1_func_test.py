"""integ1 23ed51f 獨立功能測試（不改正式程式、不跑大型戰鬥模擬）。
1 合法強化＋同批重送只扣一次  2 非法紀錄整批拒絕  3 回應遺失後重試取原結果  4 多分頁衝突不重複扣款、不默默丟棄
5 探索／戰鬥中按鈕閘門  6 待結算裝備限制（客戶端）  7 瀏覽器端到端基本流程。每案獨立。
用法：python3 tests/integ1_func_test.py（I1_PORT 預設 8841，I1_OUT 輸出資料夾）"""
import asyncio, http.client, itertools, json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, urllib.request, hashlib, traceback, uuid
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = os.environ.get('I1_PORT', '8841'); API = f'http://127.0.0.1:{PORT}'
OUT = os.environ.get('I1_OUT') or tempfile.mkdtemp(prefix='i1_out_'); os.makedirs(OUT, exist_ok=True)
tmp = tempfile.mkdtemp(prefix='i1_srv_')
for f in ('rank_server.py', 'db_admin.py'): shutil.copy(os.path.join(ROOT, 'tools', f), tmp)
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": true, "daily": true, "guildfee": true, "market": true, "rank": true}')
DBF = os.path.join(tmp, 'game.db')
P = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=dict(os.environ, RANK_PORT=PORT, RANK_GAME_DIR=ROOT, RANK_WORKERS='2'), stdout=open(os.path.join(OUT, 'server.log'), 'w'), stderr=subprocess.STDOUT)
import atexit; atexit.register(P.terminate)
SRC = itertools.count(0)
def post(path, body, src=None):
    c = http.client.HTTPConnection('127.0.0.1', int(PORT), timeout=60, source_address=(src or '127.0.0.1', 0))
    try: c.request('POST', path, json.dumps(body), {'Content-Type': 'application/json'}); r = c.getresponse(); return r.status, json.loads(r.read() or b'{}')
    finally: c.close()
for _ in range(90):
    time.sleep(.5)
    try:
        if json.loads(urllib.request.urlopen(API + '/api/config', timeout=3).read()).get('sim'): break
    except Exception: pass
def h36(j):
    h = 0; b = j.encode('utf-16-le')
    for i in range(0, len(b), 2): h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def code():   # hotfix1 後註冊存檔必須帶正確校驗碼（舊測試用假校驗碼 '.x' 會被 bad data 拒絕）
    j = json.dumps({'name': 'x', 'lv': 1, 'v': 3}); return 'AO1.' + base64.b64encode(j.encode()).decode() + '.' + h36(j)
def q(s, a=()):
    c = sqlite3.connect(DBF); c.row_factory = sqlite3.Row
    try: return [dict(x) for x in c.execute(s, a).fetchall()]
    finally: c.close()
def dbw(s, a=()):
    c = sqlite3.connect(DBF); c.execute(s, a); c.commit(); c.close()
def reg(n):
    src = '127.0.0.%d' % (2 + next(SRC) // 8)
    s, j = post('/api/acc/register', {'name': n, 'pw': 'secret1', 'data': code()}, src)
    if 'token' not in j: raise RuntimeError(f'register {n}: {s} {j}')
    return j['token']
def mk(n, cls='swordsman'):
    t = reg(n); post('/api/char/create', {'name': n, 'token': t, 'cname': n[:6], 'cls': cls, 'sex': 'm'}); return t
aid = lambda n: q('SELECT id FROM accounts WHERE name=?', (n,))[0]['id']
st = lambda n, t: post('/api/char/state', {'name': n, 'token': t})[1]
def fixture(n, **kw):
    """測試資料：直接設定測試資料庫角色（含金幣、素材），不改正式程式"""
    a = aid(n); S = json.loads(q('SELECT S FROM chars WHERE acc_id=?', (a,))[0]['S']); S.update(kw)
    dbw('UPDATE chars SET S=?, gold=?, lv=?, ver=ver+1 WHERE acc_id=?', (json.dumps(S, ensure_ascii=False), int(S.get('gold') or 0), int(S.get('lv') or 1), a))
    dbw("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)", (a, 0, 'fixture', 0, int(S.get('gold') or 0), 'test fixture', 0))
MATS = {'MAT0%d5' % z: 99 for z in range(10)}
def rich(n):
    S = json.loads(q('SELECT S FROM chars WHERE acc_id=?', (aid(n),))[0]['S']); it = dict(S.get('items') or {}); it.update(MATS); fixture(n, gold=50000, items=it)
def sync(n, t, log, s=None, bid=None, **kw):
    s = s or st(n, t); b = {'name': n, 'token': t, 'base': s['ver'], 'ep': s['ep'], 'log': log, 'h': 'x', 'gv': s['gv']}
    if bid: b['bid'] = bid
    b.update(kw); return post('/api/char/sync', b)
def snap(n):
    r = q('SELECT S,gold,ver,ep,rng,tseq,seeds,lastT,srvT,ui FROM chars WHERE acc_id=?', (aid(n),))[0]
    r['items'] = hashlib.md5(json.dumps(q('SELECT * FROM items WHERE acc_id=? ORDER BY gid', (aid(n),))).encode()).hexdigest()
    r['ledger'] = q('SELECT COUNT(*) n FROM ledger WHERE acc_id=?', (aid(n),))[0]['n']; return r
gearOf = lambda s, u: [g for g in json.loads(s['S'])['gear'] if g['u'] == u][0]
ENH = lambda u: [['a', 'tab', 'town', 0, 0], ['a', 'fac', 'smith', 0, 0], ['a', 'smTab', 'enh', 0, 0], ['x', 'enh', str(u), 0, 0]]
R = {}
def rec(g, k, ok, info=None):
    R[f'{g}｜{k}'] = {'group': g, 'ok': bool(ok), 'info': info}
    print(('PASS ' if ok else 'FAIL ') + f'[{g}] {k}', json.dumps(info, ensure_ascii=False, default=str)[:330], flush=True)
def case(g, k):
    def d(fn):
        try: fn()
        except Exception as e: rec(g, k, False, {'exception': repr(e), 'tb': traceback.format_exc()[-400:]})
    return d

# ---- 1 合法強化 ----
@case('1 強化', '合法強化執行並扣金幣與素材；同批重送只扣一次')
def _():
    t = mk('enh1'); rich('enh1'); s0 = st('enh1', t); u = json.loads(s0['S'])['eq']['main']; bid = uuid.uuid4().hex
    c1, j1 = sync('enh1', t, ENH(u), s0, bid); s1 = st('enh1', t)
    c2, j2 = sync('enh1', t, ENH(u), s0, bid); s2 = st('enh1', t)
    S0, S1 = json.loads(s0['S']), json.loads(s1['S'])
    spent = s0['gold'] - s1['gold']; mat = sum(S0['items'].get(k, 0) - S1['items'].get(k, 0) for k in MATS)
    rec('1 強化', '合法強化執行並扣金幣與素材；同批重送只扣一次',
        c1 == 200 and not (j1.get('res') or {}).get('gate') and spent > 0 and mat > 0 and c2 == 200 and j2.get('dup') and s2['gold'] == s1['gold'] and s2['ver'] == s1['ver'],
        {'http': [c1, c2], 'gate': (j1.get('res') or {}).get('gate'), 'x': (j1.get('res') or {}).get('x'), 'gold': [s0['gold'], s1['gold'], s2['gold']], 'mat': mat, 'p': [gearOf(s0, u).get('p'), gearOf(s1, u).get('p')], 'dup': j2.get('dup')})
@case('1 強化', '不同批次各自獨立擲骰（每次都扣款、各自結算）')
def _():
    t = mk('enh2'); rich('enh2'); out = []
    for i in range(3):
        s = st('enh2', t); u = json.loads(s['S'])['eq']['main']; c, j = sync('enh2', t, ENH(u), s, uuid.uuid4().hex); s2 = st('enh2', t)
        out.append([c, s['gold'] - s2['gold'], gearOf(s2, u).get('p'), (j.get('res') or {}).get('gate'), j.get('error'), (j.get('res') or {}).get('bad')])
    rec('1 強化', '不同批次各自獨立擲骰（每次都扣款、各自結算）', all(x[0] == 200 and x[1] > 0 for x in out), out)
# ---- 2 非法紀錄 ----
@case('2 非法紀錄', '整批拒絕且角色、資產、版本、種子、時間預算全不變')
def _():
    t = mk('badlog'); out = {}
    for nm, log in {"['x',1]": [['x', 1]], "['x']": [['x']], "['a',1]": [['a', 1]], '合法+非法混合': [['a', 'tab', 'bag', 0, 0], ['a', 'gmGold', None, 0, 0]], '偽造擲骰': [['x', 'enh', '999999', 0, 0]]}.items():
        b = snap('badlog'); c, j = sync('badlog', t, log, bid=uuid.uuid4().hex); a = snap('badlog')
        out[nm] = {'http': c, 'err': j.get('error'), 'changed': [k for k in b if b[k] != a[k]]}
    rec('2 非法紀錄', '整批拒絕且角色、資產、版本、種子、時間預算全不變', all(400 <= v['http'] < 500 and not v['changed'] for v in out.values()), out)
# ---- 3 回應遺失重試 ----
@case('3 回應遺失', '同步成功但回應遺失：同批重試取得原結果、不重複執行')
def _():
    t = mk('lost'); rich('lost'); s0 = st('lost', t); u = json.loads(s0['S'])['eq']['main']; bid = uuid.uuid4().hex
    c1, j1 = sync('lost', t, ENH(u), s0, bid)       # 假設這個回應在網路上遺失
    s1 = st('lost', t); time.sleep(.3)
    c2, j2 = sync('lost', t, ENH(u), s0, bid); s2 = st('lost', t)
    same = j2.get('ver') == j1.get('ver') and j2.get('S') == s1['S'] if 'S' in j2 else j2.get('ver') == s1['ver']
    rec('3 回應遺失', '同步成功但回應遺失：同批重試取得原結果、不重複執行', c1 == 200 and c2 == 200 and j2.get('dup') and j2.get('cver') == s1['ver'] and s2['ver'] == s1['ver'] and s2['gold'] == s1['gold'] and same,
        {'http': [c1, c2], 'dup': j2.get('dup'), 'cver': j2.get('cver'), 'ver': [s0['ver'], s1['ver'], s2['ver']], 'gold': [s0['gold'], s1['gold'], s2['gold']]})
# ---- 4 多分頁衝突（伺服器端） ----
@case('4 多分頁', '兩分頁同版本各送一批：一批成功、另一批 409 衝突、只扣一次')
def _():
    t = mk('tabs'); rich('tabs'); s0 = st('tabs', t); u = json.loads(s0['S'])['eq']['main']
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(2) as ex: res = list(ex.map(lambda b: sync('tabs', t, ENH(u), s0, b), [uuid.uuid4().hex, uuid.uuid4().hex]))
    s1 = st('tabs', t); codes = [r[0] for r in res]; errs = [r[1].get('error') for r in res]
    one = s0['gold'] - s1['gold']; single = enhcost = None
    rec('4 多分頁', '兩分頁同版本各送一批：一批成功、另一批 409 衝突、只扣一次', sorted(codes) == [200, 409] and 'stale' in errs and s1['ver'] == s0['ver'] + 1 and one > 0,
        {'http': codes, 'err': errs, 'ver': [s0['ver'], s1['ver']], 'spent': one, 'res': [r[1].get('res') for r in res]})

# ---- 瀏覽器：4 客戶端不丟棄、5 閘門、6 待結算、7 E2E ----
from harness import page
async def until(pg, js, sec=20, step=200):
    t0 = time.time()
    while time.time() - t0 < sec:
        try:
            if await pg.evaluate(js): return True
        except Exception: pass
        await pg.wait_for_timeout(step)
    return False
async def settled(pg, sec=30):
    for _ in range(30):
        if not await pg.evaluate("()=>!!(typeof STORY!=='undefined'&&STORY)"): break
        await pg.evaluate("()=>{try{ACT.storySkip()}catch(e){ACT.storyNext()}}"); await pg.wait_for_timeout(200)
    return await until(pg, "()=>AUTH.on&&!AUTH.q.length&&!AUTH.log.length&&!AUTH.infl&&authQuiet()", sec)
async def match(pg, n, t):
    s = st(n, t); c = await pg.evaluate("()=>({h:authHash(JSON.stringify(S)),ver:AUTH.ver,gold:S.gold,st:AUTH.st})")
    return s['h'] == c['h'] and s['ver'] == c['ver'], dict(c, sver=s['ver'], sgold=s['gold'])
async def browser():
    TB = reg('webA')
    async with page(seed=7) as pg:
        async def bcase(g, k, coro):
            try: await coro()
            except Exception as e: rec(g, k, False, {'exception': repr(e), 'tb': traceback.format_exc()[-300:]})
        await pg.evaluate("([api,tk])=>{localStorage.setItem('ao_api',api);const m=document.getElementById('maint');if(m)m.remove();MAINT=false;window.confirm=()=>true;MUTE=true;ACC={n:'webA',tk,ts:0,dirty:0};accStore();ONL.cfg=null;onlCfg(true)}", [API, TB])
        async def e2e():
            ok1 = await until(pg, "()=>AUTH.mode==='create'", 20)
            await pg.evaluate("()=>{ACT.pickCls('swordsman')}"); await pg.fill('#nm', '晨星'); await pg.evaluate("()=>ACT.start()")
            ok2 = await until(pg, "()=>AUTH.on&&S&&S.name==='晨星'", 20); await settled(pg)
            m1, i1 = await match(pg, 'webA', TB)
            await pg.evaluate("""()=>{const c=sel=>{const b=document.querySelector(sel);if(b&&!b.disabled){b.click();return true}return false};ACT.tab('town');
              c('[data-a="fac"][data-v="shop"]');c('#modal [data-a="shTab"][data-v="item"]');c('#modal [data-a="buyItem"]');ACT.closeM();ACT.tab('bag');ACT.tab('town')}""")
            await settled(pg); m2, i2 = await match(pg, 'webA', TB)
            rec('7 瀏覽器E2E', '登入→建角→商店購買→伺服器一致', ok1 and ok2 and m1 and m2 and i2['gold'] <= i1['gold'], {'create': [ok1, ok2], 'm': [m1, m2], 'gold': [i1['gold'], i2['gold']], 'errs': pg.errs[:2]})
        await bcase('7 瀏覽器E2E', '登入→建角→商店購買→伺服器一致', e2e)
        async def pend():
            r = await pg.evaluate("""()=>{const out={};AUTH.dropPend=1;const g=S.gear.find(x=>!Object.values(S.eq).includes(x.u))||S.gear[0];const n0=S.gear.length,g0=S.gold,q0=AUTH.q.length+AUTH.log.length;
              for(const k of ['sellGear','dis','equip','lock','enh','mkSell','ordDo8','gboxTake']){try{ACT[k]&&ACT[k](String(g.u))}catch(e){out[k+'_err']=String(e).slice(0,40)}}
              out.same=S.gear.length===n0&&S.gold===g0;out.logged=AUTH.q.length+AUTH.log.length-q0;AUTH.dropPend=0;return out}""")
            rec('6 待結算', '待結算期間出售、分解、裝備、強化、上架、訂單、領取全被擋且不送出紀錄', r.get('same') and r.get('logged') == 0, r)
            r2 = await pg.evaluate("()=>{AUTH.q.push({drop:1,log:[]});const g=S.gear[0];const g0=S.gold,n0=S.gear.length;ACT.sellGear(String(g.u));const ok=S.gold===g0&&S.gear.length===n0;AUTH.q.pop();return ok}")
            rec('6 待結算', '同步佇列中有掉落批次時不能出售', r2, r2)
        await bcase('6 待結算', '待結算期間出售、分解、裝備、強化、上架、訂單、領取全被擋且不送出紀錄', pend)
        async def gate():
            await pg.evaluate("()=>{ACT.tab('adv');ACT.startRun('0')}")
            inb = await until(pg, "()=>{const tp=document.querySelector('#tip');if(tp&&!tp.hidden){const b=tp.querySelector('[data-a=tipOk]');if(b)b.click()}if(RUN&&!B){const b=document.querySelector('#main [data-a=\"runNext\"]');if(b)b.click();if(RUN.view&&RUN.view.type==='fork')ACT.pickFork(0)}return !!B}", 40, 300)
            g0 = await pg.evaluate("()=>S.gold")
            r = await pg.evaluate("()=>{const it=Object.keys(ITEMS).find(k=>ITEMS[k].price>0&&ITEMS[k].use);const g0=S.gold;try{ACT.buyItem(it)}catch(e){}try{ACT.fac('smith')}catch(e){};return {g0,g1:S.gold,inB:!!B}}")
            await until(pg, "()=>{if(B&&!B.auto)ACT.rtAuto();return false}", 1)
            s, j = None, None
            st_ = st('webA', TB)
            s, j = sync('webA', TB, [['a', 'buyItem', 'IT001', 0, 0]], st_)
            rec('5 戰鬥閘門', '戰鬥中城鎮購買：客戶端不扣錢、伺服器拒絕偽造紀錄', inb and r['g1'] == r['g0'] and (400 <= s < 500 or (j.get('res') or {}).get('gate')),
                {'inBattle': inb, 'client': r, 'server': [s, j.get('error'), (j.get('res') or {}).get('gate')]})
        await bcase('5 戰鬥閘門', '戰鬥中城鎮購買：客戶端不扣錢、伺服器拒絕偽造紀錄', gate)
        async def orphan():
            await pg.reload(wait_until='commit'); await pg.wait_for_timeout(3000)
            await pg.evaluate("([api])=>{localStorage.setItem('ao_api',api);const m=document.getElementById('maint');if(m)m.remove();MAINT=false;window.confirm=()=>true;MUTE=true}", [API])
            await until(pg, "()=>AUTH.on", 20); await settled(pg, 20)
            await pg.evaluate("()=>{localStorage.removeItem('ao_auth_orphan');ACT.tab('bag')}")   # 本分頁有待送操作
            s0 = post('/api/char/state', {'name': 'webA', 'token': TB, 'sid': 'tab2', 'claim': 1})[1]   # 另一分頁確認接管後提交（單一操作工作階段）
            sync('webA', TB, [['a', 'tab', 'town', 0, 0]], s0, uuid.uuid4().hex, sid='tab2')
            await pg.evaluate("()=>{ACT.tab('town');ACT.tab('bag')}"); await pg.wait_for_timeout(4000)
            o = await pg.evaluate("()=>{const O=JSON.parse(localStorage.getItem('ao_auth_orphan')||'[]');const g0=S.gold;try{ACT.tab('bag')}catch(e){}return {orphan:O.length,logs:O.reduce((n,x)=>n+(x.q||[]).reduce((m,b)=>m+((b.log||[]).length),0)+((x.log||[]).length),0),st:AUTH.st,ver:AUTH.ver,q:AUTH.q.length,blocked:AUTH.log.length===0}}")
            sv = st('webA', TB)
            rec('4 多分頁', '被接管的分頁：未送出操作完整保留為孤兒紀錄、不套用、暫停操作', o['orphan'] >= 1 and o['logs'] >= 1 and o['st'] == 'taken' and o['q'] == 0 and o['blocked'], {**o, 'sver': sv['ver']})
        await bcase('4 多分頁', '被接管的分頁：未送出操作完整保留為孤兒紀錄、不套用、暫停操作', orphan)
        rec('7 瀏覽器E2E', '頁面無 JS 錯誤', not pg.errs, pg.errs[:3])
try: asyncio.run(asyncio.wait_for(browser(), 300))
except Exception as e: rec('瀏覽器', '瀏覽器測試整體', False, repr(e))
ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
json.dump(R, open(os.path.join(OUT, 'integ1_func_test.json'), 'w'), ensure_ascii=False, indent=1, default=str)
