/* ====== 3.0.3 生活內容：湖畔釣魚 ======
   晨星鎮新增「湖畔」（漁夫老湯）。去過的地區就能在那片水域釣魚（第 1 區一開始就能釣，其他區要打倒前一區的主線首領）。
   玩法（回合制，結果完全由紀錄的動作與種子亂數決定，伺服器重播一致）：
   - 拋竿：消耗 1 個魚餌，依水域與釣魚等級抽一條魚（普通 50／少見 28／稀有 14／珍貴 6／傳說 2）。
   - 每回合選「收線」或「放線」：收線削減魚的體力、張力上升；放線張力下降、魚回一點體力。
   - 魚「拚命掙扎」時收線，張力會暴增；張力到 100 斷線，魚跑掉。14 回合內沒釣上來，魚也會跑掉。
   - 釣到的魚可以賣、上交易所；每片水域 5 種魚全部釣過一次，可以向老湯領收集獎勵。
   生活職業新增「釣魚」：每 10 級收線力量 +2，稀有以上的魚更容易上鉤。 */
const FW37=[['微風草原・晨風小溪',['草原溪鯽','斑紋泥鰍','金鱗鯉','風笛魚','晨星錦鯉']],
 ['迷霧森林・霧沼',['霧沼鯰','青苔鱸','孢子蝦','幽光燈籠魚','樹王古鱘']],
 ['廢棄礦坑・地底湖',['盲眼洞魚','礦石蟹','熔岩鰻','晶鱗魚','鑽岩巨鯰']],
 ['霜雪山脈・冰湖',['冰湖鱒','雪白鮭','霜鬚鱈','極光鱗魚','冰龍鱘']],
 ['黑霧要塞・護城河',['黑霧鰻','鐵甲鯰','影鱗魚','齒輪蟹','霧之鱘王']],
 ['灰石街道・舊運河',['灰石鯉','運河鱸','墓園幽魚','驛站金魚','王冠錦鯉']],
 ['王都地下書庫・地下水道',['書頁魚','墨汁鰻','鏡面魚','封印龜','時之鱘']],
 ['龍之山谷・溫泉',['溫泉鱒','火鱗魚','龍鬚鯉','雷紋鰻','幼龍魚']],
 ['地下裂谷・深淵河',['虛空魚','魔眼鯰','深淵鰻','灰晶蝦','深淵古魚']],
 ['古城・護城湖',['古城鯉','誓約鱸','碎晶魚','蒼藍鱗魚','霧之門守魚']]];
const FT37=[['普通',50,'c0'],['少見',28,'c1'],['稀有',14,'c2'],['珍貴',6,'c3'],['傳說',2,'c4']];
const fishId37=(a,i)=>'FS'+a+(i+1);
const BAIT37={id:'BAIT37',n:'魚餌',price:12};
(function(){try{ITEMS.BAIT37={n:'魚餌',d:'釣魚用。在湖畔向老湯購買',price:BAIT37.price,sell:2,mat:1,v6:1};
  FW37.forEach(([w,L],a)=>L.forEach((n,i)=>{ITEMS[fishId37(a,i)]={n,d:`${FT37[i][0]}的魚（${w}）`,sell:Math.round((6+6*a)*[1,2,4,9,25][i]),mat:1,v6:1,fish37:{a,i}}}))}catch(e){console.error(e)}})();
