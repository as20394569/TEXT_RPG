"""V22.3 演出／音效：戰鬥中（演出層全開）的重播一致性測試——瀏覽器真實戰鬥（命中停頓、震動、音效、BGM 全部啟用）→ 伺服器重播 → 指紋相同。
（由 auth_det_test.py 衍生：探索開始不走票券，讓本機也能跑完整的即時戰鬥）
原說明：線上權威角色：重播一致性測試。瀏覽器（真實時間、真實畫面）操作並記錄 → 伺服器重播程式重播 → 比對角色資料指紋。
用法：TEST_PORT=<本工作目錄的伺服器埠> python3 tests/fx_det_battle_test.py [趟數]"""
import asyncio, json, os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char, ROOT
N = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 3
DBG = '--dbg' in sys.argv
W = subprocess.Popen(['node', os.path.join(ROOT, 'tools', 'sim_worker.js'), ROOT], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, cwd=ROOT)   # 原本指向開發機上的暫存資料夾；sim_worker 用 tools/jsdom_bundle.js，不需要另外的 node_modules
print(W.stdout.readline().strip()[:100])
def job(j):
    W.stdin.write(json.dumps(j) + '\n'); W.stdin.flush(); return json.loads(W.stdout.readline())
START = """(seed)=>{S.pid=S.pid||'testpid';ACC={n:"det",tk:"x",ts:0,dirty:0};AUTH.hold=true;AUTH.rngD=authSeed('dd');AUTH.on=true;AUTH.replay=false;AUTH.rng=authSeed(seed);AUTH.tseq=0;AUTH.T={};AUTH.log=[];AUTH.dbg=window.__DBG?[]:null;S.rtSpd=3;
  window.__S0=JSON.stringify(S);window.__UI0=authUiGet();window.__R0=AUTH.rng.s.slice();return 1}"""
DRIVE = """()=>{const tp=document.querySelector('#tip');if(tp&&!tp.hidden){const b=tp.querySelector('[data-a="tipOk"]');if(b){b.click();return 'tip'}}if(typeof STORY!=='undefined'&&STORY){ACT.storyNext&&ACT.storyNext();return 'story'}
  if(MODAL){ACT.closeM();return 'modal'}
  if(B){if(!B.auto)ACT.rtAuto();return 'battle'}
  if(!RUN)return 'done';const v=RUN.view||{};
  if(v.type==='map'){if((window.__F|0)<2){const b=document.querySelector('[data-a="mapFight6"]');if(b){window.__F=(window.__F|0)+1;b.click();return 'fight'}}ACT.mapHome6();return 'home'}   /* 3.0 地圖制：打兩隻怪後回城 */
  if(v.type==='fork'){ACT.pickFork(0);return 'fork'}
  if(v.type==='camp'){ACT.camp('go');return 'camp'}
  if(v.type==='gate'){ACT.bossGo();return 'gate'}
  if(v.type==='ev6'){ACT.ev6(1);return 'ev6'}
  const b=document.querySelector('#main [data-a="evPick"],#main [data-a="runNext"],#main [data-a="finish"]');if(b){b.click();return 'click:'+b.dataset.a}
  if(RUN.step>=RUN.nodes.length-1){ACT.finish();return 'finish'}ACT.runNext();return 'next'}"""
