/* ====== 3.0.3 小遊戲：挖寶（古董商卡爾） ======
   藏寶圖：野外精英 10%、稀有魔物 30%、霧化精英再 +20%、區域主線首領 50% 掉落；每日委託也會給。
   玩法：選一個去過的地區 → 5×5 的地，藏著 1 個寶箱、6 個陷阱。有 5 把鏟子；
   挖到空地會顯示離寶藏多遠（很近 1 步／近 2 步／遠 3～4 步／很遠，上下左右步數），挖到陷阱多損失 1 把鏟子。找到寶箱就開箱；鏟子用完只剩一點安慰獎。
   寶箱：金幣、晶石、強化石，機率出稀有以上裝備，25% 出該地區的「古代遺物」（5 種收集，集齊領獎）。
   全部結果由紀錄的動作與種子亂數決定，伺服器重播一致。 */
const DIG37={w:5,h:5,traps:6,sh:5};
const digBand37=d=>d<=1?1:d<=2?2:d<=4?3:4,BANDN37=['','很近','近','遠','很遠'];
const RELIC37=[['晨風石斧','古代牧笛','風車齒輪','褪色的旗幟','野獸王的牙'],['精靈木雕','發光的種子','石環碎片','騎士團靴釘','樹王年輪'],['矮人錘頭','礦工名牌','古老壁畫片','霧晶原石','巨蟲鱗片'],['遠征隊營旗','冰封懷錶','雪巫面具','神殿鐘舌','霜龍鱗'],['氣候齒輪','黑騎士徽','舊肖像框','引擎核心片','澤諾斯的筆記頁'],
 ['王國運糧單','驛站鈴鐺','空墓碑拓本','灰冠十字','機兵照片'],['抄寫員羽毛筆','封存蠟印','名冊夾頁','時之懷錶','守門人斷筆'],['守燈人提燈','龍鱗路標','骨龍指節','雷鳥羽毛','巨龍的鱗'],['工人名牌','鑽頭碎片','三百年前的錢幣','魔眼結晶','灰白晶石'],['禁衛隊佩劍','誓約盔甲片','碎晶神殿鞋','灰冠王冠','門縫的藍光']];
const relicId37=(a,i)=>'RL'+a+(i+1);
(function(){try{ITEMS.MAP37={n:'藏寶圖',d:'標著寶藏位置的舊地圖。到古董商卡爾那裡挖寶',sell:20,mat:1,v6:1};
  RELIC37.forEach((L,a)=>L.forEach((n,i)=>{ITEMS[relicId37(a,i)]={n,d:`古代遺物（${AREAS[a]?AREAS[a].n:''}）。可收藏、可賣`,sell:150*(a+1),mat:1,v6:1,relic37:{a,i}}}))}catch(e){console.error(e)}})();
function digOpen37(a){return a===0||!!(S&&S.cleared&&S.cleared[a-1])}
function digNew37(a){const n=DIG37.w*DIG37.h,cells=[...Array(n).keys()];for(let i=n-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[cells[i],cells[j]]=[cells[j],cells[i]]}
  return {a,t:cells[0],tr:cells.slice(1,1+DIG37.traps),dug:{},sh:DIG37.sh,done:0}}
const digDist37=(x,y)=>Math.abs(x%DIG37.w-y%DIG37.w)+Math.abs(Math.floor(x/DIG37.w)-Math.floor(y/DIG37.w));
function digChest37(a){const out=[],z=a,g=Math.round((150+Math.random()*150)*(a+1));S.gold+=g;out.push(g+' G');
  const st=matId(z,5),ns=1+Math.floor(Math.random()*3);addItem(st,ns);out.push(ITEMS[st].n+'×'+ns);
  if(Math.random()<.6){const id=gmId37(GM37[Math.floor(Math.random()*GM37.length)][0],Math.min(20,z+1));addItem(id,1);out.push(ITEMS[id].n)}
  if(Math.random()<.2){const T=gTier6(Math.min(S.lv,ZN6[a]?ZN6[a].hi:S.lv)),ks=DROP_EQK.filter(k=>{try{return eqGenOk6(k,T)}catch(e){return true}}),k=ks[Math.floor(Math.random()*ks.length)]||'SWORD',r=Math.random()<.15?3:2;GCTX37='E';let gg;try{gg=genGear(k,T,r)}finally{GCTX37=null}bagAdd(gg);out.push(RAR[gg.r].n+' '+gearName(gg))}
  if(Math.random()<.25){const own=RELIC37[a].map((_,i)=>relicId37(a,i)),miss=own.filter(id=>!((S.relic37||{})[id])),pool=miss.length?miss:own,id=pool[Math.floor(Math.random()*pool.length)];addItem(id,1);S.relic37=S.relic37||{};S.relic37[id]=1;out.push('古代遺物「'+ITEMS[id].n+'」')}
  return out}
