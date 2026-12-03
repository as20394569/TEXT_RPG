'use strict';
/* 3.0.2 試玩回報：回城不跳結算、地圖有場景圖、結算畫面只有「回到地圖」、素材不分種族、委託經驗依地點等級 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 AUTH.newChar('pf','swordsman','m','pf302',Date.parse('2026-12-03T08:00:00Z'));STORY=null;AUTH.ruleVersion='24.6';
 ok(itemN6('MAT014')==='草原魔物素材','zone monster material no longer says 獸 (slimes drop it too)');
 const q=V6.QUEST.find(x=>x.id==='Q3000');const ex=+((q6Rw(q,false).match(/(\\d+) EXP/)||[])[1]);ok(ex>0&&ex<=120,'Q3000 (8 slimes) EXP is small now ('+ex+')');
 ACT.startRun(0);let k=0;while(RUN&&RUN.view&&RUN.view.type!=='map'&&k++<10){runNext();while(STORY)ACT.storySkip()}
 const h=mapHtml6();ok(/data-a="mapHome6"/.test(h)&&/🏠 回城/.test(h),'map header has the home button');ok(/area_zw0_0|area_plain/.test(h)&&/<img|art/.test(h),'map shows the location picture');
 ok((h.match(/data-a="mapHome6"/g)||[]).length===1,'only one home button on the map');
 MODAL=null;ACT.mapHome6();ok(!RUN&&TAB==='town'&&!(MODAL&&MODAL.k==='msg'),'home: straight to town, no old settlement popup');
 return {passed:checks.length,checks}})()`);console.log(JSON.stringify(out));process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
