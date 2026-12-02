'use strict';
/* v24.6 MMO 地圖制（W1）：地點格位（種類＋等級）、要伺服器搶怪成功（fieldOk）才能開打、強敵等級與強度、打贏回報 claim、回地圖；24.5 照舊路線。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-02T08:30:00Z');AUTH.newChar('map','swordsman','m','map246',now);STORY=null;RUN=null;B=null;S.lv=1;S.main.ch=1;S.cleared={0:1};S.party='none';AUTH.ruleVersion='24.6';
 ok(FIELDLAY6.join()==='NNNNNNNNNN,NNNNNNNNNN,NNNNNNNNEES,B','layout matches the server');
 startRun(0);ok(RUN&&RUN.map&&RUN.view.type==='map'&&RUN.nodes.length===0,'24.6: area run opens the map');
 const Z=ZN6[0],L=mapLocs6(0);ok(L.length===4&&L[0].slots.length===10&&L[2].slots.filter(x=>x.k==='E').length===2&&L[2].slots[10].k==='S'&&L[3].slots[0].k==='B','4 locations with fixed slots');
 const ids0=L[0].slots.map(x=>x.id),sp=[...new Set(ids0)];ok(sp.every(id=>ids0.filter(x=>x===id).length>=3),'same-species packs: each species has several instances ('+sp.map(id=>ids0.filter(x=>x===id).length).join('/')+')');
 ok(L[0].slots[0].lv===Z.lo&&L[2].slots[10].lv===Math.min(100,Z.hi+2)&&L[2].slots[8].lv===Z.hi,'levels: entrance from zone min, elite = zone max, strong = max+2');
 let h=vRun();RUN.map.loc=2;const h2=vRun();RUN.map.loc=0;ok(/data-a="mapFight6" data-v="0\\|0\\|0"/.test(h)&&/強敵/.test(h2)&&/精英/.test(h2),'map lists every monster instance with kind tags');
 ACT.mapFight6('0|0|0');ok(!B,'no server claim: cannot fight');
 ACT.fieldOk('0|0|1|77');ACT.mapFight6('0|0|0');ok(!B&&!RUN.fok,'claim for another slot is refused and consumed');
 ACT.fieldOk('0|2|10|88');ACT.mapFight6('0|2|10');ok(B&&B.mid7&&B.kind==='boss'&&B.L===Math.min(100,Z.hi+2)&&/強敵/.test(B.name)&&RUN.fcur===88,'strong foe: level max+2, full strength');
 const strongHp=B.max;B=null;RUN.fcur=0;RUN.view={type:'map'};
 ACT.fieldOk('0|0|0|99');ACT.mapFight6('0|0|0');ok(B&&B.L===Z.lo&&B.max<strongHp,'normal monster uses its slot level');
 ok(fieldView6().cur===99,'report: currently fighting claim 99');
 B.hp=0;spoil();B=null;RUN.view={type:'res',title:'勝利',text:''};ok(fieldView6().won.includes(99)&&fieldView6().cur===null,'report: claim 99 won, nothing locked');
 runNext();ok(RUN.view.type==='map','continue returns to the map');
 ACT.mapLoc6(3);ACT.mapDo6('boss');ok(!B&&RUN.nodes.length===2,'boss without claim refused');
 ACT.mapDo6('gather');ok(RUN.nodes.length===2,'gather only at its locations');ACT.mapLoc6(0);ACT.mapDo6('gather');ok(RUN.nodes[2]==='gather','gather point');
 runNext();ACT.mapLoc6(0);ACT.mapJoin6('0|0|3');ok(!B,'join without server claim refused');
 ACT.fieldOk('0|0|3|500|9000');ACT.mapJoin6('0|0|3');ok(B&&B.max===9000&&B.hp===9000&&RUN.fcur===500,'join: same monster with the shared max HP');
 ACT.fieldSync('500|2000');ok(B.hp===7000&&B.fpart===2000,'fieldSync applies teammates damage');ACT.fieldSync('499|9999');ok(B.hp===7000,'sync for another claim ignored');
 B.hp-=500;ok(fieldView6().d===500&&fieldView6().max===9000&&fieldView6().cur===500,'report own damage 500 of 9000');
 const g0=S.gold;ACT.fieldSync('500|8600');spoil();ok(B.spoiled&&S.gold===g0&&RUN.fwon.includes(500),'own damage under 10%: kill counts but no reward');B=null;RUN.view={type:'map'};
 ACT.mapHome6();ok(!RUN&&fieldView6().cur===null,'go home: locks released');
 AUTH.ruleVersion='24.5';startRun(0);ok(RUN&&!RUN.map&&RUN.nodes.length>=8,'24.5 rules: classic route');RUN=null;AUTH.ruleVersion='24.6';
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
