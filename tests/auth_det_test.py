"""線上權威角色：重播一致性測試。瀏覽器（真實時間、真實畫面）操作並記錄 → 伺服器重播程式重播 → 比對角色資料指紋。
用法：python3 tests/auth_det_test.py [趟數]"""
import asyncio, json, os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char, ROOT
N = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 3
DBG = '--dbg' in sys.argv
W = subprocess.Popen(['node', os.path.join(ROOT, 'tools', 'sim_worker.js'), ROOT], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, cwd='/home/claude/srvnode')
print(W.stdout.readline().strip()[:100])
def job(j):
    W.stdin.write(json.dumps(j) + '\n'); W.stdin.flush(); return json.loads(W.stdout.readline())
START = """(seed)=>{S.pid=S.pid||'testpid';ACC={n:"det",tk:"x",ts:0,dirty:0};AUTH.hold=true;AUTH.on=true;AUTH.replay=false;AUTH.rng=authSeed(seed);AUTH.tseq=0;AUTH.T={};AUTH.log=[];AUTH.dbg=window.__DBG?[]:null;S.rtSpd=3;
  window.__S0=JSON.stringify(S);window.__UI0=authUiGet();window.__R0=AUTH.rng.s.slice();return 1}"""
DRIVE = """()=>{if(typeof STORY!=='undefined'&&STORY){ACT.storyNext&&ACT.storyNext();return 'story'}
  if(MODAL){ACT.closeM();return 'modal'}
  if(B){if(!B.auto)ACT.rtAuto();return 'battle'}
  if(!RUN)return 'done';const v=RUN.view||{};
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
        steps = ["ACT.fac('shop')", "ACT.shTab('item')", "ACT.closeM()", "ACT.fac('smith')", "ACT.smTab('enh')",
                 "ACT.smSel(String(S.eq.main))", "ACT.enh&&ACT.enh(String(S.eq.main))", "ACT.closeM()"]
        for s in steps:
            try: await pg.evaluate("()=>{" + s + "}")
            except Exception as e: print('step err', s, str(e)[:80])
            await pg.wait_for_timeout(150)
        # 一趟探索（即時戰鬥，自動）
        await pg.evaluate("()=>{ACT.tab('adv');ACT.startRun('0')}")
        t0 = time.time(); last = ''
        LIM = 8 if '--short' in sys.argv else 240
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
        r = job({'id': i, 'op': 'job', 'S': c['S0'], 'ui': c['ui'], 'rng': c['rng'], 'tseq': 0, 'log': c['log'], 'tmin': 0, 'tmax': 9e15, 'trace': DBG, 'rtrAll': DBG})
        h = await pg.evaluate("(s)=>authHash(s)", r['S'])
        same = h == c['h']
        info = {'lv': c['lv'], 'gold': c['gold'], 'gear': c['gear'], 'steps': c['steps'], 'log': len(c['log']), 'bytes': len(json.dumps(c['log'])),
                'res': r['res'], 'ms': r['ms'], 'rngSame': r['rng'] == c['end'], 'tseq': [r['tseq'], c['tseq']], 'quiet': c['quiet'], 'errs': pg.errs[:2]}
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
