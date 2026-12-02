/* ============================================================================
   market24.js：v24.0 冒險者交易所（客戶端介面）
   - 入口：城鎮商人蜜可 →「交易所」。四分頁：購買商品／我的上架／待領取／交易紀錄
   - 全部是純線上請求：資產操作（上架、購買、領取）走 authMutate（帶 base＋rid，套用伺服器回傳的角色），
     查詢與下架走 onlApi。這裡的操作一律以 mk 開頭（AUTH_NOLOG2），不會進操作紀錄，伺服器重播時也會拒絕
   - 載入時只定義畫面與處理函式：不連線、不開計時器；伺服器視窗（__AUTHW）內畫面只回固定文字
   - 冪等鍵：每次確認產生一個 rid；同一筆確認因連線失敗重試時沿用同一個 rid，不會重複扣款或重複上架
   ============================================================================ */
const MKT={tab:'buy',view:'',q:{q:'',cat:'',lvMin:'',lvMax:'',r:'',wear:false,set:false,myth:false,sort:'new',page:0},
  res:null,mine:null,pend:null,log:null,ld:{},err:{},det:null,sell:null,pick:'gear',cancel:null,busy:'',op:null,note:null,got:null,badge:null,badgeAt:-1e9,sent:[]};
const MK_CAT=[['','全部'],['weapon','武器'],['armor','防具'],['acc','飾品'],['mat','素材'],['gem','寶石'],['use','消耗品']];
const MK_SORT=[['new','最新上架'],['pa','價格低→高'],['pd','價格高→低']];
const MK_TAB=[['buy','購買商品'],['mine','我的上架'],['pend','待領取'],['log','交易紀錄']];
const MK_REASON={sold:'金幣所得',bought:'買到的商品',cancel:'下架退回',expired:'到期退回',admin:'管理員退回'};
const MK_LOGT={list:'上架',buy:'購買',sell:'售出',cancel:'下架',expire:'到期',claim:'領取',admin:'管理員'};
const MK_STATE={open:'上架中',sold:'已售出',cancel:'已下架',expired:'已到期'};
const mkW=()=>!!(window.__AUTHW||(typeof AUTH!=='undefined'&&AUTH.worker));
const mkCfg=()=>Object.assign({lv:15,max:10,hours:72,listFee:.01,tax:.05,minTotal:10,maxQty:999,maxUnit:99999999,maxTotal:999999999,page:20,bag:100},(typeof ONL!=='undefined'&&ONL.cfg&&ONL.cfg.market)||{});
const mkNow=()=>{try{return authNow()}catch(e){return Date.now()}};
const mkN=n=>{n=+n||0;try{return n.toLocaleString('en-US')}catch(e){return String(n)}};
/* 比例一律用整數算（萬分比），避免 700×0.01 這類浮點誤差多收 1 G */
const mkPct=(total,rate)=>Math.max(1,Math.ceil(total*Math.round(rate*10000)/10000));
const mkFee=total=>mkPct(total,mkCfg().listFee),mkTax=total=>mkPct(total,mkCfg().tax);
function mkLeft(exp){const ms=(+exp||0)-mkNow();if(!(ms>0))return '已到期';const m=Math.floor(ms/60000),d=Math.floor(m/1440),h=Math.floor(m%1440/60);
  return '剩 '+(d>0?`${d} 天 ${h} 時`:h>0?`${h} 時 ${m%60} 分`:m>0?`${m} 分`:'不到 1 分')}
function mkWhen(ts){try{const d=new Date(+ts||0),p=x=>String(x).padStart(2,'0');return `${d.getMonth()+1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`}catch(e){return ''}}
/* 入口條件：線上角色 → 功能開關 → 等級 */
function mkWhy(){if(!S)return '請先建立角色';
  if(typeof AUTH==='undefined'||!AUTH.on)return (typeof ACC!=='undefined'&&ACC&&ACC.tk)?'交易所只開放線上角色（目前不是線上角色）':'交易所需要線上角色：請先登入雲端帳號';
  if(typeof ONL==='undefined'||!ONL.flags)return '連不上伺服器，稍後再試';
  if(!onlOn('market')&&!onlOn('auth'))return '交易所目前尚未開放';
  const lv=mkCfg().lv;if(S.lv<lv)return `交易所 Lv.${lv} 開放（目前 Lv.${S.lv}）`;return ''}
/* 交易所暫停（flags.market 關閉、auth 開啟）：不能搜尋、購買、上架；我的上架（下架）、待領取（領取）、交易紀錄照常 */
const mkPaused=()=>!onlOn('market');
const MK_PAUSE='交易所暫停中：暫時不能搜尋、購買與上架。已上架的商品、待領取與交易紀錄仍可查看，也可以下架與領取。';
/* 資產操作（上架、購買、下架、領取）目前不能按的原因；空字串＝可以 */
function mkLock(){if(typeof ACC==='undefined'||!ACC||!ACC.tk)return '尚未登入，不能交易';
  if(!AUTH.on)return '需要線上角色';
  if(AUTH.st==='taken')return '這個角色正在其他分頁或裝置操作';if(AUTH.st==='offline')return '伺服器離線，恢復連線後再試';if(AUTH.st==='version')return '遊戲已更新，請重新整理頁面';if(AUTH.st==='boot'||AUTH.st==='sim')return '正在同步線上角色，請稍候';
  if(B)return '戰鬥中不能交易';if(RUN)return '冒險途中不能交易，回到城鎮後再試';if(STORY)return '劇情播放中不能交易';
  if(S&&S.idle)return '背景掛機中不能交易，請先到冒險頁結束掛機';
  if(AUTH.dropUsed||AUTH.dropPend||(AUTH.q||[]).some(b=>b.drop))return '戰利品待結算：伺服器確認前不能交易';
  return ''}
const MKE={'feature off':'交易所暫停中，暫時不能搜尋、購買與上架','login required':'請先登入雲端帳號',level:'等級不足，還不能使用交易所','in run':'冒險途中不能交易，回到城鎮後再試',idle:'背景掛機中不能交易，請先結束掛機',
  stale:'角色資料已在別處更新，已重新同步，請再確認一次','bad price':'價格不正確：單價 1～99,999,999 的整數，總價至少 10 G、最多 999,999,999 G','bad qty':'數量不正確：1～999 的整數，且不能超過持有數量',
  'not tradable':'這個物品不能交易（首領印記、任務道具、外觀、綁定或活動物品都不能上架）',equipped:'穿戴中的裝備不能上架',locked:'鎖定中的裝備不能上架，請先解鎖',bound:'綁定裝備不能交易',
  'no item':'找不到這個物品（可能已經使用、賣出或數量不足）','too many listings':'上架數量已滿，請先下架或等商品售出','daily listing limit':'今天上架次數已達上限（每 24 小時 '+(mkCfg().day||20)+' 次），明天再來','not enough gold':'金幣不足','sold out':'這件商品已經賣出或下架了',expired:'這件商品已經到期',
  self:'不能購買自己的商品','price changed':'商品的價格或內容已變動，已重新整理，請再確認一次','bag full':'背包已滿（或物品已達持有上限）：東西仍保留在「待領取」，清出空間後再領',
  rate:'操作太頻繁，請稍等一下再試','too fast':'操作太頻繁，請稍等一下再試','rid reused':'這筆操作伺服器已經處理過，已重新整理資料，請確認結果',offline:'連不上伺服器，稍後再試',session:'這個角色已在其他分頁或裝置接管',conflict:'資料衝突，這筆操作沒有生效，請重新整理後再試','bad request':'請求內容不正確，請重新整理後再試','no character':'需要線上角色',gone:'這個項目已不存在（可能已經領取）','gold cap':'金幣已達上限',empty:'沒有可領取的東西'};
