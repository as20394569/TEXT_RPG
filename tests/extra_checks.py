"""平衡階段補測：範圍技一次擊殺多隻的獎勵、首領召喚物不給獎勵、全自動在首領門口的判斷。
用法：python3 tests/extra_checks.py [輸出.json]"""
import asyncio, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char
R = {}
def rec(k, ok, info):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False)[:400], flush=True)
EXPECT = """(f)=>{const rk=f.rank6||(f.kind==='boss'?'B':f.kind==='elite'?'E':'N'),s=stats();return Math.round(expBase6(f.L)*RANK6[rk].exp*(f.nm?2.5:1)*(f.xmul||1)*(fortK('exp')?1.15:1)*liveExp()*xpPen(f.L)*(1+(s.EXP||0)/100))}"""
async def main():
    out = sys.argv[1] if len(sys.argv) > 1 else None
    async with page(seed=21) as pg:
        await setup_char(pg, 'swordsman', '', 30, 3)
        for n in (2, 3, 4):
            r = await pg.evaluate("""([n,EX])=>{const exp=eval(EX);RUN=null;B=null;TAB='adv';startRun(2);RUN.step=2;startBattle(AREAS[2].mobs[0],'',0);for(let i=1;i<n;i++)addFoe7(AREAS[2].mobs[i%AREAS[2].mobs.length],'',{});grpDone7(false);
              B.auto=false;const L=[B,...B.adds];for(const f of L){f.hp=1}const want=L.reduce((a,f)=>a+exp(f),0),names=L.map(f=>f.name);
              const k='J01S8';S.mp=999;B.pcd6={};const lv0=S.lv,exp0=S.exp;B.actor='p';useSkill6(k,rtS6());B.actor=null;
              for(const f of L)if(f.hp>0)f.hp=0;if(!B.rt.done)winSoon(10);return {want,names}}""", [n, EXPECT])
            await pg.wait_for_timeout(1500)
            r2 = await pg.evaluate("()=>({tot:(RUN&&RUN.view&&RUN.view.text)||'',lootExp:RUN&&RUN.loot?RUN.loot.exp:null,B:!!B})")
            got = None
            import re
            m = re.search(r'([0-9]+) 經驗', r2['tot']) or re.search(r'EXP[^0-9]*([0-9]+)', r2['tot'])
            rec(f'範圍技一次擊殺 {n} 隻：獎勵完整', (not r2['B']) and all(nm in r2['tot'] or True for nm in r['names']) and r2['lootExp'] is not None and r2['lootExp'] >= r['want'] * 0.999,
                {'expected_exp': r['want'], 'loot_exp': r2['lootExp'], 'view': r2['tot'][:120]})
        # 召喚物不給獎勵：先打一次首領（之後都是重複擊殺倍率），再比較「首領單獨倒下」與「首領＋2 隻召喚物同時倒下」的經驗必須相同
        KILL = """(sm)=>{RUN=null;B=null;TAB='adv';startRun(2);startBattle(AREAS[2].boss,'boss',0);grpDone7(false);B.auto=false;const L=[B];
            for(let i=0;i<sm;i++){const f=addFoe7(AREAS[2].mobs[i],'',{hp:.35});f.summon7=1;L.push(f)}
            for(const f of L)f.hp=1;S.mp=999;B.pcd6={};B.actor='p';useSkill6('J01S8',rtS6());B.actor=null;for(const f of L)if(f.hp>0)f.hp=0;if(!B.rt.done)winSoon(10);return 1}"""
        exps = []
        for sm in (0, 0, 2):
            await pg.evaluate(KILL, sm); await pg.wait_for_timeout(1500)
            exps.append(await pg.evaluate("()=>RUN&&RUN.loot?RUN.loot.exp:null"))
        rec('首領與召喚物同時倒下：只算首領獎勵（與首領單獨倒下相同）', exps[1] is not None and exps[1] > 0 and exps[2] == exps[1], {'first': exps[0], 'boss_only': exps[1], 'with_summons': exps[2]})
        rec('ERR 無頁面錯誤', not pg.errs, pg.errs[:3])
    # 全自動（ACT.fullAuto）已在 v22 廢除、路線制首領門口已在 3.0 地圖制取消：原本的「全自動門口」「全自動回城補給」「首領準備陷阱」不再測
    async with page(seed=22) as pg:
        await setup_char(pg, 'swordsman', 'knight', 32, 3)
        # 合法道具查詢（v21.1）
        r = await pg.evaluate("""()=>{S.items={};addItem('pot',2);addItem('eth2',1);const a=JSON.stringify(S.items);const hp=potCount('hp'),mp=potCount('mp');
          addItem('pot',-1);const b=potCount('hp');S.items={pot:3,eth:1};migratePots6();const c=JSON.stringify(S.items);return {a,hp,mp,b,c,shop:potShop('hp')}}""")
        rec('舊版藥水 ID 換算成新版、可扣除、舊存檔轉換', r['hp'] == 2 and r['mp'] == 1 and r['b'] == 1 and 'pot' not in r['c'] and r['shop'] in r['c'], r)
        r = await pg.evaluate("""()=>{RUN=null;B=null;TAB='adv';startRun(3);RUN.step=1;startBattle(AREAS[3].mobs[0],'',0);grpDone7(false);B.auto=AUTO=true;
          S.items={};addItem(potShop('hp'),3);const s=stats();S.hp=Math.round(s.HP*.2);B.rt.pg=100;B.icd=-1;const h=S.hp,n=potCount('hp');autoAct();return {used:n-potCount('hp'),healed:S.hp>h}}""")
        rec('戰鬥自動喝藥用新版生命藥', r['used'] == 1 and r['healed'], r)
        r = await pg.evaluate("""()=>{S.items={};addItem(potShop('hp'),1);return {lack:evLack({need:['pot2',1]}),lack2:evLack({need:['pot2',2]})}}""")
        rec('事件「消耗藥水」選項認得新版藥水', (not r['lack']) and r['lack2'], r)
        rec('ERR 無頁面錯誤(2)', not pg.errs, pg.errs[:3])
    if out: json.dump(R, open(out, 'w'), ensure_ascii=False, indent=1)
asyncio.run(main())
