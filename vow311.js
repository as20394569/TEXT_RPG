/* ====== 3.1.1 誓約深化：誓約卷軸畫面、副誓（自選第二條規則，徽章加倍）、每週誓約之路、誓約精通 ======
   都是自己選擇的挑戰：不立誓、不加副誓，遊戲難度完全不變。 */
const VICO37={nopot:'🚫',rage:'😡',tough:'🪨',frail:'💔',swift:'💨',curse:'☠️'};
const VROAD37=[[5,'藏寶圖 ×1',{items:{MAP37:1}}],[15,'金幣 3000',{gold:3000}],[30,'晶石 ×1',{gem:1}],[50,'藏寶圖 ×3',{items:{MAP37:3}}],[80,'晶石 ×2＋金幣 10000',{gem:2,gold:10000}]];
const VMS37=[30,100,300];
const vSide37=()=>{const st=vowSt37();return st.sw===st.w&&st.s&&st.s!==vowNow37().k?st.s:null};
const vSideOn37=()=>{try{return vowOn37()&&!!vSide37()}catch(e){return false}};
const vMast37=k=>{const x=(S.vowM37||{})[k]||0;return VMS37.filter(t=>x>=t).length};
ACT.vowSide37=function(v){if(RUN||B){toast('出發前才能設定副誓');return}const st=vowSt37(),k=String(v);if(k==='x'){st.s=null;toast('取消副誓');save();drawModal();return}
  if(!VOWS37.some(x=>x.k===k)||k===vowNow37().k)return;st.s=k;st.sw=st.w;toast(`副誓：${VOWS37.find(x=>x.k===k).n}（徽章加倍）`);save();drawModal()};
/* 副誓的規則效果 */
{const _sb=startBattle;startBattle=function(){const r=_sb.apply(this,arguments);try{if(B&&B.vow37&&!B.vow37s&&vSideOn37()){B.vow37s=1;const k=vSide37();if(k==='rage'){B.atk=Math.round(B.atk*1.25);B.mag=Math.round(B.mag*1.25)}else if(k==='tough'){B.max=B.hp=Math.round(B.max*1.4)}else if(k==='swift'&&B.ft6){B.ft6=Math.max(2,B.ft6/1.2);for(const f of (B.adds||[]))if(f&&f.ft6)f.ft6=Math.max(2,f.ft6/1.2)}}}catch(e){}return r}}
{const _ui=useItem6;useItem6=function(k,inB){if(inB&&B&&B.vow37s&&vSide37()==='nopot'){try{toast('副誓（禁藥）：戰鬥中不能用道具')}catch(e){}return false}return _ui.apply(this,arguments)}}
{const _st=stats;stats=function(){const s=_st.apply(this,arguments);try{if(vSideOn37()&&vSide37()==='frail'&&s&&s.HP){const o=Object.assign({},s);o.HP=Math.round(s.HP*.7);return o}}catch(e){}return s}}
{const _pp=pPre7;pPre7=function(){try{if(B&&B.vow37s&&B.rt&&B.preAc!==acOf('p')&&vSide37()==='curse'&&S.hp>1){const H=stats().HP;S.hp=Math.max(1,S.hp-Math.max(1,Math.round(H*.02)))}}catch(e){}return _pp.apply(this,arguments)}}
/* 徽章：副誓加倍；記錄精通 */
{const _sp=spoil;spoil=function(){const st=S&&S.vow37,n0=st?st.n:0,side=!!(B&&B.vow37s),k1=B&&B.vow37?vowNow37().k:null,k2=side?vSide37():null;const r=_sp.apply(this,arguments);
  try{const g=(S.vow37?S.vow37.n:0)-n0;if(g>0&&k1){if(side&&k2){addItem('VW37',g);S.vow37.n+=g;blog(`🎖 副誓加倍 +${g}`)}S.vowM37=S.vowM37||{};S.vowM37[k1]=(S.vowM37[k1]||0)+g;if(side&&k2)S.vowM37[k2]=(S.vowM37[k2]||0)+g}}catch(e){}return r}}
