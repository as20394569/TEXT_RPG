/* ====== 3.2.5 釣魚加深
   ① 每片水域多 6 種「限定魚」（清晨／雨天／夜晚／霧天／黃昏／夜晚下雨才會出現），60 → 120 種
   ② 異色魚：每次釣到約 1/200 機率是異色，圖鑑另外收集
   ③ 每週釣魚大賽：指定一種魚，比本週釣到的最大尺寸，銅／銀／金領獎
   ④ 互動：拋竿後要看浮標——輕輕抖是試探，整個沉下去才拉竿；拉錯時機魚會跑掉
           搏鬥時魚會往左或往右衝，往反方向收線最有效
   ⑤ 每片水域的背景換成該地區的風景，水色與時段光線也不同
   亂數只在 ACT 內使用（伺服器重播一致）；畫面函式不寫存檔。 ====== */
const FNEW37=[['晨光香魚','雨紋鱥','夜光鯰','霧白鰷','夕霞鯛','星河錦鯉'],['晨霧泥鰍','雨林鬥魚','夜螢魚','濃霧鱧','暮色鱸','月影古鱘'],
 ['白晝洞鰍','滴水鯉','夜光盲鰻','霧礦鯰','黃昏晶蟹','深夜鑽石魚'],['晨冰鱒','雪雨鮭','極夜鱈','霜霧白魚','暮雪鱸','北極星鱘'],
 ['晨哨鯉','雨鐵鯰','夜巡鰻','霧城鱸','黃昏影魚','午夜黑鱘'],['早市鯽','雨巷鱸','夜燈鯉','霧橋鰷','夕陽金魚','月下錦鯉'],
 ['晨鐘鯰','水滴鰻','燭光鯉','霧墨鯽','暮光鰷','星夜古龜'],['晨湯鱒','雨霧鯉','夜火鰻','蒸霧鱸','夕焰鯛','星火龍鯉'],
 ['晨暗魚','雨淵鰻','無光夜魚','霧淵鯰','暮紫魚','永夜深淵鱘'],['晨星鱒','雨誓鯉','夜蒼鱸','霧門鯽','黃昏晶鱗魚','蒼月古鯉']];
/* 第 7～12 種的條件：tm 時段（0 清晨 1 白天 2 黃昏 3 夜晚）、wx 天氣（0 晴 1 雨 2 霧） */
const FCOND37=[{tm:0},{wx:1},{tm:3},{wx:2},{tm:2},{tm:3,wx:1}];
const fCondTx37=s=>{const c=FCOND37[s-6]||{};return [c.tm!=null?FWX37[c.tm]:'',c.wx!=null?FWW37[c.wx]+'天':''].filter(Boolean).join('＋')};
const fCondOk37=(a,s)=>{const c=FCOND37[s-6];if(!c)return false;return (c.tm==null||c.tm===fSlot37())&&(c.wx==null||c.wx===fWea37(a))};
const fBaseS37=(a,s)=>fBase37(a,fTi37(s));
(function(){try{FNEW37.forEach((L,a)=>L.forEach((n,k)=>{const s=k+6,ti=fTi37(s);ITEMS[fishId37(a,s)]={n,d:`${FT37[ti][0]}的魚（${FW37[a][0]}）。限定：${fCondTx37(s)}`,sell:Math.round((6+6*a)*[1,2,4,9,25][ti]*1.3),mat:1,v6:1,fish37:{a,i:s}}}))}catch(e){console.error(e)}})();
/* ---------- 抽魚：同稀有度、條件符合的限定魚有 45% 換上來 ---------- */
{const _fn=fishNew37;fishNew37=function(a){const f=_fn.apply(this,arguments);try{if(f&&!f.lord&&f.i<5){const c=[];for(let s=6;s<12;s++)if(fTi37(s)===f.i&&fCondOk37(a,s))c.push(s);
  if(c.length&&Math.random()<.45){f.sp=c[Math.floor(Math.random()*c.length)];f.hp=f.max=Math.round(f.max*1.1)}}}catch(e){}return f}}