const mkErr=j=>{const e=(j&&j.error)||'';return MKE[e]||(typeof onlMsg==='function'?onlMsg(j):'失敗'+(e?'：'+e:''))};
function mkDraw(){try{if(MODAL&&MODAL.k==='market')drawModal();else if(MODAL&&MODAL.k==='shop')drawModal()}catch(e){}}
function mkSetBadge(n){MKT.badge=n;try{MKT.badgeAt=performance.now()}catch(e){}}
/* ---------- 讀取（唯讀） ---------- */
function mkQuery(){const q=MKT.q,b={sort:q.sort,page:q.page};if(q.cat)b.cat=q.cat;if(q.q)b.q=q.q;if(q.lvMin!=='')b.lvMin=+q.lvMin;if(q.lvMax!=='')b.lvMax=+q.lvMax;if(q.r!=='')b.r=+q.r;if(q.wear)b.wear=true;if(q.set)b.set=true;if(q.myth)b.myth=true;return b}
async function mkLoad(w){if(mkW()||MKT.ld[w])return;MKT.ld[w]=1;delete MKT.err[w];
  const path={buy:'market/search',mine:'market/mine',pend:'market/pending',log:'market/log'}[w],body=w==='buy'?mkQuery():{};
  let r;try{MKT.sent.push([path,body]);if(MKT.sent.length>40)MKT.sent.shift();r=await onlApi(path,body)}catch(e){r={s:0,j:{error:'offline'}}}
  MKT.ld[w]=0;
  if(r.s===200){const j=r.j||{};
    if(w==='buy'){MKT.res={list:j.list||[],page:+j.page||0,pages:Math.max(1,+j.pages||1),total:+j.total||0};MKT.q.page=MKT.res.page}
    else if(w==='mine')MKT.mine={list:j.list||[],open:j.open!=null?+j.open:(j.list||[]).filter(x=>x.state==='open').length,max:+j.max||mkCfg().max};
    else if(w==='pend'){MKT.pend=j.list||[];mkSetBadge(MKT.pend.length)}
    else MKT.log=j.list||[]}
  else MKT.err[w]=mkErr(r.j);
  mkDraw()}
/* 開蜜可時查一次待領取數量（不輪詢；一分鐘內不重查） */
function mkBadgeCheck(){try{if(mkW()||mkWhy()||MKT.ld.pend)return;if(performance.now()-MKT.badgeAt<60000)return;MKT.badgeAt=performance.now();mkLoad('pend')}catch(e){}}
/* ---------- 顯示用小工具 ---------- */
const mkRar=r=>{r=+r||0;return RAR[r]?r:0};
function mkName(l){try{if(l.kind==='gear'&&l.item&&l.item.id&&GEAR[l.item.id])return gearName(l.item)}catch(e){}return String(l.n||(l.item&&l.item.n)||(ITEMS[l.code]&&ITEMS[l.code].n)||l.code||'？')}
function mkIco(l){try{if(l.kind==='gear'&&l.item&&l.item.id)return `<span class="ico c${mkRar(l.item.r)}">${gIco(l.item.id)}</span>`;
    if(l.kind==='gold')return `<span class="ico c0">${ic('gold'in ICON?'gold':'mat')}</span>`;
    const c=l.code||(l.item&&l.item.code);return `<span class="ico c${mkRar(l.r)}">${icon('item_'+c,ic(l.cat==='use'||(ITEMS[c]&&ITEMS[c].use)?'potion':'mat'))}</span>`}catch(e){return '<span class="ico c0"></span>'}}
const mkR=l=>mkRar(l.kind==='gear'&&l.item?l.item.r:l.r);
/* 這件裝備自己能不能穿（只讀，不動 S） */
function mkWear(g){try{if(!g||!V6.EQ[g.k])return '無法辨識的裝備';const sls=equipSlots(g);if(!sls.length)return eqWhy6(g,slotsOfType(g.k)[0]);if(g.lv>S.lv)return `需要 Lv.${g.lv}（目前 Lv.${S.lv}）`;return ''}catch(e){return ''}}
/* 把別人的裝備物件暫時放進背包，讓既有的詳情／比較函式能算；結束一定還原，不存檔、不留痕跡 */
function mkWith(g0,fn){const g=JSON.parse(JSON.stringify(g0));g.u=-24001;const gear0=S.gear,eq0=S.eq,eqc=Object.assign({},S.eq),hp0=S.hp,mp0=S.mp,uid0=S.uid;
  try{S.gear=gear0.concat([g]);return fn(g)}finally{S.gear=gear0;S.eq=eq0;for(const k of Object.keys(eq0))if(!(k in eqc))delete eq0[k];Object.assign(eq0,eqc);S.hp=hp0;S.mp=mp0;S.uid=uid0;try{EFC=null}catch(e){}}}
function mkGearHtml(g0){if(!g0||!V6.EQ[g0.k]||!GEAR[g0.id])return '<p class="empty">無法辨識的裝備資料</p>';
  try{return mkWith(g0,g=>{gfix(g);const all=slotsOfType(g.k),sls=equipSlots(g),ok=sls.filter(sl=>canEquip(g,sl)),cur=sls.length?gearBy(S.eq[sls[0]]):null,cmp=cur?gearPower(g)-gearPower(cur):null;
    const s=g.set?SETX[g.set]:null,sc=s?(setCount6()[g.set]||0):0;
    let why='';if(!sls.length)why=`<span class="why">✗ 你不能裝備：${eqWhy6(g,all[0])}</span>`;else why=sls.filter(sl=>!canEquip(g,sl)).map(sl=>`<span class="why">✗ 不能裝備到${SLOTS[sl]}：${eqWhy6(g,sl)}</span>`).join('');
    let cmpH='';try{cmpH=ok.map(sl=>eqDiff6(g,sl)).join('')}catch(e){}
    return `<div class="row"><span class="ico c${g.r}">${gIco(g.id)}</span><div class="grow"><b class="c${g.r}" style="display:block">${esc(gearName(g))}</b><span class="sub">${RAR[g.r].n}・${V6.EQ[g.k].type}・${(sls.length?sls:all).map(x=>SLOTS[x]).join('／')}・需求 Lv.${g.lv}・評分 ${gearPower(g)}${cmp!=null?`（${cmp>=0?'+':''}${cmp}）`:''}</span></div>${ok.length?'<span class="tag ok">可穿戴</span>':'<span class="tag red">不可穿戴</span>'}</div>
      ${why?`<div class="gsec"><b>穿戴限制</b>${why}<span class="sub">仍然可以購買（例如給其他角色或之後使用），購買前請確認。</span></div>`:''}
      ${typeof eqInfo6==='function'?eqInfo6(g,1):''}
      <div class="gsec"><b>基礎${g.p?`（強化 +${g.p}）`:''}</b><div class="chips">${Object.entries(gearStat(g)).map(([k,v])=>`<span class="chip">${fmt(k,v)}</span>`).join('')}</div></div>
      <div class="gsec"><b>詞條${g.rf!=null?'（已重鑄過）':''}</b>${affRows(g)}</div>${cmpH}
      ${(g.sock||[]).length?`<div class="gsec"><b>鑲嵌孔</b>${g.sock.map(gm=>`<span class="subl">◆ ${gm?(ITEMS[gm]?ITEMS[gm].n+'：'+String(ITEMS[gm].d||'').replace('鑲嵌：',''):esc(gm)):'空'}</span>`).join('')}</div>`:''}
      ${s?`<div class="gsec"><b>${s.n}（你已裝備 ${sc} 件）</b><span class="sub ${sc>=2?'son':''}">2 件：${s.s2}</span><span class="sub ${sc>=3?'son':''}">3 件：${s.s3}</span><span class="sub ${sc>=4?'son':''}">4 件：${s.s4}</span></div>`:''}
      ${g.my&&MYX[g.my]?`<div class="gsec"><b class="c5">神話【${MYX[g.my].n}】</b><span class="sub">${MYX[g.my].when}：${MYX[g.my].fx}（${MYX[g.my].lim}）</span></div>`:''}
      ${cur?`<p class="sub">你目前裝備：<b class="c${cur.r}">${esc(gearName(cur))}</b>（評分 ${gearPower(cur)}）</p>`:''}`})}
  catch(e){return '<p class="empty">裝備資料無法顯示</p>'}}
