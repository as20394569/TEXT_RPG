/* ====== 3.0.6 釣魚加深：時段與天氣、特殊魚餌、釣具升級、魚的個性、抖竿、水域熟練度、10 隻「水域之主」、圖鑑星等 ======
   原則：只讓釣魚更有內容，不會比舊版更難（釣具、熟練度只會讓收線更順；舊的收線／放線規則不變）。
   時間用 authEconomyNow（伺服器重播一致）；天氣由日期雜湊決定；隨機只在 ACT 內。 */
const FWX37=['清晨','白天','黃昏','夜晚'],FWW37=['晴','雨','霧'];
const fNow37=()=>typeof authEconomyNow==='function'?authEconomyNow():Date.now();
function fSlot37(){const h=new Date(fNow37()+8*3600e3).getUTCHours();return h>=5&&h<9?0:h>=9&&h<17?1:h>=17&&h<20?2:3}
function fWea37(a){const d=Math.floor((fNow37()+8*3600e3)/864e5);return hs37('wx'+d+'|'+a)%3}
/* 每種魚的個性與喜好（雜湊固定）：個性 0 一般 1 爆衝（常掙扎、力氣大）2 持久（體力多、少掙扎）3 狡猾（放線時回體力多） */
const FPER37=['一般','爆衝','持久','狡猾'];
function fProf37(a,i){const h=hs37('fp'+a+'|'+i);return {per:i===5?1:h%4,tm:i>=2?(h>>3)%4:-1,wx:i>=3?(h>>6)%3:-1}}
/* 魚餌：普通（舊）；亮片：稀有以上 ×1.5；活蝦：少見、稀有 ×1.6；星光：傳說 ×3、可能引出水域之主 */
const FBAIT37=[{id:'BAIT37',n:'魚餌',d:'一般魚餌'},{id:'BT137',n:'亮片假餌',d:'稀有以上的魚 ×1.5',lv:10,g:40},{id:'BT237',n:'活蝦',d:'少見、稀有的魚 ×1.6',lv:20,g:60},{id:'BT337',n:'星光餌',d:'傳說魚 ×3；熟練度 Lv.5 以上的水域可能引出「水域之主」',lv:30}];
/* 釣具：竿（收線傷害）、捲線器（張力上升 −8%／階）、釣線（每階可多撐 10 張力） */
const FGEAR37=[{k:'r',n:'釣竿',fx:t=>`收線力量 +${3*t}`},{k:'w',n:'捲線器',fx:t=>`張力上升 −${8*t}%`},{k:'l',n:'釣線',fx:t=>`斷線門檻 ${100+10*t}`}];
const FGN37=['木製','竹製','鐵製','秘銀','星鋼'];
const fGearCost37=t=>({g:500*(t+1)*(t+1),tier:Math.min(3,t),n:4+2*t});
/* 熟練度 */
const FMLV37=[0,10,25,50,80,120,170,230,300,400];
const fMastL37=x=>{let L=1;for(let i=0;i<FMLV37.length;i++)if((x||0)>=FMLV37[i])L=i+1;return Math.min(10,L)};
const FLORD37=['草原溪王・翠鬚','霧林古鯰・千年','礦泉岩王・鐵鰭','冰湖霜王・銀甲','黑潮魔王・獄鱗','斷橋河伯・青鱗','書庫墨鯉・夜讀','熔泉龍鯉・赤焰','裂谷深淵鰻・無光','古城護城鱷鯉・誓約'];
function fSt37(){const st=fishSt37();st.g=st.g||{r:0,w:0,l:0};st.m=st.m||{};st.sr=st.sr||{};return st}
function fBait37(){const st=fSt37();const id=st.b||'BAIT37';return (S.items[id]||0)>0?id:((S.items.BAIT37||0)>0?'BAIT37':id)}
const fTi37=i=>i<6?i:[1,1,2,2,3,4][i-6];
const fNSp37=()=>typeof FNEW37!=='undefined'?12:6;   /* 3.2.5：每片水域 12 種（含水域之主） */
const fStars37=st=>{let s=0;for(let a=0;a<FW37.length;a++)for(let i=0;i<fNSp37();i++){const r=st.c[fishId37(a,i)];if(!r||!r.n)continue;s++;const b=typeof fBaseS37==='function'?fBaseS37(a,i):fBase37(a,i);if(r.max>=Math.round(b*1.15))s++;if(r.max>=Math.round(b*1.25))s++}return s};
const fBase37=(a,i)=>i===5?Math.round((12+4*14+a*3)*1.8):12+i*14+a*3;
const FSTRW37=[[30,'金幣 3000',{gold:3000}],[60,'星光餌 ×5',{items:{BT337:5}}],[100,'晶石 ×2＋金幣 8000',{gold:8000,gem:2}],[150,'稱號「垂釣宗師」＋金幣 20000',{gold:20000}],
  [200,'星光餌 ×10＋金幣 30000',{gold:30000,items:{BT337:10}}],[260,'晶石 ×4＋金幣 45000',{gold:45000,gem:4}],[320,'星光餌 ×20＋金幣 70000',{gold:70000,items:{BT337:20}}],[360,'晶石 ×8＋金幣 120000',{gold:120000,gem:8}]];
