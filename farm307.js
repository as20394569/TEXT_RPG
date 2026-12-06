/* ====== 3.0.7 農場經營：土壤肥力與堆肥、季節、作物品質、雜交品種、加工坊、每日訂單與農場徽章、農田畫面 ======
   原則：不讓種田變難——舊的收成量照舊（肥力預設 70，沒有懲罰），肥力、季節、品質只會多給。
   時間沿用農田原本的 Date.now（伺服器重播時一致）；每日訂單由日期＋角色名雜湊決定。 */
const FSEA37=['春','夏','秋','冬'],fSea37=()=>{try{return ((abW()%4)+4)%4}catch(e){return 0}};
const CEMO37=['🥬','🌿','🌾','🍄','🌱','💮','✨'];
const CSEA37=[0,1,2,3,-1,3,-1];
const HYB37=[{a:0,b:1,n:'翠玉菜',e:'🥗',d:'野菜與香草的雜交種，清脆爽口'},{a:1,b:2,n:'金穗香草',e:'🌻',d:'香草與麥穗的雜交種，帶著麥香'},{a:2,b:3,n:'麥香菇',e:'🍞',d:'麥穗與野菇的雜交種，烤起來像麵包'},
  {a:0,b:3,n:'月光菇',e:'🌙',d:'野菜與野菇的雜交種，夜裡會發光'},{a:1,b:3,n:'夢幻花菇',e:'🌸',d:'香草與野菇的雜交種，香氣迷人'},{a:0,b:2,n:'彩虹穗',e:'🌈',d:'野菜與麥穗的雜交種，七彩的穀粒'}];
const FRCP37=[{n:'野菜沙拉',e:'🥗',in:{ING01:3,ING03:1},m:30,s:60},{n:'香草茶',e:'🍵',in:{ING03:3},m:30,s:55},{n:'鄉村麵包',e:'🍞',in:{ING05:4},m:60,s:80},
  {n:'菇菇乾',e:'🍄',in:{ING06:3},m:60,s:85},{n:'漁農套餐',e:'🍱',in:{ING05:2,FISH:1},m:90,s:140},{n:'豐收拼盤',e:'🧺',in:{HYB:2,ING01:2},m:120,s:260}];
(function(){try{
 HYB37.forEach((h,k)=>{ITEMS['HS37'+k]={n:h.n+'種子',d:`雜交種子：${h.d}。在農田種下`,sell:30,mat:1,v6:1};ITEMS['HC37'+k]={n:h.n,d:h.d+'。可交訂單、做豐收拼盤',sell:90,mat:1,v6:1};
   CROP37.push({n:h.n,id:'HC37'+k,k:3,min:180,g:40,seed:'HS37'+k,hy:k})});
 FRCP37.forEach((r,k)=>{ITEMS['FP37'+k]={n:r.n,d:'加工坊的成品。可交訂單或賣錢',sell:r.s,mat:1,v6:1}});
 ITEMS.FTK37={n:'農場徽章',d:'完成農場訂單取得，在農田兌換堆肥、雜交種子',sell:0,mat:1,v6:1};ITEMS.CMP37={n:'堆肥',d:'讓一塊田的肥力 +40',sell:10,mat:1,v6:1};
 ACH.push({id:'fm_hyb6',cat:'生活',n:'育種家',d:'種出全部 6 種雜交作物',rw:{items:{FTK37:10}},c:()=>HYB37.every((_,k)=>((farm37().hy||{})[k]))},
  {id:'fm_ord50',cat:'生活',n:'鎮上的好農夫',d:'完成 50 張農場訂單',rw:{gold:10000},c:()=>(farm37().od||0)>=50},
  {id:'fm_top30',cat:'生活',n:'極品農場',d:'收成 30 次極品作物',c:()=>((farm37().qc||[])[3]||0)>=30})}catch(e){}})();