function mkItemHtml(l){const c=l.code||(l.item&&l.item.code),it=ITEMS[c];return `<div class="row">${mkIco(l)}<div class="grow"><b class="c${mkR(l)}" style="display:block">${esc(mkName(l))}</b><span class="sub">${esc({mat:'素材',gem:'寶石',use:'消耗品'}[l.cat]||'物品')}・你持有 ${S.items[c]||0}</span></div></div>${it&&it.d?`<div class="gsec"><b>說明</b><span class="sub">${esc(it.d)}</span></div>`:''}`}
const mkPrice=l=>`<span style="flex:none;text-align:right"><b>${mkN(l.total)} G</b><span class="sub">${mkN(l.qty||1)} × ${mkN(l.unit)}</span></span>`;
function mkRow(l,act){const g=l.kind==='gear'?l.item:null,r=mkR(l),nw=g?mkWear(g):'';
  return `<button class="item" data-a="${act}" data-v="${l.id}">${mkIco(l)}<span class="grow"><b class="c${r}">${esc(mkName(l))}</b><span class="sub">${RAR[r].n}${l.lv?`・Lv.${l.lv}`:''}${l.set?'・套裝':''}${l.myth?'・神話':''}${nw?'・<span style="color:var(--hp,#ff7a7a)">不可穿戴</span>':''}</span><span class="sub">${l.seller?'賣家 '+esc(l.seller.name)+'・':''}${l.state&&l.state!=='open'?MK_STATE[l.state]||esc(l.state):mkLeft(l.expires)}</span></span>${mkPrice(l)}</button>`}
const mkBtn=(a,v,txt,o)=>{o=o||{};const lk=o.free?'':mkLock(),dis=!!(lk||MKT.busy||o.off);return `<button class="btn ${o.cls||'pri big'}" data-a="${a}" data-v="${v==null?'':v}" ${dis?'disabled':''} ${lk?`title="${esc(lk)}"`:''}>${MKT.busy&&!o.free&&MKT.busy===o.key?'處理中…':txt}</button>`};
const mkLockMsg=()=>{const lk=mkLock();return lk?`<span class="why">✗ 目前不能操作：${esc(lk)}</span>`:''};
/* ---------- 畫面 ---------- */
function mkBuyView(){if(mkPaused())return `<div class="gsec"><b>交易所暫停中</b><span class="why">${MK_PAUSE}</span></div>`;const q=MKT.q,ch=(a,k,on,n)=>`<button class="${on?'on':''}" data-a="${a}" data-v="${k}">${n}</button>`;
  let b=`<div class="row"><input id="mkQ" class="grow" maxlength="20" placeholder="搜尋商品名稱" value="${esc(q.q)}" style="min-width:0"><button class="btn sm pri" data-a="mkFind">搜尋</button><button class="btn sm" data-a="mkReset">清除</button></div>
    <div class="fchips">${MK_CAT.map(([k,n])=>ch('mkCat',k,q.cat===k,n)).join('')}</div>
    <div class="row wrap" style="gap:6px"><span class="sub" style="flex:none">等級</span><input id="mkL0" inputmode="numeric" maxlength="3" placeholder="最低" value="${esc(q.lvMin)}" style="width:58px;min-width:0"><span class="sub" style="flex:none">–</span><input id="mkL1" inputmode="numeric" maxlength="3" placeholder="最高" value="${esc(q.lvMax)}" style="width:58px;min-width:0">
      <select id="mkRar" class="grow" style="min-width:110px"><option value="">全部稀有度</option>${RAR.map((r,i)=>`<option value="${i}" ${String(q.r)===String(i)?'selected':''}>${r.n}${i<RAR.length-1?' 以上':''}</option>`).join('')}</select></div>
    <div class="fchips">${ch('mkTog','wear',q.wear,(q.wear?'☑':'☐')+' 可穿戴')}${ch('mkTog','set',q.set,(q.set?'☑':'☐')+' 套裝')}${ch('mkTog','myth',q.myth,(q.myth?'☑':'☐')+' 神話')}</div>
    <div class="fchips"><span class="sub" style="flex:none">排序</span>${MK_SORT.map(([k,n])=>ch('mkSort',k,q.sort===k,n)).join('')}</div>`;
  if(MKT.err.buy)return b+`<div class="gsec"><span class="why">${esc(MKT.err.buy)}</span><button class="btn sm" data-a="mkReload" data-v="buy">重新讀取</button></div>`;
  if(!MKT.res){mkLoad('buy');return b+'<p class="sub">讀取中…</p>'}
  const R=MKT.res,pg=`<div class="row"><button class="btn sm" data-a="mkPage" data-v="-1" ${R.page>0&&!MKT.ld.buy?'':'disabled'}>上一頁</button><span class="grow sub" style="text-align:center">第 ${R.page+1}/${R.pages} 頁・共 ${mkN(R.total)} 件</span><button class="btn sm" data-a="mkPage" data-v="1" ${R.page<R.pages-1&&!MKT.ld.buy?'':'disabled'}>下一頁</button></div>`;
  return b+pg+`<div class="list">${R.list.map(l=>mkRow(l,'mkDet')).join('')||'<p class="empty">沒有符合條件的商品</p>'}</div>`+(R.list.length>6?pg:'')+`<p class="sub">${q.lvMin!==''||q.lvMax!==''||(q.r!==''&&+q.r>0)||q.wear||q.set||q.myth?'等級、稀有度、可穿戴、套裝、神話篩選只會列出裝備。':''}價格排序依單價。每件商品整筆購買，不拆單。買到的商品會先放在「待領取」。</p>`}
