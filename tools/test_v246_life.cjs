'use strict';
/* v24.6 生活職業：採集、製藥、鍛造、料理 Lv.1～50；經驗來自既有操作、加成照說明；24.5 規則完全無效。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-02T05:30:00Z');AUTH.newChar('life','swordsman','m','life246',now);STORY=null;RUN=null;B=null;S.lv=15;AUTH.ruleVersion='24.6';
 const L50=20*49*50/2;ok(lifeLvOf6(0).L===1&&lifeLvOf6(20).L===2&&lifeLvOf6(L50).L===50&&lifeLvOf6(L50-1).L===49&&lifeLvOf6(1e9).L===50,'level curve: 20×Lv per level, cap 50');
 ok(['g','a','s','c'].every(k=>lifeLv6(k)===1)&&/生活職業/.test(lifePanel6()),'new character: all Lv.1, panel shown');
 /* 採集 */
 const n1=gatherQty6();ok(S.life.g===6+3*zoneOf(15),'gather gives EXP by zone ('+S.life.g+')');
 S.life.g=900;const n2=gatherQty6();ok(lifeLv6('g')===10&&n2-n1===1,'gather Lv.10: +1 per node ('+n1+'→'+n2+')');
 /* 製藥 */
 const id=consId(0,1),I0=brewInfo8(id);S.gold=1e6;for(const [m,q] of I0.mats)S.items[m]=q*20;const r=brew8(id,5);ok(r.ok&&S.life.a===(4+2*I0.z)*5,'brew ×5 gives EXP');
 S.life.a=L50;const I1=brewInfo8(id);ok(I1.fee===Math.ceil(I0.fee*0.5),'brew Lv.50: fee -50% ('+I0.fee+'→'+I1.fee+')');
 /* 料理 */
 const R=NPC8CFG.recipes[0];S.items[R.ing]=5;const rc=cook8(R.id);ok(rc.ok&&S.life.c===30,'cooking gives 30 EXP');
 S.life.c=L50;ok(lifeFoodB6()===5,'cooking Lv.50: food +5%');
 /* 鍛造 */
 const k=craftKs6()[0],c=craftCost(k,S.lv);S.items[c.ore]=20;S.items[c.beast]=20;const g0=S.gear.length;ACT.craft6(k+'|'+S.lv);ok(S.gear.length===g0+1&&S.life.s>0,'gear crafting gives EXP ('+(S.life.s||0)+')');
 const s0=S.life.s;ACT.craft6('BAD|1');ok(S.life.s===s0,'failed craft: no EXP');
 const g=S.gear[S.gear.length-1];g.p=9;const e0=enhRate(g);S.life.s=L50;ok(e0<95&&enhRate(g)===e0+5,'smithing Lv.50: enhance +5 points ('+e0+'→'+enhRate(g)+')');
 /* 24.5：無效 */
 AUTH.ruleVersion='24.5';const lifeBefore=JSON.stringify(S.life);gatherQty6();ok(JSON.stringify(S.life)===lifeBefore,'24.5: gathering gives no EXP');
 ok(lifeLv6('a')===1&&brewInfo8(id).fee===I0.fee&&enhRate(g)===e0&&lifeFoodB6()===0&&lifePanel6()==='','24.5: no bonuses, panel hidden');
 AUTH.ruleVersion='24.6';
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
