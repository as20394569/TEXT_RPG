'use strict';
/* v24.6 天賦終極節點：每職業每分支 2 個（第 6、7 號），Lv.50、同分支一般節點投入 10 點、前置第 5 節點、全部分支只能選一個；
   效果兩段以「；」分隔、逐段解析；只在 24.6 規則顯示與生效，24.5 舊紀錄完全不受影響。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const U=V6.TAL.filter(t=>talUlt6(t));
 ok(V6.TAL.length===273&&U.length===78,'data: 195 old + 78 ultimate talents ('+V6.TAL.length+'/'+U.length+')');
 ok(U.every(t=>t.lv===50&&t.max===1&&t.pre===t.id.slice(0,4)+'5'&&V6.TAL.some(x=>x.id===t.pre&&x.job===t.job&&x.br===t.br)),'every ultimate: Lv.50, 1 rank, requires node 5 of its own branch');
 const byBr={};for(const t of U)(byBr[t.job+'|'+t.br]=byBr[t.job+'|'+t.br]||[]).push(t.id.slice(-1));ok(Object.keys(byBr).length===39&&Object.values(byBr).every(a=>a.sort().join('')==='67'),'39 branches each get nodes 6 and 7');
 /* 解析：每段都不是 none，引用的技能都是本職業的 */
 const bad=[];let segs=0;for(const t of U){const j=JOBK[t.job],parts=String(t.fx).split('；');if(parts.length!==2)bad.push(t.id+' not 2 segments');
  for(const s of parts){segs++;const e=parseTal6(j,s,1);if(e.k==='none')bad.push(t.id+' none: '+s);
   for(const f of ['sk','src','self'])if(f in e){if(e[f]===null&&!(e.k==='next'&&f==='src'))bad.push(t.id+' '+f+' null: '+s);else if(e[f]&&e[f]!=='counter'&&(!SK[e[f]]||SK[e[f]].c!==j))bad.push(t.id+' '+f+' wrong job: '+s)}
   if(e.k==='tagdmg'&&!Object.values(SK).some(x=>x.c===j&&x.tags&&x.tags.includes(e.tag)))bad.push(t.id+' tag unused: '+e.tag);
   if(('st' in e&&!e.st)||('need' in e&&!e.need))bad.push(t.id+' status unknown: '+s)}}
 ok(!bad.length&&segs===156,'156 segments all parse to known effects with valid skills '+JSON.stringify(bad.slice(0,5)));
 /* 每個職業：24.6 看得到 21 個天賦，24.5 只看得到 15 個 */
 const now=Date.parse('2026-12-02T04:00:00Z');AUTH.newChar('cap','swordsman','m','cap246',now);STORY=null;RUN=null;B=null;
 const jobs=Object.values(JOBK),cnt={};for(const k of jobs){S.adv=k;AUTH.ruleVersion='24.6';const a=TALS().length;AUTH.ruleVersion='24.5';cnt[k]=[a,TALS().length]}S.adv=null;
 ok(jobs.every(k=>cnt[k][0]===21&&cnt[k][1]===15),'all 13 jobs: 21 talents under 24.6, 15 under 24.5 '+JSON.stringify(cnt));
 /* 解鎖條件 */
 AUTH.ruleVersion='24.6';EFC=null;const T6=TALS().find(t=>t.id==='T0116'),T7=TALS().find(t=>t.id==='T0117');ok(T6&&T7,'swordsman sees T0116/T0117');
 S.tal={T0111:3,T0112:3,T0113:2,T0114:1,T0115:1};S.lv=50;ok(!talCan6(T6)&&/天賦點不足/.test(talWhy6(T6)),'Lv.50 with 10 points spent: no point left');
 S.lv=55;ok(talCan6(T6)&&talWhy6(T6)==='可學習','Lv.55, branch 10 points, node 5 learned: can learn');
 S.tal={T0111:3,T0112:3,T0113:1,T0114:1,T0115:1};ok(!talCan6(T6)&&/投入 10 點（目前 9）/.test(talWhy6(T6)),'branch only 9 points: locked with reason');
 S.tal={T0111:3,T0112:3,T0113:3,T0114:1};ok(!talCan6(T6)&&/先點/.test(talWhy6(T6)),'node 5 missing: locked');
 S.tal={T0111:3,T0112:3,T0113:2,T0114:1,T0115:1};S.lv=45;ok(!talCan6(T6)&&/Lv\\.50/.test(talWhy6(T6)),'below Lv.50: locked');
 S.lv=100;ACT.talUp('T0116');ok(S.tal.T0116===1,'talUp learns T0116');
 ok(!talCan6(T7)&&/全部分支只能選一個/.test(talWhy6(T7)),'second ultimate blocked (only one across all branches)');
 ACT.talUp('T0117');ok(!S.tal.T0117,'talUp refuses second ultimate');
 ACT.talUp('T0116');ok(S.tal.T0116===1,'ultimate is 1 rank only');
 /* 效果：兩段都生效 */
 EFC=null;const mine=effs6().filter(e=>e.from==='T0116');ok(mine.length===2&&mine.some(e=>e.k==='tagdmg'&&e.tag==='破甲'&&e.v===20)&&mine.some(e=>e.k==='cond'&&e.v===15),'24.6: both segments of T0116 active '+JSON.stringify(mine.map(e=>e.k)));
 const slash=Object.values(SK).find(x=>x.c==='swordsman'&&x.n==='斬擊').id;S.tal={T0131:3,T0132:3,T0133:3,T0134:1,T0135:1};EFC=null;const d0=effSum('skdmg',slash),c0=effSum('skcd2',slash);
 S.tal.T0136=1;EFC=null;ok(effSum('skdmg',slash)-d0===25&&effSum('skcd2',slash)-c0===30&&d0>=9,'劍聖: slash damage +25% and crit damage +30 on top of branch nodes');
 ok(/★/.test(talTab6())&&/tal-n ult/.test(talTab6()),'24.6 talent tab marks ultimates');
 /* 24.5：完全無效、看不到、不能學 */
 AUTH.ruleVersion='24.5';EFC=null;ok(!effs6().some(e=>e.from==='T0136')&&effSum('skdmg',slash)===d0,'24.5: learned ultimate has no effect');
 ok(!/★/.test(talTab6())&&!TALS().some(talUlt6),'24.5: ultimates hidden');
 S.tal={T0111:3,T0112:3,T0113:2,T0114:1,T0115:1};ACT.talUp('T0116');ok(!S.tal.T0116,'24.5: talUp refuses ultimate');
 /* 觸發型終極天賦走共用觸發冷卻；純常駐型不寫 */
 const trig=U.filter(t=>/共用觸發冷卻/.test(t.lim)).map(t=>t.id);ok(trig.includes('T0117')&&!trig.includes('T0116')&&U.every(t=>/^終極天賦：全部分支只能選一個/.test(t.lim)),'triggered ultimates share the 2-action trigger cooldown ('+trig.length+')');
 AUTH.ruleVersion='24.6';EFC=null;
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
