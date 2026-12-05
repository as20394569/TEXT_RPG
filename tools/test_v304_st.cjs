/* 3.0.4 鎮上故事補充：10 位 NPC × 2 段，可接、可完成、獎勵依地區。用法：node tools/test_v304_st.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('s','swordsman','m','st1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;S.ach=S.ach||{};for(const a of ACH)S.ach[a.id]=1;
const T=NST.filter(q=>/^tn\\d[ab]$/.test(q.id));ok(T.length===20,'20 new story steps');
ok(T.every(q=>q.req&&(q.req.type==='kill'?!!MOBS[q.req.mob]:!!ITEMS[q.req.item])),'every requirement points to a real monster or item');
ok(T.every(q=>!/undefined|「魔物」|取得東西|交出 東西/.test(JSON.stringify(q.a)+q.req.d)),'no missing names in text');
for(let i=1;i<10;i++)ok(T.find(q=>q.id==='tn'+i+'b').rw.gold>T.find(q=>q.id==='tn'+(i-1)+'b').rw.gold,'reward grows region '+i);
const q=NST.find(x=>x.id==='tn0a');ok(nstState(q)==='new','region 1 story available');ACT.nstStart('tn0a');{let i=0;while(STORY&&i++<5)ACT.storySkip()}ok(S.nst.tn0a&&!S.nst.tn0a.done,'accept story');
S.nst.tn0a.prog=1;const g0=S.gold;ACT.nstEnd('tn0a');{let i=0;while(STORY&&i++<5)ACT.storySkip()}ok(S.nst.tn0a.done&&S.gold===g0+400,'finish part 1 (kill elite) → 400 G');
const q2=NST.find(x=>x.id==='tn0b');ACT.nstStart('tn0b');{let i=0;while(STORY&&i++<5)ACT.storySkip()}S.items[q2.req.item]=1;const g1=S.gold;ACT.nstEnd('tn0b');{let i=0;while(STORY&&i++<5)ACT.storySkip()}ok(S.nst.tn0b.done&&S.gold===g1+800&&!S.items[q2.req.item],'finish part 2 (hand in a fish)');
ok(['盲眼洞魚','鐵甲鯰','書頁魚','虛空魚'].every(n=>T.some(q=>q.req.d.includes(n))),'fish match the story text');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
