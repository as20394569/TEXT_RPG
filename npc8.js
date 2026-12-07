/* ============================================================================
   npc8.js：NPC 本地功能（v21.8 候選）
   - 商店批量購買、素材商店、每日特殊商品、倉庫、自動補給擴充（蜜可）
   - 怪物懸賞（莉雅）、製作訂單（巴爾德）
   - 料理與食材、旅人情報（瑪莎）
   - 技能教學、職業試煉、戰鬥木樁（艾德溫）
   - 圖鑑篩選、掉落來源、稀有怪預報、特殊事件情報（占星師）
   全部沿用既有函式（addItem、bagAdd、sellItemDo、startBattle、heal…）；存檔集中在 S.npc。
   線上功能（交易所、公會、好友、聊天、世界首領）不在此檔。
   ============================================================================ */

/* ---------- 候選規格：所有未定案的經濟數值、食材掉落率、料理配方集中在這裡 ---------- */
const NPC8CFG={
  _status:'候選規格（未定案，可調）',
  shop:{batch:[1,5,10],matMul:3,ingMul:3,special:{gemPrice:100,gemStock:1,stoneStock:3}},   /* v24.4 每日特殊寶石固定 100 G（不隨等級） */
  /* v24.4 消耗品製作（蜜可・製藥）。rec[種類]＝[[素材種類,數量]…]（種類 1生命藥 2魔力藥 3淨化劑 4守護藥；素材 2草藥 3魔晶 4獸材，一律用同區素材）；
     out[區域]＝每次製作的產量；fee[區域][種類-1]＝每次製作費。
     製作費規則：max(商店買價×產量－素材商店價（賣價×3）, 成品賣價×產量－素材賣價, 商店買價×產量×5%)，進位到 5 G
     → 買素材來做不會比直接買藥便宜、做了拿去賣不會比直接賣素材賺；自己採集的素材則省下 20%～58%。 */
  brew:{batch:[1,5,10],out:[3,2,1,1,1,1,1,1,1,1],rec:{1:[[2,2]],2:[[2,1],[3,1]],3:[[2,2],[3,1]],4:[[2,1],[4,1]]},
    fee:[[5,5,5,5],[40,15,10,10],[15,10,10,10],[80,30,20,20],[200,125,25,50],[360,270,90,180],[560,455,245,350],[800,680,440,560],[1080,945,675,810],[1400,1250,950,1100]]},
  warehouse:{gearCap:100},
  supply:{tHp:6,tMp:3,maxT:20},
  bounty:{max:3,perDay:3,types:{N:{n:10,gold:5,mat:2},E:{n:3,gold:4,mat:3},R:{n:1,gold:2,mat:3},B:{n:1,gold:2,stone:1}}},
  order:{perWeek:3,matN:10,goldMul:1.5,normalN:2,rareN:1},
  food:{costPerLv:4,pct:5,ingDrop:{N:.06,E:.12,B:.25}},
  ing:[['ING01','野菜','常見的野生蔬菜，可以煮湯',8],['ING02','生肉','魔物身上切下的肉，可以燉煮',10],['ING03','香草','香氣濃郁的草葉，可以泡茶',8],
       ['ING04','河魚','溪邊撈到的魚，可以烤來吃',10],['ING05','麥穗','野生的麥子，可以烤成麵包',8],['ING06','野菇','林間採到的菇，可以煮湯',8]],
  recipes:[{id:'FD01',n:'蔬菜湯',ing:'ING01',k:'HP',d:'最大HP'},{id:'FD02',n:'燉肉',ing:'ING02',k:'ATK',d:'物理攻擊'},{id:'FD03',n:'香草茶',ing:'ING03',k:'MP',d:'最大MP'},
           {id:'FD04',n:'烤魚',ing:'ING04',k:'MAG',d:'魔法攻擊'},{id:'FD05',n:'麵包',ing:'ING05',k:'EXP',d:'戰鬥經驗'},{id:'FD06',n:'野菇湯',ing:'ING06',k:'DEF',d:'物理及魔法防禦'}],
  dummy:{acts:20},trial:{}
};
/* 食材登錄為正式道具（素材分頁顯示） */
for(const [id,n,d,sell] of NPC8CFG.ing)ITEMS[id]={n,d,sell,mat:1,v6:1,ing:1};

/* ---------- 共用 ---------- */
const history8=()=>typeof AUTH!=='undefined'&&AUTH.historical===true;
const N8=()=>{if(!S.npc||typeof S.npc!=='object')S.npc={v:1};return S.npc};
const tw8=()=>new Date((typeof authEconomyNow==='function'?authEconomyNow():Date.now())+8*3600e3);/* 台灣時間 */
const day8=()=>tw8().toISOString().slice(0,10);
const week8=()=>{const d=tw8(),w=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-w);return d.toISOString().slice(0,10)};
function rng8(seed){let h=1779033703;for(let i=0;i<seed.length;i++){h=Math.imul(h^seed.charCodeAt(i),3432918353);h=h<<13|h>>>19}return function(){h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);h^=h>>>16;return (h>>>0)/4294967296}}
const busy8=()=>!!(RUN||B);
const openAreas8=()=>AREAS.map((_,i)=>i).filter(i=>{try{return areaOpen6(i)}catch(e){return i<=S.main.ch}});
const inm8=k=>ITEMS[k]?ITEMS[k].n:k;
const goldBase8=lv=>{try{return MLV6(Math.max(1,lv))[12]}catch(e){return 10}};
const zOfArea8=a=>zoneOf(AREAS[a]?AREAS[a].base:1);
function redraw8(){save();if(MODAL)drawModal();else render()}

/* ============================== 蜜可 ============================== */
NPCTABS.shop=[['購買',[['weapon','武器'],['armor','防具'],['item','道具'],['mat','素材'],['brew','製藥']]],['其他',[['sell','出售'],['wh','倉庫'],['supply','自動補給']]]];
/* v24.4 商店區域：所有已解鎖區域可自由選擇（預設最高已解鎖區域）；不再依角色等級只開當區與前一區。
   SHZ8＝畫面上選的區域（介面狀態，列入 AUTH_UIV）；所有購買入口都在函式內重新驗證「商品屬於已解鎖區域」。 */
let SHZ8=null;
const shopZones8=()=>{let zs=[];try{zs=gemZones6()}catch(e){}return zs.length?zs:[0]};
const shopTop8=()=>{const zs=shopZones8();return zs[zs.length-1]};
const shopZone8=()=>{const zs=shopZones8();return SHZ8!=null&&zs.includes(+SHZ8)?+SHZ8:zs[zs.length-1]};
const zoneBar8=()=>{const zs=shopZones8(),z=shopZone8();return `<div class="fchips"><span class="sub" style="flex:none">區域</span>${zs.map(i=>`<button class="${i===z?'on':''}" data-a="shZone8" data-v="${i}">${zoneN6(i)}</button>`).join('')}</div>`};
ACT.shZone8=v=>{SHZ8=/^\d$/.test(String(v))?+v:null;if(MODAL)drawModal();else render()};
/* 每次從城鎮走進商店：區域回到預設（最高已解鎖區域） */
{const _fac=ACT.fac;ACT.fac=function(v){if(v==='shop')SHZ8=null;return _fac.apply(this,arguments)}}
/* 商店裝備：選定區域的普通裝備，等級＝min(角色等級, 該區等級上限)；類型須為目前職業可用，且通過最低生成等級 */
const shopGearLv8=z=>{const Z=ZN6[z];return gTier6(Math.max(1,Math.min(S.lv,Z?Z.hi:100)))};   /* 3.0.3：商店賣階段等級（Lv14→Lv10），和實際拿到的裝備一致 */
const shopGearKs8=()=>{try{return craftKs6()}catch(e){return []}};
const shopGearOk8=(k,lv)=>Number.isInteger(lv)&&shopGearKs8().includes(k)&&eqGenOk6(k,lv)&&shopZones8().some(z=>shopGearLv8(z)===lv);
/* 可購買的品項與單價（只有這裡列出的才能購買）：已解鎖區域的消耗品與素材、食材 */
function shopOffer8(k){if(typeof k!=='string')return null;for(const i of shopZones8()){for(let c=1;c<=4;c++){if(consId(i,c)===k&&ITEMS[k]&&ITEMS[k].price>0)return ITEMS[k].price}
  for(let c=1;c<=(history8()?5:4);c++){const m=matId(i,c);if(m===k&&ITEMS[m]&&ITEMS[m].sell)return Math.round(ITEMS[m].sell*NPC8CFG.shop.matMul)}}
  const ig=NPC8CFG.ing.find(x=>x[0]===k);if(ig)return Math.round(ig[3]*NPC8CFG.shop.ingMul);return null}
function buyN8(k,n){if(!NPC8CFG.shop.batch.includes(n))return {ok:false,why:'數量不正確'};const p=shopOffer8(k);if(p==null||!(p>0))return {ok:false,why:'無法購買'};
  const t=p*n;if(S.gold<t)return {ok:false,why:`需要 ${t} G`};const g0=S.gold,i0=S.items[k]||0;try{S.gold=g0-t;S.items[k]=i0+n;return {ok:true,t}}catch(e){S.gold=g0;S.items[k]=i0;return {ok:false,why:'購買失敗'}}}
const qtyBtns8=(k,p)=>NPC8CFG.shop.batch.map(n=>`<button class="btn sm ${n===1?'pri':''}" data-a="buyN8" data-v="${k}|${n}" ${S.gold>=p*n?'':'disabled'}>×${n}${n===1?` ${p} G`:''}</button>`).join('');
NPCBODY.shop.item=function(){const z=shopZone8(),its=[1,2,3,4].map(k=>consId(z,k)).filter(id=>ITEMS[id]&&shopOffer8(id)!=null);
  return zoneBar8()+`<div class="list">${its.map(k=>`<div class="item"><span class="ico c0">${icon('item_'+k,ic('potion'))}</span><span class="grow"><b>${ITEMS[k].n}</b><span class="sub">${ITEMS[k].d}・持有 ${S.items[k]||0}</span></span><span class="row">${qtyBtns8(k,ITEMS[k].price)}</span></div>`).join('')}</div><p class="sub">已解鎖的區域都可以選。藥品戰鬥中共用冷卻，使用會用掉這次行動。</p>`};
NPCBODY.shop.mat=function(){const z=shopZone8(),ms=[1,2,3,4].map(c=>matId(z,c)).filter(m=>ITEMS[m]&&ITEMS[m].sell);
  const row=k=>{const p=shopOffer8(k);return `<div class="item"><span class="ico c0">${icon('item_'+k,ic('mat'))}</span><span class="grow"><b>${inm8(k)}</b><span class="sub">${ITEMS[k].d}・持有 ${S.items[k]||0}</span></span><span class="row">${qtyBtns8(k,p)}</span></div>`};
  return zoneBar8()+`<h3>常用素材</h3><div class="list">${ms.map(row).join('')}</div><h3>食材</h3><div class="list">${NPC8CFG.ing.map(x=>row(x[0])).join('')}</div>${special8()}<p class="sub">強化石只在每日特殊商品限購 3 個，首領印記不販售。素材售價為回收價 ×${NPC8CFG.shop.matMul}（候選規格）。</p>`};
/* 每日特殊商品：每日輪替、顯示庫存；不可重抽。
   v24.4：寶石固定售價（NPC8CFG.shop.special.gemPrice），不再隨角色等級變貴；強化石跟著選定的已解鎖區域，三個名額不分區域共用。
   限購紀錄在存檔 S.npc.sp＝{d:日期,b:{0:已買寶石數,1:已買強化石數}}；日期 day8() 在伺服器重播時取自伺服器夾住的時間（不晚於伺服器現在、不早於上一次操作）。 */
function spList8(z){const d=day8(),r=rng8('sp'+d+S.uid),gems=(V6.GEM||[]).map(x=>x.id).filter(x=>ITEMS[x]),gm=gems.length?gems[Math.floor(r()*gems.length)]:null,C=NPC8CFG.shop.special,st=matId(z,5);
  return [gm?{k:gm,stock:C.gemStock,p:C.gemPrice,v:'0'}:null,ITEMS[st]&&ITEMS[st].sell?{k:st,stock:C.stoneStock,p:Math.round(ITEMS[st].sell*NPC8CFG.shop.matMul),v:'1|'+z}:null]}
function spState8(){const d=day8(),N=N8();if(!N.sp||typeof N.sp!=='object'||!/^\d{4}-\d{2}-\d{2}$/.test(N.sp.d)||N.sp.d<d||!N.sp.b||typeof N.sp.b!=='object')N.sp={d,b:{}};return N.sp}
function special8(){const sp=spState8(),list=spList8(shopZone8());
  return `<h3>今日特殊商品 <small class="sub">（每日 00:00 更新）</small></h3><div class="list">${list.map((x,i)=>{if(!x)return '';const left=sp.d===day8()?Math.max(0,x.stock-(sp.b[i]|0)):0;return `<div class="item"><span class="ico c3">${icon('item_'+x.k,ic('mat'))}</span><span class="grow"><b>${inm8(x.k)}</b><span class="sub">今日剩餘 ${left}/${x.stock}${i===1?'（各區共用）':''}</span></span><button class="btn sm pri" data-a="buySp8" data-v="${x.v}" ${left>0&&S.gold>=x.p?'':'disabled'}>${x.p} G</button></div>`}).join('')}</div>`}
ACT.buySp8=function(v){const m=/^(?:(0)|(1)(?:\|(\d))?)$/.exec(String(v));if(!m){toast('無法購買');return}const i=m[1]?0:1,z=i===1&&m[3]!=null?+m[3]:shopTop8();if(!shopZones8().includes(z)){toast('這個區域還沒解鎖');return}
  const x=spList8(z)[i],sp=spState8(),n0=sp.b[i]|0;if(sp.d!==day8()||!x||!ITEMS[x.k]||!(x.p>0)||n0<0||n0>=x.stock||S.gold<x.p){toast('無法購買');return}S.gold-=x.p;sp.b[i]=n0+1;addItem(x.k,1);toast(`買了 ${inm8(x.k)}`);redraw8()};
ACT.buyN8=function(v){const m=/^([A-Z]+\d+)\|(\d{1,2})$/.exec(String(v));if(!m){toast('無法購買');return}const k=m[1],n=+m[2];const r=buyN8(k,n);if(!r.ok){toast(r.why);return}toast(`買了 ${inm8(k)}×${n}（-${r.t} G）`);redraw8()};
/* 舊的單買入口：改走同一套驗證（只能買已解鎖區域的商品） */
ACT.buyItem=function(k){const r=buyN8(String(k),1);if(!r.ok){toast(r.why);return}toast(`買了 ${inm8(String(k))}（-${r.t} G）`);redraw8()};
/* ---------- v24.4 消耗品製作（製藥）：用同區素材＋製作費做出該區的消耗品；配方與費用都在 NPC8CFG.brew ---------- */
function brewInfo8(id){if(typeof id!=='string')return null;const C=NPC8CFG.brew;for(let z=0;z<10;z++)for(let k=1;k<=4;k++){if(consId(z,k)!==id)continue;const rc=C.rec[k],fee=(C.fee[z]||[])[k-1],out=C.out[z];
  if(!ITEMS[id]||!rc||!Number.isInteger(fee)||fee<0||!Number.isInteger(out)||out<1)return null;return {id,z,k,fee,out,mats:rc.map(([c,n])=>[matId(z,c),n])}}return null}
function brew8(id,n){if(busy8())return {ok:false,why:BUSYMSG8};if(!NPC8CFG.brew.batch.includes(n))return {ok:false,why:'數量不正確'};const I=brewInfo8(id);if(!I)return {ok:false,why:'無法製作'};
  if(!shopZones8().includes(I.z))return {ok:false,why:'這個區域還沒解鎖'};const g=I.fee*n;
  for(const [m,q] of I.mats){if(!ITEMS[m]||!Number.isInteger(S.items[m]||0)||(S.items[m]||0)<q*n)return {ok:false,why:`${inm8(m)}不足`}}
  if(!Number.isFinite(S.gold)||S.gold<g)return {ok:false,why:`需要 ${g} G`};const have=S.items[id]||0;if(!Number.isInteger(have)||have<0||!Number.isSafeInteger(have+I.out*n))return {ok:false,why:'無法製作'};
  /* 全部檢查通過才扣：先扣金幣與素材，再給成品 */
  S.gold-=g;for(const [m,q] of I.mats){S.items[m]-=q*n;if(S.items[m]<=0)delete S.items[m]}S.items[id]=have+I.out*n;return {ok:true,g,got:I.out*n}}
NPCBODY.shop.brew=function(){const z=shopZone8(),C=NPC8CFG.brew,own=k=>S.items[k]||0;
  const row=k=>{const I=brewInfo8(consId(z,k));if(!I)return '';const need=I.mats.map(([m,q])=>{const h=own(m);return `${inm8(m)} ${q}（持有 ${h}${h<q?`・<b style="color:#e8794a">缺少 ${q-h}</b>`:''}）`}).join('、');
    const can=n=>I.mats.every(([m,q])=>own(m)>=q*n)&&S.gold>=I.fee*n;
    return `<div class="item"><span class="ico c0">${icon('item_'+I.id,ic('potion'))}</span><span class="grow"><b>${ITEMS[I.id].n}${I.out>1?` ×${I.out}`:''}</b><span class="sub">${ITEMS[I.id].d}・持有 ${own(I.id)}</span><span class="sub">每次：${need}、製作費 ${I.fee} G${S.gold<I.fee?`（<b style="color:#e8794a">缺少 ${I.fee-S.gold} G</b>）`:''}</span></span><span class="row">${C.batch.map(n=>`<button class="btn sm ${n===1?'pri':''}" data-a="brew8" data-v="${I.id}|${n}" ${can(n)?'':'disabled'}>×${n}</button>`).join('')}</span></div>`};
  return zoneBar8()+`<div class="list">${[1,2,3,4].map(row).join('')}</div><p class="sub">用${zoneN6(z)}的素材做${zoneN6(z)}的藥品${C.out[z]>1?`，每次做出 ${C.out[z]} 瓶`:''}。×5、×10 是一次做 5 次、10 次。自己採集的素材拿來做藥比直接買便宜；素材不夠時直接買藥比較快。</p>`};
ACT.brew8=function(v){const m=/^(IT\d{3})\|(\d{1,2})$/.exec(String(v));if(!m){toast('無法製作');return}const r=brew8(m[1],+m[2]);if(!r.ok){toast(r.why);return}toast(`做好了 ${inm8(m[1])}×${r.got}${r.g?`（-${r.g} G）`:''}`);redraw8()};
/* 倉庫：背包與倉庫互斥，同一件裝備只存在一邊 */
const WH8=()=>{const N=N8();if(!N.wh)N.wh={g:[],i:{}};return N.wh};
NPCBODY.shop.wh=function(){const W=WH8(),eqd=Object.values(S.eq),bag=S.gear.filter(g=>!eqd.includes(g.u)),cap=NPC8CFG.warehouse.gearCap;
  const gi=(g,a,t)=>`<div class="item"><span class="ico c${g.r}">${gIco(g.id)}</span><span class="grow"><b class="c${g.r}">${gearName(g)}${g.p?' +'+g.p:''}</b><span class="sub">${RAR[g.r].n}・Lv.${g.lv}${g.lock?'・鎖定':''}</span></span><button class="btn sm" data-a="${a}" data-v="${g.u}">${t}</button></div>`;
  const its=Object.keys(S.items).filter(k=>S.items[k]>0&&ITEMS[k]&&ITEMS[k].mat),wits=Object.keys(W.i).filter(k=>W.i[k]>0&&ITEMS[k]);
  return `<p class="sub">倉庫裝備 ${W.g.length}/${cap}　背包 ${S.gear.length}/100。穿戴中的裝備不能存入。</p>
    <h3>倉庫裡的裝備</h3><div class="list">${W.g.map(g=>gi(g,'whOut8','取出')).join('')||'<p class="empty">空的</p>'}</div>
    <h3>背包裝備</h3><div class="list">${bag.map(g=>gi(g,'whIn8','存入')).join('')||'<p class="empty">沒有可存入的裝備</p>'}</div>
    <h3>素材</h3><div class="list">${[...new Set([...its,...wits])].map(k=>`<div class="item"><span class="ico c0">${icon('item_'+k,ic('mat'))}</span><span class="grow"><b>${inm8(k)}</b><span class="sub">背包 ${S.items[k]||0}・倉庫 ${W.i[k]||0}</span></span><button class="btn sm" data-a="whItem8" data-v="${k}|in" ${(S.items[k]||0)>0?'':'disabled'}>全部存入</button><button class="btn sm" data-a="whItem8" data-v="${k}|out" ${(W.i[k]||0)>0?'':'disabled'}>全部取出</button></div>`).join('')||'<p class="empty">沒有素材</p>'}</div>`};
function whIn8(u){const W=WH8(),g=gearBy(+u);if(!g)return {ok:false,why:'找不到裝備'};if(Object.values(S.eq).includes(g.u))return {ok:false,why:'穿戴中的裝備不能存入'};
  if(W.g.length>=NPC8CFG.warehouse.gearCap)return {ok:false,why:'倉庫已滿'};if(W.g.some(x=>x.u===g.u))return {ok:false,why:'已在倉庫'};S.gear=S.gear.filter(x=>x.u!==g.u);W.g.push(g);return {ok:true}}
function whOut8(u){const W=WH8(),i=W.g.findIndex(x=>x.u===+u);if(i<0)return {ok:false,why:'找不到裝備'};if(S.gear.length>=100)return {ok:false,why:'背包已滿'};const g=W.g[i];if(S.gear.some(x=>x.u===g.u))return {ok:false,why:'裝備重複'};W.g.splice(i,1);S.gear.push(g);return {ok:true}}
function whItem8(k,dir){const W=WH8();if(!ITEMS[k]||!ITEMS[k].mat)return {ok:false,why:'只能存放素材'};if(dir==='in'){const n=S.items[k]|0;if(n<1)return {ok:false,why:'沒有可存入的'};delete S.items[k];W.i[k]=(W.i[k]|0)+n;return {ok:true,n}}
  const n=W.i[k]|0;if(n<1)return {ok:false,why:'倉庫沒有'};delete W.i[k];S.items[k]=(S.items[k]|0)+n;return {ok:true,n}}
ACT.whIn8=u=>{const r=whIn8(u);if(!r.ok)toast(r.why);redraw8()};ACT.whOut8=u=>{const r=whOut8(u);if(!r.ok)toast(r.why);redraw8()};
ACT.whItem8=v=>{const [k,d]=String(v).split('|');const r=whItem8(k,d);if(!r.ok)toast(r.why);redraw8()};
/* 自動補給擴充：目標數量、單次預算 */
{const _sp=supPanel7;supPanel7=function(){const o=S.sup7||{},C=NPC8CFG.supply,th=o.tHp!=null?o.tHp:C.tHp,tm=o.tMp!=null?o.tMp:C.tMp,ms=o.spend||0;
  return _sp.apply(this,arguments).replace(/<\/div>\s*$/,'')+`<div class="row wrap" style="margin-top:6px"><label class="grow">回城補生命藥到<input id="supTH" type="number" min="0" max="${C.maxT}" value="${th}" style="width:56px">瓶</label><label class="grow">魔力藥到<input id="supTM" type="number" min="0" max="${C.maxT}" value="${tm}" style="width:56px">瓶</label></div>
    <div class="row" style="margin-top:6px"><label class="grow">每次回城最多花費（0＝不限）<input id="supSP" type="number" min="0" value="${ms}" style="width:96px"></label><button class="btn" data-a="supSet">儲存</button></div></div>`}}
{const _ss=ACT.supSet;ACT.supSet=function(){const g=id=>{const e=document.getElementById(id);return e&&e.value!==''?+e.value:null},C=NPC8CFG.supply,cl=(v,a,b)=>Math.max(a,Math.min(b,Math.floor(v)||0));
  const th=g('supTH'),tm=g('supTM'),sp=g('supSP');S.sup7=Object.assign({},S.sup7||{});if(th!=null)S.sup7.tHp=cl(th,0,C.maxT);if(tm!=null)S.sup7.tMp=cl(tm,0,C.maxT);if(sp!=null)S.sup7.spend=Math.max(0,Math.floor(sp)||0);return _ss.apply(this,arguments)}}
function supRestock8(keep){const o=S.sup7||{},C=NPC8CFG.supply,want={hp:o.tHp!=null?o.tHp:C.tHp,mp:o.tMp!=null?o.tMp:C.tMp},cap=o.spend>0?o.spend:Infinity;let spent=0,n=0;
  for(const kind of ['hp','mp']){const k=consId(shopTop8(),kind==='hp'?1:2);/* v24.4：補給買最高已解鎖區域的藥（等級超前但區域未解鎖時，不再買到未解鎖區域的藥） */if(!ITEMS[k]||shopOffer8(k)==null)continue;const p=ITEMS[k].price;while(potCount(kind)<want[kind]&&S.gold-p>=keep&&spent+p<=cap){S.gold-=p;addItem(k,1);spent+=p;n++}}return n}

/* ============================== 莉雅：怪物懸賞 ============================== */
/* v24.4 支線委託／人物故事的過時條件修正（只改條件與說明文字，不動獎勵、進度與完成紀錄）：
   1) 舊魔物素材（史萊姆凝膠、黑狼之牙、魔像礦石、永凍冰晶、蝕霧碎片、雷擊齒輪、泡水的檔案頁）自裝備改版後已沒有任何掉落來源，
      需要它們的 6 條支線與 3 條人物故事無法完成 → 改收該章地區的現行素材（礦石類改礦石，其餘改獸材；數量不變）。
   2) 討伐目標已不在任何地區出現（街道盜賊、噬紙書蠹），或只出現在更後面的地區（吸血蝙蝠）→ 改為該章地區現有的魔物。
   3) 說明文字裡的舊魔物名稱換成現行名稱。 */
(function(){try{
  const IT={s2:[0,4],s7:[2,1],s9:[3,4],s11:[4,4],s14:[5,4],s16:[6,4],bald1:[2,1],miko2:[1,4],edw1:[2,4]},MB={s13:'deserter',s15:'rustguard',ora1:'lavabat'};
  const OLDN=['黑森狼','亡骸礦工','冰川巨人','瘴氣毒菇','尖角野兔','殘存的墮落黑騎士','墮落黑騎士','吸血蝙蝠','街道盜賊','噬紙書蠹'];
  const fix=(id,o)=>{if(!o)return;
    if(o.type==='item'&&IT[id]&&/^m_/.test(o.item)){const k=matId(IT[id][0],IT[id][1]);if(ITEMS[k]){o.item=k;o.d=`交付${ITEMS[k].n} ${o.c} 個`}}
    if(o.type==='kill'){if(MB[id]&&MOBS[MB[id]])o.mob=MB[id];const m=MOBS[o.mob];if(m&&typeof o.d==='string'&&!o.d.includes(m.n))for(const n of OLDN)if(o.d.includes(n)){o.d=o.d.replace(n,m.n);break}}};
  for(const q of SQ)fix(q.id,q);for(const q of NST)fix(q.id,q.req)}catch(e){console.error(e)}})();
let BZ8=null;
NPCBODY.guild.nav=()=>[['bounty','怪物懸賞']];
function bqOffers8(a){const A=AREAS[a],d=day8(),r=rng8('bq'+d+a+S.uid),C=NPC8CFG.bounty.types,mob=A.mobs[Math.floor(r()*A.mobs.length)],z=zOfArea8(a),mlv=k=>MOBS[k]?MOBS[k].lv:A.base;
  return [{t:'N',tg:mob,n:C.N.n,gold:goldBase8(mlv(mob))*C.N.gold,items:[[matId(z,4),C.N.mat]],txt:`擊敗 ${MOBS[mob].n} ${C.N.n} 隻`},
    {t:'E',tg:'E',n:C.E.n,gold:goldBase8(A.base)*C.E.gold,items:[[matId(z,4),C.E.mat]],txt:`擊敗本區精英 ${C.E.n} 隻`},
    {t:'R',tg:'R',n:C.R.n,gold:goldBase8(A.base)*C.R.gold,items:[[matId(z,3),C.R.mat]],txt:`擊敗本區稀有怪 ${C.R.n} 隻（不保證出現）`},
    {t:'B',tg:A.boss,n:C.B.n,gold:goldBase8(mlv(A.boss))*C.B.gold,items:[[matId(z,5),C.B.stone]],txt:`討伐首領 ${MOBS[A.boss].n}`}].map(o=>Object.assign(o,{a,key:`${a}:${o.t}:${o.tg}`}))}
const BQ8=()=>{const N=N8();if(!N.bq)N.bq={act:[],done:[]};return N.bq};
/* v24.5：每角色／地區／類型每日最多完成三次；放棄、重新接取不清除此紀錄。
   新操作由 authEconomyNow 取得伺服器可信日期；歷史重播仍使用當時日期。 */
const BQ_CUTOVER8='2026-11-30'; // v24.5 正式切換的台灣日期，不能隨首次登入日期移動
function bqDay8(){const Q=BQ8(),d=day8();if(history8())return Q.daily||{d,n:{}};if(!Q.daily||!/^\d{4}-\d{2}-\d{2}$/.test(Q.daily.d)||!Q.daily.n||typeof Q.daily.n!=='object'){Q.daily={d,n:{}};if(d===BQ_CUTOVER8&&(Q.done||[]).length)Q.daily.blockedDay=d}if(Q.daily.d<d)Q.daily={d,n:{}};return Q.daily}
function bqUsed8(a,t){const D=bqDay8();return D.d===day8()&&D.blockedDay!==day8()?Math.max(0,Number(D.n[a+':'+t])||0):NPC8CFG.bounty.perDay}
function bqRoom8(a,t){if(history8())return true;return bqUsed8(a,t)<NPC8CFG.bounty.perDay}

NPCBODY.guild.bounty=function(){const op=openAreas8();if(BZ8==null||!op.includes(BZ8))BZ8=op[op.length-1]||0;const Q=BQ8(),C=NPC8CFG.bounty;
  const rw=o=>[`${o.gold} G`,...o.items.filter(x=>ITEMS[x[0]]).map(([k,n])=>`${inm8(k)}×${n}`)].join('、');
  const act=Q.act.map(q=>`<div class="item"><span class="grow"><b>${AREAS[q.a].n}・${q.txt}</b><span class="sub">進度 ${Math.min(q.p,q.n)}/${q.n}・獎勵 ${rw(q)}</span></span>${q.p>=q.n?`<button class="btn pri sm" data-a="bqDone8" data-v="${q.id}">領取</button>`:`<button class="btn sm" data-a="bqDrop8" data-v="${q.id}">放棄</button>`}</div>`).join('')||'<p class="empty">目前沒有進行中的懸賞</p>';
  const offers=bqOffers8(BZ8).map(o=>{const has=Q.act.some(q=>q.key===o.key),left=Math.max(0,C.perDay-bqUsed8(o.a,o.t));return `<div class="item"><span class="grow"><b>${o.txt}</b><span class="sub">獎勵 ${rw(o)}・今日剩餘 ${left}/${C.perDay}</span></span>${has?'<span class="tag">進行中</span>':`<button class="btn sm" data-a="bqAcc8" data-v="${o.t}" ${Q.act.length<C.max&&left>0?'':'disabled'}>接受</button>`}</div>`}).join('');
  return `<div class="gsec"><b>怪物懸賞</b><span class="sub">同時最多 ${C.max} 份；同一目標不能同時接。每地區每種類型每日最多完成 ${C.perDay} 次（台灣時間 00:00 更新，不累積）。${bqDay8().blockedDay===day8()?'舊版完成紀錄無法辨認當日次數，更新當日暫停新增領獎，明日恢復；已取得獎勵保留。':''}擊敗目標時，所有符合的懸賞都會計數。</span></div>
    <h3>進行中（${Q.act.length}/${C.max}）</h3><div class="list">${act}</div>
    <h3>懸賞板</h3><div class="chips">${op.map(i=>`<button class="chip ${i===BZ8?'on':''}" data-a="bz8" data-v="${i}">${AREAS[i].n}</button>`).join('')}</div><div class="list">${offers}</div>`};