(function(){try{if(FT37.length<6)FT37.push(['水域之主',0,'c4']);
 ITEMS.BT137={n:'亮片假餌',d:'稀有以上的魚上鉤機率 ×1.5。釣魚 Lv.10 起向老湯購買',sell:5,mat:1,v6:1};ITEMS.BT237={n:'活蝦',d:'少見、稀有的魚上鉤機率 ×1.6。釣魚 Lv.20 起向老湯購買',sell:8,mat:1,v6:1};
 ITEMS.BT337={n:'星光餌',d:'傳說魚 ×3，熟練度 Lv.5 以上的水域可能引出水域之主。用珍貴的魚在湖畔製作',sell:20,mat:1,v6:1};
 FW37.forEach(([w],a)=>{ITEMS[fishId37(a,5)]={n:FLORD37[a],d:`水域之主（${w}）。牆上的魚拓會被大家羨慕`,sell:Math.round((6+6*a)*80),mat:1,v6:1,fish37:{a,i:5}}});
 ACH.push({id:'fs_lord1',cat:'生活',n:'水域之主',d:'釣到一隻水域之主',rw:{items:{BT337:3}},c:()=>FW37.some((_,a)=>((fishSt37().c[fishId37(a,5)]||{}).n))},
  {id:'fs_lord10',cat:'生活',n:'十水之王',d:'釣到全部 10 隻水域之主',rw:{gold:30000},c:()=>FW37.every((_,a)=>((fishSt37().c[fishId37(a,5)]||{}).n))},
  {id:'fs_star150',cat:'生活',n:'垂釣宗師',d:'魚種圖鑑星等達到 150',c:()=>fStars37(fSt37())>=150},
  {id:'fs_gear',cat:'生活',n:'頂級釣具',d:'三種釣具都升到星鋼',c:()=>{const g=fSt37().g;return g.r>=4&&g.w>=4&&g.l>=4}})}catch(e){}})();
