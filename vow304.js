/* ====== 3.0.4 挑戰模式：每週誓約（公會莉雅） ======
   不靠難度分級，用規則變化：每週一條誓約規則，玩家在城裡自己決定要不要立誓。
   立誓期間的野外戰鬥（一般、精英、稀有、首領，不含霧淵、試煉、副本）套用規則；打倒精英／稀有／首領多拿「誓約徽章」。
   徽章在公會兌換晶石、藏寶圖、強化石、魚餌；一週累積 30 枚可領稱號。週次用霧淵的週（abW），伺服器重播一致。 */
const VOWS37=[{k:'nopot',n:'禁藥誓約',d:'戰鬥中不能使用道具'},{k:'rage',n:'狂暴誓約',d:'敵人攻擊 +25%'},{k:'tough',n:'堅韌誓約',d:'敵人 HP +40%'},{k:'frail',n:'孤注誓約',d:'自己的最大 HP -30%'}];
const vowNow37=()=>VOWS37[((typeof abW==='function'?abW():0)%VOWS37.length+VOWS37.length)%VOWS37.length];
function vowSt37(){const w=typeof abW==='function'?abW():0;S.vow37=S.vow37||{on:0,w,n:0};if(S.vow37.w!==w){S.vow37.w=w;S.vow37.n=0;S.vow37.on=0}return S.vow37}
const vowOn37=()=>{try{return !!(S&&S.vow37&&S.vow37.on&&S.vow37.w===abW()&&rule246()&&RUN&&!RUN.tower&&!RUN.trial&&!RUN.dg&&!RUN.coop&&!RUN.iso)}catch(e){return false}};
ACT.vow37=function(v){if(RUN||B){toast('出發前才能立誓或解除');return}const st=vowSt37();st.on=v==='on'?1:0;toast(st.on?`立下「${vowNow37().n}」`:'解除誓約');save();drawModal()};
{const _sb=startBattle;startBattle=function(){const r=_sb.apply(this,arguments);try{if(B&&vowOn37()&&!B.vow37){B.vow37=1;const k=vowNow37().k;if(k==='rage'){B.atk=Math.round(B.atk*1.25);B.mag=Math.round(B.mag*1.25)}else if(k==='tough'){B.max=B.hp=Math.round(B.max*1.4)}}}catch(e){}return r}}
{const _ui=useItem6;useItem6=function(k,inB){if(inB&&B&&B.vow37&&vowNow37().k==='nopot'){try{toast('禁藥誓約：戰鬥中不能用道具')}catch(e){}return false}return _ui.apply(this,arguments)}}
{const _st=stats;stats=function(){const s=_st.apply(this,arguments);try{if(vowOn37()&&vowNow37().k==='frail'&&s&&s.HP){const o=Object.assign({},s);o.HP=Math.round(s.HP*.7);return o}}catch(e){}return s}}
{const _sp=spoil;spoil=function(){let n=0;try{if(B&&B.vow37&&!B.vowDone37){const m=MOB36.find(y=>y.id===B.id);n=m?({E:1,S:2,B:3}[m.k]||0):0;if(B.kind==='boss'&&AREAS.some(a=>a.boss===B.id))n=5}}catch(e){}const r=_sp.apply(this,arguments);try{if(n&&B&&!B.vowDone37){B.vowDone37=1;addItem('VW37',n);vowSt37().n+=n;blog(`🎖 誓約徽章 +${n}`)}}catch(e){}return r}}
(function(){try{ITEMS.VW37={n:'誓約徽章',d:'立下每週誓約時打倒精英、稀有、首領取得。在公會兌換',sell:0,mat:1,v6:1}}catch(e){}})();
const VSHOP37=[{k:'g',n:'晶石（隨機種類）',c:6},{k:'m',n:'藏寶圖',c:8},{k:'s',n:'強化石×3',c:4},{k:'b',n:'魚餌×10',c:2}];
ACT.vowBuy37=function(v){const it=VSHOP37.find(x=>x.k===v);if(!it)return;if((S.items.VW37||0)<it.c){toast('誓約徽章不足');return}addItem('VW37',-it.c);let m='';
  if(v==='g'){const id=gmId37(GM37[Math.floor(Math.random()*GM37.length)][0],Math.min(20,zoneOf(S.lv)+1));addItem(id,1);m=ITEMS[id].n}else if(v==='m'){addItem('MAP37',1);m='藏寶圖'}else if(v==='s'){const id=matId(zoneOf(S.lv),5);addItem(id,3);m=ITEMS[id].n+'×3'}else{addItem('BAIT37',10);m='魚餌×10'}toast('兌換：'+m);save();drawModal()};
{const _g=MV.guild;MV.guild=function(){const o=_g.apply(this,arguments);try{const st=vowSt37(),V=vowNow37(),own=S.items.VW37||0;
  o.b+=`<div class="gsec"><b>🎖 每週誓約</b><span class="sub">本週：<b>${V.n}</b>（${V.d}）。立誓後出發，野外戰鬥都套用這條規則；打倒精英 +1、稀有 +2、首領 +3、主線首領 +5 枚誓約徽章。</span>
   <div class="row"><span class="grow">${st.on?'<b style="color:#f0c060">立誓中</b>':'尚未立誓'}　<small class="sub">本週已得 ${st.n} 枚</small></span>${st.on?'<button class="btn sm" data-a="vow37" data-v="off">解除</button>':'<button class="btn sm pri" data-a="vow37" data-v="on">立誓</button>'}</div>
   <span class="sub">持有誓約徽章 ${own} 枚</span>${VSHOP37.map(x=>`<div class="row"><span class="grow">${x.n}　<small class="sub">${x.c} 枚</small></span><button class="btn sm" data-a="vowBuy37" data-v="${x.k}" ${own>=x.c?'':'disabled'}>兌換</button></div>`).join('')}</div>`}catch(e){console.error(e)}return o}}
try{ACH.push({id:'vw_30',cat:'挑戰',n:'誓約挑戰者',d:'同一週的誓約中取得 30 枚誓約徽章',c:()=>((S.vow37||{}).n||0)>=30},{id:'vw_1',cat:'挑戰',n:'第一次立誓',d:'立誓後打倒一隻精英',rw:{items:{VW37:2}},c:()=>((S.vow37||{}).n||0)>=1})}catch(e){}
