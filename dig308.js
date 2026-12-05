/* ====== 3.0.8 挖寶探勘：考古工具、往下挖（3 層遺跡）、石碑線索、10 件傳說遺物、考古博物館、挖寶畫面 ======
   原則：工具只會讓挖寶更容易；第 1 層規則與舊版相同。隨機只在 ACT 內（伺服器重播一致）。 */
const DTOOL37=[{k:'s',n:'鏟子',fx:t=>`每張地圖多 ${t} 把鏟子`},{k:'d',n:'探測器',fx:t=>t?`開挖時標出 ${t} 個離寶箱 2 步內的位置`:'沒有'},{k:'g',n:'護手',fx:t=>t?`每層前 ${t} 個陷阱不多扣鏟子`:'沒有'}];
const DTN37=['','銅','鐵','秘銀','星鋼'];
const dToolCost37=t=>({g:800*(t+1)*(t+1),rl:2+t});
const LGRL37=['風之王冠','世界樹的種子','矮人王的鐵砧','永凍之心','黑霧水晶球','初代國王印璽','禁書之鑰','龍王逆鱗','深淵之眼','第七英雄的誓約劍'];
const RLE37=['🪓','🪈','⚙️','🚩','🦷','🪵','🌰','💍','🥾','🌳','🔨','📛','🖼️','💎','🐛','🏳️','⌚','🎭','🔔','🐉','⚙️','🛡️','🖼️','🔩','📜','📄','🔔','🪦','✝️','📷','🪶','🕯️','📒','⏱️','✒️','🏮','🪧','🦴','🪶','🐲','📛','🔩','🪙','👁️','🔮','🗡️','🛡️','👟','👑','🚪'];
const LGE37=['👑','🌱','⚒️','❄️','🔮','🏵️','🗝️','🐉','👁️','⚔️'];
const MUSRW37=[[10,'金幣 5000',{gold:5000}],[25,'藏寶圖 ×5',{items:{MAP37:5}}],[40,'晶石 ×3',{gem:3}],[50,'金幣 30000',{gold:30000}],[60,'稱號「考古學家」',{gold:10000}]];
(function(){try{LGRL37.forEach((n,a)=>{ITEMS['LG37'+a]={n,d:`傳說遺物（${AREAS[a]?AREAS[a].n:''}）：只在遺跡第 3 層出現。放進博物館最顯眼的位置`,sell:3000*(a+1),mat:1,v6:1}});
 ACH.push({id:'dg_lg1',cat:'生活',n:'傳說的發現',d:'挖到一件傳說遺物',rw:{items:{MAP37:3}},c:()=>LGRL37.some((_,a)=>(S.relic37||{})['LG37'+a])},
  {id:'dg_deep',cat:'生活',n:'深入遺跡',d:'挖到遺跡第 3 層',c:()=>(S.dig37d||0)>=3},
  {id:'dg_mus60',cat:'生活',n:'考古學家',d:'博物館收藏 60 件（50 件遺物＋10 件傳說遺物）',c:()=>musN37()>=60})}catch(e){}})();
function dTools37(){S.dtool37=S.dtool37||{s:0,d:0,g:0};return S.dtool37}
function musN37(){const R=S.relic37||{};let n=0;for(let a=0;a<10;a++){for(let i=0;i<5;i++)if(R[relicId37(a,i)])n++;if(R['LG37'+a])n++}return n}
/* 新地圖：第 1 層照舊，再放 1 塊石碑；工具加鏟子、探測器標記 */
{const _dn=digNew37;digNew37=function(a,layer){const D=_dn.apply(this,arguments);try{const T=dTools37(),L=layer||1;D.L=L;D.sh+=T.s;D.gl=T.g;
  if(L>1){const n=DIG37.w*DIG37.h;const extra=[];for(let i=0;i<n&&extra.length<L+1;i++){const c=Math.floor(Math.random()*n);if(c!==D.t&&!D.tr.includes(c)&&!extra.includes(c))extra.push(c)}D.tr=D.tr.concat(extra)}
  const free=[...Array(DIG37.w*DIG37.h).keys()].filter(c=>c!==D.t&&!D.tr.includes(c));D.rn=free[Math.floor(Math.random()*free.length)];
  D.hint=[];const near=free.filter(c=>c!==D.rn&&digDist37(c,D.t)<=2);for(let k=0;k<T.d&&near.length;k++)D.hint.push(near.splice(Math.floor(Math.random()*near.length),1)[0])}catch(e){}return D}}