ACT.bz8=v=>{BZ8=+v;drawModal()};
ACT.bqAcc8=function(t){if(!openAreas8().includes(BZ8))return;   /* v24.4：懸賞區域（介面狀態 BZ8）必須是已開放地區，不能靠偽造介面狀態接未開放地區的懸賞 */const Q=BQ8(),o=bqOffers8(BZ8).find(x=>x.t===t);if(!o)return;if(!bqRoom8(o.a,o.t)){toast('這個地區的這類懸賞今天已完成 3 次');return}if(Q.act.length>=NPC8CFG.bounty.max){toast('最多同時接 '+NPC8CFG.bounty.max+' 份');return}if(Q.act.some(q=>q.key===o.key)){toast('已經接了');return}
  Q.act.push(Object.assign({},o,{id:'bq'+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36),p:0}));toast('接受懸賞');redraw8()};
ACT.bqDrop8=function(id){const Q=BQ8();Q.act=Q.act.filter(q=>q.id!==id);redraw8()};
function bqClaim8(id){const Q=BQ8(),i=Q.act.findIndex(q=>q.id===id);if(i<0)return {ok:false,why:'找不到懸賞'};const q=Q.act[i];if(q.p<q.n)return {ok:false,why:'尚未完成'};if(Q.done.includes(id))return {ok:false,why:'已領取'};if(!bqRoom8(q.a,q.t))return {ok:false,why:'這個地區的這類懸賞今天已完成 3 次'};
  if(!history8()){const D=bqDay8(),key=q.a+':'+q.t;D.n[key]=bqUsed8(q.a,q.t)+1}Q.act.splice(i,1);Q.done.push(id);if(Q.done.length>50)Q.done=Q.done.slice(-50);S.gold+=q.gold;for(const [k,n] of q.items)if(ITEMS[k])addItem(k,n);return {ok:true,q}}
ACT.bqDone8=function(id){const r=bqClaim8(id);if(!r.ok){toast(r.why);return}toast(`懸賞完成：+${r.q.gold} G`);redraw8()};
/* 擊殺計數（含食材掉落）：在 spoil 之後 */
{const _sp=spoil;spoil=function(){const skip=!B||B.spoiled||B.summon7;const r=_sp.apply(this,arguments);try{if(!skip&&B&&RUN&&!RUN.tower&&!RUN.trial&&!RUN.iso){const a=RUN.area,rk=B.kind==='boss'?'B':B.rare6?'R':B.kind==='elite'?'E':'N';
    for(const q of (S.npc&&S.npc.bq?S.npc.bq.act:[])){if(q.a!==a||q.p>=q.n)continue;if((q.t==='N'&&B.id===q.tg&&rk!=='B')||(q.t==='E'&&rk==='E')||(q.t==='R'&&rk==='R')||(q.t==='B'&&rk==='B'&&B.id===q.tg))q.p++}
    const pr=NPC8CFG.food.ingDrop[rk==='R'?'E':rk]||0;if(Math.random()<pr){const ig=NPC8CFG.ing[Math.floor(Math.random()*NPC8CFG.ing.length)][0];addItem(ig,1);try{(B.tot&&B.tot.got||[]).push(inm8(ig))}catch(e){}}}}catch(e){console.error(e)}return r}}

/* ============================== 巴爾德：製作訂單 ============================== */
const ORD8=()=>{const N=N8(),wk=week8();if(!N.ord||!/^\d{4}-\d{2}-\d{2}$/.test(N.ord.wk)||N.ord.wk<wk){/* v24.3：訂單區域不超過已解鎖的最高區域（等級超前但尚未通關前一區時，不再要求拿不到的素材與裝備） */let z=zoneOf(S.lv);try{const zs=gemZones6();z=Math.min(z,zs[zs.length-1]||0)}catch(e){}const r=rng8('ord'+wk+S.uid),C=NPC8CFG.order,mats=[1,2,3,4].map(c=>matId(z,c)).filter(m=>ITEMS[m]&&ITEMS[m].sell);
    const L=[{t:'mat',k:mats[Math.floor(r()*mats.length)],n:C.matN},{t:'gear',r:0,n:C.normalN},{t:'gear',r:2,n:C.rareN}].slice(0,C.perWeek).map((o,i)=>Object.assign(o,{id:wk+'-'+i,z,done:0}));N.ord={wk,list:L}}
  else{/* v24.4：本週已產生、但區域超過已解鎖最高區域的訂單（v24.3 之前產生）：只把「尚未交付」的項目調到已解鎖最高區域，素材訂單換成該區同種類素材；不改訂單 id、不動已交付紀錄。修正後條件不再成立，重複執行不會再變動 */try{const zs=gemZones6(),top=zs.length?zs[zs.length-1]:0;for(const o of N.ord.list||[]){if(!o||o.done||!(o.z>top))continue;if(o.t==='mat'){const k=matId(top,+String(o.k).slice(-1));if(!(ITEMS[k]&&ITEMS[k].sell))continue;o.k=k}o.z=top}}catch(e){}}
  return N.ord};
const ordGear8=o=>{const eqd=Object.values(S.eq);return S.gear.filter(g=>g.r===o.r&&zoneOf(g.lv)===o.z&&!g.lock&&!g.bind&&!eqd.includes(g.u)&&!g.shop8&&!g.craft8).sort((a,b)=>gearSell(a)-gearSell(b))};
function ordValue8(o){const C=NPC8CFG.order;if(o.t==='mat')return Math.round((ITEMS[o.k].sell||0)*o.n*C.goldMul);const gs=ordGear8(o).slice(0,o.n);return gs.length<o.n?null:Math.round(gs.reduce((a,g)=>a+gearSell(g),0)*C.goldMul)}
function vOrders8(){const O=ORD8(),z=O.list[0]?O.list[0].z:zoneOf(S.lv);
  return `<div class="gsec"><b>製作訂單（本週 ${O.wk} 起）</b><span class="sub">每週一 00:00（台灣時間）換新；每份只能交付一次。只收合法掉落的裝備，商店買的不收。</span></div><div class="list">${O.list.map(o=>{const v=ordValue8(o);
    const need=o.t==='mat'?`${inm8(o.k)}×${o.n}（持有 ${S.items[o.k]||0}）`:`${RAR[o.r].n}裝備×${o.n}（Lv.${(ZN6[o.z]||ZN6[0]).lo}–${(ZN6[o.z]||ZN6[0]).hi}、未穿戴、未鎖定；符合 ${ordGear8(o).length} 件）`;
    const can=!o.done&&v!=null&&(o.t!=='mat'||(S.items[o.k]||0)>=o.n);
    return `<div class="item"><span class="grow"><b>${need}</b><span class="sub">報酬：${v!=null?v+' G':'—'}${o.t==='gear'?'、'+inm8(matId(o.z,5))+'×1':''}</span></span>${o.done?'<span class="tag ok">已交付</span>':`<button class="btn pri sm" data-a="ordDo8" data-v="${o.id}" ${can?'':'disabled'}>交付</button>`}</div>`}).join('')}</div>`}
function ordDeliver8(id){const O=ORD8(),o=O.list.find(x=>x.id===id);if(O.wk!==week8())return {ok:false,why:'訂單日期不正確'};if(!o)return {ok:false,why:'找不到訂單'};if(o.done)return {ok:false,why:'已交付'};const v=ordValue8(o);if(v==null)return {ok:false,why:'物品不足'};
  if(o.t==='mat'){if((S.items[o.k]|0)<o.n)return {ok:false,why:'物品不足'};S.items[o.k]-=o.n;if(S.items[o.k]<=0)delete S.items[o.k]}
  else{const gs=ordGear8(o).slice(0,o.n);if(gs.length<o.n)return {ok:false,why:'物品不足'};const ids=new Set(gs.map(g=>g.u));S.gear=S.gear.filter(g=>!ids.has(g.u));addItem(matId(o.z,5),1)}
  o.done=1;S.gold+=v;return {ok:true,v}}
ACT.ordDo8=function(id){const o=ORD8().list.find(x=>x.id===id);if(o&&o.t==='gear'&&!confirmTap('ord'+id))return;const r=ordDeliver8(id);if(!r.ok){toast(r.why);return}toast(`訂單完成：+${r.v} G`);redraw8()};
/* 商店買的裝備做記號（訂單不收） */
{const _bg=ACT.buyGear;ACT.buyGear=function(id){const before=new Set([...S.gear,...(S.gbox||[])].map(g=>g.u));const r=_bg.apply(this,arguments);for(const g of [...S.gear,...(S.gbox||[])])if(!before.has(g.u))g.shop8=1;return r}}

/* ============================== 瑪莎：料理、旅人情報 ============================== */
NPCTABS.inn=[['旅店',[['rest','休息'],['cook','料理'],['intel','旅人情報']]]];
const FOOD8=()=>{const N=N8();if(!N.food)N.food={pend:null,on:null};return N.food};
const foodActive8=()=>{const F=S&&S.npc&&S.npc.food;return !!(F&&F.on&&RUN&&!RUN.tower&&!RUN.trial&&!RUN.iso)};
NPCBODY.inn.cook=function(){const F=FOOD8(),C=NPC8CFG.food,cost=S.lv*C.costPerLv,cur=F.on||F.pend,R=NPC8CFG.recipes.find(x=>x.id===cur);
  return `<div class="gsec"><b>料理</b><span class="sub">一次只能準備一道，在下一次出發探索（大型副本算一次）時生效，直到回城或戰敗。效果 +${C.pct+(typeof lifeFoodB6==='function'?lifeFoodB6():0)}%，同時只會有一道料理生效。</span>
    ${R?`<span class="subl">◆ ${F.on?'生效中':'已準備'}：${R.n}（${R.d} +${C.pct}%）</span>`:''}</div>
    <div class="list">${NPC8CFG.recipes.map(r=>{const have=S.items[r.ing]||0,ok=!busy8()&&!cur&&have>=2&&S.gold>=cost;return `<div class="item"><span class="grow"><b>${r.n}</b><span class="sub">${r.d} +${C.pct}%・${inm8(r.ing)}×2（持有 ${have}）＋${cost} G</span></span><button class="btn sm pri" data-a="cook8" data-v="${r.id}" ${ok?'':'disabled'}>料理</button></div>`}).join('')}</div>
    <p class="sub">${busy8()?'冒險途中不能料理。':cur?'已有料理，用掉後才能再做。':'食材會在戰鬥中掉落，也能在蜜可的素材區買到。'}</p>`};
function cook8(id){const F=FOOD8(),R=NPC8CFG.recipes.find(x=>x.id===id),cost=S.lv*NPC8CFG.food.costPerLv;if(!R)return {ok:false,why:'沒有這道料理'};if(busy8())return {ok:false,why:'冒險途中不能料理'};
  if(F.on||F.pend)return {ok:false,why:'已有料理'};if((S.items[R.ing]|0)<2)return {ok:false,why:'食材不足'};if(S.gold<cost)return {ok:false,why:`需要 ${cost} G`};
  S.items[R.ing]-=2;if(S.items[R.ing]<=0)delete S.items[R.ing];S.gold-=cost;F.pend=id;return {ok:true,R}}
ACT.cook8=function(id){const r=cook8(id);if(!r.ok){toast(r.why);return}toast(`做好了 ${r.R.n}，下次出發時生效`);redraw8()};
/* 生效：出發時把待用料理鎖進這次探索；回城或戰敗清除 */
{const _sr=startRun;startRun=function(){const r=_sr.apply(this,arguments);try{const F=S.npc&&S.npc.food;if(F&&RUN&&!RUN.tower&&!RUN.trial){if(F.pend&&!F.on){F.on=F.pend;F.pend=null;RUN.food8=1;toast(`料理生效：${(NPC8CFG.recipes.find(x=>x.id===F.on)||{}).n||''}`)}}}catch(e){}return r}}
/* v24.4：在出發畫面（還沒踏出第一步）就按撤退時，原程式直接清掉探索、不經過 finish()，料理會卡在「生效中」（城鎮裡不能再做料理，且進霧淵／轉職試煉後會被白白清掉）。
   這次出發才生效的料理（RUN.food8）→ 退回「已準備」；其餘（例如大型副本下一段的出發畫面）→ 照回城處理 */
{const _rt=ACT.retreat;if(typeof _rt==='function')ACT.retreat=function(){const R0=RUN,pre=!!(R0&&R0.step<0&&!R0.tower&&!R0.trial&&!R0.iso);const r=_rt.apply(this,arguments);
  try{if(pre&&!RUN){const F=S&&S.npc&&S.npc.food;if(F&&F.on){if(R0.food8&&!F.pend){F.pend=F.on;F.on=null}else foodEnd8();save()}}}catch(e){}return r}}
function foodEnd8(){const F=S&&S.npc&&S.npc.food;if(F&&F.on){F.on=null;try{clamp()}catch(e){}const s=stats();S.hp=Math.min(S.hp,s.HP);S.mp=Math.min(S.mp,s.MP)}}
{const _st=stats;stats=function(){const s=_st.apply(this,arguments);if(!foodActive8())return s;const R=NPC8CFG.recipes.find(x=>x.id===S.npc.food.on);if(!R)return s;const o=Object.assign({},s),p=NPC8CFG.food.pct+(typeof lifeFoodB6==='function'?lifeFoodB6():0);
  if(R.k==='EXP')o.EXP=(o.EXP||0)+p;else if(R.k==='DEF'){o.DEF=Math.round(o.DEF*(1+p/100));o.MRES=Math.round(o.MRES*(1+p/100))}else o[R.k]=Math.round(o[R.k]*(1+p/100));return o}}
NPCBODY.inn.intel=function(){const op=openAreas8();
  return `<p class="sub">瑪莎從旅人那裡聽來的消息（只談已經去過的地方）。</p>${op.map(a=>{const A=AREAS[a],lo=A.base,ev=(V6.EVT||[]).filter(e=>lo>=e.lo&&lo<=e.hi).slice(0,10);let tr='';try{const t=BTRAIT[weekTrait(A.boss)];if(t)tr=`本週霧淵首領特性【${t.n}】`}catch(e){}
    const st=NST.filter(q=>nstState(q)==='new'&&q.ch<=S.main.ch).map(q=>q.npc);
    return `<div class="gsec"><b>${A.n}　<small class="sub">Lv.${A.lv}</small></b><span class="subl">◆ 可能遇到的事件：${ev.map(e=>e.n.replace(/^.*・/,'')).join('、')||'—'}</span><span class="subl">◆ 稀有蹤跡出現時，${A.mobs.map(k=>S.dex&&S.dex.m[k]?MOBS[k].n:'？？？').join('、')} 可能以稀有個體現身（較易掉裝備）</span>${tr?`<span class="subl">◆ ${tr}</span>`:''}</div>`}).join('')}
    ${(()=>{const st=[...new Set(NST.filter(q=>nstState(q)==='new').map(q=>q.npc))];return st.length?`<div class="gsec"><b>鎮上的傳聞</b><span class="sub">${st.join('、')} 最近好像有心事。</span></div>`:''})()}`};

/* ============================== 艾德溫：技能教學、職業試煉、戰鬥木樁 ============================== */
NPCTABS.temple=[['職業',[['adv','轉職'],['skill','技能教學・配置']]],['重置',[['reset','屬性・天賦重置']]],['挑戰',[['trial8','職業試煉'],['dummy','戰鬥木樁']]]];
NPCBODY.temple.skill=function(){const jn=JOBN[job6()],L=(V6.LOAD||[]).filter(r=>r.job===jn),nm=k=>SK[k]?SK[k].n:k;
  return `<div class="gsec"><b>技能教學</b><span class="sub">自動戰鬥時，主動技能依 1→2→3 的順序檢查，第一個符合條件、MP 足夠、冷卻完成的就施放；都不行時用零 MP 的基礎技。</span>
    <span class="sub">每招最多兩個條件（例如「敵身上沒有主要狀態」「MP 保留 20%」），用來避免重複上狀態或把 MP 花光。被動技能裝上就生效。</span>
    <span class="sub">零 MP 基礎技命中時會回復最大 MP 2%（法師、大魔導士、咒術師用自己的回魔方式）。</span></div>
    <div class="gsec"><b>${jn}的推薦配置</b>${L.map(r=>`<span class="subl">◆ ${r.style}：${[r.base,...r.a].map(nm).join(' → ')}｜被動 ${r.p.map(nm).join('、')}</span>`).join('')||'<span class="sub">—</span>'}<span class="sub">配置與角色頁是同一份；尚未學會的技能會自動跳過。</span></div>
    <button class="btn pri" data-a="npcGo" data-v="char:skill">前往技能配置</button>`};
/* 隔離戰鬥：開始前備份存檔，結束後完整還原（不消耗道具、不給經驗、掉落、任務進度） */
let ISO8=null,DUMMYREP8=null;
function isoStart8(kind,mob,rank){if(busy8()){toast('冒險途中不能挑戰');return false}if(!MOBS[mob]){toast('找不到對手');return false}
  ISO8={kind,snap:JSON.stringify(S),acts:0,dmg0:0,sk:{},t0:Date.now(),mob};closeM();TAB='adv';
  RUN={area:Math.min(AREAS.length-1,Math.max(0,S.main.ch)),trial:true,iso:kind,nm:false,step:0,nodes:['boss'],loot:{gold:0,exp:0,items:[]},view:{type:'start'}};
  startBattle(mob,rank||'boss');if(!B){RUN=null;ISO8=null;render();return false}
  if(kind==='dummy'){B.name='訓練木樁';B.hp=B.max=1e9;B.atk=1;B.mag=1;B.def=Math.round((B.def||0));(B.adds||[]).length=0}
  render();return true}
function isoRestore8(){if(!ISO8)return;const k=ISO8.kind,snap=ISO8.snap;S=JSON.parse(snap);EFC=null;ISO8=null;return k}
function isoEnd8(res){if(!ISO8)return;const k=ISO8.kind,I=ISO8;let rep=null;
  if(k==='dummy'){const dealt=B?Math.max(0,1e9-B.hp):0,sec=(Date.now()-I.t0)/1000;rep={acts:I.acts,dmg:dealt,per:I.acts?Math.round(dealt/I.acts):0,sec:+sec.toFixed(1),sk:I.sk}}
  isoRestore8();B=null;RUN=null;
  if(k==='dummy')DUMMYREP8=rep;
  if(k==='jt'&&res==='win'){const N=N8();N.jt=N.jt||{};const first=!N.jt[S.adv];N.jt[S.adv]=1;toast(first?'職業試煉首次通過！獲得稱號':'職業試煉通過（重複挑戰不再給獎勵）')}
  else if(k==='jt')toast('試煉失敗。角色狀態已還原');
  TAB='town';save();render();TPTAB=k==='dummy'?'dummy':'trial8';openM('temple')}
{const _w=win;win=function(){if(!(RUN&&RUN.iso))return _w.apply(this,arguments);if(RUN.iso==='dummy')return;const r=_w.apply(this,arguments);if(!B&&ISO8)isoEnd8('win');return r}}
{const _l=lose;lose=function(){if(RUN&&RUN.iso&&ISO8)return isoEnd8('lose');return _l.apply(this,arguments)}}
{const _f=finish;finish=function(){if(RUN&&RUN.iso){if(ISO8)return isoEnd8('quit');RUN=null;B=null;TAB='town';render();return}foodEnd8();return _f.apply(this,arguments)}}
{const _l2=lose;lose=function(){if(!(RUN&&RUN.iso))foodEnd8();return _l2.apply(this,arguments)}}
{const _sv=save;save=function(){if(ISO8)return;return _sv.apply(this,arguments)}}
{const _ui=useItem6;useItem6=function(k,inB){if(ISO8&&inB){toast('試煉與木樁不能使用道具');return false}return _ui.apply(this,arguments)}}
{const _pp=pPost7;pPost7=function(){const r=_pp.apply(this,arguments);try{if(ISO8&&B){ISO8.acts++;if(ISO8.kind==='dummy'&&ISO8.acts>=NPC8CFG.dummy.acts)setTimeout(()=>{if(ISO8&&ISO8.kind==='dummy')isoEnd8('done')},50)}}catch(e){}return r}}
{const _us=useSkill6;useSkill6=function(k){if(ISO8)ISO8.sk[k]=(ISO8.sk[k]||0)+1;return _us.apply(this,arguments)}}
MOBS.dummy8=Object.assign({},MOBS[AREAS[0].mobs[0]],{n:'訓練木樁',field:1});
NPCBODY.temple.dummy=function(){const R=DUMMYREP8;
  return `<div class="gsec"><b>戰鬥木樁</b><span class="sub">對木樁打 ${NPC8CFG.dummy.acts} 次行動，看看目前配置的輸出。不消耗道具，不給經驗、掉落或任務進度；結束後角色狀態完全還原。</span>
    <button class="btn pri" data-a="dummy8" ${busy8()?'disabled':''}>開始測試</button></div>
    ${R?`<div class="gsec"><b>上次結果</b><span class="subl">◆ 行動 ${R.acts} 次、總傷害 ${R.dmg}、平均每次 ${R.per}、耗時 ${R.sec} 秒</span><span class="subl">◆ 施放：${Object.entries(R.sk).map(([k,n])=>`${SK[k]?SK[k].n:k}×${n}`).join('、')||'—'}</span></div>`:''}`};
ACT.dummy8=function(){isoStart8('dummy','dummy8','boss')};
NPCBODY.temple.trial8=function(){if(!S.adv)return `<div class="gsec"><b>職業試煉</b><span class="sub">轉職後才能挑戰。</span></div>`;const N=N8(),done=N.jt&&N.jt[S.adv],top=jtFoe8();
  return `<div class="gsec"><b>${ADV[S.adv].n}的職業試煉</b><span class="sub">與目前最深區域的首領（${MOBS[top]?MOBS[top].n:'—'}）單挑。可以反覆挑戰；首次通過獲得稱號「${ADV[S.adv].n}試煉者」。不給經驗、金幣與掉落，結束後角色狀態還原。</span>
    ${done?'<span class="subl up">◆ 已通過</span>':''}<button class="btn pri" data-a="jt8" ${busy8()?'disabled':''}>挑戰試煉</button></div>`};
function jtFoe8(){const op=openAreas8().filter(i=>S.cleared&&S.cleared[i]);const a=op.length?op[op.length-1]:0;return AREAS[a].boss}
ACT.jt8=function(){if(!S.adv)return;isoStart8('jt',jtFoe8(),'boss')};
/* 職業試煉稱號（成就） */
for(const k in ADV)ACH.push({id:'jt_'+k,cat:'職業',n:ADV[k].n+'試煉者',d:`通過${ADV[k].n}的職業試煉`,c:()=>!!(S.npc&&S.npc.jt&&S.npc.jt[k]),rw:{}});

/* ============================== 占星師：圖鑑、掉落來源、稀有怪預報、事件情報 ============================== */
NPCTABS.altar=[['星象',[['fort','每日占卜'],['rare','稀有怪預報']]],['情報',[['drop','首領套裝'],['src','掉落來源'],['event','特殊事件']]],['圖鑑',[['dex:m','怪物圖鑑'],['dex:g','裝備圖鑑']]]];
NPCBODY.altar.rare=function(){const op=openAreas8(),d=day8(),r=rng8('rare'+d),a=op[Math.floor(r()*op.length)]||0,A=AREAS[a];
  return `<div class="gsec"><b>今日稀有怪預報（${d}）</b><span class="sub">星象指向【${A.n}】。在那裡遇到「稀有蹤跡」時，下列魔物可能以稀有個體現身，擊敗較易掉裝備。</span>
    ${A.mobs.map(k=>`<span class="subl">◆ ${S.dex&&S.dex.m[k]?MOBS[k].n:'？？？'}</span>`).join('')}<span class="sub">預報只是提示，不改變遭遇機率，也不保證出現。</span></div>`};
NPCBODY.altar.event=function(){const op=openAreas8();return `<p class="sub">各地探索時可能遇到的特殊事件。已生成的岔路不會因此改變。</p>${op.map(a=>{const A=AREAS[a],ev=(V6.EVT||[]).filter(e=>A.base>=e.lo&&A.base<=e.hi);
  return `<div class="gsec"><b>${A.n}</b>${ev.map(e=>`<span class="subl">◆ ${e.n.replace(/^.*・/,'')}：${e.a}→${e.ra}</span>`).join('')||'<span class="sub">—</span>'}</div>`}).join('')}`};
NPCBODY.altar.src=function(){const op=openAreas8(),zs=[...new Set(op.map(zOfArea8))];
  const mats=zs.flatMap(z=>(V6.MAT||[]).filter(m=>zoneOf(m.lv)===z)).map(m=>`<span class="subl">◆ ${m.n}：${{採集:'採集點、草藥類委託',怪物:'擊敗魔物',分解:'分解裝備',首領:'區域首領'}[m.src]||m.src}</span>`).join('');
  const bosses=op.map(a=>AREAS[a].boss).filter((v,i,x)=>x.indexOf(v)===i);
  const gems='',uq='';
  return `<div class="gsec"><b>素材</b>${mats||'<span class="sub">—</span>'}</div><div class="gsec"><b>基礎晶石</b>${gems}<span class="subl">◆ 巴爾德的鑲嵌工坊：魔晶×3＋礦石×2 製作任一種寶石</span><span class="subl">◆ 蜜可的今日特殊商品：每天 1 顆</span><span class="subl">◆ 每日任務三項全部完成：加贈隨機寶石 1 顆</span><span class="sub">上面這 10 種基礎晶石不會由魔物掉落。</span></div><div class="gsec"><b>晶石（3.0.3）</b><span class="subl">◆ 精英 15%、稀有魔物 40%、區域首領 50% 掉落 1 顆；大區首領必掉 1～2 顆</span><span class="subl">◆ 戰魂、魔導、鷹眼、破滅、血月、疾風、穿透、護體 8 種；等級跟掉落地區走</span><span class="subl">◆ 巴爾德的鑲嵌工坊：3 顆同種同級合成高 1 級（最高 20 級）</span></div>${uq?`<div class="gsec"><b>首領專屬裝備</b>${uq}</div>`:''}
    <div class="gsec"><b>食材</b><span class="sub">${NPC8CFG.ing.map(x=>x[1]).join('、')}：擊敗魔物時有機率掉落（精英、首領較高），蜜可的素材區也有賣。</span></div>`};
/* 圖鑑：魔物依地區篩選並顯示擊敗數；裝備依部位篩選並顯示最高取得品質 */
let DEXAR8='all',DEXSL8='all';
{const _bg=bagAdd;bagAdd=function(g){const r=_bg.apply(this,arguments);try{dexInit();S.dex.gr=S.dex.gr||{};const id=tplId(g.k,Math.floor((g.lv-1)/10)*10+1);if((S.dex.gr[id]??-1)<g.r)S.dex.gr[id]=g.r}catch(e){}return r}}
{const _vd=vDex;vDex=function(){const o=_vd.apply(this,arguments);try{
  if(DEXTAB==='m'){const op=openAreas8(),ms=(DEXAR8==='all'?dexMobs():dexMobs().filter(k=>{const A=AREAS[+DEXAR8];return A&&(A.boss===k||A.mobs.includes(k))}));
    const chips=`<div class="chips"><button class="chip ${DEXAR8==='all'?'on':''}" data-a="dexAr8" data-v="all">全部</button>${op.map(i=>`<button class="chip ${String(i)===String(DEXAR8)?'on':''}" data-a="dexAr8" data-v="${i}">${AREAS[i].n}</button>`).join('')}</div>`;
    const kills=`<div class="list">${ms.filter(k=>S.dex.m[k]).map(k=>`<div class="item"><span class="grow"><b>${MOBS[k].n}</b><span class="sub">Lv${MOBS[k].lv}・已擊敗 ${S.dex.m[k]} 次</span></span></div>`).join('')}</div>`;
    o.b=o.b.replace('<div class="dexg">',chips+'<div class="dexg">');if(DEXAR8!=='all'){o.b=o.b.replace(/<div class="dexg">[\s\S]*$/,'')+`<div class="dexg">${ms.map(k=>{const n=S.dex.m[k],m=MOBS[k];return `<div class="dexc ${n?'':'unk'}">${art('mob_'+k,n?m.n:'？？？','r11')}<b>${n?m.n:'？？？'}</b></div>`}).join('')}</div>`}
    o.b+=`<h3>擊敗紀錄</h3>${kills}`}
  else{const gs=dexGear().filter(id=>DEXSL8==='all'||GEAR[id].slot===DEXSL8),sl=[...new Set(dexGear().map(id=>GEAR[id].slot))];
    o.b=o.b.replace(/<div class="list">[\s\S]*$/,'')+`<div class="chips"><button class="chip ${DEXSL8==='all'?'on':''}" data-a="dexSl8" data-v="all">全部</button>${sl.map(s=>`<button class="chip ${DEXSL8===s?'on':''}" data-a="dexSl8" data-v="${s}">${SLOTS[s]||s}</button>`).join('')}</div>
      <div class="list">${gs.map(id=>{const g=GEAR[id],k=S.dex.g[id],r=(S.dex.gr||{})[id];return `<div class="item ${k?'':'unk'}"><span class="ico c${r!=null?r:0}">${k?gIco(id):'<b>？</b>'}</span><span class="grow"><b>${k?g.n:'？？？'}</b><span class="sub">${SLOTS[g.slot]}・Lv${g.lv}${k&&r!=null?'・最高 '+RAR[r].n:''}</span></span></div>`}).join('')}</div>`}}catch(e){console.error(e)}return o}}
ACT.dexAr8=v=>{DEXAR8=v;drawModal()};ACT.dexSl8=v=>{DEXSL8=v;drawModal()};
/* 舊存檔：只補缺值 */
{const _ld=load;load=function(){const r=_ld.apply(this,arguments);try{if(S&&S.npc&&S.npc.food&&S.npc.food.on){let snap=null;try{snap=localStorage.getItem(KEY+'_run')}catch(e){}if(!snap)S.npc.food.on=null}}catch(e){}return r}}

