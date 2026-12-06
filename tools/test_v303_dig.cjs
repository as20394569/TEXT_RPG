/* 3.0.3 挖寶：入口、藏寶圖消耗、步數提示、陷阱、寶箱、安慰獎、遺物收集、每日。用法：node tools/test_v303_dig.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('d','swordsman','m','dg1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;S.intro37={fish37:1,farm37:1,dig37:1};RUN=null;B=null;MODAL=null;TAB='town';S.lv=10;render();
ok(document.getElementById('app').innerHTML.includes('data-v="dig37"'),'town shows the 古董商 facility');
ACT.digStart37('0');ok(!S.dig37,'no map → cannot dig');S.items.MAP37=60;ACT.digStart37('1');ok(!S.dig37,'unvisited region refused');
ACT.digStart37('0');const D=S.dig37;ok(D&&S.items.MAP37===59&&D.sh===5&&D.tr.length===6&&!D.tr.includes(D.t),'start: map used, 5 shovels, 1 chest + 6 traps');
const e=[...Array(25).keys()].find(i=>i!==D.t&&!D.tr.includes(i)&&i!==D.rn);ACT.dig37(String(e));ok(D.dug[e]===digBand37(digDist37(e,D.t))&&D.sh===4,'empty cell shows how far the chest is');
const tr=D.tr[0];ACT.dig37(String(tr));ok(D.dug[tr]==='X'&&D.sh===2,'trap costs an extra shovel');ACT.dig37(String(e));ok(D.sh===2,'same cell cannot be dug twice');
const g0=S.gold;ACT.dig37(String(D.t));ok(D.done===1&&S.gold>g0&&D.res.length>=2,'chest found → rewards ('+D.res.join('、')+')');ACT.dig37('0');ok(D.sh===1,'no digging after the end');ACT.digEnd37();ok(!S.dig37,'close the dig');
let found=0,cons=0,n=40;for(let k=0;k<n;k++){ACT.digStart37('0');const X=S.dig37;let g=0;while(!X.done&&g++<20){const c=[...Array(25).keys()].filter(i=>X.dug[i]==null);let best=c[0],bs=-1;for(const i of c){let fit=true;for(const k2 in X.dug){const v=X.dug[k2];if(typeof v==='number'&&digBand37(digDist37(+k2,i))!==v)fit=false}if(fit){best=i;break}}ACT.dig37(String(best))}if(X.done===1)found++;else cons++;ACT.digEnd37()}
ok(found/n>=.4&&found/n<=.92,'deduction finds the chest most of the time ('+found+'/'+n+')');
let rs=0;const blind=()=>{ACT.digStart37('0');const X=S.dig37;let i=0;while(!X.done&&i<25){ACT.dig37(String(i));i++}const f=X.done===1;ACT.digEnd37();return f};for(let k=0;k<15;k++)if(blind())rs++;ok(rs<found*15/n+3,'digging in order is worse than deduction ('+rs+'/15)');
S.relic37={};for(let i=0;i<5;i++)S.relic37[relicId37(0,i)]=1;const g1=S.gold;ACT.relicRw37('0');ok(S.relicRw37[0]&&S.gold>=g1+1000,'relic collection reward');
checkDaily();ok(DAILY.some(d=>d.k==='dig')&&S.daily.dig>=1,'digs count toward the daily');MODAL={k:'dig37'};ok(MV.dig37().b.includes('古代遺物'),'modal lists relics');MODAL=null;
const ids=['lf_fish1','lf_farm1','lf_dig1','ev_mist1','gr_up1','lf_relic1'];ok(ids.every(id=>ACH.some(a=>a.id===id)),'new achievements registered');
S.ach=S.ach||{};delete S.ach.lf_dig1;checkAch();ok(S.ach.lf_dig1&&S.ach.lf_relic1,'digging and relic achievements unlock');
S.fish37={c:{FS01:{n:1,max:10}},rw:{}};delete S.ach.lf_fish1;checkAch();ok(S.ach.lf_fish1,'first fish achievement');ok(!S.ach.lf_fishL,'legendary title not yet');S.fish37.c.FS05={n:1,max:40};checkAch();ok(S.ach.lf_fishL,'legendary fish title');
MODAL=null;STORY=null;S.intro37={};ACT.fac('dig37');ok(STORY&&!(MODAL&&MODAL.k==='dig37'),'first visit plays the 古董商 intro');let ni=0;while(STORY&&ni++<20)ACT.storyNext();ok(MODAL&&MODAL.k==='dig37'&&S.intro37.dig37,'after the intro the shop opens');closeM();ACT.fac('dig37');ok(!STORY&&MODAL&&MODAL.k==='dig37','intro plays only once');MODAL=null;
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