/* 挖：石碑告訴你寶箱在哪一列或哪一行；護手擋陷阱；第 2、3 層寶箱更多 */
{const _dg=ACT.dig37;ACT.dig37=function(v){const D=S.dig37,i=+v;if(!D||D.done||!(i>=0&&i<DIG37.w*DIG37.h)||D.dug[i]!=null)return _dg.apply(this,arguments);
  if(i===D.rn){D.sh--;const row=Math.random()<.5;D.dug[i]=row?'R':'C';D.rnT=row?`石碑：寶藏在第 ${Math.floor(D.t/DIG37.w)+1} 列（橫排）`:`石碑：寶藏在第 ${D.t%DIG37.w+1} 行（直排）`;toast(D.rnT);
    if(D.sh<=0){D.done=2;const g=30*(D.a+1);S.gold+=g;D.res=[g+' G（安慰獎）'];try{lifeTick37('dig','digw')}catch(e){}}save();drawModal();return}
  if(D.tr.includes(i)&&(D.gl||0)>0){D.gl--;D.sh++;const r=_dg.apply(this,arguments);try{toast('護手擋下了陷阱！')}catch(e){}return r}
  return _dg.apply(this,arguments)}}
{const _dc=digChest37;digChest37=function(a){const D=S.dig37,L=(D&&D.L)||1;const out=_dc.apply(this,arguments);try{if(L>1){const g=Math.round((150+Math.random()*150)*(a+1)*(L===2?.8:1.6));S.gold+=g;out.push(g+' G（深層）');
   const own=RELIC37[a].map((_,i)=>relicId37(a,i)),miss=own.filter(id=>!((S.relic37||{})[id]));if(Math.random()<(L===2?.35:.6)){const pool=miss.length?miss:own,id=pool[Math.floor(Math.random()*pool.length)];addItem(id,1);S.relic37=S.relic37||{};S.relic37[id]=1;out.push('古代遺物「'+ITEMS[id].n+'」')}
   if(L===3&&Math.random()<.15){const id='LG37'+a;addItem(id,1);S.relic37=S.relic37||{};S.relic37[id]=1;out.push('🌟 傳說遺物「'+ITEMS[id].n+'」')}}
   S.dig37d=Math.max(S.dig37d||0,L)}catch(e){}return out}}
/* 往下挖：找到寶箱且還剩 2 把以上鏟子，可以挖到下一層（最多 3 層），鏟子帶下去 */
ACT.digDeep37=function(){const D=S.dig37;if(!D||D.done!==1||(D.L||1)>=3||D.sh<2){toast('不能往下挖');return}const a=D.a,L=(D.L||1)+1,left=D.sh;S.dig37=digNew37(a,L);S.dig37.sh=left+(L===2?1:0);toast(`往下挖到第 ${L} 層……陷阱更多了`);save();drawModal()};
ACT.digTool37=function(v){const T=dTools37(),k=String(v);if(!['s','d','g'].includes(k))return;const t=T[k]||0;if(t>=4){toast('已經是最高級');return}const c=dToolCost37(t);
  const R=S.relic37||{},dup=Object.keys(S.items||{}).filter(id=>/^RL\d\d$/.test(id)&&S.items[id]>0);const have=dup.reduce((s,id)=>s+S.items[id],0);
  if(S.gold<c.g||have<c.rl){toast(`需要 ${c.g} G、任意遺物 ×${c.rl}（博物館已收藏的不會被用掉，只用背包裡的）`);return}S.gold-=c.g;let n=c.rl;for(const id of dup){const u=Math.min(n,S.items[id]);addItem(id,-u);n-=u;if(!n)break}
  T[k]=t+1;toast(`${DTN37[t+1]}${DTOOL37.find(x=>x.k===k).n}完成！`);save();drawModal()};
ACT.musRw37=function(v){const i=+v,R=MUSRW37[i];S.musRw37=S.musRw37||{};if(!R||S.musRw37[i]||musN37()<R[0])return;S.musRw37[i]=1;const w=R[2];if(w.gold)S.gold+=w.gold;for(const k in (w.items||{}))addItem(k,w.items[k]);
  for(let j=0;j<(w.gem||0);j++){const id=gmId37(GM37[j%GM37.length][0],Math.min(20,farmZ37()+2));addItem(id,1)}toast(`博物館獎勵：${R[1]}`);save();drawModal()};