function vRoad37(){const st=vowSt37();S.vowT37=S.vowT37&&S.vowT37.w===st.w?S.vowT37:{w:st.w,c:[]};return S.vowT37}
ACT.vowRoad37=function(v){const i=+v,R=VROAD37[i],T=vRoad37();if(!R||T.c.includes(i)||vowSt37().n<R[0])return;T.c.push(i);const w=R[2];if(w.gold)S.gold+=w.gold;for(const k in (w.items||{}))addItem(k,w.items[k]);
  for(let j=0;j<(w.gem||0);j++){const id=gmId37(GM37[Math.floor(Math.random()*GM37.length)][0],Math.min(20,zoneOf(S.lv)+1));addItem(id,1)}toast(`誓約之路：${R[1]}`);save();drawModal()};
try{ACH.push({id:'vw_side',cat:'挑戰',n:'雙重誓約',d:'帶著副誓取得 20 枚以上的週徽章',c:()=>!!(S.vow37&&S.vow37.s&&S.vow37.sw===S.vow37.w&&S.vow37.n>=20)},
  {id:'vw_road',cat:'挑戰',n:'誓約之路的盡頭',d:'同一週走完誓約之路（80 枚）',c:()=>((S.vow37||{}).n||0)>=80},
  {id:'vw_master',cat:'挑戰',n:'誓約宗師',d:'6 條誓約都達到精通 ★1（各 30 枚）',c:()=>VOWS37.every(v=>vMast37(v.k)>=1)})}catch(e){}
