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
 B=null;RUN=null;S.cleared={};S.lv=10;
 const TL=coopTgtL6(0);ok(TL.length>=10&&TL.some(x=>/^精英/.test(x.n))&&TL.some(x=>/^稀有/.test(x.n))&&TL.some(x=>/^首領/.test(x.n)),'target list: elites, rares and map bosses ('+TL.length+')');
 const te=TL.find(x=>/^精英/.test(x.n));const X=coopTgt6(0,te.t);COOP6={room:8,area:0,tgt:te.t,max:0,n:'阿明',host:true};ok(coopOk6(COOP6),'room with target accepted');
 ACT.coopStart(0);ok(B&&B.coop===8&&B.id===X.id&&B.kind==='elite'&&B.el36===1,'co-op elite started from the map slot');
 const solo=B.max/COOPMUL6;ok(B.max>0&&B.hp===B.max,'shared HP set ('+B.max+')');
 B=null;RUN=null;COOP6={room:9,area:0,tgt:'9|99',max:0,n:'阿明',host:true};ACT.coopStart(0);ok(!B&&!RUN,'bad target: cannot start');
 COOP6={room:9,area:0,tgt:'0|0',max:0,n:'阿明',host:true};ACT.coopStart(0);ok(!B,'normal monster slot is not a co-op target');
 B=null;RUN=null;COOP6={room:10,area:0,tgt:te.t,max:0,n:'阿明',host:true};ACT.coopStart(0);const bid=B.id,bmx=B.max;
 const ad=mkFoe('zwaaa','');ad.summon7=1;B.adds=[ad];swapFoe(0);ok(B.id!==bid&&coopBoss6().id===bid,'summon picked as main target: boss found in adds');
 ok(coopView6().max===bmx,'co-op view still reports the boss');
 ACT.coopSync('100|0');ok(B.id===bid&&B.hp===bmx-100,'partner damage goes to the boss (swapped back), not the summon');
 const ai=B.adds.findIndex(f=>f.id!==bid);swapFoe(ai);B.hp=0;const L0=B.log.length;spoil();ok(!B.log.slice(L0).some(x=>/不到首領/.test(x)),'summon dying does not trigger the boss reward-share check');
 return {passed:checks.length,checks}})()`);console.log(JSON.stringify(out));process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