/* ---------- 上鉤：時段、天氣、魚餌、熟練度 ---------- */
fishPick37=function(a){const b=fishLvB37(),st=fSt37(),bt=st.cur||'BAIT37',sl=fSlot37(),wx=fWea37(a),ml=fMastL37(st.m[a]);
  const w=FT37.map((t,i)=>{const P=fProf37(a,i);let v=t[1]*(i>=2?1+.15*b:1);if(P.tm>=0)v*=P.tm===sl?2:.6;if(P.wx>=0)v*=P.wx===wx?1.5:.7;
    if(i===4&&(P.tm!==sl||P.wx!==wx))v*=bt==='BT337'?.5:.15;if(bt==='BT137'&&i>=2)v*=1.5;if(bt==='BT237'&&(i===1||i===2))v*=1.6;if(bt==='BT337'&&i===4)v*=3;return v});
  w[5]=bt==='BT337'&&ml>=5?8*(1+.1*(ml-5)):0;
  let x=Math.random()*w.reduce((s,v)=>s+v,0);for(let i=0;i<w.length;i++){x-=w[i];if(x<0)return i}return 0};
{const _fn=fishNew37;fishNew37=function(a){const f=_fn.apply(this,arguments);try{const P=fProf37(a,f.i);f.per=P.per;if(f.i===5){f.hp=Math.round((30+18*4+4*a)*3);f.pow=14+5*5;f.lord=1}
  if(P.per===2)f.hp=Math.round(f.hp*1.3);if(P.per===1)f.pow=Math.round(f.pow*1.15);f.max=f.hp;f.cap=100+10*fSt37().g.l;f.tl=f.lord?18:14;f.log=[f.lord?'水面掀起巨浪——是水域之主！':'浮標一沉——上鉤了！']}catch(e){}return f}}
{const _fw=fishWarn37;fishWarn37=function(f){_fw.apply(this,arguments);try{if(f.per===1&&!f.warn)f.warn=Math.random()<.15;if(f.per===2&&f.warn)f.warn=Math.random()<.6}catch(e){}}}
/* 收線／放線：釣具與熟練度只會讓收線更順；斷線門檻用釣線 */
ACT.fishCast37=function(){const a=S.fw37||0;if(S.fx37||!fwOpen37(a))return;const st=fSt37(),bt=fBait37();if((S.items[bt]||0)<1){toast('沒有魚餌了');return}addItem(bt,-1);st.cur=bt;S.fx37=fishNew37(a);fishWarn37(S.fx37);save();drawModal()};
function fReelD37(){const g=fSt37().g,a=S.fw37||0;return Math.round((11+Math.floor(Math.random()*8)+2*fishLvB37()+3*g.r)*(1+.02*(fMastL37(fSt37().m[a])-1)))}
function fUp37(f,mul){const g=fSt37().g;return Math.round((f.pow*(f.warn?3.2:1)+Math.random()*7)*(1-.08*g.w)*mul)}
function fAfter37(f){const cap=f.cap||100,tl=f.tl||14;if(f.t>=cap)fishEnd37(f,false);else if(f.hp<=0)fishEnd37(f,true);else if(f.turn>=tl)fishEnd37(f,false);else fishWarn37(f)}
ACT.fishReel37=function(){const f=S.fx37;if(!f)return;f.turn++;const d=fReelD37(),up=fUp37(f,1);f.hp=Math.max(0,f.hp-d);f.t=Math.min(f.cap||100,f.t+up);f.log=[`收線！魚的體力 -${d}，張力 +${up}${f.warn?'（牠正在掙扎！）':''}`];fAfter37(f);save();drawModal()};
ACT.fishLet37=function(){const f=S.fx37;if(!f)return;f.turn++;const dn=22+Math.floor(Math.random()*6),rg=f.per===3?8:3;f.t=Math.max(0,f.t-dn);f.hp=Math.min(f.max,f.hp+rg);f.log=[`放線，張力 -${dn}，魚喘了口氣${f.per===3?'（狡猾地回了不少體力）':''}`];
  if(f.turn>=(f.tl||14))fishEnd37(f,false);else fishWarn37(f);save();drawModal()};
/* 抖竿：魚安靜時大幅消耗體力（×2.2）、張力只加一半；魚掙扎時抖竿張力暴增 */
ACT.fishJerk37=function(){const f=S.fx37;if(!f)return;f.turn++;const d=Math.round(fReelD37()*(f.warn?.6:2.2)),up=fUp37(f,f.warn?2:.5);f.hp=Math.max(0,f.hp-d);f.t=Math.min(f.cap||100,f.t+up);
  f.log=[f.warn?`在牠掙扎時抖竿……張力 +${up}！魚的體力 -${d}`:`抖竿！魚的體力 -${d}，張力 +${up}`];fAfter37(f);save();drawModal()};
/* 釣到：熟練度、尺寸（魚之主更大）、圖鑑星等 */
{const _fe=fishEnd37;fishEnd37=function(f,ok){const st=fSt37();if(ok&&f&&f.i===5){const id=fishId37(f.a,5),rec=st.c[id]||{n:0,max:0};S.fx37=null;const cm=Math.round(fBase37(f.a,5)*(.85+Math.random()*.5));const nw=!rec.n;rec.n++;if(cm>rec.max)rec.max=cm;st.c[id]=rec;addItem(id,1);st.lc={id,cm};
   const g=3000*(f.a+1);S.gold+=g;const gid=gmId37(GM37[(f.a+3)%GM37.length][0],Math.min(20,f.a+3));addItem(gid,1);try{lifeGain6('f',60)}catch(e){}try{lifeTick37('fish','fishw')}catch(e){}st.m[f.a]=(st.m[f.a]||0)+10;toast(`🎣 釣到水域之主「${FLORD37[f.a]}」（${cm} cm）！${g} G、${ITEMS[gid].n}${nw?'　新紀錄！':''}`);return}
  const r=_fe.apply(this,arguments);try{if(ok&&f)st.m[f.a]=(st.m[f.a]||0)+1+Math.floor(f.i/2)}catch(e){}return r}}