function soil37(i){const F=farm37();F.s=F.s||[];return F.s[i]==null?70:F.s[i]}
const FQ37=['普通','良','優','極品'],FQC37=['c0','c1','c2','c3'];
/* 收成：肥力 ≥80 +1、季節對 +1、品質 優 +1／極品 +2；肥力 −8（不低於 0，沒有懲罰）；相鄰成熟的不同作物 10% 得雜交種子 */
{const _fh=farmHarvOne37;farmHarvOne37=function(i){const F=farm37(),p=F.p[i];if(!p||plotLeft37(p)>0)return _fh.apply(this,arguments);const c=CROP37[p.c]||CROP37[0];
  const nb=[i-1,i+1].map(j=>F.p[j]).filter(q=>q&&plotLeft37(q)<=0&&q.c!==p.c);
  const n=_fh.apply(this,arguments);if(!n)return n;let ex=0;const sl=soil37(i),sea=CSEA37[p.c]!=null&&CSEA37[p.c]===fSea37();
  if(sl>=80)ex++;if(sea)ex++;const sc=sl/100*.5+(p.w?.2:0)+(sea?.2:0)+Math.min(.18,(p.cr||0)*.06)+Math.random()*.3,q=sc>=.9?3:sc>=.7?2:sc>=.45?1:0;ex+=q===3?2:q===2?1:0;
  if(ex)addItem(p.out,ex);F.s=F.s||[];F.s[i]=Math.max(0,sl-8);F.qc=F.qc||[0,0,0,0];F.qc[q]++;F.lastQ=[c.n,q,n+ex];if(c.hy!=null){F.hy=F.hy||{};F.hy[c.hy]=1;if(Math.random()<.2)addItem(c.seed,1)}
  for(const o of nb){const k=HYB37.findIndex(h=>(h.a===p.c&&h.b===o.c)||(h.b===p.c&&h.a===o.c));if(k>=0&&Math.random()<.1){addItem('HS37'+k,1);F.hyN=(F.hyN||0)+1;toast(`🌟 花粉交錯，得到「${HYB37[k].n}種子」！`)}}
  return n+ex}}
{const _fp=ACT.farmPlant37;ACT.farmPlant37=function(v){const F=farm37(),c=CROP37[F.sel||0],i=+v;if(c&&c.seed){if(!(i>=0&&i<F.n)||F.p[i])return;if((S.items[c.seed]||0)<1){toast(`需要「${ITEMS[c.seed].n}」`);return}
  _fp.apply(this,arguments);if(F.p[i])addItem(c.seed,-1);return}return _fp.apply(this,arguments)}}
ACT.farmComp37=function(v){const F=farm37(),i=+v;if(!(i>=0&&i<F.n))return;if(soil37(i)>=100){toast('這塊田已經很肥沃了');return}
  if((S.items.CMP37||0)>0)addItem('CMP37',-1);else{const ks=['ING01','ING03','ING05','ING06'].filter(k=>(S.items[k]||0)>0);const tot=ks.reduce((s,k)=>s+S.items[k],0);if(tot<5){toast('需要堆肥，或任意基本作物 ×5');return}let n=5;for(const k of ks){const u=Math.min(n,S.items[k]);addItem(k,-u);n-=u;if(!n)break}}
  F.s=F.s||[];F.s[i]=Math.min(100,soil37(i)+40);try{lifeGain6('h',2)}catch(e){}toast(`第 ${i+1} 塊田施了堆肥（肥力 ${F.s[i]}）`);save();drawModal()};
/* ---------- 加工坊：2 格，現實時間 ---------- */
function fwsHas37(r,mul){mul=mul||1;for(const k in r.in){const need=r.in[k]*mul;if(k==='FISH'){if(fwsFish37().reduce((s,x)=>s+S.items[x],0)<need)return false}else if(k==='HYB'){if(fwsHyb37().reduce((s,x)=>s+S.items[x],0)<need)return false}else if((S.items[k]||0)<need)return false}return true}
const fwsFish37=()=>Object.keys(S.items||{}).filter(k=>/^FS\d[1-3]$/.test(k)&&S.items[k]>0),fwsHyb37=()=>Object.keys(S.items||{}).filter(k=>/^HC37\d$/.test(k)&&S.items[k]>0);
function fwsUse37(list,n){for(const k of list){const u=Math.min(n,S.items[k]);addItem(k,-u);n-=u;if(!n)break}}
ACT.fwsStart37=function(v){const r=FRCP37[+v],F=farm37();if(!r)return;F.ws=F.ws||[null,null];const j=F.ws.findIndex(x=>!x);if(j<0){toast('加工坊滿了');return}if(!fwsHas37(r)){toast('材料不足');return}
  for(const k in r.in){if(k==='FISH')fwsUse37(fwsFish37(),r.in[k]);else if(k==='HYB')fwsUse37(fwsHyb37(),r.in[k]);else addItem(k,-r.in[k])}
  const L=(()=>{try{return lifeLv6('h')}catch(e){return 1}})();F.ws[j]={r:+v,t0:Date.now(),ms:Math.round(r.m*60e3*(1-Math.min(40,L-1)/100))};try{lifeGain6('h',3)}catch(e){}toast(`開始製作${r.n}`);save();drawModal()};