try{if(!LIFE6.some(x=>x[0]==='f'))LIFE6.push(['f','釣魚','釣','在湖畔釣魚','收線力量 +2／每 10 級，稀有魚更容易上鉤'])}catch(e){}
const fishLvB37=()=>{try{return Math.floor(lifeLv6('f')/10)}catch(e){return 0}};
function fwOpen37(a){return a===0||!!(S&&S.cleared&&S.cleared[a-1])}
function fishSt37(){S.fish37=S.fish37||{c:{},rw:{}};return S.fish37}
function fishPick37(a){const b=fishLvB37(),w=FT37.map((t,i)=>t[1]*(i>=2?1+.15*b:1));let x=Math.random()*w.reduce((s,v)=>s+v,0);for(let i=0;i<5;i++){x-=w[i];if(x<0)return i}return 0}
function fishNew37(a){const i=fishPick37(a),hp=30+18*i+4*a;return {a,i,hp,max:hp,pow:14+5*i,t:25,turn:0,warn:false,log:['浮標一沉——上鉤了！']}}
function fishWarn37(f){f.warn=Math.random()<(.3+.05*f.i)}
function fishEnd37(f,ok){const st=fishSt37(),id=fishId37(f.a,f.i),n=ITEMS[id].n;S.fx37=null;
  if(!ok){toast(f.t>=100?`線斷了，${n}跑掉了`:`${n}掙脫了`);try{lifeGain6('f',1)}catch(e){}return}
  const cm=Math.round((12+f.i*14+f.a*3)*(.8+Math.random()*.5)),rec=st.c[id]||{n:0,max:0},nw=!rec.n;rec.n++;if(cm>rec.max)rec.max=cm;st.c[id]=rec;addItem(id,1);
  try{lifeGain6('f',4+4*f.i)}catch(e){}try{SFX.buff()}catch(e){}toast(`釣到了 ${n}（${cm} cm）${nw?'　新紀錄！':''}`)}
ACT.fishW37=function(v){const a=+v;if(!(a>=0&&a<FW37.length)||!fwOpen37(a)||S.fx37)return;S.fw37=a;drawModal()};
ACT.bait37=function(v){const n=+v===10?10:5,c=n*BAIT37.price;if(S.gold<c){toast('金幣不足');return}S.gold-=c;addItem('BAIT37',n);toast(`買了魚餌×${n}`);save();drawModal()};
ACT.fishCast37=function(){const a=S.fw37||0;if(S.fx37||!fwOpen37(a))return;if((S.items.BAIT37||0)<1){toast('沒有魚餌了');return}addItem('BAIT37',-1);S.fx37=fishNew37(a);fishWarn37(S.fx37);save();drawModal()};
ACT.fishReel37=function(){const f=S.fx37;if(!f)return;f.turn++;const d=11+Math.floor(Math.random()*8)+2*fishLvB37(),up=Math.round(f.pow*(f.warn?3.2:1)+Math.random()*7);
  f.hp=Math.max(0,f.hp-d);f.t=Math.min(100,f.t+up);f.log=[`收線！魚的體力 -${d}，張力 +${up}${f.warn?'（牠正在掙扎！）':''}`];
  if(f.t>=100)fishEnd37(f,false);else if(f.hp<=0)fishEnd37(f,true);else if(f.turn>=14)fishEnd37(f,false);else fishWarn37(f);save();drawModal()};
ACT.fishLet37=function(){const f=S.fx37;if(!f)return;f.turn++;const dn=26+Math.floor(Math.random()*6);f.t=Math.max(0,f.t-dn);f.hp=Math.min(f.max,f.hp+3);f.log=[`放線，張力 -${dn}，魚喘了口氣`];
  if(f.turn>=14)fishEnd37(f,false);else fishWarn37(f);save();drawModal()};
