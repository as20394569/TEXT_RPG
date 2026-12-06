/* 3.1.2 勢力遠征。用法：node tools/test_v312_exp.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('e','swordsman','m','exp1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=30;
const ids=PETS36.slice(0,4).map(p=>p.id);for(const id of ids)S.pets36=Object.assign(S.pets36||{},{[id]:{x:900}});S.pt37=ids.slice(0,3);
const O=xpList37();ok(O.L.length===4&&O.L.every(m=>FAC36.some(f=>f.id===m.f)&&m.rc.length===2&&m.rc[0]!==m.rc[1]),'4 missions a day, valid factions/races');ok(JSON.stringify(xpList37())===JSON.stringify(O),'missions deterministic');
TAB='quest';QTAB='board';render();let h=document.getElementById('main').innerHTML;ok(h.includes('勢力遠征')&&h.includes('今天的遠征單'),'panel on quest board');
ACT.exPick37('m0');ACT.exPick37(ids[0]);ACT.exPick37(ids[1]);ok(EXSEL37.length===2,'pick pets');render();h=document.getElementById('main').innerHTML;ok(h.includes('預估成功率')&&h.includes('出發'),'team picker renders');
const m=O.L[0],rate=xpRate37(m,[ids[0],ids[1]]);ok(rate>=30&&rate<=100,'rate in range '+rate);ACT.exGo37();const X=xpSt37();ok(X.run.length===1&&X.done.includes(0),'expedition starts');ok(!S.pt37.includes(ids[0])&&!S.pt37.includes(ids[1]),'busy pets leave battle team');
ACT.pp37Team(ids[0]);ok(!S.pt37.includes(ids[0]),'busy pet cannot join team');ACT.exPick37('m0');ACT.exPick37(ids[2]);ACT.exGo37();ok(X.run.length===1,'same mission once a day');
const t0=S.tok37&&S.tok37[m.f]||0;ACT.exTake37('0');ok(X.run.length===1,'cannot report before time');X.run[0].t0-=X.run[0].ms+1;const x0=S.pets36[ids[0]].x;ACT.exTake37('0');
ok(X.run.length===0&&(S.tok37[m.f]||0)>t0&&S.pets36[ids[0]].x>x0&&X.last,'report gives tokens, rep, pet exp');
for(let j=1;j<4;j++){ACT.exPick37('m'+j);ACT.exPick37(ids[j]);ACT.exGo37()}ok(X.run.length===3,'3 expeditions at once');render();ok(document.getElementById('main').innerHTML.includes('進行中 3／3'),'running list renders');
ok(AUTH_TOWNECO.test('exGo37')&&AUTH_TOWNECO.test('exTake37'),'server gate');
return {passed:checks.length}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
