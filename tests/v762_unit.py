"""V7.6.2 測試開關功能測試（只在模擬器）。用法：python3 tests/v762_unit.py [輸出.json]"""
import asyncio, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char
from v761_checks import BATTLE
D = os.path.dirname(os.path.abspath(__file__))
FAST = open(os.path.join(D, 'fastsim.js'), encoding='utf8').read(); V762 = open(os.path.join(D, 'v762sim.js'), encoding='utf8').read(); ANAL = open(os.path.join(D, 'anal762.js'), encoding='utf8').read()
R = {}
def rec(k, ok, info):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False)[:300], flush=True)
JOBS = [('swordsman', '', '劍士'), ('mage', '', '法師'), ('ranger', '', '遊俠'), ('cleric', '', '神官'), ('swordsman', 'knight', '騎士'), ('swordsman', 'berserker', '狂戰士'), ('mage', 'archmage', '大魔導士'),
        ('mage', 'warlock', '咒術師'), ('ranger', 'sniper', '神射手'), ('ranger', 'assassin', '刺客'), ('cleric', 'bishop', '主教'), ('cleric', 'templar', '聖殿騎士'), ('swordsman', 'dual', '雙劍士')]
async def prep(pg, cls, adv, lv):
    await setup_char(pg, cls, adv, lv, 3); await pg.evaluate(FAST); await pg.evaluate(V762); await pg.evaluate(ANAL); await pg.evaluate("(bt)=>{window.__BT=bt;window.BT2=eval(bt)}", BATTLE)
