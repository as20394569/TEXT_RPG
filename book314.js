/* ====== 3.1.4 冒險手冊：一頁看完所有系統的進度、今天還能做的事、整體完成度獎勵 ======
   只讀取存檔來顯示；領獎是 ACT（伺服器重播）。 */
const BKRW37=[[10,'金幣 3000',{gold:3000}],[25,'藏寶圖 ×3',{items:{MAP37:3}}],[40,'晶石 ×2',{gem:2}],[60,'金幣 30000',{gold:30000}],[80,'晶石 ×4＋藏寶圖 ×5',{gem:4,items:{MAP37:5}}],[100,'金幣 100000',{gold:100000}]];
/* 顯示用：算完把存檔欄位還原，畫面不會改到存檔（伺服器重播一致） */
const BKK37=['ex37','ck37','gc37','gw37','gr37','vow37','vowT37','farm37','fish37','pbr37','pets36','fx37','cnt37','items'];
function bkPure37(f){const bak={};for(const k of BKK37)bak[k]=S&&Object.prototype.hasOwnProperty.call(S,k)?JSON.stringify(S[k]):undefined;try{return f()}finally{for(const k of BKK37){if(bak[k]===undefined)delete S[k];else if(JSON.stringify(S[k])!==bak[k])S[k]=JSON.parse(bak[k])}}}
function bkRows37(){const t=(f,d)=>{try{return f()}catch(e){return d}};
  return [
   ['📖','主線地區',t(()=>AREAS.slice(0,10).filter(a=>S.cleared&&(S.cleared[String(AREAS.indexOf(a))]||S.cleared[a.id])).length,0),10,'adv'],
   ['⭐','角色等級',Math.min(50,S.lv||1),50,'char'],
   ['🏆','成就',t(()=>ACH.filter(a=>(S.ach||{})[a.id]).length,0),t(()=>ACH.length,1),'ach'],
   ['🐾','收服寵物',t(()=>Object.keys(S.pets36||{}).length,0),t(()=>PETS36.length,1),'pet37'],
   ['🗼','寵物訓練家塔',t(()=>S.ptw37||0,0),t(()=>PTW37,30),'pet37'],
   ['🎣','魚類圖鑑星',t(()=>fStars37(fSt37()),0),180,'fish37'],
   ['🌱','雜交作物',t(()=>HYB37.filter((_,k)=>(farm37().hy||{})[k]).length,0),6,'farm37'],
   ['🏺','考古博物館',t(()=>musN37(),0),60,'dig37'],
   ['🍲','創意料理',t(()=>kitN37(),0),30,'inn'],
   ['🎖','誓約精通星',t(()=>VOWS37.reduce((s,v)=>s+vMast37(v.k),0),0),18,'guild'],
   ['🏅','公會階級',t(()=>grRank37(),0),5,'guild'],
   ['🧭','遠征成功',t(()=>Math.min(50,(S.ex37||{}).n||0),0),50,'quest']]}
const bkPct37=()=>{const R=bkRows37();return Math.floor(R.reduce((s,r)=>s+Math.min(1,r[2]/Math.max(1,r[3])),0)/R.length*100)};
function bkTodo37(){const t=(f,d)=>{try{return f()}catch(e){return d}},L=[];
  t(()=>{const O=kitCus37(),C=kit37(),done=C.cd&&C.cd.day===O.day?C.cd.done.length:0;if(O.L.length&&done<O.L.length)L.push(['🍲',`旅店客人還有 ${O.L.length-done} 位在等`,'inn'])});
  t(()=>{const X=xpSt37(),O=xpList37(),d=X.day===O.day?X.done.length:0,now=xpNow37(),rd=X.run.filter(r=>now>=r.t0+r.ms).length;if(rd)L.push(['🧭',`${rd} 支遠征隊回來了，可以回報`,'quest']);else if(d<4&&X.run.length<EXMAX37&&Object.keys(S.pets36||{}).length)L.push(['🧭',`今天還有 ${4-d} 張遠征單`,'quest'])});
  t(()=>{const O=ford37(),F=farm37(),d=F.odd&&F.odd.day===O.day?F.odd.done.length:0;if(d<O.L.length)L.push(['🌾',`農場訂單還有 ${O.L.length-d} 張`,'farm37'])});
  t(()=>{const L2=gcList37(),G=gcSt37(),c=L2.filter(c=>!G.cl.includes(c.j)&&gcProg37(c)>=c.need).length;if(c)L.push(['📌',`委託板有 ${c} 張可以交付`,'guild'])});
  t(()=>{const p=gwPts37(),G=gwSt37();const c=GWT37.filter((T,i)=>p>=T.p&&!(G.cl&(1<<i))).length;if(c)L.push(['🤝',`每週貢獻有 ${c} 份獎勵可領`,'guild'])});
  t(()=>{const st=vowSt37();if(!st.on)L.push(['📜',`本週誓約「${vowNow37().n}」還沒立誓（可選）`,'guild'])});
  t(()=>{if((S.items.MAP37||0)>0)L.push(['🗺️',`有 ${S.items.MAP37} 張藏寶圖可以挖`,'dig37'])});
  t(()=>{if(S.pbr37&&S.pbr37.egg&&xpNow37()>=S.pbr37.egg.t)L.push(['🥚','寵物蛋可以孵化了','pet37'])});
  return L}
