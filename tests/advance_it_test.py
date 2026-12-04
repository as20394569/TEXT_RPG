"""v24.1 轉職（伺服器擲骰 advance／advFix）真實瀏覽器端對端測試。
真的伺服器（暫存資料庫）＋真的 Chromium：登入→介面建角→測試資料把角色調到 Lv.30、通過試煉→神殿按「轉職」→
伺服器結算→客戶端採用→比對伺服器存檔、items 表、重新整理後保留、再打一場探索。

用法：python3 tests/advance_it_test.py [案例...]     案例：knight assassin archmage templar full fix（預設全部）
環境變數：ADV_PORT（伺服器，預設 9041）、ADV_WEB（靜態頁面，預設 9042）、ADV_SHOTS（截圖資料夾，預設 <專案>/_shots）
注意：rank_server.py 的 CORS 白名單（ORIGINS）寫死 localhost:8765。這裡只在「暫存資料夾裡的伺服器副本」把測試頁面來源加進白名單
（正式檔案不動、瀏覽器不關安全檢查）。需要專案根目錄的 _load.js（jsdom 載入器，與 tests/gear241_test.js 相同）。
"""
import asyncio, json, os, shutil, subprocess, sys, tempfile, time, traceback
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); ROOT = os.path.dirname(HERE)
PORT = int(os.environ.get('ADV_PORT', '9041')); WEB = int(os.environ.get('ADV_WEB', '9042'))
SHOTS = os.environ.get('ADV_SHOTS') or os.path.join(ROOT, '_shots'); os.makedirs(SHOTS, exist_ok=True)
os.environ['PIT_PORT'] = str(PORT); os.environ['TEST_PORT'] = str(WEB)
_argv = sys.argv; sys.argv = sys.argv[:1]
import play_it_test as PIT            # 重用：Srv、code、INIT、DRIVE、until、RUN_DONE
sys.argv = _argv
from playwright.async_api import async_playwright
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
WANT = [a for a in sys.argv[1:] if not a.startswith('-')]

R = {}
def rec(k, ok, info=None):
    R[k] = bool(ok); print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False, default=str)[:900] if info is not None else '', flush=True)

class Srv(PIT.Srv):
    """同 play_it_test.Srv，但暫存副本的 ORIGINS 加上測試頁面來源"""
    def __init__(self, port, tag):
        real = shutil.copy
        def cp(src, dst, *a, **k):
            out = real(src, dst, *a, **k)
            if os.path.basename(src) == 'rank_server.py':
                f = out if os.path.isfile(out) else os.path.join(dst, 'rank_server.py'); s = open(f, encoding='utf-8').read()
                assert "'http://localhost:8765'" in s
                open(f, 'w', encoding='utf-8').write(s.replace("'http://localhost:8765'", "'http://localhost:8765', 'http://localhost:%d'" % WEB, 1))
            return out
        shutil.copy = cp
        try: super().__init__(port, tag)
        finally: shutil.copy = real