/* v24.6 價格歷史：最近 14 天同代碼的成交（唯讀，交易所暫停時也能看） */
MKT.hist=MKT.hist||{};
async function mkHist(code){const H=MKT.hist;if(!code||H[code])return;H[code]={ld:1};let r;try{r=await onlApi('market/hist',{code})}catch(e){r={s:0}}H[code]=r&&r.s===200?{j:r.j||{},t:Date.now()}:{err:1};mkDraw()}
function mkHistHtml(code){if(!code)return '';const h=MKT.hist[code];if(h&&h.t&&Date.now()-h.t>120000)delete MKT.hist[code];const x=MKT.hist[code];if(!x){mkHist(code);return '<div class="gsec"><b>價格歷史</b><span class="sub">讀取中……</span></div>'}
  if(x.ld)return '<div class="gsec"><b>價格歷史</b><span class="sub">讀取中……</span></div>';if(x.err)return '<div class="gsec"><b>價格歷史</b><span class="sub">暫時讀不到價格歷史</span></div>';
  const D=x.j.days||[];if(!D.length)return `<div class="gsec"><b>價格歷史</b><span class="sub">最近 ${x.j.span||14} 天沒有成交紀錄</span></div>`;
  return `<div class="gsec"><b>價格歷史（最近 ${x.j.span||14} 天）</b>${D.slice(0,7).map(d=>`<span class="sub">${d.day}　成交 ${mkN(d.qty)} 個・單價 平均 ${mkN(d.avg)} G（${mkN(d.min)}～${mkN(d.max)}）</span>`).join('')}</div>`}
function mkDetView(){const l=MKT.det;if(!l)return '';const mine=!!l.mine,after=S.gold-l.total,open=!l.state||l.state==='open',gone=open&&(+l.expires||0)<=mkNow();
  let b=`<button class="btn sm" data-a="mkView" data-v="">← 返回列表</button>`+(l.kind==='gear'?mkGearHtml(l.item):mkItemHtml(l));
  b+=`<div class="gsec"><b>商品資訊</b><div class="cmp"><span>數量 × 單價</span><span>${mkN(l.qty||1)} × ${mkN(l.unit)} G</span><span></span><span>總價</span><span><b>${mkN(l.total)} G</b></span><span></span></div><span class="sub">賣家：${l.seller?esc(l.seller.name):'—'}・${open?mkLeft(l.expires):MK_STATE[l.state]||''}</span></div>`;
  b+=mkHistHtml(l.code);
  if(MKT.view==='conf'){b+=`<div class="gsec"><b>確認購買</b><div class="cmp"><span>總價</span><span>${mkN(l.total)} G</span><span></span><span>你的金幣</span><span>${mkN(S.gold)} → ${mkN(after)}</span><span class="dn">-${mkN(l.total)}</span></div>
      <span class="sub">整筆購買 ${mkN(l.qty||1)} 個。付款後商品會放進「待領取」，領取時才進背包。購買後不能退貨。</span>${l.kind==='gear'&&mkWear(l.item)?`<span class="why">⚠ 你目前不能穿這件裝備：${esc(mkWear(l.item))}</span>`:''}${mkLockMsg()}
      <div class="row">${mkBtn('mkView','det','取消',{cls:'grow',free:1,off:!!MKT.busy})}${mkBtn('mkBuy',l.id,`確認購買（${mkN(l.total)} G）`,{cls:'pri grow',key:'buy',off:after<0})}</div></div>`}
  else if(mine)b+=`<div class="gsec"><span class="sub">這是你自己上架的商品，不能購買。要取回請到「我的上架」下架。</span></div>`;
  else if(!open||gone)b+=`<div class="gsec"><span class="why">這件商品已經${gone?'到期':MK_STATE[l.state]||'結束'}，不能購買。</span></div>`;
  else if(mkPaused())b+=`<div class="gsec"><span class="why">${MK_PAUSE}</span></div>`;
  else b+=`${after<0?`<span class="why">✗ 金幣不足：需要 ${mkN(l.total)} G，你有 ${mkN(S.gold)} G</span>`:''}${mkLockMsg()}${mkBtn('mkBuyAsk',l.id,`購買（${mkN(l.total)} G）`,{off:after<0})}`;
  return b}
function mkMineView(){const C=mkCfg();if(MKT.err.mine)return `<div class="gsec"><span class="why">${esc(MKT.err.mine)}</span><button class="btn sm" data-a="mkReload" data-v="mine">重新讀取</button></div>`;
  if(!MKT.mine){mkLoad('mine');return '<p class="sub">讀取中…</p>'}
  const M=MKT.mine,full=M.open>=M.max,op=M.list.filter(l=>l.state==='open'),cl=M.list.filter(l=>l.state!=='open');
  if(MKT.view==='cconf'&&MKT.cancel){const l=MKT.cancel;return `<div class="list">${mkRow(l,'mkNop')}</div><div class="gsec"><b>確認下架</b><span class="sub">下架後商品會退回「待領取」，需要自己領回背包。</span><span class="why">上架費 ${mkN(l.fee)} G 不會退還。</span>${mkLockMsg()}
      <div class="row">${mkBtn('mkView','','不下架',{cls:'grow',free:1,off:!!MKT.busy})}${mkBtn('mkCancel',l.id,'確認下架',{cls:'pri grow',key:'cancel'})}</div></div>`}
  const row=l=>`<div class="item">${mkIco(l)}<span class="grow"><b class="c${mkR(l)}">${esc(mkName(l))}</b><span class="sub">${mkN(l.qty||1)} × ${mkN(l.unit)} = ${mkN(l.total)} G</span><span class="sub">${l.state==='open'?mkLeft(l.expires):(MK_STATE[l.state]||esc(l.state))+(l.closed?'・'+mkWhen(l.closed):'')}</span></span>${l.state==='open'?mkBtn('mkCancelAsk',l.id,'下架',{cls:'sm'}):`<span class="tag ${l.state==='sold'?'ok':'off'}">${MK_STATE[l.state]||esc(l.state)}</span>`}</div>`;
  return `<div class="row"><b class="grow">上架 ${M.open}/${M.max}</b>${mkBtn('mkPickOpen','','新增上架',{cls:'sm pri',off:full||mkPaused()})}</div>${mkPaused()?`<span class="why">${MK_PAUSE}</span>`:''}${full?'<span class="why">上架數量已滿，先下架或等商品售出。</span>':''}${mkLockMsg()}
    <div class="list">${op.map(row).join('')||'<p class="empty">目前沒有上架中的商品</p>'}</div>
    ${cl.length?`<h3>最近結束</h3><div class="list">${cl.map(row).join('')}</div>`:''}
    <p class="sub">上架 ${C.hours} 小時後到期，到期或下架的商品退回「待領取」。上架費 ${Math.round(C.listFee*100)}%（上架時扣，不退）；成交稅 ${Math.round(C.tax*100)}%（售出時從所得扣）。</p>`}
