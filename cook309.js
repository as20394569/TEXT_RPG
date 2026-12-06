/* ====== 3.0.9 創意廚房：把 3 樣食材放進鍋裡，試出 30 道創意料理；廚師等級給線索；每日客人點菜；料理圖鑑獎勵 ======
   料理只拿來賣、交客人、收集；不影響戰鬥數值（不改主遊戲難度）。 */
const KING37=['ING01','ING02','ING03','ING04','ING05','ING06','HC370','HC371','HC372','HC373','HC374','HC375'];
const KICO37=['🥬','🥩','🌿','🐟','🌾','🍄','🥦','🌻','🌰','🌙','🌸','🌈'];
const KRCP37=[['田園沙拉','🥗',[0,0,2],1],['香煎肉排','🍖',[1,1,2],1],['鹽烤河魚','🍢',[2,3,3],1],['野菇燉飯','🍚',[4,5,5],1],['農家炒菜','🥘',[0,0,1],1],['麥片粥','🥣',[0,4,4],1],
 ['漁夫湯','🍲',[0,3,5],2],['獵人派','🥧',[1,4,5],2],['香草烤雞','🍗',[1,2,4],2],['鮮魚三明治','🥪',[0,3,4],2],['森林濃湯','🍵',[0,2,5],2],['肉丸麵','🍝',[1,1,4],2],
 ['冒險者便當','🍱',[0,1,4],3],['河鮮燉菇','🦐',[3,5,5],3],['草本茶凍','🍮',[2,2,4],3],['煙燻魚排','🐠',[1,3,3],3],['王都燉肉','🥩',[1,1,5],3],['豐收披薩','🍕',[0,4,5],3],
 ['翠玉炒肉','🥡',[1,6,6],4],['金穗香料魚','🐡',[2,3,7],4],['麥香菇濃湯','🥫',[0,8,8],4],['月光蒸魚','🌕',[2,3,9],4],['花菇甜點','🧁',[2,4,10],4],['彩虹麵包','🍞',[4,11,11],4],
 ['精靈宴','🎂',[6,7,10],5],['龍騎士全餐','🍛',[1,8,11],5],['星夜火鍋','🍜',[3,9,11],5],['王宮花園盤','🌺',[6,10,10],5],['七彩冰淇淋','🍨',[9,10,11],5],['蒼藍誓約料理','💠',[7,9,10],5]];
const KTIERLV37=[0,1,6,12,18,25];/* 第 t 級料理：廚師等級 ≥ 這個才能做出來 */
const KCUS37=['旅人艾琳','鐵匠學徒','吟遊詩人','巡邏兵','貴族小姐','矮人商隊','魔法學院生','漁村老爺爺','騎士團長','神秘的旅客'];
const KPAY37=[0,150,300,600,1000,1600];/* 客人付的錢（依料理星級；料理本身賣店價很低，避免買食材→做菜→賣錢無限賺） */
const KRW37=[[5,3000],[10,6000],[20,15000],[30,40000]];
(function(){try{KRCP37.forEach((r,i)=>{ITEMS['CK37'+i]={n:r[0],d:`創意料理（第 ${r[3]} 級）。可以賣錢或交給瑪莎旅店的客人`,sell:[0,10,15,20,70,150][r[3]],mat:1,v6:1}});ITEMS.CKX37={n:'黑暗料理',d:'失敗的料理……看起來不太能吃',sell:1,mat:1,v6:1};
 ACH.push({id:'ck_10',cat:'生活',n:'創意廚師',d:'發現 10 道創意料理',c:()=>kitN37()>=10},{id:'ck_30',cat:'生活',n:'料理之神',d:'發現全部 30 道創意料理',rw:{gold:20000},c:()=>kitN37()>=30},
  {id:'ck_cus50',cat:'生活',n:'旅店的招牌',d:'招待 50 位客人',c:()=>((S.ck37||{}).cs||0)>=50});
 NPCTABS.inn[0][1].splice(2,0,['kit','創意廚房'])}catch(e){}})();
