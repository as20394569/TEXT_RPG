/* 3.0.8 挖寶探勘。用法：node tools/test_v308_dig.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('d','swordsman','m','dig1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=30;S.gold=1e6;S.items.MAP37=10;S.cleared={'0':1,'1':1};
openM('dig37');ACT.dgTab37('dig');drawModal();ACT.digStart37(0);const D=S.dig37;ok(D&&D.L===1&&D.sh===5&&D.rn!=null&&D.rn!==D.t&&!D.tr.includes(D.rn),'layer 1: same 5 shovels, plus a rune stone');
drawModal();ok(document.getElementById('modal').innerHTML.includes('🗿')&&document.getElementById('modal').querySelectorAll('.dg32 button.c').length===25,'dig board renders with tiles');
ACT.dig37(D.rn);ok(/石碑/.test(D.rnT)&&D.sh===4,'rune tells the row or column of the treasure');
const sh0=D.sh;ACT.dig37(D.t);ok(D.done===1&&D.res.length>0,'find the chest');drawModal();ok(document.getElementById('modal').innerHTML.includes('digDeep37'),'offer to dig deeper');
ACT.digDeep37();const D2=S.dig37;ok(D2.L===2&&D2.sh===sh0-1+1&&D2.tr.length>6,'layer 2: shovels carried down (+1), more traps');
drawModal();ACT.dig37(D2.t);drawModal();ACT.digDeep37();const D3=S.dig37;ok(D3.L===3&&D3.tr.length>D2.tr.length-1,'layer 3');
Math.random=()=>0.01;drawModal();const g0=S.gold;ACT.dig37(D3.t);ok(S.gold>g0&&(S.relic37||{}).LG370&&S.dig37d===3,'layer 3 chest can give the legendary relic');Math.random=AUTH.rand||Math.random;
ok(ACH.find(a=>a.id==='dg_lg1').c()&&ACH.find(a=>a.id==='dg_deep').c(),'legendary + deep achievements');ACT.digEnd37();ok(!S.dig37,'finish');
/* 工具 */
ACT.dgTab37('tool');for(let i=1;i<=5;i++)S.items[relicId37(0,i-1)]=2;drawModal();ACT.digTool37('s');ok(dTools37().s===1,'upgrade shovel with relic duplicates');ACT.digTool37('d');ACT.digTool37('g');
ACT.dgTab37('dig');drawModal();ACT.digStart37(1);const E=S.dig37;ok(E.sh===6&&E.hint.length===1&&digDist37(E.hint[0],E.t)<=2&&E.gl===1,'tools: +1 shovel, detector hint within 2 steps, gloves');
const tr=E.tr[0],s1=E.sh;ACT.dig37(tr);ok(E.sh===s1-1&&E.gl===0,'gloves block the first trap (only the normal shovel used)');S.dig37.done=2;ACT.digEnd37();
/* 博物館 */
S.relic37={};for(let a=0;a<2;a++)for(let i=0;i<5;i++)S.relic37[relicId37(a,i)]=1;ok(musN37()===10,'museum counts relics');ACT.dgTab37('mus');drawModal();const g1=S.gold;ACT.musRw37(0);ok(S.gold===g1+2500,'museum reward at 10 (3.2.22 halved)');
for(const t of ['dig','tool','mus']){ACT.dgTab37(t);drawModal();ok(document.getElementById('modal').innerHTML.includes('古董商'),'tab '+t+' renders')}
ok(AUTH_TOWNECO.test('digDeep37')&&AUTH_TOWNECO.test('digTool37'),'server gate covers dig actions');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
