/* 3.2.6 農場互動：害蟲／雜草／烏鴉事件與收成品質。用法：node tools/test_v326_farm.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('h','swordsman','m','fa1',Date.parse('2026-12-04T04:00:00Z'));AUTH.on=false;STORY=null;RUN=null;B=null;S.lv=20;S.gold=1e6;openM('farm37');
const F=farm37();ACT.farmPlant37('0');const p=F.p[0];ok(p,'planted');
let t0=p.t0,found=-1;for(let k=0;k<400&&found<0;k++){p.t0=t0+k;if(fevOf37(p,0)>=0)found=k}ok(found>=0,'an event appears for some planting time');
const h=plotTile37(p,0,CROP37[0]);ok(h.includes('farmCare37'),'tile shows the care button');ACT.farmCare37('0');ok(p.cr===1&&fevOf37(p,0)<0,'care counted, event cleared this window');
ACT.farmCare37('0');ok(p.cr===1,'cannot care twice in the same window');
ok(AUTH_TOWNECO.test('farmCare37'),'gate');
/* 品質：照顧 3 次的平均品質比沒照顧高 */
const avg=cr=>{let s=0;for(let k=0;k<200;k++){F.p[0]={c:0,t0:Date.now()-1e9,ms:1,out:CROP37[0].id||'ING01',cr};F.s=[70];farmHarvOne37(0);s+=F.lastQ[1]}return s/200};
const a0=avg(0),a3=avg(3);ok(a3>a0,'care raises harvest quality ('+a0.toFixed(2)+' → '+a3.toFixed(2)+')');
return checks})()`);console.log(JSON.stringify({passed:r.length,checks:r}));process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)});
