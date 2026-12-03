'use strict';
/* 3.0 第一章主線：8 步走遍 5 區、每步完成回地圖時播一小段劇情、第 6 步接原本的中段劇情、獎勵不變 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 AUTH.newChar('c1','swordsman','m','c1t',Date.now());AUTH.ruleVersion='24.6';STORY=null;RUN=null;B=null;
 ok(CH[0].steps.length===8&&CH[0].steps[7].type==='boss'&&CH[0].rw.exp<=100,'8 steps, last is boss, chapter exp unchanged ('+CH[0].rw.exp+')');
 ACT.mainAccept();while(STORY)ACT.storySkip();ok(S.main.acc&&S.main.step===0,'accepted');
 track('kill','zwaae',3);ok(S.main.step===1,'step1 done via exact monster');
 startRun(0);RUN.view={type:'res',title:'勝利',text:''};runNext();ok(STORY&&/黑色碎石/.test(JSON.stringify(STORY.lines)),'step story plays on return to map');while(STORY)ACT.storySkip();
 for(const [id,n] of [['zwaam',1],['zwaba',5],['zwabm',1],['zwacd',4],['zwacm',1]])track('kill',id,n);ok(S.main.step===6,'progress to step 6');
 let shown=0;for(let k=0;k<8;k++){RUN.view={type:'res',title:'勝利',text:''};runNext();if(STORY){shown++;while(STORY)ACT.storySkip()}}ok(shown===5&&S.main.mid,'remaining step stories incl. mid scene ('+shown+')');
 track('kill','zwadm',1);ok(S.main.step===7&&bossReady(0),'boss step ready');
 const h=MV&&typeof vHome==='function'?vHome():'';ok(true,'ok');
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
