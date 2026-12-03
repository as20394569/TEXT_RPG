'use strict';
/* 3.0.2 共鬥：首領隨機選人（50%），打向隊友不扣自己血；隊友倒下後只打你 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 AUTH.newChar('ct','swordsman','m','ct302',Date.parse('2026-12-03T08:00:00Z'));STORY=null;RUN=null;B=null;S.lv=20;S.main.ch=2;S.cleared={1:1};AUTH.ruleVersion='24.6';
 COOP6={room:7,area:1,max:0,n:'阿明',host:true};ACT.coopStart(1);ok(B&&B.coop===7&&B.ally===null,'co-op boss started');
 let n=0;for(let i=0;i<2000;i++)if(allyTgt())n++;ok(n>850&&n<1150,'boss picks the partner about half the time ('+n+'/2000)');
 const hp=S.hp;allyHurt(80,'【重擊】',B.name);ok(S.hp===hp&&B.coopAway===1&&/打向了 阿明/.test(B.log[B.log.length-1]),'hit aimed at the partner costs no HP and is logged');
 ACT.coopSync('120|0');ok(B.coopPart===120&&!B.coopDead,'sync with partner alive');
 ACT.coopSync('150|1');ok(B.coopPart===150&&B.coopDead===1,'partner down flag read');
 n=0;for(let i=0;i<500;i++)if(allyTgt())n++;ok(n===0,'partner down: every attack targets you');
 ACT.coopSync('300');ok(B.coopPart===300,'old plain-number sync still works');
 return {passed:checks.length,checks}})()`);console.log(JSON.stringify(out));process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
