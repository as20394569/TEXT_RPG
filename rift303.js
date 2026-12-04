/* ====== 3.0.3 霧之裂隙（野外事件）＋霧晶兌換 ======
   每個整點，每個大地區會有一個區域出現「霧之裂隙」：那裡的精英被霧化（名字前加「霧化・」，HP ×1.6、攻擊 ×1.3），
   打倒後掉落霧晶碎片 3～5 個，30% 再掉一顆晶石。裂隙位置用伺服器時間的整點與地區計算，重播一致；精英欄位與重生時間不變（伺服器野外狀態不需要改）。
   霧晶碎片在星象台（占星師）兌換：霧紋裝備（稀有以上、必帶小效果，穿越多件對霧化魔物傷害越高）、晶石、強化石。
   霧紋：每件對霧化魔物傷害 +4%（最多 5 件 +20%）。 */
const RIFT37={hp:1.2,atk:1.0,sh:[3,5],gem:.3};
function riftLoc37(a,t){const h=Math.floor((t==null?Date.now():t)/3600e3);let x=(Math.imul(h|0,-1640531535)+Math.imul(a+1,40503))>>>0;x^=x>>>13;x=Math.imul(x,1274126177)>>>0;return ((x^(x>>>16))>>>0)%5}
function riftSlot37(a,j,t){if(riftLoc37(a,t)!==j)return -1;const P=mapSlots6(a,j)||[];const X=P.find(x=>x.k==='E');return X?X.s:-1}
function riftLeft37(){const t=Date.now();return 3600e3-t%3600e3}
(function(){try{ITEMS.MS37={n:'霧晶碎片',d:'霧化魔物身上掉落的碎晶。在星象台兌換霧紋裝備、晶石',sell:5,mat:1,v6:1}}catch(e){console.error(e)}})();
{const _mf=ACT.mapFight6;ACT.mapFight6=function(v){const had=!!B;const r=_mf.apply(this,arguments);try{if(B&&!had&&!B.mist37&&rule246()){const [a,l,sl]=String(v||'').split('|').map(Number);if(riftSlot37(a,l)===sl){B.mist37=1;B.max=B.hp=Math.round(B.max*RIFT37.hp);B.atk=Math.round(B.atk*RIFT37.atk);B.mag=Math.round(B.mag*RIFT37.atk);B.name='霧化・'+(B.name||B.m.n);try{blog('🌀 霧之裂隙：這隻精英被霧化了！')}catch(e){}}}}catch(e){}return r}}
{const _sp=spoil;spoil=function(){const mist=!!(B&&B.mist37&&!B.mistDone37);const r=_sp.apply(this,arguments);try{if(mist){B.mistDone37=1;const n=RIFT37.sh[0]+Math.floor(Math.random()*(RIFT37.sh[1]-RIFT37.sh[0]+1));addItem('MS37',n);blog(`🌀 獲得霧晶碎片×${n}`);try{RUN&&RUN.loot&&RUN.loot.items.push('霧晶碎片×'+n)}catch(e){}
  if(Math.random()<RIFT37.gem){const z=RUN?RUN.area:zoneOf(S.lv),t=GM37[Math.floor(Math.random()*GM37.length)][0],id=gmId37(t,Math.min(20,z+1));addItem(id,1);blog(`◆ 掉落晶石 ${ITEMS[id].n}`)}
  S.rift37=S.rift37||{n:0};S.rift37.n++}}catch(e){}return r}}
