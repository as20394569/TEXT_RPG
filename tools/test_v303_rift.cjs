/* 3.0.3 霧之裂隙：整點位置、霧化精英、碎片掉落、星象台兌換、霧紋傷害、地圖提示。用法：node tools/test_v303_rift.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('r','swordsman','m','rf1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;S.ach=S.ach||{};for(const a of ACH)if(/^(lf_|ev_|gr_)/.test(a.id))S.ach[a.id]=1;
const H=3600e3,t0=Date.parse('2026-12-04T04:10:00Z');ok(riftLoc37(0,t0)===riftLoc37(0,t0+40*60e3),'rift stays put within the hour');
const locs=new Set();for(let h=0;h<48;h++)locs.add(riftLoc37(0,t0+h*H));ok(locs.size===5,'rift visits all 5 zones over two days');
for(let a=0;a<5;a++){const j=riftLoc37(a);ok(riftSlot37(a,j)>=0,'area '+a+' rift has an elite slot')}
S.lv=8;TAB='adv';startRun(0);STORY=null;const j=riftLoc37(0),sl=riftSlot37(0,j);ACT.mapLoc6(j);if(ACT.fieldOk)ACT.fieldOk('0|'+j+'|'+sl+'|901');ACT.mapFight6('0|'+j+'|'+sl);
ok(B&&B.mist37&&/^霧化・/.test(B.name),'rift elite is mist-touched ('+(B&&B.name)+')');const mx=B.max;
B.hp=0;const ms0=S.items.MS37||0;try{win()}catch(e){};ok((S.items.MS37||0)-ms0>=3&&(S.items.MS37||0)-ms0<=5,'mist elite drops 3-5 shards');
B=null;RUN=null;S.items.MS37=200;const ng=S.gear.length;ACT.mistBuy37('w');const g=S.gear[S.gear.length-1];ok(S.gear.length===ng+1&&g.mist37&&g.r>=2&&g.fx37&&S.items.MS37===160,'buy a 霧紋 weapon: rare+, small effect, 40 shards');
ok(canUseType?canUseType(g.k)!==false:true,'霧紋 weapon fits the job');ACT.mistBuy37('g');ok(Object.keys(S.items).some(k=>/^GS/.test(k)&&S.items[k]>0)&&S.items.MS37===152,'buy a gem for 8 shards');
S.items.MS37=1;const n0=S.gear.length;ACT.mistBuy37('a');ok(S.gear.length===n0,'not enough shards → refused');
S.eq.main=g.u;EFC=null;ok(mistN37()===1,'one 霧紋 piece equipped');
MODAL={k:'altar'};const h=MV.altar().b;ok(h.includes('霧之裂隙')&&h.includes('mistBuy37'),'星象台 shows rift info and the exchange');MODAL=null;
S.cleared={};TAB='adv';startRun(0);STORY=null;const gh=grp6(mapSlots6(0,j),{},0,0,j);ok(gh.includes('霧之裂隙'),'map shows the rift banner in that zone');const o=(j+1)%5;ok(!grp6(mapSlots6(0,o),{},0,0,o).includes('霧之裂隙'),'other zones show no banner');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