# ---------- 測試資料：用遊戲自己的程式（Node＋jsdom）把角色升到 Lv.30、通過試煉；可選塞滿背包、或做成「已轉職但沒領過入門裝備」 ----------
FIX_JS = r"""
const L=process.argv[2];process.argv[2]=require('path').resolve(require('path').dirname(L),'..');const M=require(L),load=M.load||M;const o=JSON.parse(require('fs').readFileSync(0,'utf8'));
load().then(R=>{const W=R&&R.W?R.W:R;W.__o=o;const out=W.eval(`(()=>{const o=window.__o;S=JSON.parse(o.S);EFC=null;B=null;RUN=null;STORY=null;MODAL=null;
  S.tut=Object.fromEntries(Object.keys(TIPS).map(k=>[k,1]));while(S.lv<o.lv)gainExp(need(S.lv));B=null;RUN=null;STORY=null;MODAL=null;
  for(let i=0;i<=ADV_ZONE;i++)S.cleared[i]=1;S.trial=1;S.rtSpd=3;
  if(o.pre){S.adv=o.pre;learn(true)}
  if(o.unequipMain){S.eq.main=null}
  const ks=['RING','NECK','STAFF','BOW','HOLY','SWORD','H_CLOTH'];let i=0;while(S.gear.length<(o.fill||0)){const g=genGear(ks[i++%ks.length],10+(i%15),i%3);S.gear.push(g)}
  EFC=null;const s=stats();S.hp=s.HP;S.mp=s.MP;return JSON.stringify(S)})()`);process.stdout.write(out);process.exit(0)}).catch(e=>{console.error(e);process.exit(1)});
"""
def fixture(srv, aid, **o):
    r = srv.q('SELECT * FROM chars WHERE acc_id=?', (aid,))[0]; S0 = json.loads(r['S'])
    f = os.path.join(srv.tmp, 'adv_fix.js'); open(f, 'w').write(FIX_JS)   # 載入器：tools/test_v245_server.cjs（原本的 _load.js 是開發機上的暫存檔）
    p = subprocess.run(['node', f, os.path.join(ROOT, 'tools', 'test_v245_server.cjs')], input=json.dumps(dict(o, S=r['S'], lv=o.get('lv', 30))), capture_output=True, text=True, timeout=120)
    if p.returncode: raise RuntimeError('fixture: ' + p.stderr[-400:])
    S1 = json.loads(p.stdout); U = json.loads(r['ui'] or '{}'); U['AUTO'] = True
    srv.w('UPDATE chars SET S=?, ui=?, lv=?, gold=?, ver=ver+1 WHERE acc_id=?', (p.stdout, json.dumps(U, ensure_ascii=False), int(S1['lv']), int(S1.get('gold') or 0), aid))
    srv.w("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)", (aid, 0, 'fixture', 0, int(S1.get('gold') or 0), 'adv fixture', 0))
    old = {g['u'] for g in S0.get('gear') or []}; t = int(time.time() * 1000)
    for g in S1['gear']:                                   # items 索引與 S.gear 保持一致（同 items_sync 的寫法）
        if g['u'] not in old:
            gid = 'G%d-%d' % (aid, g['u'])
            srv.w("INSERT INTO items VALUES(?,?,?,?,?,?,'own',?,?,?)", (gid, aid, g['u'], str(g.get('id'))[:24], int(g.get('r') or 0), int(g.get('lv') or 0), 0, t, t))
            srv.w('INSERT INTO item_log(gid,from_acc,to_acc,action,ver,ts) VALUES(?,?,?,?,?,?)', (gid, None, aid, 'obtain:fixture', 0, t))
    return S1

SNAP = """()=>({adv:S.adv||'',advGear:S.advGear||0,lv:S.lv,eq:S.eq,gear:JSON.stringify(S.gear),gbox:JSON.stringify(S.gbox||[]),ng:S.gear.length,nb:(S.gbox||[]).length,
  st:S.gear.filter(g=>g.st).map(g=>({u:g.u,k:g.k,lv:g.lv,r:g.r,p:g.p||0,bind:g.bind||0,st:g.st,n:gearName(g),rar:RAR[g.r].n,worn:Object.values(S.eq).includes(g.u)})),
  need:(()=>{try{return advNeed6().map(n=>{const g=gearBy(S.eq[n.sl]);return [n.sl,!!g&&wornOk6(g,n.sl)&&n.ks.includes(g.k)]})}catch(e){return String(e)}})(),
  fixOk:(()=>{try{return advFixOk6()}catch(e){return String(e)}})(),h:authHash(JSON.stringify(S)),ver:AUTH.ver,ast:AUTH.st,mism:(AUTH.mism||[]).length,bad:AUTH.bad||0,srvRes:AUTH.srvRes||null,
  orphan:localStorage.getItem('ao_auth_orphan'),hp:S.hp,maxhp:stats().HP,T:Object.keys(AUTH.T).length,job:jobName()})"""