ACT.digStart37=function(v){const a=+v;if(S.dig37||!digOpen37(a)||!(a>=0&&a<10))return;if((S.items.MAP37||0)<1){toast('沒有藏寶圖');return}addItem('MAP37',-1);S.dig37=digNew37(a);save();drawModal()};
ACT.dig37=function(v){const D=S.dig37,i=+v;if(!D||D.done||!(i>=0&&i<DIG37.w*DIG37.h)||D.dug[i]!=null)return;D.sh--;
  if(i===D.t){D.dug[i]='T';D.done=1;D.res=digChest37(D.a);try{lifeTick37('dig','digw')}catch(e){}try{SFX.buff()}catch(e){}toast('挖到寶箱了！')}
  else if(D.tr.includes(i)){D.dug[i]='X';D.sh--;toast('陷阱！多損失 1 把鏟子')}
  else D.dug[i]=digBand37(digDist37(i,D.t));
  if(!D.done&&D.sh<=0){D.done=2;const g=30*(D.a+1);S.gold+=g;D.res=[g+' G（安慰獎）'];try{lifeTick37('dig','digw')}catch(e){}toast('鏟子用完了……')}save();drawModal()};
ACT.digEnd37=function(){if(!S.dig37||!S.dig37.done)return;S.dig37=null;drawModal()};
ACT.relicRw37=function(v){const a=+v,R=S.relic37||{};S.relicRw37=S.relicRw37||{};if(S.relicRw37[a]||!RELIC37[a]||!RELIC37[a].every((_,i)=>R[relicId37(a,i)]))return;S.relicRw37[a]=1;const g=1000*(a+1);S.gold+=g;addItem('MS37',10+5*a);toast(`遺物收集獎勵：${g} G、霧晶碎片×${10+5*a}`);save();drawModal()};
MV.dig37=function(){const D=S.dig37,R=S.relic37||{},own=S.items.MAP37||0;let b=npcSay('npc_karl','古董商卡爾',D?'挖開的地會告訴你離寶藏多遠：很近（1 步）、近（2 步）、遠（3～4 步）、很遠。小心陷阱！':'有藏寶圖嗎？挖到的東西，我都收。');
  if(D){const cell=i=>{const v=D.dug[i];if(v==null&&D.done&&i===D.t)return `<div style="aspect-ratio:1;display:flex;align-items:center;justify-content:center;border-radius:8px;border:1px dashed #f0c060;opacity:.55;font-size:18px">💰</div>`;if(v==null)return `<button class="btn" style="aspect-ratio:1;padding:0;font-size:18px" data-a="dig37" data-v="${i}" ${D.done?'disabled':''}>·</button>`;
      const t=v==='T'?'💰':v==='X'?'💥':BANDN37[v],c=v==='T'?'#f0c060':v==='X'?'#ff6b5b':v<=1?'#ff7a5b':v<=2?'#f0c060':v<=3?'#7fb0d0':'#6a7a8a';return `<div style="aspect-ratio:1;display:flex;align-items:center;justify-content:center;border-radius:8px;background:rgba(255,255,255,.06);font-size:${v==='T'||v==='X'?18:13}px;font-weight:700;color:${c}">${t}</div>`};
    b+=`<div class="gsec"><b>${AREAS[D.a].n}的藏寶地</b><span class="sub">剩下鏟子 ${Math.max(0,D.sh)} 把</span><div style="display:grid;grid-template-columns:repeat(${DIG37.w},1fr);gap:6px;margin:8px 0">${[...Array(DIG37.w*DIG37.h).keys()].map(cell).join('')}</div>
      ${D.done?`<p><b>${D.done===1?'寶箱裡有：':'沒找到寶藏。'}</b>${(D.res||[]).join('、')}</p><button class="btn pri" data-a="digEnd37">收好東西</button>`:''}</div>`}
  else{b+=`<div class="gsec"><b>挖寶</b><span class="sub">藏寶圖 ${own} 張。野外精英、稀有魔物、霧化精英、主線首領會掉；每日委託也會給。選一個去過的地區開挖：</span><div class="row wrap">${AREAS.slice(0,10).map((A,i)=>digOpen37(i)?`<button class="btn sm" data-a="digStart37" data-v="${i}" ${own?'':'disabled'}>${A.n}</button>`:'').join('')}</div></div>
    <div class="gsec"><b>古代遺物</b>${RELIC37.map((L,a)=>digOpen37(a)?`<div class="row"><span class="grow">${AREAS[a].n}　<small class="sub">${L.map((n,i)=>R[relicId37(a,i)]?n:'？？？').join('・')}</small></span>${(S.relicRw37||{})[a]?'<span class="tag ok">已領</span>':L.every((_,i)=>R[relicId37(a,i)])?`<button class="btn sm pri" data-a="relicRw37" data-v="${a}">領獎</button>`:''}</div>`:'').join('')}</div>`}
  return {t:'古董商',b}};
{const _vt=vTown;vTown=function(){let h=_vt.apply(this,arguments);try{const i=h.indexOf('<div class="grid2">'),j=i>=0?h.indexOf('</button></div>',i):-1;if(j>=0){const k=j+9;h=h.slice(0,k)+`<button class="fac" data-a="fac" data-v="dig37"><div class="pt">${art('npc_karl','卡爾','r34','mini')}</div><div><b>古董商${S.dig37?' <span class="tag new">!</span>':''}</b><span>挖寶・古代遺物</span></div></button>`+h.slice(k)}}catch(e){}return h}}
/* 藏寶圖掉落 */
{const _sp=spoil;spoil=function(){let p=0;try{if(B&&!B.mapDone37&&rule246()){const m=MOB36.find(y=>y.id===B.id);if(m)p=({E:.1,S:.3,B:0}[m.k]||0);if(B.mist37)p+=.2;if(B.kind==='boss'&&AREAS.some(a=>a.boss===B.id))p=.5}}catch(e){}const r=_sp.apply(this,arguments);try{if(p>0&&B&&!B.mapDone37){B.mapDone37=1;if(Math.random()<p){addItem('MAP37',1);blog('🗺 掉落藏寶圖')}}}catch(e){}return r}}
/* 每日／每週 */
try{DAILY.push({k:'dig',c:1,n:'挖寶 1 次',rw:{gold:500,items:{MAP37:1}}});WEEKLY.push({k:'digw',c:7,n:'挖寶 7 次',rw:{gold:4000,items:{MAP37:3}}})}catch(e){}
{const _cd=checkDaily;checkDaily=function(){const r=_cd.apply(this,arguments);try{if(S.daily&&S.daily.dig==null)S.daily.dig=0}catch(e){}return r}}