ACT.fishQuit37=function(){if(!S.fx37)return;S.fx37=null;toast('收起釣竿');save();drawModal()};
ACT.fishRw37=function(v){const a=+v,st=fishSt37();if(st.rw[a]||!FW37[a]||!FW37[a][1].every((_,i)=>(st.c[fishId37(a,i)]||{}).n))return;st.rw[a]=1;const g=300*(a+1);S.gold+=g;const gid=gmId37(GM37[a%GM37.length][0],Math.min(20,a+2));addItem(gid,1);toast(`收集獎勵：${g} G、${ITEMS[gid].n}`);save();drawModal()};
MV.fish37=function(){const st=fishSt37(),a=S.fw37||0,f=S.fx37,own=k=>S.items[k]||0,L=FW37[a][1];let b=npcSay('npc_joe','老湯',f?'穩住，看張力！':'釣魚嘛，急不得。看準時機收線就對了。');
  if(f){const n=ITEMS[fishId37(f.a,f.i)].n,tier=FT37[f.i];const bar=(v,c)=>`<div style="height:12px;border-radius:6px;background:rgba(255,255,255,.12);overflow:hidden"><div style="height:100%;width:${Math.max(0,Math.min(100,v))}%;background:${c}"></div></div>`;
    b+=`<div class="gsec"><b>${FW37[a][0]}</b><span class="sub">上鉤的是…… <b class="${tier[2]}">${(st.c[fishId37(f.a,f.i)]||{}).n?n:'？？？'}</b>（${tier[0]}）　第 ${f.turn+1}／14 回合</span>
      <span class="sub">魚的體力 ${f.hp}／${f.max}</span>${bar(f.hp/f.max*100,'#6cc06c')}<span class="sub">張力 ${f.t}／100${f.t>=70?'　<b style="color:#ff7a6b">快斷了！</b>':''}</span>${bar(f.t,f.t>=70?'#ff6b5b':'#f0c060')}
      ${f.warn?'<p><b style="color:#ff9a5b">魚在拚命掙扎！現在收線，張力會暴增。</b></p>':'<p class="sub">魚稍微安靜下來了。</p>'}<p class="sub">${(f.log||[]).join('')}</p>
      <div class="row"><button class="btn pri grow" data-a="fishReel37">收線</button><button class="btn grow" data-a="fishLet37">放線</button><button class="btn" data-a="fishQuit37">放棄</button></div></div>`}
  else{b+=`<div class="gsec"><b>水域</b><div class="row wrap">${FW37.map(([w],i)=>fwOpen37(i)?`<button class="btn sm ${i===a?'pri':''}" data-a="fishW37" data-v="${i}">${w.split('・')[0]}</button>`:'').join('')}</div><span class="sub">打倒該地區前一區的主線首領，就能去那裡的水域釣魚。</span></div>
    <div class="gsec"><b>${FW37[a][0]}</b><span class="sub">魚餌 ${own('BAIT37')} 個　釣魚 Lv.${lifeLv6('f')}</span><div class="row"><button class="btn pri grow" data-a="fishCast37" ${own('BAIT37')?'':'disabled'}>拋竿</button><button class="btn" data-a="bait37" data-v="5">魚餌×5（${5*BAIT37.price} G）</button><button class="btn" data-a="bait37" data-v="10">×10（${10*BAIT37.price} G）</button></div></div>
    <div class="gsec"><b>魚種圖鑑</b>${L.map((n,i)=>{const r=st.c[fishId37(a,i)];return `<div class="row"><span class="grow"><b class="${FT37[i][2]}">${r?n:'？？？'}</b>　<small class="sub">${FT37[i][0]}${r?`・釣過 ${r.n} 次・最大 ${r.max} cm・賣 ${ITEMS[fishId37(a,i)].sell} G`:''}</small></span></div>`}).join('')}
    ${st.rw[a]?'<p class="sub">這片水域的收集獎勵已經領過了。</p>':L.every((_,i)=>(st.c[fishId37(a,i)]||{}).n)?`<button class="btn pri" data-a="fishRw37" data-v="${a}">領取收集獎勵（${300*(a+1)} G＋晶石）</button>`:'<p class="sub">5 種魚全部釣過，可以領收集獎勵。</p>'}</div>`}
  return {t:'湖畔',b}};
{const _vt=vTown;vTown=function(){let h=_vt.apply(this,arguments);try{const i=h.indexOf('<div class="grid2">'),j=i>=0?h.indexOf('</button></div>',i):-1;if(j>=0){const k=j+9;h=h.slice(0,k)+`<button class="fac" data-a="fac" data-v="fish37"><div class="pt">${art('npc_joe','老湯','r34','mini')}</div><div><b>湖畔${S.fx37?' <span class="tag new">!</span>':''}</b><span>釣魚・魚種圖鑑</span></div></button>`+h.slice(k)}}catch(e){}return h}}

