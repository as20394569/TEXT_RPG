'use strict';
/* 3.0.2 鐵匠鋪：魔物飾品、首領換裝 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 AUTH.newChar('mx','mage','m','mx302',Date.parse('2026-12-03T08:00:00Z'));STORY=null;RUN=null;B=null;AUTH.ruleVersion='24.6';S.lv=6;S.gold=5000;
 SMTAB='mx36';let v=MV.smith();ok(/data-a="smTab" data-v="mx36"/.test(v.b)&&/data-a="smTab" data-v="bx36"/.test(v.b),'smithy has the two new tabs');
 ok(/data-a="mxCraft36"[^>]*disabled/.test(v.b),'craft disabled without materials');
 S.items.Pzwaaa=10;S.items.MAT014=5;ACT.mxSel36('Pzwaaa');v=MV.smith();ok(/data-a="mxCraft36" data-v="Pzwaaa" (?!disabled)/.test(v.b),'pick a specific material (晨風史萊姆凝膠 ×10)');
 const n0=S.gear.length,hp0=stats().HP;ACT.mxCraft36('Pzwaaa');const g=S.gear[S.gear.length-1];
 ok(S.gear.length===n0+1&&g.mx36&&g.mx36.s==='slime'&&g.k==='NECK'&&g.r===1&&g.lv===1&&gearName(g)==='黏液墜飾','Lv1 area material → Lv1 黏液墜飾 精良');
 ok(!S.items.Pzwaaa&&!S.items.MAT014&&S.gold<5000,'materials and gold spent');
 ok(/mxa36/.test(MV.smith().b),'craft animation shown');
 ok(gearStat(g).hp>=10&&mxVal36(g)===1,'Lv1: HP +10, heal 1%');
 S.eq.neck=g.u;ok(stats().HP>hp0,'equipped: HP up');ok(/魔物特效/.test(eqInfo6(g)),'effect shown in gear detail');
 const hi=MAT36.filter(m=>mxSp36(m)==='slime'&&m.k==='N').sort((x,y)=>y.lv-x.lv)[0];const ch=mxCost36(hi.id);S.items[hi.id]=10;S.items[ch.base]=5;S.gold=1e7;ACT.mxCraft36(hi.id);const gh=S.gear[S.gear.length-1];
 ok(gh.lv===ch.lv&&gh.lv>=70&&mxVal36(gh)>mxVal36(g)*4&&gearStat(gh).hp>=gearStat(g).hp*10,'high-level slime gel ('+hi.n+' Lv'+hi.lv+') → stronger accessory (heal '+mxVal36(gh)+'%, HP +'+gearStat(gh).hp+')');
 S.items.Pzwaak=3;S.items.MAT014=5;ACT.mxCraft36('Pzwaak');const g2=S.gear[S.gear.length-1];ok(g2.mx36.s==='mud'&&g2.r===2&&g2.mx36.q===1.5,'rare version from elite material (×1.5)');
 S.eq.neck=g2.u;const p=stats().PRED;ok(p>=1.5,'mud: physical reduction applied ('+p+')');
 S.items.Pzwacc=10;S.items.MAT014=5;ACT.mxCraft36('Pzwacc');const g3=S.gear[S.gear.length-1];ok(g3.k==='RING'&&g3.mx36.f==='mag'&&gearStat(g3).mag>=2,'mage ring gives magic attack');
 S.items.Pzwabm=BX36.n;SMTAB='bx36';ACT.bxM36('Pzwabm');v=MV.smith();ok(/灰牙頭狼的/.test(v.b),'boss forge lists the boss named gear');
 const x=NM36SRC.zwabm[0];ACT.bxK36(x.id);v=MV.smith();ok(/data-a="bxEx36" data-v="go" (?!disabled)/.test(v.b),'boss forge ready');
 const n1=S.gear.length;ACT.bxEx36('go');const gb=S.gear[S.gear.length-1];ok(S.gear.length===n1+1&&gb.nm===x.id&&gb.k===x.k&&gb.r>=2&&gb.r<=4&&!S.items.Pzwabm&&gb.lv===x.lv&&/灰牙頭狼/.test(gearName(gb)),'forged the chosen named item, rare or better ('+gearName(gb)+')');
 let c={2:0,3:0,4:0};for(let i=0;i<300;i++){S.items.Pzwabm=BX36.n;S.gold=9999;ACT.bxEx36('go');c[S.gear[S.gear.length-1].r]++;S.gear.pop()}ok(c[2]>180&&c[3]>40&&c[4]<30,'odds roughly 75/22/3 ('+JSON.stringify(c)+')');
 ok(AUTH_TOWNECO.test('mxCraft36')&&AUTH_TOWNECO.test('bxEx36'),'server-checked town actions');
 return {passed:checks.length,checks}})()`);console.log(JSON.stringify(out));process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