const kit37=()=>{S.ck37=S.ck37||{b:{},cs:0};return S.ck37};
const kitN37=()=>Object.keys((S.ck37||{}).b||{}).length;
const kitKey37=a=>a.slice().sort((x,y)=>x-y).join(',');
const kitFind37=a=>KRCP37.findIndex(r=>kitKey37(r[2])===kitKey37(a));
const kitHint37=i=>{const t=KRCP37[i][3],L=lifeLv6('c');return Math.max(0,Math.min(3,Math.floor((L-KTIERLV37[t])/4)+((kit37().b[i])?3:0)))};
let KSEL37=[];
ACT.kit37Sel=function(v){const k=+v;if(String(v)==='x'){KSEL37=[];drawModal();return}if(!(k>=0&&k<KING37.length)||KSEL37.length>=3)return;const use=KSEL37.filter(x=>x===k).length;if((S.items[KING37[k]]||0)<=use){toast('食材不夠');return}KSEL37.push(k);drawModal()};
ACT.kit37Cook=function(){const sel=KSEL37.slice();KSEL37=[];if(sel.length!==3||busy8()){drawModal();return}const need={};sel.forEach(k=>need[KING37[k]]=(need[KING37[k]]||0)+1);
  for(const id in need)if((S.items[id]||0)<need[id]){toast('食材不夠');drawModal();return}for(const id in need)addItem(id,-need[id]);const C=kit37(),i=kitFind37(sel),L=lifeLv6('c');
  if(i<0||L<KTIERLV37[KRCP37[i][3]]){addItem('CKX37',1);C.last={x:1,why:i<0?'這個組合不對':'廚藝還不夠，火候沒抓好'};try{lifeGain6('c',2)}catch(e){}toast('冒出黑煙……做出了黑暗料理');save();drawModal();return}
  const t=KRCP37[i][3],n=L>=KTIERLV37[t]+15?2:1,nw=!C.b[i];addItem('CK37'+i,n);C.b[i]=1;C.last={i,n,nw};try{lifeGain6('c',5*t+(nw?20:0))}catch(e){}
  toast(nw?`🎉 新料理！${KRCP37[i][0]}`:`做好了 ${KRCP37[i][0]} ×${n}`);save();drawModal()};
function kitCus37(){const day=twDS(),R=prng37(hs37((S.name||'')+'|kit|'+day)),L=lifeLv6('c'),pool=KRCP37.map((_,i)=>i).filter(i=>L>=KTIERLV37[KRCP37[i][3]]);const out=[];
  for(let j=0;j<3&&pool.length;j++){const i=pool.splice(Math.floor(R()*pool.length),1)[0];out.push({i,who:KCUS37[Math.floor(R()*KCUS37.length)]})}return {day,L:out}}
ACT.kit37Serve=function(v){const j=+v,O=kitCus37(),o=O.L[j],C=kit37();if(!o)return;C.cd=C.cd&&C.cd.day===O.day?C.cd:{day:O.day,done:[]};if(C.cd.done.includes(j))return;
  if((S.items['CK37'+o.i]||0)<1){toast('還沒有這道料理');return}addItem('CK37'+o.i,-1);C.cd.done.push(j);C.cs=(C.cs||0)+1;const g=KPAY37[KRCP37[o.i][3]];S.gold+=g;try{lifeGain6('c',10)}catch(e){}toast(`${o.who}：太好吃了！（+${g} G）`);save();drawModal()};
