'use strict';
/* 3.0 委託擴充：每區域多 採集補給（gt）、魔物圖鑑調查（ex，一次性）；收集委託故事對上素材 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 AUTH.newChar('q','swordsman','m','q30',Date.now());AUTH.ruleVersion='24.6';STORY=null;RUN=null;B=null;
 const g=V6.QUEST.find(q=>q.id==='Q3900g'),x=V6.QUEST.find(q=>q.id==='Q3900x');ok(g&&x&&Q36.filter(q=>q.t==='gt').length===60&&Q36.filter(q=>q.t==='ex').length===60,'60 gather + 60 codex (3.0.4 +10 branch) quests');
 ok(/晨風哥布林徽章/.test(V6.QUEST.find(q=>q.id==='Q3001').story),'collect quest story names its material');
 ACT.q6acc('Q3900g');S.gc36={'0|0':0};ok(q6Prog(g)===0,'gather baseline');S.gc36['0|0']=3;ok(q6Prog(g)===3,'gather progress 3/3');
 ACT.q6acc('Q3900x');dexInit();const ns=MOB36.filter(m=>m.r===0&&m.a===0&&m.k==='N');ns.slice(0,4).forEach(m=>S.dex.m[m.id]=1);ok(q6Prog(x)===4&&x.c===9,'codex 4/9');
 ns.forEach(m=>S.dex.m[m.id]=1);ok(q6Prog(x)===9,'codex complete');
 STORY=null;ACT.q6acc('Q3000');ok(STORY&&STORY.lines[0][0]==='村長歐文'&&/area_/.test(STORY.key),'accepting a commission: giver speaks in front of the area background');while(STORY)ACT.storySkip();
 ok(/qnpc36/.test(qNpcIco36(V6.QUEST.find(q=>q.id==='Q3000')))||ARTSET===null,'board row shows the giver portrait');
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
