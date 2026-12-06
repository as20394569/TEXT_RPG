/* 3.1.5 人物故事（貝絲、卡爾、老湯、瑪莎）。用法：node tools/test_v315_story.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();W.ARTF=require('fs').readdirSync(path.join(__dirname,'..','art')).map(f=>f.replace(/\.webp$/,''));const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('s','swordsman','m','st1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=30;S.main.ch=2;
const ids=['bpet1','bpet2','bpet3','karl1','karl2','karl3','joe1','joe2','joe3','mark1','mark2','mark3'];ok(ids.every(id=>NST.some(q=>q.id===id)),'12 new stories');
const Q=id=>NST.find(q=>q.id===id);ok(ids.every(id=>{const q=Q(id);return q.a.length>=4&&q.b.length>=4&&q.req.type==='fn'&&ART_OK(q.key)}),'each has dialogue, fn requirement, existing background art');
const fin=()=>{let g=0;while(STORY&&g++<60)stNext()};
ok(nstState(Q('bpet1'))==='new'&&nstState(Q('bpet2'))==='lock','chain: first open, next locked');
openM('pet37');drawModal();ok(document.getElementById('modal').innerHTML.includes('貝絲的故事'),'story banner in pet house');
nstStart('bpet1');fin();ok(nstState(Q('bpet1'))==='prog','accepted');ok(nstProg(Q('bpet1'))===0,'progress 0');
for(const id of PETS36.slice(0,3).map(p=>p.id))S.pets36=Object.assign(S.pets36||{},{[id]:{x:0}});ok(nstState(Q('bpet1'))==='ready','3 pets → ready');
const g0=S.gold;nstEnd('bpet1');fin();ok(nstState(Q('bpet1'))==='done'&&S.gold===g0+1200&&(S.items.PCN37||0)>=3,'reward given');ok(nstState(Q('bpet2'))==='new','next chapter unlocks');
nstStart('karl1');fin();S.relic37={};for(let i=0;i<5;i++){S.relic37[relicId37(0,i)]=1;S.relic37[relicId37(1,i)]=1}ok(nstState(Q('karl1'))==='ready','museum 10 → ready');nstEnd('karl1');fin();ok(nstState(Q('karl1'))==='done','karl1 done');
nstStart('mark1');fin();S.ck37={b:{0:1,1:1,2:1,3:1,4:1},cs:0};ok(nstState(Q('mark1'))==='ready','5 recipes → ready');openM('inn');ACT.inTab('kit');drawModal();ok(document.getElementById('modal').innerHTML.includes('瑪莎的故事'),'banner in kitchen');
nstStart('joe1');fin();ok(nstState(Q('joe1'))==='prog'&&nstProg(Q('joe1'))<30,'joe1 needs fish stars');
TAB='quest';QTAB='story';render();ok(document.getElementById('main').innerHTML.includes('會咬人的小傢伙'),'stories listed in quest tab');
ACT.nstReplay('bpet1');ok(STORY&&STORY.replay,'replay works');fin();
return {passed:checks.length}})()`.replace('ART_OK(q.key)','ARTF.includes(q.key)'));console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
