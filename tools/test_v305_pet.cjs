/* 3.0.5 寵物養成：個體、技能、對戰、訓練家塔、繁殖。用法：node tools/test_v305_pet.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('p','swordsman','m','pet1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=30;S.gold=1e6;
const ids=PETS36.filter(p=>p.race==='beast').slice(0,3).map(p=>p.id);for(const id of ids)S.pets36=Object.assign(S.pets36||{},{[id]:{x:0}});
const g1=pg37(ids[0]),g2=pg37(ids[0]);ok(JSON.stringify(g1)===JSON.stringify(g2)&&g1.p.length===4&&g1.p.every(v=>v>=0&&v<=15),'genes are deterministic (no randomness on screen)');
ok(!S.pets36[ids[0]].g,'viewing does not write genes into the save');
ok(PNAT37.length===12&&Object.keys(PSK37).length===88,'12 natures, 88 skills (8 per race)');
ok(pAdv37('beast','plant')===1.5&&pAdv37('plant','beast')===.7&&pAdv37('beast','dragon')===.7&&pAdv37('beast','slime')===1.5,'race ring: strong vs next two, weak vs previous two');
ok(petLv37(569)===19&&petLv37(570)===20&&petLv37(630)===21&&petLv37(1e6)===50&&petLv36(1e6)===20,'level curve: 30/level to 20, 60/level to 50; passive level still capped at 20');
S.pets36[ids[0]].x=petLvX=570+60*10;const b=pBlock37(ids[0]);ok(b.L===30&&b.st.every(v=>v>0)&&b.k.length===4,'Lv30 pet has stats and 4 equipped skills');
S.pet36=ids[0];EFC=null;const s30=stats();S.pets36[ids[0]].x=570;EFC=null;const s20=stats();ok(s30.ATK===s20.ATK,'main-game passive is the same at Lv20 and Lv30 (no balance change)');S.pets36[ids[0]].x=570+600;
openM('pet37');ACT.pp37Tab('pets');ACT.pp37Sel(ids[0]);drawModal();const av=pskAvail37(ids[0],pg37(ids[0]),S.pets36[ids[0]].x);const off=av.find(k=>!b.k.includes(k));
ACT.pp37Sk(ids[0]+'|'+b.k[0]);ok(pskEq37(ids[0],pg37(ids[0]),S.pets36[ids[0]].x).length===3&&S.pets36[ids[0]].g,'unequip a skill (genes now saved)');
ACT.pp37Sk(ids[0]+'|'+off);ok(pskEq37(ids[0],pg37(ids[0]),S.pets36[ids[0]].x).includes(off),'equip another learned skill');
S.items.PB37=1;ACT.pp37Book(ids[0]);ok((S.pets36[ids[0]].g.ex||[]).length===1&&PSK37[S.pets36[ids[0]].g.ex[0]].race!=='beast'&&!S.items.PB37,'skill book teaches a skill of another race');
/* 隊伍與訓練家塔 */
ACT.pp37Tab('team');drawModal();for(const id of ids){S.pets36[id].x=570+60*15;ACT.pp37Team(id)}ok(S.pt37.length===3,'team of 3');
ACT.pp37Tab('tower');drawModal();ACT.pb37Go('tw');ok(S.pb37&&S.pb37.kind==='tw'&&S.pb37.f===1&&PTAB37==='battle','start tower floor 1');
let guard=0;while(S.pb37&&!S.pb37.end&&guard++<80){drawModal();const me=S.pb37.a[S.pb37.ai];const k=me.k.map(k=>PSK37[k]).filter(s=>!['h','b','s'].includes(s.t)).sort((x,y)=>y.p-x.p)[0]||PSK37[me.k[0]];ACT.pb37Mv(k.id)}
ok(S.pb37.end===1,'Lv35 team beats floor 1 ('+S.pb37.turn+' turns)');ok(S.ptw37===1&&/勝利/.test(S.pb37.rw),'floor 1 cleared, reward text');const g0=S.gold;ACT.pb37Quit();ok(!S.pb37,'leave the battle');
/* 打到第 3 層拿技能書 */
for(let f=2;f<=3;f++){ACT.pb37Go('tw');let n=0;while(S.pb37&&!S.pb37.end&&n++<80){drawModal();const me=S.pb37.a[S.pb37.ai];const k=me.k.map(k=>PSK37[k]).filter(s=>!['h','b','s'].includes(s.t)).sort((x,y)=>y.p-x.p)[0]||PSK37[me.k[0]];ACT.pb37Mv(k.id)}ACT.pb37Quit()}
ok(S.ptw37===3&&S.items.PB37===1,'floor 3 gives a skill book');
/* 練習賽每天 5 場 */
for(let i=0;i<5;i++){ACT.pb37Go('pr');ACT.pb37Quit()}const t0=S.pd37.n;ACT.pb37Go('pr');ok(t0===5&&!S.pb37,'practice limited to 5 per day');
/* 對戰引擎：中毒、暈眩、護盾 */
{const U=(race,k)=>pbUnit37({id:'x',race,n:race,L:20,g:{p:[8,8,8,8],n:0,sh:0},st:[500,100,80,60],k:[k]});const a=U('insect','insect1'),d=U('beast','beast0');let lg=[];Math.random=()=>0.01;pbAct37(null,a,d,PSK37.insect1,lg);ok(d.ps===3,'poison skill poisons');pbTick37(d,lg);ok(d.hp<500-1&&d.ps===2,'poison ticks 6%');
 const s=U('slime','slime2');pbAct37(null,s,s,PSK37.slime2,lg);ok(s.shd===150,'shield 30% HP');Math.random=AUTH.rand||Math.random}