ACT.bkRw37=function(v){const i=+v,R=BKRW37[i];S.bk37=S.bk37||[];if(!R||S.bk37.includes(i)||bkPure37(bkPct37)<R[0])return;S.bk37.push(i);const w=R[2];if(w.gold)S.gold+=w.gold;for(const k in (w.items||{}))addItem(k,w.items[k]);
  for(let j=0;j<(w.gem||0);j++){const id=gmId37(GM37[j%GM37.length][0],Math.min(20,zoneOf(S.lv)+1));addItem(id,1)}toast(`冒險手冊 ${R[0]}%：${R[1]}`);save();drawModal()};
ACT.bkGo37=function(v){const k=String(v);MODAL=null;if(k==='adv'||k==='char'||k==='quest'){TAB=k;if(k==='quest')QTAB='board';render();return}if(k==='ach'){openM('ach');return}ACT.fac(k)};
try{ACH.push({id:'bk_50',cat:'收藏',n:'半本手冊',d:'冒險手冊完成度 50%',c:()=>bkPure37(bkPct37)>=50},{id:'bk_100',cat:'收藏',n:'完美的冒險者',d:'冒險手冊完成度 100%',c:()=>bkPure37(bkPct37)>=100})}catch(e){}
MV.book37=function(){const [R,pct,T]=bkPure37(()=>[bkRows37(),bkPct37(),bkTodo37()]),got=S.bk37||[];const C=2*Math.PI*52;
  const ring=`<div style="display:flex;gap:14px;align-items:center"><svg width="124" height="124" viewBox="0 0 124 124"><circle cx="62" cy="62" r="52" fill="none" stroke="#333" stroke-width="12"/><circle cx="62" cy="62" r="52" fill="none" stroke="url(#bkg37)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C*pct/100} ${C}" transform="rotate(-90 62 62)"/>
    <defs><linearGradient id="bkg37"><stop offset="0" stop-color="#4aa0e0"/><stop offset="1" stop-color="#f0c060"/></linearGradient></defs><text x="62" y="60" text-anchor="middle" fill="#fff" font-size="26" font-weight="bold">${pct}%</text><text x="62" y="80" text-anchor="middle" fill="#aaa" font-size="11">完成度</text></svg>
    <div style="flex:1"><b>${esc(S.name||'')}的冒險手冊</b><br><small class="sub">12 個項目的平均進度。達到門檻可以領獎勵。</small><div class="row wrap" style="margin-top:4px">${BKRW37.map((x,i)=>got.includes(i)?`<span class="tag ok">${x[0]}% ✓</span>`:`<button class="btn sm" data-a="bkRw37" data-v="${i}" ${pct>=x[0]?'':'disabled'}>${x[0]}%：${x[1]}</button>`).join('')}</div></div></div>`;
  const todo=`<div class="gsec"><b>📋 今天可以做的事</b>${T.length?`<div class="list">${T.map(x=>`<div class="item"><span style="font-size:20px;margin-right:6px">${x[0]}</span><span class="grow">${esc(x[1])}</span><button class="btn sm" data-a="bkGo37" data-v="${x[2]}">前往</button></div>`).join('')}</div>`:'<span class="sub">今天的事都做完了，去冒險吧！</span>'}</div>`;
  const grid=`<div class="gsec"><b>📚 各項進度</b><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px">${R.map(r=>{const p=Math.min(1,r[2]/Math.max(1,r[3]));return `<button class="btn" style="text-align:left;padding:6px 8px" data-a="bkGo37" data-v="${r[4]}"><div style="display:flex;justify-content:space-between"><span>${r[0]} <b>${r[1]}</b></span><small>${r[2]}／${r[3]}</small></div>
    <div style="height:6px;border-radius:3px;background:#333;margin-top:4px;overflow:hidden"><div style="height:100%;width:${p*100}%;background:${p>=1?'#5ad16a':'#f0c060'}"></div></div></button>`}).join('')}</div></div>`;
  return {t:'冒險手冊',b:`<div class="gsec">${ring}</div>`+todo+grid}};
{const _vt=vTown;vTown=function(){let h=_vt.apply(this,arguments);try{if(!rule246())return h;const i=h.indexOf('<div class="grid2">');if(i>=0){const [n,pc]=bkPure37(()=>[bkTodo37().length,bkPct37()]);
  h=h.slice(0,i)+`<button class="btn" style="width:100%;display:flex;align-items:center;gap:10px;padding:8px 12px;margin-bottom:8px;text-align:left" data-a="fac" data-v="book37"><span style="font-size:26px">📖</span><span class="grow"><b>冒險手冊</b>　<small class="sub">完成度 ${pc}%</small><br><small class="sub">${n?`今天還有 ${n} 件事可以做`:'今天的事都做完了'}</small></span>${n?`<span class="tag new">${n}</span>`:''}</button>`+h.slice(i)}}catch(e){}return h}}

/* 公會畫面也只讀：週次狀態由 save()（每個動作結束時，兩邊都會跑）建立 */
{const _g=MV.guild;MV.guild=function(){const a=arguments;return bkPure37(()=>_g.apply(this,a))}}
{const _sv=save;save=function(){try{if(S&&rule246()){gcSt37();vRoad37()}}catch(e){}return _sv.apply(this,arguments)}}
