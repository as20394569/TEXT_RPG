"""V7.6.3 技能階段功能測試：方案A固有回魔與候選技能相容性。用法：python3 tests/v763_skill_unit.py"""
import asyncio, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char
from v761_checks import BATTLE
D = os.path.dirname(os.path.abspath(__file__))
SRC = [open(os.path.join(D, f), encoding='utf8').read() for f in ('fastsim.js', 'cand761.js', 'v762sim.js', 'anal762.js')]
R = {}
def rec(k, ok, info):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False)[:300], flush=True)
async def prep(pg, cls, adv, lv=100):
    await pg.reload(); await pg.wait_for_function("typeof SK!==\"undefined\"&&typeof startRun===\"function\"")
    await setup_char(pg, cls, adv, lv, 3)
    for s in SRC: await pg.evaluate(s)
    await pg.evaluate("(bt)=>{window.BT2=eval(bt)}", BATTLE)
# 每次自身行動施放 sk 一次，回傳每次行動的 mp763 回復量
RUN = """([knob,sk,pas,n,not])=>{SIM.knob=knob;SIM.preRun();if(window.C761){if(knob.c761)C761.on();else C761.off()}BT2({pas,not:not||[]});SIM.M={an:SIM.anNew()};
  for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0;f.evaP=0}const s=rtS6();const out=[];const k=sk==='base'?baseSk7().id:sk;
  for(let i=0;i<n;i++){S.mp=Math.round(s.MP*.5);B.pcd6={};const a=SIM.M.an,m0=a.mp763||0,c0=a.mp763n||0;B.actor='p';try{useSkill6(k,rtS6())}catch(e){return {err:String(e)}}B.actor=null;
    out.push({g:(a.mp763||0)-m0,c:(a.mp763n||0)-c0});B.acP=(B.acP||0)+1;if(B.p6)B.p6.cmb=0}
  return {k,MP:s.MP,out,zmp:effSum('zmp'),an:{j10s6heal:SIM.M.an.j10s6heal||0}}}"""
