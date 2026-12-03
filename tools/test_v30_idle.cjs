'use strict';
/* 3.0 自動掛機：選地點、開始、時間推進、結算（經驗／素材／裝備、無金幣）、寶箱畫面、地圖不再有自動狩獵 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-02T08:30:00Z');AUTH.newChar('idle','swordsman','f','idle30',now);STORY=null;RUN=null;B=null;S.lv=6;S.main.ch=1;S.cleared={0:1};AUTH.ruleVersion='24.6';
 let h=vIdle();ok(/自動掛機/.test(h)&&/data-a="idleSel" data-v="r0"/.test(h)&&/data-a="idleSel" data-v="j0"/.test(h),'picker lists regions and areas');
 ACT.idleSel('r0');ACT.idleSel('j2');h=vIdle();ok(/盜賊營地/.test(h),'area 3 selected');
 ACT.idleStart();ok(S.idle&&S.idle.v===36&&S.idle.r===0&&S.idle.j===2,'idle started at region 0 area 2');
 h=vIdle();ok(/ia36/.test(h)&&/an_swordsman_f_fn|class_/.test(h)&&/mob_slime/.test(h),'idle animation: chibi heroine + slime');
 S.idle.start-=3*3600e3;const c=idleCalc();ok(c.kills>100&&c.exp>0&&c.gold===0,'3h: kills '+c.kills+' exp '+c.exp+' no gold');
 const g0=S.gold,e0=S.exp,l0=S.lv,n0=S.gear.length,it0=JSON.stringify(S.items);idleSettle();
 ok(!S.idle&&S.gold===g0&&(S.lv>l0||S.exp>e0),'settled: exp gained, gold unchanged');
 ok(IDLERES&&IDLERES.v===36&&Object.keys(IDLERES.mats).length>0&&Object.keys(IDLERES.mats).every(k=>/^MAT/.test(k)||ITEMS[k]),'area monster materials: '+JSON.stringify(IDLERES.mats));
 ok(S.gear.length===n0+IDLERES.gs.length,'gear added: '+IDLERES.gs.length);
 const m=MV.idleRes();ok(/event_chest/.test(m.b)&&/ch36i/.test(m.b)&&/EXP/.test(m.b),'chest result modal');
 startRun(0);ok(!/ahunt36/.test(vRun()),'map: old auto-hunt button removed');RUN=null;
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