HOOK = """()=>{window.__toasts=[];const T=document.getElementById('toast');new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)window.__toasts.push(n.textContent)}).observe(T,{childList:true})}"""
OPEN_TEMPLE = """()=>{if(MODAL)ACT.closeM();ACT.tab('town');const b=document.querySelector('#main [data-a][data-v="temple"]');if(b){b.click();return b.dataset.a}ACT.openM('temple');return 'openM()'}"""

async def boot(pg, srv, n, tok):
    await pg.goto(f'http://localhost:{WEB}/index.html', wait_until='commit'); await pg.wait_for_timeout(3000)
    await pg.evaluate("([api,n,tk])=>{localStorage.setItem('ao_api',api);const m=document.getElementById('maint');if(m)m.remove();MAINT=false;window.confirm=()=>true;MUTE=true;ACC={n,tk,ts:0,dirty:0};accStore();ONL.cfg=null;onlCfg(true)}", [srv.api, n, tok])
async def reload(pg, srv, cond="()=>AUTH.on&&authQuiet()&&!!S"):
    await pg.reload(wait_until='commit'); await pg.wait_for_timeout(3000); await pg.evaluate(PIT.INIT, [srv.api])
    ok = await PIT.until(pg, cond, 25); await pg.evaluate(HOOK); return ok