/* 釣具升級、魚餌購買／製作、星等獎勵 */
function fTierFish37(t){const L=[];for(let a=0;a<FW37.length;a++){const id=fishId37(a,t);if((S.items[id]||0)>0)L.push(id)}return L}
ACT.fGear37=function(v){const st=fSt37(),k=String(v);if(!['r','w','l'].includes(k))return;const t=st.g[k]||0;if(t>=4){toast('已經是最高級');return}const c=fGearCost37(t);
  const have=fTierFish37(c.tier).reduce((s,id)=>s+S.items[id],0);if(S.gold<c.g||have<c.n){toast(`需要 ${c.g} G、${FT37[c.tier][0]}的魚 ×${c.n}`);return}
  S.gold-=c.g;let n=c.n;for(const id of fTierFish37(c.tier)){const u=Math.min(n,S.items[id]);addItem(id,-u);n-=u;if(!n)break}st.g[k]=t+1;toast(`${FGN37[t+1]}${FGEAR37.find(x=>x.k===k).n}完成！`);save();drawModal()};
ACT.fBaitBuy37=function(v){const B=FBAIT37.find(x=>x.id===v);if(!B||!B.g)return;if(lifeLv6('f')<B.lv){toast(`釣魚 Lv.${B.lv} 才能買`);return}const c=B.g*5;if(S.gold<c){toast('金幣不足');return}S.gold-=c;addItem(B.id,5);toast(`買了${B.n}×5`);save();drawModal()};
ACT.fBaitMk37=function(){if(lifeLv6('f')<30){toast('釣魚 Lv.30 才能製作');return}const L=fTierFish37(3);if(!L.length||S.gold<300){toast('需要珍貴的魚 ×1、300 G');return}addItem(L[0],-1);S.gold-=300;addItem('BT337',3);toast('做了星光餌 ×3');save();drawModal()};
ACT.fBaitSel37=function(v){const B=FBAIT37.find(x=>x.id===v);if(!B)return;fSt37().b=B.id;drawModal()};
ACT.fStarRw37=function(v){const i=+v,R=FSTRW37[i],st=fSt37();if(!R||st.sr[i]||fStars37(st)<R[0])return;st.sr[i]=1;const w=R[2];if(w.gold)S.gold+=w.gold;for(const k in (w.items||{}))addItem(k,w.items[k]);
  for(let j=0;j<(w.gem||0);j++){const gid=gmId37(GM37[j%GM37.length][0],Math.min(20,farmZ37()+2));addItem(gid,1)}toast(`圖鑑星等獎勵：${R[1]}`);save();drawModal()};