/* ====== 3.0.3 生活與事件成就（長線目標；有獎勵的給金幣／道具，沒有獎勵的是稱號） ====== */
{const _fh=farmHarvOne37;farmHarvOne37=function(i){const n=_fh.apply(this,arguments);if(n){S.cnt37=S.cnt37||{};S.cnt37.h=(S.cnt37.h||0)+1}return n}}
{const _dg=ACT.dig37;ACT.dig37=function(v){const D=S.dig37,was=D&&D.done;const r=_dg.apply(this,arguments);try{if(S.dig37&&!was&&S.dig37.done===1){S.cnt37=S.cnt37||{};S.cnt37.d=(S.cnt37.d||0)+1}}catch(e){}return r}}
{const _up=ACT.up37;ACT.up37=function(u){const g=gearBy(+u),L=g&&g.lv;const r=_up.apply(this,arguments);try{if(g&&g.lv>L){S.cnt37=S.cnt37||{};S.cnt37.u=(S.cnt37.u||0)+1}}catch(e){}return r}}
const c37=k=>(S.cnt37||{})[k]||0,fishN37=()=>Object.values((S.fish37||{}).c||{}).reduce((t,x)=>t+(x.n||0),0),fishSet37=()=>Object.keys((S.fish37||{}).rw||{}).length,relicSet37=()=>Object.keys(S.relicRw37||{}).length,lifeAll37=L=>LIFE6.every(x=>lifeLv6(x[0])>=L);
try{ACH.push(
 {id:'lf_fish1',cat:'生活',n:'第一條魚',d:'在湖畔釣到第一條魚',rw:{items:{BAIT37:5}},c:()=>fishN37()>=1},
 {id:'lf_fish100',cat:'生活',n:'釣魚好手',d:'累計釣到 100 條魚',rw:{gold:2000},c:()=>fishN37()>=100},
 {id:'lf_fish500',cat:'生活',n:'湖畔常客',d:'累計釣到 500 條魚',rw:{gold:8000,items:{BAIT37:50}},c:()=>fishN37()>=500},
 {id:'lf_fishL',cat:'生活',n:'傳說釣手',d:'釣到任何一條傳說的魚',c:()=>FW37.some((_,a)=>((S.fish37||{}).c||{})[fishId37(a,4)])},
 {id:'lf_fishW',cat:'收集',n:'水域大師',d:'集齊一片水域的 5 種魚並領獎',rw:{gold:1000},c:()=>fishSet37()>=1},
 {id:'lf_fishW5',cat:'收集',n:'五湖釣客',d:'集齊 5 片水域的魚',c:()=>fishSet37()>=5},
 {id:'lf_farm1',cat:'生活',n:'第一次收成',d:'在農田收成一次',rw:{items:{ING05:3}},c:()=>c37('h')>=1},
 {id:'lf_farm100',cat:'生活',n:'勤勞的農夫',d:'累計收成 100 次',rw:{gold:3000},c:()=>c37('h')>=100},
 {id:'lf_farm8',cat:'生活',n:'大地主',d:'農田擴建到 8 塊',c:()=>((S.farm37||{}).n||0)>=8},
 {id:'lf_dig1',cat:'生活',n:'第一個寶箱',d:'挖寶找到第一個寶箱',rw:{items:{MAP37:1}},c:()=>c37('d')>=1},
 {id:'lf_dig50',cat:'生活',n:'尋寶獵人',d:'累計找到 50 個寶箱',rw:{gold:5000,items:{MAP37:3}},c:()=>c37('d')>=50},
 {id:'lf_relic1',cat:'收集',n:'遺物收藏家',d:'集齊一個地區的古代遺物並領獎',rw:{gold:1500},c:()=>relicSet37()>=1},
 {id:'lf_relic5',cat:'收集',n:'考古學者',d:'集齊 5 個地區的古代遺物',c:()=>relicSet37()>=5},
 {id:'ev_mist1',cat:'討伐',n:'破霧初陣',d:'打倒第一隻霧化精英',rw:{items:{MS37:5}},c:()=>((S.rift37||{}).n||0)>=1},
 {id:'ev_mist100',cat:'討伐',n:'霧之獵人',d:'累計打倒 100 隻霧化精英',rw:{gold:6000,items:{MS37:40}},c:()=>((S.rift37||{}).n||0)>=100},
 {id:'ev_mist5',cat:'裝備',n:'霧紋行者',d:'同時穿著 5 件霧紋裝備',c:()=>mistN37()>=5},
 {id:'gr_up1',cat:'裝備',n:'舊愛新歡',d:'第一次升階裝備',rw:{gold:500},c:()=>c37('u')>=1},
 {id:'gr_up30',cat:'裝備',n:'百鍊',d:'累計升階 30 次',rw:{gold:5000},c:()=>c37('u')>=30},
 {id:'lf_lv20',cat:'生活',n:'生活達人',d:'任一生活職業達到 Lv.20',rw:{gold:2000},c:()=>LIFE6.some(x=>lifeLv6(x[0])>=20)},
 {id:'lf_lv30all',cat:'生活',n:'晨星鎮萬事通',d:'所有生活職業都達到 Lv.30',c:()=>lifeAll37(30)}
)}catch(e){console.error(e)}

