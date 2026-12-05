/* 3.0.4 裝備跨度：神話效果落後 10 級暫停、神話不能升階。用法：node tools/test_v304_myth.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('m','swordsman','m','my1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=20;
const k=TYK[jobEq().main];const g=genGear(k,20,5);g.my=g.my||'MY01';bagAdd(g);S.eq.main=g.u;EFC=null;
ok(mythOn6().includes(g.my),'myth effect on at item Lv20 / char Lv20');
S.lv=25;EFC=null;ok(mythOn6().includes(g.my),'still on at char Lv25 (5 levels behind)');
S.lv=26;EFC=null;ok(!mythOn6().includes(g.my),'paused at char Lv26 (more than 5 behind)');
ok(!!g.my,'item keeps its myth id (nothing deleted)');
ok(!upOk37(g)&&upTo37(g)===0,'myth gear cannot be upgraded');
S.lv=26;const p1=gearPower(g);S.lv=20;const p0=gearPower(g);ok(p0-p1>=50,'power score drops when the effect is paused ('+p0+'→'+p1+')');
S.lv=26;const h=MV.gear(g.u).b;ok(h.includes('已暫停'),'gear window explains the pause');
const e=genGear(k,20,3);bagAdd(e);S.lv=30;ok(upOk37(e)&&upTo37(e)===25,'non-myth epic: upgrade capped at +5 (to Lv25)');
const nx=V6.NAMED3.find(x=>x.lv>=10&&x.lv<=20&&NMD37[x.id]);const n=genGear(nx.k,nx.lv,2,true);n.nm=nx.id;S.lv=nx.lv;const a=Object.keys(exSt37(n)).length;S.lv=nx.lv+6;ok(a>0&&Object.keys(exSt37(n)).length===0,'named exclusive stats pause after item Lv+5');
n.lv0=nx.lv;n.lv=nx.lv+5;ok(Object.keys(exSt37(n)).length===0,'upgrading does not extend the exclusive window');
MODAL={k:'smith'};SMTAB='up37';const hs=MV.smith().b;MODAL=null;ok(hs.includes('最多比原本等級高 5 級')&&!hs.includes('高 10 級'),'smith text matches the +5 cap');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
