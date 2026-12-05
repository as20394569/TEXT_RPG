/* ====== 3.0.4 挑戰模式：每週誓約（公會莉雅） ======
   不靠難度分級，用規則變化：每週一條誓約規則，玩家在城裡自己決定要不要立誓。
   立誓期間的野外戰鬥（一般、精英、稀有、首領，不含霧淵、試煉、副本）套用規則；打倒精英／稀有／首領多拿「誓約徽章」。
   徽章在公會兌換晶石、藏寶圖、強化石、魚餌；一週累積 30 枚可領稱號。週次用霧淵的週（abW），伺服器重播一致。 */
const VOWS37=[{k:'nopot',n:'禁藥誓約',d:'戰鬥中不能使用道具'},{k:'rage',n:'狂暴誓約',d:'敵人攻擊 +25%'},{k:'tough',n:'堅韌誓約',d:'敵人 HP +40%'},{k:'frail',n:'孤注誓約',d:'自己的最大 HP -30%'},{k:'swift',n:'迅捷誓約',d:'敵人行動速度 +20%'},{k:'curse',n:'詛咒誓約',d:'自己每次行動損失最大 HP 2%（不會因此倒下）'}];
const VOWW37=2970;   /* 3.0.4：第 5、6 條從這一週起加入輪替；之前的週維持原本 4 條的順序（本週規則不會中途改變） */
const vowNow37=()=>{const w=typeof abW==='function'?abW():0,n=w<VOWW37?4:VOWS37.length;return VOWS37[(w%n+n)%n]};
function vowSt37(){const w=typeof abW==='function'?abW():0;S.vow37=S.vow37||{on:0,w,n:0};if(S.vow37.w!==w){S.vow37.w=w;S.vow37.n=0;S.vow37.on=0}return S.vow37}
const vowOn37=()=>{try{return !!(S&&S.vow37&&S.vow37.on&&S.vow37.w===abW()&&rule246()&&RUN&&!RUN.tower&&!RUN.trial&&!RUN.dg&&!RUN.coop&&!RUN.iso)}catch(e){return false}};
ACT.vow37=function(v){if(RUN||B){toast('出發前才能立誓或解除');return}const st=vowSt37();st.on=v==='on'?1:0;toast(st.on?`立下「${vowNow37().n}」`:'解除誓約');save();drawModal()};
{const _sb=startBattle;startBattle=function(){const r=_sb.apply(this,arguments);try{if(B&&vowOn37()&&!B.vow37){B.vow37=1;const k=vowNow37().k;if(k==='rage'){B.atk=Math.round(B.atk*1.25);B.mag=Math.round(B.mag*1.25)}else if(k==='tough'){B.max=B.hp=Math.round(B.max*1.4)}else if(k==='swift'&&B.ft6){B.ft6=Math.max(2,B.ft6/1.2);for(const f of (B.adds||[]))if(f&&f.ft6)f.ft6=Math.max(2,f.ft6/1.2)}}}catch(e){}return r}}
{const _ui=useItem6;useItem6=function(k,inB){if(inB&&B&&B.vow37&&vowNow37().k==='nopot'){try{toast('禁藥誓約：戰鬥中不能用道具')}catch(e){}return false}return _ui.apply(this,arguments)}}
{const _st=stats;stats=function(){const s=_st.apply(this,arguments);try{if(vowOn37()&&vowNow37().k==='frail'&&s&&s.HP){const o=Object.assign({},s);o.HP=Math.round(s.HP*.7);return o}}catch(e){}return s}}
{const _sp=spoil;spoil=function(){let n=0;try{if(B&&B.vow37&&!B.vowDone37){const m=MOB36.find(y=>y.id===B.id);n=m?({E:1,S:2,B:3}[m.k]||0):0;if(B.kind==='boss'&&AREAS.some(a=>a.boss===B.id))n=5}}catch(e){}const r=_sp.apply(this,arguments);try{if(n&&B&&!B.vowDone37){B.vowDone37=1;addItem('VW37',n);vowSt37().n+=n;blog(`🎖 誓約徽章 +${n}`)}}catch(e){}return r}}
{const _pp=pPre7;pPre7=function(){try{if(B&&B.vow37&&B.rt&&B.preAc!==acOf('p')&&vowNow37().k==='curse'&&S.hp>1){const H=stats().HP;S.hp=Math.max(1,S.hp-Math.max(1,Math.round(H*.02)))}}catch(e){}return _pp.apply(this,arguments)}}
(function(){try{ITEMS.VW37={n:'誓約徽章',d:'立下每週誓約時打倒精英、稀有、首領取得。在公會兌換',sell:0,mat:1,v6:1}}catch(e){}})();
const VSHOP37=[{k:'g',n:'晶石（隨機種類）',c:6},{k:'m',n:'藏寶圖',c:8},{k:'s',n:'強化石×3',c:4},{k:'b',n:'魚餌×10',c:2}];
ACT.vowBuy37=function(v){const it=VSHOP37.find(x=>x.k===v);if(!it)return;if((S.items.VW37||0)<it.c){toast('誓約徽章不足');return}addItem('VW37',-it.c);let m='';
  if(v==='g'){const id=gmId37(GM37[Math.floor(Math.random()*GM37.length)][0],Math.min(20,zoneOf(S.lv)+1));addItem(id,1);m=ITEMS[id].n}else if(v==='m'){addItem('MAP37',1);m='藏寶圖'}else if(v==='s'){const id=matId(zoneOf(S.lv),5);addItem(id,3);m=ITEMS[id].n+'×3'}else{addItem('BAIT37',10);m='魚餌×10'}toast('兌換：'+m);save();drawModal()};
{const _g=MV.guild;MV.guild=function(){const o=_g.apply(this,arguments);try{const st=vowSt37(),V=vowNow37(),own=S.items.VW37||0;
  o.b+=`<div class="gsec"><b>🎖 每週誓約</b><span class="sub">本週：<b>${V.n}</b>（${V.d}）。立誓後出發，野外戰鬥都套用這條規則；打倒精英 +1、稀有 +2、首領 +3、主線首領 +5 枚誓約徽章。</span><span class="sub">※ 只在<b>野外</b>生效；副本的「每週挑戰」在任務頁的討伐委託，兩者分開計算、不會疊加。</span>
   <div class="row"><span class="grow">${st.on?'<b style="color:#f0c060">立誓中</b>':'尚未立誓'}　<small class="sub">本週已得 ${st.n} 枚</small></span>${st.on?'<button class="btn sm" data-a="vow37" data-v="off">解除</button>':'<button class="btn sm pri" data-a="vow37" data-v="on">立誓</button>'}</div>
   <span class="sub">持有誓約徽章 ${own} 枚</span>${VSHOP37.map(x=>`<div class="row"><span class="grow">${x.n}　<small class="sub">${x.c} 枚</small></span><button class="btn sm" data-a="vowBuy37" data-v="${x.k}" ${own>=x.c?'':'disabled'}>兌換</button></div>`).join('')}</div>`}catch(e){console.error(e)}return o}}