/* ---------- v21.8 發布前修正 ---------- */
/* 1) 探索、副本、戰鬥中禁止商店交易、倉庫、裝備加工、料理（函式層） */
const BUSYMSG8='冒險途中不能交易、存取倉庫、加工裝備或料理，請先回城';
for(const k of ['buyItem','buyGear','buyN8','buySp8','sellItem','sellGear','sellAll','shopSellGear','shopSellItem','shopSellAll','lbuy','whIn8','whOut8','whItem8',
  'enh','reforge','refine','sockIn','sockOut','gemMake','craft6','bcraft6','dis','disAll','disSel','cook8','ordDo8']){const f=ACT[k];if(typeof f!=='function')continue;ACT[k]=function(){if(busy8()){toast(BUSYMSG8);return}return f.apply(this,arguments)}}
{const g=(fn)=>function(){if(busy8())return {ok:false,why:BUSYMSG8};return fn.apply(this,arguments)};
  sellItemDo=g(sellItemDo);buyN8=g(buyN8);whIn8=g(whIn8);whOut8=g(whOut8);whItem8=g(whItem8);ordDeliver8=g(ordDeliver8);cook8=g(cook8)}
for(const k of ['shop','smith']){const _f=MV[k];MV[k]=function(){const o=_f.apply(this,arguments);if(busy8())o.b=`<div class="gsec"><b style="color:#e8794a">冒險途中</b><span class="sub">${BUSYMSG8}。</span></div>`+o.b;return o}}
/* 2) 訂單不收製作品（避免買素材→製作→交付的循環） */
for(const k8 of ['craft6','bcraft6']){const _c=ACT[k8];if(typeof _c!=='function')continue;ACT[k8]=function(){const before=new Set([...S.gear,...(S.gbox||[])].map(g=>g.u));const r=_c.apply(this,arguments);let made=0;for(const g of [...S.gear,...(S.gbox||[])])if(!before.has(g.u)){g.craft8=1;made++}/* v24.4 成就「巧手」改計裝備製作次數（舊合成工坊已移除） */if(made){if(!S.st)S.st={};S.st.craft=(S.st.craft||0)+1}return r}}
/* 3) 隔離戰鬥期間不同步雲端、不產生存檔碼（重新整理或關閉時，本機存檔仍是開戰前的狀態） */
{const _ap=accPush;accPush=function(){if(ISO8){try{clearTimeout(ACCT);ACCT=setTimeout(accPush,15000)}catch(e){}return}return _ap.apply(this,arguments)}}
{const _ab=accBoot;accBoot=function(){if(ISO8)return;return _ab.apply(this,arguments)}}
{const _sc=saveCode;saveCode=function(){if(ISO8){const cur=S;try{S=JSON.parse(ISO8.snap);return _sc.apply(this,arguments)}finally{S=cur}}return _sc.apply(this,arguments)}}

/* 背景掛機中不能出發冒險、副本、霧淵、試煉（伺服器重播同一套程式，也會擋下） */
{for(const k of ['startRun','startDg','startTower','trial','nstStart']){const f=ACT[k];if(typeof f!=='function')continue;ACT[k]=function(){if(S&&S.idle){toast('背景掛機中不能出發，請先到冒險頁結束掛機');return}return f.apply(this,arguments)}}}
{const f=ACT.idleStart;if(typeof f==='function')ACT.idleStart=function(){if(RUN||B){toast('探索或戰鬥中不能開始掛機');return}return f.apply(this,arguments)}}
/* 惡夢模式（V7.7 重開）：需先通關該區首領；怪物 +10 級；不給任何經驗；金幣 ×1.2；裝備掉落 +1／+2 個百分點；首領稀有以上 +2 個百分點。
   伺服器重播同一套程式，門檻與獎勵都由伺服器判定 */
ACT.startNm=function(v){toast('惡夢模式已關閉');return;const i=+v;if(!(i>=0&&i<AREAS.length)||!S.cleared||!S.cleared[i]){toast('需要先擊敗這個地區的首領，才能挑戰惡夢模式');return}
  if(S&&S.idle){toast('背景掛機中不能出發，請先到冒險頁結束掛機');return}if(S.hp<=1){toast('HP 太低，先到旅店休息');return}startRun(i,true)};
{const _sr=startRun;startRun=function(i,nm){return _sr.call(this,i,false)   /* v22.7：惡夢模式關閉 */}}
{const _g=gainExp;gainExp=function(x){if(RUN&&RUN.nm)return;return _g.apply(this,arguments)}}   /* 惡夢中任何來源（戰鬥、事件、完成獎勵）都不給經驗 */

/* ============================== v24.6 生活職業：採集、製藥、鍛造、料理（Lv.1～50） ==============================
   經驗只來自原本就有的操作（採集點、蜜可製藥、巴爾德製作／首領裝備製作／強化、瑪莎料理），不新增亂數。
   加成：採集每 10 級單次產量 +1；製藥每級製作費 -1%；鍛造每 10 級強化成功率 +1 百分點；料理每 10 級料理效果 +1%。
   只在 24.6 規則生效（舊紀錄重播不加經驗、不給加成）。存檔 S.life={g,a,s,c}（累計經驗） */
const LIFE6=[['g','採集','採','探索中的採集點','單次採集量 +1／每 10 級'],['a','製藥','藥','在蜜可製作藥品','製作費 -1%／每級'],
  ['s','鍛造','鍛','在巴爾德製作裝備、首領裝備、強化','強化成功率 +1 百分點／每 10 級'],['c','料理','廚','在瑪莎做料理','料理效果 +1%／每 10 級']];
const LIFE_MAX6=50,lifeNeed6=L=>20*L;
function lifeExp6(k){return Math.max(0,+(S&&S.life&&S.life[k])||0)}
function lifeLvOf6(x){let L=1;while(L<LIFE_MAX6&&x>=lifeNeed6(L)){x-=lifeNeed6(L);L++}return {L,x,need:L<LIFE_MAX6?lifeNeed6(L):0}}
function lifeLv6(k){return rule246()?lifeLvOf6(lifeExp6(k)).L:1}
function lifeGain6(k,v){if(!S||!rule246()||!(v>0))return;S.life=S.life||{};const a=lifeLvOf6(lifeExp6(k)).L;S.life[k]=lifeExp6(k)+Math.round(v);const b=lifeLvOf6(S.life[k]).L;
  if(b>a){const n=(LIFE6.find(x=>x[0]===k)||[])[1];try{toast(`生活職業：${n} 升到 Lv.${b}`)}catch(e){}}}
const lifeGatherB6=()=>Math.floor(lifeLv6('g')/10),lifeEnhB6=()=>Math.floor(lifeLv6('s')/10),lifeFoodB6=()=>Math.floor(lifeLv6('c')/10);
/* 製藥：製作費依等級打折（介面與扣款都走 brewInfo8） */
{const _bi=brewInfo8;brewInfo8=function(id){const I=_bi(id);if(I&&rule246()){const L=lifeLv6('a');if(L>1)I.fee=Math.max(0,Math.ceil(I.fee*(100-L)/100))}return I}}
{const _b=brew8;brew8=function(id,n){const r=_b(id,n);try{if(r&&r.ok){const I=brewInfo8(id);lifeGain6('a',(4+2*I.z)*n)}}catch(e){}return r}}
{const _c=cook8;cook8=function(id){const r=_c(id);try{if(r&&r.ok)lifeGain6('c',30)}catch(e){}return r}}
/* 鍛造：成功扣到金幣才算一次（失敗或檢查不過不給經驗） */
for(const [a,f] of [['craft6',()=>{const g=S.gear[S.gear.length-1];return 15+3*zoneOf(g?g.lv:S.lv)}],['bcraft6',()=>{const g=S.gear[S.gear.length-1];return 50+5*zoneOf(g?g.lv:S.lv)}],['enh',()=>4]]){
  const o=ACT[a];if(typeof o!=='function')continue;ACT[a]=function(){const g0=S.gold,n0=S.gear.length;const r=o.apply(this,arguments);try{if(a==='enh'?S.gold<g0:S.gear.length>n0)lifeGain6('s',f())}catch(e){}return r}}
function lifePanel6(){if(!rule246())return '';return `<div class="panel"><h3>生活職業</h3>${LIFE6.map(([k,n,ch,how,perk])=>{const o=lifeLvOf6(lifeExp6(k)),pct=o.need?Math.floor(o.x*100/o.need):100;
  return `<div class="gsec"><b><span class="styb" style="--sc:#d9ae4c"><i>${ch}</i></span>${n}　Lv.${o.L}${o.L>=LIFE_MAX6?'（已滿）':''}</b><div class="lifebar"><i style="width:${pct}%"></i></div><span class="sub">${o.need?`${o.x}／${o.need}・`:''}來源：${how}</span><span class="sub">加成：${perk}（目前 ${k==='g'?'+'+lifeGatherB6():k==='a'?'-'+(o.L>1?o.L:0)+'%':k==='s'?'+'+lifeEnhB6():'+'+lifeFoodB6()+'%'}）</span></div>`}).join('')}</div>`}
(()=>{const st=document.createElement('style');st.textContent='.lifebar{height:5px;border-radius:3px;background:rgba(255,255,255,.08);margin:4px 0 2px;overflow:hidden}.lifebar i{display:block;height:100%;background:var(--gold,#d9ae4c)}';document.head.appendChild(st)})();
/* v24.6 生活職業專屬配方：只有生活職業做得出來，成品是可交易的既有素材（交易所白名單內，不新增道具）。
   需要該區已解鎖、生活等級 ≥ 5×(區域+1)；批次 1／5／10；先全部檢查再扣，失敗不扣任何東西。 */
const LIFEREC6={a:{n:'魔晶萃取',in:[[2,6]],out:[3,1],fee:z=>5*(z+1),exp:z=>4+2*z},s:{n:'強化石精煉',in:[[1,8],[3,2]],out:[5,1],fee:z=>10*(z+1),exp:z=>10+3*z}};
const lifeRecLv6=z=>5*(z+1);
function lifeCraft6(k,z,n){const R=LIFEREC6[k];if(!rule246()||!R)return {ok:false,why:'無法製作'};if(busy8())return {ok:false,why:BUSYMSG8};
  if(![1,5,10].includes(n)||!Number.isInteger(z)||z<0||z>9)return {ok:false,why:'數量不正確'};if(!shopZones8().includes(z))return {ok:false,why:'這個區域還沒解鎖'};
  if(lifeLv6(k)<lifeRecLv6(z))return {ok:false,why:`需要${(LIFE6.find(x=>x[0]===k)||[])[1]} Lv.${lifeRecLv6(z)}`};
  const g=R.fee(z)*n;for(const [c,q] of R.in){const m=matId(z,c);if((S.items[m]|0)<q*n)return {ok:false,why:`${inm8(m)}不足`}}if(!(S.gold>=g))return {ok:false,why:`需要 ${g} G`};
  S.gold-=g;for(const [c,q] of R.in){const m=matId(z,c);S.items[m]-=q*n;if(S.items[m]<=0)delete S.items[m]}const o=matId(z,R.out[0]);S.items[o]=(S.items[o]||0)+R.out[1]*n;lifeGain6(k,R.exp(z)*n);return {ok:true,o,got:R.out[1]*n,g}}
ACT.life6=function(v){const m=/^([as])\|(\d)\|(\d{1,2})$/.exec(String(v));if(!m){toast('無法製作');return}const r=lifeCraft6(m[1],+m[2],+m[3]);if(!r.ok){toast(r.why);return}toast(`做好了 ${inm8(r.o)}×${r.got}（-${r.g} G）`);save();render()};
function lifeRecHtml6(){const zs=shopZones8().slice().sort((a,b)=>b-a);const own=m=>S.items[m]|0;let h='';
  for(const k of ['a','s']){const R=LIFEREC6[k],L=lifeLv6(k),ok=zs.filter(z=>L>=lifeRecLv6(z)).slice(0,3),nx=zs.filter(z=>L<lifeRecLv6(z)).pop();
    h+=`<div class="gsec"><b>${R.n}</b>${ok.map(z=>{const ins=R.in.map(([c,q])=>`${inm8(matId(z,c))}×${q}（持有 ${own(matId(z,c))}）`).join('＋'),can=n=>!busy8()&&R.in.every(([c,q])=>own(matId(z,c))>=q*n)&&S.gold>=R.fee(z)*n;
      return `<div class="item"><span class="grow"><b>${inm8(matId(z,R.out[0]))}×${R.out[1]}</b><span class="sub">${ins}＋${R.fee(z)} G</span></span><span class="row">${[1,5,10].map(n=>`<button class="btn sm ${n===1?'pri':''}" data-a="life6" data-v="${k}|${z}|${n}" ${can(n)?'':'disabled'}>×${n}</button>`).join('')}</span></div>`}).join('')||`<span class="sub">需要 Lv.${lifeRecLv6(0)} 才能製作。</span>`}${nx!=null&&ok.length?`<span class="sub">下一區（${zoneN6(nx)}）需要 Lv.${lifeRecLv6(nx)}</span>`:''}</div>`}
  return `<h3 style="margin-top:8px">專屬配方</h3>${h}<p class="sub">${busy8()?'冒險途中不能製作。':'成品可以自己用，也可以在交易所賣給其他玩家。'}</p>`}
{const _lp=lifePanel6;lifePanel6=function(){const h=_lp();return h?h.replace(/<\/div>$/,lifeRecHtml6()+'</div>'):h}}

/* ============================== v24.6 組隊副本（好友快照） ==============================
   進副本前可以借 1 位好友或同公會成員的角色（伺服器從對方的正式角色讀出等級與職業，放進 HELP6；客戶端不能自己指定）。
   有隊友時：不能帶傭兵（露娜／蓋爾）、魔物 HP ×1.5、首領多一次稀有以上裝備判定；隊友依傷害分經驗（同傭兵規則）。只在 24.6 規則生效 */
var HELP6=null,HELPSEL6=0,HELPC6=null;
const HELPROLE6={tank:'坦克',heal:'治療',dps:'輸出'},HELPMUL6=1.5;
const helpOk6=h=>!!h&&typeof h==='object'&&Number.isInteger(h.lv)&&h.lv>=1&&h.lv<=100&&typeof h.n==='string'&&/^(tank|heal|dps)$/.test(h.role)&&/^[a-z]{3,12}$/.test(h.cls||'');
const helpOn6=()=>!!(RUN&&RUN.help&&RUN.dg&&rule246());
{const _sd=startDg;startDg=function(){const r=_sd.apply(this,arguments);try{if(RUN&&RUN.dg&&rule246()&&helpOk6(HELP6)&&!RUN.help)RUN.help={n:HELP6.n.slice(0,16),lv:HELP6.lv,cls:HELP6.cls,role:HELP6.role}}catch(e){}return r}}
{const _mk=mkAlly;mkAlly=function(){if(!helpOn6())return _mk.apply(this,arguments);const h=RUN.help,s=stats(),pw=Math.max(s.ATK,s.MAG),r=Math.max(.6,Math.min(1.2,h.lv/Math.max(1,S.lv)));
  const pk=['portrait_class_'+h.cls+'_m','class_'+h.cls+'_m'].find(k=>typeof ARTSET!=='undefined'&&ARTSET&&ARTSET.has(k))||'portrait_npc_gale';
  const o={id:'help',n:h.n,role:h.role,pk,cd:0,merc:1};
  if(h.role==='tank')return Object.assign(o,{max:Math.round(s.HP*1.2*r),pw:pw*.45*r,def:s.DEF*1.2*r});
  if(h.role==='heal')return Object.assign(o,{max:Math.round(s.HP*.8*r),pw:pw*.35*r,def:s.DEF*.7*r,heal:.12*r});
  return Object.assign(o,{max:Math.round(s.HP*.9*r),pw:pw*.7*r,def:s.DEF*.9*r})}}
{const _aa=allyAct;allyAct=function(){const A=B&&B.ally;if(!A||A.id!=='help')return _aa.apply(this,arguments);if(A.hp<=0||B.allyTurn===B.turn||B.hp<=0)return;B.allyTurn=B.turn;const s=stats();A.cd=Math.max(0,A.cd-1);
  const hit=(p,nm)=>{let d=A.pw*p*100/(100+B.def*(1+fbSum('def')))*(.9+Math.random()*.2);d=capB(Math.max(1,Math.round(d)));if(B.fshield>0){const ab=Math.min(B.fshield,d);B.fshield-=ab;d-=ab}B.hp=Math.max(0,B.hp-d);dsrc(A.n,d);B.allyDmg=(B.allyDmg||0)+d;bossPhase();B.allyD=d;blog(`${A.n}${nm}，造成 ${d} 傷害`)};
  if(A.role==='heal'&&S.hp<s.HP*.5&&!A.cd){const h=Math.round(s.HP*A.heal);S.hp=Math.min(s.HP,S.hp+h);A.cd=3;B.allyH=h;blog(`${A.n}為你治療，回復 ${h} HP`);return}
  if(A.role==='tank'&&!A.cd&&Math.random()<.5){A.cd=3;B.taunt=2;blog(`${A.n}擋在你身前，吸引魔物攻擊`);return}
  if(B.turn%3===0)hit(A.role==='dps'?1.8:1.4,'施展技能');else hit(1,'發動攻擊')}}
{const _sb=startBattle;startBattle=function(){const r=_sb.apply(this,arguments);try{if(B&&helpOn6()&&!B.help6){B.help6=1;for(const f of [B,...(B.adds||[])]){f.max=Math.round(f.max*HELPMUL6);f.hp=Math.round(f.hp*HELPMUL6)}}}catch(e){}return r}}
{const _sp=spoil;spoil=function(){const bs=!!(B&&!B.spoiled&&!B.summon7&&B.kind==='boss'&&helpOn6());const r=_sp.apply(this,arguments);try{if(bs){const g=rollGear(0,2);if(g)blog(`組隊獎勵：額外獲得【${gearName(g)}】`)}}catch(e){}return r}}
/* 副本入口：選隊友（候選名單由伺服器提供：好友＋同公會） */
async function helpLoad6(){if(HELPC6&&HELPC6.ld)return;HELPC6={ld:1};let r;try{r=await onlApi('party/cands',{})}catch(e){r={s:0}}HELPC6=r&&r.s===200?{list:(r.j&&r.j.list)||[],day:r.j&&r.j.day,t:Date.now()}:{err:1,t:Date.now()};try{render()}catch(e){}}
function helpPick6(){if(!rule246())return '';const C=HELPC6;if(!C||(!C.ld&&Date.now()-C.t>60000)){helpLoad6();return '<div class="gsec"><b>組隊</b><span class="sub">讀取好友名單……</span></div>'}
  if(C.ld)return '<div class="gsec"><b>組隊</b><span class="sub">讀取好友名單……</span></div>';
  const L=C.list||[],sel=L.find(x=>x.id===HELPSEL6)?HELPSEL6:0;
  return `<div class="gsec"><b>組隊（借用好友或公會成員的角色）</b><div class="party">${[{id:0},...L].map(x=>`<button class="btn ${sel===x.id?'on':''}" data-a="helpSel6" data-v="${x.id}">${x.id?`<b>${esc(x.n)}</b><span class="sub">Lv.${x.lv} ${esc((typeof JOBN!=='undefined'&&JOBN[x.cls])||x.cls)}・${HELPROLE6[x.role]}</span>`:'<b>不借人</b><span class="sub">可帶傭兵</span>'}</button>`).join('')}</div>
    <span class="sub">${C.err?'暫時讀不到好友名單（需要登入線上角色）。':L.length?`有隊友時：不能帶露娜／蓋爾、魔物 HP ×${HELPMUL6}、首領多掉一件稀有以上裝備。被借用的玩家每天最多領 ${C.day||5} 次支援獎勵。`:'還沒有好友或公會成員可以借用。'}</span></div>`}
ACT.helpSel6=function(v){HELPSEL6=+v||0;render()};
/* 副本下一段會重建 RUN：隊友沿用到整個副本結束 */
{const _de=dgEnter;dgEnter=function(){const h=RUN&&RUN.help;const r=_de.apply(this,arguments);try{if(h&&RUN&&RUN.dg)RUN.help=h}catch(e){}return r}}

/* ============================== v24.6 兩人即時共鬥首領 ==============================
   兩位玩家同時打同一區的首領（HP ×2.2）。各自用單機版引擎戰鬥；伺服器每段把隊友的累計傷害以 coopSync 寫進紀錄（客戶端不能送），
   首領 HP 扣掉兩人合計傷害。房主先開打決定首領 HP，隊員隨後進場。只在 24.6 規則、伺服器權威探索（play）下有效 */
var COOP6=null,COOPV6=null,COOPR6=null,COOPSEL6=0,COOPF6=null;
const COOPMUL6=2.2,COOPMUL6M=1.3;   /* 3.0.2：地圖精英／稀有／區域首領共鬥 HP ×1.3（模擬：劍士＋法師打鏽蝕守衛 10 場贏 4 場）；大區首領維持 ×2.2 */
const coopOk6=c=>!!c&&typeof c==='object'&&Number.isInteger(c.room)&&c.room>0&&Number.isInteger(c.area)&&c.area>=0&&c.area<AREAS.length&&typeof c.n==='string'&&(c.tgt==null||typeof c.tgt==='string');
/* 3.0.2：共鬥目標。'' = 大區首領；'地點|格位' = 地圖上的精英（E）／稀有（S）／區域首領（B） */
function coopTgt6(a,t){if(!t)return null;const [l,sl]=String(t).split('|').map(Number);const X=(typeof mapSlots6==='function'?mapSlots6(a,l):null||[])||[];const x=X[sl];return x&&x.id&&['E','S','B'].includes(x.k)?x:null}
function coopTgtL6(a){const out=[];for(let l=0;l<6;l++){const P=(typeof mapSlots6==='function'&&mapSlots6(a,l))||[];P.forEach((x,i)=>{if(x&&x.id&&['E','S','B'].includes(x.k)&&MOBS[x.id])out.push({t:l+'|'+i,n:(x.k==='E'?'精英':x.k==='S'?'稀有':'首領')+'・'+MOBS[x.id].n+' Lv.'+x.lv})})}return out}
function coopTgtN6(a,t){if(!t){try{return (MOBS[AREAS[a].boss]||{}).n||AREAS[a].n+'首領'}catch(e){return '首領'}}const x=coopTgt6(a,t);return x&&MOBS[x.id]?MOBS[x.id].n:'目標'}
ACT.coopStart=function(v){const a=+v;if(!rule246()||!coopOk6(COOP6)||COOP6.area!==a||RUN||B)return;if(S.hp<=1){toast('HP 太低，先到旅店休息');return}const A=AREAS[a];if(!A||!A.boss)return;
  const X=coopTgt6(a,COOP6.tgt);if(COOP6.tgt&&!X)return;
  try{closeM()}catch(e){}TAB='adv';COOPV6=null;RUN={area:a,coop:COOP6.room,step:0,nodes:['boss'],loot:{gold:0,exp:0,items:[]},view:{type:'start'}};
  if(X){RUN.fLv=X.lv;try{startBattle(X.id,X.k==='E'?'elite':'boss')}finally{RUN.fLv=null}if(B&&X.k==='E'){B.el36=1;B.max=B.hp=Math.round(B.max*ELITE36.hp);B.atk=Math.round(B.atk*ELITE36.atk);B.mag=Math.round(B.mag*ELITE36.atk)}if(B&&X.k==='S'){B.mid7=1;B.name='稀有・'+B.m.n}}else startBattle(A.boss,'boss');
  if(B){B.ally=null;B.coop=COOP6.room;B.coopId=B.id;B.coopN=COOP6.n.slice(0,16);B.coopPart=0;const mx=COOP6.max>0?COOP6.max:Math.round(B.max*(X?COOPMUL6M:COOPMUL6));B.max=mx;B.hp=mx;COOPV6={d:0,max:mx,dead:0};blog(`與 ${B.coopN} 一起挑戰【${B.name}】！首領 HP 由兩人共同削減`)}save();render()};
ACT.coopSync=function(v){if(!B||!B.coop)return;const sv=String(v==null?'':v).split('|');if(sv[1]==='1'&&!B.coopDead){B.coopDead=1;blog(`${B.coopN} 倒下了！首領的攻擊全部衝著你來`)}const p=Math.max(0,Math.floor(+sv[0]||0));if(!(p>B.coopPart))return;coopMain6();const d=p-B.coopPart;B.coopPart=p;B.hp=Math.max(0,B.hp-d);blog(`${B.coopN} 造成 ${d} 傷害`);try{dsrc(B.coopN,d)}catch(e){}
  if(B.hp<=0&&!(B.adds||[]).some(f=>f.hp>0)){try{winSoon(1350)}catch(e){}}};
/* 3.0.2 修正：首領召喚的小怪被選為主目標時（swapFoe），共鬥首領的血量、結算都要找回首領本身 */
function coopBoss6(){if(!B||!B.coop)return null;if(!B.coopId||B.id===B.coopId)return B;return (B.adds||[]).find(f=>f.id===B.coopId)||B}
function coopMain6(){try{if(B&&B.coop&&B.coopId&&B.id!==B.coopId){const i=(B.adds||[]).findIndex(f=>f.id===B.coopId&&f.hp>0);if(i>=0)swapFoe(i)}}catch(e){}}
function coopView6(){try{if(B&&B.coop){const T=coopBoss6();COOPV6={d:Math.max(0,T.max-T.hp-(B.coopPart||0)),max:T.max,dead:S.hp<=0?1:0}}}catch(e){}return COOPV6}
const COOPMIN6=.1;   /* 共鬥參與門檻：自己造成的傷害至少占首領 HP 10% 才有獎勵（防止掛機蹭寶） */
{const _sp=spoil;spoil=function(){try{if(B&&B.coop&&!B.spoiled&&(!B.coopId||B.id===B.coopId)){const d=Math.max(0,B.max-Math.max(0,B.hp)-(B.coopPart||0));COOPV6={d,max:B.max,dead:0,win:1};if(d<B.max*COOPMIN6){B.spoiled=1;blog(`你造成的傷害不到首領 HP 的 ${Math.round(COOPMIN6*100)}%，這次沒有獎勵`);return}}}catch(e){}return _sp.apply(this,arguments)}}
{const _lo=lose;lose=function(){try{if(RUN&&RUN.coop){coopView6();COOPV6=Object.assign({},COOPV6||{},{dead:1})}}catch(e){}return _lo.apply(this,arguments)}}
/* 冒險頁：共鬥房間卡片（線上 API，不進遊戲紀錄） */
async function coopApi6(path,body){let r;try{r=await onlApi(path,body||{})}catch(e){r={s:0,j:{}}}return r}
async function coopLoad6(){if(COOPR6&&COOPR6.ld)return;const old=COOPR6;COOPR6=Object.assign({},old||{},{ld:1});const r=await coopApi6('coop/list');COOPR6=r.s===200?{room:r.j.room,t:Date.now()}:{err:1,t:Date.now()};try{if(TAB==='adv'&&!B)render()}catch(e){}}
const COOPERR6={'not friend':'只能邀請好友或同公會成員','in room':'你已經有一個共鬥房間','partner busy':'對方正在別的共鬥房間','not cleared':'兩人都要先打倒這一區的首領','wait host':'請等房主先開打','bad state':'房間狀態已改變，請重新整理','expired':'房間已過期'};
async function coopDo6(path,body){const r=await coopApi6(path,body);if(r.s!==200){toast(COOPERR6[(r.j||{}).error]||('共鬥：'+((r.j||{}).error||'連線失敗')));}COOPR6=null;coopLoad6()}
function coopCard6(){if(!rule246())return '';if(coopOk6(COOP6)&&!RUN&&!B&&typeof AUTH!=='undefined'&&AUTH.worker)return `<div class="panel"><button class="btn pri" data-a="coopStart" data-v="${COOP6.area}">共鬥開打</button></div>`;   /* 伺服器重播：開打按鈕依伺服器給的房間資料出現（畫面檢查用） */
  if(typeof onlApi!=='function'||!(typeof AUTH!=='undefined'&&AUTH.on))return '';const R=COOPR6;if(!R||(!R.ld&&Date.now()-R.t>4000))coopLoad6();
  const rm=R&&R.room;let b='';
  if(!rm){const C=HELPC6;if(!C||(!C.ld&&Date.now()-C.t>60000))helpLoad6();const L=(C&&C.list)||[],areas=AREAS.map((a,i)=>i).filter(i=>areaOpen6(i));
    if(!COOPF6||!L.some(x=>x.id===COOPF6.f))COOPF6={f:L[0]?L[0].id:0,a:areas.length?areas[areas.length-1]:-1,t:''};
    const TL=COOPF6.a>=0?[...(S.cleared&&S.cleared[COOPF6.a]?[{t:'',n:'大區首領・'+coopTgtN6(COOPF6.a,'')}]:[]),...coopTgtL6(COOPF6.a)]:[];if(!TL.some(x=>x.t===COOPF6.t))COOPF6.t=TL[0]?TL[0].t:null;
    b=L.length&&areas.length?`<div class="chips">${L.map(x=>`<button class="chip ${COOPF6.f===x.id?'on':''}" data-a="coopF6" data-v="f${x.id}">${esc(x.n)} Lv.${x.lv}</button>`).join('')}</div><div class="chips">${areas.map(i=>`<button class="chip ${COOPF6.a===i?'on':''}" data-a="coopF6" data-v="a${i}">${esc(AREAS[i].n)}</button>`).join('')}</div><div class="chips">${TL.map(x=>`<button class="chip ${COOPF6.t===x.t?'on':''}" data-a="coopF6" data-v="t${x.t}">${esc(x.n)}</button>`).join('')}</div>${COOPF6.t!=null?`<button class="btn pri" data-a="coopInv6">邀請一起打【${esc(coopTgtN6(COOPF6.a,COOPF6.t))}】</button>`:''}`
      :`<span class="sub">${L.length?'還沒有開放的區域。':'加好友或加入公會後，就能邀請對方一起打。'}</span>`}
  else{const P=esc(rm.partner.n),A=esc(coopTgtN6(rm.area,rm.tgt||''));
    if(rm.state==='wait')b=rm.host?`<span class="sub">已邀請 ${P} 一起打【${A}】，等待對方接受……</span><button class="btn" data-a="coopLeave6" data-v="${rm.id}">取消</button>`:`<span class="sub">${P} 邀請你一起打【${A}】</span><div class="row"><button class="btn pri grow" data-a="coopJoin6" data-v="${rm.id}">接受</button><button class="btn grow" data-a="coopLeave6" data-v="${rm.id}">拒絕</button></div>`;
    else if(rm.state==='ready')b=rm.host?`<span class="sub">${P} 已準備好。你開打後，對方就能進場。</span><div class="row"><button class="btn pri grow" data-a="coopStart" data-v="${rm.area}">開打【${A}】</button><button class="btn grow" data-a="coopLeave6" data-v="${rm.id}">解散</button></div>`:`<span class="sub">等待 ${P} 開打【${A}】……</span><button class="btn" data-a="coopLeave6" data-v="${rm.id}">離開</button>`;
    else if(rm.state==='fight')b=`<span class="sub">戰鬥中：首領剩 ${rm.hp!=null?rm.hp:'?'}／${rm.max||'?'}，你造成 ${rm.mine}</span>${!rm.host&&!rm.mine&&!Object.keys(rm.dead||{}).length?`<button class="btn pri" data-a="coopStart" data-v="${rm.area}">進場【${A}】</button>`:''}`}
  if(rm)COOPSEL6=rm.id;
  return `<div class="panel"><h3>兩人共鬥</h3><div class="gsec">${b}<span class="sub">兩人同時在線，一起打精英、稀有或首領（HP：地圖目標 ×${COOPMUL6M}、大區首領 ×${COOPMUL6}；牠和召喚物每次出手隨機攻擊其中一人）；各自結算掉落（自己造成的傷害要占 10% 以上）；共鬥中固定 2 倍速。大區首領要兩人都打倒過才能選。</span></div></div>`}
