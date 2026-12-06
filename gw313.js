/* ====== 3.1.3 公會委託板＋公會階級 ======
   委託板：每週 5 張委託（依角色名＋週次算），連到野外、釣魚、農場、挖寶、料理、遠征、寵物塔、誓約；完成多給每週貢獻點。
   公會階級：每週貢獻點累計成「公會功績」，6 個階級，升階領一次寶箱與勳章。只給獎勵，不改戰鬥難度。 */
const GCT37=[{k:'E',n:'討伐精英',ic:'⚔️',v:[8,15,25],u:'隻'},{k:'S',n:'討伐稀有魔物',ic:'🦄',v:[2,4,6],u:'隻'},{k:'Bs',n:'討伐首領',ic:'👑',v:[2,4,6],u:'隻'},
  {k:'f',n:'釣魚',ic:'🎣',v:[10,20,35],u:'條'},{k:'h',n:'收成作物',ic:'🌾',v:[10,20,35],u:'格'},{k:'d',n:'挖到寶箱',ic:'💰',v:[2,4,6],u:'個'},
  {k:'c',n:'做出創意料理',ic:'🍲',v:[3,6,10],u:'道'},{k:'x',n:'遠征成功',ic:'🧭',v:[2,4,7],u:'次'},{k:'v',n:'取得誓約徽章',ic:'🎖',v:[10,20,35],u:'枚'}];
const GCPT37=[40,80,140];
const GRK37=[[0,'見習','🔰'],[400,'銅階','🥉'],[1200,'銀階','🥈'],[3000,'金階','🥇'],[6000,'白金','💎'],[12000,'傳說','🏆']];
const GRRW37=[null,{gold:5000,map:1},{gold:12000,map:2,gem:1},{gold:25000,map:3,gem:2},{gold:50000,map:4,gem:3},{gold:100000,map:5,gem:5}];
function gcCur37(){const C=S.gc37||{};return {E:(C.k||{}).E||0,S:(C.k||{}).S||0,Bs:(C.k||{}).B||0,f:typeof fishN37==='function'?fishN37():0,h:(S.cnt37||{}).h||0,d:(S.cnt37||{}).d||0,c:C.cook||0,x:(S.ex37||{}).n||0}}
function gcSt37(){const w=typeof abW==='function'?abW():0;S.gc37=S.gc37||{k:{},cook:0};if(S.gc37.w!==w){S.gc37.w=w;S.gc37.b=gcCur37();S.gc37.cl=[]}return S.gc37}
function gcList37(){const G=gcSt37(),R=prng37(hs37((S.name||'')+'|gc|'+G.w)),pool=GCT37.slice(),out=[];for(let j=0;j<5;j++){const t=pool.splice(Math.floor(R()*pool.length),1)[0],lv=j<2?0:j<4?1:2;out.push({j,t,need:t.v[lv],lv})}return out}
const gcProg37=c=>{const G=gcSt37();if(c.t.k==='v')return S.vow37&&S.vow37.w===G.w?(S.vow37.n||0):0;const n=gcCur37();return Math.max(0,(n[c.t.k]||0)-((G.b||{})[c.t.k]||0))};
/* 計數：野外精英／稀有／首領；創意料理成功 */
{const _sp=spoil;spoil=function(){let k=null;try{if(B&&!B.gcDone37&&rule246()&&RUN&&!RUN.tower&&!RUN.trial&&!RUN.dg&&!RUN.coop){const m=MOB36.find(y=>y.id===B.id);k=m&&{E:'E',S:'S',B:'B'}[m.k];if(B.kind==='boss'&&AREAS.some(a=>a.boss===B.id))k='B'}}catch(e){}
  const r=_sp.apply(this,arguments);try{if(k&&B&&!B.gcDone37){B.gcDone37=1;gcSt37();S.gc37.k[k]=(S.gc37.k[k]||0)+1}}catch(e){}return r}}
{const _kc=ACT.kit37Cook;ACT.kit37Cook=function(){const C=S.ck37,l0=C&&C.last;const r=_kc.apply(this,arguments);try{const L=S.ck37&&S.ck37.last;if(L&&L!==l0&&!L.x){gcSt37();S.gc37.cook=(S.gc37.cook||0)+1}}catch(e){}return r}}
ACT.gcClaim37=function(v){const j=+v,c=gcList37()[j],G=gcSt37();if(!c||G.cl.includes(j)||gcProg37(c)<c.need)return;G.cl.push(j);gwSt37().k+=GCPT37[c.lv];toast(`委託完成：${c.t.n}（每週貢獻 +${GCPT37[c.lv]}）`);save();drawModal()};
/* 公會功績：每週貢獻點累計 */
function grSt37(){const w=typeof abW==='function'?abW():0;S.gr37=S.gr37||{L:0,w,p:0,rw:[]};const p=typeof gwPts37==='function'?gwPts37():0;if(S.gr37.w!==w){S.gr37.L+=S.gr37.p;S.gr37.w=w;S.gr37.p=0}if(p>S.gr37.p)S.gr37.p=p;return S.gr37}
const grPts37=()=>{const G=grSt37();return G.L+G.p};
const grRank37=()=>{const p=grPts37();let r=0;GRK37.forEach((x,i)=>{if(p>=x[0])r=i});return r};
{const _sv=save;save=function(){try{if(S&&rule246())grSt37()}catch(e){}return _sv.apply(this,arguments)}}
ACT.grRw37=function(v){const i=+v,G=grSt37(),R=GRRW37[i];if(!R||G.rw.includes(i)||grRank37()<i)return;G.rw.push(i);S.gold+=R.gold;addItem('MAP37',R.map);for(let j=0;j<(R.gem||0);j++){const id=gmId37(GM37[j%GM37.length][0],Math.min(20,zoneOf(S.lv)+1));addItem(id,1)}
  toast(`${GRK37[i][2]} ${GRK37[i][1]}寶箱：${R.gold} G、藏寶圖 ×${R.map}${R.gem?`、晶石 ×${R.gem}`:''}`);save();drawModal()};
