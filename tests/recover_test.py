"""auth2-C2 客戶端恢復（契約 §8）瀏覽器測試。
a 同一 run 重新整理：凍結請求中的操作只重送一次、伺服器紀錄不重複
b run 已在別處結算（測試直接刪 play_runs 模擬）後重新整理：待送操作進孤兒紀錄、不執行
c 第二分頁接管：第一分頁立即暫停、未送紀錄完整進孤兒、伺服器狀態不被第一分頁改動
用法：python3 tests/recover_test.py（RC_PORT 伺服器埠，預設 8893；RC_WEB 靜態頁面埠，預設 8794）
rank_server 的 CORS 只允許 :8765；測試用的暫存副本把 RC_WEB 來源加進 ORIGINS（只改暫存副本，不改正式程式）。"""
import asyncio, base64, http.client, json, os, shutil, sqlite3, subprocess, sys, tempfile, time, traceback
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); sys.path.insert(0, HERE)
PORT = int(os.environ.get('RC_PORT', '8893')); WEB = os.environ.get('RC_WEB', '8794'); os.environ['TEST_PORT'] = WEB
API = f'http://127.0.0.1:{PORT}'; OUT = tempfile.mkdtemp(prefix='rc_out_')
tmp = tempfile.mkdtemp(prefix='rc_srv_')
for f in ('rank_server.py', 'db_admin.py'): shutil.copy(os.path.join(ROOT, 'tools', f), tmp)
src = open(os.path.join(tmp, 'rank_server.py'), encoding='utf-8').read()
src = src.replace("'http://127.0.0.1:8765'}", f"'http://127.0.0.1:8765', 'http://localhost:{WEB}', 'http://127.0.0.1:{WEB}'}}", 1)
open(os.path.join(tmp, 'rank_server.py'), 'w', encoding='utf-8').write(src)
json.dump({'auth': True, 'play': True, 'daily': True}, open(os.path.join(tmp, 'flags.json'), 'w'))
DBF = os.path.join(tmp, 'game.db')
P = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], cwd=tmp, env=dict(os.environ, RANK_PORT=str(PORT), RANK_GAME_DIR=ROOT, RANK_SEED_TEST='1', RANK_WORKERS='1'),
                     stdout=open(os.path.join(OUT, 'server.log'), 'w'), stderr=subprocess.STDOUT)
import atexit; atexit.register(P.terminate)
def post(path, body):
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=60)
    try: c.request('POST', path, json.dumps(body), {'Content-Type': 'application/json', 'CF-Connecting-IP': '10.9.0.1'}); r = c.getresponse(); return r.status, json.loads(r.read() or b'{}')
    finally: c.close()
def q(s, a=()):
    c = sqlite3.connect(DBF, timeout=30); c.row_factory = sqlite3.Row
    try: return [dict(x) for x in c.execute(s, a).fetchall()]
    finally: c.close()
def dbw(s, a=()):
    c = sqlite3.connect(DBF, timeout=30); c.execute(s, a); c.commit(); c.close()
for _ in range(120):
    time.sleep(.5)
    try:
        c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=3); c.request('GET', '/api/config')
        if json.loads(c.getresponse().read()).get('sim'): break
    except Exception: pass
def h36(j):
    h = 0; b = j.encode('utf-16-le')
    for i in range(0, len(b), 2): h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
j0 = json.dumps({'name': 'x', 'lv': 1, 'v': 3}); CODE = 'AO1.' + base64.b64encode(j0.encode()).decode() + '.' + h36(j0)
R = {}
def rec(k, ok, info=None):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False, default=str)[:700], flush=True)
N = 'rcweb'; s_, j = post('/api/acc/register', {'name': N, 'pw': 'secret1', 'data': CODE}); TK = j['token']
post('/api/char/create', {'name': N, 'token': TK, 'cname': 'rc', 'cls': 'swordsman', 'sex': 'm'})
AID = q('SELECT id FROM accounts WHERE name=?', (N,))[0]['id']
srvlog = lambda: json.loads((q('SELECT log FROM play_runs WHERE acc_id=?', (AID,)) or [{'log': '[]'}])[0]['log'] or '[]')
ver = lambda: q('SELECT ver FROM chars WHERE acc_id=?', (AID,))[0]['ver']
INIT = "([api,n,tk])=>{localStorage.setItem('ao_api',api);const m=document.getElementById('maint');if(m)m.remove();MAINT=false;window.confirm=()=>true;MUTE=true;if(n){ACC={n,tk,ts:0,dirty:0};accStore();ONL.cfg=null;onlCfg(true)}}"
ORPH = "()=>JSON.parse(localStorage.getItem('ao_auth_orphan')||'[]')"
from harness import page
async def until(pg, js, sec=20, step=200):
    t0 = time.time()
    while time.time() - t0 < sec:
        try:
            if await pg.evaluate(js): return True
        except Exception: pass
        await pg.wait_for_timeout(step)
    return False