/* 可上架的東西：裝備＝未穿戴、未鎖定、未綁定；物品＝伺服器設定有白名單（market.codes）就照白名單，否則全部列出、由伺服器把關 */
/* 伺服器白名單（124 個 code：藥水、強化石、寶石、怪物／採集素材、消耗品、食材）；星塵、活動徽章、首領印記（MATxx6）、終局印記不在內。設定若提供 market.codes 則以設定為準 */
const MK_OK=/^(pot[23]?|eth2?|stone|m_(gel|fang|ore|ice|dark|gear|page)|MAT(0[1-9]|10)[1-57]|IT(0[1-9]|10)[1-6]|GEM(0[1-9]|10)|ING0[1-6]|Pzw[a-z]{3,4})$/;   /* 3.0：珍稀草藥、料理、秘藥、魔物素材可交易 */
function mkCodes(){const c=mkCfg().codes;if(c){if(Array.isArray(c))return new Set(c.map(x=>typeof x==='string'?x:(x&&x.code)));if(typeof c==='object')return new Set(Object.keys(c))}return {has:k=>MK_OK.test(k)}}
function mkPickView(){const eqd=Object.values(S.eq||{}),gs=(S.gear||[]).filter(g=>V6.EQ[g.k]&&!eqd.includes(g.u)&&!g.lock&&!g.bind).sort((a,b)=>b.r-a.r||b.lv-a.lv),W=mkCodes(),its=Object.keys(S.items||{}).filter(k=>S.items[k]>0&&ITEMS[k]&&W.has(k)),nt=Object.keys(S.items||{}).filter(k=>S.items[k]>0&&ITEMS[k]&&!W.has(k)).length;
  const hid=(S.gear||[]).length-gs.length;
  return `<button class="btn sm" data-a="mkView" data-v="">← 返回我的上架</button><div class="fchips"><button class="${MKT.pick==='gear'?'on':''}" data-a="mkPickTab" data-v="gear">裝備（${gs.length}）</button><button class="${MKT.pick==='item'?'on':''}" data-a="mkPickTab" data-v="item">物品（${its.length}）</button></div>`+
    (MKT.pick==='gear'?`<div class="list">${gs.map(g=>`<button class="item" data-a="mkForm" data-v="gear|${g.u}"><span class="ico c${g.r}">${gIco(g.id)}</span><span class="grow"><b class="c${g.r}">${esc(gearName(g))}</b><span class="sub">${RAR[g.r].n}・Lv.${g.lv}${g.set?'・套裝':''}${g.my?'・神話':''}</span></span><span class="tag">選擇</span></button>`).join('')||'<p class="empty">沒有可上架的裝備</p>'}${(S.gear||[]).filter(g=>V6.EQ[g.k]&&g.bind).map(g=>`<button class="item" disabled title="已綁定"><span class="ico c${g.r}">${gIco(g.id)}</span><span class="grow"><b class="c${g.r}">${esc(gearName(g))}</b><span class="sub">${RAR[g.r].n}・Lv.${g.lv}・已綁定，不能上架</span></span><span class="tag">已綁定</span></button>`).join('')}</div><p class="sub">穿戴中、鎖定、綁定的裝備不能上架${hid>0?`（有 ${hid} 件沒有列出）`:''}。倉庫裡的裝備要先取出。</p>`
    :`<div class="list">${its.map(k=>`<button class="item" data-a="mkForm" data-v="item|${esc(k)}"><span class="ico c0">${icon('item_'+k,ic(ITEMS[k].use?'potion':'mat'))}</span><span class="grow"><b>${esc(ITEMS[k].n)}</b><span class="sub">持有 ${mkN(S.items[k])}</span></span><span class="tag">選擇</span></button>`).join('')||'<p class="empty">沒有可上架的物品</p>'}</div><p class="sub">只列出可以交易的物品${nt?`（有 ${nt} 種不能交易，沒有列出）`:''}。星塵、首領印記、任務道具、外觀、綁定與活動物品不能交易。</p>`)}
/* 上架試算：只接受整數；回傳各項金額與錯誤訊息 */
function mkCalc(s){const C=mkCfg(),o={errs:[],total:0,fee:0,tax:0,net:0,ok:false},int=v=>/^\d{1,12}$/.test(String(v).trim())?+String(v).trim():NaN;
  const own=s.kind==='item'?(S.items[s.code]||0):1,maxQ=Math.min(own,C.maxQty),unit=int(s.unit),qty=s.kind==='item'?int(s.qty):1;o.maxQ=maxQ;
  if(String(s.unit).trim()==='')o.errs.push('請輸入單價');else if(!Number.isSafeInteger(unit))o.errs.push('單價只能輸入整數（不能有小數、負號或其他符號）');else if(unit<1||unit>C.maxUnit)o.errs.push(`單價必須是 1～${mkN(C.maxUnit)} G`);
  if(s.kind==='item'){if(String(s.qty).trim()==='')o.errs.push('請輸入數量');else if(!Number.isSafeInteger(qty))o.errs.push('數量只能輸入整數');else if(qty<1||qty>maxQ)o.errs.push(`數量必須是 1～${maxQ}（持有 ${own}）`)}
  if(o.errs.length)return o;
  o.unit=unit;o.qty=qty;o.total=unit*qty;o.fee=mkFee(o.total);o.tax=mkTax(o.total);o.net=o.total-o.tax;
  if(o.total<C.minTotal)o.errs.push(`總價至少 ${C.minTotal} G`);if(o.total>C.maxTotal)o.errs.push(`總價不能超過 ${mkN(C.maxTotal)} G`);if(mkPaused())o.errs.push('交易所暫停中，暫時不能上架');
  if(S.gold<o.fee)o.errs.push(`金幣不足以支付上架費（需要 ${mkN(o.fee)} G，持有 ${mkN(S.gold)} G）`);
  if(MKT.mine&&MKT.mine.open>=MKT.mine.max)o.errs.push('上架數量已滿');
  o.ok=!o.errs.length;return o}
function mkPrevHtml(s){const c=mkCalc(s),C=mkCfg();if(!c.total)return c.errs.map(e=>`<span class="why">✗ ${esc(e)}</span>`).join('')||'<span class="sub">輸入價格後顯示試算</span>';
  return `<div class="cmp"><span>總價</span><span>${mkN(c.unit)} × ${mkN(c.qty)}</span><span><b>${mkN(c.total)} G</b></span><span>上架費（${Math.round(C.listFee*100)}%，現在扣、不退）</span><span></span><span class="dn">-${mkN(c.fee)} G</span><span>成交稅（${Math.round(C.tax*100)}%，售出時扣）</span><span></span><span class="dn">-${mkN(c.tax)} G</span><span>預計實收</span><span></span><span class="up">${mkN(c.net)} G</span></div>`+c.errs.map(e=>`<span class="why">✗ ${esc(e)}</span>`).join('')}
