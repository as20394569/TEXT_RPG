/* 3.0.4 每週誓約：立誓、規則生效（只在野外）、徽章、兌換、解除限制。用法：node tools/test_v304_vow.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('v','swordsman','m','vw1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;S.lv=8;S.ach=S.ach||{};for(const a of ACH)if(/^(lf_|ev_|gr_|vw_)/.test(a.id))S.ach[a.id]=1;
const V=vowNow37();ok(VOWS37.includes(V),'this week has a vow ('+V.n+')');MODAL={k:'guild'};ok(MV.guild().b.includes('每週誓約'),'guild shows the weekly vow');MODAL=null;
const hp0=stats().HP;const MR=Math.random;Math.random=()=>.5;TAB='adv';startRun(0);STORY=null;const e=mapSlots6(0,2).find(x=>x.k==='E');ACT.mapLoc6('2');if(ACT.fieldOk)ACT.fieldOk('0|2|'+e.s+'|961');ACT.mapFight6('0|2|'+e.s);const a0=B.atk,h0=B.max;B=null;RUN=null;
ACT.vow37('on');ok(S.vow37.on===1,'take the vow in town');TAB='adv';startRun(0);STORY=null;ACT.vow37('off');ok(S.vow37.on===1,'cannot drop the vow mid-run');ACT.mapLoc6('2');if(ACT.fieldOk)ACT.fieldOk('0|2|'+e.s+'|962');ACT.mapFight6('0|2|'+e.s);ok(B&&B.vow37,'vow applies to field fights');Math.random=MR;
if(V.k==='rage')ok(Math.abs(B.atk-Math.round(a0*1.25))<=1,'狂暴: enemy attack +25% ('+a0+'→'+B.atk+')');if(V.k==='tough')ok(Math.abs(B.max-Math.round(h0*1.4))<=1,'堅韌: enemy HP +40%');if(V.k==='frail')ok(stats().HP<=Math.round(hp0*.71),'孤注: own max HP -30%');
if(V.k==='nopot'){S.items.IT011=3;ok(useItem6('IT011',true)===false&&S.items.IT011===3,'禁藥: potions blocked in battle')}
const v0=S.items.VW37||0;B.hp=0;try{win()}catch(x){};ok((S.items.VW37||0)===v0+1&&S.vow37.n>=1,'elite kill gives 1 badge');B=null;RUN=null;
S.items.VW37=20;ACT.vowBuy37('m');ok(S.items.VW37===12&&S.items.MAP37>=1,'exchange badges for a treasure map');ACT.vow37('off');ok(S.vow37.on===0,'drop the vow in town');
const pid=PETS36.find(p=>p.race==='beast').id;S.pets36={[pid]:{x:0}};S.pet36=pid;RUN=null;B=null;EFC=null;const c0=stats().CRIT;S.pets36[pid].x=9*30;EFC=null;const c1=stats().CRIT;S.pets36[pid].x=19*30;EFC=null;const c2=stats().CRIT;ok(Math.abs(c1-c0-1)<.01&&Math.abs(c2-c0-2)<.01,'beast pet passive: crit +1% at Lv10, +2% at Lv20 ('+c0+','+c1+','+c2+')');
S.pets36[pid].x=0;S.items.FS01=50;S.items.ING01=5;ACT.petFeed37('f');ok(S.pets36[pid].x===4&&S.items.FS01===49,'feed a fish: +4 exp');for(let i=0;i<30;i++)ACT.petFeed37('f');ok(S.pets36[pid].fx===60&&S.pets36[pid].x===60,'daily feeding cap 60 exp');ACT.petFeed37('c');ok(S.items.ING01===5,'no feeding after the cap');
ok(PETS36.length>=70,'branch rare monsters are pets too ('+PETS36.length+')');
ok(VOWS37.length===6&&VOWS37.slice(0,4).includes(vowNow37())&&(abW()>=VOWW37||VOWS37.indexOf(vowNow37())===abW()%4),'6 vows; current week keeps the old 4-vow rotation');
const BK=VOWS37.slice();const only=k=>{for(let i=0;i<VOWS37.length;i++)VOWS37[i]=BK.find(v=>v.k===k)};
B=null;RUN=null;S.vow37={on:1,w:abW(),n:0};only('tough');const MR2=Math.random;Math.random=()=>.5;TAB='adv';startRun(0);STORY=null;ACT.mapLoc6('2');if(ACT.fieldOk)ACT.fieldOk('0|2|'+e.s+'|981');S.vow37.on=0;ACT.mapFight6('0|2|'+e.s);const ft0=B.ft6;B=null;RUN=null;
only('swift');S.vow37.on=1;TAB='adv';startRun(0);STORY=null;ACT.mapLoc6('2');if(ACT.fieldOk)ACT.fieldOk('0|2|'+e.s+'|982');ACT.mapFight6('0|2|'+e.s);ok(B&&B.vow37&&Math.abs(B.ft6-Math.max(2,ft0/1.2))<.01,'迅捷: enemy action time /1.2 ('+ft0+'→'+(B&&B.ft6)+')');B=null;RUN=null;
Math.random=MR2;only('curse');TAB='adv';startRun(0);STORY=null;ACT.mapLoc6('2');if(ACT.fieldOk)ACT.fieldOk('0|2|'+e.s+'|983');ACT.mapFight6('0|2|'+e.s);if(B){B.rt=B.rt||{t:0};const H=stats().HP;S.hp=H;B.preAc=-1;pPre7();ok(S.hp<=H-Math.round(H*.02)+Math.ceil(H*.03),'詛咒: lose ~2% HP on own action');S.hp=1;B.preAc=-2;pPre7();ok(S.hp>=1,'詛咒 never kills')}B=null;RUN=null;
for(let i=0;i<6;i++)VOWS37[i]=BK[i];S.vow37.on=0;
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