/* ---------- 畫面：取代公會裡的誓約區塊 ---------- */
{const _g=MV.guild;MV.guild=function(){const o=_g.apply(this,arguments);try{const st=vowSt37(),V=vowNow37(),own=S.items.VW37||0,side=vSide37(),T=vRoad37();
  const seal=(v,big,on)=>`<div style="width:${big?64:44}px;height:${big?64:44}px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:${big?30:20}px;background:radial-gradient(${on?'#c8402a,#7a1a10':'#555,#2a2a2a'});box-shadow:0 0 0 3px ${on?'#f0c060':'#666'} inset,0 2px 6px rgba(0,0,0,.5)">${VICO37[v.k]||'📜'}</div>`;
  const stars=k=>'★'.repeat(vMast37(k))+'☆'.repeat(3-vMast37(k));
  const scroll=`<div style="position:relative;margin:4px 0;padding:14px 14px 12px;border-radius:6px;background:linear-gradient(#f3e3bf,#e2c993);color:#3a2a14;box-shadow:inset 0 0 18px rgba(120,80,30,.45)">
    <div style="position:absolute;left:-6px;right:-6px;top:-6px;height:12px;border-radius:6px;background:linear-gradient(#8a5a2a,#5a3a1a)"></div><div style="position:absolute;left:-6px;right:-6px;bottom:-6px;height:12px;border-radius:6px;background:linear-gradient(#8a5a2a,#5a3a1a)"></div>
    <div style="display:flex;gap:10px;align-items:center">${seal(V,1,st.on)}<div style="flex:1"><b style="font-size:16px">本週誓約：${V.n}</b><br><small>${V.d}</small><br><small>精通 ${stars(V.k)}（累計 ${(S.vowM37||{})[V.k]||0} 枚）</small></div></div>
    ${side?`<div style="display:flex;gap:8px;align-items:center;margin-top:8px;padding-top:6px;border-top:1px dashed #a07a40">${seal(VOWS37.find(x=>x.k===side),0,st.on)}<div style="flex:1"><b>副誓：${VOWS37.find(x=>x.k===side).n}</b><br><small>${VOWS37.find(x=>x.k===side).d}・徽章加倍</small></div><button class="btn sm" data-a="vowSide37" data-v="x" ${RUN||B?'disabled':''}>取消</button></div>`:''}
    <div style="text-align:center;margin-top:8px">${st.on?'<b style="color:#a0281a">🔥 立誓中</b>　<button class="btn sm" data-a="vow37" data-v="off">解除</button>':'<button class="btn pri" data-a="vow37" data-v="on">在卷軸上立誓</button>'}</div></div>`;
  const pick=`<div class="gsec"><b>副誓（可選）</b><span class="sub">再加一條規則，這週所有誓約徽章 ×2。只在立誓時生效，隨時可以取消。</span><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px">${VOWS37.filter(v=>v.k!==V.k).map(v=>`<button class="btn" style="padding:4px 0;display:flex;flex-direction:column;align-items:center;${side===v.k?'outline:2px solid #f0c060':''}" data-a="vowSide37" data-v="${v.k}" ${RUN||B?'disabled':''}><span style="font-size:20px">${VICO37[v.k]}</span><small>${v.n.replace('誓約','')}</small></button>`).join('')}</div></div>`;
  const max=VROAD37[VROAD37.length-1][0],pct=Math.min(100,st.n/max*100);
  const road=`<div class="gsec"><b>誓約之路（本週 ${st.n}／${max} 枚）</b><div style="position:relative;height:56px;margin:6px 22px">
    <div style="position:absolute;left:0;right:0;top:20px;height:8px;border-radius:4px;background:#333"></div><div style="position:absolute;left:0;top:20px;height:8px;border-radius:4px;width:${pct}%;background:linear-gradient(90deg,#c8402a,#f0c060)"></div>
    ${VROAD37.map((x,i)=>{const got=T.c.includes(i),can=st.n>=x[0];return `<div style="position:absolute;left:${x[0]/max*100}%;top:6px;transform:translateX(-50%);text-align:center"><div style="width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;background:${got?'#5a8a4a':can?'#f0c060':'#444'};box-shadow:0 0 0 2px #222">${got?'✓':i===VROAD37.length-1?'🏰':'🏳️'}</div><small>${x[0]}</small></div>`}).join('')}</div>
    <div class="list">${VROAD37.map((x,i)=>`<div class="item"><span class="grow">${x[0]} 枚：${x[1]}</span>${T.c.includes(i)?'<small class="sub">已領</small>':`<button class="btn sm" data-a="vowRoad37" data-v="${i}" ${st.n>=x[0]?'':'disabled'}>領取</button>`}</div>`).join('')}</div></div>`;
  const mast=`<div class="gsec"><b>誓約精通</b><span class="sub">每條誓約累計取得 30／100／300 枚徽章得 ★（主誓、副誓都算）。</span><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${VOWS37.map(v=>`<div style="text-align:center;padding:6px;border-radius:8px;background:rgba(255,255,255,.04)">${'<div style="display:flex;justify-content:center">'+seal(v,0,vMast37(v.k)>0)+'</div>'}<small><b>${v.n}</b></small><br><small style="color:#f0c060">${stars(v.k)}</small><br><small class="sub">${(S.vowM37||{})[v.k]||0} 枚</small></div>`).join('')}</div></div>`;
  const shop=`<div class="gsec"><b>徽章兌換</b><span class="sub">持有誓約徽章 ${own} 枚。打倒精英 +1、稀有 +2、首領 +3、主線首領 +5（副誓再 ×2）。</span><span class="sub">※ 只在<b>野外</b>生效；副本的「每週挑戰」在任務頁的討伐委託，兩者分開計算、不會疊加。</span>${VSHOP37.map(x=>`<div class="row"><span class="grow">${x.n}　<small class="sub">${x.c} 枚</small></span><button class="btn sm" data-a="vowBuy37" data-v="${x.k}" ${own>=x.c?'':'disabled'}>兌換</button></div>`).join('')}</div>`;
  o.b=o.b.replace(/<div class="gsec"><b>🎖 每週誓約<\/b>[\s\S]*?(?=<div class="gsec"|$)/,`<div class="gsec"><b>🎖 每週誓約</b>${scroll}</div>`+pick+road+mast+shop)}catch(e){}return o}}