try{ACH.push({id:'vw_30',cat:'挑戰',n:'誓約挑戰者',d:'同一週的誓約中取得 30 枚誓約徽章',c:()=>((S.vow37||{}).n||0)>=30},{id:'vw_1',cat:'挑戰',n:'第一次立誓',d:'立誓後打倒一隻精英',rw:{items:{VW37:2}},c:()=>((S.vow37||{}).n||0)>=1})}catch(e){}

/* ====== 3.0.4 寵物養成加深：餵食（魚、作物、魔物素材）＋種族被動（寵物 Lv.10 開啟、Lv.20 加倍） ======
   餵食：魚 +4（少見以上依等級更多）、作物 +2、魔物素材 +1 經驗；每隻寵物每天最多靠餵食得 60 經驗（約 2 級），升級主要還是跟著打怪。 */
const PETP37={beast:['CRIT',1,'爆擊率 +1%'],flyer:['SPD',2,'行動速度 +2%'],slime:['REGEN',.5,'每回合回復 HP +0.5%'],plant:['MRES',2,'魔防 +2%'],undead:['LS',1,'吸血 +1%'],construct:['BLOCK',2,'格擋率 +2%'],
  humanoid:['DROP',3,'掉寶率 +3%'],dragon:['BOSS',3,'對首領傷害 +3%'],elemental:['MPCUT',3,'技能耗魔 -3%'],insect:['DOUBLE',2,'連擊率 +2%'],demon:['PEN',2,'穿透 +2%']};