/* ====== 3.0.4 新手引導：第一次打開湖畔、農田、古董商時，NPC 用三句話說明玩法 ====== */
const INTRO37={fish37:[['老湯','第一次釣魚嗎？先買魚餌，選一片水域，按「拋竿」。'],['老湯','上鉤以後看兩條線：魚的體力、釣線的張力。收線會削減體力，但張力會上升。'],['老湯','魚在拚命掙扎的時候別硬拉，先放線，等牠安靜再收。釣齊 5 種魚還有獎勵喔。']],
 farm37:[['貝絲','選一種作物，在空地按「種」，付種子錢就好。'],['貝絲','作物會跟著現實時間長大，長到一半回來澆一次水，收成會多一個。'],['貝絲','收成的菜和草藥，可以拿去瑪莎那裡做料理，或給蜜可製藥。']],
 dig37:[['古董商卡爾','藏寶圖從精英、稀有魔物、霧化精英和首領身上掉。拿到了就來找我。'],['古董商卡爾','地底下藏著一個寶箱和幾個陷阱。挖開的地會告訴你離寶藏多遠：很近、近、遠、很遠。'],['古董商卡爾','鏟子只有 5 把，先挖中間，再往「很近」的方向推理。']]};
{const _fac=ACT.fac;ACT.fac=function(v){try{if(INTRO37[v]&&S&&!(S.intro37||{})[v]&&!STORY){S.intro37=S.intro37||{};S.intro37[v]=1;save();play(INTRO37[v],'town_bg',{fish37:'湖畔',farm37:'農田',dig37:'古董商'}[v],()=>{_fac.call(this,v)});return}}catch(e){}return _fac.apply(this,arguments)}}