/* ---------- 畫面 ---------- */
let DGT37='dig';ACT.dgTab37=function(v){DGT37=String(v);drawModal()};
{const _mv=MV.dig37;MV.dig37=function(){const o=_mv.apply(this,arguments);try{const D=S.dig37,T=dTools37();
  const tabs=`<div class="tabs">${[['dig','挖寶'],['tool','考古工具'],['mus','博物館']].map(([k,n])=>`<button class="${DGT37===k?'on':''}" data-a="dgTab37" data-v="${k}">${n}</button>`).join('')}</div>`;
  if(D&&DGT37==='dig'){const N=DIG37.w*DIG37.h,band=['','#ff5a4a','#ff9a3c','#e6c84b','#7aa7c7'];
    const grid=`<div style="display:grid;grid-template-columns:repeat(${DIG37.w},1fr);gap:4px;max-width:340px;margin:6px auto;padding:8px;border-radius:12px;background:linear-gradient(#6b4a2b,#4a321d);box-shadow:inset 0 0 12px rgba(0,0,0,.5)">${[...Array(N).keys()].map(i=>{const d=D.dug[i];
      if(d==null){const h=(D.hint||[]).includes(i);return `<button class="btn" style="aspect-ratio:1;padding:0;font-size:20px;background:${h?'radial-gradient(#d9b56a,#7a5a33)':'linear-gradient(#a07a4c,#7a5a33)'};border:1px solid #3a2614" data-a="dig37" data-v="${i}" ${D.done?'disabled':''}>${h?'✨':'⛏️'}</button>`}
      const ico=d==='T'?'💰':d==='X'?'💥':d==='R'||d==='C'?'🗿':'';return `<div style="aspect-ratio:1;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:${ico?22:13}px;font-weight:bold;background:${ico?'#2b1d10':band[d]||'#333'};color:#1b1208">${ico||BANDN37[d]}</div>`}).join('')}</div>`;
    const info=`<div class="gsec"><b>${AREAS[D.a].n}・遺跡第 ${D.L||1} 層</b><span class="sub">鏟子 ${'🪏'.repeat(Math.max(0,D.sh))}（${D.sh}）${D.gl?`　護手 ${D.gl}`:''}${(D.hint||[]).length?'　✨＝探測器標記（離寶箱 2 步內）':''}</span>${D.rnT?`<span class="sub">🗿 ${D.rnT}</span>`:'<span class="sub">🗿 有一塊石碑藏在地下，挖到會告訴你寶藏在哪一列或哪一行。</span>'}</div>`;
    const deep=D.done===1&&(D.L||1)<3&&D.sh>=2?`<div class="row"><button class="btn pri" data-a="digDeep37" data-v="1">往下挖到第 ${(D.L||1)+1} 層（帶著 ${D.sh} 把鏟子${(D.L||1)===1?'＋1':''}）</button></div>`:'';
    o.b=o.b.replace(/<div class="gsec"><b>[^<]*的藏寶地<\/b>[\s\S]*$/,info+grid+(D.res?`<div class="gsec"><b>${D.done===1?'💰 寶箱裡有':'沒找到寶藏'}</b><span class="sub">${D.res.join('、')}</span></div>`:'')+deep+(D.done?'<button class="btn" data-a="digEnd37">收好東西</button>':''));o.b=tabs+o.b;return o}
  if(DGT37==='tool'){const own=Object.keys(S.items||{}).filter(id=>/^RL\d\d$/.test(id)).reduce((s,id)=>s+S.items[id],0);
    o.b=npcSay('npc_karl','古董商卡爾','好工具能讓你少挖好幾鏟。重複的遺物拿來換材料吧——收進博物館的那件不會動到。')+tabs+`<div class="gsec"><b>考古工具</b><span class="sub">背包裡可用的遺物 ${own} 件</span><div class="list">${DTOOL37.map(t=>{const lv=T[t.k]||0,c=dToolCost37(lv);return `<div class="item"><span class="grow"><b>${DTN37[lv]||'普通'}${t.n}</b> <small class="sub">${t.fx(lv)}${lv<4?`　→ ${DTN37[lv+1]}：${t.fx(lv+1)}　需要 ${c.g} G、遺物 ×${c.rl}`:'　（最高級）'}</small></span>${lv<4?`<button class="btn sm" data-a="digTool37" data-v="${t.k}">升級</button>`:''}</div>`}).join('')}</div></div>`;return o}
  if(DGT37==='mus'){const R=S.relic37||{},n=musN37();
    o.b=npcSay('npc_karl','古董商卡爾','每一件遺物都有它的故事。博物館越滿，鎮上的人越愛來看。')+tabs+`<div class="gsec"><b>考古博物館 ${n}／60</b><div class="list">${MUSRW37.map((x,i)=>`<div class="item"><span class="grow">收藏 ${x[0]} 件：${x[1]}</span>${(S.musRw37||{})[i]?'<small class="sub">已領</small>':`<button class="btn sm" data-a="musRw37" data-v="${i}" ${n>=x[0]?'':'disabled'}>領取</button>`}</div>`).join('')}</div></div>`+
     RELIC37.map((L,a)=>`<div class="gsec"><b>${AREAS[a]?AREAS[a].n:''}</b><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px">${L.map((nm,i)=>{const id=relicId37(a,i),g=R[id];return `<div style="text-align:center;padding:4px;border-radius:8px;background:${g?'rgba(255,230,160,.12)':'rgba(255,255,255,.04)'}"><div style="font-size:24px;${g?'':'filter:grayscale(1) brightness(.35)'}">${RLE37[a*5+i]||'🏺'}</div><small>${g?nm:'？？？'}</small></div>`}).join('')}
       <div style="text-align:center;padding:4px;border-radius:8px;background:${R['LG37'+a]?'radial-gradient(rgba(255,215,90,.35),transparent)':'rgba(255,255,255,.04)'}"><div style="font-size:24px;${R['LG37'+a]?'filter:drop-shadow(0 0 6px gold)':'filter:grayscale(1) brightness(.35)'}">${LGE37[a]}</div><small>${R['LG37'+a]?LGRL37[a]:'傳說・第 3 層'}</small></div></div></div>`).join('');return o}
  o.b=tabs+o.b}catch(e){}return o}}