/* 繁殖 */
let T=Date.parse('2026-12-04T05:00:00Z');authEconomyNow=()=>T;ACT.pp37Tab('breed');drawModal();ACT.pbr37Pick(ids[0]);ACT.pbr37Pick(ids[1]);drawModal();const gb=S.gold;ACT.pbr37Go();
ok(S.pbr37&&S.pbr37.egg&&S.gold<gb,'breed two Lv.10+ beasts for gold');ok(S.pbr37.egg.g.gen===1&&S.pbr37.egg.g.p.every(v=>v>=0&&v<=15),'child genes: generation 1, potentials in range');
drawModal();ACT.pbr37Hatch();ok(S.pbr37.egg,'cannot hatch before 6 hours');T+=6*3600e3+1;drawModal();ACT.pbr37Hatch();ok(!S.pbr37.egg&&S.pbox37.length===1&&S.pbr37n===1,'hatch after 6 hours → goes to the pet house');
ACT.pbr37Pick(ids[0]);ACT.pbr37Pick(ids[2]);drawModal();ok(/休息/.test(pbrOk37(pRef37(ids[0]),pRef37(ids[2]))),'parents rest 20 hours');
const other=PETS36.find(p=>p.race!=='beast').id;S.pets36[other]={x:600};ok(/同一個種族/.test(pbrOk37(pRef37(ids[2]),pRef37(other))),'must be the same race');
ACT.pp37Tab('pets');drawModal();const bx=S.pbox37[0];ACT.pp37Main(0);ok(S.pets36[bx.id].g===bx.g&&S.pbox37.length===1,'set a pet-house pet as main (old main goes to the house)');
ACT.pp37Rel(0);ok(S.pbox37.length===0&&S.items.PCN37>=1,'release gives pet snacks');
S.items.PEG37=1;drawModal();ACT.pp37Egg();ok(!S.items.PEG37,'mystery egg hatches');
/* 主線被動、餵食超過 Lv.20 */
S.pet36=ids[0];S.pets36[ids[0]].fd=null;S.items.FS01=5;const x0=S.pets36[ids[0]].x;MODAL=null;TAB='bag';render();ACT.petFeed37('f');ok(S.pets36[ids[0]].x>x0,'feeding still works past Lv.20');
{const lo=PETS36.find(p=>!S.pets36[p.id]).id;S.pets36[lo]={x:0};S.pet36=lo;S.items.FS01=3;render();ACT.petFeed37('f');ok(S.pets36[lo].x>0,'feeding a low-level pet works (load order)')}
ok(AUTH_TOWNECO.test('pb37Mv')&&AUTH_TOWNECO.test('pbr37Go')&&AUTH_TOWNECO.test('pp37Book'),'server gate covers pet actions');
openM('pet37');for(const t of ['pets','team','tower','breed','help']){ACT.pp37Tab(t);drawModal();ok(document.getElementById('modal').innerHTML.includes('寵物小屋'),'tab '+t+' renders')}
MODAL=null;TAB='town';render();ok(document.getElementById('app').innerHTML.includes('data-v="pet37"'),'town shows 寵物小屋');
ok(['pt_10','pt_20','pt_30','pt_br1','pt_sh','pt_l50'].every(id=>ACH.find(a=>a.id===id)),'6 pet achievements');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