async def scenario(br, srv, tag, cls, job, exp_gen, fill=0, pre=None, run=True):
    """exp_gen：預期補發的裝備種類（依序）。pre：先把角色做成已轉職（舊資料），改測 advFix。"""
    K = f'[{tag}] {cls}→{job}'; n = 'adv' + tag[:6]; ip = '10.79.0.%d' % (len(R) % 200 + 1)
    ctx = await br.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page(); errs = []; net = []
    await ctx.add_init_script("try{localStorage.setItem('ao_api','%s')}catch(e){}" % srv.api)   # 第一次載入就連測試伺服器（不然頁面先向預設位址要設定，回應晚到會把旗標蓋掉）
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.on('response', lambda r: net.append((r.status, r.url.split('/api/')[-1])) if '/api/char/sync' in r.url else None)
    bad = []; pg.on('response', lambda r: bad.append((r.status, r.url.split('/api/')[-1])) if '/api/' in r.url and r.status != 200 else None)
    try:
        c, j, _ = srv.post('/api/acc/register', {'name': n, 'pw': 'secret1', 'data': PIT.code({'name': n, 'lv': 1, 'v': 3})}, ip); tok = j['token']
        await boot(pg, srv, n, tok)
        if not await PIT.until(pg, "()=>!!(ONL.flags&&ONL.flags.auth)", 8): await pg.evaluate("()=>{ONL.cfg=null;onlCfg(true)}")
        ok1 = await PIT.until(pg, "()=>AUTH.mode==='create'", 25)
        await pg.evaluate("([c])=>{ACT.pickCls(c)}", [cls]); await pg.fill('#nm', '測' + tag[:5]); await pg.evaluate("()=>ACT.start()")
        ok2 = await PIT.until(pg, "()=>AUTH.on&&S&&S.name&&S.name.startsWith('測')", 25)
        rec(K + ' 登入＋介面建角', ok1 and ok2, {'errs': errs[:2], 'non200': bad[:6], 'st': None if ok1 and ok2 else await pg.evaluate("()=>({mode:AUTH.mode,st:AUTH.st,on:AUTH.on,name:S&&S.name})")})
        if not (ok1 and ok2): return
        await PIT.until(pg, PIT.RUN_DONE, 15, drive=True)
        aid = srv.q('SELECT id FROM accounts WHERE name=?', (n,))[0]['id']
        S1 = fixture(srv, aid, fill=fill, pre=pre, unequipMain=bool(pre))
        okr = await reload(pg, srv, "()=>AUTH.on&&authQuiet()&&S&&S.lv>=30&&!!S.trial")
        s0 = await pg.evaluate(SNAP); r0 = srv.q('SELECT * FROM chars WHERE acc_id=?', (aid,))[0]
        rec(K + ' 測試資料載入（Lv.30、已通過試煉、客戶端＝伺服器）', okr and s0['lv'] >= 30 and s0['ng'] == len(S1['gear']) and s0['adv'] == (pre or '') and s0['ver'] == r0['ver'], {'lv': s0['lv'], 'gear': s0['ng'], 'adv': s0['adv'], 'ver': s0['ver']})
        items0 = len(srv.q("SELECT 1 FROM items WHERE acc_id=? AND state='own'", (aid,)))
        via = await pg.evaluate(OPEN_TEMPLE); await pg.wait_for_timeout(600)
        if await pg.evaluate("()=>MODAL&&MODAL.k==='temple'&&TPTAB!=='adv'"): await pg.click('#modal [data-a="tpTab"][data-v="adv"]'); await pg.wait_for_timeout(300)
        act, sel = ('advFix', '#modal [data-a="advFix"]') if pre else ('advance', f'#modal [data-a="advance"][data-v="{job}"]')
        prev = await pg.evaluate("()=>{const m=document.getElementById('modal');return {open:!!MODAL&&MODAL.k,adv:[...m.querySelectorAll('[data-a=\"advance\"]')].map(b=>b.dataset.v),fix:m.querySelectorAll('[data-a=\"advFix\"]').length,gen:[...m.querySelectorAll('.subl')].map(e=>e.textContent).filter(t=>/補發|不補發/.test(t))}}")
        try: await pg.locator(sel).scroll_into_view_if_needed(timeout=3000)
        except Exception: pass
        await pg.screenshot(path=os.path.join(SHOTS, f'{tag}_1_temple_before.png'))
        rec(K + ' 神殿畫面有按鈕＋預覽', (prev['fix'] == 1) if pre else (job in prev['adv'] and len(prev['gen']) == len(prev['adv'])), dict(prev, via=via))
        await pg.evaluate("()=>{window.__toasts.length=0}")
        await pg.click(sel, timeout=5000)                                         # 真的按鈕
        okA = await PIT.until(pg, f"()=>S.adv==='{job}'&&!!S.advGear&&!AUTH.srBusy&&" + PIT.RUN_DONE[4:], 40)
        await pg.wait_for_timeout(400); toasts = await pg.evaluate("()=>window.__toasts.slice()")
        await pg.screenshot(path=os.path.join(SHOTS, f'{tag}_2_result_after.png'))
        s1 = await pg.evaluate(SNAP); r1 = srv.q('SELECT * FROM chars WHERE acc_id=?', (aid,))[0]; D = json.loads(r1['S'])
        rec(K + f' {act} 來回一次完成（無 illegal／stale、無頁面錯誤、無不一致）', okA and not errs and s1['mism'] == 0 and s1['bad'] == 0 and not s1['srvRes'] and not s1['orphan'] and s1['ast'] == 'ok' and [x[0] for x in net if x[0] != 200] == [] and r0['ver'] < r1['ver'] <= r0['ver'] + 2 and r1['ver'] == s1['ver'] and s1['T'] == 0,   # ver 最多 +2：開神殿的畫面操作先同步一批，再送擲骰那一批
            {'adv': s1['adv'], 'ver': [r0['ver'], r1['ver'], s1['ver']], 'net': net[-3:], 'errs': errs[:2], 'mism': s1['mism'], 'srvRes': s1['srvRes'], 'orphan': s1['orphan'], 'st': s1['ast'], 'timers': s1['T']})
        gen = s1['st']
        rec(K + ' 必要部位都穿上可用裝備、職業名正確', isinstance(s1['need'], list) and all(x[1] for x in s1['need']) and s1['hp'] == s1['maxhp'] if not pre else isinstance(s1['need'], list) and all(x[1] for x in s1['need']), {'need': s1['need'], 'job': s1['job'], 'hp': [s1['hp'], s1['maxhp']]})
        rec(K + f' 補發 {len(exp_gen)} 件：綁定、入門、Lv.30、精良、+0、已穿上', sorted(g['k'] for g in gen) == sorted(exp_gen) and all(g['bind'] == 1 and g['st'] == 1 and g['lv'] == 30 and g['r'] == 1 and g['rar'] == '精良' and g['p'] == 0 and g['worn'] for g in gen), gen)
        note = next((t for t in toasts if ('已補發入門裝備' in t or '沒有補發' in t)), '')
        rec(K + ' 玩家看得到結算摘要（列出補發的裝備名）', bool(note) and all(g['n'] in note for g in gen) and (pre or ('轉職成功：' + s1['job']) in note) and '結果已由伺服器確定' not in toasts, toasts)
        dj = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
        rec(K + ' 伺服器存檔＝客戶端（gear／eq／gbox／整份指紋）', dj(D['gear']) == s1['gear'] and D['eq'] == s1['eq'] and dj(D.get('gbox') or []) == s1['gbox'] and srv.post('/api/char/state', {'name': n, 'token': tok, 'sid': 'probe'}, ip)[1].get('h') == s1['h'], {'gear': s1['ng'], 'gbox': s1['nb']})
        it = srv.q("SELECT * FROM items WHERE acc_id=? AND state='own'", (aid,)); iu = {x['u']: x for x in it}
        lg = srv.q("SELECT action FROM item_log WHERE gid IN (%s)" % ','.join("'%s'" % iu[g['u']]['gid'] for g in gen if g['u'] in iu)) if gen else []
        rec(K + ' items 表有新裝備（own、bind=1、Lv.30、r=1）且與 S.gear 一致', all(g['u'] in iu and iu[g['u']]['bind'] == 1 and iu[g['u']]['lv'] == 30 and iu[g['u']]['r'] == 1 for g in gen) and len(lg) == len(gen) and all(x['action'].startswith('obtain') for x in lg) and {x['u'] for x in it} >= {g['u'] for g in D['gear']},
            {'items_before': items0, 'items_after': len(it), 'gear': len(D['gear']), 'gbox': len(D.get('gbox') or []), 'log': [x['action'] for x in lg]})
        if fill:
            S0g = {g['u'] for g in S1['gear']}; now = {g['u'] for g in D['gear']} | {g['u'] for g in D.get('gbox') or []}
            rec(K + ' 背包已滿：沒有東西不見、背包不超過 100、多的在待領箱', S0g <= now and len(D['gear']) <= 100 and len(D.get('gbox') or []) == len(exp_gen) and len(now) == len(S0g) + len(exp_gen), {'before': len(S0g), 'gear': len(D['gear']), 'gbox': len(D.get('gbox') or [])})
        # 不能再領一次：畫面沒有按鈕；硬呼叫（繞過畫面）也拿不到
        again = await pg.evaluate("()=>{const m=document.getElementById('modal');return {open:!!MODAL&&MODAL.k,adv:m.querySelectorAll('[data-a=\"advance\"]').length,fix:document.querySelectorAll('[data-a=\"advFix\"]').length}}")
        await pg.evaluate("([a,k])=>{ACT[a](k)}", ['advance', job]); await pg.wait_for_timeout(2500); await PIT.until(pg, "()=>!AUTH.srBusy&&!AUTH.adoptQ&&" + PIT.RUN_DONE[4:], 25)
        await pg.evaluate("()=>{ACT.advFix()}"); await pg.wait_for_timeout(2500); await PIT.until(pg, "()=>!AUTH.srBusy&&!AUTH.adoptQ&&" + PIT.RUN_DONE[4:], 25)
        s2 = await pg.evaluate(SNAP); D2 = json.loads(srv.q('SELECT S FROM chars WHERE acc_id=?', (aid,))[0]['S'])
        rec(K + ' 第二次按不到、硬送也不會再發', again['adv'] == 0 and again['fix'] == 0 and s2['gear'] == s1['gear'] and dj(D2['gear']) == s1['gear'] and len([g for g in D2['gear'] if g.get('st')]) == len(gen) and s2['adv'] == job and s2['ast'] == 'ok', dict(again, net=net[-2:], st=s2['ast']))
        await pg.evaluate("()=>{try{localStorage.removeItem('ao_auth_orphan')}catch(e){}if(MODAL)ACT.closeM();ACT.tab('bag')}"); await pg.wait_for_timeout(500)
        bag = await pg.evaluate("()=>({fix:document.querySelectorAll('[data-a=\"advFix\"]').length,fixOk:advFixOk6(),box:document.querySelectorAll('#main [data-a=\"gboxTake\"]').length})")
        await pg.evaluate("([u])=>{const b=document.querySelector('#main [data-a][data-v=\"'+u+'\"]');if(b)b.click()}", [gen[0]['u'] if gen else 0]); await pg.wait_for_timeout(500)
        txt = await pg.evaluate("()=>document.getElementById('modal').textContent.includes('已綁定')")
        await pg.screenshot(path=os.path.join(SHOTS, f'{tag}_3_bag_bound.png')); await pg.evaluate("()=>{if(MODAL)ACT.closeM()}")
        rec(K + ' advFix 不再提供（神殿、背包都沒有按鈕）', bag['fix'] == 0 and bag['fixOk'] is False and s2['fixOk'] is False, dict(bag, bound_text=txt))
        if fill:
            # 待領箱：背包滿時按「領取」拿不到也不會掉；賣掉一件後可以領回
            await pg.evaluate("()=>{const b=document.querySelector('#main [data-a=\"gboxTake\"]');if(b)b.scrollIntoView()}"); await pg.screenshot(path=os.path.join(SHOTS, f'{tag}_4_overflow_box.png'))
            await pg.click('#main [data-a="gboxTake"]'); await pg.wait_for_timeout(600); a1 = await pg.evaluate(SNAP)
            u = await pg.evaluate("()=>{const e=Object.values(S.eq);const g=S.gear.find(x=>!e.includes(x.u)&&!x.lock&&!x.st&&x.k==='RING');return g.u}")
            await pg.evaluate("([u])=>{const b=document.querySelector('#main [data-a][data-v=\"'+u+'\"]');b.scrollIntoView();b.click()}", [u]); await pg.wait_for_timeout(400)
            await pg.click(f'#modal [data-a="sellGear"][data-v="{u}"]', timeout=5000); await pg.wait_for_timeout(600); a2 = await pg.evaluate(SNAP)   # 真的按鈕（硬呼叫會被伺服器畫面閘門退回）
            await pg.click('#main [data-a="gboxTake"]'); await pg.wait_for_timeout(600); await PIT.until(pg, PIT.RUN_DONE, 25); a3 = await pg.evaluate(SNAP)
            D3 = json.loads(srv.q('SELECT S FROM chars WHERE acc_id=?', (aid,))[0]['S'])
            rec(K + ' 待領箱可用介面按鈕領回（滿的時候不會掉、清出空位後領回，伺服器一致）', a1['nb'] == len(exp_gen) and a1['ng'] == 100 and a2['ng'] == 99 and a3['nb'] == len(exp_gen) - 1 and a3['ng'] == 100 and [x[0] for x in net[-2:]] == [200, 200] and dj(D3['gear']) == a3['gear'] and len(D3.get('gbox') or []) == a3['nb'] and a3['mism'] == 0,
                {'net': net[-2:], 'items_own': len(srv.q("SELECT 1 FROM items WHERE acc_id=? AND state='own'", (aid,))), 'full_click': [a1['ng'], a1['nb']], 'after_sell': [a2['ng'], a2['nb']], 'after_take': [a3['ng'], a3['nb']], 'mism': a3['mism'], 'errs': errs[:2]})
            s2 = a3
        await PIT.until(pg, PIT.RUN_DONE, 25); s2 = await pg.evaluate(SNAP)
        okr = await reload(pg, srv, f"()=>AUTH.on&&authQuiet()&&S&&S.adv==='{job}'")
        s3 = await pg.evaluate(SNAP)
        rec(K + ' 重新整理後全部保留', okr and s3['gear'] == s2['gear'] and s3['eq'] == s2['eq'] and s3['adv'] == job and s3['advGear'] and s3['h'] == s2['h'] and not errs, {'h': [s2['h'], s3['h']], 'errs': errs[:2]})
        if run:
            v0 = srv.q('SELECT ver FROM chars WHERE acc_id=?', (aid,))[0]['ver']
            await pg.evaluate("()=>{window.__kills0=S.st.kills||0;ACT.tab('adv')}"); await pg.wait_for_timeout(400)
            await pg.click('#main [data-a="startRun"][data-v="0"]', timeout=5000)
            started = await PIT.until(pg, "()=>!!AUTH.pr||!!RUN", 20)
            t0 = time.time(); done = started and await PIT.until(pg, PIT.RUN_DONE, 300, 400, drive=True); await pg.wait_for_timeout(1500)
            s4 = await pg.evaluate(SNAP); kills = await pg.evaluate("()=>(S.st.kills||0)-window.__kills0"); r4 = srv.q('SELECT * FROM chars WHERE acc_id=?', (aid,))[0]
            sh = srv.post('/api/char/state', {'name': n, 'token': tok, 'sid': 'probe'}, ip)[1].get('h')
            rec(K + ' 新職業＋入門裝備打完一趟探索並結算（伺服器＝客戶端）', started and done and kills >= 1 and sh == s4['h'] and r4['ver'] > v0 and s4['mism'] == 0 and not errs and s4['adv'] == job,
                {'kills': kills, 'wall_s': round(time.time() - t0, 1), 'ver': [v0, r4['ver']], 'match': sh == s4['h'], 'mism': s4['mism'], 'errs': errs[:2], 'diag': None if done else await pg.evaluate(PIT.DIAG)})
    except Exception as e:
        rec(K + ' (例外)', False, {'exception': repr(e)[:300], 'tb': traceback.format_exc()[-700:], 'errs': errs[:2]})
    finally:
        await ctx.close()

