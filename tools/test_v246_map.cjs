'use strict';
/* v24.6 MMO 地圖制（M1）：區域地圖、出沒魔物、點怪開打、打完回地圖、採集一次、回城；24.5 規則照舊路線。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-02T08:30:00Z');AUTH.newChar('map','swordsman','m','map246',now);STORY=null;RUN=null;B=null;S.lv=15;S.main.ch=2;S.cleared={0:1,1:1};S.party='none';AUTH.ruleVersion='24.6';
 startRun(1);ok(RUN&&RUN.map&&RUN.view.type==='map'&&RUN.nodes.length===0,'24.6: area run opens the map');
 const L=mapLocs6(1);ok(L.length===4&&L[3].boss&&L.slice(0,3).every(x=>x.mobs.length>0)&&L.slice(0,3).flatMap(x=>x.mobs).every(id=>AREAS[1].mobs.includes(id)),'3 locations list area monsters + boss location');
 let h=vRun();ok(/出沒魔物/.test(h)&&/data-a="mapFight6"/.test(h)&&h.includes(MOBS[L[0].mobs[0]].n),'map shows monsters with fight buttons');
 ACT.mapFight6('NOPE|1');ok(!B,'unknown monster refused');ACT.mapFight6(L[1].mobs[0]+'|1');ok(!B,'monster from another location refused');
 ACT.mapFight6(L[0].mobs[0]+'|3');ok(B&&B.id===L[0].mobs[0]&&(B.adds||[]).length===2&&RUN.nodes.length===1&&RUN.step===0,'fight the chosen monster (group of 3)');
 const g0=S.gold;B.hp=0;for(const f of B.adds)f.hp=0;spoil();B=null;RUN.view={type:'res',title:'勝利',text:''};ok(!RUN.done7,'no run-completion bonus in map mode');ok(!/data-a="finish"/.test(vRun())&&/data-a="runNext"/.test(vRun()),'after a fight: continue, not finish');
 runNext();ok(RUN&&RUN.view.type==='map','continue returns to the map');
 ACT.mapDo6('gather');ok(RUN.nodes[1]==='gather'&&RUN.view.type==='res','gather point');runNext();const n0=RUN.nodes.length;ACT.mapDo6('gather');ok(RUN.nodes.length===n0,'gather once per location');
 ACT.mapLoc6(2);ACT.mapDo6('chest');ok(RUN.nodes.length===n0,'chest only at its location');ACT.mapLoc6(3);ok(/挑戰首領/.test(vRun()),'boss location shows the boss when ready');
 ACT.mapHome6();ok(!RUN,'go home any time');ok(DAILY.find(d=>d.k==='run').n==='野外遭遇 16 次','daily adventure task becomes field encounters');
 AUTH.ruleVersion='24.5';startRun(1);ok(RUN&&!RUN.map&&RUN.nodes.length>=8,'24.5 rules: classic route');RUN=null;AUTH.ruleVersion='24.6';
 RUN={dg:{diff:0}};startDg&&0;RUN=null;
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