ACT.coopF6=function(v){const s=String(v||'');COOPF6=COOPF6||{};if(s[0]==='f')COOPF6.f=+s.slice(1);else if(s[0]==='a'){COOPF6.a=+s.slice(1);COOPF6.t=null}else if(s[0]==='t')COOPF6.t=s.slice(1);render()};
ACT.coopInv6=function(){if(!COOPF6||!COOPF6.f||!(COOPF6.a>=0)||COOPF6.t==null)return;coopDo6('coop/create',{friend:COOPF6.f,area:COOPF6.a,tgt:COOPF6.t||''})};
ACT.coopJoin6=function(v){coopDo6('coop/join',{id:+v})};ACT.coopLeave6=function(v){coopDo6('coop/leave',{id:+v})};
{const _va=vAreas;vAreas=function(){const c=coopCard6(),v=_va.apply(this,arguments);return (COOPR6&&COOPR6.room)||/coopStart/.test(c)?c+v:v+c}}   /* 沒有房間時放在地區列表下面，新手先看到冒險地區 */

/* ============================== v24.6 MMO 地圖制（M1）：區域地圖、看得到出沒魔物、點怪開打 ==============================
   一般區域探索（非副本、非試煉、非共鬥）改成地圖：每區 3～4 個地點，列出出沒魔物，點怪開打，打完回地圖。
   每個遭遇照舊推進 RUN.nodes／RUN.step（沿用原本的戰鬥、採集、寶箱、營地、主線、首領程式），所以獎勵、統計與重播規則不變。
   沒有關卡終點與「完成冒險」：想打就打，隨時回城（不發完成獎勵）；每遭遇 8 次記一次「冒險」給每日任務與成就。只在 24.6 規則生效 */
/* 3.0：每個大地區 5 個區域（V6.AREA3），每個區域就是一個地點；魔物 600 種（V6.MOB3）。區域 4 的首領＝主線首領（AREAS[i].boss） */
const AREA36=(V6.AREA3||[]),MOB36=(V6.MOB3||[]);
const MAPLOC6=[0,1,2,3,4].map(j=>(AREA36.find(x=>x.r===0&&x.a===j)||{}).n||'區域'+(j+1));
(function reg36(){for(const m of MOB36){if(MOBS[m.id])continue;const bs=m.k==='B'?1:0;MOBS[m.id]={n:m.n,lv:m.lv,ty:m.ty,sk:[],boss:bs,v6new:1,mech:m.mech||undefined,w30:1};
  try{MVAR[m.id]={n:m.n,lv:m.lv,ty:m.ty,base:m.art,f:m.f,sk:[],el:m.el,boss:bs}}catch(e){}try{MEL[m.id]=m.el}catch(e){}try{RACEOF[m.id]=m.race}catch(e){}}})();
const area36=(i,j)=>AREA36.find(x=>x.r===i&&x.a===j)||{n:'區域',lo:1,hi:2,feat:''};
/* 每個地點固定的魔物格位（與伺服器 FIELD_LAYOUT 相同）。種類與等級由這裡決定，存活／戰鬥中／重生由伺服器決定（全服共用） */
const FIELDLAY6=[0,1,2,3,4,5].map(j=>'N'.repeat(27)+(j>=4?'EE':'E')+'SB'+'GG'),FIELDRES6={N:60,E:300,S:1800,B:900,G:600},FKN6={N:'',E:'精英',S:'稀有',B:'首領'};
function mapSlots6(i,j){const ms=MOB36.filter(m=>m.r===i&&m.a===j),N=ms.filter(m=>m.k==='N'),E=ms.filter(m=>m.k==='E'),S1=ms.find(m=>m.k==='S'),B1=ms.find(m=>m.k==='B'),lay=FIELDLAY6[j]||FIELDLAY6[0];let e=0;
  return [...lay].map((kd,sl)=>{if(kd==='N'){const m=N[Math.min(N.length-1,Math.floor(sl*N.length/27))]||{};return {s:sl,k:kd,id:m.id,lv:m.lv}}   /* 9 種、每種 3 隻成群 */
    if(kd==='E'){const m=E[e++%Math.max(1,E.length)]||{};return {s:sl,k:kd,id:m.id,lv:m.lv}}
    if(kd==='S')return {s:sl,k:kd,id:(S1||{}).id,lv:(S1||{}).lv};
    if(kd==='G')return {s:sl,k:'G',g:sl===lay.length-2?0:1};   /* 0 礦脈、1 藥草叢 */
    return j===4?{s:sl,k:'B',id:AREAS[i].boss,lv:null,main:1}:{s:sl,k:'B',id:(B1||{}).id,lv:(B1||{}).lv}})}
const hidOk36=i=>{const H=AREA36.find(x=>x.r===i&&x.hidden);try{dexInit()}catch(e){}return !!(H&&S.dex&&S.dex.m&&S.dex.m[H.need])};   /* 隱藏區域：打倒指定區域首領後出現 */
function mapLocs6(i){return [0,1,2,3,4].concat(hidOk36(i)?[5]:[]).map(j=>{const sl=mapSlots6(i,j),A3=area36(i,j);return {n:A3.n,lv:A3.lo+'–'+A3.hi,feat:A3.feat,j,slots:sl,mobs:sl.filter(x=>x.k!=='B'&&x.k!=='G').map(x=>x.id),boss:j===4?1:0,hid:j===5?1:0}})}
const mapOn6=()=>!!(RUN&&RUN.map);
{const _sr=startRun;startRun=function(){const pre=RUN;const r=_sr.apply(this,arguments);try{if(RUN&&rule246()&&!(pre&&pre.dg)&&!RUN.dg&&!RUN.nm&&!RUN.tower&&!RUN.trial&&!RUN.coop&&!RUN.iso){RUN.map={loc:0,used:{}};RUN.nodes=[];RUN.forks=[];RUN.ftags=[];RUN.blind=[];RUN.step=-1;RUN.view={type:'map'};save();render()}}catch(e){}return r}}   /* 改完畫面要重畫：伺服器模式的畫面會停在上一次 render 的那一格 */
function mapPush6(t){RUN.nodes.push(t);RUN.forks.push(null);RUN.ftags.push(null);RUN.blind.push(null);if(RUN.nodes.length%8===0)try{track('run')}catch(e){}}
{const _rn=runNext;runNext=function(){if(!mapOn6())return _rn.apply(this,arguments);
  if(RUN.mapq){const t=RUN.mapq;RUN.mapq=null;mapPush6(t);return _rn.apply(this,arguments)}
  if(RUN.step<RUN.nodes.length-1)return _rn.apply(this,arguments);   /* 首領前的確認畫面等：交給原流程 */
  RUN.view={type:'map'};save();render();try{$('#main').scrollTop=0}catch(e){}}}
{const _sp=spoil;spoil=function(){try{if(mapOn6()&&B&&!B.spoiled&&RUN.fcur&&(!RUN.fid||B.id===RUN.fid)){const own=Math.max(0,B.max-Math.max(0,B.hp)-(B.fpart||0));(RUN.fwon=RUN.fwon||[]).push(RUN.fcur);RUN.fcur=0;if(B.fpart>0&&own<B.max*.1){B.spoiled=1;blog('你造成的傷害不到 10%，這次沒有獎勵');return}}}catch(e){}return _sp.apply(this,arguments)}}   /* 一起打：自己傷害 ≥10% 才有獎勵 */
/* 每段回報給伺服器：本次出門打贏的 claim、目前戰鬥中的 claim（沒在戰鬥就釋放） */
var FIELDV6=null;function fieldView6(){try{if(mapOn6())FIELDV6=Object.assign({won:(RUN.fwon||[]).slice(-50),cur:B&&RUN.fcur?RUN.fcur:null},B&&RUN.fcur?{d:Math.max(0,B.max-Math.max(0,B.hp)-(B.fpart||0)),max:B.max}:{});else if(FIELDV6)FIELDV6={won:FIELDV6.won,cur:null}}catch(e){}return FIELDV6}
const mapReady6=()=>mapOn6()&&!B&&!STORY&&RUN.view&&RUN.view.type==='map';
const mapStoryOk6=()=>mapOn6()&&S.main.acc&&S.main.ch===RUN.area&&!S.main.mid&&CH[RUN.area]&&CH[RUN.area].mid&&!RUN.map.used.story;
ACT.mapLoc6=function(v){if(!mapReady6())return;const j=+v,L=mapLocs6(RUN.area);if(!L.some(x=>x.j===j))return;RUN.map.loc=j;render()};
ACT.fieldOk=function(v){if(!mapOn6())return;const p=String(v||'').split('|').map(Number);if((p.length!==4&&p.length!==5)||!p.every(Number.isFinite))return;RUN.fok={a:p[0],l:p[1],s:p[2],cid:p[3],mx:p[4]||0}};   /* 伺服器專用：搶怪成功（客戶端不能送） */
const fokFor6=(a,l,sl)=>{const f=RUN.fok;RUN.fok=null;return f&&f.a===a&&f.l===l&&f.s===sl?f.cid:0};
/* 一起打：加入別人正在打的同一隻魔物（伺服器給 claim 與 HP 上限），伺服器每段用 fieldSync 送來其他人的累計傷害 */
ACT.mapJoin6=function(v){if(!mapReady6())return;const [a,l,sl]=String(v||'').split('|').map(Number);if(a!==RUN.area)return;const X=(mapSlots6(a,l)||[])[sl];if(!X||!X.id||X.main)return;
  const f=RUN.fok;RUN.fok=null;if(!f||f.a!==a||f.l!==l||f.s!==sl||!(f.mx>0))return;RUN.map.loc=l;RUN.fcur=f.cid;
  mapPush6('battle');RUN.step=RUN.nodes.length-1;try{zst6(zoneOf6()).ex++}catch(e){}
  RUN.fLv=X.lv;try{startBattle(X.id,X.k==='E'?'elite':X.k==='S'||X.k==='B'?'boss':'',0)}finally{RUN.fLv=null}if(!B)return;
  if(X.k==='S'){B.mid7=1;B.name='稀有・'+B.m.n}B.max=B.hp=f.mx;B.fpart=0;B.fjoin=1;grpDone7(false,'你加入了戰鬥！');render()};
ACT.fieldSync=function(v){if(!B||!RUN||!RUN.map)return;const p=String(v||'').split('|').map(Number);if(p.length!==2||p[0]!==RUN.fcur)return;const sum=Math.max(0,Math.floor(p[1]||0));if(!(sum>(B.fpart||0)))return;
  const d=sum-(B.fpart||0);B.fpart=sum;B.hp=Math.max(0,B.hp-d);blog(`隊友造成 ${d} 傷害`);try{dsrc('隊友',d)}catch(e){}if(B.hp<=0&&!(B.adds||[]).some(f=>f.hp>0)){try{winSoon(1350)}catch(e){}}};
{const _fl=foeLv6;foeLv6=function(){if(RUN&&RUN.map&&RUN.fLv)return RUN.fLv;return _fl.apply(this,arguments)}}
ACT.mapFight6=function(v){if(!mapReady6())return;const [a,l,sl]=String(v||'').split('|').map(Number);if(a!==RUN.area)return;const P=mapSlots6(a,l),X=P&&P[sl];if(!X||!X.id||X.main)return;
  const cid=fokFor6(a,l,sl);if(!cid)return;RUN.map.loc=l;RUN.fcur=cid;
  mapPush6('battle');RUN.step=RUN.nodes.length-1;try{zst6(zoneOf6()).ex++}catch(e){}
  RUN.fLv=X.lv;try{startBattle(X.id,X.k==='E'?'elite':X.k==='S'||X.k==='B'?'boss':'',0)}finally{RUN.fLv=null}if(!B)return;
  if(X.k==='S'){B.mid7=1;B.name='稀有・'+B.m.n}grpDone7(false,X.k==='S'?`${B.name} 出現了！`:X.k==='B'?`區域首領 ${B.m.n}！`:undefined);render();try{$('#main').scrollTop=0}catch(e){}};
ACT.mapDo6=function(v){if(!mapReady6())return;let k=String(v||'');const j=RUN.map.loc,u=RUN.map.used;if(k.startsWith('boss|')){const p=k.split('|').map(Number);if(p[1]!==RUN.area||p[2]!==4||p[3]!==30||j!==4)return;const cid=fokFor6(p[1],4,30);if(!cid)return;RUN.fcur=cid;k='boss'}else if(k==='boss')return;const key=k+j;
  const ok={gather:j<4&&!u[key],chest:(j===1||j===3)&&!u[key],rest:j===2&&!u.rest,story:j===1&&mapStoryOk6(),boss:j===4&&bossReady(RUN.area)}[k];if(!ok)return;
  u[k==='gather'||k==='chest'?key:k]=1;RUN.mapq={gather:'gather',chest:'chest',rest:'rest',story:'story',mid:'elite',boss:'boss'}[k];runNext()};
ACT.mapHome6=function(){if(!mapOn6()||B||STORY)return;MAPHOME6=1;try{finish(false)}finally{MAPHOME6=0}};   /* 3.0.2：地圖制沒有「一趟」的概念，回城直接回城鎮，不跳舊的探索結算 */
var MAPHOME6=0;
{const _vr=vRun;vRun=function(){if(mapOn6()&&RUN.view&&RUN.view.type==='map')return mapHtml6();return _vr.apply(this,arguments)}}
var FIELDST6={};
async function fieldPoll6(a,l){const key=a+'|'+l,o=FIELDST6[key];if(o&&(o.ld||Date.now()-o.t<3000))return;FIELDST6[key]=Object.assign({},o||{},{ld:1});let r;try{r=await onlApi('field/loc',{area:a,loc:l,here:true})}catch(e){r={s:0}}
  const ok=r&&r.s===200;FIELDST6[key]={slots:ok?r.j.slots:(o&&o.slots)||null,players:ok?r.j.players||[]:(o&&o.players)||[],msgs:ok?r.j.msgs||[]:(o&&o.msgs)||[],t:Date.now()};
  try{const typing=document.activeElement&&document.activeElement.matches&&document.activeElement.matches('[data-fsay]');if(!typing&&mapReady6()&&RUN.area===a&&RUN.map.loc===l&&TAB==='adv')render()}catch(e){}}