/* ---------- 互動：等待浮標 → 拉竿 ---------- */
{const _c=ACT.fishCast37;ACT.fishCast37=function(){const had=S.fx37;const r=_c.apply(this,arguments);try{const f=S.fx37;if(f&&f!==had&&!f.ph){f.ph='wait';f.nb=Math.floor(Math.random()*4);f.sig='calm';f.warn=false;f.log=['拋竿！浮標靜靜浮在水面上……'];save();drawModal()}}catch(e){}return r}}
ACT.fishWait37=function(){const f=S.fx37;if(!f||(f.ph!=='wait'&&f.ph!=='bite'))return;
  if(f.ph==='bite'){S.fx37=null;toast('猶豫太久，魚把餌吃掉跑了');try{lifeGain6('f',1)}catch(e){}save();drawModal();return}
  if(f.nb>0){f.nb--;f.sig='nib';f.log=[['浮標輕輕抖了一下……','咚……浮標晃了晃','有東西在碰餌……'][Math.floor(Math.random()*3)]]}else{f.ph='bite';f.sig='bite';f.log=['浮標整個沉下去了！']}save();drawModal()};
ACT.fishHook37=function(){const f=S.fx37;if(!f||(f.ph!=='wait'&&f.ph!=='bite'))return;
  if(f.ph==='wait'){S.fx37=null;toast(f.sig==='nib'?'太早拉竿，魚被嚇跑了':'還沒有魚咬餌，魚餌白費了');save();drawModal();return}
  f.ph='fight';f.hp=Math.round(f.hp*.85);f.dir=Math.random()<.5?-1:1;f.log=['漂亮！一拉就鉤住了（魚的體力 -15%）'];fishWarn37(f);save();drawModal()};
for(const k of ['fishReel37','fishLet37','fishJerk37']){const _a=ACT[k];if(typeof _a!=='function')continue;ACT[k]=function(){const f=S.fx37;if(f&&f.ph&&f.ph!=='fight')return;return _a.apply(this,arguments)}}
/* 搏鬥：每回合魚換方向；往反方向收線 +40% 傷害，順著拉只有 60% 而且張力多 6 */
{const _w=fishWarn37;fishWarn37=function(f){const r=_w.apply(this,arguments);try{if(f&&f.ph==='fight')f.dir=Math.random()<.5?-1:1}catch(e){}return r}}
{const _r=ACT.fishReel37;ACT.fishReel37=function(v){const f=S.fx37,side=v==='L'?-1:v==='R'?1:0;if(!f||f.ph!=='fight'||!side)return _r.apply(this,arguments);const h0=f.hp,dir=f.dir||0;
  const r=_r.apply(this,arguments);try{if(S.fx37===f&&dir){const d=h0-f.hp,k=Math.round(d*.4);
    if(side===-dir&&k>0){f.hp=Math.max(0,f.hp-k);f.log=[(f.log||[]).join('')+`　逆向拉竿！再 -${k}`];if(f.hp<=0){fishEnd37(f,true);save();drawModal();return r}}
    else if(side===dir){f.hp=Math.min(f.max,f.hp+k);f.t=Math.min(f.cap||100,f.t+6);f.log=[(f.log||[]).join('')+'　順著魚拉，使不上力'];if(f.t>=(f.cap||100)){fishEnd37(f,false);save();drawModal();return r}}
    save();drawModal()}}catch(e){}return r}}
/* ---------- 異色魚、大賽紀錄 ---------- */
const fWeek37=()=>typeof abW==='function'?abW():Math.floor(fNow37()/6048e5);
function fTour37(){const w=fWeek37(),open=FW37.map((_,a)=>a).filter(a=>fwOpen37(a));const a=open[hs37('ft'+w)%open.length],s=[0,1,2,3,4,6,7,8,9,10][hs37('fs'+w)%10];return {w,a,s,id:fishId37(a,s)}}
{const _fe=fishEnd37;fishEnd37=function(f,ok){const st=fSt37();if(ok)st.lc=null;const r=_fe.apply(this,arguments);try{if(ok&&st.lc){const id=st.lc.id;
    if(Math.random()<1/200){st.sh=st.sh||{};st.sh[id]=(st.sh[id]||0)+1;st.lc.sh=1;toast(`✨ 異色！這條${ITEMS[id]?ITEMS[id].n:'魚'}顏色不一樣！`)}
    const T=fTour37();if(id===T.id){if(!st.tw||st.tw.w!==T.w)st.tw={w:T.w,cm:0};if(st.lc.cm>st.tw.cm)st.tw.cm=st.lc.cm}}}catch(e){}return r}}