async def reload(pg):
    await pg.reload(wait_until='commit'); await pg.wait_for_timeout(3000); await pg.evaluate(INIT, [API, None, None])
async def freeze(pg, act):
    """play/step 擋住（失敗重試）→ 放一個操作進待送 → 等它被凍結進 inf 並存入 localStorage"""
    steps = []
    async def h(route): steps.append(1); await route.abort()
    await pg.route('**/api/play/step', h)
    await pg.evaluate("(a)=>{AUTH.pr.pend.push(a)}", act)
    ok = await until(pg, "()=>{const v=JSON.parse(localStorage.getItem('ao_auth_play')||'null');return !!(v&&v.inf&&v.inf.acts.some(a=>a[0]==='rtSpd'))}", 15)
    return ok, h
async def main():
    async with page(seed=5) as pg:
        reqs = []
        pg.on('request', lambda r: reqs.append((time.time(), r.url.split('/api/')[-1], r.post_data)) if '/api/play/step' in r.url else None)
        await pg.evaluate(INIT, [API, N, TK])
        ok = await until(pg, "()=>AUTH.on&&AUTH.st==='ok'&&authQuiet()", 30)
        await pg.evaluate("()=>{ACT.tab('adv');ACT.startRun('0')}")
        started = await until(pg, "()=>!!AUTH.pr&&AUTH.pr.k>=0", 25)
        if not (ok and started): rec('setup', False, {'ok': ok, 'started': started, 'errs': pg.errs[:3]}); return
        # ---- a ----
        try:
            await until(pg, "()=>AUTH.pr&&AUTH.pr.k>=1", 10)
            fr, h = await freeze(pg, ['rtSpd', 2, 0, []])
            sv = await pg.evaluate("()=>JSON.parse(localStorage.getItem('ao_auth_play'))")
            await pg.unroute('**/api/play/step', h); n0 = len(reqs)
            await reload(pg)
            back = await until(pg, "()=>AUTH.on&&!!AUTH.pr&&AUTH.c2&&AUTH.c2.booted", 30)
            got = await until(pg, f"()=>AUTH.pr&&AUTH.pr.k>={sv['inf']['k']}", 15)
            await pg.wait_for_timeout(1500)
            L = srvlog(); n = sum(1 for e in L if e[0] == 'a' and e[1] == 'rtSpd')
            sent = [r for r in reqs[n0:] if json.loads(r[2] or '{}').get('k') == sv['inf']['k']]
            rec('a 同一 run 重新整理：凍結操作只重送一次、不重複', fr and back and got and n == 1 and len(sent) >= 1,
                {'frozen': fr, 'inf_k': sv['inf']['k'], 'srv_rtSpd_entries': n, 'resend_reqs_k': len(sent), 'resumed': await pg.evaluate("()=>AUTH.c2.resumed||0"), 'orphan': len(await pg.evaluate(ORPH)), 'errs': pg.errs[:3]})
        except Exception as e: rec('a 同一 run 重新整理：凍結操作只重送一次、不重複', False, {'exc': repr(e), 'tb': traceback.format_exc()[-400:]})
        # ---- b ----
        try:
            await until(pg, "()=>AUTH.pr&&!AUTH.pr.inf&&!AUTH.pr.busy", 10)
            fr, h = await freeze(pg, ['rtSpd', 1, 0, []])
            await pg.evaluate("()=>{AUTH.pr.pend.push(['rtAuto',null,0,[]])}"); await pg.wait_for_timeout(300)
            n_before = sum(1 for e in srvlog() if e[0] == 'a' and e[1] in ('rtSpd', 'rtAuto'))
            dbw('DELETE FROM play_runs WHERE acc_id=?', (AID,))            # 模擬：探索已在別處結算
            await pg.unroute('**/api/play/step', h); n0 = len(reqs)
            await reload(pg)
            back = await until(pg, "()=>AUTH.on&&AUTH.c2&&AUTH.c2.booted", 30); await pg.wait_for_timeout(1500)
            O = await pg.evaluate(ORPH); o = [x for x in O if x.get('err') == 'stale play']
            acts = [a[0] for x in o for a in ((x['play'].get('inf') or {}).get('acts', []) + x['play'].get('pend', []))]
            rec('b run 已結算後重新整理：待送操作進孤兒、不執行', fr and back and o and 'rtSpd' in acts and 'rtAuto' in acts and len(reqs) == n0 and not await pg.evaluate("()=>!!AUTH.pr||!!localStorage.getItem('ao_auth_play')"),
                {'frozen': fr, 'srv_before': n_before, 'orphan': [(x.get('why'), len((x['play'].get('inf') or {}).get('acts', [])), len(x['play'].get('pend', []))) for x in o], 'step_reqs_after': len(reqs) - n0, 'pr': await pg.evaluate("()=>!!AUTH.pr")})
        except Exception as e: rec('b run 已結算後重新整理：待送操作進孤兒、不執行', False, {'exc': repr(e), 'tb': traceback.format_exc()[-400:]})
        # ---- c ----
        try:
            ok = await until(pg, "()=>AUTH.on&&AUTH.st==='ok'&&authQuiet()&&!AUTH.q.length&&!AUTH.log.length&&!AUTH.infl", 20)
            for _ in range(40):                                            # 先等開機後的每日簽到（伺服器改 ver）完成，避免誤判
                if q("SELECT 1 FROM ledger WHERE acc_id=? AND kind='daily'", (AID,)): break
                await pg.wait_for_timeout(200)
            await pg.wait_for_timeout(500)
            hang = []
            async def hs(route): hang.append(route)                       # 第一分頁的城鎮批次卡在路上（未送達）
            await pg.route('**/api/char/sync', hs)
            await pg.evaluate("()=>{localStorage.removeItem('ao_auth_orphan');ACT.tab('bag');ACT.tab('town');ACT.tab('bag')}")
            await pg.wait_for_timeout(1500); v0 = ver()
            nlog = await pg.evaluate("()=>AUTH.q.reduce((n,b)=>n+b.log.length,0)+AUTH.log.length")
            pg2 = await pg.context.new_page(); await pg2.goto(f'http://localhost:{WEB}/index.html', wait_until='commit'); await pg2.wait_for_timeout(2500)
            await pg2.evaluate(INIT, [API, None, None])
            t0 = time.time(); ok2 = await until(pg2, "()=>AUTH.on&&AUTH.st==='ok'", 30)
            tk = await until(pg, "()=>AUTH.st==='taken'", 4, 100); dt = round(time.time() - t0, 2)
            o = await pg.evaluate("()=>{const O=JSON.parse(localStorage.getItem('ao_auth_orphan')||'[]');const x=O.filter(o=>o.err==='session'&&o.sid===authSid);const n0=AUTH.log.length;try{ACT.tab('town')}catch(e){}return {orph:x.length,why:x.map(o=>o.why),logs:x.reduce((n,o)=>n+(o.q||[]).reduce((m,b)=>m+b.log.length,0)+(o.log||[]).length,0),st:AUTH.st,q:AUTH.q.length,log:AUTH.log.length,blocked:AUTH.log.length===n0}}")
            for r in hang:
                try: await r.abort()
                except Exception: pass
            await pg.unroute('**/api/char/sync', hs); await pg.wait_for_timeout(1500)
            st2 = await pg2.evaluate("()=>({st:AUTH.st,ver:AUTH.ver})")
            rec('c 第二分頁接管：第一分頁立即暫停、未送紀錄完整進孤兒、伺服器不被改動',
                ok and ok2 and tk and o['orph'] >= 1 and o['logs'] >= nlog >= 1 and o['st'] == 'taken' and o['q'] == 0 and o['log'] == 0 and o['blocked'] and ver() == v0,
                {'tab2_ok': ok2, 'taken_in_s': dt, 'unsent_logs': nlog, **o, 'ver': [v0, ver()], 'tab2': st2, 'errs': pg.errs[:3]})
            await pg2.close()
        except Exception as e: rec('c 第二分頁接管：第一分頁立即暫停、未送紀錄完整進孤兒、伺服器不被改動', False, {'exc': repr(e), 'tb': traceback.format_exc()[-400:]})
try: asyncio.run(asyncio.wait_for(main(), 400))
except Exception as e: rec('browser', False, repr(e))
print(f"{sum(v['ok'] for v in R.values())}/{len(R)}  out={OUT}")
json.dump(R, open(os.path.join(OUT, 'recover_test.json'), 'w'), ensure_ascii=False, indent=1, default=str)
