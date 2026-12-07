/* 3.2.14 社交：史詩／神話掉落公告、浮動聊天鈕、點玩家名字（加好友／私訊／組隊／交易）、面對面交易
   ・全部是線上請求，不改本機存檔；交易完成由伺服器同時改雙方存檔，客戶端套用伺服器回傳或重新同步
   ・新的動作名稱（onlPl*／onlTr*）不進操作紀錄（auth10 AUTH_NOLOG2）
   ・必須在 online9.js 之後、auth10.js 之前載入 */
(function(){
const _st=window.setTimeout.bind(window),_si=window.setInterval.bind(window);
const quiet=()=>typeof AUTH!=='undefined'&&(AUTH.worker||AUTH.replay);
Object.assign(ONL,{pl:{},pop:null,tr:undefined,trEdit:null,trBusy:0,wUnread:0});
Object.assign(ONLERR,{'in trade':'你已經在交易中','partner busy':'對方正在忙（交易中）',level:'雙方都要 Lv.15 以上才能交易',stale:'資料有變動，請重新按確認',
  'bag full':'背包已滿，先整理再交易','not tradable':'含有不能交易的東西','no trade':'交易已經結束',busy:'對方正在操作，稍後再按一次確認',
  equipped:'裝備穿在身上，先卸下','locked':'裝備已鎖定','bound':'裝備已綁定','not enough gold':'金幣不足','not enough items':'物品數量不足',
  self:'不能和自己交易','in run':'冒險途中不能交易','no such player':'找不到這位玩家','too many gear':'裝備最多放 6 件','too many items':'物品最多放 10 種','bad state':'交易狀態已改變'});
/* ---------- 掉落公告 ---------- */
const DROP='\u0001drop:';
function dropOf(t){if(typeof t!=='string'||t.indexOf(DROP)!==0)return null;try{return JSON.parse(t.slice(DROP.length))}catch(e){return null}}
function dropHtml(d,from){const g=Object.assign({},d.g||{}),r=+g.r||0;let gn='裝備';try{gn=gearName(g)}catch(e){}
  const rn=r===5?'神話':'史詩';return `📢 <b>${esc(d.name||from&&from.name||'冒險者')}</b> 獲得了${rn}裝備 <b class="c${r}">「${esc(gn)}」</b>`}
function banner(html,r){if(quiet())return;let el=document.getElementById('ann32');if(!el){el=document.createElement('div');el.id='ann32';document.body.appendChild(el)}
  el.className='ann32 r'+r;el.innerHTML=html;el.classList.remove('on');void el.offsetWidth;el.classList.add('on');clearTimeout(el._t);el._t=_st(()=>el.classList.remove('on'),5200)}
/* ---------- 事件 ---------- */
{const _ev=onlEvents;onlEvents=function(ev){
  for(const e of ev||[]){const p=e.p||{};
    if(e.kind==='chat'){const d=p.sys&&dropOf(p.text);if(d)banner(dropHtml(d,p.from),+(d.g&&d.g.r)||3);
      if(p.ch!=='guild'&&!(MODAL&&MODAL.k==='online'&&ONL.tab==='world')&&!(p.from&&p.from.tag===onlMe()))ONL.wUnread=Math.min(99,ONL.wUnread+1)}
    else if(e.kind==='trade'){const nm=p.from&&p.from.name||'玩家';
      if(p.st==='req')toast(`🤝 ${nm} 想和你交易（線上 → 交易）`);else if(p.st==='open')toast(`🤝 ${nm} 接受了交易`);
      else if(p.st==='cancel')toast(`交易已取消（${nm}）`);else if(p.st==='done'){toast('✅ 交易完成，物品已到你的背包');try{authResync()}catch(x){}ONL.trEdit=null}
      else if(p.st==='stale')toast('資料有變動，請雙方重新按確認');
      trLoad()}}
  return _ev.apply(this,arguments)}}
async function trLoad(){const r=await onlApi('trade/get');if(r.s===200){ONL.tr=r.j.trade||null;if(!ONL.tr)ONL.trEdit=null}onlRedraw();bubble()}
/* ---------- 聊天框：名字可點、公告樣式 ---------- */
onlChatBox=function(L,ch){const me=onlMe();
  const line=m=>{const d=dropOf(m.text);if(d)return `<div class="onlm sys32"><span class="sub">${onlTime(m.ts||Date.now())}</span> ${dropHtml(d,m.from)}</div>`;
    const f=m.from||{},mine=f.tag===me;if(f.tag)ONL.pl[f.tag]=f;
    return `<div class="onlm ${mine?'me':''}"><span class="sub">${onlTime(m.ts||Date.now())}</span> ${mine?`<b>${onlName(f)}</b>`:`<button class="lnk pl32" data-a="onlPl" data-v="${esc(f.tag||'')}"><b>${onlName(f)}</b></button>`}　${esc(m.text)}${!mine&&m.mid?` <button class="lnk" data-a="onlReport" data-v="${m.mid}">檢舉</button>`:''}</div>`};
  return `<div id="onlLog" class="onlLog">${L.map(line).join('')||'<p class="empty">還沒有訊息</p>'}</div>
  <div class="row"><input id="onlIn" class="grow" maxlength="200" placeholder="${ch==='guild'?'公會頻道':'世界頻道'}（200 字內）"><button class="btn pri" data-a="onlSend" data-v="${ch}">送出</button></div><p class="sub">點玩家名字可以加好友、私訊、組隊或交易。請友善發言。</p>`};
{const _fv=onlFriendView;onlFriendView=function(){const h=_fv.apply(this,arguments);const R=ONL.fr;if(!R)return h;
  for(const f of [...(R.friends||[]),...(R.in||[]),...(R.out||[])])ONL.pl[f.tag]=f;
  return h.replace(/<button class="btn sm " data-a="onlDm" data-v="([^"]+)">私訊<\/button>/g,(s,t)=>`<button class="btn sm pri" data-a="onlPl" data-v="${t}">互動</button>`+s)}}
/* ---------- 線上視窗：交易分頁＋玩家選單 ---------- */
{const _mv=MV.online;MV.online=function(){const isT=ONL.tab==='trade';if(isT)ONL.tab='world';let o;try{o=_mv.apply(this,arguments)}finally{if(isT)ONL.tab='trade'}if(onlState())return o;
  if(isT)o.b=o.b.replace('class="on" data-a="onlTab" data-v="world"','class="" data-a="onlTab" data-v="world"');
  if(ONL.tab==='world')ONL.wUnread=0;
  const tr=ONL.tr,tab=`<button class="${ONL.tab==='trade'?'on':''}" data-a="onlTab" data-v="trade">交易${tr&&tr.state==='req'&&!tr.mine_req?'（!）':''}</button>`;
  let b=o.b;if(onlOn('market')||tr)b=b.replace(/<\/div>/,tab+'</div>');
  if(ONL.tab==='trade')b=b.replace(/(<div class="npcnav">[\s\S]*?<\/div>)[\s\S]*$/,'$1')+trView();
  if(ONL.pop)b+=popHtml(ONL.pop);
  bubble();return {t:o.t,b}}}
function popHtml(tag){const f=ONL.pl[tag]||{tag,name:tag},fr=ONL.fr&&(ONL.fr.friends||[]).some(x=>x.tag===tag);
  const B=(a,t,c)=>`<button class="btn ${c||''}" data-a="${a}" data-v="${esc(tag)}">${t}</button>`;
  return `<div class="pop32" data-a="onlPlX"><div class="pop32b" data-a="onlPlStay"><div class="row">${frmAv(f.frm,f.hk,f.name)}<b>${onlName(f)}</b></div>${f.frm&&FRM32[f.frm]?`<span class="sub">✦ ${FRM32[f.frm].n}頭像框</span>`:''}
    <div class="pop32g">${fr?B('onlPlDm','💌 私訊'):B('onlPlAdd','👋 加好友')}${B('onlPlTrade','🤝 交易',onlOn('market')?'':'dis')}${B('onlPlParty','⚔ 組隊共鬥',fr?'':'dis')}</div>
    ${fr?'':'<span class="sub">私訊與組隊需要先成為好友（或同公會）。</span>'}<button class="btn sm" data-a="onlPlX">關閉</button></div></div>`}
/* ---------- 交易畫面 ---------- */
const trN=n=>Number(n||0).toLocaleString();
function offerHtml(o,mine){const gs=(o&&o.gear)||[],it=(o&&o.items)||{},ks=Object.keys(it);
  const g=gs.map(x=>{let n='裝備';try{n=gearName(Object.assign({},x))}catch(e){}return `<div class="item"><span class="ico c${x.r}">${typeof gIco==='function'?gIco(x.id):''}</span><span class="grow"><b class="c${x.r}">${esc(n)}</b><span class="sub">${(RAR[x.r]||{}).n||''}・Lv.${x.lv}${x.set?'・套裝':''}${x.my?'・神話':''}</span></span></div>`}).join('');
  const i=ks.map(k=>`<div class="item"><span class="grow"><b>${esc(ITEMS[k]?ITEMS[k].n:k)}</b></span><span class="tag">×${trN(it[k])}</span></div>`).join('');
  const gd=o&&o.gold?`<div class="item"><span class="grow"><b>💰 金幣</b></span><span class="tag">${trN(o.gold)} G</span></div>`:'';
  return g+i+gd||`<p class="empty">${mine?'還沒有放東西':'對方還沒有放東西'}</p>`}
function trView(){const T=ONL.tr;if(T===undefined&&!ONL._trl){ONL._trl=1;trLoad().then(()=>{ONL._trl=0})}
  if(!T)return `<div class="gsec"><b>面對面交易</b><span class="sub">在世界頻道或好友列表點玩家名字 →「交易」發出邀請。雙方 Lv.15 以上、交易所開放時可用。</span><span class="sub">可交易：未穿上、未鎖定、未綁定的裝備，交易所允許的物品，以及金幣。雙方都按「確認」才會成交，不收手續費。</span></div>`;
  const ot=T.other||{},busy=ONL.trBusy;
  if(T.state==='req')return T.mine_req?`<div class="gsec"><b>等待 ${onlName(ot)} 接受交易…</b><button class="btn" data-a="onlTrCancel" ${busy?'disabled':''}>取消邀請</button></div>`
    :`<div class="gsec"><b>${onlName(ot)} 想和你交易</b><div class="row"><button class="btn pri" data-a="onlTrAccept" ${busy?'disabled':''}>接受</button><button class="btn" data-a="onlTrCancel" ${busy?'disabled':''}>拒絕</button></div></div>`;
  if(ONL.trEdit)return trEditView();
  return `<div class="gsec"><b>🤝 與 ${onlName(ot)} 交易中</b><span class="sub">任何一方修改內容，雙方的確認都會取消。確認後請不要再操作角色，否則要重新確認。</span></div>
    <div class="tr32"><div><h3>我放的 ${T.ok_me?'<span class="tag new">已確認</span>':''}</h3><div class="list">${offerHtml(T.me,1)}</div></div>
    <div><h3>對方放的 ${T.ok_them?'<span class="tag new">已確認</span>':''}</h3><div class="list">${offerHtml(T.them,0)}</div></div></div>
    <div class="row"><button class="btn" data-a="onlTrEdit" ${busy?'disabled':''}>修改我放的</button><button class="btn pri" data-a="onlTrLock" ${busy||T.ok_me?'disabled':''}>${T.ok_me?'等待對方確認…':'確認交易'}</button></div>
    <button class="btn sm" data-a="onlTrCancel" ${busy?'disabled':''}>取消交易</button>`}
function trCodes(){try{return typeof mkCodes==='function'?mkCodes():new Set()}catch(e){return new Set()}}
function trEditView(){const E=ONL.trEdit,eqd=Object.values(S.eq||{}),W=trCodes();
  const gs=(S.gear||[]).filter(g=>V6.EQ[g.k]&&!eqd.includes(g.u)&&!g.lock&&!g.bind).sort((a,b)=>b.r-a.r||b.lv-a.lv);
  const its=Object.keys(S.items||{}).filter(k=>S.items[k]>0&&ITEMS[k]&&W.has(k));
  return `<div class="gsec"><b>選擇要給對方的東西</b><span class="sub">裝備最多 6 件、物品最多 10 種。穿著、鎖定、綁定的裝備不會列出。</span></div>
    <div class="row"><span>💰 金幣</span><input id="trGold" class="grow" inputmode="numeric" maxlength="10" value="${E.gold||''}" placeholder="0（持有 ${trN(S.gold)}）"></div>
    <h3>裝備（已選 ${E.gear.length}）</h3><div class="list tr32l">${gs.map(g=>`<button class="item ${E.gear.includes(g.u)?'on':''}" data-a="onlTrPick" data-v="${g.u}"><span class="ico c${g.r}">${gIco(g.id)}</span><span class="grow"><b class="c${g.r}">${esc(gearName(g))}</b><span class="sub">${RAR[g.r].n}・Lv.${g.lv}</span></span><span class="tag">${E.gear.includes(g.u)?'✓ 已選':'選擇'}</span></button>`).join('')||'<p class="empty">沒有可交易的裝備</p>'}</div>
    <h3>物品</h3><div class="list tr32l">${its.map(k=>`<div class="item"><span class="grow"><b>${esc(ITEMS[k].n)}</b><span class="sub">持有 ${trN(S.items[k])}</span></span><input class="trq" data-k="${esc(k)}" inputmode="numeric" maxlength="6" style="width:72px" value="${E.items[k]||''}" placeholder="0"></div>`).join('')||'<p class="empty">沒有可交易的物品</p>'}</div>
    <div class="row"><button class="btn" data-a="onlTrEditX">返回</button><button class="btn pri" data-a="onlTrSet" ${ONL.trBusy?'disabled':''}>放上去</button></div>`}
function trReadEdit(){const E=ONL.trEdit;if(!E)return;const g=document.querySelector('#trGold');if(g){const v=String(g.value).replace(/[^\d]/g,'');E.gold=v?Math.min(+v,999999999):0}
  document.querySelectorAll('.trq').forEach(el=>{const v=String(el.value).replace(/[^\d]/g,''),k=el.dataset.k;if(v&&+v>0)E.items[k]=Math.min(+v,999);else delete E.items[k]})}
async function trCall(path,body,mut){if(ONL.trBusy)return null;ONL.trBusy=1;onlRedraw();let r;
  try{r=mut?await authMutate(path,body||{}):await onlApi(path,body||{},1)}catch(e){r={s:0,j:{error:'offline'}}}
  ONL.trBusy=0;if(r.s!==200&&r.j&&r.j.error)toast(onlMsg(r.j));if(r.j&&'trade' in r.j&&r.j.trade&&r.j.trade.state!=='done')ONL.tr=r.j.trade;else if(r.s===200&&r.j&&r.j.trade===null)ONL.tr=null;
  if(r.s===200&&r.j&&r.j.trade&&r.j.trade.state==='done'){ONL.tr=null;toast('✅ 交易完成');}
  if(r.s===404)ONL.tr=null;onlRedraw();bubble();return r}
function trLockMsg(){if(typeof AUTH==='undefined'||!AUTH.on)return '需要線上角色';if(B)return '戰鬥中不能交易';if(RUN)return '冒險途中不能交易，回到城鎮後再試';if(S&&S.idle)return '背景掛機中不能交易';return ''}
Object.assign(ACT,{
  onlPl(v){if(!v)return;if(!ONL.fr)onlLoadFr();ONL.pop=v;drawModal()},
  onlPlX(){ONL.pop=null;drawModal()},
  onlPlStay(){},
  async onlPlAdd(v){const r=await onlApi('friend/request',{target:v},1);toast(r.s===200?(r.j.state==='ok'?'已成為好友':'已送出好友申請'):onlMsg(r.j));ONL.fr=null;ONL.pop=null;onlRedraw()},
  onlPlDm(v){ONL.pop=null;ACT.onlDm(v)},
  async onlPlTrade(v){const w=trLockMsg();if(w){toast(w);return}if(!onlOn('market')){toast('交易所關閉中，暫時不能交易');return}ONL.pop=null;ONL.tab='trade';
    const r=await trCall('trade/req',{target:v});if(r&&r.s===200)toast('已送出交易邀請')},
  onlPlParty(v){const f=ONL.pl[v];if(!f||!f.id||!(ONL.fr&&(ONL.fr.friends||[]).some(x=>x.tag===v))){toast('組隊需要先成為好友');return}
    if(B||RUN){toast('冒險途中不能組隊');return}ONL.pop=null;
    try{const areas=AREAS.map((a,i)=>i).filter(i=>areaOpen6(i));COOPF6={f:f.id,a:areas.length?areas[areas.length-1]:-1,t:''};HELPC6=null}catch(e){}
    closeM();ACT.tab('adv');toast(`在「共鬥」卡片選地區後邀請 ${f.name||'好友'}`)},
  async onlTrAccept(){const w=trLockMsg();if(w){toast(w);return}await trCall('trade/accept')},
  async onlTrCancel(){await trCall('trade/cancel');ONL.trEdit=null;onlRedraw()},
  onlTrEdit(){const T=ONL.tr;if(!T)return;const me=T.me||{};ONL.trEdit={gold:me.gold||0,items:Object.assign({},me.items||{}),gear:(me.gear||[]).map(g=>g.u)};drawModal()},
  onlTrEditX(){ONL.trEdit=null;drawModal()},
  onlTrPick(v){const E=ONL.trEdit;if(!E)return;trReadEdit();const u=+v,i=E.gear.indexOf(u);if(i>=0)E.gear.splice(i,1);else{if(E.gear.length>=6){toast('裝備最多 6 件');return}E.gear.push(u)}drawModal()},
  async onlTrSet(){const E=ONL.trEdit;if(!E)return;trReadEdit();if(E.gold>(S.gold||0)){toast('金幣不足');return}
    const r=await trCall('trade/set',{gold:E.gold||0,items:E.items,gear:E.gear});if(r&&r.s===200){ONL.trEdit=null;onlRedraw()}},
  async onlTrLock(){const w=trLockMsg();if(w){toast(w);return}await trCall('trade/lock',{},1)}
});
{const _tb=ACT.onlTab;ACT.onlTab=function(v){ONL.pop=null;if(v==='trade'){ONL.tr=undefined;ONL._trl=0}if(v==='world')ONL.wUnread=0;return _tb.apply(this,arguments)}}
/* ---------- 浮動聊天鈕 ---------- */
function bubble(){if(quiet())return;let el=document.getElementById('chat32');
  const show=typeof ACC!=='undefined'&&ACC&&ACC.tk&&onlOn('chat')&&!B&&!MODAL&&!STORY;
  if(!show){if(el)el.hidden=true;return}
  if(!el){el=document.createElement('button');el.id='chat32';el.className='chat32';el.setAttribute('data-a','onlChat32');el.setAttribute('aria-label','聊天');document.body.appendChild(el)}
  const tr=ONL.tr&&ONL.tr.state==='req'&&!ONL.tr.mine_req,n=ONL.wUnread+(ONL.unread||0)+(tr?1:0);
  el.hidden=false;el.innerHTML=`💬${n?`<span class="bd32">${n>99?'99+':n}</span>`:''}`}
ACT.onlChat32=function(){const tr=ONL.tr&&ONL.tr.state==='req'&&!ONL.tr.mine_req;ACT.onlOpen(tr?'trade':(ONL.unread?'dm':'world'));_st(()=>{const l=document.querySelector('#onlLog');if(l)l.scrollTop=l.scrollHeight},30)};
_si(bubble,1500);
/* 3.2.15：手機切回遊戲時立刻重連（不用等退避計時） */
document.addEventListener('visibilitychange',()=>{if(document.hidden||quiet())return;try{if(ONL.st==='offline'){ONL.err=0;if(ONL.wake)ONL.wake()}
  if(typeof AUTH!=='undefined'&&AUTH.on&&(AUTH.st==='offline'||AUTH.fail)){AUTH.fail=0;AUTH.retryAt=0}}catch(e){}});
/* 登入後查一次有沒有進行中的交易（對方在你離線時發出邀請） */
let _chk=0;_si(()=>{if(quiet()||_chk||typeof ACC==='undefined'||!ACC||!ACC.tk||ONL.st!=='ok'||!onlOn('market'))return;_chk=1;trLoad()},5000);
/* ---------- 樣式 ---------- */
const css=document.createElement('style');css.textContent=`
.chat32{position:fixed;right:6px;top:86px;z-index:60;width:42px;height:42px;opacity:.92;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(20,40,70,.88);color:#fff;font-size:20px;box-shadow:0 4px 14px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:0}
.chat32[hidden]{display:none}.chat32 .bd32{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;border-radius:9px;background:#e24a4a;color:#fff;font-size:11px;line-height:18px;padding:0 4px;font-weight:700}
.ann32{position:fixed;left:50%;top:64px;z-index:9999;transform:translate(-50%,-260%);max-width:92vw;padding:10px 16px;border-radius:12px;background:linear-gradient(90deg,rgba(60,20,90,.95),rgba(30,20,60,.95));color:#fff;font-size:14px;box-shadow:0 6px 24px rgba(0,0,0,.5);transition:transform .45s cubic-bezier(.2,1.4,.4,1);pointer-events:none;text-align:center}
.ann32.r5{background:linear-gradient(90deg,rgba(120,70,10,.96),rgba(90,20,40,.96));border:1px solid #ffcf5a}.ann32.r3{border:1px solid #b07cff}.ann32.on{transform:translate(-50%,0)}
.onlm.sys32{background:rgba(160,110,255,.12);border-left:3px solid #b07cff;padding-left:6px}
.lnk.pl32{background:none;border:0;padding:0;color:inherit;cursor:pointer;text-decoration:underline dotted}
.pop32{position:fixed;inset:0;z-index:300;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center}
.pop32b{background:#1d2a3f;border:1px solid rgba(255,255,255,.2);border-radius:14px;padding:14px;min-width:240px;max-width:88%;display:flex;flex-direction:column;gap:8px}
.pop32g{display:grid;grid-template-columns:1fr 1fr;gap:8px}.pop32g .btn{min-height:44px}.pop32g .btn.dis{opacity:.45}
.tr32{display:grid;grid-template-columns:1fr 1fr;gap:8px}@media (max-width:520px){.tr32{grid-template-columns:1fr}}
.tr32l .item.on{outline:2px solid #6fd3ff}
.frm32{position:relative}
.frm32.frm32::after{display:block!important;content:'';position:absolute;inset:0;width:auto;height:auto;border:0;border-radius:inherit;padding:3px;pointer-events:none;z-index:4;
 background:conic-gradient(from 210deg,#fff2b8,#e0a93a,#3f8cff,#bfe6ff,#e0a93a,#fff2b8,#3f8cff,#fff2b8);
 -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);
 filter:drop-shadow(0 0 3px rgba(255,214,110,.85))}
.frm32.frm32::before{display:block!important;content:'✦';position:absolute;left:50%;right:auto;top:auto;bottom:-1px;width:auto;height:auto;border:0;transform:translateX(-50%);z-index:5;font-size:10px;line-height:1;color:#fff6c8;text-shadow:0 0 4px #ffb800,0 0 2px #3f8cff;pointer-events:none}
.frm32.frm32.big::after{padding:5px}
.frm32.frm32.big::before{content:'✦ 開服元老 ✦';bottom:6px;font-size:11px;font-weight:700;letter-spacing:1px;padding:2px 8px;border-radius:9px;background:linear-gradient(90deg,rgba(20,40,90,.9),rgba(120,80,10,.9));border:1px solid #f3cf6a;color:#fff3c4;text-shadow:none;white-space:nowrap}
.ava.frm32{border-color:transparent}
.av32{display:inline-flex;width:38px;height:38px;flex:none;border-radius:8px;overflow:hidden;align-items:center;justify-content:center;background:rgba(255,255,255,.06)}
.av32 .art{width:100%;height:100%;border:0;border-radius:0}
.rkav.frm32,.av32.frm32{overflow:visible}
@media (prefers-reduced-motion:no-preference){.frm32.frm32.big::after{animation:frmGlow 3.2s ease-in-out infinite}}
@keyframes frmGlow{0%,100%{filter:drop-shadow(0 0 3px rgba(255,214,110,.7))}50%{filter:drop-shadow(0 0 9px rgba(255,214,110,1))}}`;document.head.appendChild(css);
})();