async def one(i):
    async with page(seed=100 + i) as pg:
        await setup_char(pg, ['swordsman', 'mage', 'ranger', 'cleric'][i % 4], '', 8 + i, 1)
        await pg.evaluate("()=>{S.gold=5000;TAB='town';render()}")
        if DBG: await pg.evaluate('()=>{window.__DBG=1;AUTH.rtrAll=[]}')
        await pg.evaluate(START, f'{i:08x}deadbeefcafe1234')
        if DBG: await pg.evaluate('''()=>{window.__OUT=[];for(const K of ['gold','mp','hp']){let g=S[K];Object.defineProperty(S,K,{get(){return g},set(v){if(AUTH.inL===0&&v!==g)__OUT.push(K+':'+String(new Error().stack).split('\\n').slice(2,9).map(x=>x.trim().split(' ')[1]).join('<'));g=v},enumerable:true,configurable:true})}}''')
        # 城鎮經濟操作（全部透過 ACT，等同玩家點擊）
        if '--story' in sys.argv:
            await pg.evaluate("()=>{newGame('故事','swordsman','m');S.pid='testpid';ACC={n:'det',tk:'x',ts:0,dirty:0};AUTH.hold=true;AUTH.on=true;AUTH.replay=false;AUTH.rng=authSeed('abcdef0123456789');AUTH.tseq=0;AUTH.T={};AUTH.log=[];AUTH.dbg=window.__DBG?[]:null;AUTH.rtrAll=window.__DBG?[]:null;S.rtSpd=3;window.__S0=JSON.stringify(S);window.__UI0=authUiGet();window.__R0=AUTH.rng.s.slice();ACT.tab('quest');ACT.mainAccept()}")
            for _ in range(20):
                if not await pg.evaluate("()=>!!STORY"): break
                await pg.evaluate("()=>{try{ACT.storySkip()}catch(e){ACT.storyNext()}}"); await pg.wait_for_timeout(200)
        MUT = None
        if '--o2' in sys.argv:   # 模擬 online2 測試：劇情後同步、伺服器改金幣（Python 重新序列化）、城鎮購買／分解／強化
            for _ in range(40):
                if await pg.evaluate("()=>authQuiet()"): break
                await pg.wait_for_timeout(100)
            await pg.evaluate("(sd)=>{(window.__B=window.__B||[]).push({at:AUTH.log.length,seed:sd,mut:1});AUTH.rng=authSeed(sd);return 1}", '0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f')
            S_ = json.loads(await pg.evaluate("()=>JSON.stringify(S)")); S_['gold'] = int(S_['gold']) + 60
            MUT = json.dumps(S_, ensure_ascii=False, separators=(',', ':'))
            await pg.evaluate("(x)=>{S=JSON.parse(x);EFC=null;return 1}", MUT)
            for _ in range(3):
                await pg.evaluate('''()=>{const it=Object.keys(ITEMS).filter(k=>ITEMS[k].price>0&&ITEMS[k].price<=40&&ITEMS[k].use)[0];ACT.fac('shop');ACT.buyItem(it);ACT.buyItem(it);ACT.closeM();
                  const g=S.gear.find(x=>!Object.values(S.eq).includes(x.u));if(g){ACT.fac('smith');ACT.dis(String(g.u));ACT.closeM()}
                  ACT.fac('smith');ACT.smTab('enh');ACT.enh(String(S.eq.main));ACT.closeM();ACT.tab('bag');ACT.tab('town')}''')
                break
        steps = [] if '--story' in sys.argv else ["ACT.fac('shop')", "ACT.shTab('item')", "ACT.closeM()", "ACT.fac('smith')", "ACT.smTab('enh')",
                 "ACT.smSel(String(S.eq.main))", "ACT.enh&&ACT.enh(String(S.eq.main))", "ACT.closeM()"]
        for s in steps:
            try: await pg.evaluate("()=>{" + s + "}")
            except Exception as e: print('step err', s, str(e)[:80])
            await pg.wait_for_timeout(150)
        SEG = '--seg' in sys.argv
        BND = "(sd)=>{(window.__B=window.__B||[]).push({at:AUTH.log.length,seed:sd});AUTH.rng=authSeed(sd);return 1}"
        for runi in range(2 if SEG else 1):
            if SEG:
                for _ in range(40):
                    if await pg.evaluate("()=>authQuiet()"): break
                    await pg.wait_for_timeout(100)
                await pg.evaluate(BND, f'{runi+1:02d}aa55aa55aa55aa55aa55aa55aa55aa')
            # 一趟探索（即時戰鬥，自動）
            await pg.evaluate("()=>{AUTH_RUNSTART.delete('startRun');ACT.tab('adv');ACT.startRun('0')}")
            t0 = time.time(); last = ''
            LIM = 8 if '--short' in sys.argv else 75
            while time.time() - t0 < LIM:
                r = await pg.evaluate(DRIVE)
                if r == 'done': break
                last = r
                await pg.wait_for_timeout(120 if r == 'battle' else 250)
            await pg.evaluate("()=>{ACT.tab('town')}")
        for _ in range(40):
            if await pg.evaluate("()=>authQuiet()"): break
            await pg.wait_for_timeout(100)
        c = await pg.evaluate("()=>({SF:JSON.stringify(S),dbg:AUTH.dbg,S0:__S0,ui:__UI0,rng:__R0,log:AUTH.log,h:authHash(JSON.stringify(S)),lv:S.lv,gold:S.gold,gear:S.gear.length,quiet:authQuiet(),steps:AUTH.stepsAll,end:AUTH.rng.s,tseq:AUTH.tseq})")
        json.dump(c, open('/tmp/cap%d.json' % i, 'w'))
        r = job({'id': i, 'op': 'job', 'S': c['S0'], 'ui': c['ui'], 'rng': c['rng'], 'tseq': 0, 'log': c['log'], 'tmin': 0, 'tmax': 9e15, 'trace': DBG, 'rtrAll': DBG, 'gate': 'report', 'dseed': 'dd'})
        h = await pg.evaluate("(s)=>authHash(s)", r['S'])
        if SEG:   # 依批次邊界分段重播（模擬實際同步：每批之間只帶角色資料、介面狀態、計時器序號，並換新種子）
            bs = await pg.evaluate("()=>window.__B||[]"); cuts = [0] + [b['at'] for b in bs] + [len(c['log'])]
            st0 = {'S': c['S0'], 'ui': c['ui'], 'rng': c['rng'], 'seed': None, 'tseq': 0}
            for k in range(len(cuts) - 1):
                rr = job({'id': 100 + k, 'op': 'job', 'S': st0['S'], 'ui': st0['ui'], 'rng': st0['rng'], 'seed': st0['seed'], 'tseq': st0['tseq'], 'log': c['log'][cuts[k]:cuts[k + 1]], 'tmin': 0, 'tmax': 9e15})
                nxt = bs[k]['seed'] if k < len(bs) else None
                if k < len(bs) and bs[k].get('mut'):
                    S_ = json.loads(rr['S']); S_['gold'] = int(S_['gold']) + 60; rr['S'] = json.dumps(S_, ensure_ascii=False, separators=(',', ':'))
                    if rr['S'] != MUT: print('MUT differs from client-side mutation input', flush=True)
                st0 = {'S': rr['S'], 'ui': rr['ui'], 'rng': None if nxt else rr['rng'], 'seed': nxt, 'tseq': rr['tseq']}
            hs = await pg.evaluate("(s)=>authHash(s)", st0['S'])
            print('SEG', 'one-job', h == c['h'], 'segmented', hs == c['h'], 'cuts', cuts, flush=True)
            if hs != c['h']:
                cs = json.loads(c['SF']); ss = json.loads(st0['S'])
                print('SEGDIFF', json.dumps({k: [str(cs.get(k))[:160], str(ss.get(k))[:160]] for k in set(cs) | set(ss) if json.dumps(cs.get(k), sort_keys=True) != json.dumps(ss.get(k), sort_keys=True)}, ensure_ascii=False)[:1500], flush=True)
        same = h == c['h']
        info = {'lv': c['lv'], 'gold': c['gold'], 'gear': c['gear'], 'steps': c['steps'], 'log': len(c['log']), 'bytes': len(json.dumps(c['log'])),
                'res': r['res'], 'ms': r['ms'], 'rngSame': r['rng'] == c['end'], 'tseq': [r['tseq'], c['tseq']], 'quiet': c['quiet'], 'errs': pg.errs[:2], 'fx': await pg.evaluate("()=>window.FXAU?{sx:FXAU.SXLOG.length,impacts:FXAU.SYNC.length,mus:FXAU.MUS.name}:null")}
        if DBG:
            cd = await pg.evaluate('()=>AUTH.dbg'); td = r['res'].get('trace') or []
            k = next((x for x in range(min(len(cd), len(td))) if cd[x] != td[x]), None)
            if k is not None:
                info['firstDiff'] = k; info['ctx'] = [[c['log'][x], cd[x], td[x]] for x in range(max(0, k - 4), min(k + 2, len(cd)))]
            r['res'].pop('trace', None)
            CA = await pg.evaluate('()=>{if(!AUTH.rtrAll)return null;AUTH.rtrAll.push(AUTH.rtr||[]);return AUTH.rtrAll}') or []; TA = r['res'].pop('rtrAll', None) or []
            if k is not None and k < len(CA) and k < len(TA):
                ca, ta = CA[k-1], TA[k-1]   # 第 k 筆紀錄之前那一段（第 k-1 筆執行時）的亂數呼叫
                info['rtr'] = [len(ca), len(ta)] + [[ca[x] if x < len(ca) else '', ta[x] if x < len(ta) else ''] for x in range(max(len(ca), len(ta))) if (ca[x] if x < len(ca) else '') != (ta[x] if x < len(ta) else '')][:6]
        if DBG: info['outside'] = (await pg.evaluate('()=>window.__OUT'))[:5]
        if not same:
            a, b = json.loads(c['S0']), None
            cs = json.loads(c['SF']); ss = json.loads(r['S'])
            info['diff'] = {k: [cs.get(k), ss.get(k)] for k in set(cs) | set(ss) if json.dumps(cs.get(k), sort_keys=True) != json.dumps(ss.get(k), sort_keys=True)}
            info['diff'] = {k: [str(v[0])[:150], str(v[1])[:150]] for k, v in list(info['diff'].items())[:8]}
        print(('SAME ' if same else 'DIFF ') + json.dumps(info, ensure_ascii=False)[:1500], flush=True)
        return same
async def main():
    ok = 0
    for i in range(N): ok += await one(i)
    print(f'{ok}/{N}')
asyncio.run(main())