function mkSellTarget(s){if(s.kind==='gear'){const g=gearBy(+s.u);return g?{kind:'gear',item:g,n:gearName(g),r:g.r,lv:g.lv}:null}return ITEMS[s.code]&&(S.items[s.code]||0)>0?{kind:'item',code:s.code,n:ITEMS[s.code].n,r:0}:null}
function mkFormView(){const s=MKT.sell,t=s&&mkSellTarget(s);if(!t)return `<button class="btn sm" data-a="mkPickOpen">← 重新選擇</button><p class="empty">這件物品已不在背包</p>`;const c=mkCalc(s),conf=MKT.view==='sconf';
  let b=`<button class="btn sm" data-a="${conf?'mkView':'mkPickOpen'}" data-v="${conf?'form':''}" ${MKT.busy?'disabled':''}>← ${conf?'修改價格':'重新選擇'}</button>`+(t.kind==='gear'?`<div class="list">${`<div class="item">${mkIco(t)}<span class="grow"><b class="c${t.r}">${esc(t.n)}</b><span class="sub">${RAR[t.r].n}・Lv.${t.lv}・裝備一次上架 1 件</span></span></div>`}</div>`:`<div class="list"><div class="item">${mkIco(t)}<span class="grow"><b>${esc(t.n)}</b><span class="sub">持有 ${mkN(S.items[s.code])}・一次最多上架 ${c.maxQ}</span></span></div></div>`);
  if(!conf)b+=mkHistHtml(t.kind==='gear'?((gearBy(+s.u)||{}).id||''):s.code);
  if(conf)return b+`<div class="gsec"><b>確認上架</b>${mkPrevHtml(s)}<span class="sub">你的金幣：${mkN(S.gold)} → ${mkN(S.gold-c.fee)}（扣上架費）。上架後商品由伺服器保管，${mkCfg().hours} 小時內未售出會退回「待領取」。</span>${mkLockMsg()}
    <div class="row">${mkBtn('mkView','form','取消',{cls:'grow',free:1,off:!!MKT.busy})}${mkBtn('mkSell','','確認上架',{cls:'pri grow',key:'sell',off:!c.ok})}</div></div>`;
  return b+`<div class="gsec"><b>設定價格</b><div class="row"><span class="sub" style="flex:none;width:44px">單價</span><input id="mkUnit" class="grow" inputmode="numeric" maxlength="8" placeholder="每個多少 G" value="${esc(s.unit)}" style="min-width:0"><span class="sub" style="flex:none">G</span></div>
    ${s.kind==='item'?`<div class="row"><span class="sub" style="flex:none;width:44px">數量</span><input id="mkQty" class="grow" inputmode="numeric" maxlength="3" placeholder="1～${c.maxQ}" value="${esc(s.qty)}" style="min-width:0"><button class="btn sm" data-a="mkMax">最多</button></div>`:''}
    <div id="mkPrev" style="display:flex;flex-direction:column;gap:4px">${mkPrevHtml(s)}</div>${mkLockMsg()}
    <button id="mkGo" class="btn pri big" data-a="mkSellAsk" ${c.ok&&!mkLock()&&!MKT.busy?'':'disabled'}>下一步：確認上架</button></div>`}
function mkPendView(){let b='';if(MKT.got){const G=MKT.got;b+=`<div class="gsec"><b>領取結果</b>${G.done.length?`<span class="sub son">已領取 ${G.done.length} 件：${G.done.map(esc).join('、')}</span>`:'<span class="sub">這次沒有領到東西。</span>'}${G.left.length?`<span class="why">仍保留在待領取 ${G.left.length} 件（沒有被刪除，之後可以再領）：</span>${G.left.map(x=>`<span class="sub">・${esc(x.n)}：${esc(x.why)}</span>`).join('')}`:''}</div>`}
  if(MKT.err.pend)return b+`<div class="gsec"><span class="why">${esc(MKT.err.pend)}</span><button class="btn sm" data-a="mkReload" data-v="pend">重新讀取</button></div>`;
  if(!MKT.pend){mkLoad('pend');return b+'<p class="sub">讀取中…</p>'}
  const P=MKT.pend,desc=p=>p.kind==='gold'?`<b>${mkN(p.gold)} G</b>`:`<b class="c${p.kind==='gear'&&p.item?mkRar(p.item.r):0}">${esc(mkName(p))}${p.kind==='item'?` ×${mkN(p.qty||1)}`:''}</b>`;
  const cap=mkCfg().bag,gn=P.filter(p=>p.kind==='gear').length,room=cap-(S.gear||[]).length;
  return b+mkLockMsg()+(gn&&room<gn?`<span class="why">⚠ 背包裝備 ${(S.gear||[]).length}/${cap}，只放得下 ${Math.max(0,room)} 件；放不下的會留在待領取，不會消失。</span>`:'')+`<div class="row"><span class="grow sub">待領取 ${P.length} 件</span>${mkBtn('mkClaim','all','一鍵領取',{cls:'sm pri',key:'claim',off:!P.length})}</div>
    <div class="list">${P.map(p=>`<div class="item">${mkIco(p)}<span class="grow">${desc(p)}<span class="sub">${MK_REASON[p.reason]||esc(p.reason||'')}${p.kind==='gold'&&p.n?'・'+esc(p.n)+(p.qty>1?` ×${mkN(p.qty)}`:''):''}・${mkWhen(p.ts)}</span></span>${mkBtn('mkClaim',p.id,'領取',{cls:'sm',key:'claim'})}</div>`).join('')||'<p class="empty">沒有待領取的東西</p>'}</div>
    <p class="sub">售出的金幣、買到的商品、到期或下架退回的商品都會先放在這裡。背包滿了領不了的東西會一直保留。</p>`}
function mkLogView(){if(MKT.err.log)return `<div class="gsec"><span class="why">${esc(MKT.err.log)}</span><button class="btn sm" data-a="mkReload" data-v="log">重新讀取</button></div>`;
  if(!MKT.log){mkLoad('log');return '<p class="sub">讀取中…</p>'}
  return `<div class="row"><span class="grow sub">最近 ${MKT.log.length} 筆（最多 100 筆）</span><button class="btn sm" data-a="mkReload" data-v="log">重新整理</button></div><div class="list">${MKT.log.map(g=>{const t=g.type,cls=t==='sell'?'ok':t==='buy'?'':'off';
    return `<div class="item"><span class="tag ${cls}" style="flex:none">${MK_LOGT[t]||esc(t)}</span><span class="grow"><b>${esc(String(g.n||'—'))}${g.qty>1?` ×${mkN(g.qty)}`:''}</b><span class="sub">${g.unit?`單價 ${mkN(g.unit)}・`:''}${g.total?`總價 ${mkN(g.total)} G`:''}${g.fee?`・上架費 ${mkN(g.fee)}`:''}${g.tax?`・成交稅 ${mkN(g.tax)}`:''}</span><span class="sub">${mkWhen(g.ts)}${g.other&&g.other.name?`・${t==='buy'?'賣家':t==='sell'?'買家':'對象'} ${esc(g.other.name)}`:''}</span></span>${g.claimed===true?'<span class="tag ok">已領取</span>':g.claimed===false&&/^(buy|sell|cancel|expire|admin)$/.test(t)?'<span class="tag red">待領取</span>':''}</div>`}).join('')||'<p class="empty">還沒有交易紀錄</p>'}</div>`}
