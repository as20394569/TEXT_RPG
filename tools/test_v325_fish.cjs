/* 3.2.5 釣魚加深：120 種、限定魚、拉竿時機、方向收線、異色、每週大賽。用法：node tools/test_v325_fish.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('f','swordsman','m','fz1',Date.parse('2026-12-04T04:00:00Z'));AUTH.on=false;STORY=null;RUN=null;B=null;S.lv=40;S.gold=1e6;S.cleared={};for(let i=0;i<10;i++)S.cleared[i]=1;
let ids=0;for(let a=0;a<10;a++)for(let s=0;s<12;s++)if(ITEMS[fishId37(a,s)])ids++;ok(ids===120,'120 fish species ('+ids+')');ok(new Set([...Array(10).keys()].flatMap(a=>[...Array(12).keys()].map(s=>fishId37(a,s)))).size===120,'ids unique');
const fix=h=>{authEconomyNow=()=>Date.parse('2026-12-04T00:00:00Z')+h*3600e3};
/* 限定魚：夜晚才出現的第 9 種（稀有、夜晚） */
openM('fish37');S.fw37=0;fSt37().b='BAIT37';let night=0,day=0;
fix(4);for(let k=0;k<400;k++){const f=fishNew37(0);if(f.sp===8)day++}fix(14);for(let k=0;k<400;k++){const f=fishNew37(0);if(f.sp===8)night++}
ok(day===0&&night>0,'night-only fish appears only at night (day '+day+' night '+night+')');
/* 拉竿時機 */
S.items.BAIT37=50;S.fx37=null;Math.random=()=>0.9;ACT.fishCast37();let f=S.fx37;ok(f&&f.ph==='wait'&&f.nb===3,'cast → waiting with nibbles');ACT.fishWait37();ok(S.fx37.sig==='nib','nibble');ACT.fishHook37();ok(!S.fx37,'hook on a nibble scares the fish');
ACT.fishCast37();for(let k=0;k<3;k++)ACT.fishWait37();ACT.fishWait37();ok(S.fx37&&S.fx37.ph==='bite','real bite');ACT.fishWait37();ok(!S.fx37,'waiting through the bite loses the bait');
ACT.fishCast37();for(let k=0;k<4;k++)ACT.fishWait37();const h0=S.fx37.hp;ACT.fishHook37();ok(S.fx37.ph==='fight'&&S.fx37.hp<h0,'hook on the bite → fight, fish loses 15%');
ACT.fishReel37('L');ok(S.fx37,'ok');
/* 方向收線 */
const trial=good=>{Math.random=()=>0.3;S.fx37=null;ACT.fishCast37();for(let k=0;k<2;k++)ACT.fishWait37();ACT.fishHook37();const g=S.fx37;g.warn=false;g.t=0;g.hp=g.max=999;g.dir=1;const a0=g.hp;ACT.fishReel37(good?'L':'R');return a0-S.fx37.hp};
const dg=trial(true),db=trial(false);ok(dg>db*1.8,'reeling against the fish beats reeling with it ('+dg+' vs '+db+')');
ok(MV.fish37().b.includes('收線 ➡')&&MV.fish37().b.includes('⬅ 收線'),'two reel buttons');
/* 異色 */
S.fx37=null;Math.random=()=>0.001;ACT.fishCast37();ACT.fishHook37&&0;for(let k=0;k<4&&S.fx37&&S.fx37.ph==='wait';k++)ACT.fishWait37();ACT.fishHook37();S.fx37.hp=1;S.fx37.warn=false;S.fx37.dir=0;ACT.fishReel37();const st=fSt37();ok(st.lc&&st.lc.sh&&st.sh[st.lc.id]>=1,'shiny catch recorded');
/* 大賽 */
const T=fTour37();st.c[T.id]={n:1,max:999};st.tw={w:T.w,cm:Math.round(fBaseS37(T.a,T.s)*1.3)};const g0=S.gold,b0=S.items.BAIT37||0,gm0=Object.keys(S.items).filter(k=>/^GM/.test(k)).reduce((s,k)=>s+S.items[k],0);ACT.fTour37();const gm1=Object.keys(S.items).filter(k=>/^GM/.test(k)).reduce((s,k)=>s+S.items[k],0);ok(S.gold===g0&&(S.items.BAIT37||0)===b0+40&&st.tc===T.w&&st.tg1===1,'3.2.22 tournament gold medal: bait and lures, no gold; first gold flagged');const g1=S.gold;ACT.fTour37();ok(S.gold===g1&&(S.items.BAIT37||0)===b0+40,'tournament once a week');
ok(AUTH_TOWNECO.test('fishWait37')&&AUTH_TOWNECO.test('fishHook37')&&AUTH_TOWNECO.test('fTour37'),'gate');
drawModal();S.fx37=null;FTAB37='fish';ok(MV.fish37().b.includes('本週釣魚大賽')&&MV.fish37().b.includes('限定魚種'),'main tab shows tournament + limited fish');FTAB37='dex';ok(MV.fish37().b.includes('／360'),'dex 360 stars');
return checks})()`);console.log(JSON.stringify({passed:r.length,checks:r}));process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)});
