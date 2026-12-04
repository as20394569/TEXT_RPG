/* 3.0.4 每週誓約：立誓、規則生效（只在野外）、徽章、兌換、解除限制。用法：node tools/test_v304_vow.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('v','swordsman','m','vw1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;S.lv=8;S.ach=S.ach||{};for(const a of ACH)if(/^(lf_|ev_|gr_|vw_)/.test(a.id))S.ach[a.id]=1;
const V=vowNow37();ok(VOWS37.includes(V),'this week has a vow ('+V.n+')');MODAL={k:'guild'};ok(MV.guild().b.includes('每週誓約'),'guild shows the weekly vow');MODAL=null;
const hp0=stats().HP;TAB='adv';startRun(0);STORY=null;const e=mapSlots6(0,2).find(x=>x.k==='E');ACT.mapLoc6('2');if(ACT.fieldOk)ACT.fieldOk('0|2|'+e.s+'|961');ACT.mapFight6('0|2|'+e.s);const a0=B.atk,h0=B.max;B=null;RUN=null;
ACT.vow37('on');ok(S.vow37.on===1,'take the vow in town');TAB='adv';startRun(0);STORY=null;ACT.vow37('off');ok(S.vow37.on===1,'cannot drop the vow mid-run');ACT.mapLoc6('2');if(ACT.fieldOk)ACT.fieldOk('0|2|'+e.s+'|962');ACT.mapFight6('0|2|'+e.s);ok(B&&B.vow37,'vow applies to field fights');
if(V.k==='rage')ok(B.atk>=Math.round(a0*1.24),'狂暴: enemy attack +25%');if(V.k==='tough')ok(B.max>=Math.round(h0*1.39),'堅韌: enemy HP +40%');if(V.k==='frail')ok(stats().HP<=Math.round(hp0*.71),'孤注: own max HP -30%');
if(V.k==='nopot'){S.items.IT011=3;ok(useItem6('IT011',true)===false&&S.items.IT011===3,'禁藥: potions blocked in battle')}
const v0=S.items.VW37||0;B.hp=0;try{win()}catch(x){};ok((S.items.VW37||0)===v0+1&&S.vow37.n>=1,'elite kill gives 1 badge');B=null;RUN=null;
S.items.VW37=20;ACT.vowBuy37('m');ok(S.items.VW37===12&&S.items.MAP37>=1,'exchange badges for a treasure map');ACT.vow37('off');ok(S.vow37.on===0,'drop the vow in town');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