try{ACH.push({id:'gc_all',cat:'挑戰',n:'委託達人',d:'同一週完成委託板全部 5 張委託',c:()=>((S.gc37||{}).cl||[]).length>=5},{id:'gr_gold',cat:'挑戰',n:'金階冒險者',d:'公會階級達到金階',c:()=>grRank37()>=3},{id:'gr_max',cat:'挑戰',n:'傳說冒險者',d:'公會階級達到傳說',c:()=>grRank37()>=5})}catch(e){}
/* ---------- 畫面：取代公會裡的每週貢獻區塊 ---------- */
{const _g=MV.guild;MV.guild=function(){const o=_g.apply(this,arguments);try{if(!rule246())return o;const G=gcSt37(),L=gcList37(),gp=gwPts37(),W=gwSt37(),rk=grRank37(),pts=grPts37(),nx=GRK37[rk+1],RG=grSt37();
  const card=c=>{const p=Math.min(c.need,gcProg37(c)),done=G.cl.includes(c.j),can=p>=c.need,rot=((c.j*37)%7)-3;
    return `<div style="position:relative;padding:14px 8px 8px;border-radius:4px;background:linear-gradient(#f2e2bd,#dcc28c);color:#3a2a14;transform:rotate(${rot*.6}deg);box-shadow:0 3px 6px rgba(0,0,0,.45);${done?'opacity:.6':''}">
      <div style="position:absolute;left:50%;top:-5px;transform:translateX(-50%);width:12px;height:12px;border-radius:50%;background:radial-gradient(#ff7a6a,#a01a10);box-shadow:0 1px 2px #000"></div>
      <div style="text-align:center;font-size:26px">${c.t.ic}</div><div style="text-align:center;font-size:12px;font-weight:bold">${c.t.n} ${c.need} ${c.t.u}</div>
      <div style="height:6px;border-radius:3px;background:rgba(0,0,0,.2);margin:4px 0;overflow:hidden"><div style="height:100%;width:${p/c.need*100}%;background:#6a9a3a"></div></div>
      <div style="text-align:center;font-size:11px">${p}／${c.need}・+${GCPT37[c.lv]} 點</div>
      <div style="text-align:center;margin-top:3px">${done?'<b style="color:#3a7a2a">✓ 完成</b>':`<button class="btn sm" style="font-size:11px;padding:2px 8px" data-a="gcClaim37" data-v="${c.j}" ${can?'':'disabled'}>交付</button>`}</div>
      ${done?'<div style="position:absolute;right:6px;top:18px;transform:rotate(-18deg);border:2px solid #b02a1a;color:#b02a1a;font-weight:900;font-size:12px;padding:0 4px;border-radius:4px">已完成</div>':''}</div>`};
  const board=`<div class="gsec"><b>📌 公會委託板</b><span class="sub">每週 5 張委託，越右邊越難。完成後交付，拿額外的每週貢獻點。</span>
    <div style="padding:12px 8px;border-radius:8px;background:linear-gradient(#7a5233,#5a3a22);box-shadow:inset 0 0 0 4px #4a2e18,inset 0 0 16px rgba(0,0,0,.5);display:grid;grid-template-columns:repeat(3,1fr);gap:12px 8px">${L.map(card).join('')}</div></div>`;
  const tiers=`<div class="gsec"><b>🤝 每週貢獻 ${gp} 點</b><span class="sub">野外打倒普通 1、精英 3、稀有 5、首領 8；釣到魚 2、收成一格 2、挖到寶箱 5；委託板另計。每週一重算。</span>${(()=>{try{const X=typeof ONL!=='undefined'&&ONL.gd&&ONL.gd.guild;return X&&X.gw!=null?`<span class="sub">你的公會「${esc(X.name)}」本週合計 <b>${X.gw}</b> 點（${(X.members||[]).length} 人）</span>`:''}catch(e){return ''}})()}
    <div style="position:relative;height:10px;border-radius:5px;background:#333;margin:6px 0"><div style="height:100%;border-radius:5px;width:${Math.min(100,gp/10)}%;background:linear-gradient(90deg,#4a8ad0,#f0c060)"></div></div>
    ${GWT37.map((T,i)=>{const got=W.cl&(1<<i);return `<div class="row"><span class="grow">${T.p} 點：${T.n}</span>${got?'<small class="sub">已領取</small>':`<button class="btn sm${gp>=T.p?' pri':''}" data-a="gwClaim37" data-v="${i}" ${gp>=T.p?'':'disabled'}>領取</button>`}</div>`}).join('')}</div>`;
  const rank=`<div class="gsec"><b>公會階級</b><div style="display:flex;gap:12px;align-items:center;margin:6px 0"><div style="width:70px;height:70px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:38px;background:radial-gradient(#3a4a6a,#1a2232);box-shadow:0 0 0 3px #f0c060,0 0 14px rgba(240,192,96,.5)">${(typeof GRKI37!=='undefined'?GRKI37:GRK37.map(x=>x[2]))[rk]}</div>
    <div style="flex:1"><b style="font-size:17px">${GRK37[rk][1]}</b><br><small class="sub">公會功績 ${pts}${nx?`／${nx[0]}（下一階：${nx[1]}）`:'（最高階）'}</small><div style="height:8px;border-radius:4px;background:#333;margin-top:4px;overflow:hidden"><div style="height:100%;width:${nx?Math.min(100,(pts-GRK37[rk][0])/(nx[0]-GRK37[rk][0])*100):100}%;background:#f0c060"></div></div><small class="sub">每週的貢獻點會累計成功績。</small></div></div>
    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px">${GRK37.slice(1).map((x,q)=>{const i=q+1,got=RG.rw.includes(i),can=rk>=i;return `<div style="text-align:center;padding:4px;border-radius:8px;background:rgba(255,255,255,.04)"><div style="font-size:22px;${can?'':'filter:grayscale(1) brightness(.4)'}">${(typeof GRKI37!=='undefined'?GRKI37:GRK37.map(y=>y[2]))[i]}</div><small>${x[1]}</small><br>${got?'<small class="sub">已領</small>':`<button class="btn sm" style="font-size:11px;padding:1px 6px" data-a="grRw37" data-v="${i}" ${can?'':'disabled'}>寶箱</button>`}</div>`}).join('')}</div></div>`;
  o.b=o.b.replace(/<div class="gsec"><b>🤝 每週貢獻<\/b>[\s\S]*?(?=<div class="gsec"|$)/,rank+board+tiers)}catch(e){}return o}}