const FTRW37=[[1,'銅牌',{items:{BAIT37:15,BT137:5}}],[1.15,'銀牌',{items:{BAIT37:25,BT237:5,BT337:2}}],[1.25,'金牌',{items:{BAIT37:40,BT237:8,BT337:5},gem1:1}]];   /* 3.2.22：大賽不給金幣；晶石只在第一次拿金牌時給 */
function fTourRk37(st){const T=fTour37();if(!st.tw||st.tw.w!==T.w||!st.tw.cm)return -1;const b=fBaseS37(T.a,T.s);let k=-1;FTRW37.forEach((x,j)=>{if(st.tw.cm>=Math.round(b*x[0]))k=j});return k}
ACT.fTour37=function(){const st=fSt37(),T=fTour37(),k=fTourRk37(st);if(k<0||st.tc===T.w)return;st.tc=T.w;const w=FTRW37[k][2];S.gold+=w.gold||0;for(const i in (w.items||{}))addItem(i,w.items[i]);
  const ng=(w.gem||0)+(w.gem1&&!st.tg1?1:0);if(w.gem1)st.tg1=1;for(let j=0;j<ng;j++){const gid=gmId37(GM37[j%GM37.length][0],Math.min(20,farmZ37()+2));addItem(gid,1)}toast(`釣魚大賽 ${FTRW37[k][1]}！`);save();drawModal()};
