/* 3.0.6 釣魚加深。用法：node tools/test_v306_fish.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const fHookT=()=>{let g=0;while(S.fx37&&S.fx37.ph==='wait'&&g++<10)ACT.fishWait37();if(S.fx37&&S.fx37.ph==='bite')ACT.fishHook37()};const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('f','swordsman','m','fsh1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=40;S.gold=1e6;S.cleared={'0':1,'1':1,'2':1};
let T=Date.parse('2026-12-06T00:30:00Z');authEconomyNow=()=>T;/* 台灣 08:30 清晨 */
ok(fSlot37()===0,'08:30 Taiwan is 清晨');T=Date.parse('2026-12-06T12:00:00Z');ok(fSlot37()===3,'20:00 is 夜晚');ok(fWea37(0)===fWea37(0)&&[0,1,2].includes(fWea37(0)),'weather is fixed per day and water');
const P=fProf37(0,4);ok(P.tm>=0&&P.wx>=0,'legendary fish has a time and weather preference');
const cnt=(a,bt,n)=>{fSt37().cur=bt;const c=[0,0,0,0,0,0];for(let i=0;i<n;i++)c[fishPick37(a)]++;return c};
const set=(tm,wx)=>{for(let d=0;d<40;d++){for(const h of [1,4,10,13]){const t=Date.parse('2026-12-01T00:00:00Z')+d*864e5+h*3600e3;authEconomyNow=()=>t;if(fSlot37()===tm&&fWea37(0)===wx)return t}}return 0};
const tGood=set(P.tm,P.wx),tBad=set((P.tm+2)%4,(P.wx+1)%3);ok(tGood&&tBad,'found matching / non-matching times');
authEconomyNow=()=>tGood;const g1=cnt(0,'BAIT37',4000);authEconomyNow=()=>tBad;const b1=cnt(0,'BAIT37',4000);ok(g1[4]>b1[4]*3,'legendary is much more common in its time and weather ('+g1[4]+' vs '+b1[4]+')');
authEconomyNow=()=>tGood;const s1=cnt(0,'BT337',4000);ok(s1[4]>g1[4]*2,'星光餌 triples legendary');ok(s1[5]===0,'no lord before mastery 5');
fSt37().m[0]=80;const s2=cnt(0,'BT337',4000);ok(s2[5]>0,'lord can appear with 星光餌 at mastery 5 ('+s2[5]+')');ok(cnt(0,'BAIT37',3000)[5]===0,'no lord with normal bait');
const sp=cnt(0,'BT137',12000),nn=cnt(0,'BAIT37',12000);ok(sp[2]+sp[3]>(nn[2]+nn[3])*1.12,'亮片 boosts rare fish ('+(sp[2]+sp[3])+' vs '+(nn[2]+nn[3])+')');
/* 釣具 */
S.items[fishId37(0,0)]=10;S.items[fishId37(1,0)]=10;openM('fish37');ACT.fTab37('gear');drawModal();const g0=S.gold;ACT.fGear37('r');ok(fSt37().g.r===1&&S.gold===g0-500&&S.items[fishId37(0,0)]+S.items[fishId37(1,0)]===16,'rod upgrade costs gold and common fish');
ACT.fGear37('l');ACT.fGear37('w');ok(fSt37().g.l===1&&fSt37().g.w===1,'line and reel upgraded');
/* 收線、抖竿 */
ACT.fTab37('fish');S.fw37=0;fSt37().b='BAIT37';S.items.BAIT37=30;drawModal();Math.random=()=>0.99;ACT.fishCast37();fHookT();const f=S.fx37;ok(f&&f.cap===110,'line raises the break threshold to 110');
f.warn=false;const h0=f.hp,t0=f.t;Math.random=()=>0.5;ACT.fishJerk37();ok(S.fx37&&h0-S.fx37.hp>=40&&S.fx37.t-t0<f.pow,'jerk while calm: big damage, small tension');
const F=S.fx37;F.warn=true;const t1=F.t;ACT.fishJerk37();ok(!S.fx37||S.fx37.t-t1>F.pow*3,'jerk while it struggles: tension spikes');S.fx37=null;Math.random=AUTH.rand||Math.random;
/* 熟練度＋水域之主 */
const m0=fSt37().m[1]||0;S.fw37=1;S.items.BAIT37=5;fSt37().b='BAIT37';drawModal();ACT.fishCast37();fHookT();S.fx37.hp=1;S.fx37.warn=false;ACT.fishReel37();ok((fSt37().m[1]||0)>m0,'catch raises water mastery');
S.fw37=0;S.items.BT337=3;fSt37().b='BT337';drawModal();let tries=0;while(tries++<200){ACT.fishCast37();if(S.fx37&&S.fx37.lord){fHookT();break}S.fx37=null;S.items.BT337=3}
ok(S.fx37&&S.fx37.lord&&S.fx37.tl===18,'lord fish fight (18 turns)');const gg=S.gold;S.fx37.hp=1;S.fx37.warn=false;ACT.fishReel37();ok(!S.fx37&&(fSt37().c[fishId37(0,5)]||{}).n===1&&S.gold>=gg+3000,'catch the lord: record, gold, gem');
ok(ACH.find(a=>a.id==='fs_lord1').c(),'lord achievement');
/* 星等 */
const st=fSt37();for(let a=0;a<3;a++)for(let i=0;i<5;i++)st.c[fishId37(a,i)]={n:1,max:Math.round(fBase37(a,i)*1.3)};ok(fStars37(st)>=45,'stars: catch + size tiers ('+fStars37(st)+')');
ACT.fTab37('dex');drawModal();const g2=S.gold;ACT.fStarRw37(0);ok(S.gold===g2+1500&&st.sr[0],'claim 30-star reward (3.2.22 halved)');ACT.fStarRw37(0);ok(S.gold===g2+1500,'only once');
/* 魚餌 */
ACT.fTab37('gear');drawModal();lifeGain6('f',99999);drawModal();ACT.fBaitBuy37('BT137');ok(S.items.BT137===5,'buy 亮片 ×5');S.items[fishId37(0,3)]=1;ACT.fBaitMk37();ok(S.items.BT337>=3,'make 星光餌 from a precious fish');
for(const t of ['fish','gear','dex']){ACT.fTab37(t);drawModal();ok(document.getElementById('modal').innerHTML.includes('湖畔')||document.getElementById('modal').innerHTML.includes('釣'),'tab '+t+' renders')}
ok(AUTH_TOWNECO.test('fishJerk37')&&AUTH_TOWNECO.test('fGear37'),'server gate covers new fishing actions');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