ACT.kit37Rw=function(v){const j=+v,R=KRW37[j],C=kit37();C.rw=C.rw||{};if(!R||C.rw[j]||kitN37()<R[0])return;C.rw[j]=1;S.gold+=R[1];toast(`料理圖鑑獎勵 +${R[1]} G`);save();drawModal()};
/* ---------- 畫面 ---------- */
NPCBODY.inn.kit=function(){const C=kit37(),L=lifeLv6('c'),last=C.last;
  const slots=[0,1,2].map(s=>{const k=KSEL37[s];return `<div style="width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:28px;background:${k!=null?'rgba(255,240,200,.18)':'rgba(255,255,255,.05)'};border:2px dashed ${k!=null?'#f0c060':'#555'}">${k!=null?KICO37[k]:''}</div>`}).join('');
  const full=KSEL37.length===3;
  const pot=`<div style="position:relative;margin:8px auto;width:220px;height:150px">
    <style>@keyframes kb37{0%{transform:translateY(0);opacity:.9}100%{transform:translateY(-60px);opacity:0}}@keyframes kf37{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.25)}}</style>
    ${full?[0,1,2,3,4].map(b=>`<div style="position:absolute;left:${50+b*30}px;top:40px;width:10px;height:10px;border-radius:50%;background:rgba(255,255,255,.6);animation:kb37 ${1+b*.3}s infinite ${b*.2}s"></div>`).join(''):''}
    <div style="position:absolute;left:30px;top:50px;width:160px;height:70px;border-radius:0 0 80px 80px;background:linear-gradient(#555,#222);box-shadow:inset 0 6px 0 #777"></div>
    <div style="position:absolute;left:24px;top:44px;width:172px;height:14px;border-radius:7px;background:${full?'linear-gradient(90deg,#c87a2a,#f0c060,#c87a2a)':'#444'}"></div>
    <div style="position:absolute;left:70px;top:122px;width:80px;height:24px;display:flex;justify-content:space-around;font-size:20px">${['🔥','🔥','🔥'].map(f=>`<span style="display:inline-block;transform-origin:bottom;animation:kf37 .6s infinite">${f}</span>`).join('')}</div></div>`;
  const shelf=`<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px">${KING37.map((id,k)=>{const n=(S.items[id]||0)-KSEL37.filter(x=>x===k).length;return `<button class="btn" style="padding:4px 0;display:flex;flex-direction:column;align-items:center" data-a="kit37Sel" data-v="${k}" ${n>0&&!full?'':'disabled'}><span style="font-size:22px">${KICO37[k]}</span><small>${ITEMS[id].n}</small><small class="sub">${Math.max(0,n)}</small></button>`}).join('')}</div>`;
  const res=last?`<div class="gsec" style="text-align:center">${last.x?`<div style="font-size:40px">${(typeof ARTSET!=='undefined'&&ARTSET&&ARTSET.has('dish_x'))?aimg317('dish_x','🌫️'):'🌫️'}</div><b>黑暗料理</b><span class="sub">${last.why}</span>`:`<div style="font-size:44px">${KRCP37[last.i][1]}</div><b>${last.nw?'🎉 新發現！':''}${KRCP37[last.i][0]} ×${last.n}</b>`}</div>`:'';
  const O=kitCus37(),done=C.cd&&C.cd.day===O.day?C.cd.done:[];
  const cus=`<div class="gsec"><b>今天的客人</b><span class="sub">交出點的料理，依料理星級付錢（★1 150 G ～ ★5 1600 G）。已招待 ${C.cs||0} 位。</span><div class="list">${O.L.map((o,j)=>{const r=KRCP37[o.i],have=S.items['CK37'+o.i]||0;return `<div class="item"><span style="font-size:26px;margin-right:6px">${C.b[o.i]?r[1]:'❔'}</span><span class="grow"><b>${o.who}</b>　<small class="sub">想吃「${r[0]}」（持有 ${have}）</small></span>${done.includes(j)?'<small class="sub">已招待</small>':`<button class="btn sm" data-a="kit37Serve" data-v="${j}" ${have?'':'disabled'}>上菜</button>`}</div>`}).join('')||'<span class="sub">廚藝再高一點，客人就會上門。</span>'}</div></div>`;
  const book=`<div class="gsec"><b>料理圖鑑 ${kitN37()}／30</b><span class="sub">廚藝（料理）等級 ${L}。等級越高，越多食材線索會亮起；第 4、5 級料理要用雜交作物。</span>
    <div class="row wrap">${KRW37.map((x,j)=>(C.rw||{})[j]?`<span class="tag ok">${x[0]} 道 ✓</span>`:`<button class="btn sm" data-a="kit37Rw" data-v="${j}" ${kitN37()>=x[0]?'':'disabled'}>${x[0]} 道：${x[1]} G</button>`).join('')}</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-top:6px">${KRCP37.map((r,i)=>{const g=C.b[i],h=kitHint37(i),lock=L<KTIERLV37[r[3]];return `<div style="padding:6px;border-radius:8px;text-align:center;background:${g?'rgba(255,230,160,.12)':'rgba(255,255,255,.04)'}"><div style="font-size:26px;${g?'':'filter:grayscale(1) brightness(.4)'}">${r[1]}</div><small><b>${g?r[0]:'？？？'}</b></small><div style="font-size:14px">${r[2].map((k,q)=>q<h?KICO37[k]:'❔').join('')}</div><small class="sub">${'★'.repeat(r[3])}${lock?`・廚藝 ${KTIERLV37[r[3]]}`:''}</small></div>`}).join('')}</div></div>`;
  return `<div class="gsec"><b>鍋子</b><span class="sub">三樣食材丟進鍋子，看看會變出什麼！配方不對就是黑暗料理。</span><div style="display:flex;justify-content:center;gap:10px;margin:6px 0">${slots}</div>${pot}
   <div class="row"><button class="btn pri" data-a="kit37Cook" data-v="1" ${full&&!busy8()?'':'disabled'}>開火！</button><button class="btn" data-a="kit37Sel" data-v="x" ${KSEL37.length?'':'disabled'}>倒掉重選</button></div>${shelf}</div>`+res+cus+book};
/* 線上模組會重設旅店分頁：每次開旅店前確保有「創意廚房」 */
{const _mi=MV.inn;MV.inn=function(){try{const g=NPCTABS.inn&&NPCTABS.inn[0];if(g&&!g[1].some(x=>x[0]==='kit'))g[1].splice(2,0,['kit','創意廚房'])}catch(e){}return _mi.apply(this,arguments)}}