const fShTag37=(st,id)=>st&&st.sh&&st.sh[id]?' <span style="color:#ffd76a" title="異色">✨</span>':'';
/* ---------- 畫面 ---------- */
const FWATER37=[['#58b4d6','#1e6a8c'],['#5f8a6a','#24453a'],['#4c6f8a','#1a2c3d'],['#9fd8ef','#4a87b0'],['#3d4a5c','#141b26'],['#6f8fa0','#2c4452'],['#3e5470','#141f33'],['#5fb9b0','#1e6b6a'],['#3b2d5c','#120a24'],['#4f7fb5','#1b335c']];
const FTINT37=['rgba(255,200,150,.18)','rgba(0,0,0,0)','rgba(255,110,60,.28)','rgba(10,20,70,.4)'];
{const _mv=MV.fish37;MV.fish37=function(){const o=_mv.apply(this,arguments);try{if(!o||typeof o.b!=='string')return o;const st=fSt37(),f=S.fx37,a=f?f.a:(S.fw37||0);
  if(f){/* 背景：地區風景＋水色＋時段光線 */
    const bg=(()=>{try{return bgList(AREAS[a])[0]}catch(e){return ''}})(),W=FWATER37[a]||FWATER37[0];
    o.b=o.b.replace('background:linear-gradient(#3d8fb8,#1d4f73)',`background:linear-gradient(${W[0]},${W[1]})`).replace(/(<div style="position:relative;height:150px;[^"]*margin:4px 0">)/,`$1${bg?`<img src="art/${bg}.webp" alt="" style="position:absolute;left:0;top:0;width:100%;height:42%;object-fit:cover;object-position:center 40%">`:''}<div style="position:absolute;left:0;top:0;width:100%;height:42%;background:${FTINT37[fSlot37()]}"></div>`);
    if(f.ph==='wait'||f.ph==='bite'){
      o.b=o.b.replace(/上鉤的是……[\s\S]*?回合/,f.ph==='bite'?'<b style="color:#ff9a5b">浮標整個沉下去了！快拉竿！</b>':'浮標在水面上……看準了再拉竿').replace(/<span class="sub">魚的體力[\s\S]*?<\/p>(<p class="sub">)/,'<p class="sub">輕輕抖動是魚在試探，<b>整個沉下去</b>才是咬住了。太早拉會嚇跑，太晚魚會把餌吃掉。</p>$1')
        .replace(/<div class="row"><button class="btn pri grow" data-a="fishReel37">收線<\/button>[\s\S]*?data-a="fishQuit37">放棄<\/button><\/div>/,`<div class="row"><button class="btn grow" data-a="fishWait37">等待</button><button class="btn pri grow" data-a="fishHook37">拉竿！</button><button class="btn" data-a="fishQuit37">放棄</button></div>`)
        .replace(/(<div style="position:absolute;right:6px;top:6px)/,`<style>@keyframes fnib{0%,100%{transform:translateY(0)}30%{transform:translateY(4px)}60%{transform:translateY(-2px)}}@keyframes fbite{0%{transform:translateY(0) scale(1)}100%{transform:translateY(14px) scale(.6);opacity:.4}}@keyframes fspl{0%{transform:scale(.4);opacity:1}100%{transform:scale(1.6);opacity:0}}</style>${f.sig==='bite'?`<div style="position:absolute;left:74%;top:30%;width:34px;height:34px;margin-left:-6px;border-radius:50%;border:3px solid #fff;animation:fspl .5s ease-out infinite"></div><div style="position:absolute;left:73%;top:8%;font-size:30px;font-weight:900;color:#ffd76a;text-shadow:0 0 8px #ff6a3d,0 2px 0 #000">！</div>`:f.sig==='nib'?`<div style="position:absolute;left:72%;top:16%;font-size:14px;color:#e8f6ff;text-shadow:0 1px 2px #000">咚…</div>`:''}$1`)
        .replace(/<g style="animation:fbob [^"]*">/,`<g style="animation:${f.sig==='bite'?'fbite .35s ease-in forwards':f.sig==='nib'?'fnib .5s ease-in-out 2':'fbob 1.6s infinite'}">`);
    }else if(f.ph==='fight'&&f.dir){const R=f.dir===1;
      o.b=o.b.replace('<button class="btn pri grow" data-a="fishReel37">收線</button>',`<button class="btn ${R?'pri':''} grow" data-a="fishReel37" data-v="L">⬅ 收線</button><button class="btn ${R?'':'pri'} grow" data-a="fishReel37" data-v="R">收線 ➡</button>`)
        .replace(/(<p class="sub">魚稍微安靜下來了。|<p><b style="color:#ff9a5b">魚在拚命掙扎)/,`<p style="margin:2px 0"><b style="color:#7ad0ff">魚往${R?'右':'左'}衝 ${R?'➡':'⬅'}</b>　<span class="sub">往${R?'左':'右'}收線最有效</span></p>$1`)
        .replace(/(<g transform="translate\([^)]*\) scale\()([\d.]+)(\)"><g style="animation:fswim)/,(m,p1,sc,p3)=>R?`${p1}${-sc},${sc}${p3}`:m)}}
  else{/* 主畫面：限定魚清單＋本週大賽 */
    const T=fTour37(),tn=ITEMS[T.id]?ITEMS[T.id].n:'',k=fTourRk37(st),cm=st.tw&&st.tw.w===T.w?st.tw.cm:0,b=fBaseS37(T.a,T.s);
    const tour=`<div class="gsec"><b>🏆 本週釣魚大賽</b><span class="sub">指定魚種：<b>${(st.c[T.id]||{}).n?tn:'？？？'}</b>（${FW37[T.a][0]}${T.s>=6?'・限定 '+fCondTx37(T.s):''}）　比本週釣到的最大尺寸</span>
      <div class="row"><span class="grow">本週最大：<b>${cm||'—'}</b>${cm?' cm':''}　<small class="sub">銅 ${Math.round(b)}／銀 ${Math.round(b*1.15)}／金 ${Math.round(b*1.25)} cm</small></span>${st.tc===T.w?'<small class="sub">已領獎</small>':`<button class="btn sm ${k>=0?'pri':''}" data-a="fTour37" ${k>=0?'':'disabled'}>${k>=0?'領取'+FTRW37[k][1]:'未達標'}</button>`}</div></div>`;
    const lim=`<div class="gsec"><b>限定魚種</b><span class="sub">只在特定時段或天氣出現。現在：${FWX37[fSlot37()]}・${FWW37[fWea37(a)]}</span>${FNEW37[a].map((n,k2)=>{const s=k2+6,id=fishId37(a,s),r=st.c[id],okNow=fCondOk37(a,s);
      return `<div class="row"><span class="grow">${r&&typeof ARTSET!=='undefined'&&ARTSET&&ARTSET.has('item_'+id)?`<img src="art/item_${id}.webp" alt="" style="width:1.6em;height:1.6em;object-fit:contain;vertical-align:-.45em;margin-right:3px">`:''}<b class="${FT37[fTi37(s)][2]}">${r?n:'？？？'}</b>${fShTag37(st,id)}　<small class="sub">${FT37[fTi37(s)][0]}・${fCondTx37(s)}${okNow?'　<b style="color:#7dffb5">現在會出現</b>':''}${r?`・最大 ${r.max} cm`:''}</small></span></div>`}).join('')}</div>`;
    o.b=o.b.replace(/(<div class="gsec"><b>魚種圖鑑<\/b>)/,tour+lim+'$1')}}catch(e){}return o}}