/* ---------- 畫面 ---------- */
let FTAB37='fish';ACT.fTab37=function(v){FTAB37=String(v);drawModal()};
{const _mv=MV.fish37;MV.fish37=function(){const o=_mv.apply(this,arguments);try{const st=fSt37(),a=S.fw37||0,f=S.fx37;
  if(f){o.b=o.b.replace(/第 (\d+)／14 回合/,`第 $1／${f.tl||14} 回合`).replace(/張力 (\d+)／100/,`張力 $1／${f.cap||100}`).replace('<button class="btn" data-a="fishQuit37">','<button class="btn grow" data-a="fishJerk37">抖竿</button><button class="btn" data-a="fishQuit37">');
    if(f.lord)o.b=o.b.replace(/上鉤的是…… <b class="[^"]*">[^<]*<\/b>（[^）]*）/,`上鉤的是…… <b class="c4">${FLORD37[f.a]}</b>（水域之主）`);
    {const hp=f.hp/f.max,tn=f.t/(f.cap||100),x=Math.round(18+hp*60),sc=f.lord?2.2:1+f.i*.15;const sky=['linear-gradient(#f6c38b,#9fd3e6)','linear-gradient(#8fd0f5,#5fb2df)','linear-gradient(#f39a6b,#7b6fb0)','linear-gradient(#1b2347,#2c3e75)'][fSlot37()];
     const wx=fWea37(f.a),fx=wx===1?'<div style="position:absolute;inset:0;background:repeating-linear-gradient(105deg,transparent 0 6px,rgba(255,255,255,.25) 6px 7px);opacity:.6"></div>':wx===2?'<div style="position:absolute;inset:0;background:rgba(230,235,245,.35)"></div>':'';
     const scene=`<style>@keyframes fbob{0%,100%{transform:translateY(0)}50%{transform:translateY(${f.warn?'-7px':'-3px'})}}@keyframes fswim{0%,100%{transform:translateX(0) scale(${sc})}50%{transform:translateX(${f.warn?'-14px':'-5px'}) scale(${sc})}}</style>
      <div style="position:relative;height:150px;border-radius:12px;overflow:hidden;background:${sky};margin:4px 0">${fx}
       <div style="position:absolute;left:0;right:0;bottom:0;height:62%;background:linear-gradient(#3d8fb8,#1d4f73)"></div>
       <svg style="position:absolute;inset:0;width:100%;height:100%" viewBox="0 0 354 150" preserveAspectRatio="xMidYMid slice">
        <defs><linearGradient id="fwv37" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#bfe6ff" stop-opacity=".55"/><stop offset="1" stop-color="#bfe6ff" stop-opacity="0"/></linearGradient>
         <radialGradient id="fgl37"><stop offset="0" stop-color="#ffe08a" stop-opacity=".8"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></radialGradient></defs>
        <path d="M0 58 Q 25 55 50 58 T 100 58 T 150 58 T 200 58 T 250 58 T 300 58 T 354 58" stroke="url(#fwv37)" stroke-width="3" fill="none"><animate attributeName="d" dur="3s" repeatCount="indefinite" values="M0 58 Q 25 55 50 58 T 100 58 T 150 58 T 200 58 T 250 58 T 300 58 T 354 58;M0 58 Q 25 61 50 58 T 100 58 T 150 58 T 200 58 T 250 58 T 300 58 T 354 58;M0 58 Q 25 55 50 58 T 100 58 T 150 58 T 200 58 T 250 58 T 300 58 T 354 58"/></path>
        <rect x="0" y="50" width="42" height="7" rx="1.5" fill="#7a5230"/><rect x="0" y="50" width="42" height="2" fill="#9a6c40"/><rect x="6" y="57" width="3" height="22" fill="#5a3a20"/><rect x="26" y="57" width="3" height="22" fill="#5a3a20"/>
        <g transform="translate(22 50) scale(1.3)"><ellipse cx="0" cy="-2" rx="6" ry="2" fill="rgba(0,0,0,.25)"/><path d="M-5 -2 Q -6 -14 0 -16 Q 6 -14 5 -2 Z" fill="#3e6a8f"/><circle cx="0" cy="-20" r="5.2" fill="#f2d2b0"/><path d="M-7 -21 Q 0 -30 7 -21 Z" fill="#c89a4a"/><rect x="-7.5" y="-22" width="15" height="2" rx="1" fill="#a87a32"/>
         <path d="M3 -12 Q ${10+tn*4} ${-30+tn*10} ${24} ${-34+tn*14}" stroke="#6b4a2a" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>
        <path d="M53 ${6+tn*18} Q ${(53+x*3.54)/2} ${6+tn*18+(1-tn)*44} ${x*3.54} 57" stroke="${tn>=.7?'#ff6b5b':'#f5f0e0'}" stroke-width="${tn>=.7?1.2:.7}" fill="none"${tn>=.85?' stroke-dasharray="3 1.5"':''}/>
        <g transform="translate(${x*3.54} 57)"><g style="animation:fbob ${f.warn?.35:1.2}s infinite"><ellipse cx="0" cy="0" rx="3.2" ry="4" fill="#fff"/><path d="M-3.2 0 A3.2 4 0 0 1 3.2 0 Z" fill="#e53935"/><rect x="-.5" y="-7" width="1" height="3.5" fill="#333"/></g>
         <ellipse cx="0" cy="3" rx="6" ry="1.6" fill="none" stroke="#e8f6ff" stroke-opacity=".7" stroke-width=".6"><animate attributeName="rx" values="3;${f.warn?14:9}" dur="${f.warn?.6:1.6}s" repeatCount="indefinite"/><animate attributeName="stroke-opacity" values=".8;0" dur="${f.warn?.6:1.6}s" repeatCount="indefinite"/></ellipse></g>
        <g transform="translate(${Math.min(330,x*3.54+20)} 98) scale(${sc})"><g style="animation:fswim ${f.warn?.4:1.6}s infinite">${f.lord?'<ellipse cx="0" cy="0" rx="26" ry="12" fill="url(#fgl37)"/>':''}<path d="M-14 0 Q -4 -7 8 -3 Q 13 0 8 3 Q -4 7 -14 0 Z M8 0 L16 -6 L15 0 L16 6 Z" fill="${f.lord?'#2b2410':'#0d2a3d'}" fill-opacity="${f.lord?.85:.55}"/></g></g>
        ${f.warn?`<g fill="#e8f6ff" opacity=".85"><circle cx="${x*3.54-6}" cy="52" r="1.2"><animate attributeName="cy" values="56;46;56" dur=".5s" repeatCount="indefinite"/></circle><circle cx="${x*3.54+7}" cy="53" r="1"><animate attributeName="cy" values="56;48;56" dur=".42s" repeatCount="indefinite"/></circle></g>`:''}
       </svg>
       <div style="position:absolute;right:6px;top:6px;font-size:11px;background:rgba(0,0,0,.35);padding:2px 6px;border-radius:8px">${FWX37[fSlot37()]}・${FWW37[wx]}</div></div>`;
     o.b=o.b.replace(/(<span class="sub">魚的體力)/,scene+'$1')}
    o.b=o.b.replace('<p class="sub">魚稍微安靜下來了。</p>',`<p class="sub">魚稍微安靜下來了。現在<b>抖竿</b>效果最好。${f.per?`（這條魚${FPER37[f.per]}）`:''}</p>`);return o}
  const tabs=`<div class="tabs">${[['fish','釣魚'],['gear','釣具'],['dex','圖鑑星等']].map(([k,n])=>`<button class="${FTAB37===k?'on':''}" data-a="fTab37" data-v="${k}">${n}</button>`).join('')}</div>`;
  const cond=`<span class="sub">現在：${FWX37[fSlot37()]}・${FWW37[fWea37(a)]}　水域熟練度 Lv.${fMastL37(st.m[a])}${fMastL37(st.m[a])>=5?'（星光餌可能引出水域之主）':'（Lv.5 起可能遇到水域之主）'}</span>`;
  if(FTAB37==='gear'){const own=k=>S.items[k]||0;let h=`<div class="gsec"><b>釣具</b><span class="sub">釣具只會讓收線更順，用各地的魚和金幣升級。</span><div class="list">${FGEAR37.map(G=>{const t=st.g[G.k]||0,c=fGearCost37(t);return `<div class="item"><span class="grow"><b>${FGN37[t]}${G.n}</b> <small class="sub">${G.fx(t)}${t<4?`　→ ${FGN37[t+1]}：${G.fx(t+1)}　需要 ${c.g} G、${FT37[c.tier][0]}的魚 ×${c.n}`:'　（最高級）'}</small></span>${t<4?`<button class="btn sm" data-a="fGear37" data-v="${G.k}">升級</button>`:''}</div>`}).join('')}</div></div>`;
    h+=`<div class="gsec"><b>魚餌</b><span class="sub">選好的魚餌會優先使用（用完改用一般魚餌）。</span><div class="list">${FBAIT37.map(B=>`<div class="item"><span class="grow"><b>${B.n}</b> ×${own(B.id)} <small class="sub">${B.d}${B.lv?`・釣魚 Lv.${B.lv}`:''}</small></span><button class="btn sm ${fBait37()===B.id?'pri':''}" data-a="fBaitSel37" data-v="${B.id}">${fBait37()===B.id?'使用中':'使用'}</button>${B.g?`<button class="btn sm" data-a="fBaitBuy37" data-v="${B.id}">買 5 個（${B.g*5} G）</button>`:''}${B.id==='BT337'?'<button class="btn sm" data-a="fBaitMk37" data-v="1">製作 ×3（珍貴的魚＋300 G）</button>':''}</div>`).join('')}</div></div>`;
    o.b=o.b.replace(/<div class="gsec"><b>水域<\/b>[\s\S]*$/,tabs+h);return o}
  if(FTAB37==='dex'){const s=fStars37(st);let h=`<div class="gsec"><b>圖鑑星等 ${s}／${FW37.length*fNSp37()*3}</b><span class="sub">每種魚：釣到 ★、超過標準尺寸 1.15 倍 ★★、1.25 倍 ★★★（金冠）。</span><div class="list">${FSTRW37.map((R,i)=>`<div class="item"><span class="grow">${R[0]} 星：${R[1]}</span>${st.sr[i]?'<small class="sub">已領</small>':`<button class="btn sm" data-a="fStarRw37" data-v="${i}" ${s>=R[0]?'':'disabled'}>領取</button>`}</div>`).join('')}</div></div>`;
    h+=FW37.map(([w,L],aa)=>`<div class="gsec"><b>${w}</b><small class="sub">熟練度 Lv.${fMastL37(st.m[aa])}</small>${[...L,FLORD37[aa],...(typeof FNEW37!=='undefined'?FNEW37[aa]:[])].map((n,i)=>{const r=st.c[fishId37(aa,i)],b=typeof fBaseS37==='function'?fBaseS37(aa,i):fBase37(aa,i),P=fProf37(aa,i);const star=!r?0:1+(r.max>=Math.round(b*1.15)?1:0)+(r.max>=Math.round(b*1.25)?1:0);
      return `<div class="row"><span class="grow"><b class="${i===5?'c4':FT37[fTi37(i)][2]}">${r?n:'？？？'}</b> ${'★'.repeat(star)}${'☆'.repeat(3-star)}${typeof fShTag37==='function'?fShTag37(st,fishId37(aa,i)):''}　<small class="sub">${i===5?'水域之主・星光餌・熟練度 5':FT37[fTi37(i)][0]+(i>=6&&typeof fCondTx37==='function'?'・限定 '+fCondTx37(i):'')}${r?`・最大 ${r.max} cm（金冠 ${Math.round(b*1.25)}）`:''}${r&&(P.tm>=0||P.wx>=0)?`・喜歡${P.tm>=0?FWX37[P.tm]:''}${P.wx>=0?FWW37[P.wx]+'天':''}`:''}${r&&P.per?`・${FPER37[P.per]}`:''}</small></span></div>`}).join('')}</div>`).join('');
    o.b=o.b.replace(/<div class="gsec"><b>水域<\/b>[\s\S]*$/,tabs+h);return o}
  o.b=o.b.replace('<div class="gsec"><b>水域</b>',tabs+'<div class="gsec"><b>水域</b>').replace(/(<span class="sub">魚餌 )(\d+)( 個)/,`<span class="sub">${FBAIT37.find(x=>x.id===fBait37()).n} ${S.items[fBait37()]||0}$3・`).replace(/<button class="btn pri grow" data-a="fishCast37"[^>]*>/,'<button class="btn pri grow" data-a="fishCast37" '+((S.items[fBait37()]||0)?'':'disabled')+'>').replace(/(<div class="gsec"><b>[^<]*<\/b><span class="sub">[^<]*釣魚 Lv\.\d+<\/span>)/,'$1'+cond);
  o.b=o.b.replace(/(<b class="(c\d)">)([^<]+)(<\/b>　<small class="sub">)(普通|少見|稀有|珍貴|傳說)/g,(m0,p1,c,n,p4,t)=>{const i=FT37.findIndex(x=>x[0]===t),P=fProf37(a,i),r=(st.c[fishId37(a,i)]||{}).n;return p1+n+p4+t+(r&&(P.tm>=0||P.wx>=0)?`・喜歡${P.tm>=0?FWX37[P.tm]:''}${P.wx>=0?FWW37[P.wx]+'天':''}`:'')})}catch(e){}return o}}