const mmss6=ms=>{const t=Math.ceil(ms/1000);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
function grp6(slots,F,age,a,j){slots=slots.filter(x=>x.k!=='G');const G=[];for(const X of slots){const k=X.k==='N'?X.id+'|N':X.id+'|'+X.k+'|'+X.s;let g=G.find(y=>y.key===k);if(!g)G.push(g={key:k,X,list:[]});g.list.push(X)}
  return G.map(g=>{const X=g.X,M=MOBS[X.id]||{},sts=g.list.map(x=>F&&F[x.s]||{st:'alive'}),free=g.list.filter((x,i)=>sts[i].st==='alive'),fight=sts.filter(t=>t.st==='fight'),dead=sts.filter(t=>t.st==='dead');
    const lvs=g.list.map(x=>x.lv).filter(v=>v!=null),lv=lvs.length?(Math.min(...lvs)===Math.max(...lvs)?`Lv.${lvs[0]}`:`Lv.${Math.min(...lvs)}～${Math.max(...lvs)}`):'首領',tag=FKN6[X.k]?`<span class="tag ${X.k==='E'?'':'red'}">${FKN6[X.k]}</span> `:'';
    const nx=dead.length?Math.max(0,Math.min(...dead.map(t=>t.left))-age):0,mine=fight.some(t=>t.mine);
    const info=[fight.length&&!mine?`⚔${fight.length} 被打`:'',dead.length&&g.list.length>1?`${mmss6(nx)} 重生`:'',X.k!=='N'?`重生 ${FIELDRES6[X.k]/60} 分鐘`:''].filter(Boolean).join('・');
    const joinable=!X.main&&!mine?g.list.find((x,i)=>sts[i].st==='fight'&&!sts[i].mine):null;
    const btn=X.main?(free.length?(bossReady(a)?`<button class="btn sm pri" data-a="mapDo6" data-v="boss|${a}|4|30">挑戰</button>`:'<span class="sub">先推進主線</span>'):''):free.length?`<button class="btn sm pri" data-a="mapFight6" data-v="${a}|${j}|${free[0].s}">挑戰</button>`:'';
    const jbtn=joinable?`<button class="btn sm" data-a="mapJoin6" data-v="${a}|${j}|${joinable.s}">加入</button>`:'';
    const act=mine?'<span class="sub">⚔ 你正在打</span>':(btn||jbtn)?`<span class="row">${btn}${jbtn}</span>`:(fight.length?`<span class="sub">⚔ 戰鬥中${g.list.length===1&&fight[0].by?'・'+esc(fight[0].by):''}</span>`:`<span class="sub">重生 ${mmss6(nx)}</span>`);
    const nmc=(typeof NM36SRC!=='undefined'&&NM36SRC[X.main?'MAIN'+a:X.id]||[]).length;
    const dg=fdanger6(X,lvs),dots=g.list.length>1?`<span class="fdots">${sts.map(t=>`<i class="${t.st==='alive'?'a':t.st==='fight'?(t.mine?'m':'f'):'d'}"></i>`).join('')}</span>`:'';
    const ord=(mine?0:free.length?1:joinable?2:3)*1000+(lvs.length?Math.min(...lvs):999);
    return {ord,h:`<div class="item fmob fd${dg[0]} ${free.length||mine||joinable?'':'fdead'}"><span class="ico c${X.k==='N'?0:X.k==='E'?3:5}">${(typeof mobIco36==='function'?mobIco36(X.id,M):icon('mob_'+X.id,'<b>'+esc((M.n||'?')[0])+'</b>'))}</span><span class="grow"><b>${tag}${esc(M.n||X.id)} <span class="fdg">${dg[1]}</span>${nmc?` <span class="tag" title="身上的具名裝備">★${nmc}</span>`:''}${typeof qTgt36==='function'&&qTgt36(X.id)?` <span class="tag ok">📜委託</span>`:''}</b>${typeof mobInfo36==='function'&&MOBS[X.id]&&MOBS[X.id].w30?mobInfo36(X.id,X.k):''}<span class="sub">${lv}${dots}${info?'・'+info:''}</span></span>${act}</div>`}}).sort((x,y)=>x.ord-y.ord).map(x=>x.h).join('')}
/* 選怪介面：依等級差與種類標難度（顏色＋文字），只影響畫面 */
function fdanger6(X,lvs){const me=(S&&S.lv)|0,lv=lvs.length?Math.max(...lvs):me+5,d=lv-me+(X.k==='E'?2:X.k==='S'?5:X.k==='B'?6:0);
  return d<=-3?[0,'輕鬆']:d<=1?[1,'適合']:d<=4?[2,'危險']:[3,'極危']}
var FSAYD6='';
function fieldSocial6(a,j,P){const st=FIELDST6[a+'|'+j]||{},pl=st.players||[],ms=st.msgs||[],mn=sl=>{const X=P.slots[sl];return X?((MOBS[X.id]||{}).n||X.id):'魔物'};
  const pls=pl.length?pl.map(p=>`<span class="fpl ${p.me?'me':''}"><b>${esc(p.n)}</b> Lv.${p.lv|0} ${esc((typeof JOBN!=='undefined'&&JOBN[p.cls])||'')}${p.fight!=null?`<small>⚔ ${esc(mn(p.fight))}</small>`:''}${p.me?'':`<button class="btn xs" data-a="fadd6" data-v="${p.id|0}">加好友</button>`}</span>`).join(''):'<span class="sub">這裡現在只有你。</span>';
  const line=m=>m.k==='kill'?`<span class="fmsg sys">⚔ ${esc(m.who||'')} 打倒了 ${esc(mn(m.slot))}</span>`:`<span class="fmsg"><b>${esc(m.who||'')}</b>：${esc(m.text||'')}</span>`;
  return `<div class="gsec"><b>在場玩家　<small class="sub">${pl.length} 人</small></b><div class="fpls">${pls}</div></div>
    <div class="gsec"><b>地點頻道</b><div class="fmsgs">${ms.filter(m=>m.k!=='kill'||(P.slots[m.slot]&&P.slots[m.slot].k!=='N')).slice(-8).map(line).join('')||'<span class="sub">還沒有人說話。打倒精英以上的魔物也會顯示在這裡。</span>'}</div>
    <div class="row"><input class="grow" data-fsay maxlength="100" placeholder="對這個地點的人說話" value="${esc(FSAYD6)}"><button class="btn sm pri" data-a="fsay6">送出</button></div></div>`}
ACT.fsay6=async function(){const t=(FSAYD6||'').trim();if(!t||!mapOn6())return;const a=RUN.area,l=RUN.map.loc;let r;try{r=await onlApi('field/say',{area:a,loc:l,text:t})}catch(e){r={s:0,j:{}}}
  if(r.s===200){FSAYD6='';const k=a+'|'+l;if(FIELDST6[k])FIELDST6[k].t=0;fieldPoll6(a,l);render()}else toast(r.j&&r.j.error==='too fast'?'說太快了，稍等一下':'送出失敗')};
ACT.fadd6=async function(v){let r;try{r=await onlApi('friend/request',{id:String(+v)})}catch(e){r={s:0,j:{}}}toast(r.s===200?'已送出好友邀請':r.j&&r.j.error==='already friends'?'你們已經是好友':'好友邀請失敗')};
document.addEventListener('input',e=>{const t=e.target;if(t&&t.matches&&t.matches('[data-fsay]'))FSAYD6=t.value},true);
document.addEventListener('keydown',e=>{const t=e.target;if(t&&t.matches&&t.matches('[data-fsay]')&&e.key==='Enter'){e.preventDefault();ACT.fsay6()}},true);
function mapHtml6(){const A=AREAS[RUN.area],L=mapLocs6(RUN.area);if(!L.some(x=>x.j===RUN.map.loc))RUN.map.loc=0;const j=RUN.map.loc,P=L.find(x=>x.j===j)||L[0],u=RUN.map.used,s=stats(),a=RUN.area;
  if(!(typeof AUTH!=='undefined'&&AUTH.worker)&&typeof onlApi==='function')fieldPoll6(a,j);const F=(FIELDST6[a+'|'+j]||{}).slots,age=Date.now()-((FIELDST6[a+'|'+j]||{}).t||0);
  const row=X=>{const M=MOBS[X.id]||{},st=F&&F[X.s]||{st:'alive'},lv=X.lv!=null?`Lv.${X.lv}`:'首領',tag=FKN6[X.k]?`<span class="tag ${X.k==='E'?'':'red'}">${FKN6[X.k]}</span> `:'';
    const btn=X.k==='B'?(bossReady(a)?`<button class="btn sm pri" data-a="mapDo6" data-v="boss|${a}|4|30">挑戰</button>`:'<span class="sub">先推進主線</span>'):`<button class="btn sm pri" data-a="mapFight6" data-v="${a}|${j}|${X.s}">挑戰</button>`;
    const act=st.st==='dead'?`<span class="sub">重生 ${mmss6(Math.max(0,st.left-age))}</span>`:st.st==='fight'?`<span class="sub">⚔ ${st.mine?'你正在打':'戰鬥中・'+esc(st.by||'')}</span>`:btn;
    return `<div class="item ${st.st==='dead'?'fdead':''}"><span class="ico c${X.k==='N'?0:X.k==='E'?3:5}">${(typeof mobIco36==='function'?mobIco36(X.id,M):icon('mob_'+X.id,'<b>'+esc((M.n||'?')[0])+'</b>'))}</span><span class="grow"><b>${tag}${esc(M.n||X.id)}</b><span class="sub">${lv}${X.k!=='N'?`・重生 ${FIELDRES6[X.k]/60} 分鐘`:''}</span></span>${act}</div>`};
  const msl=P.slots.filter(X=>X.k!=='G'),alive=F?msl.filter(X=>(F[X.s]||{}).st==='alive').length:msl.length;
  /* 同種魔物合併成一列：在場數量、最快重生、別人在打的數量；按「挑戰」挑一隻空閒的 */
  const ex=[];if(j<4)ex.push(`<button class="btn" data-a="mapDo6" data-v="gather" ${u['gather'+j]?'disabled':''}>❀ 採集點${u['gather'+j]?'（已採）':''}</button>`);
  if(j===1||j===3)ex.push(`<button class="btn" data-a="mapDo6" data-v="chest" ${u['chest'+j]?'disabled':''}>寶箱${u['chest'+j]?'（已開）':''}</button>`);
  if(j===1&&mapStoryOk6())ex.push(`<button class="btn pri" data-a="mapDo6" data-v="story">★ 主線事件</button>`);
  if(j===2)ex.push(`<button class="btn" data-a="mapDo6" data-v="rest" ${u.rest?'disabled':''}>營地${u.rest?'（已休息）':''}</button>`);
  return `<div class="panel"><div class="row"><h3 class="grow">${esc(A.n)}　<small class="sub">HP ${Math.round(S.hp/s.HP*100)}%・MP ${Math.round(S.mp/Math.max(1,s.MP)*100)}%</small></h3><button class="btn sm" data-a="mapHome6">🏠 回城</button></div>${(()=>{const k='area_zw'+a+'_'+j;return typeof ARTSET!=='undefined'&&ARTSET&&ARTSET.has(k)?art(k,P.n):art('area_'+A.id,A.n)})()}
    <div class="chips mapc">${L.map(x=>`<button class="chip ${x.j===j?'on':''}" data-a="mapLoc6" data-v="${x.j}">${x.hid?'✦ ':''}${esc(x.n)} <small>${x.lv}</small>${x.boss?' ★':''}</button>`).join('')}</div>
    <div class="gsec"><b>${esc(P.n)}　<small class="sub">Lv.${P.lv}・${F?`在場魔物 ${alive}／${msl.length}`:'讀取中……'}</small></b>${P.feat?`<span class="sub">${esc(P.feat)}</span>`:''}<div class="list">${grp6(P.slots,F,age,a,j)}</div>${ex.length?`<div class="row wrap">${ex.join('')}</div>`:''}</div>
    ${fieldSocial6(a,j,P)}
    <p class="sub">魔物全伺服器共用：打倒會消失，過一段時間才重生；別人正在打的可以按「加入」一起打（最多 4 人，自己傷害 ≥10% 才有獎勵）。</p></div>`}
/* 每日任務「完成 2 次冒險」在地圖制下改成「野外遭遇 16 次」（每 8 次遭遇記一次） */
try{const D=DAILY.find(d=>d.k==='run');if(D){const n0=D.n;Object.defineProperty(D,'n',{get:()=>rule246()?'野外遭遇 16 次':n0})}}catch(e){}
(()=>{const st=document.createElement('style');st.textContent='.mapc .chip.on{background:var(--gold,#d9ae4c);color:#1a1408;border-color:var(--gold,#d9ae4c);font-weight:700}.list .item.fdead{opacity:.45}.fmob{border-left:4px solid transparent}.fmob.fd0{border-left-color:#6a8f6a}.fmob.fd1{border-left-color:#5fae5f}.fmob.fd2{border-left-color:#d9913c}.fmob.fd3{border-left-color:#d0483c}.fdg{font-size:11px;font-weight:600;padding:0 5px;border-radius:4px;margin-left:2px}.fd0 .fdg{color:#9bb89b}.fd1 .fdg{color:#7ed07e}.fd2 .fdg{color:#f0a24a}.fd3 .fdg{color:#ff6b5e}.fdots{display:inline-flex;gap:2px;margin:0 4px;vertical-align:middle}.fdots i{width:7px;height:7px;border-radius:50%;display:inline-block;background:#5fae5f}.fdots i.f{background:#d9913c}.fdots i.m{background:#4aa3ff}.fdots i.d{background:#555}.fpls{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.fpl{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border:1px solid var(--line,#444);border-radius:999px;font-size:12px}.fpl.me{border-color:var(--gold,#d9ae4c)}.fpl small{color:#e8794a}.fpl .btn.xs{padding:1px 6px;font-size:11px}.fmsgs{display:flex;flex-direction:column;gap:2px;margin:4px 0;max-height:150px;overflow:auto;font-size:12.5px}.fmsg.sys{color:#9fb7d6}';document.head.appendChild(st)})();

/* ============================== 3.0：魔物專屬素材（V6.MAT3，600 種）、精煉、主線擊殺對應、圖鑑地區篩選 ============================== */
const MAT36=(V6.MAT3||[]),MAT36BY=Object.fromEntries(MAT36.map(x=>[x.mob,x]));
for(const x of MAT36)if(!ITEMS[x.id])ITEMS[x.id]={n:x.n,d:`${(MOBS[x.mob]||{}).n||''}的素材。可在生活職業的「素材精煉」換成通用素材，也能賣錢`,sell:x.sell,mat3:1};
/* 打倒 3.0 魔物掉落專屬素材：普通 35%、精英 1 個、稀有 2 個、區域首領 3 個 */
{const _sp=spoil;spoil=function(){let id=null,k=null;try{if(B&&!B.spoiled&&rule246()&&MAT36BY[B.id]){id=B.id;k=MAT36BY[id].k}}catch(e){}const r=_sp.apply(this,arguments);
  try{if(id&&!(B&&B.spoiled&&B.fpart>0&&Math.max(0,B.max-Math.max(0,B.hp)-(B.fpart||0))<B.max*.1)){const n=k==='N'?(Math.random()<.35?1:0):k==='E'?1:k==='S'?2:3;if(n){addItem(MAT36BY[id].id,n);blog(`取得 ${MAT36BY[id].n}${n>1?'×'+n:''}`);try{RUN&&RUN.loot&&RUN.loot.items.push(MAT36BY[id].n+(n>1?'×'+n:''))}catch(e){}}}}catch(e){}return r}}
/* 精煉：5 個普通／精英素材（價值合計 5）→ 1 個該大地區的通用素材；稀有／首領素材價值高 */
function refine36(id){/* 同大地區、同類（礦石／草藥／魔晶／獸材）的魔物素材可以混在一起精煉：價值合計每 5 → 1 個通用素材 */const x=MAT36.find(m=>m.id===id);if(!x)return {ok:0,why:'不是魔物素材'};
  const grp=MAT36.filter(m=>m.r===x.r&&m.cls===x.cls&&(S.items[m.id]||0)>0),tot=grp.reduce((a,m)=>a+(S.items[m.id]||0)*m.val,0),got=Math.floor(tot/5);if(got<1)return {ok:0,why:'同類素材價值合計要 5 以上'};
  const out=zmat6(x.r,x.cls);if(!out)return {ok:0,why:'無法精煉'};let need=got*5,used=0;for(const m of grp.sort((a,b)=>a.val-b.val)){while(need>0&&(S.items[m.id]||0)>0){addItem(m.id,-1);need-=m.val;used++}}addItem(out,got);return {ok:1,out,got,used}}
ACT.refine36=function(v){const r=refine36(String(v||''));if(!r.ok){toast(r.why);return}toast(`精煉完成：${itemN6(r.out)}×${r.got}（用掉 ${r.used} 個）`);save();render()};
{const _lp=lifePanel6;lifePanel6=function(){const h=_lp.apply(this,arguments);if(!rule246())return h;const own=MAT36.filter(x=>(S.items[x.id]||0)>0);
  const G={};for(const x of own){const k=x.r+'|'+x.cls;(G[k]=G[k]||[]).push(x)}
  const rows=Object.values(G).map(L=>{const x=L[0],tot=L.reduce((a,m)=>a+(S.items[m.id]||0)*m.val,0);return `<div class="item"><span class="grow"><b>${esc(itemN6(zmat6(x.r,x.cls)))}</b><span class="sub">${L.map(m=>esc(m.n)+'×'+S.items[m.id]).join('、')}・價值 ${tot}（每 5 換 1 個）</span></span><button class="btn sm" data-a="refine36" data-v="${x.id}" ${tot<5?'disabled':''}>精煉</button></div>`}).join('');
  return h+`<div class="panel"><h3>素材精煉</h3><p class="sub">同地區、同類的魔物素材可以混在一起精煉（普通 1、精英 3、稀有 6、首領 8 點，每 5 點換 1 個通用素材）。</p><div class="list">${rows||'<span class="sub">還沒有魔物素材。打倒魔物會掉落。</span>'}</div></div>`}}
/* 主線、支線、新手任務的「擊敗某魔物」：3.0 魔物用同造型的原魔物計算（例如迷霧森林的森狼算狼） */
{const _tk=track;track=function(type,key,n){const r=_tk.apply(this,arguments);try{if(type==='kill'&&MOBS[key]&&MOBS[key].w30){const m=MOB36.find(x=>x.id===key);if(m&&m.art&&MOBS[m.art]&&m.art!==key)_tk.call(this,'kill',m.art,n)}}catch(e){}return r}}
/* 圖鑑：3.0 只列地圖上的魔物（600 種＋主線首領），依大地區篩選 */
{const _dm=dexMobs;dexMobs=function(){const all=_dm.apply(this,arguments);if(!rule246())return all;const main=new Set(AREAS.map(a=>a.boss));return all.filter(k=>MOBS[k].w30||main.has(k))}}
{const _vd=vDex;vDex=function(){if(!rule246()||DEXAR8==='all')return _vd.apply(this,arguments);const i=+DEXAR8,A=AREAS[i],keep=A?{mobs:A.mobs,boss:A.boss}:null;
  if(A){A.mobs=MOB36.filter(m=>m.r===i).map(m=>m.id)}try{return _vd.apply(this,arguments)}finally{if(A&&keep){A.mobs=keep.mobs}}}}

/* ============================== 3.0：任務（V6.QUEST3，每區域 4 條共 200 條）與勢力聲望（V6.FACTION） ============================== */
const Q36=(V6.QUEST3||[]),FAC36=(V6.FACTION||[]);for(const q of Q36)if(!V6.QUEST.some(x=>x.id===q.id))V6.QUEST.push(q);
const q36=q=>q&&q.t&&q.tgt;
{const _qn=q6Need;q6Need=function(q){if(q36(q))return['t:'+q.t,q.c];return _qn.apply(this,arguments)}}
{const _qp=q6Prog;q6Prog=function(q){if(!q36(q))return _qp.apply(this,arguments);const st=(S.q6||{})[q.id];if(!st||!st.acc)return 0;
  if(q.t==='it')return Math.min(q.c,S.items[q.tgt]||0);dexInit();return Math.max(0,Math.min(q.c,(S.dex.m[q.tgt]||0)-(st.b||0)))}}
{const _qa=ACT.q6acc;ACT.q6acc=function(id){const q=V6.QUEST.find(x=>x.id===id);const r=_qa.apply(this,arguments);try{if(q36(q)&&S.q6[id]&&S.q6[id].acc){dexInit();S.q6[id].b=q.t==='km'?(S.dex.m[q.tgt]||0):0;save()}}catch(e){}return r}}
{const _qd=ACT.q6done;ACT.q6done=function(id){const q=V6.QUEST.find(x=>x.id===id);const ok=q36(q)&&q6Prog(q)>=q.c;const r=_qd.apply(this,arguments);
  try{if(ok&&S.q6[id]&&!S.q6[id].acc&&q.t==='it'){addItem(q.tgt,-q.c);save();render()}}catch(e){}return r}}
/* 聲望：獎勵字串「聲望<勢力>+n」 */
const REPLV36=[0,100,300,700,1500],REPN36=['陌生','友善','尊敬','崇敬','崇拜'];
const repOf36=f=>((S.rep36||{})[f]||0),repLv36=p=>REPLV36.filter(x=>p>=x).length-1;
{const _rw=q6Rw;q6Rw=function(q,doit){let t=_rw.apply(this,arguments);try{const m=/聲望(\w+)\+(\d+)/.exec(q.rw||'');if(m){const F=FAC36.find(f=>f.id===m[1]);if(F){t+=`、${F.n}聲望 +${m[2]}`;if(doit){S.rep36=S.rep36||{};const b=repLv36(repOf36(F.id));S.rep36[F.id]=repOf36(F.id)+(+m[2]);const a=repLv36(repOf36(F.id));if(a>b)toast(`${F.n}聲望提升為「${REPN36[a]}」`)}}}}catch(e){}return t}}
function repRw36(lv){return {gold:300*lv*lv,mat:2*lv,gear:lv>=3?(lv>=4?'E':'R'):''}}
ACT.rep36=function(v){const [f,l]=String(v||'').split('|'),lv=+l,F=FAC36.find(x=>x.id===f);if(!F||!(lv>=1&&lv<=4))return;S.repc36=S.repc36||{};if((S.repc36[f]||0)!==lv-1||repLv36(repOf36(f))<lv)return;
  const R=repRw36(lv),z=Math.max(0,...AREAS.map((_,i)=>i).filter(i=>i<ZN6.length&&areaOpen6(i))),got=[];S.gold+=R.gold;give6(zmat6(z,2),R.mat,got);
  if(R.gear)gearDrop6(Math.max(1,S.lv),'B',got,{p:100,nomul:1,rar:R.gear,zone:z});S.repc36[f]=lv;toast(`${F.n}「${REPN36[lv]}」獎勵：${R.gold} G、${got.join('、')}`);save();render()};
function repPanel36(){S.rep36=S.rep36||{};S.repc36=S.repc36||{};return `<div class="panel"><h3>勢力聲望</h3><p class="sub">完成各地區的委託會提升當地勢力的聲望。每提升一階可以領一次獎勵（第 3、4 階必得稀有／史詩以上裝備）。</p><div class="list">${FAC36.map(F=>{const p=repOf36(F.id),lv=repLv36(p),nx=REPLV36[lv+1],c=S.repc36[F.id]||0;
  const btn=c<lv?`<button class="btn sm pri" data-a="rep36" data-v="${F.id}|${c+1}">領「${REPN36[c+1]}」獎勵</button>`:'';
  return `<div class="item"><span class="grow"><b>${esc(F.n)}</b> <span class="tag">${REPN36[lv]}</span><span class="sub">${esc(F.d)}　聲望 ${p}${nx?` / ${nx}`:'（最高）'}</span></span>${btn}</div>`}).join('')}</div></div>`}
{const _vb=vBoard6;vBoard6=function(){if(!rule246())return _vb.apply(this,arguments);const all=V6.QUEST;V6.QUEST=Q36;try{return _vb.apply(this,arguments)+repPanel36()}finally{V6.QUEST=all}}}

/* ============================== 3.0：20 個副本（每大地區 2 個），用 3.0 魔物與區域首領 ============================== */
(function dg36(){if(!MOB36.length)return;const NM=[['狼嚎洞窟','風車地下室'],['菇母巢穴','精靈遺跡'],['坍塌坑道深處','熔爐核心'],['冰晶迷宮','冰封神殿'],['黑霧沼澤','氣候引擎塔'],['地下墓穴','灰冠密所'],['王都下水道','禁書迴廊'],['龍骨墓窟','火山心臟'],['墜落深淵','深淵之眼'],['誓約迴廊','碎晶聖殿']];
  const pool=(r,as,ks)=>MOB36.filter(m=>m.r===r&&as.includes(m.a)&&ks.includes(m.k)).map(m=>m.id),bossOf=(r,a)=>(MOB36.find(m=>m.r===r&&m.a===a&&m.k==='B')||{}).id;
  DG.length=0;for(let r=0;r<10&&r<AREAS.length;r++){const R=AREAS[r].n;
    DG.push({id:'D3'+r+'a',n:NM[r][0],d:`${R}前半（${area36(r,0).n}～${area36(r,2).n}）的魔物盤據的地下迷宮。最深處是 ${(MOBS[bossOf(r,2)]||{}).n}。`,segs:[r],pools:[pool(r,[0,1,2],['N','E'])],bosses:[bossOf(r,2)]});
    DG.push({id:'D3'+r+'b',n:NM[r][1],d:`${R}後半（${area36(r,3).n}～${area36(r,4).n}）的兩層副本。第一層首領 ${(MOBS[bossOf(r,3)]||{}).n}，最深處是 ${MOBS[AREAS[r].boss].n}。`,segs:[r,r],pools:[pool(r,[3],['N','E']),pool(r,[4],['N','E','S'])],bosses:[bossOf(r,3),AREAS[r].boss]})}
  for(const k in DGX)delete DGX[k]})();
{const _rn=runNext;runNext=function(){const D=RUN&&RUN.dg?DG[RUN.dg.d]:null;if(!D||!D.pools)return _rn.apply(this,arguments);const a=AREAS[RUN.area],k=Math.min(RUN.dg.k||0,D.pools.length-1),keep={m:a.mobs,b:a.boss};
  a.mobs=D.pools[k];a.boss=D.bosses[k]||keep.b;try{return _rn.apply(this,arguments)}finally{a.mobs=keep.m;a.boss=keep.b}}}

/* ============================== 3.0：具名裝備 1000 件（V6.NAMED3）：特定精英／稀有／首領掉落，詞條固定（T2 以上）、防具飾品帶套裝 ============================== */
const NM36=(V6.NAMED3||[]),NM36SRC={};for(const x of NM36)(NM36SRC[x.src]=NM36SRC[x.src]||[]).push(x);
function mkNamed36(x,rk){/* 具名裝備：名稱、類型、等級、套裝固定；品質與詞條每次掉落都重新擲（精良～神話，詞條數與品質照一般規則），要刷才有好的 */
  const r=Math.max(1,rollRar6(rk==='E'?'E':'B')),g=genGear(x.k,x.lv,r,1);
  if(x.set)g.set=x.set;g.nm=x.id;return g}
{const _sp=spoil;spoil=function(){let src=null,k=null;try{if(B&&!B.spoiled&&rule246()){const m=MOB36.find(y=>y.id===B.id);if(m&&m.k!=='N'){src=m.id;k=m.k}else if(B.kind==='boss'){const i=AREAS.findIndex(a=>a.boss===B.id);if(i>=0){src='MAIN'+i;k='M'}}}}catch(e){}
  const r=_sp.apply(this,arguments);
  try{if(src&&NM36SRC[src]&&!(B&&B.spoiled&&B.fpart>0&&Math.max(0,B.max-Math.max(0,B.hp)-(B.fpart||0))<B.max*.1)&&Math.random()<({E:.06,S:.3,B:.12,M:.1}[k]||0)){const L=NM36SRC[src],x=L[Math.floor(Math.random()*L.length)];
    const g=mkNamed36(x,k);bagAdd(g);DROPS.push(g);dexInit();S.dex.nm=S.dex.nm||{};S.dex.nm[x.id]=1;blog(`★ 掉落具名裝備 ${gearName(g)}！`);try{RUN&&RUN.loot&&RUN.loot.items.push(gearName(g))}catch(e){}if(g.r>=4)sys(`恭喜 ${S.name} 獲得具名裝備${gearName(g)}！`)}}catch(e){}return r}}
{const _vd=vDex;vDex=function(){const o=_vd.apply(this,arguments);try{if(rule246()&&DEXTAB==='g'){const have=Object.keys((S.dex||{}).nm||{}).length;o.b=`<div class="gsec"><b>具名裝備 ${have}／${NM36.length}</b><span class="sub">每隻精英、稀有魔物與首領身上有好幾件不同的具名裝備；品質和詞條每次掉落都不同，防具與飾品帶地區套裝。</span><div class="list">${NM36.filter(x=>S.dex.nm[x.id]).slice(-30).map(x=>`<div class="item"><span class="grow"><b>${esc(x.n)}</b><span class="sub">Lv.${x.lv}・${RAR[x.r].n}${x.set?'・'+SETX[x.set].n:''}・${esc((MOBS[x.src]||{}).n||'主線首領')}</span></span></div>`).join('')}</div></div>`+o.b}}catch(e){}return o}}
/* 3.0 地區料理：稀有魔物必掉 1 個、精英 10% */
{const _sp=spoil;spoil=function(){let r0=null,k=null;try{if(B&&!B.spoiled&&rule246()){const m=MOB36.find(y=>y.id===B.id);if(m&&(m.k==='S'||m.k==='E')){r0=m.r;k=m.k}}}catch(e){}const r=_sp.apply(this,arguments);
  try{if(r0!=null&&(k==='S'||Math.random()<.1)){const id='IT'+String(r0+1).padStart(2,'0')+'5';if(ITEMS[id]){addItem(id,1);blog(`取得 ${ITEMS[id].n}`)}}}catch(e){}return r}}

/* 隱藏區域出現提示 */
{const _sp=spoil;spoil=function(){const id=B&&B.id,was=id&&rule246()&&AREA36.some(x=>x.hidden&&x.need===id)&&!((S.dex||{}).m||{})[id];const r=_sp.apply(this,arguments);try{if(was){const H=AREA36.find(x=>x.hidden&&x.need===id);blog(`✦ 發現隱藏區域「${H.n}」！`);toast(`發現隱藏區域「${H.n}」`)}}catch(e){}return r}}

/* ============================== 3.0：每種魔物自己的掉落表（一般裝備只掉 3～4 種部位，依種族與定位），不再全部部位都有機會 ============================== */
const LOOTR36={beast:['B_LIGHT','F_LIGHT','DAGGER','RING','H_LIGHT'],flyer:['F_LIGHT','BOW','NECK','H_LIGHT'],slime:['RING','NECK','B_CLOTH','WAND'],plant:['STAFF','H_CLOTH','B_CLOTH','HOLY','F_CLOTH'],
  undead:['SWORD','H_HEAVY','B_HEAVY','BOOK'],construct:['SHIELD','MACE','B_HEAVY','F_HEAVY'],humanoid:['SWORD','GREATSWORD','BOW','H_LIGHT','AXE'],dragon:['GREATSWORD','AXE','B_HEAVY','NECK'],
  elemental:['STAFF','WAND','NECK','F_CLOTH'],insect:['F_HEAVY','DAGGER','SHIELD','H_HEAVY'],demon:['AXE','BOOK','RING','B_CLOTH']},LOOTT36={tank:'SHIELD',caster:'STAFF',swift:'BOW',brute:'GREATSWORD'};
const LOOT36={};for(const m of MOB36){const L=(LOOTR36[m.race]||LOOTR36.beast).slice(),r=rng6('loot'+m.id),o=[];while(o.length<3&&L.length)o.push(L.splice(Math.floor(r()*L.length),1)[0]);const t=LOOTT36[m.ty];if(t&&!o.includes(t))o.push(t);LOOT36[m.id]=o}
{const _pd=pickDrop6;pickDrop6=function(lv){try{if(rule246()&&B&&LOOT36[B.id]){const ok=new Set(dropPool6(lv==null?1:lv)),c=LOOT36[B.id].filter(k=>ok.has(k));if(c.length)return pick(c)}}catch(e){}return _pd.apply(this,arguments)}}
const lootTx36=id=>(LOOT36[id]||[]).map(k=>{const E=V6.EQ[k];if(!E)return k;if(E.type==='飾品')return E.slot;if(['重甲','輕甲','布甲'].includes(E.type))return E.type+'（'+E.slot+'）';return E.type}).join('、');
/* 3.0：每種魔物至少 1 個被動特性（原本普通怪有一半沒有），列表顯示定位與特性 */
{const _ps=passives6;passives6=function(id,role,rk){const o=_ps.apply(this,arguments);try{if(MOBS[id]&&MOBS[id].w30&&!o.length){const ban={FAST:['P04'],TANK:['P01'],WARD:['P20'],REGEN:['P17'],DRAIN:['P18'],COUNTER:['P19'],BERSERK:['P21']}[role]||[];
  const pool=V6.MPASS.filter(p=>p.min==='普通'&&!ban.includes(p.id));if(pool.length)o.push(pool[hash6('sig'+id)%pool.length].id)}}catch(e){}return o}}
var trait36=id=>{try{const role=role6Of(id),k=(MOB36.find(m=>m.id===id)||{}).k||'N',rk=k==='B'||k==='S'?'B':k==='E'?'E':'N',ps=passives6(id,role,rk).map(p=>PASS6[p]&&PASS6[p].n).filter(Boolean);return [(ROLE6[role]||{}).n,...ps].filter(Boolean).join('・')}catch(e){return ''}};

/* ============================== 3.0：種族系統擴充（11 個種族各自有戰鬥規則；原本 race6 只有記錄、沒有作用） ============================== */
const RACE36={beast:{n:'野獸',d:'HP 低於 30% 時攻擊 +15%'},flyer:{n:'飛禽',d:'迴避 +10%；怕刺擊（刺傷害 +20%）'},slime:{n:'軟泥',d:'物理傷害 -20%、魔法傷害 +15%'},
  plant:{n:'植物',d:'每次行動回復 2% HP（灼燒時不回）；怕火（炎傷害 +25%）'},undead:{n:'亡靈',d:'不會中毒、流血；怕神聖（聖傷害 +20%）'},construct:{n:'構造體',d:'不會中毒、流血；物理傷害 -10%；怕雷（雷傷害 +20%）'},
  humanoid:{n:'人形',d:'HP 低於 40% 時喝藥回復 15%（一場一次）'},dragon:{n:'龍',d:'受到的傷害 -10%；第一次攻擊 +30%'},elemental:{n:'元素',d:'魔法傷害 -15%、物理傷害 +10%'},
  insect:{n:'蟲',d:'甲殼：物理傷害 -15%；怕火（炎傷害 +15%）'},demon:{n:'惡魔',d:'攻擊吸血 5%；怕神聖（聖傷害 +15%）'}};
const race36=f=>{try{return raceOf(f.id)}catch(e){return ''}};
function raceDef36(f,mg,tag){const r=race36(f);let m=1;
  if(r==='slime')m*=mg?1.15:.8;else if(r==='construct'){if(!mg)m*=.9;if(tag==='THUNDER')m*=1.2}else if(r==='elemental')m*=mg?.85:1.1;else if(r==='dragon')m*=.9;
  else if(r==='plant'&&tag==='FIRE')m*=1.25;else if(r==='undead'&&tag==='HOLY')m*=1.2;else if(r==='demon'&&tag==='HOLY')m*=1.15;else if(r==='flyer'&&tag==='PIERCE')m*=1.2;else if(r==='insect'){if(!mg)m*=.85;if(tag==='FIRE')m*=1.15}
  return m}
function raceAtk36(f){const r=race36(f);if(r==='beast'&&f.hp/f.max<.3)return 1.15;if(r==='dragon'&&!f.r36hit){f.r36hit=1;return 1.3}return 1}
function raceTick36(f){const r=race36(f);
  if(r==='plant'&&!(f.st&&f.st.burn>0)&&!has6(f,'BURN'))f.hp=Math.min(f.max,f.hp+Math.max(1,Math.round(f.max*.02)));
  if(r==='undead'||r==='construct'){try{if(f.st){f.st.poison=0;f.st.bleed=0}const bx=stBox(f);delete bx.POISON;delete bx.BLEED}catch(e){}}
  if(r==='humanoid'&&!f.r36pot&&f.hp/f.max<.4){f.r36pot=1;f.hp=Math.min(f.max,f.hp+Math.round(f.max*.15));if(B)blog(`${f.name}喝下藥水，回復了 HP`)}
  if(r==='demon'&&f.r36dr){f.hp=Math.min(f.max,f.hp+f.r36dr);f.r36dr=0}}
{const _mk=mkFoe6;mkFoe6=function(){const f=_mk.apply(this,arguments);try{if(rule246()&&f&&race36(f)==='flyer')f.eva=(f.eva||0)+10}catch(e){}return f}}
{const _fh=foeHit6;foeHit6=function(f){const h0=S.hp,r=_fh.apply(this,arguments);try{if(rule246()&&f&&race36(f)==='demon'&&S.hp<h0)f.r36dr=(f.r36dr||0)+Math.round((h0-S.hp)*.05)}catch(e){}return r}}
{const _t=trait36;trait36=function(id){const t=_t.apply(this,arguments),R=RACE36[(MOB36.find(m=>m.id===id)||{}).race];return R?`${R.n}（${R.d}）・${t}`:t}}
try{FK.push('r36hit','r36pot','r36dr')}catch(e){}

/* ============================== 3.0：首領獨特機制（50 個區域／隱藏首領各有 2 種機制與自己的數值；原本的 mech 與階段照舊） ============================== */
const BM36K=['nuke','field','heal','shield','enrage','drain','cleanse','armor','execute'];
const BM36N={nuke:(p)=>`蓄力大招：每 ${p.n} 次行動蓄力一次，下一次釋放（造成你最大 HP ${p.v}% 傷害）；蓄力期間打掉它 ${p.t}% HP 可以打斷`,field:p=>`領域：每次行動讓你失去最大 HP ${p.v}%`,
  heal:p=>`HP 低於 50% 時回復 ${p.v}%（一場一次）`,shield:p=>`每 ${p.n} 次行動張開最大 HP ${p.v}% 的護盾`,enrage:p=>`${p.n} 次行動後狂怒，攻擊 +${p.v}%`,drain:p=>`每次行動吸走你 ${p.v}% MP`,
  cleanse:p=>`每 ${p.n} 次行動清除自身負面狀態`,armor:p=>`甲殼：前 ${p.n} 次受擊傷害減半`,execute:p=>`你的 HP 低於 30% 時，它的攻擊 +${p.v}%`};
const BM36={};for(const m of MOB36)if(m.k==='B'){const h=hash6('bm'+m.id),a=BM36K[h%9],b=BM36K[(Math.floor(h/9)%8+1+h%9)%9],r=rng6('bmp'+m.id),lv=m.lv/100;
  const par=k=>({nuke:{n:4+Math.floor(r()*3),v:Math.round(30+r()*20),t:Math.round(8+r()*7)},field:{v:Math.round(2+r()*3)},heal:{v:Math.round(15+r()*15)},shield:{n:3+Math.floor(r()*3),v:Math.round(8+r()*10)},
    enrage:{n:6+Math.floor(r()*5),v:Math.round(25+r()*25)},drain:{v:Math.round(4+r()*6)},cleanse:{n:2+Math.floor(r()*3)},armor:{n:4+Math.floor(r()*5)},execute:{v:Math.round(25+r()*25)}}[k]);
  BM36[m.id]=[[a,par(a)],[b,par(b)]]}
const bmTx36=id=>(BM36[id]||[]).map(([k,p])=>BM36N[k](p)).join('；');
function bossTick36(f){const L=BM36[f.id];if(!L)return;const s=stats();f.b36t=(f.b36t||0)+1;
  for(const [k,p] of L){
    if(k==='nuke'){if(f.b36c){const lost=(f.b36h-f.hp)/f.max*100;f.b36c=0;if(lost>=p.t)blog(`${f.name}的蓄力被打斷了！`);else{const d=Math.round(s.HP*p.v/100);S.hp=Math.max(1,S.hp-d);blog(`${f.name}釋放蓄力大招！你受到 ${d} 傷害`)}}else if(f.b36t%p.n===0){f.b36c=1;f.b36h=f.hp;blog(`⚠ ${f.name}開始蓄力（打掉它 ${p.t}% HP 可以打斷）`)}}
    else if(k==='field'){const d=Math.max(1,Math.round(s.HP*p.v/100));S.hp=Math.max(1,S.hp-d)}
    else if(k==='heal'){if(!f.b36hl&&f.hp/f.max<.5){f.b36hl=1;f.hp=Math.min(f.max,f.hp+Math.round(f.max*p.v/100));blog(`${f.name}回復了生命！`)}}
    else if(k==='shield'){if(f.b36t%p.n===0){f.fshield=(f.fshield||0)+Math.round(f.max*p.v/100);blog(`${f.name}張開護盾`)}}
    else if(k==='enrage'){if(f.b36t===p.n){f.atkM6=(f.atkM6||1)*(1+p.v/100);blog(`${f.name}狂怒了！`)}}
    else if(k==='drain'){S.mp=Math.max(0,S.mp-Math.round(s.MP*p.v/100))}
    else if(k==='cleanse'){if(f.b36t%p.n===0){try{if(f.st)for(const x in f.st)if(['poison','burn','bleed','weak','slow','stun'].includes(x))f.st[x]=0;const bx=stBox(f);for(const x of ['POISON','BURN','BLEED','WEAK','SLOW','ARMOR','HEX'])delete bx[x]}catch(e){}}}}}
{const _rt=raceTick36;raceTick36=function(f){_rt.apply(this,arguments);try{if(BM36[f.id])bossTick36(f)}catch(e){}}}
{const _rd=raceDef36;raceDef36=function(f){let m=_rd.apply(this,arguments);try{const L=BM36[f.id];const A=L&&L.find(x=>x[0]==='armor');if(A&&(f.b36ar||0)<A[1].n){f.b36ar=(f.b36ar||0)+1;m*=.5}}catch(e){}return m}}
{const _ra=raceAtk36;raceAtk36=function(f){let m=_ra.apply(this,arguments);try{const L=BM36[f.id];const E=L&&L.find(x=>x[0]==='execute');if(E&&S.hp/stats().HP<.3)m*=1+E[1].v/100}catch(e){}return m}}
{const _t=trait36;trait36=function(id){const t=_t.apply(this,arguments);return BM36[id]?t+'・'+bmTx36(id):t}}
try{FK.push('b36t','b36c','b36h','b36hl','b36ar')}catch(e){}
{const seen=new Set();for(const id in BM36){let k=JSON.stringify(BM36[id]);while(seen.has(k)){const p=BM36[id][1][1];if(p.n)p.n++;else p.v++;k=JSON.stringify(BM36[id])}seen.add(k)}}   /* 50 個首領的機制組合互不相同 */

/* ============================== 3.0：世界首領（地點 6；每 2 小時輪到一個大地區，出現 30 分鐘，最多 20 人共享 HP；伺服器決定開放時間） ============================== */
const WB36=[['原野霸主',0],['千年樹王',1],['熔心巨像',2],['極光冰龍',3],['黑霧巨魔',4],['灰燼騎士王',5],['禁書之主',6],['天災古龍',7],['深淵領主',8],['霧之門神',9]];
(function(){for(const [n,r] of WB36){const id='zwwb'+'abcdefghij'[r],base=AREAS[r]&&AREAS[r].boss,mv=(typeof MVAR!=='undefined'&&MVAR[base])||{};if(MOBS[id])continue;
  MOBS[id]={n,lv:Math.min(100,r*10+15),ty:'brute',sk:[],boss:1,v6new:1,mech:['enrage','summon','iron','rebound','undying','plate','ward','spike','grudge','cleanse'][r],w30:1,wb:1};
  try{MVAR[id]={n,lv:MOBS[id].lv,ty:'brute',base:mv.base||base,f:'saturate(1.6) brightness(1.1) drop-shadow(0 0 6px red)',sk:[],el:MEL[base]||['holy'],boss:1}}catch(e){}try{MEL[id]=MEL[base]||['holy'];RACEOF[id]=RACEOF[base]||'demon'}catch(e){}
  BM36[id]=[['nuke',{n:5,v:45,t:6}],['enrage',{n:12,v:50}]]}})();
FIELDLAY6[6]='W';FIELDRES6.W=7200;FKN6.W='世界首領';
const wbNow36=t=>{const P=7200000,w=Math.floor(t/P),ws=w*P;return {r:w%10,open:t-ws<1800000,end:ws+1800000,next:(w+1)*P}};
{const _ms=mapSlots6;mapSlots6=function(i,j){if(j===6)return [{s:0,k:'W',id:'zwwb'+'abcdefghij'[i],lv:Math.min(100,i*10+15)}];return _ms.apply(this,arguments)}}
{const _ml=mapLocs6;mapLocs6=function(i){const L=_ml.apply(this,arguments);try{const w=wbNow36(Date.now());if(w.r===i&&w.open)L.push({n:'⚔ 世界首領',lv:String(Math.min(100,i*10+15)),feat:'全服一起打（最多 20 人共享 HP），出現 30 分鐘',j:6,slots:mapSlots6(i,6),mobs:[],boss:1,wb:1})}catch(e){}return L}}
{const _mf=ACT.mapFight6;ACT.mapFight6=function(v){const r=_mf.apply(this,arguments);try{if(B&&MOBS[B.id]&&MOBS[B.id].wb&&!B.wb36){B.wb36=1;B.max=B.hp=B.max*25;B.name='世界首領・'+B.m.n}}catch(e){}return r}}
{const _sp=spoil;spoil=function(){const wb=B&&B.wb36&&!B.spoiled,r0=wb?WB36.find(x=>'zwwb'+'abcdefghij'[x[1]]===B.id):null;const r=_sp.apply(this,arguments);
  try{if(wb&&r0&&!(B&&B.spoiled)){const L=NM36.filter(x=>+x.id[2]===r0[1]),x=L[Math.floor(Math.random()*L.length)];if(x){const g=mkNamed36(x,'B');bagAdd(g);DROPS.push(g);dexInit();S.dex.nm=S.dex.nm||{};S.dex.nm[x.id]=1;blog(`★ 世界首領掉落 ${gearName(g)}！`)}}}catch(e){}return r}}
try{FK.push('wb36')}catch(e){}
/* 地圖上方提示目前的世界首領 */
{const _mh=mapHtml6;mapHtml6=function(){const h=_mh.apply(this,arguments);try{const t=Date.now(),w=wbNow36(t),n=(WB36.find(x=>x[1]===w.r)||[])[0];const tx=w.open?`⚔ 世界首領「${n}」出現在 ${AREAS[w.r].n}（剩 ${mmss6(w.end-t)}）`:`下一隻世界首領：${(WB36.find(x=>x[1]===(w.r+1)%10)||[])[0]}（${AREAS[(w.r+1)%10].n}，${mmss6(w.next-t)} 後）`;
  return h.replace('<div class="chips mapc">',`<p class="sub wbline">${tx}</p><div class="chips mapc">`)}catch(e){return h}}}

/* ============================== 3.0：寵物（60 種：各地區稀有魔物 5%、世界首領 20% 掉落寵物蛋）；帶一隻在身上給被動加成，打怪升級（最高 Lv.20） ============================== */
const PETB36={beast:['ATK','物攻',1],flyer:['EVA','迴避',0],slime:['HP','HP',1],plant:['DEF','防禦',1],undead:['MAG','魔攻',1],construct:['DEF','防禦',1],humanoid:['GOLD','金幣獲取',0],
  dragon:['ATK','物攻',1],elemental:['MAG','魔攻',1],insect:['CRIT','爆擊率',0],demon:['MAG','魔攻',1]};
const PETS36=MOB36.filter(m=>m.k==='S').map(m=>({id:m.id,n:m.n.replace(/^(金冠|月影|血紋|星輝|翠玉|銀鬃|炎心|霜魂|雷角|黑曜|幻之)/,'')+'寶寶',race:m.race,src:m.id}));
const pet36=id=>PETS36.find(p=>p.id===id),petLv36=x=>Math.min(20,1+Math.floor((x||0)/30)),petVal36=(p,lv)=>{const b=PETB36[p.race]||PETB36.beast;return b[2]?2+lv*.4:(b[0]==='GOLD'?3+lv*.5:1+lv*.2)};
{const _st=stats;stats=function(){const s=_st.apply(this,arguments);try{if(!rule246()||!S||!S.pet36||!S.pets36||!S.pets36[S.pet36])return s;const p=pet36(S.pet36);if(!p)return s;const b=PETB36[p.race]||PETB36.beast,v=petVal36(p,petLv36(S.pets36[S.pet36].x)),o=Object.assign({},s);
  if(b[2])o[b[0]]=Math.round((o[b[0]]||0)*(1+v/100));else o[b[0]]=Math.round(((o[b[0]]||0)+v)*10)/10;return o}catch(e){return s}}}
{const _sp=spoil;spoil=function(){const id=B&&!B.spoiled&&rule246()?B.id:null;const r=_sp.apply(this,arguments);try{if(id){S.pets36=S.pets36||{};if(S.pet36&&S.pets36[S.pet36]){const o=S.pets36[S.pet36],l0=petLv36(o.x);o.x=(o.x||0)+1;if(petLv36(o.x)>l0)blog(`${pet36(S.pet36).n}升到 Lv.${petLv36(o.x)}！`)}
  const m=MOB36.find(x=>x.id===id),wb=MOBS[id]&&MOBS[id].wb;let egg=null;if(m&&m.k==='S'&&Math.random()<.05)egg=id;else if(wb&&Math.random()<.2){const L=PETS36.filter(p=>MOB36.find(x=>x.id===p.id).r==='abcdefghij'.indexOf(id[4]));egg=L.length?L[Math.floor(Math.random()*L.length)].id:null}
  if(egg&&!S.pets36[egg]){S.pets36[egg]={x:0};blog(`🥚 獲得寵物「${pet36(egg).n}」！`);toast(`獲得寵物「${pet36(egg).n}」`)}}}catch(e){}return r}}
ACT.pet36=function(v){const id=String(v||'');if(id==='none'){S.pet36=null;save();render();return}if(!S.pets36||!S.pets36[id])return;S.pet36=id;toast(`帶上了 ${pet36(id).n}`);save();render()};
{const _lp=lifePanel6;lifePanel6=function(){const h=_lp.apply(this,arguments);if(!rule246())return h;const own=PETS36.filter(p=>(S.pets36||{})[p.id]);
  return h+`<div class="panel"><h3>寵物 ${own.length}／${PETS36.length}</h3><p class="sub">各地區的稀有魔物有 5% 機率掉寵物蛋，世界首領 20%。帶一隻在身上給加成，跟著你打怪升級（最高 Lv.20）。</p><div class="list">${own.map(p=>{const lv=petLv36(S.pets36[p.id].x),b=PETB36[p.race]||PETB36.beast,on=S.pet36===p.id;
    return `<div class="item"><span class="grow"><b>${esc(p.n)}</b> Lv.${lv}<span class="sub">${b[1]} +${petVal36(p,lv).toFixed(1)}${b[2]||b[0]==='GOLD'||b[0]==='EVA'||b[0]==='CRIT'?'%':''}</span></span>${on?'<button class="btn sm" data-a="pet36" data-v="none">收回</button>':`<button class="btn sm pri" data-a="pet36" data-v="${p.id}">帶上</button>`}</div>`}).join('')||'<span class="sub">還沒有寵物。</span>'}</div></div>`}}

/* ============================== 3.0：每週挑戰（不靠難度分級：每週換一個副本＋一條特殊規則；第一次通關給保底具名裝備） ============================== */
const CH36R=[['fury','狂暴週','所有魔物攻擊 +30%'],['armor','鐵壁週','魔物受到的傷害 -20%'],['nopot','禁藥週','不能使用道具'],['blood','嗜血週','魔物攻擊吸血 10%']];
const week36=()=>typeof abW==='function'?abW()+1:Math.floor((Date.now()/86400000+3)/7);   /* 3.0.4：跟每週誓約同一個週次（台灣時間週一 0 點換週、用伺服器時間）；編號與舊版相同 */
function ch36Now(){const w=week36(),open=DG.map((_,i)=>i).filter(i=>{try{return !dgNeed7(i).length}catch(e){return false}});const d=open.length?open[w%open.length]:0;return {w,d,rule:CH36R[w%CH36R.length]}}
ACT.ch36=function(){if(B||RUN||STORY)return;const c=ch36Now();try{if(dgNeed7(c.d).length){toast('這個副本還沒解鎖');return}}catch(e){}if(S.hp<=1){toast('HP 太低，先到旅店休息');return}startDg(c.d,0);if(RUN&&RUN.dg){RUN.ch36={w:c.w,r:c.rule[0]};save();render()}};
{const _de=dgEnter;dgEnter=function(){const c=RUN&&RUN.ch36;const r=_de.apply(this,arguments);try{if(c&&RUN&&RUN.dg)RUN.ch36=c}catch(e){}return r}}
{const _ra=raceAtk36;raceAtk36=function(f){let m=_ra.apply(this,arguments);if(RUN&&RUN.ch36&&RUN.ch36.r==='fury')m*=1.3;return m}}
{const _rd=raceDef36;raceDef36=function(f){let m=_rd.apply(this,arguments);if(RUN&&RUN.ch36&&RUN.ch36.r==='armor')m*=.8;return m}}
{const _fh=foeHit6;foeHit6=function(f){const h0=S.hp,r=_fh.apply(this,arguments);try{if(RUN&&RUN.ch36&&RUN.ch36.r==='blood'&&f&&S.hp<h0)f.hp=Math.min(f.max,f.hp+Math.round((h0-S.hp)*.1))}catch(e){}return r}}
{const _ui=useItem6;useItem6=function(){if(RUN&&RUN.ch36&&RUN.ch36.r==='nopot'){toast('禁藥週：挑戰中不能使用道具');return false}return _ui.apply(this,arguments)}}
{const _fi=finish;finish=function(done){try{if(done&&RUN&&RUN.ch36&&RUN.dg){const D=DG[RUN.dg.d];if(D&&RUN.dg.k===D.segs.length-1&&S.ch36w!==RUN.ch36.w){S.ch36w=RUN.ch36.w;const r=D.segs[0],L=NM36.filter(x=>+x.id[2]===r),x=L[Math.floor(Math.random()*L.length)],got=[];
  if(x){const g=mkNamed36(x,'B');if(g.r<3)g.r=3;bagAdd(g);DROPS.push(g);got.push(gearName(g))}give6(zmat6(r,2),10,got);toast(`每週挑戰完成！${got.join('、')}`);try{sys(`${S.name} 完成了本週挑戰「${D.n}」`)}catch(e){}}}}catch(e){}return _fi.apply(this,arguments)}}
function ch36Panel(){const c=ch36Now(),D=DG[c.d];if(!D)return '';const done=S.ch36w===c.w;return `<div class="panel"><h3>每週挑戰：${c.rule[1]}</h3><div class="gsec"><b>${esc(D.n)}</b><span class="sub">規則：${c.rule[2]}。本週第一次通關：保底史詩以上具名裝備＋魔晶×10。</span><span class="sub">※ 這是<b>副本</b>的挑戰；野外的「每週誓約」在冒險者公會（莉雅），兩者分開計算、不會疊加。</span>${done?'<span class="tag ok">本週已完成</span>':`<button class="btn pri" data-a="ch36">挑戰</button>`}</div></div>`}
{const _vb=vBoard6;vBoard6=function(){const h=_vb.apply(this,arguments);return rule246()?h+ch36Panel():h}}

/* ============================== 3.0：終局養成「碎晶共鳴」：滿等後的經驗換成終局印記，印記投資永久屬性（每點 +0.5%，每項最多 50 點） ============================== */
const PAR36ON=false;   /* 使用者：滿等養成先隱藏（之後的更新再開放） */
const PAR36=[['HP','生命'],['ATK','物攻'],['MAG','魔攻'],['DEF','防禦'],['MRES','魔抗']];
const parCost36=n=>1+Math.floor(n/10);
ACT.par36=function(v){if(!PAR36ON)return;const k=String(v||'');if(!PAR36.some(x=>x[0]===k))return;S.par36=S.par36||{};const n=S.par36[k]||0;if(n>=50)return;const c=parCost36(n);if((S.items.mark6||0)<c){toast(`要 ${c} 個終局印記`);return}addItem('mark6',-c);S.par36[k]=n+1;toast(`碎晶共鳴：${PAR36.find(x=>x[0]===k)[1]} +0.5%`);save();render()};
{const _st=stats;stats=function(){const s=_st.apply(this,arguments);try{if(!PAR36ON||!rule246()||!S||!S.par36)return s;const o=Object.assign({},s);for(const [k] of PAR36){const n=S.par36[k]||0;if(n)o[k]=Math.round((o[k]||0)*(1+n*.005))}return o}catch(e){return s}}}
function parPanel36(){if(!PAR36ON)return '';if(S.lv<LVMAX&&!S.par36)return '';S.par36=S.par36||{};return `<div class="panel"><h3>碎晶共鳴（終局養成）</h3><p class="sub">滿等後的經驗會變成終局印記（目前 ${S.items.mark6||0} 個）。投資永久屬性：每點 +0.5%，每項最多 50 點，越後面越貴。</p><div class="list">${PAR36.map(([k,n])=>{const c=S.par36[k]||0;return `<div class="item"><span class="grow"><b>${n}</b><span class="sub">${c}/50・+${(c*.5).toFixed(1)}%</span></span>${c<50?`<button class="btn sm" data-a="par36" data-v="${k}" ${(S.items.mark6||0)<parCost36(c)?'disabled':''}>投資（${parCost36(c)} 印記）</button>`:'<span class="tag ok">已滿</span>'}</div>`}).join('')}</div></div>`}
{const _vb=vBoard6;vBoard6=function(){const h=_vb.apply(this,arguments);return rule246()?h+parPanel36():h}}

/* ============================== 3.0 W2：採集點實體（每區域 1 個礦脈＋1 個藥草叢；全服共用，採完 10 分鐘重生；採集時 20% 被魔物偷襲） ============================== */
ACT.mapGather6=function(v){if(!mapReady6()||!rule246())return;const [a,l,sl]=String(v||'').split('|').map(Number);if(a!==RUN.area)return;const X=(mapSlots6(a,l)||[])[sl];if(!X||X.k!=='G')return;
  const cid=fokFor6(a,l,sl);if(!cid)return;RUN.map.loc=l;(RUN.fwon=RUN.fwon||[]).push(cid);mapPush6('gather');RUN.step=RUN.nodes.length-1;
  const z=RUN.area,got=[],n0=gatherQty6()+(l>=4?2:0),n=Math.ceil(n0/2);   /* 礦石、草藥都減半（強化石、珍稀草藥另外算） */give6(zmat6(z,X.g===0?0:1),n,got);try{zst6(z).ga++}catch(e){}try{lifeGain6('g',12+3*z)}catch(e){}RUN.loot.items.push(...got);
  if(Math.random()<.2){const N=mapSlots6(a,l).filter(y=>y.k==='N'),m=N[Math.floor(Math.random()*N.length)];RUN.fLv=m.lv;try{startBattle(m.id,'',0)}finally{RUN.fLv=null}if(B){grpDone7(false,`採到 ${got.join('、')}，但 ${B.m.n} 突然撲了過來！`);render();return}}
  RUN.view={type:'res',title:X.g===0?'採礦':'採藥',text:`採到 ${got.join('、')}。每個${X.g===0?'礦脈':'藥草叢'}可採 3 次，採光後 10 分鐘恢復。`};save();render()};
{const _mh=mapHtml6;mapHtml6=function(){let h=_mh.apply(this,arguments);try{if(!rule246()||!mapOn6())return h;const a=RUN.area,j=RUN.map.loc,P=mapSlots6(a,j).filter(x=>x.k==='G');if(!P.length)return h;const F=(FIELDST6[a+'|'+j]||{}).slots,age=Date.now()-((FIELDST6[a+'|'+j]||{}).t||0);
  const btns=P.map(X=>{const st=F&&F[X.s]||{st:'alive'},nm=X.g===0?'⛏ 礦脈':'❀ 藥草叢';return st.st==='alive'?`<button class="btn" data-a="mapGather6" data-v="${a}|${j}|${X.s}">${nm}</button>`:`<button class="btn" disabled>${nm}（${st.st==='dead'?mmss6(Math.max(0,st.left-age))+' 後恢復':'有人在採'}）</button>`}).join('');
  h=h.replace(/<button class="btn" data-a="mapDo6" data-v="gather"[^>]*>[^<]*<\/button>/,btns)}catch(e){}return h}}
{const _md=ACT.mapDo6;ACT.mapDo6=function(v){if(rule246()&&String(v)==='gather')return;return _md.apply(this,arguments)}}   /* 舊的一鍵採集在 3.0 停用 */

/* ============================== 3.0 W5：自動狩獵（地圖上開啟後，自動找這個地點空閒的普通／精英魔物開打，打完自動回地圖；HP 低於 35% 或離開畫面就停） ============================== */
var AHUNT36=false;
ACT.ahunt36=function(){AHUNT36=!AHUNT36;toast(AHUNT36?'自動狩獵：開啟':'自動狩獵：關閉');render()};
setInterval(()=>{try{if(!AHUNT36||(typeof AUTH!=='undefined'&&AUTH.worker)||document.hidden||TAB!=='adv'||!RUN||!RUN.map||STORY)return;const s=stats();if(S.hp<s.HP*.35){AHUNT36=false;toast('HP 偏低，自動狩獵已停止');render();return}
  if(B)return;if(RUN.view&&RUN.view.type==='res'){ACT.runNext&&ACT.runNext();return}if(!mapReady6())return;
  const a=RUN.area,l=RUN.map.loc,F=(FIELDST6[a+'|'+l]||{}).slots;if(!F)return;const P=mapSlots6(a,l).filter(X=>(X.k==='N'||X.k==='E')&&X.id&&(F[X.s]||{}).st==='alive'&&X.lv<=S.lv+3).sort((x,y)=>x.lv-y.lv);
  if(P.length)ACT.mapFight6(`${a}|${l}|${P[0].s}`)}catch(e){}},1600);
{const _mh=mapHtml6;mapHtml6=function(){const h=_mh.apply(this,arguments);try{if(!rule246())return h;return h.replace('<button class="btn big" data-a="mapHome6">回城</button>',`<div class="row"><button class="btn big ${AHUNT36?'pri':''}" data-a="ahunt36">${AHUNT36?'■ 停止自動狩獵':'▶ 自動狩獵'}</button><button class="btn big" data-a="mapHome6">回城</button></div>`)}catch(e){return h}}}

/* ============================== 3.0 採集加深：讀條（3～5 秒，採集等級越高越快）、每個點可採 3 次、稀有發現（寶石、魔晶，採集等級越高機率越高） ============================== */
var GATH36=null;
const gathMs36=()=>{let L=1;try{L=lifeLvOf6(lifeExp6('g')).L}catch(e){}return Math.max(2000,5000-L*60)};
/* 採集讀條：全螢幕遮罩＋小動畫，採集中不能點其他東西（計時用 requestAnimationFrame，伺服器權威模式下 setTimeout 會被接管） */
function gathOv36(on,txt){let el=document.getElementById('gathov');if(!on){if(el)el.remove();return}if(!el){el=document.createElement('div');el.id='gathov';el.innerHTML='<div class="gbox"><div class="gico"></div><b class="gtx"></b><div class="gbar"><i></i></div></div>';document.body.appendChild(el)}
  el.querySelector('.gico').textContent=txt.ico;el.querySelector('.gtx').textContent=txt.t}
ACT.gath36=function(v){if(!mapReady6()||GATH36)return;const [a,l,sl]=String(v||'').split('|').map(Number),X=(mapSlots6(a,l)||[])[sl];if(!X||X.k!=='G')return;const ms=gathMs36();
  GATH36={v,t0:performance.now(),ms};gathOv36(true,{ico:X.g===0?'⛏':'🌿',t:X.g===0?'挖礦中……':'採藥中……'});
  const tick=()=>{if(!GATH36){gathOv36(false);return}const k=(performance.now()-GATH36.t0)/GATH36.ms;const bar=document.querySelector('#gathov .gbar i');if(bar)bar.style.width=Math.min(100,k*100)+'%';
    if(k>=1){const vv=GATH36.v;GATH36=null;gathOv36(false);ACT.mapGather6(vv);return}requestAnimationFrame(tick)};requestAnimationFrame(tick)};
ACT.gathX36=function(){GATH36=null;render()};
{const _g=ACT.mapGather6;ACT.mapGather6=function(v){const n0=RUN&&RUN.nodes?RUN.nodes.length:0;const r=_g.apply(this,arguments);try{if(RUN&&RUN.nodes&&RUN.nodes.length>n0){let L=1;try{L=lifeLvOf6(lifeExp6('g')).L}catch(e){}
  if(Math.random()<.03+L*.002){const gems=(V6.GEM||[]).map(x=>x.id).filter(id=>ITEMS[id]);const got=[];if(gems.length&&Math.random()<.5)give6(gems[Math.floor(Math.random()*gems.length)],1,got);else give6(zmat6(RUN.area,2),2,got);
    RUN.loot.items.push(...got);if(RUN.view&&RUN.view.type==='res')RUN.view.text+=`　✦ 稀有發現：${got.join('、')}！`;else blog(`✦ 稀有發現：${got.join('、')}！`);render()}}}catch(e){}return r}}
{const _mh=mapHtml6;mapHtml6=function(){let h=_mh.apply(this,arguments);try{if(!rule246()||!mapOn6())return h;const a=RUN.area,j=RUN.map.loc,F=(FIELDST6[a+'|'+j]||{}).slots||[];
  h=h.replace(/data-a="mapGather6" data-v="(\d+\|\d+\|(\d+))">([^<]*)<\/button>/g,(m,v,sl,t)=>`data-a="gath36" data-v="${v}">${t}（剩 ${(F[+sl]||{}).left_uses??3} 次）</button>`);
}catch(e){}return h}}
(()=>{try{const st=document.createElement('style');st.textContent='.gbar{height:8px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden;margin:6px 0}.gbar i{display:block;height:100%;width:0;background:var(--gold,#d9ae4c)}#gathov{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;pointer-events:all}#gathov .gbox{background:var(--panel,#1e2028);border:1px solid rgba(255,255,255,.15);border-radius:12px;padding:18px 26px;min-width:220px;text-align:center}#gathov .gico{font-size:44px;animation:gsw .5s ease-in-out infinite alternate;transform-origin:70% 70%}@keyframes gsw{from{transform:rotate(-25deg)}to{transform:rotate(20deg)}}#gathov .gtx{display:block;margin:6px 0}/* 角色總覽改一般風格（不要科技風） */:root{--cy:#d9ae4c;--cy2:rgba(255,255,255,.12)}.cy-hero{background:rgba(255,255,255,.03)!important;box-shadow:none!important;border-radius:8px!important}.cy-g i,.cy-ab{transform:none!important;border-radius:4px}.cy-cls>b,.cy-tabs button{clip-path:none!important;border-radius:6px!important;letter-spacing:0!important}.cy-tabs button.on{color:#1a1a1a!important}.cy-radar .v{fill:rgba(217,174,76,.2)!important;filter:none!important}.cy-grid>*{border-color:rgba(255,255,255,.12)!important}.cy-hero::before,.cy-hero::after,.cy-pt::before,.cy-pt::after{display:none!important}.cy-pt{background:rgba(255,255,255,.04)!important;border-color:rgba(255,255,255,.12)!important}.cy-tag,.cy-g,.cy-k{font-family:inherit!important;letter-spacing:0!important}.cy-tag{font-size:12px!important;color:var(--sub)!important;opacity:1!important}.cy-k{color:var(--gold,#d9ae4c)!important}.cy-radar{display:none!important}.cy-res span{border-color:rgba(255,255,255,.12)!important}.cy-tabs button.on{background:var(--gold,#d9ae4c)!important;box-shadow:none!important}.cy-ab{transform:none!important;border-radius:3px}.cy-ab u{background:var(--gold,#d9ae4c)!important;box-shadow:none!important}.cy-pw{border-color:rgba(255,255,255,.12)!important}';document.head.appendChild(st)}catch(e){}})();
/* 3.0 金錢控管：打怪（含背景掛機的擊倒）不掉金幣；金幣只從賣東西、委託、交易等來源取得 */
{const _ic=idleCalc;idleCalc=function(){const c=_ic.apply(this,arguments);if(c&&rule246())c.gold=0;return c}}

/* ============================== 3.0：種族詞條（對某種族增傷 VS*、受到某種族傷害減少 RS*；任何裝備都可能擲到，具名裝備保底一條來源種族詞條） ============================== */
const RACEC36={beast:'BEAST',flyer:'FLYER',slime:'SLIME',plant:'PLANT',undead:'UNDEAD',construct:'CONST',humanoid:'HUMAN',dragon:'DRAGON',elemental:'ELEM',insect:'INSECT',demon:'DEMON'};
for(const a of V6.AFF)if(a.g==='VSRACE'||a.g==='RSRACE'){AFK6[a.id]='ra_'+a.id;try{STATN['ra_'+a.id]=a.n;PCT.add('ra_'+a.id)}catch(e){}}
const raceAff36=id=>{let v=0;try{for(const [sl,g] of eqList())for(const x of (g&&g.af)||[])if(x.id===id)v+=x.v}catch(e){}return v};
{const _rd=raceDef36;raceDef36=function(f){let m=_rd.apply(this,arguments);try{const c=RACEC36[race36(f)];if(c){const v=raceAff36('VS'+c);if(v)m*=1+Math.min(30,v)/100}}catch(e){}return m}}
{const _fh=foeHit6;foeHit6=function(f){const h0=S.hp,r=_fh.apply(this,arguments);try{if(rule246()&&f&&S.hp<h0&&S.hp>0){const c=RACEC36[race36(f)],red=c?raceAff36('RS'+c):0;if(red)S.hp=Math.min(stats().HP,S.hp+Math.round((h0-S.hp)*Math.min(30,red)/100))}}catch(e){}return r}}
{const _mn=mkNamed36;mkNamed36=function(x){const g=_mn.apply(this,arguments);try{const src=MOB36.find(m=>m.id===x.src),race=src?src.race:(MOBS[AREAS[+String(x.src).slice(4)]?.boss]&&raceOf(AREAS[+String(x.src).slice(4)].boss)),c=RACEC36[race]||'BEAST';
  const id=(x.k==='NECK'||x.k==='RING'||WPN.has(x.k))?'VS'+c:'RS'+c,A=AFF6[id];if(A){g.af=(g.af||[]).filter(a=>(AFF6[a.id]||{}).g!==A.g);const t=rollTier();g.af.unshift({id,t,v:affVal(A,t,x.lv)})}}catch(e){}return g}}
/* ============================== 3.0 微風草原深做：每種魔物的招牌技能（取代一個隨機技能） ============================== */
const SIG36={'史萊姆':['M029','黏液噴射'],'角兔':['M013','衝角突刺'],'草狼':['M011','群狼撕咬'],'野豬':['M003','蠻橫衝撞'],'哥布林':['M020','哥布林亂棒'],'泥史萊姆':['M036','泥沼吞噬'],
  '電光兔':['M025','靜電跳躍'],'盜賊':['M041','亂刀'],'草原鴉':['M040','連環啄擊'],'苔蟹':['M006','縮殼'],'田蟲':['M049','毒顎'],'狼騎兵':['M019','騎狼衝鋒']};
const sigOf36=id=>{const m=MOB36.find(x=>x.id===id);if(!m||m.r!==0)return null;const keys=Object.keys(SIG36).sort((a,b)=>b.length-a.length),k=keys.find(c=>m.n.endsWith(c));return k?SIG36[k]:null};
for(const m of MOB36){const sg=sigOf36(m.id);if(sg&&SKM['v6'+sg[0]])SKM['sig36'+m.id]=Object.assign({},SKM['v6'+sg[0]],{n:sg[1]})}
{const _sk=skills6;skills6=function(id){const o=_sk.apply(this,arguments);try{if(SKM['sig36'+id]&&rule246()){const out=o.slice();if(out.length>1)out[out.length-1]='sig36'+id;else out.push('sig36'+id);return out}}catch(e){}return o}}
{const _t=trait36;trait36=function(id){const t=_t.apply(this,arguments),sg=sigOf36(id);return sg?t+`・招牌技「${sg[1]}」`:t}}

/* 地圖列表標出「已接委託」的目標魔物（討伐指定魔物、或要交的素材的來源魔物） */
function qTgt36(id){try{for(const q of Q36){const st=(S.q6||{})[q.id];if(!st||!st.acc||q6Prog(q)>=q.c)continue;if(q.t==='km'&&q.tgt===id)return 1;if(q.t==='it'&&MAT36BY[id]&&MAT36BY[id].id===q.tgt)return 1}}catch(e){}return 0}
/* 挖礦也能挖到強化石：礦脈每次 25%（採集等級越高越多）得 1～2 個該地區的強化石 */
{const _g=ACT.mapGather6;ACT.mapGather6=function(v){const n0=RUN&&RUN.nodes?RUN.nodes.length:0,sl=+String(v||'').split('|')[2],j=+String(v||'').split('|')[1];const r=_g.apply(this,arguments);
  try{if(RUN&&RUN.nodes&&RUN.nodes.length>n0){const X=(mapSlots6(RUN.area,j)||[])[sl];if(X&&X.k==='G'&&X.g===0){let L=1;try{L=lifeLvOf6(lifeExp6('g')).L}catch(e){}if(Math.random()<.25+L*.005){const got=[];give6(matId(RUN.area,5),1+(Math.random()<.25+L*.01?1:0),got);RUN.loot.items.push(...got);
    if(RUN.view&&RUN.view.type==='res')RUN.view.text+=`　⛏ 挖到 ${got.join('、')}！`;else blog(`⛏ 挖到 ${got.join('、')}！`);render()}}}}catch(e){}return r}}

/* ============================== 3.0 道具補齊：藥草叢稀有產物「珍稀草藥」、秘藥與地區料理的製作配方（蜜可的製藥） ============================== */
for(const m of V6.MAT)if(/7$/.test(m.id)&&ITEMS[m.id])ITEMS[m.id].d='藥草叢裡偶爾採到的珍稀草藥，做秘藥用';
{const _g=ACT.mapGather6;ACT.mapGather6=function(v){const n0=RUN&&RUN.nodes?RUN.nodes.length:0,sl=+String(v||'').split('|')[2],j=+String(v||'').split('|')[1];const r=_g.apply(this,arguments);
  try{if(RUN&&RUN.nodes&&RUN.nodes.length>n0){const X=(mapSlots6(RUN.area,j)||[])[sl];if(X&&X.k==='G'&&X.g===1){let L=1;try{L=lifeLvOf6(lifeExp6('g')).L}catch(e){}if(Math.random()<.2+L*.005){const got=[];give6(matId(RUN.area,7),1,got);RUN.loot.items.push(...got);
    if(RUN.view&&RUN.view.type==='res')RUN.view.text+=`　❀ 採到 ${got.join('、')}！`;else blog(`❀ 採到 ${got.join('、')}！`);render()}}}}catch(e){}return r}}
const REC36={6:{n:'秘藥',mats:[[7,1],[2,4],[3,2]],feeK:2},5:{n:'地區料理',mats:[[4,3],[2,3]],feeK:1}};
function rec36(id){const m=/^IT(\d\d)([56])$/.exec(String(id||''));if(!m)return null;const z=+m[1]-1,R=REC36[+m[2]],fee=((NPC8CFG.brew.fee[z]||[])[0]||5)*R.feeK;if(!ITEMS[id])return null;return {id,z,mats:R.mats.map(([k,q])=>[matId(z,k),q]),fee}}
function brew36(id,n){const I=rec36(id);if(!I||![1,5].includes(n))return {ok:false,why:'無法製作'};if(!shopZones8().includes(I.z))return {ok:false,why:'這個區域還沒解鎖'};
  for(const [m,q] of I.mats)if((S.items[m]||0)<q*n)return {ok:false,why:`${inm8(m)}不足`};if(S.gold<I.fee*n)return {ok:false,why:`需要 ${I.fee*n} G`};
  S.gold-=I.fee*n;for(const [m,q] of I.mats)addItem(m,-q*n);addItem(id,n);return {ok:true,got:n}}
ACT.brew36=function(v){const [id,n]=String(v||'').split('|');const r=brew36(id,+n||1);if(!r.ok){toast(r.why);return}toast(`製作完成：${ITEMS[id].n}×${r.got}`);save();render()};
{const _b=NPCBODY.shop.brew;NPCBODY.shop.brew=function(){const h=_b.apply(this,arguments);if(!rule246())return h;const z=shopZone8(),own=k=>S.items[k]||0;
  const rows=[6,5].map(k=>{const I=rec36('IT'+String(z+1).padStart(2,'0')+k);if(!I)return '';const need=I.mats.map(([m,q])=>`${inm8(m)} ${q}（持有 ${own(m)}）`).join('、');const ok=I.mats.every(([m,q])=>own(m)>=q)&&S.gold>=I.fee;
    return `<div class="item"><span class="grow"><b>${ITEMS[I.id].n}</b><span class="sub">${ITEMS[I.id].d}・持有 ${own(I.id)}　需要：${need}、${I.fee} G</span></span><button class="btn sm" data-a="brew36" data-v="${I.id}|1" ${ok?'':'disabled'}>做 1</button><button class="btn sm" data-a="brew36" data-v="${I.id}|5">做 5</button></div>`}).join('');
  return h+`<div class="gsec"><b>高級製藥</b><span class="sub">秘藥要用藥草叢偶爾採到的珍稀草藥；地區料理用魔物素材和草藥。</span><div class="list">${rows}</div></div>`}}

/* ============================== 選怪列表：簡短介紹＋招式＋掉落（玩家回饋：特性不用列，掉落要寫清楚機率） ============================== */
const FLAV36=[['墨史萊姆','沾滿墨水的史萊姆，會噴出黑色黏液'],['泥史萊姆','滾在泥巴裡的史萊姆，黏答答又難纏'],['史萊姆','軟綿綿的可愛史萊姆，最常見的魔物'],['電光兔','全身帶電的兔子，靠近會被電到'],['角兔','頭上長角的兔子，衝撞很痛'],
 ['狼騎兵','騎著野狼的哥布林，衝鋒很快'],['月狼','月光下特別兇猛的狼'],['暴雪狼','在暴風雪中獵食的白狼'],['雪狼','雪原上成群行動的狼'],['影狼','藏在陰影裡偷襲的黑狼'],['森狼','森林裡的灰狼，會一起圍攻'],['草狼','草原上的野狼，喜歡成群結隊'],['狼','兇猛的狼'],
 ['野豬','脾氣暴躁的野豬，會直線衝撞'],['棘豬','背上長刺的野豬，打牠會被刺到'],['哥布林','矮小狡猾的哥布林，拿著木棒亂揮'],['盜賊','專搶旅人的盜賊，出手很快'],['逃兵','逃離軍隊的士兵，盔甲還很堅固'],['重盾','拿著大盾的逃兵，很難打穿'],['頭目','盜賊的頭頭，比手下兇狠得多'],
 ['鴉','黑色的烏鴉，喜歡啄人'],['蟹','背著苔蘚的螃蟹，殼很硬'],['田蟲','土裡鑽出來的大蟲，會咬人'],['書蟲','啃食古書的大蟲'],['岩蟲','在岩石裡鑽洞的蟲'],['深淵蟲','從裂縫爬出的怪蟲'],['蟲','會咬人的大蟲'],
 ['孢母','長滿孢子的巨大菇母，會放毒霧'],['魂菇','吸收靈魂的發光蘑菇'],['毒菇','有毒的蘑菇，別碰'],['樹精','會走路的樹，動作慢但很耐打'],['根衛','守護森林的樹根守衛'],['德魯伊','森林裡的老德魯伊，會用自然魔法'],['風精','調皮的風之精靈，很難打中'],
 ['熔岩蝠','身上帶火的蝙蝠'],['毒氣蝠','會噴毒氣的蝙蝠'],['蝙蝠','洞窟裡成群的蝙蝠'],['骷髏','還會動的骷髏'],['晶岩魔像','身上長滿水晶的魔像'],['天候魔像','控制天氣的古代魔像'],['魔像','石頭做的守衛，很硬'],['甲蟲','背殼像礦石一樣硬的甲蟲'],['鼴','會鑽地的大鼴鼠'],['工頭','礦坑裡的工頭，拿著鐵鎬'],['燈魂','提著燈游蕩的亡魂'],['鏽衛','生鏽的古代守衛'],
 ['霜巨人','冰原上的巨人，力氣很大'],['冰熊','雪山上的大白熊'],['冰棘','長滿冰刺的植物'],['冰精','冰之精靈，會冰凍敵人'],['風暴精','操縱雷雨的精靈'],['雪巫','會用冰雪魔法的巫師'],['龍巫','侍奉龍族的巫師'],['鷹','在高空盤旋的猛禽'],['雪人','雪山上的大雪人'],
 ['黑騎士','穿著黑甲的騎士，防禦很強'],['古城騎士','守護古城的亡靈騎士'],['血騎士','嗜血的騎士亡靈'],['幽魂術士','亡靈術士，會用暗魔法'],['幽影','飄忽不定的影子'],['怨靈','充滿怨念的亡魂'],['沼泥','沼澤裡的泥怪'],['咒鎧','被詛咒的空盔甲'],['祭司','神祕的祭司，會詛咒人'],['魔將','守門的魔族將軍'],['惡魔','從深淵來的惡魔'],['小鬼','頑皮又惡毒的小惡魔'],['影犬','裂谷裡的影子獵犬'],['魔眼','漂浮的巨大眼球'],
 ['封印衛士','守護封印的石像衛士'],['檔案管理者','書庫裡的古代管理員'],['鏡蛾','翅膀像鏡子的大飛蛾'],['石像鬼','會飛的石像'],['幼龍','還很小的龍，但已經會噴火'],['飛龍','速度很快的飛龍'],['地龍','披著岩甲的地龍'],['冰龍','吐出寒氣的冰龍'],['龍人','有龍血統的戰士'],['火精','火焰精靈'],['龍蜥','像龍一樣的大蜥蜴']];
/* 3.2.20 魔物介紹詞：原本沒有介紹的首領與岔路魔物（取代「教學／稀有」等設計備註） */
const FLAVX36={"巨型稻草人":"被雷劈過還站著的稻草人，肚子裡燒著不滅的火","鏽蝕守衛":"老舊的看門機械，零件鬆了就會整個炸開","霧影狐":"在霧裡忽隱忽現的狐狸，總在你看不見的地方","石環守靈":"守護古老石環的精靈，靠近的人都會被趕走","腐根蛇":"從腐爛樹根裡鑽出的大蛇，毒液會讓傷口潰爛","礦工殭屍頭":"帶著整隊殭屍礦工的頭頭，死了還在找礦","岩甲蜈蚣":"全身包著岩石的巨大蜈蚣，在礦道裡橫衝直撞","火蜥蜴王":"住在熔岩坑裡的蜥蜴之王，吐息能把鐵燒紅","雪怪":"山頂雪地裡的大塊頭，一拳就能打碎冰牆","冰晶元素":"寒氣凝成的晶體生物，靠近就會被凍傷","霧將軍":"指揮黑霧大軍的將領，盔甲裡只剩一團霧","沼澤女王":"統治沼澤的巨大花妖，根鬚遍布整片泥地","天候核心":"要塞深處操縱風雨的機關，會讓天氣突然變臉","掠奪者首領":"帶著一群強盜打劫商隊的老大，出手又快又狠","掘墓人":"在墓地挖了一輩子坑的怪人，現在想把你埋進去","灰冠司祭":"灰冠教團的祭司，用禱詞召喚可怕的力量","下水道鼠王":"吃垃圾長大的巨鼠，身邊永遠跟著一群小鼠","活化魔典":"自己翻頁的魔法書，每一頁都寫著攻擊咒文","時之看守":"守在時鐘塔裡的老人，能讓時間慢下來","骨龍":"只剩骨頭的古龍，空洞的眼裡燃著鬼火","雷鳥":"張開翅膀就會打雷的巨鳥，在山谷上空盤旋","侵蝕者":"從裂谷深處爬出的魔物，碰到的東西都會腐朽","虛空蝠群":"成群結隊的黑色蝙蝠，像一團會咬人的影子","魔族決鬥者":"喜歡跟強者單挑的魔族劍士，從不逃跑","凝視之眼":"飄在空中的巨大眼球，被盯上就會頭暈","叛變騎士長":"背叛王國的騎士團長，劍術依然一流","英雄殘影":"古代英雄留下的影子，還記得當年的招式","碎晶守護者":"用碎水晶拼成的守衛，被打碎了也會重新長好","灰冠教主":"灰冠教團的首領，一切災難背後的主謀","地下室之主":"躲在地下室深處的機關怪，守著主人留下的寶物","古精靈王":"森林最古老的精靈，魔法和森林一樣深不可測","寶庫守護者":"看守礦坑寶庫的巨大石像，誰靠近就打誰","冰后":"住在冰宮裡的女王，一揮手就是暴風雪","霧之化身":"整片黑霧凝聚成的怪物，打散了還會再聚起來","黑市之王":"地下黑市的老闆，手下和暗器多到數不清","失落的時間":"被時間遺忘的魔導師，困在書庫裡不知過了幾百年","古龍之魂":"遠古巨龍的靈魂，即使沒有身體也威力驚人","密道魔君":"盤踞在地下密道的魔王，掌控整片裂谷的魔物","第七位英雄":"傳說中消失的第七位英雄，如今站在你的對面","沼澤水蛭":"藏在泥水裡的大水蛭，黏上就會吸血","蘆葦鱷王":"藏身蘆葦叢的巨鱷，一口能咬斷小船","螢光菇":"在黑暗中發光的蘑菇，會噴出讓人發昏的孢子","洞穴盲蝠":"看不見但耳朵超靈的蝙蝠，聽到聲音就撲過來","苔石人":"長滿青苔的石頭人，動作慢但很耐打","劇毒孢子母":"洞穴深處的大蘑菇，到處散播毒孢子","千眼螢后":"全身發光的螢火蟲女王，身上好像有一千隻眼睛","蒸汽元素":"礦坑溫泉冒出的熱氣生物，摸一下就會燙傷","礦工幽靈":"死在礦坑裡的礦工，還拿著十字鎬四處遊蕩","極光狐":"毛色像極光一樣閃耀的狐狸，跑起來留下彩光","冰晶蛾":"翅膀是冰晶做的飛蛾，拍動時會灑下冰霜","雪原巨人":"雪原上的巨人族，扛著整棵樹當武器","極光守護靈":"守護極光的精靈，會用七彩光芒攻擊","鐵傀儡":"要塞量產的鐵製士兵，不怕痛也不會累","齒輪蜘蛛":"用齒輪組成的機械蜘蛛，在牆上爬來爬去","蒸汽騎士":"靠蒸汽驅動的鐵甲騎士，衝鋒時噴出白煙","失控機兵":"程式壞掉的戰鬥機器，見人就打","兵工廠核心":"要塞兵工廠的心臟，不停製造新的機械士兵","水道水鬼":"淹死在水道裡的亡魂，會把人拖進水裡","斷橋黑騎":"守在斷橋邊的黑色騎士，誰都不准通過","收費隊長":"在街道設關卡收過路費的惡霸，不給錢就動手","黑水船長":"幽靈船的船長，帶著一身海水和腐臭","咒文書頁":"從禁書飛出來的書頁，上面的咒文會自己發動","封印守衛":"看守禁書封印的石像，絕不讓人靠近","禁書魔導師":"讀了禁書而發狂的魔導師，死後仍在研究","岩甲護巢龍":"守護龍巢的幼龍，全身覆著堅硬的岩甲","熔岩母龍":"在熔岩裡孵蛋的巨龍，噴出的火能熔化岩石","虛空看門者":"守在虛空之門前的魔物，不讓任何人進出","墓園騎士":"守護古城墓園的亡靈騎士，至今仍在巡邏","血誓騎士":"立下血之誓約的騎士，越受傷越瘋狂","第七英雄的守墓人":"守護第七位英雄墳墓的亡靈，忠誠到死後也不離開"};
var flav36=n=>{if(FLAVX36[n])return FLAVX36[n];for(const [k,d] of FLAV36)if(n.includes(k))return d;return ''};
function mobInfo36(id,k){const M=MOBS[id]||{},m=MOB36.find(x=>x.id===id)||{};let sk=[];try{sk=skills6(id,role6Of(id),k==='B'||k==='S'?'B':k==='E'?'E':'N').map(x=>{let al=null;try{al=globalThis.ALT6&&ALT6.of(id).o[String(x).replace(/^v6/,'')]}catch(_){}return al?al[0]:SKM[x]&&SKM[x].n}).filter(Boolean).slice(-2)}catch(e){}   /* 招式名用該魔物在戰鬥中的實際名稱 */
  const gp=k==='N'?GDROP6.N:k==='E'?65:100,loot=(typeof lootTx36==='function'&&LOOT36[id])?lootTx36(id):'',mat=MAT36BY[id];
  const d=flav36(M.n||'');   /* 3.2.20：一律顯示介紹詞（不再顯示「教學／稀有」等備註） */
  return `<span class="sub">${esc(d)}</span>${sk.length?`<span class="sub">招式：${sk.map(esc).join('、')}</span>`:''}<span class="sub">掉落：${mat?esc(mat.n)+(k==='N'?'（35%）':'')+'、':''}${loot?`裝備 ${gp}%（${loot}）`:''}</span>`}

/* 3.0 魔物小圖：還沒有專屬圖時，用原型魔物的圖＋換色（專屬圖放進 art/mob_<id>.webp 後自動優先） */
function mobIco36(id,M){const m=MOB36.find(x=>x.id===id);const fb='<b>'+esc(((M||{}).n||'?')[0])+'</b>';if(!m||typeof MISS==='undefined')return icon('mob_'+id,fb);
  const own=typeof hasArt==='function'?hasArt('mob_'+id)&&!MISS.has('mob_'+id):false,key=own?'mob_'+id:'mob_'+m.art;const h=icon(key,fb);if(key==='mob_'+id)return h;const F=String(m.f||'').replace(/"/g,'');return h.replace('<img class="ii"',`<img class="ii" style="filter:${F}"`).replace('<i class="ii at" style="',`<i class="ii at" style="filter:${F};`)}
/* 介紹文字：去掉區域前綴再比對（避免「盜賊草原鴉」被當成盜賊） */
{const _f=flav36;flav36=function(n){const m=MOB36.find(x=>x.n===n);if(m){const A=area36(m.r,m.a),p=(A.n||'').slice(0,2),b=n.startsWith(p)?n.slice(2):n;const d=_f(b);if(d)return d}return _f(n)}}

/* ============================== 野外戰鬥結算：只顯示這一場的掉落（原本 DROPS 會累積整趟探索，造成「說有掉裝備其實沒有」）；掉落框放大＋小圖示，勝利圖縮小 ============================== */
{const _sb=startBattle;startBattle=function(){if(RUN&&RUN.map){RUN.d0=DROPS.length;RUN.it0=Object.assign({},S.items);RUN.g0=S.gear.map(g=>g.u)}return _sb.apply(this,arguments)}}
{const _w=win;win=function(){const map=RUN&&RUN.map&&rule246(),d0=map?(RUN.d0||0):0,all=DROPS;if(map)DROPS=all.slice(d0);let r;try{r=_w.apply(this,arguments)}finally{if(map){const fresh=DROPS.slice();DROPS=all.concat(fresh.filter(g=>!all.includes(g)))}}
  try{if(map&&RUN&&RUN.view&&RUN.view.type==='res'){const v=RUN.view,g0=new Set(RUN.g0||[]),gs=S.gear.filter(g=>!g0.has(g.u)),it0=RUN.it0||{},its=Object.keys(S.items).map(k=>[k,(S.items[k]||0)-(it0[k]||0)]).filter(([k,n])=>n>0&&ITEMS[k]);
    const tile=(im,nm,sub,c)=>`<div class="lt36 ${c||''}"><span class="ico">${im}</span><b>${nm}</b>${sub?`<small>${sub}</small>`:''}</div>`;
    const gT=gs.map(g=>tile(gIco(g.id),`<span class="c${g.r}">${esc(gearName(g))}</span>`,`${RAR[g.r].n}・Lv.${g.lv}`,'g'));
    const iT=its.map(([k,n])=>{const m3=MAT36.find(x=>x.id===k);const im=m3?mobIco36(m3.mob,MOBS[m3.mob]):icon('item_'+k,ic('mat'));return tile(im,esc(ITEMS[k].n),'×'+n)});
    v.small=1;v.loot36=`<div class="lootbox36"><b>掉落</b><div class="lgrid">${gT.concat(iT).join('')||'<span class="sub">這次沒有掉落</span>'}</div></div>`;v.text=String(v.text||'').replace(/<br>戰利品：[^<]*/,'').replace('、0 G。','。');save();render()}}catch(e){}return r}}
(()=>{try{const st=document.createElement('style');st.textContent='.ressm .duo{transform:scale(.55);transform-origin:50% 0;height:110px;overflow:visible}.ressm h3{margin:4px 0}.ressm p{font-size:13px}.lootbox36{border:1px solid rgba(217,174,76,.45);border-radius:10px;padding:10px;margin:8px 0;background:rgba(217,174,76,.06)}.lootbox36>b{display:block;margin-bottom:6px;color:var(--gold,#d9ae4c)}.lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.lt36{display:flex;align-items:center;gap:8px;padding:6px;border-radius:8px;background:rgba(255,255,255,.05)}.lt36 .ico{width:44px;height:44px;flex:none}.lt36 b{font-size:13px;line-height:1.2}.lt36 small{display:block;color:var(--sub);font-size:11px}.lt36.g{border:1px solid rgba(255,255,255,.12)}';document.head.appendChild(st)}catch(e){}})();

/* ============================== 3.0 野外結算畫面（打怪／挖礦／採藥）全部改用新版，不再出現舊關卡制的路線列、「已獲得」、「繼續前進」 ============================== */
{const _g=ACT.mapGather6;ACT.mapGather6=function(){try{if(RUN&&RUN.map){RUN.it0=Object.assign({},S.items);RUN.g0=S.gear.map(g=>g.u);RUN.e0=[S.lv,S.exp]}}catch(e){}return _g.apply(this,arguments)}}
{const _sb=startBattle;startBattle=function(){try{if(RUN&&RUN.map)RUN.e0=[S.lv,S.exp]}catch(e){}return _sb.apply(this,arguments)}}
function loot36(){const it0=RUN.it0||{},g0=new Set(RUN.g0||[]),gs=S.gear.filter(g=>!g0.has(g.u)),its=Object.keys(S.items).map(k=>[k,(S.items[k]||0)-(it0[k]||0)]).filter(([k,n])=>n>0&&ITEMS[k]);
  const tile=(im,nm,sub,c)=>`<div class="lt36 ${c||''}"><span class="ico">${im}</span><b>${nm}</b>${sub?`<small>${sub}</small>`:''}</div>`;
  const gT=gs.map(g=>tile(gIco(g.id),`<span class="c${g.r}">${esc(gearName(g))}</span>`,`${RAR[g.r].n}・Lv.${g.lv}`,'g'));
  const iT=its.map(([k,n])=>{const m3=MAT36.find(x=>x.id===k);const im=m3?mobIco36(m3.mob,MOBS[m3.mob]):icon('item_'+k,ic(/^IT/.test(k)?'potion':'mat'));return tile(im,esc(ITEMS[k].n),'×'+n)});
  return `<div class="lootbox36"><b>獲得</b><div class="lgrid">${gT.concat(iT).join('')||'<span class="sub">這次沒有掉落</span>'}</div></div>`}
{const _vr=vRun;vRun=function(){try{if(RUN&&RUN.map&&rule246()&&RUN.view&&RUN.view.type==='res'&&!B){const v=RUN.view,A=area36(RUN.area,RUN.map.loc),gath=/採礦|採藥/.test(v.title||'');
  const xp=(()=>{const m=/獲得 (\d+) EXP/.exec(v.text||'');return m?+m[1]:0})(),lvUp=RUN.e0&&S.lv>RUN.e0[0];
  const extra=String(v.text||'').split(/<br>|　/).filter(t=>/稀有發現|挖到|採到 .*！|升到|首領|討伐/.test(t)&&!/^採到 .*。/.test(t)).join('<br>');
  const head=gath?`<div class="rh36"><span class="rico36">${v.title==='採礦'?'⛏':'🌿'}</span><div><b>${v.title}完成</b><small>${esc(AREAS[RUN.area].n)}・${esc(A.n)}</small></div></div>`
    :`<div class="rh36"><span class="rico36">${art(HK()+'_win','','r11')}</span><div><b>${esc(v.title||'戰鬥勝利')}</b><small>${esc(AREAS[RUN.area].n)}・${esc(A.n)}</small></div></div>`;
  const sum=gath?`<p class="sub">每個${v.title==='採礦'?'礦脈':'藥草叢'}可採 3 次，採光後 10 分鐘恢復。</p>`:`<p>${(/擊敗 ([^！]*)！/.exec(v.text||'')||[])[0]||''}${xp?` <b class="c2">+${xp} EXP</b>`:''}${lvUp?` <b class="c4">升到 Lv.${S.lv}！</b>`:''}</p>`;
  return `<div class="panel res36">${head}${sum}${v.loot36||loot36()}${extra?`<p class="sub">${extra}</p>`:''}<button class="btn pri big" data-a="runNext" style="margin-top:8px;width:100%">回到地圖</button></div>`}}catch(e){}return _vr.apply(this,arguments)}}
(()=>{try{const st=document.createElement('style');st.textContent='.res36 .rh36{display:flex;gap:12px;align-items:center;margin-bottom:8px}.res36 .rh36 b{font-size:20px;display:block}.res36 .rh36 small{color:var(--sub)}.rico36{width:64px;height:64px;display:flex;align-items:center;justify-content:center;font-size:40px;border-radius:12px;background:rgba(217,174,76,.1);overflow:hidden}.rico36 img,.rico36 .art{max-width:64px;max-height:64px}';document.head.appendChild(st)}catch(e){}})();

/* ====== 3.0 自動掛機（取代舊背景掛機與地圖內「自動狩獵」）======
   選大地區＋區域 → 放著自動打該區一般魔物（關掉遊戲也算，最多 12 小時）。
   掛機中：Q 版主角持續打扁史萊姆的小動畫；結束：寶箱打開逐一顯示收益。
   收益：經驗（該區魔物等級 ×0.2、超等遞減）、該區魔物素材、裝備（照該區魔物掉落表），不掉金幣。 */
AHUNT36=false;ACT.ahunt36=function(){toast('地圖內自動狩獵已改為「自動掛機」，請到 冒險 → 掛機');render()};
{const _mh=mapHtml6;mapHtml6=function(){const h=_mh.apply(this,arguments);try{return h.replace(/<div class="row"><button class="btn big[^"]*" data-a="ahunt36">[^<]*<\/button>(<button class="btn big" data-a="mapHome6">回城<\/button>)<\/div>/,'$1')}catch(e){return h}}}
let IDLE36={r:null,j:0};
function idleOpenR36(){const o=[];for(let i=0;i<AREAS.length;i++)if(S.main.ch>=i&&AREA36.some(x=>x.r===i))o.push(i);return o.length?o:[0]}
function idleLocs36(i){return mapLocs6(i).filter(L=>L.j<=5&&L.mobs&&L.mobs.length)}
function idleMobs36(i,j){return MOB36.filter(m=>m.r===i&&m.a===j&&m.k==='N')}
function idleCalc36(){const I=S.idle;if(!I||I.v!==36)return null;const A3=area36(I.r,I.j),ms=Math.min(IDLE_CAP,Math.max(0,Date.now()-I.start)),h=ms/3600e3,ms3=idleMobs36(I.r,I.j),
  mlv=ms3.length?ms3.reduce((s,m)=>s+(m.lv||A3.lo),0)/ms3.length:A3.lo,eff=Math.max(.25,Math.min(1.2,.7+(S.lv-A3.lo)*.08)),kills=Math.floor(h*90*eff),
  pen=typeof regPen6==='function'?regPen6(S.lv,A3.hi):1,exp=Math.round(kills*expBase6(mlv)*.2*pen);
  return{a:{n:A3.n},A3,ms,h,eff,kills,exp,gold:0,mats:Math.round(kills*.0875*10)/10,gear:Math.round(idleExp(kills,.011,6)*10)/10,rare:eff>=.6?Math.round(idleExp(Math.floor(h),1/6,2)*10)/10:0,stone:0,pot:0,mobs:ms3}}
{const _ic=idleCalc;idleCalc=function(){if(S.idle&&S.idle.v===36)return idleCalc36();return _ic.apply(this,arguments)}}
const idleLine36=c=>`擊倒 <b>${c.kills}</b>　經驗 <b>${c.exp}</b>　素材 約 <b>${c.mats}</b>　裝備 約 <b>${Math.round((c.gear+c.rare)*10)/10}</b> 件`;
setInterval(()=>{try{if(!S||!S.idle||S.idle.v!==36)return;const t=$('#idleT36'),g=$('#idleG36');if(!t)return;const c=idleCalc36();t.textContent=hms(c.ms);if(g)g.innerHTML=idleLine36(c)}catch(e){}},1000);
function idleAnim36(){const hk=(typeof AK==='function'&&hasArt(AK()+'_fn'))?AK():'an_swordsman_'+(S.sex==='f'?'f':'m'),fa=hasArt(hk+'_fa')?hk+'_fa':hk+'_fn';
  return `<div class="ia36"><div class="ia36-g"></div><div class="ia36-h"><img class="f1" src="${artSrc(hk+'_fn')}" alt=""><img class="f2" src="${artSrc(fa)}" alt=""></div><div class="ia36-s"><img src="${artSrc('mob_slime')}" alt=""></div><span class="ia36-d">-${Math.max(8,Math.round(stats().ATK||20))}</span><span class="ia36-d d2">-${Math.max(8,Math.round((stats().ATK||20)*1.4))}</span></div>`}
vIdle=function(){if(S.idle&&S.idle.v!==36){const c=idleCalc();return `<div class="panel idlep on"><h3>⏳ 舊版掛機進行中</h3><p class="sub">舊版掛機已停用，結算後可使用新的自動掛機。</p><button class="btn pri big" data-a="idleEnd">結算舊版掛機</button></div>`}
  if(S.idle){const c=idleCalc36();return `<div class="panel idlep on"><div class="row"><h3 class="grow">⚔ 自動掛機中・${esc(c.A3.n)}</h3><span class="tag ${c.eff>=1?'ok':c.eff<.6?'red':''}">效率 ${Math.round(c.eff*100)}%</span></div>${idleAnim36()}
    <div class="idle-t" id="idleT36">${hms(c.ms)}</div><div class="idle-g" id="idleG36">${idleLine36(c)}</div><p class="sub">最多 12 小時，關掉遊戲也會累積。掛機中不能出發冒險。回城後才能結算。</p><button class="btn pri big" data-a="idleEnd">結束掛機・打開寶箱</button></div>`}
  const R=idleOpenR36();if(IDLE36.r==null||!R.includes(IDLE36.r))IDLE36.r=R[R.length-1];const Ls=idleLocs36(IDLE36.r);if(!Ls.some(L=>L.j===IDLE36.j))IDLE36.j=(Ls[0]||{j:0}).j;
  const A3=area36(IDLE36.r,IDLE36.j),eff=Math.max(.25,Math.min(1.2,.7+(S.lv-A3.lo)*.08)),ms3=idleMobs36(IDLE36.r,IDLE36.j),mlv=ms3.length?ms3.reduce((s,m)=>s+(m.lv||A3.lo),0)/ms3.length:A3.lo,
    kh=Math.floor(90*eff),xh=Math.round(kh*expBase6(mlv)*.2*(typeof regPen6==='function'?regPen6(S.lv,A3.hi):1));
  const rc=R.map(i=>`<button class="btn sm ${i===IDLE36.r?'on':''}" data-a="idleSel" data-v="r${i}">${esc(AREAS[i].n)}</button>`).join(''),
    lc=Ls.map(L=>`<button class="btn sm ${L.j===IDLE36.j?'on':''}" data-a="idleSel" data-v="j${L.j}">${esc(L.n)} <small>Lv.${L.lv}</small></button>`).join('');
  return `<div class="panel idlep"><div class="row"><h3 class="grow">⚔ 自動掛機</h3><span class="sub">離線也會累積</span></div><p class="sub">選好地點，角色會自動打那裡的一般魔物。結束時打開寶箱領取收益。</p>
    <b class="sub">大地區</b><div class="chips">${rc}</div><b class="sub">區域</b><div class="chips">${lc}</div>
    <div class="ia36-mobs">${ms3.slice(0,9).map(m=>`<span class="ico" title="${esc(m.n)}">${mobIco36(m.id,MOBS[m.id])}</span>`).join('')}</div>
    <p class="sub">預估每小時：擊倒約 ${kh}・經驗約 ${xh}・素材約 ${Math.round(kh*.0875)}・效率 ${Math.round(eff*100)}%${eff<.6?'（等級偏低，效率差）':''}</p>
    <button class="btn pri big" data-a="idleStart">在「${esc(A3.n)}」開始自動掛機</button></div>`};
ACT.idleSel=function(v){v=String(v);if(v[0]==='r'){IDLE36.r=+v.slice(1);IDLE36.j=0}else if(v[0]==='j')IDLE36.j=+v.slice(1);render()};
ACT.idleStart=function(){if(S.idle)return;if(RUN||B){toast('探索或戰鬥中不能開始掛機');return}const R=idleOpenR36();if(IDLE36.r==null||!R.includes(IDLE36.r))IDLE36.r=R[R.length-1];
  const Ls=idleLocs36(IDLE36.r);if(!Ls.some(L=>L.j===IDLE36.j))IDLE36.j=(Ls[0]||{j:0}).j;S.idle={v:36,r:IDLE36.r,j:IDLE36.j,start:Date.now()};save();toast(`開始在 ${area36(IDLE36.r,IDLE36.j).n} 自動掛機`);render()};
{const _st=idleSettle;idleSettle=function(){if(!(S.idle&&S.idle.v===36))return _st.apply(this,arguments);const c=idleCalc36();if(!c)return;const lv0=S.lv,gs=[],mats={};S.idle=null;gainExp(c.exp);
  const M=c.mobs.length?c.mobs:[null],nMat=idleRoll(c.kills,.0875,9999);for(let i=0;i<nMat;i++){const m=M[Math.floor(Math.random()*M.length)],t=m&&MAT36BY[m.id];if(t){addItem(t.id,1);mats[t.id]=(mats[t.id]||0)+1}}
  const nG=idleRoll(c.kills,.011,6),nR=c.eff>=.6?idleRoll(Math.floor(c.h),1/6,2):0,ob=B;
  try{for(let i=0;i<nG+nR;i++){const m=M[Math.floor(Math.random()*M.length)];B=m?{id:m.id}:null;const g=rollGear(I_R36(c),i<nG?0:2);if(g)gs.push(g)}}finally{B=ob}
  DROPS=[];IDLERES={c,lv0,lv1:S.lv,gs,mats,v:36};save();openM('idleRes')}}
function I_R36(c){const r=AREA36.find(x=>x.n===c.A3.n);return r?r.r:0}
{const _r=MV.idleRes;MV.idleRes=function(){const R=IDLERES;if(!R||R.v!==36)return _r.apply(this,arguments);const c=R.c;
  const tile=(im,nm,sub,k)=>`<div class="lt36 ch36i" style="animation-delay:${1.5+k*.12}s"><span class="ico">${im}</span><b>${nm}</b>${sub?`<small>${sub}</small>`:''}</div>`;let k=0;
  const T=[tile('<b style="font-size:20px">✦</b>',`+${c.exp} EXP`,R.lv0===R.lv1?'Lv.'+R.lv1:`升級！Lv.${R.lv0} → ${R.lv1}`,k++)]
    .concat([...R.gs].sort((a,b)=>b.r-a.r).map(g=>tile(gIco(g.id),`<span class="c${g.r}">${esc(gearName(g))}</span>`,`${RAR[g.r].n}・Lv.${g.lv}`,k++)))
    .concat(Object.entries(R.mats).map(([id,n])=>{const m3=MAT36.find(x=>x.id===id);return tile(m3?mobIco36(m3.mob,MOBS[m3.mob]):icon('item_'+id,ic('mat')),esc((ITEMS[id]||{}).n||id),'×'+n,k++)}));
  return{t:'掛機收益',b:`<div class="ch36"><div class="ch36-box"><img class="ch36-c" src="${artSrc('event_chest')}" alt=""><div class="ch36-glow"></div></div>
    <div class="ir-h">${esc(c.A3.n)}・${hms(c.ms)}・擊倒 ${c.kills}</div><div class="lgrid">${T.join('')}</div>${!R.gs.length&&!Object.keys(R.mats).length?'<p class="sub ch36i" style="animation-delay:1.6s">這次只有經驗，掛久一點收穫更多。</p>':''}</div><button class="btn pri big" data-a="closeM">收下</button>`}}}
(()=>{try{const st=document.createElement('style');st.textContent=`
.ia36{position:relative;height:150px;margin:8px auto;max-width:320px;overflow:hidden;border-radius:12px;background:linear-gradient(#cfe9ff,#eaf6ff 60%,#9fd27a 60%,#7cbf55)}
.ia36-g{position:absolute;left:0;right:0;bottom:0;height:40%;background:repeating-linear-gradient(90deg,rgba(0,0,0,.04) 0 12px,transparent 12px 24px)}
.ia36-h{position:absolute;left:18%;bottom:14px;width:96px;height:96px}.ia36-h img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.ia36-h .f1{animation:ia36a 1.2s steps(1) infinite}.ia36-h .f2{animation:ia36b 1.2s steps(1) infinite}
@keyframes ia36a{0%,45%{opacity:1}50%,95%{opacity:0}}@keyframes ia36b{0%,45%{opacity:0}50%,95%{opacity:1}}
.ia36-h{animation:ia36m 1.2s ease-in-out infinite}@keyframes ia36m{0%,40%{transform:translateX(0)}50%{transform:translateX(18px)}70%,100%{transform:translateX(0)}}
.ia36-s{position:absolute;right:16%;bottom:14px;width:84px;height:84px;transform-origin:50% 100%;animation:ia36s 1.2s ease-out infinite}.ia36-s img{width:100%;height:100%;object-fit:contain}
@keyframes ia36s{0%,48%{transform:scale(1,1)}55%{transform:scale(1.35,.35)}70%{transform:scale(1.25,.45)}85%{transform:scale(.95,1.08)}100%{transform:scale(1,1)}}
.ia36-d{position:absolute;right:22%;bottom:90px;font-weight:900;color:#e24;text-shadow:0 2px 0 #fff;opacity:0;animation:ia36d 1.2s ease-out infinite}
.ia36-d.d2{animation-delay:2.4s;animation-duration:2.4s;right:14%;color:#f80}
@keyframes ia36d{0%,50%{opacity:0;transform:translateY(0)}55%{opacity:1}90%{opacity:0;transform:translateY(-34px)}100%{opacity:0}}
.ia36-mobs{display:flex;gap:4px;flex-wrap:wrap;margin:6px 0}.ia36-mobs .ico{width:40px;height:40px}
.ch36{text-align:center}.ch36-box{position:relative;width:150px;height:150px;margin:0 auto 6px}
.ch36-c{width:100%;height:100%;object-fit:contain;animation:ch36s 1.4s ease-in-out forwards}
@keyframes ch36s{0%{transform:scale(.6) rotate(0)}15%{transform:scale(1) rotate(-6deg)}25%{transform:rotate(6deg)}35%{transform:rotate(-6deg)}45%{transform:rotate(6deg)}55%{transform:rotate(0) scale(1)}75%{transform:scale(1.18)}100%{transform:scale(1)}}
.ch36-glow{position:absolute;inset:-20px;border-radius:50%;background:radial-gradient(rgba(255,220,90,.9),rgba(255,220,90,0) 65%);opacity:0;animation:ch36g 1.6s ease-out 1.1s forwards;pointer-events:none}
@keyframes ch36g{0%{opacity:0;transform:scale(.4)}40%{opacity:1;transform:scale(1.2)}100%{opacity:.35;transform:scale(1)}}
.ch36i{opacity:0;animation:ch36i .4s ease-out forwards}@keyframes ch36i{from{opacity:0;transform:translateY(10px) scale(.9)}to{opacity:1;transform:none}}`;document.head.appendChild(st)}catch(e){}})();

/* ====== 3.0 第一章主線擴充：走遍微風草原 5 個區域（不另加經驗，獎勵維持原章節） ====== */
(function(){try{const c=CH[0];if(!c)return;
  c.goal='追查草原魔物變兇暴的原因，一路走到野獸王之丘';
  c.steps=[{type:'kill',mob:'zwaae',n:3,d:'晨風村外：擊退晨風哥布林'},{type:'kill',mob:'zwaam',n:1,d:'晨風村外：打倒區域首領「巨型稻草人」'},
    {type:'kill',mob:'zwaba',n:5,d:'狼嚎丘陵：擊退狼嚎草狼'},{type:'kill',mob:'zwabm',n:1,d:'狼嚎丘陵：打倒區域首領「灰牙頭狼」'},
    {type:'kill',mob:'zwacd',n:4,d:'盜賊營地：擊退盜賊'},{type:'kill',mob:'zwacm',n:1,d:'盜賊營地：打倒「盜賊頭目」，問出斗篷人的下落'},
    {type:'kill',mob:'zwadm',n:1,d:'風車廢墟：打倒在風車守著貨箱的「鏽蝕守衛」'},{type:'boss',mob:'goblinboss',d:'野獸王之丘：討伐哥布林戰酋，奪下黑色結晶'}];
}catch(e){console.error(e)}})();
const CH1L36=[
 [['旁白','哥布林的口袋裡，有幾顆被磨亮的黑色碎石。'],['{name}','哥布林會撿這種東西？……總覺得不對勁。'],['瑪莎（回想）','「村外的稻草人最近會自己動。小心點。」']],
 [['旁白','巨型稻草人倒下，胸口的補丁裂開，裡面塞滿了同樣的黑色碎石。'],['{name}','有人在用這種石頭「餵」魔物……'],['旁白','北邊的丘陵傳來狼嚎，比平常更近。']],
 [['旁白','狼群的眼睛泛著淡淡的紫光，打倒後光才慢慢退去。'],['{name}','紫光……跟那些碎石的顏色一樣。'],['旁白','丘陵頂上，一頭灰色的大狼正盯著{你|妳}。']],
 [['旁白','灰牙頭狼的頸上，掛著一條粗糙的皮繩，繩上綁著一枚盜賊的記號。'],['{name}','狼是被盜賊放出來的？'],['旁白','皮繩指著西邊——盜賊營地的方向。']],
 [['盜賊','別、別打了！我們只是幫人搬貨的！'],['{name}','搬什麼貨？替誰搬？'],['盜賊','黑石頭……一個穿斗篷的人付錢……頭目知道更多……']],
 [['盜賊頭目','……斗篷人說，石頭放在風車那邊，等哥布林來拿。'],['盜賊頭目','他還說，北邊的霧「要醒了」。我只知道這麼多！'],['{name}','風車廢墟……那裡以前是村子的磨坊。']],
 [['旁白','鏽蝕守衛倒下後，身後的貨箱裡空空如也，只剩一張被撕破的運貨單。'],['{name}','「交貨地點：野獸王之丘，戰酋收。」'],['露娜（遠處的聲音）','……{你|妳}也在追那些石頭嗎？'],['旁白','回頭時，只看到一盞藍色的提燈消失在坡下。']]];
{const _rn=runNext;runNext=function(){const r=_rn.apply(this,arguments);try{ch1Story36()}catch(e){}return r}}
function ch1Story36(){const m=S.main;if(STORY||B||!m||!m.acc||m.ch!==0||!rule246())return;const k=m.ss36||0;if(k>=m.step||k>=CH1L36.length)return;
  m.ss36=k+1;const L=CH1L36[k],sk=`story_ch1_s${k+1}_${S.sex}_usual`,key=hasArt(sk)&&ARTSET?sk:SKEY(1,'mid');if(k===5&&CH[0].mid&&!m.mid){play(L.concat(CH[0].mid),key,'第一章',()=>{m.mid=true;save();render()});return}play(L,key,'第一章',()=>{save();render()})}
{const _ma=ACT.mainAccept;ACT.mainAccept=function(){const r=_ma.apply(this,arguments);try{if(S.main.ch===0)S.main.ss36=0}catch(e){}return r}}

/* ====== 3.0 委託類型擴充：採集委託（gt）、區域圖鑑委託（ex），引導玩家逛完每個區域 ====== */
{const _g2=ACT.mapGather6;ACT.mapGather6=function(v){const n0=RUN&&RUN.nodes?RUN.nodes.length:0;const r=_g2.apply(this,arguments);try{if(RUN&&RUN.nodes&&RUN.nodes.length>n0){const [a,l]=String(v||'').split('|').map(Number);S.gc36=S.gc36||{};const k=a+'|'+l;S.gc36[k]=(S.gc36[k]||0)+1}}catch(e){}return r}}
(function(){try{for(const A of AREA36){if(A.hidden)continue;const ref=Q36.find(q=>q.r===A.r&&q.a===A.a)||{};const f=ref.f||'knight',z=ref.z||('Z'+String(A.r+1).padStart(2,'0')),k=A.r+'|'+A.a,
    ns=MOB36.filter(m=>m.r===A.r&&m.a===A.a&&m.k==='N').length;
  const add=q=>{if(!V6.QUEST.some(x=>x.id===q.id)){Q36.push(q);V6.QUEST.push(q)}};
  add({id:'Q39'+A.r+A.a+'g',z,r:A.r,a:A.a,n:`${A.n}：採集補給`,t:'gt',tgt:k,c:3,cond:`雜貨商諾拉：「礦石和藥草最近都缺貨，去${A.n}的礦脈或藥草叢採一些吧。」——在 ${A.n} 採集 3 次`,rw:'EXP基準×3、金幣×6、聲望'+f+'+8',rep:'可重接；無每日限制',f,npc:'雜貨商諾拉',story:`礦石和藥草最近都缺貨，去${A.n}的礦脈或藥草叢採一些吧。`});
  add({id:'Q39'+A.r+A.a+'x',z,r:A.r,a:A.a,n:`${A.n}：魔物圖鑑調查`,t:'ex',tgt:k,c:ns,cond:`公會書記艾倫：「幫公會記錄${A.n}的魔物吧，每種至少打倒一隻。」——打倒 ${A.n} 全部 ${ns} 種一般魔物各 1 隻`,rw:'EXP基準×4、金幣×10、聲望'+f+'+15',rep:'一次性',f,npc:'公會書記艾倫',story:`幫公會記錄${A.n}的魔物吧，每種至少打倒一隻。`})}}catch(e){console.error(e)}})();
{const _qp=q6Prog;q6Prog=function(q){if(q&&(q.t==='gt'||q.t==='ex')){const st=(S.q6||{})[q.id];if(!st||!st.acc)return 0;const [r,a]=String(q.tgt).split('|').map(Number);
  if(q.t==='gt')return Math.max(0,Math.min(q.c,((S.gc36||{})[q.tgt]||0)-(st.b||0)));dexInit();return Math.min(q.c,MOB36.filter(m=>m.r===r&&m.a===a&&m.k==='N'&&(S.dex.m[m.id]||0)>0).length)}return _qp.apply(this,arguments)}}
{const _qa=ACT.q6acc;ACT.q6acc=function(id){const q=V6.QUEST.find(x=>x.id===id);const r=_qa.apply(this,arguments);try{if(q&&q.t==='gt'&&S.q6[id]&&S.q6[id].acc){S.q6[id].b=(S.gc36||{})[q.tgt]||0;save()}}catch(e){}return r}}

/* ====== 3.0 委託人立繪：委託列表顯示委託人頭像；接受委託時委託人在該區域的背景前說明 ====== */
const QNPC36={'村長歐文':'npc_owen','衛兵隊長葛倫':'npc_guard','牧羊人老喬':'npc_joe','皮匠哈克':'npc_hark','商人卡爾':'npc_karl','磨坊主人貝絲':'npc_beth','雜貨商諾拉':'npc_grocer','公會書記艾倫':'npc_clerk','藥師瑪莎':'npc_martha','鐵匠巴爾德':'npc_bald'};
try{for(const k in QNPC36)if(!NPC[k])NPC[k]=QNPC36[k]}catch(e){}
function qNpcIco36(q){try{const k=q&&QNPC36[q.npc];if(!k||(ARTSET&&!ARTSET.has('portrait_'+k)))return '';return `<span class="ico qnpc36" title="${esc(q.npc)}"><img src="${artSrc('portrait_'+k)}" alt=""></span>`}catch(e){return ''}}
function qBg36(q){const k='area_zw'+q.r+'_'+q.a;return ARTSET&&ARTSET.has(k)?k:'area_plain'}
{const _qa=ACT.q6acc;ACT.q6acc=function(id){const q=V6.QUEST.find(x=>x.id===id);const was=!!(S.q6&&S.q6[id]&&S.q6[id].acc);const r=_qa.apply(this,arguments);
  try{if(!was&&q&&q.npc&&q.story&&S.q6[id]&&S.q6[id].acc&&!STORY&&QNPC36[q.npc])play([[q.npc,q.story]],qBg36(q),q.n,()=>{render()})}catch(e){}return r}}
(()=>{try{const st=document.createElement('style');st.textContent='.qnpc36{width:52px;height:52px;flex:none;border-radius:10px;overflow:hidden;background:rgba(255,255,255,.08)}.qnpc36 img{width:100%;height:130%;object-fit:cover;object-position:50% 0}';document.head.appendChild(st)}catch(e){}})();
/* 3.0.2：野外精英（地圖 E 欄位）強度上調：HP ×1.3、攻擊／魔攻 ×1.2（模擬：全身普通裝打精英剩血 50–90%，太輕鬆） */
const ELITE36={hp:1.3,atk:1.2};
{const _mf=ACT.mapFight6;ACT.mapFight6=function(v){const r=_mf.apply(this,arguments);try{if(B&&RUN)RUN.fid=B.id}catch(e){}try{if(B&&!B.el36&&rule246()){const [a,l,sl]=String(v||'').split('|').map(Number);const X=(mapSlots6(a,l)||[])[sl];if(X&&X.k==='E'){B.el36=1;B.max=B.hp=Math.round(B.max*ELITE36.hp);B.atk=Math.round(B.atk*ELITE36.atk);B.mag=Math.round(B.mag*ELITE36.atk)}}}catch(e){}return r}}

/* 3.0.2 共鬥：首領每次出手隨機選人（各 50%）。打向隊友的那一下不扣自己血，由隊友那邊的戰鬥承受；隊友倒下後只打你 */
const COOPTGT6=.5;
{const _at=allyTgt;allyTgt=function(){if(B&&B.coop&&!B.ally)return !B.coopDead&&Math.random()<COOPTGT6;return _at.apply(this,arguments)}}
{const _ah=allyHurt;allyHurt=function(base,nm,src){if(B&&B.coop&&!B.ally){B.coopAway=(B.coopAway||0)+1;blog(`${src} 的${nm}打向了 ${B.coopN}`);return}return _ah.apply(this,arguments)}}


/* 3.0.2：野外目標的魔物 ID（召喚物倒下時不會被當成野外目標結算） */
{const _mj=ACT.mapJoin6;if(_mj)ACT.mapJoin6=function(v){const r=_mj.apply(this,arguments);try{if(B&&RUN)RUN.fid=B.id}catch(e){}return r}}

/* ============================== 3.0.2 魔物飾品（鐵匠鋪） ==============================
   同種魔物素材 ×10＋區域魔物素材 ×5＋金幣 → 精良飾品；精英／稀有怪的素材 ×3 → 稀有飾品（特效 ×1.5）。
   等級跟裝備階段（Lv1／5／10）；首飾 HP +10／20／30、戒指 攻擊或魔攻 +1／2／3；同一種特效不疊加。 */
const MX36={
  slime:{nm:'黏液',sl:'NECK',fx:'受擊時 10% 機率回復 {v}% HP',v:[1,1.5,2]},
  mud:{nm:'泥殼',sl:'NECK',fx:'物理減傷 +{v}%',v:[1,1.5,2],st:'PRED'},
  boar:{nm:'獠牙',sl:'NECK',fx:'最大 HP +{v}%',v:[2,3,4],st:'HPP'},
  crab:{nm:'蟹螯',sl:'NECK',fx:'防禦 +{v}%',v:[2,3,4],st:'DEFP'},
  bug:{nm:'甲殼',sl:'NECK',fx:'魔法減傷 +{v}%',v:[1,1.5,2],st:'MRED'},
  rabbit:{nm:'兔牙',sl:'NECK',fx:'迴避 +{v}%',v:[.5,.8,1],st:'EVA'},
  wolf:{nm:'狼牙',sl:'RING',fx:'爆擊 +{v}%',v:[.5,.8,1],st:'CRIT'},
  spark:{nm:'雷牙',sl:'RING',fx:'行動後 {v}% 機率讓敵人感電（受到魔法傷害 +10%，2 回合）',v:[5,5,5]},
  crow:{nm:'鴉羽',sl:'RING',fx:'行動速度 +{v}%',v:[1,1.5,2],st:'SPD'},
  thief:{nm:'盜賊',sl:'RING',fx:'採集時多拿 1 個的機率 +{v}%',v:[4,6,8],st:'MAT'},
  goblin:{nm:'哥布林',sl:'RING',fx:'戰鬥經驗 +{v}%',v:[1,1.5,2],st:'EXP'},
  rider:{nm:'狼騎',sl:'RING',fx:'對精英、首領傷害 +{v}%',v:[1,1.5,2],st:'ELBO'}};
const MXSUF36=[['泥史萊姆凝膠','mud'],['史萊姆凝膠','slime'],['電光兔牙','spark'],['角兔牙','rabbit'],['草狼牙','wolf'],['野豬牙','boar'],['哥布林徽章','goblin'],['狼騎兵徽章','rider'],['統領徽章','thief'],['盜賊徽章','thief'],['草原鴉羽','crow'],['苔蟹牙','crab'],['田蟲甲殼','bug']];
/* 3.0.2：飾品強度跟「素材的等級」走（素材所在地點的等級階段 Lv1、5、10…100），不是角色等級；高等地區的素材做出來的飾品更強 */
const MXQ36=1.5,MXV36={slime:[1,.25],mud:[1,.2],boar:[2,.3],crab:[2,.3],bug:[1,.2],rabbit:[.5,.15],wolf:[.5,.15],spark:[5,.5],crow:[1,.2],thief:[4,.5],goblin:[1,.2],rider:[1,.25]};
const mxSp36=m=>{if(!m||m.k==='B')return null;const x=MXSUF36.find(([s])=>m.n.endsWith(s));return x?x[1]:null};
const mxBi36=lv=>lv<5?0:Math.min(20,Math.floor(lv/5)),mxBl36=b=>b?b*5:1;
const mxFlat36=b=>[10*(b+1),b+1];
const mxValB36=(sp,b,q)=>{const V=MXV36[sp];return V?Math.round((V[0]+V[1]*b)*(q||1)*100)/100:0};
function mxMats36(sp,rare){return MAT36.filter(m=>mxSp36(m)===sp&&(rare==null?true:rare?m.k==='E'||m.k==='S':m.k==='N'))}
function mxCost36(mid){const m=MAT36.find(x=>x.id===mid);if(!m)return null;const sp=mxSp36(m),rare=m.k==='E'||m.k==='S',b=mxBi36(m.lv),lv=mxBl36(b),D=MX36[sp];
  return {m,sp,rare,b,lv,need:rare?3:10,have:S.items[m.id]||0,base:matId(zoneOf(lv),4),bn:5,g:Math.round(craftCost(D.sl,lv).g*(rare?2:1))}}
function mxVal36(g){return mxValB36(g.mx36.s,g.mx36.t||0,g.mx36.q)}
function mxName36(g){const D=MX36[g.mx36.s]||{nm:'魔物'};return `${D.nm}${g.k==='NECK'?'墜飾':'戒指'}${g.p?` +${g.p}`:''}`}
function mxFx36(g){const D=MX36[g.mx36.s];return D?D.fx.replace('{v}',mxVal36(g)):''}
/* 身上飾品的特效：同一種只取最高 */
function mxOn36(){const o={};try{for(const sl of ['neck','ring','ring2']){const u=S.eq&&S.eq[sl];const g=u?gearBy(u):null;if(g&&g.mx36){const v=mxVal36(g);if(!(o[g.mx36.s]>=v))o[g.mx36.s]=v}}}catch(e){}return o}
{const _gs=gearStat;gearStat=function(g){const o=_gs.apply(this,arguments);try{if(g&&g.mx36){const F=mxFlat36(g.mx36.t||0);if(g.k==='NECK')o.hp=(o.hp||0)+F[0];else o[g.mx36.f==='mag'?'mag':'atk']=(o[g.mx36.f==='mag'?'mag':'atk']||0)+F[1]}}catch(e){}return o}}
{const _st=stats;stats=function(){const s=_st.apply(this,arguments);try{if(!s||!S||!S.eq)return s;const M=mxOn36();const ks=Object.keys(M);if(!ks.length)return s;const o=Object.assign({},s);
  for(const k of ks){const D=MX36[k],v=M[k];if(!D||!D.st)continue;if(D.st==='HPP')o.HP=Math.round(o.HP*(1+v/100));else if(D.st==='DEFP')o.DEF=Math.round(o.DEF*(1+v/100));else if(D.st==='ELBO'){o.ELITE=(o.ELITE||0)+v;o.BOSS=(o.BOSS||0)+v}else o[D.st]=(o[D.st]||0)+v}
  return o}catch(e){return s}}}
/* 黏液墜飾：受擊（真的打到自己）10% 機率回血 */
{const _fh=foeHit6;foeHit6=function(f,k,s,o){const r=_fh.apply(this,arguments);try{const v=mxOn36().slime;if(v&&r&&!r.miss&&!(o&&o.sure)&&S.hp>0&&Math.random()<.1){const mx=stats().HP,h=Math.max(1,Math.round(mx*v/100));S.hp=Math.min(mx,S.hp+h);blog(`黏液墜飾：回復 ${h} HP`)}}catch(e){}return r}}
/* 雷牙戒指：自己行動後機率讓敵人感電 */
{const _pp=pPost7;pPost7=function(){try{const v=mxOn36().spark;if(v&&B&&B.hp>0&&Math.random()*100<v&&stAdd(B,'SHOCK',{}))blog('雷牙戒指：敵人陷入感電')}catch(e){}return _pp.apply(this,arguments)}}
{const _ei=eqInfo6;eqInfo6=function(g,mk){const h=_ei.apply(this,arguments);try{if(g&&g.mx36)return h+`<div class="gsec"><b class="c3">魔物特效・${esc((MX36[g.mx36.s]||{}).nm||'')}</b><span class="sub">${mxFx36(g)}（同種特效不疊加）</span></div>`}catch(e){}return h}}

/* ---------- 裝備打造（首領素材）：首領素材 ×5＋金幣 → 打造「這隻首領會掉的具名裝備」之一（名稱、部位、等級、套裝固定），品質 稀有 75%／史詩 22%／傳說 3% ---------- */
const genLv36=l=>l<5?1:Math.floor(l/5)*5;
const BX36={n:5,odds:[[2,75],[3,22],[4,3]]};
const bxMats36=()=>MAT36.filter(m=>m.k==='B'&&(NM36SRC[m.mob]||[]).length);
const bxItems36=m=>m?(NM36SRC[m.mob]||[]):[];
const bxGold36=x=>x?Math.round(craftCost(x.k,x.lv).g*2):0;   /* 一般製作金幣 ×2 */
const bxUse36=x=>{try{return canUseType(x.k)}catch(e){return true}};
let MXSEL36=null,BXK36=null,BXM36=null,MXANIM36=null;
ACT.mxSel36=function(v){MXSEL36=String(v||'');MXANIM36=null;drawModal()};
ACT.bxK36=function(v){BXK36=String(v||'');MXANIM36=null;drawModal()};
ACT.bxM36=function(v){BXM36=String(v||'');MXANIM36=null;drawModal()};
ACT.mxCraft36=function(v){if(!rule246())return;const c=mxCost36(String(v||''));if(!c||!MX36[c.sp])return;const D=MX36[c.sp];
  if(c.have<c.need||(S.items[c.base]||0)<c.bn||S.gold<c.g){toast('材料或金幣不夠');return}
  addItem(c.m.id,-c.need);addItem(c.base,-c.bn);S.gold-=c.g;const g=genGear(D.sl,c.lv,c.rare?2:1);g.mx36={s:c.sp,t:c.b,q:c.rare?MXQ36:1,f:(CLS[S.cls]||{}).basic==='MAG'?'mag':'atk',m:c.m.id};bagAdd(g);
  MXANIM36={u:g.u,n:gearName(g),r:g.r,id:g.id,fx:mxFx36(g)};toast(`完成：${gearName(g)}`);save();drawModal()};
ACT.bxEx36=function(v){if(!rule246())return;const m=bxMats36().find(x=>x.id===BXM36),x=bxItems36(m).find(y=>y.id===BXK36);if(!m||!x){toast('先選首領素材和裝備');return}
  const gd=bxGold36(x);if((S.items[m.id]||0)<BX36.n||S.gold<gd){toast('材料或金幣不夠');return}
  addItem(m.id,-BX36.n);S.gold-=gd;let q=Math.random()*100,r=2;for(const [rr,p] of BX36.odds){if(q<p){r=rr;break}q-=p}
  const g=genGear(x.k,x.lv,r,1);if(x.set)g.set=x.set;g.nm=x.id;bagAdd(g);MXANIM36={u:g.u,n:gearName(g),r:g.r,id:g.id,fx:RAR[r].n+'品質'};toast(`打造完成：${gearName(g)}（${RAR[r].n}）`);save();drawModal()};
function mxAnim36(){const A=MXANIM36;if(!A)return '';return `<div class="mxa36"><div class="mxa36s"><span class="mxa36h">🔨</span><span class="mxa36a">⚒</span><i></i><i></i><i></i><i></i><i></i></div><div class="mxa36r"><span class="ico c${A.r}">${gIco(A.id)}</span><b class="c${A.r}">${esc(A.n)}</b><span class="sub">${esc(A.fx)}</span></div></div>`}
function smX36(tab){const own=k=>S.items[k]||0;let h=mxAnim36();
  if(tab==='mx36'){const sps=Object.keys(MX36);let sp=MX36[MXSEL36]?MXSEL36:null;const cur=MAT36.find(x=>x.id===MXSEL36);if(cur)sp=mxSp36(cur);if(!sp)sp='slime';
    const L=mxMats36(sp).sort((x,y)=>x.lv-y.lv||(x.k==='N'?0:1)-(y.k==='N'?0:1));let mid=cur&&mxSp36(cur)===sp?cur.id:((L.find(m=>own(m.id)>=10&&m.k==='N')||L.find(m=>m.k==='N')||L[0]||{}).id);
    const c=mxCost36(mid),D=MX36[sp];
    const rows=sps.map(k=>{const n=mxMats36(k).reduce((a,m)=>a+own(m.id),0);return `<button class="chip ${k===sp?'on':''}" data-a="mxSel36" data-v="${k}">${MX36[k].nm}${MX36[k].sl==='NECK'?'墜飾':'戒指'} <small>${n}</small></button>`}).join('');
    const mats=L.filter(m=>own(m.id)>0||m.id===mid).slice(0,24).map(m=>`<button class="chip ${m.id===mid?'on':''}" data-a="mxSel36" data-v="${m.id}"><span class="c${m.k==='N'?1:2}">${esc(m.n)}</span> <small>Lv.${mxBl36(mxBi36(m.lv))}・${own(m.id)}</small></button>`).join('')||'<span class="sub">還沒有這種素材</span>';
    if(c){const F=mxFlat36(c.b),val=mxValB36(sp,c.b,c.rare?MXQ36:1),ok=c.have>=c.need&&own(c.base)>=c.bn&&S.gold>=c.g;
    h+=`<div class="gsec"><b>魔物飾品</b><span class="sub">用魔物專屬素材做飾品：每件有一個魔物特效，同種特效不疊加。飾品等級和強度跟著素材所在地點的等級走（Lv1、5、10…100）；精英、稀有怪的素材做出稀有版（特效 ×1.5）。</span><div class="chips">${rows}</div>
      <div class="chips">${mats}</div>
      <div class="gsec"><b class="c${c.rare?2:1}">${D.nm}${D.sl==='NECK'?'墜飾':'戒指'}（Lv.${c.lv}・${c.rare?'稀有':'精良'}）</b><span class="sub">基礎：${D.sl==='NECK'?`HP +${F[0]}`:`${(CLS[S.cls]||{}).basic==='MAG'?'魔攻':'攻擊'} +${F[1]}`}＋隨機詞條</span><span class="sub" style="color:var(--exp)">特效：${D.fx.replace('{v}',val)}</span>
      <span class="sub">材料：${esc(c.m.n)}×${c.need}（持有 ${c.have}）、${ITEMS[c.base]?ITEMS[c.base].n:c.base}×${c.bn}（持有 ${own(c.base)}）、${c.g} G</span>
      <button class="btn pri big" data-a="mxCraft36" data-v="${c.m.id}" ${ok?'':'disabled'}>製作</button></div></div>`}
    else h+=`<div class="gsec"><b>魔物飾品</b><div class="chips">${rows}</div><span class="sub">沒有可用的素材</span></div>`}
  else{const L=bxMats36();if(!L.some(m=>m.id===BXM36))BXM36=(L.find(m=>own(m.id)>=BX36.n)||L[0]||{}).id;const m=L.find(x=>x.id===BXM36),I=bxItems36(m);if(!I.some(x=>x.id===BXK36))BXK36=(I.find(bxUse36)||I[0]||{}).id;const x=I.find(y=>y.id===BXK36),gd=bxGold36(x),ok=m&&x&&own(m.id)>=BX36.n&&S.gold>=gd;
    h+=`<div class="gsec"><b>裝備打造</b><span class="sub">用 ${BX36.n} 個首領素材，打造那隻首領會掉的具名裝備（部位、等級、套裝固定）。品質：稀有 75%、史詩 22%、傳說 3%。</span>
      <div class="chips">${L.map(y=>`<button class="chip ${y.id===BXM36?'on':''}" data-a="bxM36" data-v="${y.id}">${esc(y.n)} <small>${own(y.id)}</small></button>`).join('')}</div>
      <div class="list">${I.map(y=>`<button class="item ${y.id===BXK36?'on':''}" data-a="bxK36" data-v="${y.id}"><span class="ico c3">${gIco(tplId(y.k,y.lv))}</span><span class="grow"><b>${esc(y.n)}</b><span class="sub">Lv.${y.lv}${y.fx&&y.fx.txt?'・'+esc(y.fx.txt):''}${bxUse36(y)?'':'・你的職業不能裝'}</span></span></button>`).join('')}</div>
      <span class="sub">需要：${m?esc(m.n):'首領素材'}×${BX36.n}（持有 ${m?own(m.id):0}）、${gd} G</span><button class="btn pri big" data-a="bxEx36" data-v="go" ${ok?'':'disabled'}>打造</button></div>`}
  return h}
{const st=document.createElement('style');st.textContent=`.mxa36{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px;margin:6px 0;border-radius:12px;background:radial-gradient(circle at 50% 40%,rgba(255,180,60,.25),transparent 70%)}
.mxa36s{position:relative;width:90px;height:60px}.mxa36h{position:absolute;left:30px;top:0;font-size:34px;transform-origin:80% 80%;animation:mxh36 .3s ease-in 0s 4 alternate}.mxa36a{position:absolute;left:28px;top:30px;font-size:30px}
.mxa36s i{position:absolute;left:44px;top:34px;width:5px;height:5px;border-radius:50%;background:#ffcc55;opacity:0;animation:mxs36 .6s ease-out 1.1s 1 forwards}
.mxa36s i:nth-child(3){--x:-30px;--y:-20px}.mxa36s i:nth-child(4){--x:28px;--y:-24px}.mxa36s i:nth-child(5){--x:-20px;--y:12px}.mxa36s i:nth-child(6){--x:24px;--y:10px}.mxa36s i:nth-child(7){--x:0;--y:-34px}
.mxa36r{display:flex;flex-direction:column;align-items:center;gap:2px;opacity:0;transform:scale(.6);animation:mxr36 .4s ease-out 1.4s 1 forwards}
@keyframes mxh36{from{transform:rotate(-35deg)}to{transform:rotate(15deg)}}@keyframes mxs36{0%{opacity:1;transform:translate(0,0)}100%{opacity:0;transform:translate(var(--x),var(--y))}}@keyframes mxr36{to{opacity:1;transform:scale(1)}}`;document.head.appendChild(st)}