/* ====== 3.0.3 生活內容：農田（磨坊主人貝絲） ======
   一開始 3 塊田，最多 8 塊（加購）。選作物 → 種下（付種子錢）→ 等現實時間成熟 → 收成。
   長到一半以後可以「澆水」一次，收成 +1。作物是料理食材（野菜、香草、麥穗、野菇）和製藥用的地區草藥、珍稀草藥，接上瑪莎料理與蜜可製藥。
   生活職業新增「種植」：每 10 級收成 +1；每級成熟時間 -1%（最多 -40%）。時間用伺服器時間（Date 在權威重播中由伺服器提供）。 */
const CROP37=[{n:'野菜',id:'ING01',k:3,min:20,g:10},{n:'香草',id:'ING03',k:3,min:30,g:12},{n:'麥穗',id:'ING05',k:3,min:40,g:12},{n:'野菇',id:'ING06',k:3,min:60,g:15},
  {n:'地區草藥',z:2,k:4,min:120,g:30},{n:'珍稀草藥',z:7,k:2,min:360,g:120,lv:10}];
const PLOT37=[3,4,5,6,7,8],PLOTC37=[500,1500,4000,10000,25000];
try{if(!LIFE6.some(x=>x[0]==='h'))LIFE6.push(['h','種植','農','在農田種作物、收成','收成 +1／每 10 級，成熟時間 -1%／每級'])}catch(e){}
function farm37(){S.farm37=S.farm37||{n:3,p:[],sel:0};const F=S.farm37;while(F.p.length<F.n)F.p.push(null);return F}
function farmZ37(){let z=0;for(let a=1;a<10;a++)if(S.cleared&&S.cleared[a-1])z=a;return z}
function cropOut37(c){return c.id||matId(farmZ37(),c.z)}
function cropCost37(c){return c.z?c.g*(farmZ37()+1):c.g}
function cropMs37(c){const L=(()=>{try{return lifeLv6('h')}catch(e){return 1}})();return Math.round(c.min*60e3*(1-Math.min(40,L-1)/100))}
function plotLeft37(p){return p?Math.max(0,p.t0+p.ms-Date.now()):0}
ACT.farmSel37=function(v){const i=+v;if(!CROP37[i])return;farm37().sel=i;drawModal()};
ACT.farmPlant37=function(v){const F=farm37(),i=+v,c=CROP37[F.sel||0];if(!(i>=0&&i<F.n)||F.p[i]||!c)return;if(c.lv&&lifeLv6('h')<c.lv){toast(`種植 Lv.${c.lv} 才能種`);return}const g=cropCost37(c);if(S.gold<g){toast('金幣不足');return}
  S.gold-=g;F.p[i]={c:F.sel||0,out:cropOut37(c),t0:Date.now(),ms:cropMs37(c),w:0};try{lifeGain6('h',2)}catch(e){}toast(`種下了${c.n}`);save();drawModal()};
