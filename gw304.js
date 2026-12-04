/* ====== 3.0.4 每週公會貢獻（冒險者公會莉雅） ======
   每週累積貢獻點：野外打倒普通 1、精英 3、稀有 5、首領 8；釣到魚 2、收成一格 2、挖到寶箱 5。
   個人達標 100／250／500／1000 點各領一次獎勵；累計有一週達 1000 點得稱號。
   點數全部來自伺服器會重播的遊戲動作（不收客戶端回報）。玩家公會的「本週合計」由伺服器從成員的正式存檔加總，只供顯示；
   公會整體達標發獎需要伺服器把資料注入重播，安全成本高，這版先不做。週次用霧淵的週（abW）。 */
const GWT37=[{p:100,n:'金幣',k:'g1'},{p:250,n:'晶石＋金幣',k:'gm'},{p:500,n:'藏寶圖×2＋強化石×5',k:'mp'},{p:1000,n:'晶石×2＋藏寶圖＋金幣',k:'top'}];
const gwBase37=()=>({f:typeof fishN37==='function'?fishN37():0,h:(S.cnt37||{}).h||0,d:(S.cnt37||{}).d||0});
function gwSt37(){const w=typeof abW==='function'?abW():0;if(!S.gw37||S.gw37.w!==w)S.gw37={w,k:0,b:gwBase37(),cl:0};return S.gw37}
function gwPts37(){const G=gwSt37(),n=gwBase37();return G.k+2*Math.max(0,n.f-G.b.f)+2*Math.max(0,n.h-G.b.h)+5*Math.max(0,n.d-G.b.d)}
{const _sv=save;save=function(){try{if(S&&rule246()){gwSt37();const p=gwPts37();S.gw37.p=p;if(p>=1000)S.gwTop37=1}}catch(e){}return _sv.apply(this,arguments)}}
{const _sp=spoil;spoil=function(){let n=0;try{if(B&&!B.gwDone37&&rule246()&&RUN&&!RUN.tower&&!RUN.trial&&!RUN.dg&&!RUN.coop){const m=MOB36.find(y=>y.id===B.id);n=m?({N:1,E:3,S:5,B:8}[m.k]||1):0;if(B.kind==='boss'&&AREAS.some(a=>a.boss===B.id))n=8}}catch(e){}
  const r=_sp.apply(this,arguments);try{if(n&&B&&!B.gwDone37){B.gwDone37=1;gwSt37().k+=n}}catch(e){}return r}}
ACT.gwClaim37=function(v){const i=+v,T=GWT37[i];if(!T)return;const G=gwSt37();if(G.cl&(1<<i)){toast('本週已領取');return}if(gwPts37()<T.p){toast('貢獻點不足');return}
  const z=zoneOf(S.lv),gem=()=>{const id=gmId37(GM37[Math.floor(Math.random()*GM37.length)][0],Math.min(20,z+1));addItem(id,1);return ITEMS[id].n};let m=[];
  if(T.k==='g1'){const g=400*(z+1);S.gold+=g;m.push(g+' G')}
  else if(T.k==='gm'){const g=600*(z+1);S.gold+=g;m.push(g+' G',gem())}
  else if(T.k==='mp'){addItem('MAP37',2);const id=matId(z,5);addItem(id,5);m.push('藏寶圖×2',ITEMS[id].n+'×5')}
  else{const g=1000*(z+1);S.gold+=g;addItem('MAP37',1);m.push(g+' G','藏寶圖',gem(),gem())}
  G.cl|=1<<i;toast('每週貢獻：'+m.join('、'));save();drawModal()};
{const _g=MV.guild;MV.guild=function(){const o=_g.apply(this,arguments);try{if(!rule246())return o;const G=gwSt37(),p=gwPts37();
  let gd='';try{const X=typeof ONL!=='undefined'&&ONL.gd&&ONL.gd.guild;if(X&&X.gw!=null)gd=`<span class="sub">你的公會「${esc(X.name)}」本週合計 <b>${X.gw}</b> 點（${(X.members||[]).length} 人）</span>`}catch(e){}
  o.b+=`<div class="gsec"><b>🤝 每週貢獻</b><span class="sub">本週貢獻 <b>${p}</b> 點。野外打倒普通 1、精英 3、稀有 5、首領 8；釣到魚 2、收成一格 2、挖到寶箱 5。每週一重算。</span>${gd}
   ${GWT37.map((T,i)=>{const got=G.cl&(1<<i);return `<div class="row"><span class="grow">${T.p} 點：${T.n}</span>${got?'<small class="sub">已領取</small>':`<button class="btn sm${p>=T.p?' pri':''}" data-a="gwClaim37" data-v="${i}" ${p>=T.p?'':'disabled'}>領取</button>`}</div>`}).join('')}</div>`}catch(e){console.error(e)}return o}}
try{ACH.push({id:'gw_1000',cat:'挑戰',n:'公會中堅',d:'同一週的每週貢獻達到 1000 點',c:()=>!!S.gwTop37})}catch(e){}