CASES = {   # tag: (基礎職, 進階職, 預期補發, 參數)
    'knight':   ('swordsman', 'knight', ['SHIELD'], {}),                                   # 需要補一面盾
    'assassin': ('ranger', 'assassin', ['DAGGER', 'DAGGER'], {}),                         # 雙持：兩把匕首
    'archmage': ('mage', 'archmage', [], {'run': False}),                                  # 什麼都不用補
    'templar':  ('cleric', 'templar', ['MACE', 'SHIELD'], {'run': False}),   # 武器＋副手；3.0.3 防具統一，身上的法袍／布靴照穿，不再補發防具
    'full':     ('swordsman', 'berserker', ['AXE'], {'fill': 100, 'run': False}),          # 背包 100 件
    'fix':      ('ranger', 'assassin', ['DAGGER', 'DAGGER'], {'pre': 'assassin', 'run': False}),   # 舊資料：已轉職、沒有武器 → advFix
}
async def main_async(srv):
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        try:
            for tag, (cls, job, gen, kw) in CASES.items():
                if WANT and tag not in WANT: continue
                await scenario(br, srv, tag, cls, job, gen, **kw)
        finally: await br.close()

def main():
    web = subprocess.Popen([sys.executable, '-m', 'http.server', str(WEB)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); srv = None
    try:
        srv = Srv(PORT, 'adv')
        asyncio.run(asyncio.wait_for(main_async(srv), 1500))
    finally:
        if srv:
            try: shutil.copy(srv.log, os.path.join(SHOTS, 'server_adv.log'))
            except Exception: pass
            srv.stop()
        web.terminate()
        try: web.wait(5)
        except Exception: web.kill()
        ok = sum(R.values()); print(f'{ok}/{len(R)}'); sys.exit(0 if R and ok == len(R) else 1)
if __name__ == '__main__':
    main()