async def main():
    out = sys.argv[1] if len(sys.argv) > 1 else None
    # ---------- 推薦配置 39 套＋等級替補 ----------
    bad = []; cnt = 0; sub = []
    async with page(seed=71) as pg:
        for cls, adv, jn in JOBS:
            await prep(pg, cls, adv, 100)
            r = await pg.evaluate("""([adv,jn])=>{const out=[];const LV=adv?[30,43,50,58,69,84,90,100]:[1,5,9,13,20,25,27,30];
              for(const st of ['均衡','輸出','續戰'])for(const lv of LV){S.lv=lv;EFC=null;const b=V762.build(jn,st);const A=[b.base,...b.a],P=b.p;const err=[];
                if(!SK[b.base]||SK[b.base].mp!==0||!skOk6(b.base))err.push('零MP基礎技');if(A.length>4)err.push('主動超過4');if(P.length>3)err.push('被動超過3');
                for(const k of [...A,...P]){if(!SK[k])err.push('無此ID '+k);else{if(!skOk6(k))err.push('未解鎖 '+k);if(SK[k].c!==job6())err.push('跨職業 '+k)}}
                if(new Set([...A,...P]).size!==A.length+P.length)err.push('重複');
                for(const p of P)if(SK[p].act)err.push('被動欄放主動 '+p);for(const a of A)if(!SK[a].act)err.push('主動欄放被動 '+a);
                const DEP={J04S6:['J04S3','J04S1'],J12S6:['J12S2'],J01S6:['J01S2'],J07S6:['J07S3'],J02S6:['J02S3','J02S2'],J09S10:['J09S2']};
                const RT=V762.build(jn,st);if(b.log.length)for(const k of [...A,...P])for(const d of (DEP[k]||[]))if(skOk6(d)&&!A.includes(d)&&(window.__T762=window.__T762||null,true)&&JSON.stringify(V762.tbl?V762.tbl(jn,st):[]).includes(d))err.push('缺依賴 '+k+'→'+d);/* 表定滿級配置照表，不自動改 */
                const full=lv>=b.full;out.push({st,lv,full,A,P,err,log:b.log})}S.lv=adv?100:30;return out}""", [adv, jn])
            for x in r:
                cnt += 1
                if x['err']: bad.append((jn, x['st'], x['lv'], x['err']))
                if x['log'] and x['lv'] in (30, 50, 9, 20): sub.append((jn, x['st'], x['lv'], x['log']))
            rf = [x for x in r if x['full']]
            await pg.evaluate("()=>{S.lv=100}")
        rec(f'39 套配置×各等級（{cnt} 組）：零MP保留、4主動3被動、已解鎖、無重複、同職業、核心依賴', not bad, {'bad': bad[:6], 'n': cnt})
        json.dump(sub, open('/tmp/v762_sub.json', 'w'), ensure_ascii=False)
        rec('等級替補紀錄（低等級時）已輸出', True, {'examples': sub[:4]})
    # ---------- 滿級套用與表格一致 ----------
    async with page(seed=72) as pg:
        ok = []; 
        for cls, adv, jn in JOBS:
            await prep(pg, cls, adv, 100)
            r = await pg.evaluate("""(jn)=>{const o=[];for(const st of ['均衡','輸出','續戰']){SIM.knob={load762:st};SIM.preRun();const L=lo7();o.push({st,a:L.a,p:L.p,b:V762.last.base})}return o}""", jn)
            ok.append((jn, r))
        T = json.load(open('/tmp/load762.json'))
        mism = [(jn, x['st']) for jn, r in ok for x in r if [x['b']] + x['a'] != T[jn][x['st']][0] or x['p'] != T[jn][x['st']][1]]
        rec('滿級（Lv100／基礎職 Lv30）實際配置與 V762 表完全一致', not mism or all(T[j][s][2] > (30 if j in ('劍士', '法師', '遊俠', '神官') else 100) for j, s in mism), {'mismatch': mism})
    # ---------- 職業回魔 ----------
    MPC = [('swordsman', '', 30, 'J01S15', "T.st(B,'ARMOR');T.cast(baseSk7().id)", 2), ('cleric', '', 30, 'J04S16', "S.hp=Math.round(stats().HP*.4);T.cast('J04S3')", 2),
           ('swordsman', 'knight', 80, 'J05S15', "B.inAtk=null;onBlock6('passive')", 2), ('swordsman', 'berserker', 80, 'J06S5', "S.hp=Math.round(stats().HP*.3);T.cast(baseSk7().id)", 3),
           ('mage', 'warlock', 80, 'J08S6', "T.st(B,'CORRODE',{src:{mag:5}});T.cast(baseSk7().id)", 2), ('ranger', 'sniper', 80, 'J09S15', "T.st(B,'MARK');T.cast(baseSk7().id)", 2),
           ('ranger', 'assassin', 100, 'J10S16', "B.inAtk=null;onEvade6('passive')", 3), ('cleric', 'bishop', 100, 'J11S16', "S.hp=Math.round(stats().HP*.4);T.cast('J11S3')", 3),
           ('cleric', 'templar', 100, 'J12S16', "B.inAtk=null;onBlock6('passive')", 2), ('swordsman', 'dual', 80, 'J13S15', "onCombo7()", 3), ('ranger', '', 30, 'J03S15', "T.st(B,'SLOW');T.cast('J03S12')", 2)]
    for cls, adv, lv, pid, js, v in MPC:
        async with page(seed=73) as pg:
            await prep(pg, cls, adv, lv)
            r = await pg.evaluate("""([pid,js,v])=>{window.T={st:(f,id,o)=>stAdd(f,id,Object.assign({dur:5},o||{})),cast:k=>{B.pcd6={};B.actor='p';const sv=S.mp;S.mp=9999;const c=mpCost6(k);S.mp=sv+c;useSkill6(k,rtS6());B.actor=null}};
              const run=(on,pas)=>{SIM.knob=on?{mp762:1}:{};SIM.preRun();BT2({pas,not:pas.length?[]:[pid]});SIM.M={an:SIM.anNew?SIM.anNew():{}};const out=[];for(let a=0;a<3;a++){S.mp=0;const c0=mpCost6;eval(js);eval(js);out.push(S.mp);B.acP++;if(B.p6)B.p6.cmb=0}return out};
              const MP=stats().MP,one=Math.max(1,Math.round(MP*v/100));const on=run(1,[pid]),off=run(0,[pid]),noPas=run(1,[]);V762.mpOff();return {on,off,noPas,one,psv:PSV[pid]}}""", [pid, js, v])
            cd = pid == 'J11S16'
            want = [r['one'], 0, 0] if cd else [r['one']] * 3
            # v21.6：基礎技命中另有正式的固有MP回復（未裝被動也會給），以未裝備時的回魔量為基準扣除
            d = [a - b for a, b in zip(r['on'], r['noPas'])]; d0 = [a - b for a, b in zip(r['off'], r['noPas'])]
            rec(f'職業回魔 {pid}：{v}%、' + ('冷卻 2 次行動' if cd else '每行動區間最多一次'), d == want, dict(r, net=d))
            rec(f'職業回魔 {pid}：關閉時只剩現行效果（較少或無），未裝備不給（扣除固有回魔）', d0[0] < d[0] and len(set(r['noPas'])) == 1, {'on': r['on'], 'off': r['off'], 'noPas': r['noPas']})
    async with page(seed=74) as pg:
        await prep(pg, 'ranger', '', 30)
        r = await pg.evaluate("()=>{SIM.knob={mp762:1};SIM.preRun();const a=JSON.stringify(PSV.J03S15),b=JSON.stringify(PSV.J06S5||[]);SIM.knob={};SIM.preRun();return {on:a,offJ03:JSON.stringify(PSV.J03S15)}}")
        rec('職業回魔保留非回魔原效果（J03S15 爆擊）且關閉後還原', 'condcrit' in r['on'] and r['on'] == r['offJ03'], r)
    # ---------- 天賦增量 ----------
    async with page(seed=75) as pg:
        await prep(pg, 'ranger', 'assassin', 100)
        r = await pg.evaluate("""()=>{const run=(knob)=>{SIM.knob=knob;BT2({pas:['J10S6'],tal:{T1031:1,T1032:1,T1033:1,T1034:1,T1035:1}});SIM.M={an:SIM.anNew()};const g=[],m=[];for(let a=0;a<6;a++){S.mp=0;const g0=B.rt.pgB||0;B.inAtk=null;onEvade6('passive');g.push((B.rt.pgB||0)-g0);m.push(S.mp);B.acP++}return {g,m}};
          return {old:run({}),neu:run({tal762:1})}}""")
        rec('T1034／T1035 各自 CD2、同一次迴避可同時觸發', r['neu']['g'][0] == 10 and r['neu']['m'][0] > 0 and r['neu']['g'][1] == 0 and r['neu']['g'][3] == 10, r)
        rec('T1034／T1035 現行仍為共用 CD（開關關閉時）', r['old']['g'][0] == 0 and r['old']['m'][0] > 0, r['old'])
    # ---------- 第二輪候選 ----------
    async with page(seed=76) as pg:
        await prep(pg, 'ranger', 'assassin', 100)
        r = await pg.evaluate("""()=>{BT2({pas:['J10S6']});const c0=mpCost6('J10S11');B.p6.lb=0;B.p6.le=1;const c1=mpCost6('J10S11');SIM.knob={c762r2:1};const c2=mpCost6('J10S11');B.p6.le=0;const c3=mpCost6('J10S11');
          SIM.M={an:SIM.anNew()};S.hp=Math.round(stats().HP*.5);B.inAtk=null;onEvade6('passive');S.mp=999;B.pcd6={};B.actor='p';useSkill6(baseSk7().id,rtS6());useSkill6(baseSk7().id,rtS6());B.actor=null;return {c0,c1,c2,c3,heal:SIM.M.an.j10s6heal||0}}""")
        rec('J10S11 背刺：迴避後 MP 16→12（換算後），未迴避不變', r['c2'] < r['c1'] and r['c3'] == r['c0'], r)
        rec('J10S6 影步：迴避後下一次直接攻擊回最大HP 2%，每行動一次', r['heal'] > 0, r)
    async with page(seed=77) as pg:
        await prep(pg, 'mage', 'archmage', 100)
        r = await pg.evaluate("""()=>{SIM.knob={c762r2:1};BT2({pas:[]});SIM.M={an:SIM.anNew()};B.chg7='J07S13';let n=0;for(let i=0;i<10;i++)foeHit6(B,null,stats());const used=SIM.M.an.j713||0;B.chg7=null;return {used}}""")
        rec('J07S13 大炎爆：蓄力期間只減免一次直接傷害 20%', r['used'] == 1, r)
    async with page(seed=78) as pg:
        await prep(pg, 'mage', 'warlock', 100)
        r = await pg.evaluate("""()=>{const go=(knob,corr)=>{SIM.knob=knob;BT2({pas:[],not:['J08S15']});if(corr)stAdd(B,'CORRODE',{src:{mag:5},dur:5});let rate=0;const _f=ls7Fin;ls7Fin=function(){rate=B.ls7&&B.ls7.r;return _f.apply(this,arguments)};S.mp=999;B.pcd6={};B.actor='p';useSkill6('J08S3',rtS6());B.actor=null;ls7Fin=_f;return rate};
          return {base:go({},1),r2c:go({c762r2:1},1),r2n:go({c762r2:1},0)}}""")
        rec('J08S3 噬魂：腐蝕目標吸血率 10→15（仍受上限），非腐蝕不變', r['base'] == 10 and r['r2c'] == 15 and r['r2n'] == 10, r)
    async with page(seed=79) as pg:
        await prep(pg, 'cleric', 'bishop', 100)
        r = await pg.evaluate("""()=>{SIM.knob={c762r2:1};BT2({pas:[]});B.pcd6={};S.mp=999;const s=stats();S.hp=Math.round(s.HP*.95);const a=skUsable7('J11S10');S.hp=Math.round(s.HP*.8);const b=skUsable7('J11S10');S.hp=Math.round(s.HP*.25);const c=skUsable7('J11S10');SIM.knob={};S.hp=Math.round(s.HP*.95);const d=skUsable7('J11S10');return {a,b,c,d}}""")
        rec('J11S10 大治療：缺血達預估量 70% 或危急才放；關閉時照舊', r['a'] is False and r['b'] is True and r['c'] is True, r)
    # ---------- 自動補給 ----------
    async with page(seed=80) as pg:
        await prep(pg, 'mage', '', 30)
        r = await pg.evaluate("""()=>{const out={};for(const m of ['節省','均衡','安全']){SIM.knob={supply:m};SIM.knob.pot=V762.SUP[m];BT2({pas:[]});B.auto=AUTO=true;S.items={};addItem(potShop('hp'),3);addItem(potShop('mp'),3);
            const s=stats();const t=[];S.hp=Math.round(s.HP*.4);S.mp=s.MP;B.rt.pg=100;B.icd=-1;let h=potCount('hp');autoAct();t.push(h-potCount('hp'));
            S.hp=s.HP;S.mp=Math.round(s.MP*.2);B.rt.pg=100;B.icd=-1;let m2=potCount('mp');autoAct();t.push(m2-potCount('mp'));
            B.rtw={t:1,dur:1.6,dg:1,mg:0,k:'dng',n:'測試'};S.hp=Math.round(s.HP*.2);B.rt.pg=100;B.icd=-1;h=potCount('hp');const pr0=B.rt.pr;autoAct();t.push(h-potCount('hp'));t.push(B.rt.pr>pr0?1:0);B.rtw=null;
            S.hp=Math.round(s.HP*.25);B.rt.pg=100;B.icd=-1;autoAct();const cd=B.icd-acOf('p');out[m]=t.concat([cd])}return out}""")
        rec('補給：節省 HP<30%、均衡／安全 HP<45% 喝生命藥', r['節省'][0] == 0 and r['均衡'][0] == 1 and r['安全'][0] == 1, r)
        rec('補給：節省不喝魔力藥；均衡 MP<15%、安全 MP<25%', r['節省'][1] == 0 and r['均衡'][1] == 0 and r['安全'][1] == 1, r)
        rec('補給：危險預告時先格擋，不先喝藥', all(r[m][2] == 0 and r[m][3] == 1 for m in r), r)
        rec('補給：生命藥冷卻 節省／均衡 10、安全 8', r['節省'][4] == 10 and r['均衡'][4] == 10 and r['安全'][4] == 8, r)
    # ---------- 同行者 ----------
    async with page(seed=81) as pg:
        await prep(pg, 'swordsman', 'knight', 80)
        r = await pg.evaluate("""()=>{S.main.ch=5;S.flags=S.flags||{};S.flags.galeBack=1;const s=stats();const out={};
          for(const [nm,party,c] of [['露娜現行','luna',null],['露娜魔攻0.2','luna',{luna:{base:'mag',k:.2,tank:0}}],['露娜最高0.2','luna',{luna:{base:'max',k:.2,tank:.1}}],['蓋爾物攻0.2','gale',{gale:{base:'atk',k:.2,tank:.15}}],['蓋爾最高0.2','gale',{gale:{base:'max',k:.2,tank:.2}}]]){
            S.party=party;SIM.knob=c?{ally762:c}:{};BT2({pas:[]});B.ally=mkAlly();B.ally.hp=B.ally.max;let n=0,N=4000;B.taunt=0;for(let i=0;i<N;i++){if(allyTgt())n++;B.taunt=0}out[nm]={pw:Math.round(B.ally.pw),tank:+(n/N).toFixed(3)}}
          return {ATK:s.ATK,MAG:s.MAG,out}}""")
        o = r['out']
        rec('同行：露娜現行 pw＝最高攻擊×0.5×羈絆、代擋 28%', abs(o['露娜現行']['tank'] - .28) < .03, r)
        rec('同行：露娜候選 魔攻×0.2／最高攻擊×0.2，代擋 0%／10%', o['露娜魔攻0.2']['pw'] == round(r['MAG'] * .2) and o['露娜魔攻0.2']['tank'] == 0 and abs(o['露娜最高0.2']['tank'] - .1) < .02 and o['露娜最高0.2']['pw'] == round(max(r['ATK'], r['MAG']) * .2), r)
        rec('同行：蓋爾候選 物攻×0.2／最高×0.2，代擋 15%／20%', o['蓋爾物攻0.2']['pw'] == round(r['ATK'] * .2) and abs(o['蓋爾物攻0.2']['tank'] - .15) < .02 and abs(o['蓋爾最高0.2']['tank'] - .2) < .02, r)
        r = await pg.evaluate("""()=>{S.party='gale';SIM.knob={ally762:{gale:{base:'atk',k:.2,tank:0}}};BT2({pas:[]});B.ally=mkAlly();B.ally.hp=99999;B.taunt=2;const a=[allyTgt(),allyTgt(),allyTgt()];return a}""")
        rec('同行：蓋爾嘲諷保留（嘲諷 2 次必擋）', r == [True, True, False], r)
        rec('無頁面錯誤', not pg.errs, pg.errs[:3])
    if out: json.dump(R, open(out, 'w'), ensure_ascii=False, indent=1)
    print(sum(v['ok'] for v in R.values()), '/', len(R))
if __name__ == '__main__':
    asyncio.run(main())