MV.market=function(){if(mkW()||!S)return {t:'冒險者交易所',b:'<p class="sub">交易所是線上功能。</p>'};
  const why=mkWhy();if(why)return {t:'冒險者交易所',b:`<div class="gsec"><b>目前不能使用交易所</b><span class="why">${esc(why)}</span></div><button class="btn big" data-a="mkBack">返回蜜可</button>`};
  const pn=MKT.pend?MKT.pend.length:MKT.badge;
  let b=`<div class="npcnav">${MK_TAB.map(([k,n])=>`<button class="${MKT.tab===k?'on':''}" data-a="mkTab" data-v="${k}">${n}${k==='pend'&&pn?`（${pn}）`:''}</button>`).join('')}</div><div class="row"><span class="grow sub">${esc(S.name)}・Lv.${S.lv}</span><b>${mkN(S.gold)} G</b></div>`;
  if(MKT.note)b+=`<div class="gsec"><span class="${MKT.note.bad?'why':'sub son'}">${esc(MKT.note.t)}</span></div>`;
  if(MKT.tab==='buy')b+=(MKT.view==='det'||MKT.view==='conf')&&MKT.det?mkDetView():mkBuyView();
  else if(MKT.tab==='mine')b+=MKT.view==='pick'?mkPickView():(MKT.view==='form'||MKT.view==='sconf')?mkFormView():mkMineView();
  else if(MKT.tab==='pend')b+=mkPendView();else b+=mkLogView();
  return {t:'冒險者交易所',b:b+'<button class="btn big npcback" data-a="mkBack">返回蜜可</button>'}};
/* ---------- 資產操作：同一筆確認沿用同一個 rid；回應前按鈕停用 ---------- */
async function mkDo(key,act,call,done,fail){if(MKT.busy)return;const lk=mkLock();if(lk){toast(lk);return}
  if(!MKT.op||MKT.op.key!==key)MKT.op={key,rid:onlRid()};const rid=MKT.op.rid;MKT.busy=act;MKT.note=null;mkDraw();
  let r;try{r=await call(rid)}catch(e){r={s:0,j:{error:'offline'}}}
  MKT.busy='';const j=(r&&r.j)||{},e=j.error||'';
  try{if(r.s===200){MKT.op=null;done(j)}
    else if(r.s===0||r.s>=500||e==='offline'){MKT.note={bad:1,t:e?'連線失敗，伺服器可能沒有收到。再按一次會用同一筆請求重試，不會重複扣款或重複上架。':'還沒有送出（正在同步或有進行中的操作），請再按一次。'}}
    else{if(e!=='stale')MKT.op=null;MKT.note={bad:1,t:mkErr(j)};
      if(e==='price changed'||e==='sold out'||e==='expired'){MKT.res=null;MKT.det=null;MKT.view=''}
      if(e==='rid reused'){MKT.res=null;MKT.mine=null;MKT.pend=null;MKT.log=null;MKT.view='';try{authResync()}catch(x){}}
      if(e==='bag full'||e==='no item'){MKT.pend=null}
      if(fail)fail(j,e)
      if(e==='too many listings'||e==='no item'||e==='equipped'||e==='locked'||e==='bound'||e==='not tradable'){MKT.mine=null}}}
  finally{if(!mkW()&&(!MODAL||MODAL.k!=='market')&&!RUN&&!B&&!STORY)MODAL={k:'market'};mkDraw()}}
function mkSync(){const s=MKT.sell;if(!s)return;const u=document.querySelector('#mkUnit'),q=document.querySelector('#mkQty');if(u)s.unit=u.value;if(q)s.qty=q.value}
function mkReadQ(){const q=MKT.q,g=id=>{const el=document.querySelector(id);return el?String(el.value).trim():null},lv=v=>{if(v===null)return null;const n=Math.floor(+v);return v===''||!(n>=1)?'':String(Math.min(999,n))};
  const a=g('#mkQ'),l0=lv(g('#mkL0')),l1=lv(g('#mkL1')),r=g('#mkRar');if(a!==null)q.q=a.slice(0,20);if(l0!==null)q.lvMin=l0;if(l1!==null)q.lvMax=l1;if(r!==null)q.r=r;
  if(q.lvMin!==''&&q.lvMax!==''&&+q.lvMin>+q.lvMax){const t=q.lvMin;q.lvMin=q.lvMax;q.lvMax=t}}