ACT.fwsTake37=function(v){const F=farm37(),j=+v,w=(F.ws||[])[j];if(!w||Date.now()<w.t0+w.ms)return;addItem('FP37'+w.r,1);F.ws[j]=null;F.mk=(F.mk||0)+1;try{lifeGain6('h',5)}catch(e){}toast(`${FRCP37[w.r].n}完成！`);save();drawModal()};
/* ---------- 每日訂單：3 張，日期＋角色名雜湊 ---------- */
const FORDP37=['旅店瑪莎','鐵匠鋪學徒','神殿修女','公會莉雅','古董商卡爾','漁夫老湯','雜貨店蜜可','巡邏隊長'];
function ford37(){const day=twDS(),R=prng37(hs37((S.name||'')+'|ord|'+day)),out=[];const pool=['ING01','ING03','ING05','ING06',...FRCP37.map((_,k)=>'FP37'+k),...HYB37.map((_,k)=>'HC37'+k)];
  for(let i=0;i<3;i++){const it={};const n=1+Math.floor(R()*2);for(let j=0;j<n;j++){const k=pool[Math.floor(R()*(i===2?pool.length:12))];it[k]=(it[k]||0)+(/^ING/.test(k)?4+Math.floor(R()*5):1+Math.floor(R()*2))}
    const val=Object.keys(it).reduce((s,k)=>s+(ITEMS[k].sell||10)*it[k],0);out.push({who:FORDP37[Math.floor(R()*FORDP37.length)],it,g:Math.round(val*2.5+100),t:1+i})}return {day,L:out}}
ACT.fordDo37=function(v){const i=+v,O=ford37(),o=O.L[i],F=farm37();if(!o)return;F.odd=F.odd&&F.odd.day===O.day?F.odd:{day:O.day,done:[]};if(F.odd.done.includes(i)){toast('這張訂單已經完成了');return}
  for(const k in o.it)if((S.items[k]||0)<o.it[k]){toast(`還差 ${ITEMS[k].n}`);return}for(const k in o.it)addItem(k,-o.it[k]);S.gold+=o.g;addItem('FTK37',o.t);F.odd.done.push(i);F.od=(F.od||0)+1;try{lifeGain6('h',6)}catch(e){}toast(`${o.who}：謝啦！（${o.g} G、農場徽章 ×${o.t}）`);save();drawModal()};
const FTKS37=[{k:'cmp',n:'堆肥 ×2',c:2},{k:'hs',n:'隨機雜交種子',c:3},{k:'pl',n:'寵物點心 ×2',c:2}];
ACT.ftkBuy37=function(v){const it=FTKS37.find(x=>x.k===v);if(!it)return;if((S.items.FTK37||0)<it.c){toast('農場徽章不足');return}addItem('FTK37',-it.c);let m=it.n;
  if(v==='cmp')addItem('CMP37',2);else if(v==='hs'){const k=Math.floor(Math.random()*HYB37.length);addItem('HS37'+k,1);m=ITEMS['HS37'+k].n}else addItem('PCN37',2);toast(`兌換：${m}`);save();drawModal()};
