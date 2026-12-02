'use strict';
/* v24.6 兩人即時共鬥首領（遊戲端）：伺服器給的房間（COOP6）→ 首領 HP ×2.2、不帶傭兵、coopSync 扣隊友傷害、回報自己的累計傷害；24.5 無效。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-02T08:00:00Z');AUTH.newChar('coop','swordsman','m','coop246',now);STORY=null;RUN=null;B=null;S.lv=20;S.main.ch=2;S.party='luna';S.cleared={1:1};AUTH.ruleVersion='24.6';
 ok(AUTH_UIV.includes('COOP6')&&AUTH_RUNSTART.has('coopStart')&&['coopInv6','coopJoin6','coopLeave6','coopF6'].every(k=>AUTH_FREE.has(k))&&!AUTH_FREE.has('coopSync'),'COOP6 server-restored; coopStart is a run start; room buttons not logged');
 ACT.coopStart(1);ok(!RUN&&!B,'no room snapshot: cannot start');
 COOP6={room:5,area:1,max:0,n:'阿明',host:true};ACT.coopStart(1);
 ok(RUN&&RUN.coop===5&&B&&B.coop===5&&B.ally===null&&B.kind==='boss','host starts the area boss with no mercenary');
 const mx=B.max;ok(mx>0&&B.hp===mx&&coopView6().max===mx&&coopView6().d===0,'shared max reported ('+mx+')');
 B.hp-=100;ok(coopView6().d===100,'own damage reported');
 ACT.coopSync('300');ok(B.hp===mx-400&&B.coopPart===300&&coopView6().d===100,'partner damage applied, own damage unchanged');
 ACT.coopSync('200');ok(B.hp===mx-400,'stale sync ignored');
 B=null;RUN=null;COOP6={room:5,area:1,max:9999,n:'房主',host:false};ACT.coopStart(1);ok(B.max===9999&&B.hp===9999,'guest uses the host max');
 ACT.coopSync('9999');ok(B.hp===0,'shared HP reaches 0 from partner damage');
 B=null;RUN=null;AUTH.ruleVersion='24.5';ACT.coopStart(1);ok(!B,'24.5 rules: no coop');AUTH.ruleVersion='24.6';
 B=null;RUN=null;COOP6={room:5,area:3,max:0,n:'x',host:true};ACT.coopStart(1);ok(!B,'area must match the room');
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