const mkSearch=keep=>{if(!keep)MKT.q.page=0;MKT.res=null;delete MKT.err.buy;MKT.note=null;mkDraw()};
Object.assign(ACT,{
  mkOpen(){const why=mkWhy();if(why){toast(why);return}MKT.tab=mkPaused()?'pend':'buy';MKT.view='';MKT.note=null;MKT.got=null;MKT.res=null;MKT.mine=null;MKT.log=null;MKT.err={};MODAL={k:'market'};drawModal();if(!MKT.pend)mkLoad('pend')},
  mkBack(){MKT.view='';MODAL={k:'shop'};drawModal()},
  mkNop(){},
  mkTab(v){if(MKT.busy||!MK_TAB.some(t=>t[0]===v))return;MKT.tab=v;MKT.view='';MKT.note=null;MKT.got=null;delete MKT.err[v];if(v==='buy')MKT.res=null;if(v==='mine')MKT.mine=null;if(v==='pend')MKT.pend=null;if(v==='log')MKT.log=null;drawModal()},
  mkReload(v){delete MKT.err[v];if(v==='buy')MKT.res=null;if(v==='mine')MKT.mine=null;if(v==='pend')MKT.pend=null;if(v==='log')MKT.log=null;drawModal()},
  mkView(v){if(MKT.busy)return;if(MKT.view==='form')mkSync();MKT.view=v||'';MKT.note=null;if(!v){MKT.cancel=null}drawModal()},
  mkFind(){mkReadQ();mkSearch()},
  mkReset(){Object.assign(MKT.q,{q:'',cat:'',lvMin:'',lvMax:'',r:'',wear:false,set:false,myth:false,sort:'new',page:0});MKT.res=null;delete MKT.err.buy;drawModal()},
  mkCat(v){mkReadQ();MKT.q.cat=MK_CAT.some(c=>c[0]===v)?v:'';mkSearch()},
  mkSort(v){mkReadQ();MKT.q.sort=MK_SORT.some(c=>c[0]===v)?v:'new';mkSearch()},
  mkTog(v){if(!/^(wear|set|myth)$/.test(v))return;mkReadQ();MKT.q[v]=!MKT.q[v];mkSearch()},
  mkPage(v){if(!MKT.res||MKT.ld.buy)return;const p=MKT.res.page+(+v<0?-1:1);if(p<0||p>=MKT.res.pages)return;MKT.q.page=p;mkSearch(true)},
  mkDet(v){const l=MKT.res&&MKT.res.list.find(x=>String(x.id)===String(v));if(!l)return;MKT.det=l;MKT.view='det';MKT.note=null;drawModal()},
  mkBuyAsk(){if(!MKT.det||MKT.busy)return;if(mkPaused()){toast('交易所暫停中，暫時不能購買');return}const lk=mkLock();if(lk){toast(lk);return}MKT.view='conf';MKT.note=null;drawModal()},
  mkBuy(){const l=MKT.det;if(!l||MKT.view!=='conf')return;if(mkPaused()){toast('交易所暫停中，暫時不能購買');return}if(S.gold<l.total){toast('金幣不足');return}
    return mkDo(`buy|${l.id}|${l.total}|${l.ver}`,'buy',rid=>authMutate('market/buy',{id:+l.id,total:+l.total,ver:+l.ver,rid}),()=>{MKT.det=null;MKT.view='';MKT.res=null;MKT.pend=null;MKT.log=null;mkSetBadge((MKT.badge||0)+1);MKT.note={t:`購買完成：${mkName(l)}${l.qty>1?' ×'+l.qty:''}，花費 ${mkN(l.total)} G。商品已放進「待領取」，領取後才會進背包。`};toast('購買完成，請到「待領取」領取')})},
  mkPickOpen(){if(MKT.busy)return;if(mkPaused()){toast('交易所暫停中，暫時不能上架');return}const lk=mkLock();if(lk){toast(lk);return}if(MKT.mine&&MKT.mine.open>=MKT.mine.max){toast('上架數量已滿');return}MKT.tab='mine';MKT.view='pick';MKT.sell=null;MKT.note=null;drawModal()},
  mkPickTab(v){MKT.pick=v==='item'?'item':'gear';drawModal()},
  mkForm(v){const i=String(v).indexOf('|'),kind=String(v).slice(0,i),id=String(v).slice(i+1);if(kind==='gear'&&(gearBy(+id)||{}).bind){toast('已綁定的裝備不能上架');return}MKT.sell=kind==='gear'?{kind:'gear',u:+id,unit:'',qty:'1'}:{kind:'item',code:id,unit:'',qty:'1'};if(!mkSellTarget(MKT.sell)){toast('這件物品已不在背包');MKT.sell=null;return}MKT.view='form';MKT.note=null;drawModal()},
  mkMax(){const s=MKT.sell;if(!s)return;mkSync();s.qty=String(mkCalc(s).maxQ);drawModal()},
  mkSellAsk(){const s=MKT.sell;if(!s||MKT.busy)return;mkSync();const lk=mkLock();if(lk){toast(lk);return}const c=mkCalc(s);if(!c.ok){toast(c.errs[0]||'請檢查價格');drawModal();return}MKT.view='sconf';MKT.note=null;drawModal()},
  mkSell(){const s=MKT.sell;if(!s||MKT.view!=='sconf')return;const c=mkCalc(s),t=mkSellTarget(s);if(!t||!c.ok){toast(c.errs[0]||'這件物品已不在背包');MKT.view='form';drawModal();return}
    const body=s.kind==='gear'?{kind:'gear',u:s.u,unit:c.unit}:{kind:'item',code:s.code,qty:c.qty,unit:c.unit},nm=t.n;
    return mkDo('sell|'+JSON.stringify(body),'sell',rid=>authMutate('market/sell',Object.assign({},body,{rid})),j=>{MKT.sell=null;MKT.view='';MKT.mine=null;MKT.log=null;MKT.note={t:`已上架：${nm}${c.qty>1?' ×'+c.qty:''}，總價 ${mkN(c.total)} G；已扣上架費 ${mkN(j.fee!=null?j.fee:c.fee)} G。`};toast('已上架')})},
  mkCancelAsk(v){if(MKT.busy)return;const l=MKT.mine&&MKT.mine.list.find(x=>String(x.id)===String(v));if(!l)return;const lk=mkLock();if(lk){toast(lk);return}MKT.cancel=l;MKT.view='cconf';MKT.note=null;drawModal()},
  mkCancel(){const l=MKT.cancel;if(!l||MKT.view!=='cconf')return;
    return mkDo('cancel|'+l.id,'cancel',rid=>onlApi('market/cancel',{id:+l.id,rid},1),()=>{MKT.cancel=null;MKT.view='';MKT.mine=null;MKT.pend=null;MKT.log=null;mkSetBadge((MKT.badge||0)+1);MKT.note={t:`已下架：${mkName(l)}。商品已退回「待領取」（上架費不退）。`};toast('已下架，商品在「待領取」')})},
  mkClaim(v){const P=MKT.pend||[];if(!P.length||MKT.busy)return;const all=v==='all',ids=all?'all':[isNaN(+v)?v:+v],nm=p=>p.kind==='gold'?`${mkN(p.gold)} G`:mkName(p)+(p.kind==='item'&&p.qty>1?' ×'+p.qty:''),by={};P.forEach(p=>by[String(p.id)]=p);
    const WHY={'bag full':'背包已滿（清出空間後再領）','item cap':'已達持有上限','cap':'已達持有上限','gold cap':'金幣已達上限',gone:'已不存在（可能已經領取）'},lf=j=>(j.left||[]).map(x=>({n:by[String(x.id)]?nm(by[String(x.id)]):'#'+x.id,why:WHY[x.why]||MKE[x.why]||String(x.why||'暫時無法領取')}));
    return mkDo('claim|'+(all?'all:'+P.map(p=>p.id).join(','):v),'claim',rid=>authMutate('market/claim',{ids,rid}),j=>{const done=(j.done||[]).map(id=>by[String(id)]?nm(by[String(id)]):'#'+id),left=lf(j);
      MKT.got={done,left};MKT.pend=null;MKT.log=null;toast(done.length?`已領取 ${done.length} 件${left.length?`，${left.length} 件仍保留`:''}`:'沒有領到東西，物品仍保留在待領取')},(j,e)=>{if(e==='bag full')MKT.got={done:[],left:lf(j)}})}
});
/* 上架表單：輸入時即時更新試算，不重畫整個視窗（保留游標） */
if(typeof document!=='undefined')document.addEventListener('input',e=>{try{const t=e.target;if(!t||(t.id!=='mkUnit'&&t.id!=='mkQty')||!MKT.sell||!MODAL||MODAL.k!=='market')return;mkSync();
  const p=document.querySelector('#mkPrev'),g=document.querySelector('#mkGo');if(p)p.innerHTML=mkPrevHtml(MKT.sell);if(g)g.disabled=!(mkCalc(MKT.sell).ok&&!mkLock()&&!MKT.busy)}catch(x){}});
/* 搜尋框按 Enter＝搜尋 */
if(typeof document!=='undefined')document.addEventListener('keydown',e=>{try{if(e.key==='Enter'&&e.target&&/^(mkQ|mkL0|mkL1)$/.test(e.target.id)&&MODAL&&MODAL.k==='market')ACT.mkFind()}catch(x){}});
/* 蜜可：功能列加上「交易所」；不能用時按下去顯示原因 */
{const _sh=MV.shop;MV.shop=function(){const o=_sh.apply(this,arguments);try{if(!mkW()){const why=mkWhy(),n=!why&&MKT.badge?MKT.badge:0,nav=npcNav7(NPCTABS.shop,SHTAB,'shTab');
    const add=`<div class="npcg"><small>玩家交易${why?'・'+esc(why):n?`・有 ${n} 件待領取`:''}</small><div class="npcnav"><button data-a="mkOpen">冒險者交易所${why?' 🔒':n?`（${n}）`:''}${!why&&mkPaused()?'（暫停中）':''}</button></div></div>`;
    if(o&&typeof o.b==='string'&&o.b.indexOf(nav)>=0)o.b=o.b.replace(nav,nav.slice(0,-6)+add+'</div>');else if(o&&typeof o.b==='string')o.b=`<div class="npcgrp">${add}</div>`+o.b;
    if(!why)mkBadgeCheck()}}catch(e){}return o}}