/* 霧紋：對霧化魔物傷害 */
const mistN37=()=>{try{return Math.min(5,Object.values(S.eq).filter(u=>{const g=gearBy(u);return g&&g.mist37}).length)}catch(e){return 0}};
{const _hf=hitFoe;hitFoe=function(stat,pow,o){try{if(B&&B.mist37){const n=mistN37();if(n)pow=pow*(1+.04*n)}}catch(e){}return _hf.call(this,stat,pow,o)}}
/* 地圖：裂隙所在區域的精英加上提示 */
{const _g=grp6;grp6=function(slots,F,age,a,j){let h=_g.apply(this,arguments);try{if(riftLoc37(a)===j&&riftSlot37(a,j)>=0)h=`<div class="item" style="border:1px solid #9b6bff"><span class="grow"><b style="color:#c9a6ff">🌀 霧之裂隙</b><span class="sub">這裡的精英被霧化了：更強，打倒掉落霧晶碎片（還剩 ${Math.ceil(riftLeft37()/60e3)} 分鐘）</span></span></div>`+h}catch(e){}return h}}
/* 星象台：裂隙情報＋霧晶兌換 */
const MSHOP37=[{k:'w',n:'霧紋武器',c:40},{k:'a',n:'霧紋防具',c:25},{k:'j',n:'霧紋飾品',c:30},{k:'g',n:'晶石（隨機種類）',c:8},{k:'s',n:'強化石×3',c:5}];
function mistGear37(kind){const J=jobEq(),T=gTier6(S.lv);let k;if(kind==='w')k=TYK[J.main];else if(kind==='a')k=['H_','B_','F_'][Math.floor(Math.random()*3)]+ARMK[J.armor];else k=Math.random()<.5?'NECK':'RING';
  const x=Math.random(),r=x<.05?4:x<.40?3:2;GCTX37='E';let g;try{g=genGear(k,T,r)}finally{GCTX37=null}g.mist37=1;g.bind=1;if(!g.fx37){for(let i=0;i<40&&!g.fx37;i++)g.fx37=rollFx37(k,T)}bagAdd(g);return g}
ACT.mistBuy37=function(v){const it=MSHOP37.find(x=>x.k===v);if(!it)return;if((S.items.MS37||0)<it.c){toast('霧晶碎片不足');return}addItem('MS37',-it.c);let msg;
  if(it.k==='g'){const z=zoneOf(S.lv),id=gmId37(GM37[Math.floor(Math.random()*GM37.length)][0],Math.min(20,z+1));addItem(id,1);msg=ITEMS[id].n}
  else if(it.k==='s'){const id=matId(zoneOf(S.lv),5);addItem(id,3);msg=ITEMS[id].n+'×3'}
  else{const g=mistGear37(it.k);msg=`${RAR[g.r].n} ${gearName(g)}`}
  toast('兌換：'+msg);save();drawModal()};
{const _al=MV.altar;MV.altar=function(){const o=_al.apply(this,arguments);try{const own=S.items.MS37||0,open=AREAS.slice(0,10).map((A,i)=>({A,i})).filter(({i})=>i===0||(S.cleared&&S.cleared[i-1]));
  const info=open.map(({A,i})=>{const j=riftLoc37(i),L=(typeof AREA36!=='undefined'&&AREA36.find(x=>x.r===i&&x.a===j))||{};return `<span class="sub">${A.n}：<b>${L.n||('區域 '+(j+1))}</b></span>`}).join('');
  const sec=`<div class="gsec"><b>🌀 霧之裂隙</b><span class="sub">每個整點換位置（還剩 ${Math.ceil(riftLeft37()/60e3)} 分鐘）。裂隙裡的精英被霧化，打倒掉霧晶碎片。</span>${info}</div>
   <div class="gsec"><b>霧晶兌換</b><span class="sub">持有霧晶碎片 ${own} 個。霧紋裝備：稀有以上、必帶小效果，每件對霧化魔物傷害 +4%（最多 5 件）。</span>${MSHOP37.map(x=>`<div class="row"><span class="grow">${x.n}　<small class="sub">${x.c} 碎片</small></span><button class="btn sm" data-a="mistBuy37" data-v="${x.k}" ${own>=x.c?'':'disabled'}>兌換</button></div>`).join('')}</div>`;const i=o.b.indexOf('<div class="gsec npcstory">');o.b=i>=0?o.b.slice(0,i)+sec+o.b.slice(i):o.b+sec}catch(e){console.error(e)}return o}}   /* 放在人物故事、返回城鎮之前 */
/* 裝備資訊：霧紋說明 */
{const _ei=eqInfo6;eqInfo6=function(g){let h=_ei.apply(this,arguments);try{if(g&&g.mist37&&typeof h==='string')h+=`<p class="sub" style="color:#c9a6ff">霧紋：穿戴時對霧化魔物傷害 +4%（最多 5 件）</p>`}catch(e){}return h}}