ACT.farmWater37=function(v){const F=farm37(),p=F.p[+v];if(!p||p.w||plotLeft37(p)<=0||Date.now()-p.t0<p.ms/2)return;p.w=1;try{lifeGain6('h',2)}catch(e){}toast('澆好水了，收成會多一點');save();drawModal()};
function farmHarvOne37(i){const F=farm37(),p=F.p[i];if(!p||plotLeft37(p)>0)return 0;const c=CROP37[p.c]||CROP37[0],n=c.k+(p.w?1:0)+Math.floor(lifeLv6('h')/10);addItem(p.out,n);F.p[i]=null;try{lifeGain6('h',4+Math.round(c.min/20))}catch(e){}return n}
ACT.farmHarv37=function(v){const i=+v,p=farm37().p[i];const n=farmHarvOne37(i);if(n){toast(`收成 ${ITEMS[p.out].n}×${n}`);save();drawModal()}};
ACT.farmAll37=function(){const F=farm37();let t=0;for(let i=0;i<F.n;i++)t+=farmHarvOne37(i);if(t){toast(`全部收成，共 ${t} 個`);save();drawModal()}};
ACT.farmBuy37=function(){const F=farm37(),k=PLOT37.indexOf(F.n);if(k<0||k>=PLOTC37.length)return;const g=PLOTC37[k];if(S.gold<g){toast('金幣不足');return}S.gold-=g;F.n++;F.p.push(null);toast(`農田擴建到 ${F.n} 塊`);save();drawModal()};
const fmtT37=ms=>{const m=Math.ceil(ms/60e3);return m>=60?`${Math.floor(m/60)} 小時 ${m%60} 分`:`${m} 分`};
MV.farm37=function(){const F=farm37(),sel=CROP37[F.sel||0],ready=F.p.filter(p=>p&&plotLeft37(p)<=0).length;let b=npcSay('npc_beth','貝絲','種子埋下去，剩下的交給時間。記得回來澆水喔！');
  b+=`<div class="gsec"><b>作物</b><div class="row wrap">${CROP37.map((c,i)=>`<button class="btn sm ${i===(F.sel||0)?'pri':''}" data-a="farmSel37" data-v="${i}">${c.n}</button>`).join('')}</div>
    <span class="sub">${sel.n}：${cropCost37(sel)} G，${fmtT37(cropMs37(sel))}成熟，收成 ${ITEMS[cropOut37(sel)].n}×${sel.k}${sel.lv?`（種植 Lv.${sel.lv} 解鎖）`:''}。種植 Lv.${lifeLv6('h')}</span></div>`;
  b+=`<div class="gsec"><div class="row"><b class="grow">農田（${F.n} 塊）</b>${ready>1?'<button class="btn sm pri" data-a="farmAll37">全部收成</button>':''}</div>${F.p.map((p,i)=>{if(!p)return `<div class="row"><span class="grow">${i+1}. 空地</span><button class="btn sm" data-a="farmPlant37" data-v="${i}" ${S.gold>=cropCost37(sel)&&!(sel.lv&&lifeLv6('h')<sel.lv)?'':'disabled'}>種${sel.n}</button></div>`;
    const c=CROP37[p.c]||CROP37[0],L=plotLeft37(p),half=Date.now()-p.t0>=p.ms/2;return `<div class="row"><span class="grow">${i+1}. ${c.n}${p.w?'💧':''}<br><small class="sub">${L>0?`還要 ${fmtT37(L)}`:'成熟了！'}</small></span>${L<=0?`<button class="btn sm pri" data-a="farmHarv37" data-v="${i}">收成</button>`:!p.w&&half?`<button class="btn sm" data-a="farmWater37" data-v="${i}">澆水</button>`:''}</div>`}).join('')}
    ${PLOT37.indexOf(F.n)>=0&&PLOT37.indexOf(F.n)<PLOTC37.length?`<button class="btn" data-a="farmBuy37">擴建一塊田（${PLOTC37[PLOT37.indexOf(F.n)]} G）</button>`:''}</div><p class="sub">持有 ${S.gold} G</p>`;
  return {t:'農田',b}};
{const _vt=vTown;vTown=function(){let h=_vt.apply(this,arguments);try{const i=h.indexOf('<div class="grid2">'),j=i>=0?h.indexOf('</button></div>',i):-1;if(j>=0){const k=j+9,F=S.farm37,rd=F&&F.p.some(p=>p&&plotLeft37(p)<=0);h=h.slice(0,k)+`<button class="fac" data-a="fac" data-v="farm37"><div class="pt">${art('npc_beth','貝絲','r34','mini')}</div><div><b>農田${rd?' <span class="tag new">!</span>':''}</b><span>種植・收成食材</span></div></button>`+h.slice(k)}}catch(e){}return h}}
/* 釣魚也產料理食材：釣到普通、少見的魚，另得河魚×1（瑪莎烤魚用） */
{const _fe=fishEnd37;fishEnd37=function(f,ok){const r=_fe.apply(this,arguments);try{if(ok&&f&&f.i<=1)addItem('ING04',1)}catch(e){}return r}}