const petPv37=(p,lv)=>{const x=PETP37[p.race];return x&&lv>=10?x[1]*(lv>=20?2:1):0};
{const _st=stats;stats=function(){const s=_st.apply(this,arguments);try{if(!rule246()||!S||!S.pet36||!S.pets36||!S.pets36[S.pet36])return s;const p=pet36(S.pet36);if(!p)return s;const v=petPv37(p,petLv36(S.pets36[S.pet36].x)),x=PETP37[p.race];if(!v||!x)return s;const o=Object.assign({},s);
  if(x[0]==='MRES')o.MRES=Math.round((o.MRES||0)*(1+v/100));else o[x[0]]=(o[x[0]]||0)+v;return o}catch(e){return s}}}
function petFood37(cat){const ks=Object.keys(S.items||{}).filter(k=>S.items[k]>0&&(cat==='f'?/^FS\d\d$/.test(k):cat==='c'?/^ING0[1356]$/.test(k):/^Pzw/.test(k)));
  ks.sort((a,b)=>(ITEMS[a].sell||0)-(ITEMS[b].sell||0));return ks[0]||null}
const petFx37=k=>/^FS/.test(k)?4+2*((ITEMS[k].fish37||{}).i||0):/^ING/.test(k)?2:1;
ACT.petFeed37=function(v){const id=S.pet36,o=id&&S.pets36&&S.pets36[id];if(!o){toast('先帶上一隻寵物');return}const k=petFood37(v);if(!k){toast('沒有可以餵的東西');return}
  const day=typeof twDS==='function'?twDS():'';if(o.fd!==day){o.fd=day;o.fx=0}if(o.fx>=60){toast('今天吃飽了，明天再餵吧');return}if(petLv36(o.x)>=20){toast('已經是最高等級');return}
  const g=Math.min(petFx37(k),60-o.fx),l0=petLv36(o.x);addItem(k,-1);o.x=(o.x||0)+g;o.fx+=g;toast(`${pet36(id).n} 吃了${ITEMS[k].n}（經驗 +${g}）${petLv36(o.x)>l0?`，升到 Lv.${petLv36(o.x)}！`:''}`);save();render()};
{const _lp=lifePanel6;lifePanel6=function(){let h=_lp.apply(this,arguments);try{if(!rule246()||!S.pet36||!(S.pets36||{})[S.pet36])return h;const p=pet36(S.pet36),o=S.pets36[S.pet36],lv=petLv36(o.x),x=PETP37[p.race],day=typeof twDS==='function'?twDS():'',fx=o.fd===day?o.fx:0;
  const sec=`<div class="gsec"><b>${esc(p.n)}　Lv.${lv}</b><span class="sub">經驗 ${(o.x||0)%30}／30・今天餵食 ${fx}／60</span>${x?`<span class="sub">種族被動：${x[2]}${lv>=20?'（Lv.20 加倍）':lv>=10?'':'（Lv.10 開啟）'}</span>`:''}
    <div class="row"><button class="btn sm" data-a="petFeed37" data-v="f" ${petFood37('f')?'':'disabled'}>餵魚</button><button class="btn sm" data-a="petFeed37" data-v="c" ${petFood37('c')?'':'disabled'}>餵作物</button><button class="btn sm" data-a="petFeed37" data-v="m" ${petFood37('m')?'':'disabled'}>餵素材</button></div></div>`;
  h=h.replace(/(<h3>寵物 [^<]*<\/h3><p class="sub">[^<]*<\/p>)/,'$1'+sec)}catch(e){}return h}}
