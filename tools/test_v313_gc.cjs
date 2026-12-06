/* 3.1.3 公會委託板＋公會階級。用法：node tools/test_v313_gc.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('g','swordsman','m','gc1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=20;S.ach=S.ach||{};for(const a of ACH)if(/^(lf_|ev_|gr_|vw_|gw_)/.test(a.id))S.ach[a.id]=1;
const L=gcList37();ok(L.length===5&&new Set(L.map(c=>c.t.k)).size===5,'5 different contracts a week');ok(JSON.stringify(gcList37().map(c=>c.t.k))===JSON.stringify(L.map(c=>c.t.k)),'deterministic');
openM('guild');drawModal();let h=document.getElementById('modal').innerHTML;ok(h.includes('公會委託板')&&h.includes('公會階級')&&h.includes('交付'),'guild shows board and rank');ok((h.match(/每週貢獻 /g)||[]).length===1,'old block replaced once');
const c=L[0];const set={E:()=>{S.gc37.k.E=(S.gc37.k.E||0)+c.need},S:()=>{S.gc37.k.S=(S.gc37.k.S||0)+c.need},Bs:()=>{S.gc37.k.B=(S.gc37.k.B||0)+c.need},f:()=>{S.fish37=S.fish37||{c:{}};S.fish37.c=S.fish37.c||{};S.fish37.c.FS01={n:((S.fish37.c.FS01||{}).n||0)+c.need}},
 h:()=>{S.cnt37=S.cnt37||{};S.cnt37.h=(S.cnt37.h||0)+c.need},d:()=>{S.cnt37=S.cnt37||{};S.cnt37.d=(S.cnt37.d||0)+c.need},c:()=>{S.gc37.cook=(S.gc37.cook||0)+c.need},x:()=>{S.ex37=S.ex37||{run:[],done:[]};S.ex37.n=(S.ex37.n||0)+c.need},v:()=>{S.vow37={on:0,w:abW(),n:c.need}}};
const k0=gwSt37().k;ACT.gcClaim37('0');ok(gwSt37().k===k0,'cannot hand in before done');set[c.t.k]();ok(gcProg37(c)>=c.need,'progress counts ('+c.t.k+')');ACT.gcClaim37('0');ok(gwSt37().k===k0+GCPT37[c.lv]&&S.gc37.cl.includes(0),'hand in gives weekly points');ACT.gcClaim37('0');ok(gwSt37().k===k0+GCPT37[c.lv],'once');
S.ck37={b:{},cs:0};KING37.forEach(id=>S.items[id]=9);const c0=S.gc37.cook;ACT.kit37Sel(0);ACT.kit37Sel(0);ACT.kit37Sel(2);ACT.kit37Cook();ok(S.gc37.cook===c0+1,'creative dish counted');
gwSt37().k+=500;save();ok(grRank37()>=1,'rank up from weekly points');const g0=S.gold;ACT.grRw37('1');ok(S.gold===g0+5000,'rank chest');ACT.grRw37('1');ok(S.gold===g0+5000,'chest once');ACT.grRw37('3');ok(S.gold===g0+5000,'locked chest');
const pts=grPts37();S.gr37.w=S.gr37.w-1;grSt37();ok(grPts37()>=pts,'merit carries over to new week');
drawModal();ok(document.getElementById('modal').innerHTML.includes('🥉'),'re-render');ok(AUTH_TOWNECO.test('gcClaim37')&&AUTH_TOWNECO.test('grRw37'),'server gate');
return {passed:checks.length}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
