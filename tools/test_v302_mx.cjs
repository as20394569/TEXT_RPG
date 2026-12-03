'use strict';
/* 3.0.2 鐵匠鋪：魔物飾品、首領換裝 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 AUTH.newChar('mx','mage','m','mx302',Date.parse('2026-12-03T08:00:00Z'));STORY=null;RUN=null;B=null;AUTH.ruleVersion='24.6';S.lv=6;S.gold=5000;
 SMTAB='mx36';let v=MV.smith();ok(/data-a="smTab" data-v="mx36"/.test(v.b)&&/data-a="smTab" data-v="bx36"/.test(v.b),'smithy has the two new tabs');
 ok(/data-a="mxCraft36"[^>]*disabled/.test(v.b),'craft disabled without materials');
 S.items.Pzwaaa=6;S.items.Pzwaba=0;S.items.Pzwaci=4;S.items.MAT014=5;ACT.mxSel36('slime|0');v=MV.smith();ok(/data-a="mxCraft36" data-v="slime\\|0" (?!disabled)/.test(v.b),'slime gel from two areas counts together (6+4)');
 const n0=S.gear.length,hp0=stats().HP;ACT.mxCraft36('slime|0');const g=S.gear[S.gear.length-1];
 ok(S.gear.length===n0+1&&g.mx36&&g.mx36.s==='slime'&&g.k==='NECK'&&g.r===1&&g.lv===5&&gearName(g)==='黏液墜飾','crafted 黏液墜飾 Lv5 精良');
 ok(!S.items.Pzwaaa&&!S.items.Pzwaci&&!S.items.MAT014&&S.gold===5000-150,'materials and gold spent');
 ok(/mxa36/.test(MV.smith().b),'craft animation shown');
 ok(gearStat(g).hp>=20,'necklace flat HP +20 at Lv5 band');
 S.eq.neck=g.u;ok(stats().HP>hp0,'equipped: HP up');ok(/魔物特效/.test(eqInfo6(g)),'effect shown in gear detail');
 S.items.Pzwaak=3;S.items.MAT014=5;ACT.mxCraft36('mud|1');const g2=S.gear[S.gear.length-1];ok(g2.mx36.s==='mud'&&g2.r===2&&g2.mx36.q===1.5,'rare version from elite material (×1.5)');
 S.eq.neck=g2.u;const p=stats().PRED;ok(Math.abs(p-1.5*1.5)<.01||p>=2.25,'mud: physical reduction applied ('+p+')');
 S.items.Pzwacc=10;S.items.MAT014=5;ACT.mxCraft36('spark|0');const g3=S.gear[S.gear.length-1];ok(g3.k==='RING'&&g3.mx36.f==='mag'&&gearStat(g3).mag>=2,'mage ring gives magic attack '+JSON.stringify([g3.k,g3.mx36,gearStat(g3),CLS[S.cls].atk,CLS[S.cls].basic]));
 S.items.Pzwaba=0;S.items.Pzwabm=5;SMTAB='bx36';ACT.bxK36(craftKs6()[0]);ACT.bxM36('Pzwabm');v=MV.smith();ok(/data-a="bxEx36" data-v="go" (?!disabled)/.test(v.b),'boss exchange ready');
 const n1=S.gear.length;ACT.bxEx36('go');const gb=S.gear[S.gear.length-1];ok(S.gear.length===n1+1&&gb.r>=2&&gb.r<=4&&!S.items.Pzwabm,'boss exchange: rare or better, 5 boss mats spent');
 let c={2:0,3:0,4:0};const rs=Math.random;for(let i=0;i<300;i++){S.items.Pzwabm=5;S.gold=9999;ACT.bxEx36('go');c[S.gear[S.gear.length-1].r]++;S.gear.pop()}ok(c[2]>180&&c[3]>40&&c[4]<30,'odds roughly 75/22/3 ('+JSON.stringify(c)+')');
 S.lv=10;S.items.Pzwaam=5;BXM36='Pzwaam';ACT.bxEx36('go');ok(S.gear[S.gear.length-1].lv===1,'Lv10 player with Lv3 boss mats gets Lv1 gear');S.items.Pzwadm=5;BXM36='Pzwadm';ACT.bxEx36('go');ok(S.gear[S.gear.length-1].lv===5,'Lv9 boss mats → Lv5 gear');
 ok(AUTH_TOWNECO.test('mxCraft36')&&AUTH_TOWNECO.test('bxEx36'),'server-checked town actions');
 return {passed:checks.length,checks}})()`);console.log(JSON.stringify(out));process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