/* ---------- 畫面 ---------- */
let FRT37='field';ACT.frTab37=function(v){FRT37=String(v);drawModal()};
function plotTile37(p,i,sel){const sl=soil37(i),bg=`linear-gradient(180deg,hsl(30,${30+sl/3}%,${34-sl/8}%),hsl(28,${25+sl/3}%,${24-sl/10}%))`;let ico='',st='空地',btn='';
  if(!p){ico='<span style="opacity:.35">🟫</span>';btn=`<button class="btn sm" data-a="farmPlant37" data-v="${i}" ${S.gold>=cropCost37(sel)&&!(sel.lv&&lifeLv6('h')<sel.lv)&&!(sel.seed&&!(S.items[sel.seed]||0))?'':'disabled'}>種${sel.n}</button>`}
  else{const c=CROP37[p.c]||CROP37[0],L=plotLeft37(p),pr=1-L/p.ms;ico=L<=0?(c.hy!=null?HYB37[c.hy].e:CEMO37[p.c]||'🌾'):pr<.33?'🌱':pr<.66?'🌿':'🪴';st=L>0?`${c.n}・${fmtT37(L)}`:`${c.n}・成熟！`;
    btn=L<=0?`<button class="btn sm pri" data-a="farmHarv37" data-v="${i}">收成</button>`:!p.w&&Date.now()-p.t0>=p.ms/2?`<button class="btn sm" data-a="farmWater37" data-v="${i}">💧 澆水</button>`:''}
  return `<div style="border-radius:10px;padding:6px;background:${bg};text-align:center;min-height:118px;display:flex;flex-direction:column;gap:3px;justify-content:space-between;box-shadow:inset 0 -6px 0 rgba(0,0,0,.18)">
   <small style="opacity:.85">#${i+1} 肥力 ${sl}${p&&p.w?' 💧':''}</small><div style="font-size:34px;line-height:1.1${p&&plotLeft37(p)<=0?';filter:drop-shadow(0 0 6px #ffe680)':''}">${ico}</div><small>${st}</small>${btn}${sl<100?`<button class="btn sm" data-a="farmComp37" data-v="${i}">施肥</button>`:''}</div>`}
{const _mv=MV.farm37;MV.farm37=function(){const o=_mv.apply(this,arguments);try{const F=farm37(),sel=CROP37[F.sel||0],sea=fSea37();
  const tabs=`<div class="tabs">${[['field','農田'],['ws','加工坊'],['ord','訂單'],['dex','雜交圖鑑']].map(([k,n])=>`<button class="${FRT37===k?'on':''}" data-a="frTab37" data-v="${k}">${n}</button>`).join('')}</div>`;
  const head=`<span class="sub">本週季節：<b>${FSEA37[sea]}</b>（${CROP37.map((c,i)=>CSEA37[i]===sea?c.n:'').filter(Boolean).join('、')||'無'}當季，收成 +1）　堆肥 ${S.items.CMP37||0}　農場徽章 ${S.items.FTK37||0}</span>`;
  let body='';
  if(FRT37==='field'){body=`<div class="gsec"><b>作物</b><div class="row wrap">${CROP37.map((c,i)=>c.seed&&!(S.items[c.seed]||0)&&!((F.hy||{})[c.hy])?'':`<button class="btn sm ${i===(F.sel||0)?'pri':''}" data-a="farmSel37" data-v="${i}">${c.hy!=null?HYB37[c.hy].e:CEMO37[i]||''}${c.n}${c.seed?`（種子 ${S.items[c.seed]||0}）`:''}</button>`).join('')}</div>
     <span class="sub">${sel.n}：${cropCost37(sel)} G${sel.seed?`＋${ITEMS[sel.seed].n}`:''}，${fmtT37(cropMs37(sel))}成熟，收成 ${ITEMS[cropOut37(sel)].n}×${sel.k} 起。種植 Lv.${lifeLv6('h')}</span>${head}</div>
     <div class="gsec"><div class="row"><b class="grow">農田（${F.n} 塊）</b>${F.p.filter(p=>p&&plotLeft37(p)<=0).length>1?'<button class="btn sm pri" data-a="farmAll37">全部收成</button>':''}</div>
     <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px">${F.p.map((p,i)=>plotTile37(p,i,sel)).join('')}</div>
     <span class="sub">肥力 80 以上收成 +1；品質（普通／良／優／極品）看肥力、澆水、季節，優 +1、極品 +2。相鄰兩塊不同作物同時成熟時，收成有機會得到雜交種子。${F.lastQ?`　上次：${F.lastQ[0]} <b class="${FQC37[F.lastQ[1]]}">${FQ37[F.lastQ[1]]}</b>×${F.lastQ[2]}`:''}</span>
     ${PLOT37.indexOf(F.n)>=0&&PLOT37.indexOf(F.n)<PLOTC37.length?`<button class="btn" data-a="farmBuy37">擴建一塊田（${PLOTC37[PLOT37.indexOf(F.n)]} G）</button>`:''}</div>`}
  else if(FRT37==='ws'){F.ws=F.ws||[null,null];body=`<div class="gsec"><b>加工坊</b><span class="sub">把作物做成成品，可交訂單或賣錢。同時可做 2 樣，種植等級越高越快。</span>
     <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${F.ws.map((w,j)=>{if(!w)return `<div class="gsec" style="text-align:center"><div style="font-size:30px;opacity:.4">⚙️</div><small class="sub">空著</small></div>`;const r=FRCP37[w.r],L=w.t0+w.ms-Date.now();
       return `<div class="gsec" style="text-align:center"><div style="font-size:30px">${r.e}</div><b>${r.n}</b><div class="bar"><i style="width:${Math.min(100,Math.round((1-Math.max(0,L)/w.ms)*100))}%"></i></div><small>${L>0?fmtT37(L):'完成！'}</small>${L<=0?`<button class="btn sm pri" data-a="fwsTake37" data-v="${j}">取出</button>`:''}</div>`}).join('')}</div>
     <div class="list">${FRCP37.map((r,k)=>`<div class="item"><span class="grow">${r.e} <b>${r.n}</b> <small class="sub">${Object.keys(r.in).map(x=>(x==='FISH'?'普通～稀有的魚':x==='HYB'?'雜交作物':ITEMS[x].n)+'×'+r.in[x]).join('、')}・${r.m} 分・賣 ${r.s} G・持有 ${S.items['FP37'+k]||0}</small></span><button class="btn sm" data-a="fwsStart37" data-v="${k}" ${fwsHas37(r)&&F.ws.some(x=>!x)?'':'disabled'}>製作</button></div>`).join('')}</div></div>`}
  else if(FRT37==='ord'){const O=ford37(),done=F.odd&&F.odd.day===O.day?F.odd.done:[];body=`<div class="gsec"><b>今日訂單</b><span class="sub">每天 3 張，越下面越難、徽章越多。已完成 ${F.od||0} 張。</span><div class="list">${O.L.map((o,i)=>`<div class="item"><span class="grow"><b>${o.who}</b>　<small class="sub">${Object.keys(o.it).map(k=>`${ITEMS[k].n}×${o.it[k]}（有 ${S.items[k]||0}）`).join('、')}・${o.g} G＋徽章 ×${o.t}</small></span>${done.includes(i)?'<small class="sub">✔ 已完成</small>':`<button class="btn sm pri" data-a="fordDo37" data-v="${i}" ${Object.keys(o.it).every(k=>(S.items[k]||0)>=o.it[k])?'':'disabled'}>交貨</button>`}</div>`).join('')}</div></div>
     <div class="gsec"><b>徽章兌換</b><div class="list">${FTKS37.map(t=>`<div class="item"><span class="grow">${t.n}</span><button class="btn sm" data-a="ftkBuy37" data-v="${t.k}" ${(S.items.FTK37||0)>=t.c?'':'disabled'}>${t.c} 徽章</button></div>`).join('')}</div></div>`}
  else{body=`<div class="gsec"><b>雜交圖鑑 ${HYB37.filter((_,k)=>(F.hy||{})[k]).length}／${HYB37.length}</b><span class="sub">把兩種作物種在相鄰的田，同時成熟再收成，就有機會得到雜交種子；雜交作物收成時 20% 會多一顆種子。</span>
     <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:6px">${HYB37.map((h,k)=>{const got=(F.hy||{})[k];return `<div class="gsec" style="text-align:center"><div style="font-size:30px;${got?'':'filter:grayscale(1) brightness(.4)'}">${h.e}</div><b>${got?h.n:'？？？'}</b><small class="sub">${CROP37[h.a].n} × ${CROP37[h.b].n}</small><small class="sub">${got?h.d:'尚未種出'}</small></div>`}).join('')}</div>
     <span class="sub">品質紀錄：${FQ37.map((q,i)=>`${q} ${(F.qc||[])[i]||0}`).join('・')}</span></div>`}
  o.b=o.b.replace(/<div class="gsec"><b>作物<\/b>[\s\S]*$/,tabs+body+`<p class="sub">持有 ${S.gold} G</p>`)}catch(e){}return o}}
