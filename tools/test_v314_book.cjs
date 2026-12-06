/* 3.1.4 冒險手冊。用法：node tools/test_v314_book.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('b','swordsman','m','bk1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=20;
const R=bkRows37();ok(R.length===12&&R.every(r=>typeof r[2]==='number'&&r[3]>0),'12 progress rows, all numeric');const p0=bkPct37();ok(p0>=0&&p0<100,'percent '+p0);
TAB='town';render();let h=document.getElementById('main').innerHTML;ok(h.includes('冒險手冊')&&h.includes('data-v="book37"'),'town has handbook button');
ACT.fac('book37');drawModal();h=document.getElementById('modal').innerHTML;ok(h.includes('完成度')&&h.includes('今天可以做的事')&&h.includes('各項進度'),'handbook renders');
S.items.MAP37=2;ok(bkTodo37().some(x=>x[2]==='dig37'),'todo lists treasure maps');ok(bkTodo37().some(x=>x[2]==='inn')||bkTodo37().some(x=>x[2]==='farm37'),'todo lists daily systems');
S.lv=50;for(let i=0;i<10;i++)S.cleared[String(i)]=1;const p1=bkPct37();ok(p1>p0,'progress rises ('+p0+'→'+p1+')');ok(bkRows37()[0][2]===10,'main areas counted');
const g0=S.gold;ACT.bkRw37('0');ok(S.gold===g0+3000,'10% reward');ACT.bkRw37('0');ok(S.gold===g0+3000,'once');ACT.bkRw37('5');ok(S.gold===g0+3000,'100% locked');
for(const k of ['inn','farm37','dig37','pet37','guild','fish37']){ACT.bkGo37(k);ok(MODAL&&MODAL.k===k||STORY,'go '+k);STORY=null;MODAL=null}ACT.bkGo37('quest');ok(TAB==='quest'&&!MODAL,'go quest');
ok(AUTH_TOWNECO.test('bkRw37'),'server gate');
return {passed:checks.length}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
