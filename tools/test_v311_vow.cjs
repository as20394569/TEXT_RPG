/* 3.1.1 誓約深化：副誓、徽章加倍、誓約之路、精通、畫面。用法：node tools/test_v311_vow.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('v','swordsman','m','vw2',Date.parse('2026-12-04T04:00:00Z'));STORY=null;S.lv=8;S.ach=S.ach||{};for(const a of ACH)if(/^(lf_|ev_|gr_|vw_)/.test(a.id))S.ach[a.id]=1;
const V=vowNow37(),other=VOWS37.find(v=>v.k!==V.k&&v.k==='tough')||VOWS37.find(v=>v.k!==V.k&&v.k==='rage')||VOWS37.find(v=>v.k!==V.k);
openM('guild');drawModal();let h=document.getElementById('modal').innerHTML;ok(h.includes('在卷軸上立誓')&&h.includes('誓約之路')&&h.includes('誓約精通')&&h.includes('副誓'),'guild shows scroll, side vow, road, mastery');
ok((h.match(/每週誓約/g)||[]).length===1,'old vow block replaced, not duplicated');
ACT.vowSide37(V.k);ok(!vSide37(),'side vow cannot repeat the main vow');ACT.vowSide37(other.k);ok(vSide37()===other.k,'pick side vow '+other.n);
ACT.vow37('on');const MR=Math.random;Math.random=()=>.5;TAB='adv';startRun(0);STORY=null;ACT.vowSide37('x');ok(vSide37()===other.k,'cannot change side vow mid-run');
const e=mapSlots6(0,2).find(x=>x.k==='E');ACT.mapLoc6('2');if(ACT.fieldOk)ACT.fieldOk('0|2|'+e.s+'|971');ACT.mapFight6('0|2|'+e.s);ok(B&&B.vow37&&B.vow37s,'side vow applies in field fight');
const v0=S.items.VW37||0;B.hp=0;try{win()}catch(x){};ok((S.items.VW37||0)===v0+2&&S.vow37.n===2,'side vow doubles badges (elite 1→2)');ok(S.vowM37[V.k]===1&&S.vowM37[other.k]===1,'mastery counted for both vows');B=null;RUN=null;Math.random=MR;
S.vow37.n=30;const m0=S.items.MAP37||0,g0=S.gold;ACT.vowRoad37(0);ACT.vowRoad37(1);ACT.vowRoad37(2);ACT.vowRoad37(3);ok((S.items.MAP37||0)===m0+1&&S.gold===g0+3000&&vRoad37().c.length===3,'road rewards up to 30, not 50');ACT.vowRoad37(0);ok(vRoad37().c.length===3,'road reward once');
VOWS37.forEach(v=>{S.vowM37[v.k]=30});ok(ACH.find(a=>a.id==='vw_master').c(),'mastery achievement');ok(vMast37(V.k)===1,'mastery star');
S.vow37.w=S.vow37.w-1;S.vow37.sw=S.vow37.w;vowSt37();ok(!vSide37()&&S.vow37.n===0,'new week clears side vow');
drawModal();ok(document.getElementById('modal').innerHTML.includes('🏰'),'re-render ok');ok(AUTH_TOWNECO.test('vowSide37'),'server gate');
return {passed:checks.length}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