async def main():
    async with page(seed=7) as pg:
        # 1 物理職：基礎技命中每行動最多一次、量=2%
        for cls, adv, jn in [('swordsman', 'knight', '騎士'), ('swordsman', 'dual', '雙劍士'), ('ranger', 'assassin', '刺客'), ('cleric', 'templar', '聖殿騎士'), ('cleric', 'bishop', '主教')]:
            await prep(pg, cls, adv)
            r = await pg.evaluate(RUN, [{'mp763': 2}, 'base', [], 12, []])
            g = round(r['MP'] * max(0, 2 - r['zmp']) / 100) if 'MP' in r else None
            ok = 'err' not in r and all(x['c'] <= 1 for x in r['out']) and sum(x['c'] for x in r['out']) >= 8 and all(x['g'] in (0, g) for x in r['out'])
            rec(f'方案A {jn}：零MP基礎技命中每行動最多一次、每次回{2 - r.get("zmp", 0)}%', ok, {'MP': r.get('MP'), 'cnt': [x['c'] for x in r.get('out', [])], 'g': g, 'err': r.get('err')})
            r2 = await pg.evaluate(RUN, [{'mp763': 2}, jn and {'騎士': 'J05S2', '雙劍士': 'J13S2', '刺客': 'J10S2', '聖殿騎士': 'J12S2', '主教': 'J11S2'}[jn], [], 6, []])
            rec(f'方案A {jn}：耗MP技能不觸發', 'err' not in r2 and sum(x['c'] for x in r2['out']) == 0, {'cnt': [x['c'] for x in r2.get('out', [])], 'err': r2.get('err')})
            r3 = await pg.evaluate(RUN, [{}, 'base', [], 6, []])
            rec(f'方案A {jn}：v21.6 起為正式常駐效果（關閉測試開關仍觸發）', sum(x['c'] for x in r3['out']) >= 4, {'cnt': [x['c'] for x in r3['out']]})
        # 2 法系保留既有機制
        for cls, adv, jn in [('mage', '', '法師'), ('mage', 'archmage', '大魔導士'), ('mage', 'warlock', '咒術師')]:
            await prep(pg, cls, adv, 30 if not adv else 100)
            r = await pg.evaluate(RUN, [{'mp763': 2, 'c761': 1, 'c762r2': 1}, 'base', [], 8, []])
            rec(f'方案A {jn}：法系不套用（保留凝神／魔力循環）', 'err' not in r and sum(x['c'] for x in r['out']) == 0, {'err': r.get('err')})
        # 3 同源取高：神官裝 J04S16（zmp 1%）→ 方案A只補差額 1%
        await prep(pg, 'cleric', '', 30)
        r = await pg.evaluate(RUN, [{'mp763': 2}, 'base', ['J04S16'], 8, []])
        g = round(r['MP'] * 0.01)
        rec('同源取高：神官 J04S16 1% ＋ 方案A → 合計 2%（方案A補 1%）', r['zmp'] == 1 and all(x['g'] in (0, g) for x in r['out']) and any(x['g'] == g for x in r['out']), {'zmp': r['zmp'], 'g': [x['g'] for x in r['out']], 'exp': g})
        r = await pg.evaluate(RUN, [{'mp763': 2}, 'base', [], 8, ['J04S16', 'J04S5']])
        rec('同源取高：未裝 zmp 被動 → 方案A回 2%', r['zmp'] == 0 and any(x['g'] == round(r['MP'] * .02) for x in r['out']), {'g': [x['g'] for x in r['out']]})
        # 4 候選相容：刺客 影步回血（第二輪）與方案A同一次基礎技命中都觸發
        await prep(pg, 'ranger', 'assassin')
        r = await pg.evaluate("""()=>{SIM.knob={mp763:2,c761:1,c762r2:1};SIM.preRun();C761.on();BT2({pas:['J10S6']});SIM.M={an:SIM.anNew()};for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0}
          const s=rtS6();S.hp=Math.round(s.HP*.5);S.mp=10;B.inAtk=null;onEvade6('passive');B.acP++;B.actor='p';useSkill6(baseSk7().id,rtS6());B.actor=null;return {heal:SIM.M.an.j10s6heal||0,mp:SIM.M.an.mp763||0}}""")
        rec('相容：刺客 影步（迴避後回血2%）＋方案A 同次基礎技皆觸發', r['heal'] > 0 and r['mp'] > 0, r)
        # 刺客 影襲：一次性減傷 15%，與方案A無衝突
        r = await pg.evaluate("""()=>{SIM.knob={mp763:2,c761:1};SIM.preRun();C761.on();BT2({pas:[]});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0}S.mp=999;B.pcd6={};B.actor='p';useSkill6('J10S3',rtS6());B.actor=null;const w=B.ward216||B.c761w;return {ward:w,ev:B.psx.EVAUP&&B.psx.EVAUP.v,log:Object.assign({},C761.log)}}""")
        rec('相容：刺客 影襲 施放後掛一次性減傷（v21.6 正式）', r['ward'] == 1 and r['ev'] == 12, r)
        # 刺客 飛刃毒傷銜接：已中毒敵增傷15%
        r = await pg.evaluate("""()=>{SIM.knob={mp763:2,c761:1};SIM.preRun();C761.on();BT2({pas:[],adds:1});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0;stAdd(f,'POISON',{src:{atk:5},dur:5})}S.mp=999;B.pcd6={};C761.log={};B.actor='p';useSkill6('J10S7',rtS6());B.actor=null;return Object.assign({},C761.log)}""")
        rec('相容：刺客 飛刃對中毒敵增傷（毒傷銜接）', r.get('J10S7.amp', 0) >= 1, r)
        # 5 聖殿騎士：格擋回魔（J12S16，格擋來源）與方案A不同源，可並存
        await prep(pg, 'cleric', 'templar')
        r = await pg.evaluate("""()=>{SIM.knob={mp763:2,c761:1};SIM.preRun();C761.on();BT2({pas:['J12S16']});SIM.M={an:SIM.anNew()};for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0}
          const s=rtS6();S.mp=0;B.inAtk=null;onBlock6('passive');const m1=S.mp;B.actor='p';useSkill6(baseSk7().id,rtS6());B.actor=null;return {block:m1,mp763:SIM.M.an.mp763||0}}""")
        rec('相容：聖殿騎士 格擋回魔 與方案A 不同源可並存', r['block'] > 0 and r['mp763'] > 0, r)
        # 6 法師 冰縛護盾（第二輪優先驗證前期）
        await prep(pg, 'mage', '', 5)
        r = await pg.evaluate("""()=>{SIM.knob={mp763:2,c761:1};SIM.preRun();C761.on();BT2({pas:[]});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0}S.mp=999;B.pcd6={};C761.log={};B.actor='p';useSkill6('J02S3',rtS6());B.actor=null;
          const sh=(B.psx&&B.psx.SHIELD&&B.psx.SHIELD.amt)||0;return {log:Object.assign({},C761.log),slow:SLOWK.some(t=>stHas(B,t)),sh}}""")
        rec('冰縛（Lv5）：減速保留＋施放後自身護盾（v21.6 正式）', r['slow'] and r['sh'] > 0, r)
        # 7 神官 聖光波：每命中回 1%（上限 4%），走 heal6 一次
        await prep(pg, 'cleric', '', 30)
        r = await pg.evaluate("""()=>{SIM.knob={mp763:2,c761:1};SIM.preRun();C761.on();BT2({pas:[],adds:2});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0}const s=rtS6();S.hp=Math.round(s.HP*.5);const h0=S.hp;let n=0,amt=0,other=0;const _h=heal6;heal6=function(k){const r=_h.apply(this,arguments);if(k==='J04S7'){n++;amt+=r||0}else other++;return r};
          S.mp=999;B.pcd6={};C761.log={};B.actor='p';useSkill6('J04S7',rtS6());B.actor=null;heal6=_h;return {amt,pct:+(amt/s.HP*100).toFixed(2),heal6:n,other,log:Object.assign({},C761.log)}}""")
        rec('神官 聖光波：命中3敵回血（≤4%×治療加成），J04S7 heal6 一次；其餘為裝備吸血等他源', r['heal6'] == 1 and 0 < r['pct'] <= 4 * 1.6, r)
        # 8 主教輸出新配置：含生存技能，各等級合法
        await prep(pg, 'cleric', 'bishop')
        r = await pg.evaluate("""()=>{const o={};for(const lv of [30,48,58,69,84,100]){S.lv=lv;EFC=null;const b=V762.build763('主教','輸出');const A=[b.base,...b.a];o[lv]={A,P:b.p,surv:A.some(k=>['J11S3','J11S10','J11S12','J11S9'].includes(k)),big:A.includes('J11S10'),bad:[...A,...b.p].filter(k=>!skOk6(k))}}S.lv=100;return o}""")
        rec('主教輸出：各等級含生存手段（不強制大治療）、技能皆已解鎖', all(v['surv'] and not v['big'] and not v['bad'] for v in r.values()), r)
        # 9 c763：只開確認保留的候選（冰縛、聖光波、影襲、影步回血），其餘（飛刃毒傷等）關閉
        await prep(pg, 'ranger', 'assassin')
        r = await pg.evaluate("""()=>{SIM.knob={mp763:2,c763:1};SIM.preRun();C761.on(C761.KEEP763);BT2({pas:['J10S6'],adds:1});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0;stAdd(f,'POISON',{src:{atk:5},dur:5})}
          S.mp=999;B.pcd6={};C761.log={};B.actor='p';useSkill6('J10S7',rtS6());useSkill6('J10S8',rtS6());B.pcd6={};useSkill6('J10S3',rtS6());B.actor=null;const lg=Object.assign({},C761.log),ward=B.ward216||B.c761w;
          SIM.M={an:SIM.anNew()};const s=rtS6();S.hp=Math.round(s.HP*.5);B.inAtk=null;onEvade6('passive');B.acP++;B.actor='p';useSkill6(baseSk7().id,rtS6());B.actor=null;
          const out={lg,ward,heal:SIM.M.an.j10s6heal||0,only:C761.only,j10s14:JSON.stringify(PSV.J10S14)};C761.off();return out}""")
        rec('c763：影襲、影步回血開啟（v21.6 正式）；飛刃毒傷、毒針爆擊、流血精通維持關閉', r['ward'] == 1 and not r['lg'].get('J10S7.amp') and not r['lg'].get('J10S8.crit') and r['heal'] > 0 and 'POISON' not in r['j10s14'], r)
    ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
    json.dump(R, open('/tmp/v763_skill_unit.json', 'w'), ensure_ascii=False)
asyncio.run(main())
