/* 大改版 V6.3：mob 模組（A 線：怪物＋地區＋內容，見 .docs/v6iface.md）
   - 10 區等級帶、怪物生成 mkFoe6、怪物技能模板／AI／被動／首領階段、出招 foeTurn
   - 經驗金幣與掉落（呼叫 B 的 dropGear6）、死亡與逃跑
   - 探索遭遇權重、探索事件、討伐委託、成就、圖鑑揭露、首領紀錄、終局難度 */
(function(){'use strict';})();
const ZN6=V6.ZONE;
/* 平衡（主線）：企劃表的經驗基準要打上百隻才升一級，改成同級普通怪約 8～20 隻升一級 */
/* V7.7：怪物 EXP 改為固定表（Lv1～100），與升級需求 need()/NEEDV2 完全脫鉤；數值＝V22.1 實際生效值，調整升級曲線不再連帶放大怪物 EXP */
const MEXP6=[10,18,30,45,65,88,115,147,184,224,291,368,456,555,665,787,921,1067,1225,1395,1578,1773,1981,2202,2436,2683,2943,3216,3503,3802,4127,4467,4821,5190,5573,5970,6382,6808,7249,7704,8173,8657,9156,9668,10195,10736,11291,11860,12445,13043,13360,13677,13994,14311,14629,14946,15263,15580,15898,16214,16531,16847,17164,17480,17795,18110,18426,18741,19055,19369,20122,20889,21670,22464,23271,24092,24926,25774,26634,27510,28397,29298,30212,31139,32079,33032,33999,34978,35970,36976,37977,38989,40016,41054,42104,43167,44242,45329,46429,46150];
const expBase6=L=>MEXP6[Math.max(1,Math.min(100,Math.round(L)))-1];
const MLV6=lv=>V6.MLV[Math.max(1,Math.min(100,Math.round(lv)))-1];/* [lv,hp低,hp高,攻低,攻高,防低,防高,抗低,抗高,秒低,秒高,EXP,金幣] */
const RANK6={N:V6.MRANK[0],E:V6.MRANK[1],B:V6.MRANK[2]};
const EB325=Date.UTC(2026,11,7,9,40);   /* 2026-12-07 17:40（台灣） */
const ROLE6=Object.fromEntries(V6.MROLE.map(r=>[r.id,r]));
const PASS6=Object.fromEntries(V6.MPASS.map(p=>[p.id,p]));
const PHASE6=Object.fromEntries(V6.PHASE.map(p=>[p.id,p]));
const MSK6=Object.fromEntries(V6.MSK.map(t=>[t.id,t]));
const hash6=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
const rng6=seed=>{let x=hash6(seed);return()=>{x=(x+0x6D2B79F5)>>>0;let t=Math.imul(x^x>>>15,1|x);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const lerp6=(a,b,u)=>a+(b-a)*u;
const clamp6=(v,a,b)=>Math.max(a,Math.min(b,v));
const has6=(t,id)=>{try{return typeof stHas==='function'&&!!stHas(t,id)}catch(e){return false}};
const now6=()=>B?(B.ac||0):0;
const zoneOf6=()=>RUN&&AREAS[RUN.area]?RUN.area:0;

/* ============ 地區：現有 7 區對到 Z01～Z07，新增 Z08～Z10 ============ */
const NEWZ6=[
  {id:'dragon',n:'龍之山谷',d:'山谷裡的岩壁全是爪痕。龍睡在這裡很久了。',mobs:['dragonling','wyvern','rockdrake'],boss:'elderdragon'},
  {id:'rift',n:'地下裂谷',d:'地面裂開以後，下面的東西爬了上來。',mobs:['impling','voidhound','abysseye'],boss:'abyssbeast'},
  {id:'oldcastle',n:'古城',d:'霧最早出現的地方。城門沒有關。',mobs:['castleknight','ghostmage','gargoyle'],boss:'castleguard'}];
const NEWM6={
  dragonling:{n:'炎鱗幼龍',ty:'brute',base:'icedragon',f:'hue-rotate(170deg) saturate(1.6) brightness(.95)',race:'dragon',el:['ice','fire']},
  wyvern:{n:'迅翼飛龍',ty:'swift',base:'bat',f:'hue-rotate(80deg) saturate(1.3) brightness(1.1)',race:'flyer',el:['thunder']},
  rockdrake:{n:'岩甲地龍',ty:'tank',base:'golem',f:'hue-rotate(20deg) saturate(1.4) brightness(.9)',race:'dragon',el:['ice']},
  elderdragon:{n:'巨龍',ty:'brute',base:'icedragon',f:'hue-rotate(150deg) saturate(1.8) brightness(.85)',race:'dragon',el:['ice','fire'],boss:1},
  impling:{n:'深淵小鬼',ty:'swift',base:'demon',f:'hue-rotate(250deg) brightness(.75) saturate(1.4)',race:'demon',el:['holy','dark']},
  voidhound:{n:'裂谷影犬',ty:'brute',base:'wolf',f:'brightness(.45) saturate(1.6) hue-rotate(260deg)',race:'demon',el:['holy','dark']},
  abysseye:{n:'裂谷魔眼',ty:'caster',base:'phantom',f:'hue-rotate(120deg) saturate(1.8)',race:'demon',el:['holy','dark']},
  abyssbeast:{n:'深淵魔物',ty:'brute',base:'demon',f:'brightness(.6) saturate(1.8) hue-rotate(290deg)',race:'demon',el:['holy','dark'],boss:1},
  castleknight:{n:'古城騎士',ty:'tank',base:'darkknight',f:'saturate(.3) brightness(1.1)',race:'undead',el:['holy','dark']},
  ghostmage:{n:'幽魂術士',ty:'caster',base:'phantom',f:'hue-rotate(190deg) saturate(1.2) brightness(1.15)',race:'undead',el:['holy','dark']},
  gargoyle:{n:'石像鬼',ty:'swift',base:'golem',f:'saturate(.2) brightness(.75)',race:'construct',el:['thunder']},
  castleguard:{n:'古城守衛',ty:'tank',base:'darkknight',f:'sepia(.8) saturate(1.6) brightness(1.05)',race:'construct',el:['holy','dark'],boss:1}};
(function z6Setup(){
  for(const k in NEWM6){const v=NEWM6[k];MVAR[k]={n:v.n,lv:1,ty:v.ty,base:v.base,f:v.f,sk:[],el:v.el,boss:v.boss};MOBS[k]={n:v.n,lv:1,ty:v.ty,sk:[],boss:v.boss,v6new:1};MEL[k]=v.el;RACEOF[k]=v.race}
  for(const a of NEWZ6)if(!AREAS.some(x=>x.id===a.id))AREAS.push(Object.assign({},a));
  AREAS.forEach((a,i)=>{const z=ZN6[i];if(!z)return;a.z6=i;a.lv=`${z.lo}–${z.hi}`;a.base=z.lo;if(MOBS[a.boss])MOBS[a.boss].lv=z.hi;a.mobs.forEach(m=>{if(MOBS[m]&&MOBS[m].v6new)MOBS[m].lv=z.lo})});
  for(let i=0;i<CHLV.length||i<CH.length;i++)if(ZN6[i])CHLV[i]=ZN6[i].lo;
  /* 新增的戰鬥欄位要跟著主怪／小怪一起換位 */
  FK.push('ft6','role6','race6','tags','rank6','sk6','ai6','pass6','ph6','phx6','mcd','hit6','cd6','pen6','acts6','fhit6','p34','p22','p23','atkM6','eres6','block6','thorn6','ten6','dr6First','critRes6');
  NODE.rare=['✪','稀有蹤跡','稀有怪・60% 掉裝備'];NODE.gather=['❀','採集點','採集同區素材'];
  NRISK.rare='危險 ★★　60% 掉裝備';NRISK.gather='無危險・素材';
  ITEMS.mark6={n:'終局印記',d:'在討伐委託頁換取素材',price:0,sell:0};
})();
/* 區域開放：擊敗前一區首領，且達到該區最低等級 */
function areaOpen6(i){return i===0||(!!S.cleared[i-1]&&S.lv>=(ZN6[i]?ZN6[i].lo:1))}
const _bossReady6=bossReady;
bossReady=function(i){if(!CH[i])return true;return _bossReady6(i)};

/* ============ 怪物定位、種族、標籤 ============ */
const RACEZ6={beast:'野獸',flyer:'野獸',slime:'元素',plant:'植物',undead:'不死',construct:'構裝',humanoid:'人形',dragon:'野獸',elemental:'元素',insect:'野獸',demon:'魔族'};
function role6Of(id){const m=MOBS[id]||{},r=rng6('role'+id),mech=m.mech||'',sk=(m.sk||[]).join(',');
  if(id==='shadow')return 'BAL';
  if(/rebound|spike|grudge/.test(mech))return 'COUNTER';
  if(/plate|iron/.test(mech))return 'TANK';
  if(/veil/.test(mech))return 'FAST';
  if(/swell|enrage/.test(mech))return 'BERSERK';
  if(/cleanse|grove|undying/.test(mech))return 'REGEN';
  if(/summon/.test(mech))return 'CTRL';
  if(/ward/.test(mech))return 'WARD';
  if(/m_suck|m_devour|m_soul/.test(sk))return 'DRAIN';
  if(/m_spore|m_rotmist/.test(sk))return 'VENOM';
  const T={tank:['TANK','GUARD','WARD'],swift:['FAST','HUNTER','FAST'],caster:['MAGE','DOT','CTRL'],brute:['BURST','BERSERK','BAL']}[m.ty]||['BAL'];
  return T[Math.floor(r()*T.length)]}
const AI6={BURST:'AI01',MAGE:'AI01',TANK:'AI02',GUARD:'AI02',WARD:'AI02',FAST:'AI03',HUNTER:'AI03',CTRL:'AI04',DOT:'AI05',VENOM:'AI05',REGEN:'AI06',DRAIN:'AI06',COUNTER:'AI07',BERSERK:'AI08',BAL:'AI09'};
function tags6Of(id,role,race){const t=[race];const e=(MEL[id]||[])[0];
  if(role==='TANK')t.push('重甲');
  if(raceOf(id)==='slime')t.push('柔軟');
  if(raceOf(id)==='construct')t.push(/crystal|guard/.test(id)?'金屬':'岩石');
  if(e==='fire'&&race!=='植物')t.push('冰霜');if(e==='ice')t.push('火焰');if(e==='thunder'&&!t.includes('金屬'))t.push('金屬');if(e==='dark')t.push('神聖');
  return [...new Set(t)]}

/* ============ 怪物技能模板 → 戰鬥用技能（放進 SKM，即時戰鬥的出招預告直接吃得到） ============ */
const FXC6={物理:['claw','#ffd2a8'],魔法:['orb','#b9a8ff'],多段:['claw','#ffffff'],持續傷害:['spore','#9ae05a'],弱化:['roar','#d6a8ff'],ATB:['slam','#8fdcff'],防禦:['aura','#c9b08a'],恢復:['heal','#9affc0'],強化:['roar','#ff9a4a'],反制:['claw','#ff7a6a'],條件:['claw','#ff5a7a'],首領:['beam','#ff4a4a'],基礎:['claw','#ffffff'],特色:['slam','#ffcf8a']};
function msk2skm6(t){const fx=t.fx||'',k={n:t.n,v6:t.id,cd:t.cd||0,cat:t.cat,min:t.min,w:t.w||50,d:fx==='基礎'?'普通攻擊':fx};let m;
  const c=FXC6[t.cat]||FXC6.物理;k.fx=c[0];k.c=c[1];
  if(/^(物|魔|物或魔)$/.test(t.dt)&&t.pow>0){k.pow=t.pow/100;if(t.dt==='魔')k.mag=1;if(t.dt==='物或魔')k.either=1}
  if((m=fx.match(/分(\d)段/))){k.h=+m[1];k.pow=k.pow/k.h}
  if(/預告/.test(fx))k.tele=1;
  if(!/^自身/.test(fx)&&(m=fx.match(/(?:命中後|命中附加|命中必定附加|^附加)\s*([A-Z]+)/))){k.inf=m[1];const p=fx.match(/機率(\d+)%/);k.p=p?+p[1]/100:1}
  if(/^中毒/.test(fx)){k.inf='POISON';k.p=1;k.idur=2}
  if(/^灼燒/.test(fx)){k.inf='BURN';k.p=1;k.idur=2}
  if((m=fx.match(/自身附加([A-Z]+)/)))k.selfSt=m[1];
  if((m=fx.match(/恢復最大HP(\d+)%/)))k.heal=+m[1]/100;
  if((m=fx.match(/吸收實際傷害(\d+)%/)))k.drain=+m[1]/100;
  if(/清除自身1個負面/.test(fx))k.cleanse=1;
  if((m=fx.match(/玩家行動條扣(\d+)%/)))k.atbHit=+m[1];
  if(/自身行動條\+20/.test(fx))k.atbSelf=20;
  if(/減傷25%/.test(fx)){k.selfSt='GUARD';k.sv=25}
  if(/^攻擊\+15%/.test(fx)){k.selfSt='RAGE';k.sv=15}
  if(/玩家行動時間\+10%/.test(fx)){k.inf='SLOW';k.p=1;k.iv=10}
  /* 反制／條件技能：符合條件才會被選 */
  if(/上次受到物傷/.test(fx))k.cond='hitP';else if(/玩家有護盾/.test(fx))k.cond='pShield';else if(/上次成功迴避/.test(fx))k.cond='evaded';else if(/玩家上次使用攻擊技能/.test(fx))k.cond='pSkill';
  else if(/玩家有負面狀態/.test(fx))k.cond='pDebuff';else if((m=fx.match(/自身HP低於(\d+)%/))){k.cond='selfLow';k.cv=+m[1]}else if((m=fx.match(/玩家HP低於(\d+)%/))){k.cond='pLow';k.cv=+m[1]}
  else if(/玩家HP高於80%/.test(fx)){k.cond='pHigh';k.cv=80}else if((m=fx.match(/玩家(中毒|灼燒|有獵印|破甲|魔蝕)時/))){k.cond='pSt';k.cv={中毒:'POISON',灼燒:'BURN',有獵印:'MARK',破甲:'ARMOR',魔蝕:'DRAIN'}[m[1]]}
  else if(/自身狂怒/.test(fx))k.cond='selfRage';else if(/自身已行動5次/.test(fx))k.cond='acts5';
  return k}
for(const t of V6.MSK)SKM['v6'+t.id]=msk2skm6(t);
/* 招式外觀（只改名稱、特效類型、顏色；傷害、效果、冷卻、預告完全不變）
   1) 依招式名稱給本身的特效（首領招不再全部同一道光束）
   2) 野獸系怪物（狼、豬牛、蜘蛛、蠍、蟲、蛇蜥、鳥、一般野獸）出招時，依種族換成咬、撲、爪、嚎、獠牙、衝撞、踐踏、毒液、蛛網等動作與名稱
   3) 其他純物理怪物（傀儡、騎士等）抽到魔法系首領招：沿用原本的物理外觀 */
{const FXI6={M02:['orb','#b9a8ff'],M03:['slam'],M04:['bite','#9ae05a'],M05:['breath','#ff7a2a'],M06:['aura'],M07:['roar'],M08:['wave','#ffcf8a'],M09:['slam','#ff6a4a'],
  M010:['slam'],M011:['bite','#ff7a6a'],M012:['tail'],M013:['tusk'],M014:['claw'],M015:['slam','#d6b25a'],M016:['wing'],M017:['claw'],M018:['rock','#d8c08a'],M019:['pounce'],M020:['slam'],M021:['sting'],M022:['stomp','#d6b25a'],M023:['slam'],
  M024:['orb','#8fdcff'],M025:['orb','#ffe45a'],M026:['orb','#b06cff'],M027:['beam','#ffe68a'],M028:['gale','#cfe8ff'],M029:['orb','#6ab8ff'],M030:['orb','#ff7a2a'],M031:['frost','#8fdcff'],M032:['bolt','#ffe45a'],M033:['orb','#9ae0ff'],M034:['storm','#d6b25a'],M035:['meteor','#ffe08a'],M036:['spore','#9ae05a'],M037:['wave','#c08cff'],
  M038:['claw'],M039:['claw'],M040:['peck'],M041:['claw'],M042:['rock','#d8c08a'],M043:['bite'],M044:['claw'],M045:['needles'],M046:['sting'],M047:['wing'],
  M048:['claw','#ff4a5a'],M049:['claw','#ff4a5a'],M050:['sting','#9ae05a'],M051:['spore','#c04a6a'],M052:['claw','#ff7a2a'],M053:['frost','#8fdcff'],M054:['venom','#b0e04a'],M055:['orb','#9a5aff'],M056:['spore','#9ae05a'],M057:['drain','#b06cff'],
  M058:['hex'],M059:['hex','#ffa040'],M060:['hex','#6ab0ff'],M061:['spore','#a8a8b8'],M062:['hex','#7fb8ff'],M063:['hex','#7a3aaa'],M064:['hex','#c03040'],M065:['hex','#a0a0a0'],M066:['hex','#9a9ab8'],M067:['hex','#6ab0ff'],M068:['howl','#b06cff'],M069:['hex','#8bc85a'],M070:['hex','#ff4a6a'],M071:['hex','#ff5a5a'],M072:['wave','#ffe45a'],
  M073:['slam'],M074:['hex','#7fb8ff'],M075:['rush'],M076:['wave','#8fdcff'],M077:['frost','#8fdcff'],M078:['rush','#cfe8ff'],M079:['wave','#6ab8ff'],M080:['slam'],M081:['hex','#ffe45a'],M082:['rush','#cfe8ff'],
  M094:['drain','#ff4a6a'],M099:['drain','#b06cff'],M100:['drain','#ff4a6a'],
  M137:['quake','#d6b25a'],M138:['howl','#ff6a4a'],M139:['flamerain','#ff7a2a'],M140:['frost','#8fdcff'],M141:['bolt','#ffe45a'],M142:['pillar','#ffe68a'],M143:['void','#9a5aff'],M144:['rockfall','#d8c08a'],
  M145:['hex','#ff3a4a'],M146:['storm','#c08cff'],M147:['void','#5a8aff'],M148:['slam','#ffffff'],M149:['wave','#ffe45a'],M150:['quake','#c08cff']};
  for(const id in FXI6){const o=SKM['v6'+id];if(!o)continue;o.fx=FXI6[id][0];if(FXI6[id][1])o.c=FXI6[id][1]}
  /* 種族外觀 */
  const ARCH6=(mid)=>{if(!mid||mid==='shadow'||mid==='dummy8')return null;const m=MOBS[mid]||{},n=m.n||'',r=typeof raceOf==='function'?raceOf(mid):'';
    if(m.ty==='caster'||/龍|守衛|傀儡|像/.test(n)||!['beast','insect','flyer'].includes(r))return null;
    for(const [a,re] of [['spider',/蛛/],['scorp',/蠍/],['bug',/蜂|蚊|蛾|甲蟲|蠹/],['reptile',/蛇|蜥|鱷|蛙|蟾|魚|蟲|蛭/],['wolf',/狼|犬|獒|狐/],['boar',/豬|牛|羊|鹿|犀|兔/],['bird',/鴉|鷹|鳥|蝙蝠/]])if(re.test(n))return a;
    return 'beast'};
  const P=(s)=>Object.fromEntries(s.split(' ').map(x=>{const [id,nm,fx]=x.split(':');return [id,[nm==='='?null:nm,fx]]}));
  const AR={
    wolf:{c:'#ffd2a8',v:[['撲咬','bite'],['飛撲','pounce'],['撕爪','claw']],dn:['嚎','howl'],bv:[['撲殺','pounce'],['狂咬','bite'],['之嚎','howl']],
      p:P('M03:飛撲重擊:pounce M04:=:bite M08:震懾狼嚎:howl M010:=:pounce M011:=:bite M012:迴身撲咬:bite M013:獠牙突刺:bite M014:=:claw M015:裂地爪:claw M016:飛身撲擊:pounce M017:旋身爪擊:claw M018:迅影突襲:pounce M019:=:pounce M020:破盾猛咬:bite M021:獠牙穿刺:bite M022:撲倒:pounce M023:巨爪揮擊:claw M038:=:claw M039:=:claw M040:連環撕咬:bite M041:亂爪:claw M042:連環撲咬:bite M043:狼牙連咬:bite M044:疾風連爪:claw M045:群狼亂咬:bite M046:連咬:bite M047:旋爪連斬:claw')},
    boar:{c:'#f0d8b0',v:[['獠牙','tusk'],['衝撞','rush'],['踐踏','stomp']],dn:['踏','stomp'],bv:[['衝鋒','rush'],['踐踏','stomp'],['突刺','tusk']],
      p:P('M03:猛力衝撞:rush M04:毒牙突刺:tusk M08:震地踐踏:stomp M010:=:rush M011:獠牙撕扯:tusk M012:甩頭頂撞:tusk M013:=:tusk M014:裂甲獠牙:tusk M015:地裂踐踏:stomp M016:猛力衝鋒:rush M017:旋身撞擊:rush M018:踢石:rock M019:猛撲衝撞:rush M020:破盾衝撞:rush M021:獠牙穿刺:tusk M022:=:stomp M023:巨力頂撞:tusk M038:雙蹄踢:stomp M039:三連蹄擊:stomp M040:連環頂撞:tusk M041:亂蹄踐踏:stomp M042:=:rock M043:連環獠牙:tusk M044:疾風蹄擊:stomp M045:鬃刺亂射:needles M046:連環衝撞:rush M047:旋身連撞:rush')},
    spider:{c:'#b8e07a',v:[['毒咬','bite'],['噴毒','venom'],['蛛網','web']],dn:['網','web'],bv:[['毒噬','bite'],['巨網','web'],['毒霧','venom']],
      p:P('M03:毒顎重咬:bite M04:=:bite M08:纏絲蛛網:web M010:毒顎咬擊:bite M011:=:bite M012:吐絲纏擊:web M013:螯牙突刺:bite M014:裂甲螯牙:bite M015:蛛足重踏:stomp M016:蛛網撲擊:web M017:蛛足橫掃:claw M018:吐絲網縛:web M019:伏擊撲咬:pounce M020:破盾毒咬:bite M021:毒牙穿刺:bite M022:蛛足踐踏:stomp M023:巨顎咬擊:bite M038:雙顎咬:bite M039:三連蛛足:claw M040:連環毒咬:bite M041:蛛足亂舞:claw M042:連射毒液:venom M043:毒牙連咬:bite M044:疾風蛛足:claw M045:毒刺雨:needles M046:腹刺連擊:sting M047:旋足連斬:claw')},
    scorp:{c:'#ffb060',v:[['尾刺','sting'],['巨鉗','claw'],['噴毒','venom']],dn:['毒','venom'],bv:[['毒螫','sting'],['巨鉗','claw'],['毒霧','venom']],
      p:P('M03:巨鉗重擊:claw M04:毒尾螫刺:sting M08:震懾鉗擊:claw M010:鉗擊:claw M011:巨鉗撕扯:claw M012:=:tail M013:尾針突刺:sting M014:裂甲鉗:claw M015:重鉗砸地:slam M016:甲殼衝撞:rush M017:旋尾橫掃:tail M018:掀石投擲:rock M019:伏擊鉗擊:claw M020:破盾巨鉗:claw M021:毒針穿刺:sting M022:甲足踐踏:stomp M023:巨鉗揮擊:claw M038:雙鉗夾擊:claw M039:三連鉗擊:claw M040:連環尾刺:sting M041:亂鉗:claw M042:=:rock M043:毒尾連刺:sting M044:疾風鉗擊:claw M045:毒針雨:needles M046:=:sting M047:旋尾連斬:tail')},
    bug:{c:'#e8e070',v:[['螫刺','sting'],['啃咬','bite'],['振翅','wing']],dn:['螫','sting'],bv:[['毒螫','sting'],['蜂擁','needles'],['振翅','wing']],
      p:P('M03:俯衝螫擊:sting M04:=:bite M08:振翅震懾:wing M010:衝撞:rush M011:=:bite M012:尾針甩擊:sting M013:=:tusk M014:裂甲顎:bite M015:甲殼重壓:slam M016:甲翼拍擊:wing M017:旋飛斬:wing M018:俯衝撞擊:rush M019:俯衝撲擊:pounce M020:破盾螫刺:sting M021:=:sting M022:振翅重壓:slam M023:巨顎咬擊:bite M038:雙顎咬:bite M039:三連螫刺:sting M040:連環螫刺:sting M041:亂螫:sting M042:連環衝撞:rush M043:連環啃咬:bite M044:疾風振翅:wing M045:=:needles M046:=:sting M047:=:wing')},
    reptile:{c:'#a8e0a0',v:[['撕咬','bite'],['甩尾','tail'],['毒涎','venom']],dn:['涎','venom'],bv:[['吞噬','bite'],['甩尾','tail'],['毒霧','venom']],
      p:P('M03:甩尾重擊:tail M04:=:bite M08:威嚇嘶鳴:howl M010:猛咬:bite M011:=:bite M012:=:tail M013:毒牙突刺:bite M014:裂甲咬:bite M015:甩尾砸地:tail M016:甩尾拍擊:tail M017:旋身甩尾:tail M018:噴吐泥彈:venom M019:伏擊撲咬:pounce M020:破盾重咬:bite M021:毒牙穿刺:bite M022:翻身重壓:slam M023:巨口吞咬:bite M038:雙咬:bite M039:三連咬:bite M040:連環撕咬:bite M041:亂咬:bite M042:連吐泥彈:venom M043:=:bite M044:疾風甩尾:tail M045:毒涎噴灑:venom M046:連環甩尾:tail M047:旋尾連擊:tail')},
    bird:{c:'#d8e8ff',v:[['猛啄','peck'],['翼擊','wing'],['利爪','claw']],dn:['嘯','howl'],bv:[['俯衝','pounce'],['風暴','wing'],['尖嘯','howl']],
      p:P('M03:俯衝重擊:pounce M04:=:bite M08:尖嘯震懾:howl M010:猛啄:peck M011:=:bite M012:迴旋翼擊:wing M013:尖喙突刺:peck M014:=:claw M015:俯衝爪擊:claw M016:=:wing M017:旋翼斬:wing M018:=:rock M019:俯衝撲擊:pounce M020:破盾猛啄:peck M021:尖喙穿刺:peck M022:翼風重壓:wing M023:利爪揮擊:claw M038:=:claw M039:=:claw M040:=:peck M041:亂羽:wing M042:連環擲石:rock M043:連環撕咬:bite M044:疾風爪擊:claw M045:羽刃雨:needles M046:連環猛啄:peck M047:=:wing')},
    beast:{c:'#ffd2a8',v:[['利爪','claw'],['撕咬','bite'],['猛擊','slam']],dn:['吼','howl'],bv:[['猛擊','slam'],['撲殺','pounce'],['咆哮','howl']],
      p:P('M03:=:slam M04:=:bite M08:震懾咆哮:howl M010:=:slam M011:=:bite M012:=:tail M013:=:tusk M014:=:claw M015:地裂掌:slam M016:巨掌拍擊:slam M017:旋身爪擊:claw M018:=:rock M019:=:pounce M020:破盾猛擊:slam M021:利爪穿刺:claw M022:=:stomp M023:=:slam M038:=:claw M039:=:claw M040:連環撕咬:bite M041:亂爪:claw M042:=:rock M043:連環猛咬:bite M044:疾風連擊:claw M045:亂刺:needles M046:連環甩尾:tail M047:旋爪連斬:claw')}};
  /* 魔法、持續、首領招換成野獸版：元素前綴＋種族動作，顏色保留元素 */
  const ELC={火:'#ff7a2a',冰:'#8fdcff',雷:'#ffe45a',暗:'#b06cff',光:'#ffe68a',風:'#cfe8ff',水:'#6ab8ff',土:'#d6b25a',毒:'#9ae05a',血:'#ff4a5a',魔:'#c08cff'};
  const MAGE6={M02:['','魔'],M05:['烈焰','火'],M024:['寒霜','冰'],M025:['雷鳴','雷'],M026:['暗影','暗'],M027:['閃光','光'],M028:['疾風','風'],M029:['激流','水'],M030:['熔岩','火'],M031:['霜爆','冰'],M032:['雷霆','雷'],M033:['幽火','暗'],M034:['沙塵','土'],M035:['星光','光'],M036:['酸蝕','毒'],M037:['靈波','魔'],
    M053:['霜蝕','冰'],M055:['黑炎','暗'],M056:['疫病','毒'],M057:['噬魂','暗'],M094:['嗜血','血']};
  const BOSS6={M137:['震地',1,'土'],M138:['震天',2,''],M139:['烈焰',0,'火'],M140:['寒霜',1,'冰'],M141:['雷鳴',0,'雷'],M142:['閃光',1,'光'],M143:['吞天',0,'暗'],M144:['崩岩',1,'土'],M145:['嗜血',2,'血'],M146:['狂暴',2,'魔'],M147:['暗影',1,'水'],M148:['破盾',0,''],M149:['獵殺',2,'雷'],M150:['震鳴',0,'魔']};
  const DEB6=t=>({盲霧:'致盲',魔力擾動:'擾魔',沉重枷鎖:'沉重'}[t.n]||t.n.replace(/[咒印波霧]$/,''));
  const hs=s=>{let h=0;for(const ch of s)h=(h*31+ch.charCodeAt(0))>>>0;return h};
  function alt6(arch,t,bi){const A=AR[arch],id=t.id;if(!A)return null;
    if(A.p[id]){const [n,fx]=A.p[id];return [n||t.n,fx,null]}
    if(BOSS6[id]){const [pre,i,e]=BOSS6[id],[v,fx]=A.bv[bi&&bi[id]!=null?bi[id]:i];return [pre+v,fx,ELC[e]||A.c]}
    if(MAGE6[id]){const [pre,e]=MAGE6[id],[v,fx]=A.v[hs(id)%A.v.length];return [(pre||'')+(pre?v:'猛'+v),id==='M094'?'drain':fx,ELC[e]||A.c]}
    if(t.cat==='弱化'){const [v,fx]=A.dn;return [DEB6(t)+'之'+v,fx,null]}
    if(id==='M09')return [t.n,A.bv[0][1],null];
    if(t.cat==='持續傷害'||t.cat==='反制'||t.cat==='條件'||id==='M01'){const [,fx]=A.v[hs(id)%2];return [t.n,fx,null]}
    if(t.cat==='ATB')return [t.n,/SLOW/.test(t.fx||'')?A.dn[1]:A.v[hs(id)%2][1],null];
    return null}
  const LEG6={M139:['烈焰踐踏','slam'],M140:['寒霜猛撞','slam'],M141:['雷鳴蹄擊','slam'],M142:['蠻力衝鋒','slam'],M145:['嗜血咆哮','roar'],M146:['狂暴旋風','claw'],M147:['冰原踐踏','slam'],M149:['猛獸撲殺','claw']};
  const physOnly=mid=>{const e=typeof MEL!=='undefined'&&MEL[mid];return !!(e&&e.length&&e.every(x=>x==='phys'))};
  /* 同一隻首領抽到的首領招盡量用不同動作（強力衝擊固定用第一個） */
  const bossIdx=(mid)=>{const bi={},used=new Set([0]);let L=[];try{L=skills6(mid,role6Of(mid),'B').map(x=>x.slice(2)).filter(x=>BOSS6[x])}catch(_){}if(!L.includes('M150'))L.push('M150');
    for(const x of L){let i=BOSS6[x][1];for(let k=0;k<3&&used.has(i);k++)i=(i+1)%3;if(used.size>=3)i=BOSS6[x][1];bi[x]=i;used.add(i)}return bi};
  const AC={};const altOf=(mid)=>{if(mid in AC)return AC[mid];const arch=ARCH6(mid),po=physOnly(mid),o={},bi=arch?bossIdx(mid):null;
    for(const t of V6.MSK){const r=arch?alt6(arch,t,bi):(po&&LEG6[t.id]?[LEG6[t.id][0],LEG6[t.id][1],null]:null);if(r)o[t.id]=r}
    return AC[mid]={arch,o}};
  const cur=()=>{try{return B&&B.id?altOf(B.id).o:null}catch(_){return null}};
  globalThis.ALT6={arch:ARCH6,of:altOf,alt:alt6};
  for(const t of V6.MSK){const o=SKM['v6'+t.id];if(!o)continue;const n0=o.n,f0=o.fx,c0=o.c,id=t.id;
    Object.defineProperty(o,'n',{get(){const a=cur();return a&&a[id]?a[id][0]:n0},set(v){},enumerable:true,configurable:true});
    Object.defineProperty(o,'fx',{get(){const a=cur();return a&&a[id]?a[id][1]:f0},set(v){},enumerable:true,configurable:true});
    Object.defineProperty(o,'c',{get(){const a=cur();return a&&a[id]&&a[id][2]?a[id][2]:c0},set(v){},enumerable:true,configurable:true})}}
/* 新的出招預告規則：只有標示「預告」的模板放紅圈大招；舊技能照舊規則 */
function isDng(k){return !!k&&(k.v6?!!k.tele:!!k.pow&&((k.pow||0)>=1.6||(k.h||1)>=3))}
function chgDue(){return false}

/* 依定位挑技能：普通 2～3、精英 4～5、首領 6～8，至少一個基礎技 */
const POOL6={BAL:['物理','魔法'],TANK:['防禦','物理'],FAST:['多段','ATB'],MAGE:['魔法','弱化'],BURST:['物理','多段'],VENOM:['持續傷害','物理'],REGEN:['恢復','物理'],GUARD:['防禦','物理'],DRAIN:['恢復','魔法'],CTRL:['ATB','弱化'],COUNTER:['反制','物理'],DOT:['持續傷害','魔法'],BERSERK:['強化','物理'],WARD:['防禦','魔法'],HUNTER:['條件','物理']};
const RANKORD6={普通:0,精英:1,首領:2};
function skills6(id,role,rk){const r=rng6('sk'+id+rk),ri=RANKORD6[{N:'普通',E:'精英',B:'首領'}[rk]],mag=['MAGE','WARD','DOT','DRAIN'].includes(role)||(MOBS[id]&&MOBS[id].ty==='caster');
  const ok=t=>RANKORD6[t.min]<=ri&&t.cat!=='基礎',byCat=c=>V6.MSK.filter(t=>t.cat===c&&ok(t)),take=(arr,n,out)=>{arr=arr.filter(t=>!out.includes(t.id));for(let i=0;i<n&&arr.length;i++){const j=Math.floor(r()*arr.length);out.push(arr.splice(j,1)[0].id)}};
  const out=[mag?'M02':'M01'],n=rk==='B'?6+Math.floor(r()*3):rk==='E'?4+Math.floor(r()*2):2+Math.floor(r()*2);
  const sig={BURST:'M03',VENOM:'M04',MAGE:'M05',GUARD:'M06',BERSERK:'M07',CTRL:'M08'}[role];if(sig&&out.length<n)out.push(sig);
  const P=POOL6[role]||POOL6.BAL;
  if(rk==='B'){out.push('M09');take(byCat('首領'),2,out)}
  if(rk!=='N'&&out.length<n)take(byCat(rk==='E'&&role!=='HUNTER'?'反制':'條件'),1,out);
  let guard=0;while(out.length<n&&guard++<20){take(byCat(P[out.length%2]),1,out)}
  /* 最多一個硬控（失衡＝暈眩） */
  const hc=out.filter(x=>MSK6[x]&&/STUN/.test(MSK6[x].fx));if(hc.length>1)hc.slice(1).forEach(x=>out.splice(out.indexOf(x),1));
  return out.map(x=>'v6'+x)}
function passives6(id,role,rk){const r=rng6('ps'+id+rk),n=rk==='B'?2+Math.floor(r()*2):rk==='E'?1+Math.floor(r()*2):Math.floor(r()*2),ri=RANKORD6[{N:'普通',E:'精英',B:'首領'}[rk]];
  const ban={FAST:['P04'],TANK:['P01'],WARD:['P20'],REGEN:['P17'],DRAIN:['P18'],COUNTER:['P19'],BERSERK:['P21']}[role]||[];
  const pool=V6.MPASS.filter(p=>RANKORD6[p.min]<=ri&&!ban.includes(p.id)),out=[];for(let i=0;i<n&&pool.length;i++)out.push(pool.splice(Math.floor(r()*pool.length),1)[0].id);return out}
function phases6(id){const r=rng6('ph'+id),a=1+Math.floor(r()*10),b=11+Math.floor(r()*10);return ['PH'+String(a).padStart(2,'0'),'PH'+b]}

/* ============ 怪物等級 ============ */
const OLDB6=[1,5,10,15,20,26,30,34];
function ol2n6(L){for(let i=0;i<7;i++)if(L<OLDB6[i+1]){const f=clamp6((L-OLDB6[i])/(OLDB6[i+1]-OLDB6[i]),0,1);return Math.round(ZN6[i].lo+f*9)}return clamp6(ZN6[6].hi+(L-34)*2,1,100)}
function towerLv(f){return Math.min(100,25+Math.round(f*1.5))}
function foeLv6(id,rk){const m=MOBS[id]||{};if(RUN&&RUN.tower)return RUN.tlv||towerLv(RUN.floor||1);if(RUN&&RUN.trial||id==='shadow')return S.lv;
  if(RUN&&RUN.dg){const b=ol2n6(m.lv||1),dd=[0,3,6][RUN.dg.diff||0];return clamp6(Math.max(b,Math.min(S.lv,b+8))+dd+(rk==='B'?2:0),1,100)}
  const z=ZN6[zoneOf6()]||ZN6[0],lo=z.lo,hi=z.hi;
  if(rk==='B')return clamp6(Math.max(S.lv+1,Math.round((lo+hi)/2)),lo,hi);
  return clamp6(S.lv+(rk==='E'?1:0)+Math.floor(Math.random()*4)-2,lo,hi)}

/* ============ mkFoe6：等級範圍 × 階級 × 定位 × 種族 × 被動 ============ */
function mkFoe6(zi,rk,opt){opt=opt||{};const id=opt.id||pick(AREAS[zi].mobs),m=MOBS[id]||{n:id,ty:'brute'},L=opt.L||foeLv6(id,rk);
  const row=MLV6(L),R=RANK6[rk],role=opt.role||role6Of(id),O=ROLE6[role]||ROLE6.BAL,race=RACEZ6[raceOf(id)]||'野獸',u=Math.random(),rr=(a)=>lerp6(a[0],a[1],Math.random());
  const ps=opt.pass||passives6(id,role,rk);
  let hp=lerp6(row[1],row[2],u)*rr(R.hp)*O.hp*(ps.includes('P03')?1.08:1),atk=lerp6(row[3],row[4],u)*rr(R.atk)*O.atk,def=lerp6(row[5],row[6],u)*R.def*O.def*(ps.includes('P01')?1.1:1),mres=lerp6(row[7],row[8],u)*R.def*O.mres*(ps.includes('P02')?1.1:1);
  let ft=lerp6(row[9],row[10],u)*R.spd*O.spd/(ps.includes('P05')?1.05:1);ft=clamp6(ft,2,6);
  const D=endOn6()?[[1,1,1],[1.5,1.15,1.05],[2.2,1.3,1.1]][S.diff6||0]:[1,1,1];hp*=D[0];atk*=D[1];def*=D[2];mres*=D[2];
  if(rk==='E'&&L<20&&Date.now()>=EB325){hp*=1.3;atk*=1.3}   /* 3.2.26：前期（Lv.1～19）精英 HP、攻擊 +30%。只套用在這個時間之後開打的戰鬥，進行中的探索重播結果不變 */
  const f={id,name:m.n,lv:L,L,rank6:rk,role6:role,race6:race,tags:tags6Of(id,role,race),hp:Math.round(hp),max:Math.round(hp),atk:Math.round(atk*(ps.includes('P06')?1.05:1)),mag:Math.round(atk*(ps.includes('P07')?1.05:1)),def:Math.round(def),mres:Math.round(mres),
    eva:(role==='FAST'?8:0)+(ps.includes('P04')?5:0),crit:5+(ps.includes('P09')?5:0),cd6:150+(ps.includes('P10')?10:0),hit6:100+(ps.includes('P08')?5:0),pen6:{p:ps.includes('P30')?5:0,m:ps.includes('P31')?5:0},
    ft6:ft,sk6:opt.sk||skills6(id,role,rk),pass6:ps,ai6:rk==='B'?'AI10':(AI6[role]||'AI09'),ph6:rk==='B'?phases6(id):[],phx6:{},mcd:{},acts6:0,fhit6:0,atkM6:1,
    block6:ps.includes('P37')?8:0,thorn6:ps.includes('P19')?5:0,ten6:ps.includes('P32')?15:0,dr6First:ps.includes('P16')?15:0,critRes6:ps.includes('P40')?15:0,
    eres6:Object.assign({},ps.includes('P38')?{fire:10,ice:10,thunder:10}:{},ps.includes('P39')?{holy:10,dark:10}:{})};
  if(ps.includes('P20')||role==='WARD')f.fshield=Math.round(f.max*.05);
  return f}
const endOn6=()=>!!(S&&S.lv>=LVMAX&&S.cleared&&S.cleared[9]);

/* 主程式呼叫的 mkFoe(id,kind) 改用新表，保留舊欄位（霧、霧紋、惡夢詞綴、魔物機制） */
function mkFoe(id,kind){const m=MOBS[id],bs=!!(m&&m.boss)||kind==='boss',rk=bs?'B':kind==='elite'?'E':'N',nm=!!(RUN&&RUN.nm);
  const L=foeLv6(id,rk)+(nm?10:0),f=mkFoe6(zoneOf6(),rk,{id,L:Math.min(100,L)});
  const aff=[];if(nm){const ks=Object.keys(AFF).sort(()=>Math.random()-.5);aff.push(...ks.slice(0,bs?2:1))}
  if(aff.includes('rage'))f.atk=Math.round(f.atk*1.4),f.mag=Math.round(f.mag*1.4);if(aff.includes('shell'))f.def=Math.round(f.def*1.8),f.mres=Math.round(f.mres*1.8);if(aff.includes('swift'))f.eva+=15,f.crit+=15;
  if(RUN&&RUN.dg){const dd=RUN.dg.diff||0;f.hp=f.max=Math.round(f.max*[1,1.4,1.95][dd]);f.atk=Math.round(f.atk*[1,1.2,1.45][dd]);f.mag=Math.round(f.mag*[1,1.2,1.45][dd])}
  const pre=(nm?'惡夢・':'')+(rk==='E'?'精英':'');
  return Object.assign(f,{m,a:{},kind:bs?'boss':kind,mut:false,nm,aff,name:pre+m.n,fb:[],fshield:f.fshield||0,st:{},rage:1,bm:false,trait:m.mech||undefined,fog:FOGN(false,bs),fogMax:FOGN(false,bs)})}
function scaleFoe(){}
/* 開場被動與事件效果 */
const _startBattle6=startBattle;
startBattle=function(id,kind,nAdds){_startBattle6(id,kind,nAdds);if(!B)return;B.dmgT6=0;B.t06=Date.now();
  if(RUN&&RUN.rare6){RUN.rare6=0;B.rare6=1;B.hoard=1;B.name='稀有・'+B.m.n;B.hp=B.max=Math.round(B.max*1.15);B.log.push(`✪ 稀有的 ${B.m.n}！`)}
  if(RUN&&RUN.open6){const o=RUN.open6;RUN.open6=null;if(typeof stAdd==='function'){try{stAdd('p',o,{})}catch(e){}}B.log.push(o==='FOCUS'?'祭壇的祝福還在身上（專注）':'詛咒纏上了你（詛咒）');if(o==='CURSE')B.bonusGear6=1}
  if(RUN&&RUN.bonus6){B.bonus6=RUN.bonus6;RUN.bonus6=null}
  dexSkill6()};

/* ============ 怪物 AI：冷卻、條件、權重 ============ */
function condOk6(k,f){const s=stats(),hp=S.hp/Math.max(1,s.HP)*100,fh=f.hp/f.max*100,L=B.lastP6||{};
  switch(k.cond){case 'hitP':return !!L.phys;case 'pShield':return B.shield>0||has6('p','SHIELD');case 'evaded':return !!L.miss;case 'pSkill':return !!L.skill;
    case 'pDebuff':return pDebuff6();case 'selfLow':return fh<k.cv;case 'pLow':return hp<k.cv;case 'pHigh':return hp>k.cv;case 'pSt':return has6('p',k.cv)||(k.cv==='POISON'&&B.pst&&B.pst.poison>0)||(k.cv==='BURN'&&B.pst&&B.pst.burn>0);
    case 'selfRage':return has6(f,'RAGE');case 'acts5':return (f.acts6||0)>=5}return true}
function pDebuff6(){try{if(typeof stList==='function')return stList('p').some(id=>STX[id]&&STX[id].bad)}catch(e){}const p=B.pst||{};if(p.poison>0||p.burn>0||p.bleed>0||p.weak>0||p.stun>0)return true;return ['POISON','BURN','BLEED','WEAK','ARMOR','RESIST','SLOW','FROST','SHOCK','CURSE','BLIND','VULN','FEAR','MARK','DRAIN','ROOT','WOUND','FATIGUE','SILENCE'].some(x=>has6('p',x))}
function foePick(f){f=f||B;if(!B||!f||!f.sk6)return null;const t=f.ac||0,fh=f.hp/f.max,ph=f.hp/f.max<.5?1:0;
  const C=f.sk6.filter(id=>{const k=SKM[id];if(!k)return false;if((f.mcd[id]||0)>t)return false;if(k.cond&&!condOk6(k,f))return false;if(k.heal&&fh>.7)return false;if(k.cleanse&&!foeDebuff6(f))return false;if(k.selfSt&&has6(f,k.selfSt))return false;return true});
  if(!C.length)return null;
  const W=C.map(id=>{const k=SKM[id];let w=k.w||50;const ai=f.ai6;
    if(ai==='AI01'&&k.pow&&k.pow*(k.h||1)>=Math.max(...C.map(x=>(SKM[x].pow||0)*(SKM[x].h||1))))w*=2;
    if(ai==='AI02'&&fh<.4&&k.cat==='防禦')w*=3;
    if(ai==='AI03'&&k.cond&&pDebuff6())w*=3;
    if(ai==='AI04'&&k.cat==='ATB')w*=2;
    if(ai==='AI05'&&k.cat==='持續傷害')w*=2;
    if(ai==='AI06'&&fh<.5&&k.cat==='恢復')w*=3;
    if(ai==='AI07'&&k.cat==='反制')w*=3;
    if(ai==='AI08'&&fh<.3&&k.pow)w*=3;
    if(ai==='AI10'){if(k.cat==='首領')w*=ph?3:.5}
    if(k.cat==='基礎')w=ai==='AI09'?10:50;
    return w});
  if(f.ai6==='AI09'){const nb=C.find(id=>SKM[id].cat!=='基礎');if(nb&&Math.random()<.5)return nb}
  let r=Math.random()*W.reduce((a,b)=>a+b,0);for(let i=0;i<C.length;i++)if((r-=W[i])<0)return SKM[C[i]].cat==='基礎'?null:C[i];return null}
function foeDebuff6(f){if(f.st&&Object.values(f.st).some(v=>v>0))return true;return ['POISON','BURN','BLEED','WEAK','ARMOR','RESIST','SLOW','FROST','SHOCK','CURSE','HEX','VULN','FEAR','MARK','SCORCH','EXPOSE'].some(x=>has6(f,x))}

/* ============ 首領階段（70%、35% 各一次） ============ */
function phaseChk6(fx,f){f=f||B;if(!f)return;if(!f.ph6||!f.ph6.length||f.hp<=0)return;
  for(const pid of f.ph6){const P=PHASE6[pid];if(!P||f.phx6[pid]||f.hp/f.max*100>P.at)continue;f.phx6[pid]=1;const fx2=P.fx;let m;
    if(/^攻擊\+10%/.test(fx2)){f.atk=Math.round(f.atk*1.1);f.mag=Math.round(f.mag*1.1)}
    else if(/^速度\+10%/.test(fx2))f.ft6=Math.max(2,f.ft6/1.1);
    else if(/^(?:防禦|物防)\+15%/.test(fx2))f.def=Math.round(f.def*1.15);
    else if(/^魔抗\+15%/.test(fx2))f.mres=Math.round(f.mres*1.15);
    else if(/^物防穿透/.test(fx2))f.pen6.p+=5;
    else if(/^魔抗穿透/.test(fx2))f.pen6.m+=5;
    else if((m=fx2.match(/^回HP(\d+)%/))){const h=Math.round(f.max*m[1]/100);f.hp=Math.min(f.max,f.hp+h);if(fx)fx.fheal=h}
    else if((m=fx2.match(/^護盾(\d+)%HP/)))f.fshield=(f.fshield||0)+Math.round(f.max*m[1]/100);
    else if(/^清除全部負面/.test(fx2)){try{stClearBad(f,99)}catch(e){}}
    else if((m=fx2.match(/^下次命中附加([A-Z]+)/)))f.nextInf6=m[1];
    else if(/預告強招M09/.test(fx2))f.next='v6M09';
    else if(/^自身行動條\+20/.test(fx2))f.rtg=Math.min(99,(f.rtg||0)+20);
    else if(/^自身(?:防禦|物防)-15%、攻擊\+15%/.test(fx2)){f.def=Math.round(f.def*.85);f.atk=Math.round(f.atk*1.15);f.mag=Math.round(f.mag*1.15)}
    else if(/^爆擊\+10/.test(fx2))f.crit+=10;
    else if(/^解鎖/.test(fx2)){const last=V6.MSK.filter(t=>t.cat==='首領').slice(-1)[0];if(last&&!f.sk6.includes('v6'+last.id))f.sk6.push('v6'+last.id)}
    blog(`${f.name}【${P.n}】${fx2}`);if(fx){fx.cut=P.n;fx.fsk='m_rage'}}}

/* ============ 傷害到玩家 ============ */
const st6Src=f=>({atk:f.atk,mag:f.mag,lv:f.L});
/* 每場戰鬥內的怪物編號（依第一次需要的順序發號，不用亂數；換目標時跟著怪走，見 FKX7） */
function fuid6(f){if(!f||!B)return 0;return f.uid6||(f.uid6=B.fuN6=(B.fuN6||0)+1)}
/* 玩家身上的獵印：來源怪對玩家的直接傷害倍率（其他怪＝1） */
function pMark6(f){try{const x=B&&B.psx&&B.psx.MARK;if(!x||!f||!f.uid6||!x.src||x.src.uid!==f.uid6||!has6('p','MARK'))return 1;return 1+(+stVal('p','markIn')||0)/100}catch(e){return 1}}
function inflict6(id,f,o){o=o||{};if(!id)return;if(typeof stAdd==='function'){try{const so=Object.assign({src:st6Src(f)},o);if(id==='MARK'){/* 獵印（怪→玩家）：記下來源怪的編號，持續 2 次玩家行動；重上＝刷新不疊加 */so.src.uid=fuid6(f);if(so.dur==null)so.dur=2}stAdd('p',id,so);blog(`你陷入${(V6.STAT.find(x=>x.id===id)||{n:id}).n}`);return}catch(e){}}
  const M={POISON:['poison',3],BURN:['burn',2],BLEED:['bleed',3],WEAK:['weak',2],STUN:['stun',1]}[id];if(M&&B.pst){B.pst[M[0]]=Math.max(B.pst[M[0]]||0,M[1]);blog(`你陷入${HST[M[0]]||M[0]}`)}}
function mobSelfSt6(f,id,v){if(typeof stAdd==='function'){try{stAdd(f,id,id==='SHIELD'?{v,amt:Math.round(f.max*.08),dur:2}:{v})/* 護盾（骨盾）：吸收最大HP 8%，持續自己 2 次行動；同類不疊加（stAdd 取較高剩餘量，重放只補回、不相加） */;return}catch(e){}}
  const M={HARDEN:{def:.25},WARD:{mres:.25},GUARD:{def:.25},RAGE:{atk:.2},FOCUS:{crit:10},HASTE:{},THORN:{},SHIELD:{}}[id]||{};if(id==='SHIELD')f.fshield=(f.fshield||0)+Math.round(f.max*.08);else f.fb.push(Object.assign({id:'v6'+id,n:(V6.STAT.find(x=>x.id===id)||{n:id}).n,t:2},M))}
/* 怪物傷害類型資料（v23.1）：戰鬥時不再看招式名稱猜類型，全部查下面的表。
   類型：SLASH 斬／BLUNT 打／PIERCE 刺／FIRE 炎／ICE 霜／THUNDER 雷／HOLY 聖／DARK 暗／NEUTRAL 無（不吃任何屬性減傷）。每一擊只有一個類型。
   物理招只會是 斬／打／刺／無，魔法招只會是 炎／霜／雷／聖／暗／無；表上的類型與實際結算的物魔別對不上時一律當無。
   MSKTYPE6：招式模板 id → 類型，所有會造成傷害的模板都有；'ATK'＝這招沒有固定類型，跟著出招怪物自己的普攻類型（猛擊、魔彈、強力衝擊、各種追擊／反擊）。
   MSKARCH6：野獸系怪物的招式會依種族換名字（ALT6），換名後類型不同的物理招在這裡覆寫（魔法招換名只加種族動作，元素不變，不用覆寫）。
   MSKLEG6：純物理的非野獸怪（傀儡、騎士…）把魔法系首領招換成物理外觀時的覆寫。
   MOBATK6：每隻怪物的普攻類型，'物理類型' 或 '物理類型/魔法類型'（普攻是魔彈或以魔法結算時用後者；沒寫＝無）。 */
const MTYN6={SLASH:'斬',BLUNT:'打',PIERCE:'刺',FIRE:'炎',ICE:'霜',THUNDER:'雷',HOLY:'聖',DARK:'暗',NEUTRAL:'無'};
const MTYP6={SLASH:1,BLUNT:1,PIERCE:1},MTYM6={FIRE:1,ICE:1,THUNDER:1,HOLY:1,DARK:1};
const MSKTYPE6={M01:'ATK',M02:'ATK',M03:'BLUNT',M04:'PIERCE',M05:'FIRE',M08:'NEUTRAL',M09:'ATK',
  M010:'BLUNT',M011:'PIERCE',M012:'BLUNT',M013:'PIERCE',M014:'SLASH',M015:'BLUNT',M016:'BLUNT',M017:'SLASH',M018:'BLUNT',M019:'BLUNT',M020:'BLUNT',M021:'PIERCE',M022:'BLUNT',M023:'BLUNT',
  M024:'ICE',M025:'THUNDER',M026:'DARK',M027:'HOLY',M028:'NEUTRAL',M029:'NEUTRAL',M030:'FIRE',M031:'ICE',M032:'THUNDER',M033:'DARK',M034:'NEUTRAL',M035:'HOLY',M036:'NEUTRAL',M037:'NEUTRAL',
  M038:'SLASH',M039:'SLASH',M040:'PIERCE',M041:'SLASH',M042:'BLUNT',M043:'PIERCE',M044:'BLUNT',M045:'PIERCE',M046:'PIERCE',M047:'SLASH',
  M048:'NEUTRAL',M049:'NEUTRAL',M050:'NEUTRAL',M051:'NEUTRAL',M052:'FIRE',M053:'ICE',M054:'NEUTRAL',M055:'DARK',M056:'NEUTRAL',M057:'DARK',
  M058:'DARK',M059:'DARK',M060:'DARK',M061:'NEUTRAL',M062:'DARK',M063:'DARK',M064:'DARK',M065:'NEUTRAL',M066:'NEUTRAL',M067:'NEUTRAL',M068:'DARK',M069:'NEUTRAL',M070:'NEUTRAL',M071:'NEUTRAL',M072:'NEUTRAL',
  M073:'BLUNT',M074:'NEUTRAL',M075:'NEUTRAL',M076:'NEUTRAL',M077:'NEUTRAL',M078:'BLUNT',M079:'NEUTRAL',M080:'BLUNT',M081:'NEUTRAL',M082:'NEUTRAL',
  M094:'DARK',M099:'DARK',M100:'DARK',
  M113:'SLASH',M114:'ATK',M115:'ATK',M116:'ATK',M117:'ATK',M118:'ATK',M119:'ATK',M120:'ATK',M121:'ATK',M122:'ATK',
  M123:'ATK',M124:'ATK',M125:'ATK',M126:'ATK',M127:'ATK',M128:'ATK',M129:'ATK',M130:'ATK',M131:'ATK',M132:'ATK',M133:'PIERCE',M134:'ATK',M135:'BLUNT',M136:'ATK',
  M137:'NEUTRAL',M138:'NEUTRAL',M139:'FIRE',M140:'ICE',M141:'THUNDER',M142:'HOLY',M143:'DARK',M144:'NEUTRAL',M145:'DARK',M146:'NEUTRAL',M147:'DARK',M148:'NEUTRAL',M149:'NEUTRAL',M150:'NEUTRAL'};
const MSKARCH6={
  wolf:{M012:'PIERCE',M015:'SLASH',M018:'ATK',M020:'PIERCE',M023:'SLASH',M042:'PIERCE',M044:'SLASH'},
  boar:{M08:'BLUNT',M014:'PIERCE',M017:'BLUNT',M038:'BLUNT',M039:'BLUNT',M040:'BLUNT',M041:'BLUNT',M046:'BLUNT',M047:'BLUNT'},
  spider:{M03:'PIERCE',M010:'PIERCE',M012:'NEUTRAL',M014:'PIERCE',M018:'NEUTRAL',M019:'PIERCE',M020:'PIERCE',M023:'PIERCE',M038:'PIERCE',M042:'NEUTRAL',M044:'SLASH'},
  scorp:{M03:'SLASH',M08:'SLASH',M010:'SLASH',M011:'SLASH',M017:'BLUNT',M019:'SLASH',M020:'SLASH',M023:'SLASH',M044:'SLASH'},
  bug:{M03:'PIERCE',M012:'PIERCE',M014:'PIERCE',M020:'PIERCE',M023:'PIERCE',M038:'PIERCE',M039:'PIERCE',M041:'PIERCE',M044:'NEUTRAL'},
  reptile:{M010:'PIERCE',M014:'PIERCE',M017:'BLUNT',M019:'PIERCE',M020:'PIERCE',M023:'PIERCE',M038:'PIERCE',M039:'PIERCE',M041:'PIERCE',M045:'NEUTRAL',M046:'BLUNT',M047:'BLUNT'},
  bird:{M010:'PIERCE',M015:'SLASH',M020:'PIERCE',M023:'SLASH',M044:'SLASH',M045:'SLASH'},
  beast:{M044:'SLASH',M046:'BLUNT'}};
const MSKLEG6={M142:'NEUTRAL',M147:'ICE'};
const MOBATK6={cursearmor:'SLASH/DARK',shadowpriest:'BLUNT/DARK',gatewarden:'SLASH/FIRE',mistcrow:'PIERCE',shieldbandit:'BLUNT',tollcaptain:'SLASH',inkslime:'BLUNT',pagewraith:'NEUTRAL/DARK',sealguard:'SLASH',orebeetle:'BLUNT',gasbat:'PIERCE/ICE',lampghost:'NEUTRAL/FIRE',drillmole:'PIERCE',icebear:'SLASH/ICE',snowshaman:'BLUNT/ICE',icethorn:'PIERCE/ICE',yetichief:'BLUNT/ICE',thornboar:'BLUNT',mosscrab:'BLUNT',windfairy:'NEUTRAL',wolfrider:'PIERCE',sporemother:'NEUTRAL',mirrormoth:'NEUTRAL',rootguard:'BLUNT',elderdruid:'BLUNT',slime:'BLUNT',hornrabbit:'PIERCE',goblin:'SLASH',goblinboss:'SLASH',shroom:'PIERCE',wolf:'PIERCE',treant:'BLUNT',treeking:'BLUNT',bat:'PIERCE/DARK',skeleton:'SLASH/DARK',golem:'BLUNT',worm:'PIERCE',snowwolf:'PIERCE/ICE',icesprite:'NEUTRAL/ICE',frostgiant:'BLUNT/ICE',icedragon:'SLASH/ICE',darkknight:'SLASH/DARK',phantom:'NEUTRAL/DARK',demon:'SLASH/FIRE',zenos:'BLUNT/DARK',shadow:'SLASH',bogslime:'BLUNT',sparkrabbit:'PIERCE/THUNDER',soulshroom:'PIERCE/DARK',shadewolf:'PIERCE/DARK',lavabat:'PIERCE/FIRE',crystalgolem:'BLUNT',blizzardwolf:'PIERCE/ICE',stormsprite:'NEUTRAL/ICE',bloodknight:'SLASH/DARK',voidwraith:'NEUTRAL/DARK',rabbitking:'PIERCE',moonwolf:'PIERCE',foreman:'SLASH/DARK',giantking:'BLUNT/ICE',mistgeneral:'SLASH/DARK',bandit:'SLASH',deserter:'SLASH',stormhawk:'PIERCE/THUNDER',weathergolem:'BLUNT/THUNDER',bookworm:'PIERCE',waterwraith:'NEUTRAL',rustguard:'SLASH',archivist:'BLUNT',dragonling:'PIERCE/FIRE',wyvern:'SLASH',rockdrake:'BLUNT',elderdragon:'SLASH/FIRE',impling:'SLASH/DARK',voidhound:'PIERCE/DARK',abysseye:'NEUTRAL/DARK',abyssbeast:'SLASH/DARK',castleknight:'SLASH/DARK',ghostmage:'BLUNT/DARK',gargoyle:'SLASH',castleguard:'SLASH/DARK',mxabad:'PIERCE',mxabaf:'PIERCE',mxabaj:'PIERCE',mxabba:'PIERCE',mxabbd:'PIERCE',mxabbe:'BLUNT',mxabbf:'PIERCE',mxabbh:'PIERCE',mxabbj:'BLUNT',mxabca:'SLASH',mxacab:'BLUNT',mxacac:'PIERCE',mxacag:'PIERCE',mxacbd:'PIERCE',mxacbg:'PIERCE',mxacbh:'PIERCE',mxacbi:'PIERCE',mxacbj:'PIERCE',mxacca:'BLUNT',mxadac:'PIERCE/FIRE',mxadad:'PIERCE',mxadae:'PIERCE',mxadag:'BLUNT',mxadba:'PIERCE/FIRE',mxadbd:'PIERCE/FIRE',mxadbe:'BLUNT',mxadbf:'PIERCE/FIRE',mxadbg:'SLASH/FIRE',mxadbi:'BLUNT',mxadbj:'PIERCE/FIRE',mxadca:'BLUNT/FIRE',mxaeac:'BLUNT',mxaead:'PIERCE',mxaeae:'PIERCE',mxaeag:'PIERCE',mxaeaj:'BLUNT',mxaeba:'PIERCE',mxaebd:'BLUNT',mxaebe:'PIERCE',mxaebf:'PIERCE',mxaebg:'BLUNT',mxaebh:'BLUNT',mxaebi:'PIERCE',mxaebj:'NEUTRAL',mxaeca:'NEUTRAL',mxafab:'PIERCE/ICE',mxafac:'PIERCE/ICE',mxafad:'BLUNT/ICE',mxafag:'PIERCE/ICE',mxafaj:'BLUNT/ICE',mxafbg:'PIERCE/ICE',mxafbh:'SLASH',mxafca:'PIERCE/ICE',mxagac:'BLUNT/DARK',mxagae:'PIERCE/DARK',mxagaf:'BLUNT/DARK',mxagag:'PIERCE/DARK',mxagbe:'BLUNT/DARK',mxagbh:'SLASH/DARK',mxagca:'SLASH/DARK',mxahab:'BLUNT',mxahac:'PIERCE/THUNDER',mxahae:'BLUNT',mxahaf:'NEUTRAL',mxahag:'PIERCE/THUNDER',mxahaj:'PIERCE/THUNDER',mxahba:'BLUNT',mxahbd:'BLUNT',mxahbg:'BLUNT/THUNDER',mxahbh:'BLUNT',mxahbi:'BLUNT',mxahca:'BLUNT',mxaiad:'PIERCE',mxaiae:'PIERCE',mxaiaf:'SLASH/FIRE',mxaiag:'SLASH/ICE',mxaiba:'PIERCE',mxaibd:'SLASH',mxaibe:'SLASH/FIRE',mxaibf:'SLASH/ICE',mxaibg:'SLASH',mxaibh:'SLASH/ICE',mxaibi:'SLASH',mxaibj:'SLASH',mxajab:'BLUNT/DARK',mxajae:'PIERCE/DARK',mxajaf:'PIERCE/DARK',mxajag:'PIERCE/DARK',mxajbd:'SLASH/DARK',mxajbe:'SLASH/DARK',mxajbf:'NEUTRAL/DARK',mxajbg:'BLUNT/DARK',mxajbh:'SLASH/DARK',mxajbi:'PIERCE/DARK',mxajbj:'SLASH/DARK',mxbaac:'SLASH/DARK',mxbaad:'PIERCE/DARK',mxbaae:'SLASH/DARK',mxbaaf:'SLASH',mxbaag:'BLUNT',mxbaaj:'BLUNT/DARK',mxbaba:'PIERCE/DARK',mxbabd:'SLASH',mxbabe:'SLASH/DARK',mxbabf:'SLASH/DARK',mxbabg:'BLUNT',mxbabh:'SLASH',mxbabi:'SLASH',dummy8:'NEUTRAL'};
/* 怪物 mid 的普攻類型（mag＝這一擊以魔法結算）；回傳含 NEUTRAL */
function mobAtk6(mid,mag){const v=String(MOBATK6[mid]||'NEUTRAL').split('/'),t=mag?(v[1]||v[0]):v[0];return (mag?MTYM6[t]:MTYP6[t])?t:'NEUTRAL'}
/* 招式 k（SKM 物件）由怪物 mid 使出時的類型；dmid＝決定招式顯示名稱的那隻怪（戰鬥中＝B.id，和 ALT6 換名用同一個來源），回傳含 NEUTRAL。純查表，不看名稱、不用亂數。 */
function mobSkType6(k,mag,mid,dmid){const id=k&&k.v6;if(!id)return mobAtk6(mid,mag);
  let t=MSKTYPE6[id]||'NEUTRAL',a=null;try{a=typeof ALT6!=='undefined'&&dmid?ALT6.of(dmid):null}catch(e){}
  if(a&&a.arch&&MSKARCH6[a.arch]&&MSKARCH6[a.arch][id])t=MSKARCH6[a.arch][id];else if(a&&!a.arch&&a.o&&a.o[id]&&MSKLEG6[id])t=MSKLEG6[id];
  if(t==='ATK')return mobAtk6(mid,mag);
  return (mag?MTYM6[t]:MTYP6[t])?t:'NEUTRAL'}
/* 給屬性減傷用：有類型回傳類型，無類型回傳 ''。f＝出招的怪物；沒有招式資料（普攻）就用牠的普攻類型。 */
function mobTag6(k,mag,f){const mid=f&&f.id,t=mobSkType6(k,mag,mid,(typeof B!=='undefined'&&B&&B.id)||mid);return t==='NEUTRAL'?'':t}
/* 顯示用：怪物的普攻類型文字（圖鑑、怪物情報） */
function mobAtkLbl6(mid){try{const m=MOBS[mid]||{},r=role6Of(mid),mag=['MAGE','WARD','DOT','DRAIN'].includes(r)||m.ty==='caster';return MTYN6[mobAtk6(mid,mag)]}catch(e){return MTYN6.NEUTRAL}}
/* 直接攻擊一次：回傳 {d,miss,cr,blk} */
function foeHit6(f,k,s,o){o=o||{};const mag=k?(k.either?f.mag>=f.atk&&f.role6==='MAGE':!!k.mag):(f.role6==='MAGE'||f.role6==='WARD'),pw=k?k.pow:1,h=k&&k.h||1;
  /* v21.5：命中分兩段判定（機率與舊版相同）：先判敵人命中率（自然未命中），再判玩家迴避（被動迴避，會觸發迴避事件） */
  const acc=clamp6((f.hit6||100)-(has6(f,'BLIND')?15:0),0,100)/100,eva=clamp6((s.EVA||0)+(typeof buffSum==='function'?buffSum('eva'):0),0,95)/100;
  if(!o.sure){if(Math.random()>acc)return{d:0,miss:1};if(Math.random()<eva)return{d:0,miss:1,ev:1}}
  const hpP=S.hp/Math.max(1,s.HP);
  let am=(typeof raceAtk36==='function'&&rule246()?raceAtk36(f):1)*(f.atkM6||1)*(1+fbSum('atk'))*/* v23.0：狂暴／恐懼／虛弱已由 foeWrap6（foeOutMul6）套用，這裡不再重複乘 */(mag&&has6(f,'HEX')?.85:1)*(f.st&&f.st.weak>0?.75:1)*grudgeM()*(rule246()&&f.trait==='enrage'&&(f===B?(B.turn||0):(f.ac||0))>=8?1.8:1);
  const ps=f.pass6||[];if(ps.includes('P21')&&f.hp/f.max<.3)am*=1.1;if(f.role6==='BERSERK'&&f.hp/f.max<.3)am*=1.1;if(ps.includes('P26')&&!f.fhit6)am*=1.15;if(ps.includes('P27')&&hpP<.3)am*=1.1;if(ps.includes('P28')&&pDebuff6())am*=1.05;
  if(ps.includes('P35')&&(f.acts6||0)%3===2)am*=1.1;
  if(typeof stVal==='function'){try{am*=1-clamp6(+stVal(f,'dmgDown')||0,0,30)/100}catch(e){}}
  const base=(mag?f.mag:f.atk)*pw*h*am;
  const pen=mag?f.pen6.m:f.pen6.p,def=(mag?(s.MRES||0):(s.DEF||0)*(1+(typeof buffSum==='function'?buffSum('def'):0))*(1-(k&&k.pierce||0)))*(1-clamp6(pen,0,30)/100);
  let d=base*100/(100+Math.max(0,def))*(.9+Math.random()*.2),cr=false;
  if(Math.random()*100<(f.crit||5)+(has6(f,'FOCUS')?10:0)+fbSum('crit')){d*=(f.cd6||150)/100;cr=true}
  let vul=(mag&&has6('p','SHOCK')?10:0);   /* v23.0：易傷已由 foeWrap6（pInMul6）套用，不再重複 */vul=Math.min(25,vul);d*=1+vul/100;
  const red=Math.min(40,(mag?(s.MRED||0):(s.PRED||0)));d*=1-red/100;   /* v23.0：守勢減傷已由 foeWrap6（pInMul6）套用，不再重複 */
  /* 屬性減傷詞條：招式類型對得上才乘一次 (1-TYPER/100)，上限 20；獨立乘區，不併入上面物理／魔法減傷的 40 上限，原本的減傷算法不變。 */
  const tt=mobTag6(k,mag,f);{const tr=tt&&s.TYPER?+s.TYPER[tt]||0:0;if(tr>0)d*=1-Math.min(20,tr)/100}
  let blk=false;if(!mag&&Math.random()*100<Math.min(35,s.BLOCK||0)){d*=Math.max(.3,.65-(typeof effSum==='function'?effSum('blockRed'):0)/100);blk=true}/* 格擋減傷天賦（T0523、T1234） */
  if(ps.includes('P29')&&(B.shield>0||has6('p','SHIELD')))d*=1.15;
  return{d,cr,blk,mag,tt}}
function applyHit6(f,r,fx,k,nm,o){o=o||{};const s=stats();let d=r.d;
  d*=pMark6(f);/* 獵印：只有上印的那隻怪的直接傷害 +10%，每次命中乘一次（不放在 foeWrap6／foeHit6，避免重複，也不影響持續傷害） */
  if(B.lunaWard){d*=.6;B.lunaWard=0;blog('魔法護盾擋下了部分衝擊')}
  if(B.guard)d*=o.big?.25:.5;if(B.guard&&o.big){B.opening=1;blog('✦ 完美防禦！下次攻擊傷害 +50%');setTimeout(()=>{try{talk('guard')}catch(e){}},600)}
  d=Math.max(1,Math.round(d));let ab=0;if(B.shield>0){ab=Math.min(B.shield,d);B.shield-=ab;d-=ab}
  S.hp=Math.max(0,S.hp-d);B.dmgT6=(B.dmgT6||0)+d;fx.d=(fx.d||0)+d;fx.cr=fx.cr||r.cr;fx.quake=!!k||d>s.HP*.15;f.fhit6=1;
  try{SFX.hurt(k&&!B.rt?.85:0);buzz(k?120:50)}catch(e){}
  blog(`${f.name} 的${nm}造成 ${d} 傷害${r.tt&&MTYN6[r.tt]?'〔'+MTYN6[r.tt]+'〕':''}${r.cr?'（爆擊）':''}${ab?`（護盾吸收 ${ab}）`:''}${r.blk?'（格擋率）':''}`);
  if(S.hp<=0&&B.endure){S.hp=1;B.endure=0;blog('鬥氣護體！以 1 HP 撐了下來')}
  if(S.hp<=0&&typeof gearFatal6==='function'&&gearFatal6()){S.hp=1;blog('【不屈】撐住了致命一擊')}
  if(S.hp>0&&typeof gearLowHp6==='function'&&S.hp<stats().HP*.3){const a=gearLowHp6();if(a>0&&typeof stAdd==='function'){try{stAdd('p','SHIELD',{amt:a,dur:2});blog(`套裝護盾展開（${a}）`)}catch(e){}}}
  if(s.THORN&&d>0&&f.hp>1){const t=Math.min(f.hp-1,Math.max(1,Math.round(d*s.THORN/100)));f.hp-=t;blog(`反傷 ${t}`)}
  const ps=f.pass6||[],dr=(k&&k.drain||0)+(ps.includes('P18')?.05:0)+(f.role6==='DRAIN'?.08:0)+((f.aff||[]).includes('leech')?.3:0);
  if(dr&&d>0){const h=Math.round(d*dr);f.hp=Math.min(f.max,f.hp+h);if(h>0){fx.fheal=(fx.fheal||0)+h;blog(`${f.name} 吸取了 ${h} HP`)}}
  if(k&&k.inf&&Math.random()<(k.p||1))inflict6(k.inf,f,{dur:k.idur,v:k.iv});
  if(f.nextInf6){inflict6(f.nextInf6,f,{});f.nextInf6=null}
  const P={P11:'POISON',P12:'BURN',P13:'FROST',P14:'BLEED',P15:'SHOCK'};for(const p of ps)if(P[p]&&(f.mcd[p]||0)<=(f.ac||0)&&Math.random()<.15){f.mcd[p]=(f.ac||0)+4;inflict6(P[p],f,{})}
  if(f.role6==='VENOM'&&Math.random()<.2)inflict6('POISON',f,{dur:2});
  if((f.aff||[]).includes('venom')){if(rule246())inflict6('POISON',f,{dur:2});else if(B.pst)B.pst.poison=Math.max(B.pst.poison||0,2)}
  if(k&&k.atbHit&&B.rt){B.rt.pg=Math.max(0,B.rt.pg-k.atbHit);blog(`你的行動條被打退了`)}}
/* v21.5：一次敵方攻擊的範圍，用來讓同一次攻擊的格擋／迴避事件只觸發一次 */
function foeAttack6(f,id,fx,o){const tok=B?(B.atkN=(B.atkN||0)+1):0,sv=B?B.inAtk:null;if(B)B.inAtk=tok;try{return foeAttack6x(f,id,fx,o)}finally{if(B)B.inAtk=sv}}
function foeAttack6x(f,id,fx,o){o=o||{};const s=stats(),k=id?SKM[id]:null,nm=k?`【${k.n}】`:'攻擊';
  if(k&&k.v6&&B.rt)f.mcd[id]=(f.ac||0)+(k.cd||0)+1;
  if(k){fx.cut=k.n;fx.fsk=id;dexSkill6(id)}
  if(k&&!k.pow){const ps=[];
    if(k.heal){const h=Math.round(f.max*Math.min(k.heal,f.kind==='boss'?.03:1)*(has6(f,'BURN')||(f.st&&f.st.burn>0)?.5:1));f.hp=Math.min(f.max,f.hp+h);fx.fheal=h;ps.push(`回復 ${h} HP`)}
    if(k.selfSt){mobSelfSt6(f,k.selfSt,k.sv);ps.push((V6.STAT.find(x=>x.id===k.selfSt)||{n:k.selfSt}).n)}
    if(k.cleanse){try{stClearBad(f,1)}catch(e){}ps.push('清除負面')}
    if(k.atbSelf&&B.rt)f.rtg=Math.min(99,(f.rtg||0)+k.atbSelf);
    if(k.inf)inflict6(k.inf,f,{v:k.iv});
    if(!k.v6){if(k.self){f.fb.push(Object.assign({id,n:k.n},k.self));ps.push(k.d)}if(k.shield){f.fshield=Math.round(f.max*k.shield);ps.push(`護盾 ${f.fshield}`)}}
    blog(`${f.name} 使用${nm}${ps.length?'，'+ps.join('，'):''}`);return}
  if(k&&k.atbSelf&&B.rt)f.rtg=Math.min(99,(f.rtg||0)+k.atbSelf);
  if((!o.add||(B.coop&&!B.ally))&&!(B.rt&&(B.rt.pr>B.rt.t||B.rt.ev>B.rt.t))&&allyTgt()){const r=foeHit6(f,k,s,{sure:1});allyHurt(r.d,nm,f.name);return}
  if(B.rt&&rtReact(fx,nm,o.add?f:null,k||(f.role6==='MAGE'?{mag:1}:null),o.big)){return}
  const r=foeHit6(f,k,s);
  if(r.miss){fx.miss=1;try{SFX.miss()}catch(e){}blog(r.ev?`你閃開了 ${f.name} 的${nm}`:`${f.name} 的${nm}落空了`);B.lastE6=1;if(r.ev&&S.hp>0)try{onEvade6('passive')}catch(e){}return}
  applyHit6(f,r,fx,k,nm,o);
  if(r.blk&&B&&S.hp>0)try{onBlock6('passive')}catch(e){}/* v21.5：被動格擋也觸發格擋事件 */
  /* 連擊被動：再補 35% */
  if((f.pass6||[]).includes('P36')&&S.hp>0&&Math.random()<.03){const r2=Object.assign({},r,{d:r.d*.35});applyHit6(f,r2,fx,null,'連擊',o)}}

/* ============ 怪物回合：tick＝每 3 秒結算，act＝出手 ============ */
function foeTurn(){if(!B)return;
  if(B.treasure&&B.turn>=(B.rt?6:3)&&B.hp>0){B=null;RUN.view={type:'res',title:'寶藏魔物逃走了',text:'牠抱著閃亮的寶物鑽進草叢，不見了。'};render();return}
  if(MODAL&&MODAL.k==='foe'){setTimeout(foeTurn,300);return}
  const TK=!B.rt||B.rtPh==='act',AC=!B.rt||B.rtPh==='act';if(TK)B.tk=0;const s=stats();
  /* V7.3：沒有每 3 秒結算，全部改在怪物自己行動前結算 */
  if(TK){B.actor=B;tick6(s);if(!B)return;if(B.hp<=0||S.hp<=0)B.actor=null;if(!B)return;if(B.hp<=0){render();winSoon(1350);return}if(S.hp<=0){if(B.rt)B.rt.done=1;render();setTimeout(lose,1100);return}}
  if(!B.rt){allyAct();if(B.hp<=0){render();winSoon(1350);return}}
  const fx=AC?(B.fx={by:'foe'}):{};
  if(AC){phaseChk6(fx);
    if(B.st.stun>0||has6(B,'STUN')){if(B.st.stun>0&&!B.rt)B.st.stun--;fx.stun=1;blog(`${B.name} 暈眩中`)}
    else{const id='next' in B?B.next:foePick();delete B.next;const k=id?SKM[id]:null;
      foeAttack6(B,id,fx,{big:!!(k&&isDng(k))});B.acts6=(B.acts6||0)+1;B.lastP6={}}
    if(B.opn2){B.opening=0;B.opn2=0}
    if(!('next' in B))B.next=foePick();
    if(B.rt){B.ac=(B.ac||0)+1;B.actor=null;if(B.st&&!has6(B,'STUN'))B.st.stun=0}}
  if(!B.rt)for(const f of B.adds||[]){if(f.hp<=0||S.hp<=0)continue;if(f.st.stun>0){f.st.stun--;continue}const r={};foeAttack6(f,null,fx,{add:1})}
  if(S.hp<=0){if(B.rt)B.rt.done=1;render();setTimeout(lose,1100);return}
  if(B.hp<=0){render();winSoon(1350);return}
  if(B.rt){if(AC)rtFoeDone(fx);render();return}
  B.busy=false;render()}
function tick6(s){const usedTick=typeof stTick==='function';
  if(usedTick){try{if(B.rt)stTick(B);else{stTick('p');stTick(B);for(const f of B.adds||[])if(f.hp>0)stTick(f)}}catch(e){}}
  else{for(const k of ['poison','burn'])if(B.st[k]>0){const d=Math.max(1,Math.round(B.max*(k==='poison'?.05:.04)*(B.kind==='boss'?.5:1)));B.hp=Math.max(0,B.hp-d);try{dsrc(k==='burn'?'灼燒':'中毒',d)}catch(e){}B.st[k]--;blog(`${B.name} 受到${FOE[k]}傷害 ${d}`)}
    try{addsDot()}catch(e){}
    for(const [h,r,n] of [['poison',.04,'毒素發作'],['burn',.05,'灼燒'],['bleed',.035,'流血']])if(S.hp>0&&B.pst[h]>0){const d=Math.max(1,Math.round(s.HP*r));S.hp=Math.max(0,S.hp-d);B.pst[h]--;blog(`${n}，損失 ${d} HP`)}
    if(B.pst.weak>0)B.pst.weak--;if(B.st.weak>0)B.st.weak--;}
  
  tickFoe7(B);
  /* 保留的魔物機制（大副本霧紋等） */
  if((B.trait==='cleanse'||B.trait==='grove')&&B.hp>0){const DOT6=['BURN','POISON','BLEED','CORRODE'],v6d=rule246()&&DOT6.some(x=>has6(B,x));if(v6d||B.st.burn>0||B.st.poison>0||B.st.bleed>0){B.st.burn=0;B.st.poison=0;B.st.bleed=0;if(v6d)for(const x of DOT6)try{stClear(B,x)}catch(e){}const h=Math.round(B.max*.04);B.hp=Math.min(B.max,B.hp+h);blog(`${B.name} 的【${TRX(B.trait).n}】清除了持續傷害，回復 ${h} HP`)}}
  if((B.trait==='summon'||B.trait==='grove')&&B.hp>0&&B.turn%3===0&&(B.adds||[]).filter(x=>x.hp>0).length<2&&RUN){try{const a=mkFoe(pick(AREAS[RUN.area].mobs.slice(0,2)),'');a.hp=a.max=Math.round(a.max*.6);B.adds=(B.adds||[]).filter(x=>x.hp>0);B.adds.push(a);blog(`${B.name} 叫來了 ${a.name}！`)}catch(e){}}
  if(B.trait==='undying'&&B.hp>0&&!(B.st.burn>0||B.st.poison>0||has6(B,'BURN')||has6(B,'POISON'))){const h=Math.round(B.max*.05);B.hp=Math.min(B.max,B.hp+h);blog(`${B.name} 的【不死】再生 ${h} HP`)}
  if(B.spk){blog(`【尖刺】你被反彈了 ${B.spk} 傷害`);B.spk=0}
  if((B.aff||[]).includes('regen')&&B.turn<20){const h=Math.round(B.max*.06);B.hp=Math.min(B.max,B.hp+h)}
  if(RUN&&RUN.tower&&B.turn>=12&&B.hp>0){B.atk=Math.round(B.atk*1.1);B.mag=Math.round(B.mag*1.1);if(B.turn===12)blog('霧越來越濃，牠的力氣變大了')}
  if(B.turn===8&&!B.talkDrag){B.talkDrag=1;setTimeout(()=>{try{talk('drag')}catch(e){}},900)}
  /* 玩家側的回血回魔改在玩家行動前（v7_core.js pPre7） */
  if(!B.rt){if(S.hp>0&&s.REGEN){const h=Math.max(1,Math.round(s.HP*s.REGEN/100*(has6('p','SAPPED')?.5:1)));S.hp=Math.min(s.HP,S.hp+h)}
  if(S.hp>0&&(s.MREGEN||s.MPREG)){S.mp=Math.min(s.MP,S.mp+Math.max(1,Math.round(s.MP*(s.MREGEN||s.MPREG)/100)))}}
  B.fb.forEach(b=>b.t--);B.fb=B.fb.filter(b=>b.t>0);
  if(B.buffs){B.buffs.forEach(b=>b.t--);B.buffs=B.buffs.filter(b=>b.t>0)}
  B.turn++;
  if(B.elHit==='w')dexWeak6()}
/* 每隻怪自己的被動結算（主目標、副目標共用；在牠自己行動前） */
function tickFoe7(f){if(!f)return;const ps=f.pass6||[];
  if(f.hp>0&&typeof raceTick36==='function'&&rule246())raceTick36(f);
  if(f.hp>0){
    if((ps.includes('P17')||f.role6==='REGEN')&&!(has6(f,'BURN')||f.st.burn>0)){const h=Math.max(1,Math.round(f.max*(ps.includes('P17')?.005:0)+f.max*(f.role6==='REGEN'?.01:0)));f.hp=Math.min(f.max,f.hp+h)}
    if(ps.includes('P22')&&!f.p22&&f.hp/f.max<.25){f.p22=1;f.fshield=(f.fshield||0)+Math.round(f.max*.08);blog(`${f.name}【護命】張開護盾`)}
    if(ps.includes('P23')&&!f.p23&&f.hp/f.max<.2){f.p23=1;const h=Math.round(f.max*.05);f.hp=Math.min(f.max,f.hp+h);blog(`${f.name}【復甦】回復 ${h} HP`)}
    if(ps.includes('P24')&&f.hp/f.max<.3&&!f.p24){f.p24=1;f.ft6=Math.max(2,f.ft6/1.1)}
    if(ps.includes('P25')){f.mresB6=f.mresB6||f.mres;f.mres=f.hp/f.max>.8?Math.round(f.mresB6*1.1):f.mresB6}
    if(ps.includes('P33')&&(f.ac||0)%6===5){let n=0;try{n=stClearBad(f,1)}catch(e){}if(n)blog(`${f.name}【淨化】清掉了一個負面狀態`)}
    if(f.role6==='GUARD'&&(f.acts6||0)>0&&(f.acts6%3===0)&&f.gdA6!==f.acts6){f.gdA6=f.acts6;f.fshield=(f.fshield||0)+Math.round(f.max*.05)}
    phaseChk6(null,f)}}
/* 小怪的即時出手 */
function rtAddGo(f){B.rt.ph0=S.hp;f.rtw=null;f.rtg=0;f.rta=performance.now()+420;const fx=B.fx&&B.fx.by==='foe'?B.fx:(B.fx={by:'foe'});fx.af=f;
  /* v20.9：副目標和主目標用同一套行動前後結算（狀態跳傷、被動、階段、行動數），也照自己的 AI 放技能（CODE_AUDIT P0-2、P0-3） */
  B.actor=f;try{stTick(f);tickFoe7(f)}catch(e){}
  if(!B)return;
  if(f.hp<=0){B.actor=null;blog(`${f.name} 倒下了`);if(B.hp<=0&&!(B.adds||[]).some(x=>x.hp>0))winSoon(900);return}
  if(f.st&&f.st.stun>0||has6(f,'STUN')){if(f.st&&f.st.stun>0)f.st.stun--;blog(`${f.name} 暈眩中`)}
  else{const id='next' in f?f.next:foePick(f);delete f.next;const k=id?SKM[id]:null;foeAttack6(f,id,fx,{add:1,big:!!(k&&isDng(k))});f.acts6=(f.acts6||0)+1}
  if(!B)return;f.ac=(f.ac||0)+1;B.actor=null;if(f.st&&!has6(f,'STUN'))f.st.stun=0;
  try{if(typeof summon7==='function')summon7(f)}catch(e){}
  if(f.hp>0&&!('next' in f))f.next=foePick(f)}
/* 行動秒：表上低～高 × 定位 × 階級；速度狀態合計減速上限 30%（首領減半） */
function rtFT(f,add){let t=f.ft6||((typeof rtTy==='function'?rtTy(f).ft:2));let sp=0;
  if(has6(f,'HASTE'))sp+=15;let sl=(has6(f,'SLOW')?20:0)+(has6(f,'FROST')?15:0)+(has6(f,'ROOT')?10:0)+(has6(f,'FEAR')?10:0);sl=Math.min(30,sl);if(f.kind==='boss')sl/=2;
  t=t/(1+sp/100)/(1-sl/100);return clamp6(t,2,6)}
/* 致命傷保留 1 HP（不屈） */
const _winSoon6=winSoon;
winSoon=function(ms){if(B&&B.hp<=0&&(B.pass6||[]).includes('P34')&&!B.p34){B.p34=1;B.hp=1;blog(`${B.name}【不屈】撐住了`);if(B.rt)B.rt.done=0;render();return}return _winSoon6(ms)};
/* 記下玩家上一個動作（給反制技能判斷） */
const _rtSync6=rtSync;
rtSync=function(){try{if(B&&B.fx&&B.fx.by==='me'){const f=B.fx;B.lastP6={phys:f.d>0&&CLS[S.cls]&&CLS[S.cls].basic!=='MAG',miss:f.d===0,skill:!!f.skill&&f.d>0};if(B.elHit==='w')dexWeak6()}}catch(e){}return _rtSync6()};
/* 敵人卡片的狀態標籤 */
function rtFstat(f,m){const o=[];const R=ROLE6[f.role6];
  if(m){const e=MEL[f.id];if(e&&e[0]&&S.dex&&S.dex.w&&S.dex.w[f.id])o.push(`<b class="w">弱 ${(ELI[e[0]]||e[0]).replace(/^[^一-鿿]+/,'')}</b>`);if(R&&R.id!=='BAL')o.push(`<b class="g">${R.n}</b>`);if(f.trait&&TRX(f.trait))o.push(`<b class="g">${TRX(f.trait).n}</b>`);if(f.fog>0)o.push(`<b>霧 ${f.fog}</b>`);if(f.fshield>0)o.push('<b class="g">盾</b>')}
  for(const k in f.st||{})if(f.st[k]>0)o.push(`<b>${FOE[k]||k}</b>`);
  (f.aff||[]).forEach(x=>AFF[x]&&o.push(`<b class="g">${AFF[x].n}</b>`));return o.slice(0,m?5:3).join('')}

/* ============ 勝利結算：經驗、金幣、素材、裝備 ============ */
function zmat6(z,k){const lo=(ZN6[z]||ZN6[0]).lo;const L=V6.MAT.filter(x=>x.lv===lo);return L[k]?L[k].id:null}/* 0礦石 1草藥 2魔晶 3獸材 4強化石 5首領印記 */
function zcons6(z,k){const lo=(ZN6[z]||ZN6[0]).lo;const L=V6.CONS.filter(x=>x.lv===lo);return L[k]?L[k].id:'pot'}/* 0生命藥 1魔力藥 2淨化劑 3守護藥 */
const itemN6=id=>(ITEMS[id]&&ITEMS[id].n)||((V6.MAT.find(x=>x.id===id)||V6.CONS.find(x=>x.id===id)||{}).n)||id;
function give6(id,n,got){if(!id||!n)return;addItem(id,n);if(got)got.push(itemN6(id)+(n>1?'×'+n:''))}
function gearDrop6(L,rk,got,opt){try{if(typeof dropGear6==='function'){const gs=dropGear6(L,rk,opt||{})||[];for(const g of gs)got.push(typeof gearName6==='function'?gearName6(g):(g.n||'裝備'));return gs.length}}catch(e){try{localStorage.setItem('ao_err','dropGear6 '+e)}catch(_){}}
  if(typeof rollGear==='function'&&typeof GEAR!=='undefined'&&Math.random()*100<(opt&&opt.p!=null?opt.p:({N:12,E:40,B:70}[rk]||12))||(opt&&opt.force)){try{const g=rollGear(dropTier(RUN.area),rk==='B'?2:rk==='E'?1:0);got.push(gearName(g));return 1}catch(e){}}return 0}
function zst6(z){S.z6=S.z6||{};return S.z6[z]||(S.z6[z]={ex:0,kN:0,kE:0,kB:0,ch:0,ga:0})}
function spoil(){const m=B.m,L=B.L,bs=B.kind==='boss',rk=B.rank6||(bs?'B':B.kind==='elite'?'E':'N'),T=B.tot||(B.tot={exp:0,gold:0,got:[],names:[]}),got=T.got,s=stats();
  const row=MLV6(L),R=RANK6[rk],xm=(B.xmul||1),z=zoneOf6();   /* V7.7 惡夢重開：不給經驗、金幣 ×1.2、裝備掉落 +1（普通）／+2（精英、首領）個百分點 */
  const dgD=RUN&&RUN.dg?(RUN.dg.diff||0):0,dgK=[1,1.15,1.3][dgD]||1,dgX=RUN&&RUN.dg?([.5,.6,.8][dgD]||.5):1,dgM=RUN&&RUN.dg?([1,1.25,1.5][dgD]||1):1,dgW=RUN&&RUN.dg?([1,1.1,1.25][dgD]||1):1;const mN=n=>{const x=n*dgM,f=Math.floor(x);return f+(Math.random()<x-f?1:0)};   /* V7.7（v22.7）：大型副本＝裝備與素材養成。經驗 ×0.5／0.6／0.8（且以玩家等級、該區等級上限較低者計算）；金幣 ×1／1.15／1.3、強化素材 ×1／1.25／1.5、稀有以上權重 ×1／1.1／1.25 */   /* V7.7（v22.5）：大型副本定位為刷裝備——經驗 ×0.5／×0.6／×0.8（普通／困難／煉獄），金幣與額外掉落不變 */   /* V7.7：困難／煉獄副本 EXP、金幣 ×1.25／×1.6，另有額外裝備掉落判定 */
  const EL=RUN&&RUN.tower?Math.min(L,S.lv+3):RUN&&RUN.dg?Math.min(L,S.lv,(ZN6[z]||ZN6[0]).hi):L;   /* v22.7：副本怪物會跟著玩家與難度升級，但經驗只以「玩家等級、該區等級上限」較低者計算，再套等級差衰減——不會比同區探索多 */   /* V7.7：霧淵怪物等級固定，EXP 最多以「玩家等級＋3」計算，防止低等刷高層 */
  /* v24.2 經驗倍率：普通 ×1、精英 ×2；區域首領「首次擊殺」×12（以存檔的 S.cleared 判定，伺服器權威、每區一次），其餘首領類（重複擊殺的區域首領、中途強敵、區域領主、副本首領、霧淵首領、試煉）一律 ×3。金幣與掉落倍率不變。 */
  const firstB=rk==='B'&&bs&&!m.field&&!B.mid7&&!!RUN&&!RUN.trial&&!RUN.tower&&!RUN.dg&&!(S.cleared&&S.cleared[RUN.area]);
  const xr=historyPre242()?R.exp:rk==='E'?2:rk==='B'?(firstB?12:3):R.exp;
  const xp6=historyPre242()?xpPen(RUN&&RUN.dg?EL:L):RUN&&RUN.dg?xpPen(EL):RUN&&(RUN.tower||RUN.trial)?xpPen(L):Math.min(xpPen(L),regPen6(S.lv,(ZN6[z]||ZN6[0]).hi));
  const ash=allyExpShare6(),exp=B.nm?0:Math.round(expBase6(EL)*dgX*xr*xm*(fortK('exp')?1.15:1)*liveExp()*xp6*(1+(s.EXP||0)/100)*(1-ash));
  if(ash>0&&B.ally&&exp>0)blog(`${B.ally.n}分走了 ${Math.round(ash*100)}% 經驗`);
  const gold=(rule246()?0:1)*Math.round(row[12]*R.gold*dgK*(B.gmul||1)*(B.nm?1.2:1)*(.9+Math.random()*.2)*(fortK('gold')?1.25:1)*(RUN&&RUN.bless==='luck'?1.3:1)*(1+(s.GOLD||0)/100));
  S.gold+=gold;T.exp+=exp;T.gold+=gold;T.names.push(B.name);
  if(B.id!=='shadow'){if(Math.random()<({N:.15,E:.5,B:1}[rk]))give6(zmat6(z,Math.random()<.5?2:3),mN(1),got);if(bs)give6(zmat6(z,5),mN(1),got)}
  if(Math.random()<.04)give6(zcons6(z,0),1,got);
  if(B.id!=='shadow'&&!(RUN&&RUN.trial)){const dr=RUN&&RUN.tower?'tower':RUN&&RUN.dg?'dg':'field';
    /* 裝備掉落機率：稀有怪（含寶物守衛）60%（精英表）、中段／末段強敵 50%、其他首領（區域首領、副本各區首領、塔）70%、精英 40%、普通 12%；不再有必掉與保底 */
    const gp=(B.rare6||B.hoard&&rk!=='B'?GDROP6.RARE:rk==='B'?(B.mid7?GDROP6.MID:GDROP6.B):GDROP6[rk]!=null?GDROP6[rk]:GDROP6.N)+(B.nm?(rk==='N'&&!B.rare6&&!B.hoard?1:2):0);
    try{lootMat6(L,B.rare6?'E':rk)}catch(e){}   /* 基礎素材：每隻怪一次，不受多怪戰裝備衰減與額外裝備判定影響 */
    {const gN=gearDrop6(L,B.rare6?'E':rk,got,{p:gp,src:dr,boss:bs?B.id:null,zone:z,nmUp:bs&&B.nm?2:0,bonus:dgW>1?dgW:undefined});if(bs&&gN>0&&!m.field&&RUN&&!RUN.trial&&!RUN.tower&&!RUN.dg)S.st.bossgear=(S.st.bossgear||0)+1}   /* v23.1.1：成就「首領的遺物」＝擊敗區域首領並取得其裝備掉落 */
    if(B.bonusGear6)gearDrop6(L,'N',got,{p:GDROP6.CURSE,nomul:1,zone:z});
    if(endOn6()&&S.diff6&&Math.random()<[0,.5,.8][S.diff6])gearDrop6(L,rk,got,{p:gp,zone:z})   /* v22.7：原本 extra:1 會在這次額外判定裡再多抽一次（共 2 次），改回設計的 1 次 */
    if(dgD&&Math.random()<[0,.25,.5][dgD])gearDrop6(L,rk,got,{p:gp,zone:z})}   /* 困難／煉獄額外裝備判定 25%／50%：只抽一次、不發基礎素材 */
  if(B.bonus6){const b=B.bonus6;if(b.mat!=null)give6(zmat6(z,b.mat),b.n||1,got)}
  got.push(...liveDrop(bs));
  track('kill',B.id);S.st.kills++;if(S.dex){S.dex.m[B.id]=(S.dex.m[B.id]||0)+1}if(bs&&B.nm){S.st.nmboss=(S.st.nmboss||0)+1;if(!m.field&&RUN&&!RUN.trial&&!RUN.tower&&!RUN.dg){S.nmc=S.nmc||{};S.nmc[RUN.area]=1}}
  if(!(RUN&&(RUN.tower||RUN.trial))){const Z=zst6(z);if(rk==='B')Z.kB++;else if(rk==='E')Z.kE++;else Z.kN++}
  if(bs&&B.id!=='shadow'&&!(RUN&&RUN.trial)){const rec=(S.brec6=S.brec6||{})[B.id]||(S.brec6[B.id]={w:0,t:null,dm:null}),t=Math.round((B.rt?B.rt.t:B.turn*3)*10)/10,dm=B.dmgT6||0;rec.w++;rec.t=rec.t==null?t:Math.min(rec.t,t);rec.dm=rec.dm==null?dm:Math.min(rec.dm,dm)}
  const fld=!!m.field;if(bs&&!fld&&!RUN.trial&&!RUN.tower&&!RUN.dg){S.cleared[RUN.area]=1;track('boss',B.id);sys(`${S.name} 討伐了首領【${m.n}】！`)}}
/* 滿級後的經驗換終局印記 */
const _gainExp6=gainExp;
gainExp=function(n){if(S&&S.lv>=LVMAX&&n>0){S.endx=(S.endx||0)+n;const nd=need(LVMAX-1);let k=0;while(S.endx>=nd){S.endx-=nd;k++}if(k){addItem('mark6',k);toast(`終局印記 +${k}`)}return}return _gainExp6(n)};
/* 戰敗：回據點、扣 5% 金幣（上限＝同級普通怪金幣×10），HP／MP 全滿 */
function lose(){try{SFX.lose()}catch(e){}try{if(typeof FA!=='undefined'&&FA)faStop('戰敗，全自動停止')}catch(e){}const lid=B?B.id:null,L=B?B.L:S.lv;const lost=Math.min(Math.round(S.gold*.05),MLV6(L)[12]*10),s=stats();S.gold=Math.max(0,S.gold-lost);S.hp=s.HP;S.mp=s.MP;B=null;RUN=null;TAB='town';save();render();
  openM('msg',{t:'戰敗',b:`<div class="panel"><div class="duo">${art(ARTSET&&ARTSET.has(AK()+'_dm')?AK()+'_dm':HK()+'_lose','戰敗','r34')}${lid&&lid!=='shadow'?art('mob_'+lid+'_win','','r11'):''}</div><p>${you('你')}倒下了。巡邏隊把你送回晨星鎮，途中遺失了 ${lost} G。</p></div>${loseTips6(L)}<button class="btn pri big" data-a="closeM">確定</button>`})}
/* v22.7 戰敗後的養成建議：只看目前狀態，最多 3 條 */
function loseTips6(L){try{const t=[],eq=S.eq||{},sl=Object.keys(SLOTS),emp=sl.filter(k=>!eq[k]).length,gs=sl.map(k=>gearBy(eq[k])).filter(Boolean),low=gs.filter(g=>(g.lv||g.L||0)&&(g.lv||g.L)<S.lv-8).length,en=gs.length?gs.reduce((a,g)=>a+(g.p||0),0)/gs.length:0;
  if(L>S.lv+2)t.push(`對手 Lv.${L}，比你高 ${L-S.lv} 級：先在已通關的地區練幾級。`);if(emp)t.push(`還有 ${emp} 個裝備欄是空的：到背包按「一鍵換裝」，或去商店補裝備。`);if(low)t.push(`有 ${low} 件裝備比你低 8 級以上：重複探索目前地區換新裝。`);if(gs.length&&en<Math.min(5,S.lv/8))t.push('裝備強化偏低：到鐵匠鋪強化武器與防具。');if(!(S.items&&(S.items.pot||S.items.pot2||S.items.pot3)))t.push('身上沒有治療藥水：到道具商店補貨。');if(!t.length)t.push('調整技能配置或換一種打法；首領蓄力時記得用打斷技能。');
  return `<div class="panel"><h3>下次可以這樣準備</h3>${t.slice(0,3).map(x=>`<p class="sub">・${x}</p>`).join('')}</div>`}catch(e){return ''}}
/* 逃跑：普通 80%、精英 50%、首領 0%（耗掉一次行動） */
function fleeChance6(){if(!B)return 0;return B.kind==='boss'?0:B.kind==='elite'?.5:.8}

/* ============ 圖鑑揭露：首殺顯示名稱、命中弱點才揭露、看過才揭露技能 ============ */
function dexWeak6(){if(!B||!S.dex)return;S.dex.w=S.dex.w||{};S.dex.w[B.id]=1}
function dexSkill6(id){if(!B||!S.dex)return;S.dex.s=S.dex.s||{};const o=S.dex.s[B.id]||(S.dex.s[B.id]={});if(id)o[id]=1}

/* ============ 探索：遭遇權重 普通 65、精英 8、稀有 2、事件 12、採集 8、寶箱 5 ============ */
function startRun(i,nm){DROPS=[];const POOL=[['battle',65],['ambush',8],['rare',2],['event',12],['gather',8],['chest',5]];
  const wp=ex=>{const P=POOL.filter(p=>p[0]!==ex);let r=Math.random()*P.reduce((a,b)=>a+b[1],0);for(const p of P)if((r-=p[1])<0)return p[0];return 'battle'};
  const F=AFX[AREAS[i].id]||{},tg2=t=>{const r=rTag(t);if(r)return r;if(F.curse&&t==='battle'&&Math.random()<F.curse)return 'cursed';if(F.bounty&&(t==='battle'||t==='ambush')&&Math.random()<F.bounty)return 'bounty';return null};
  const nodes=['battle'],forks=[null],ftags=[null],blind=[null];
  for(let k=1;k<7;k++){if(k===4){nodes.push('elite');forks.push(null);ftags.push(null);blind.push(null);continue}let x=wp(),y=wp(x);if(k===5){x='rest';y=wp('rest')}nodes.push(null);forks.push([x,y]);ftags.push([tg2(x),tg2(y)]);blind.push(k!==5&&F.blind&&Math.random()<F.blind?Math.floor(Math.random()*2):null)}
  if(!nm&&S.main.acc&&S.main.ch===i&&!S.main.mid&&CH[i]&&CH[i].mid){nodes[2]='story';forks[2]=null}
  nodes.push(nm||bossReady(i)?'boss':'elite');forks.push(null);
  RUN={area:i,nm:!!nm,etr:pick(Object.keys(ETRAIT)),step:-1,nodes,forks,ftags,blind,tagAt:{},bless:null,loot:{gold:0,exp:0,items:[]},view:{type:'start'}};render();$('#main').scrollTop=0}
const _runNext6=runNext;
runNext=function(){if(!RUN)return _runNext6();const n=RUN.step+1,t=RUN.nodes[n],z=zoneOf6(),pend=(RUN.nodes[n]==='boss'&&!RUN.gate&&RUN.step>=0)||(RUN.forks&&RUN.forks[n]&&!RUN.nodes[n]);
  if(!pend&&!RUN.tower&&(t==='rare'||t==='gather'||(t==='event'&&Math.random()<.6))){RUN.step++;zst6(z).ex++;
    if(t==='rare'){RUN.rare6=1;startBattle(pick(AREAS[RUN.area].mobs),'elite',0)}
    else if(t==='gather'){const k=Math.random()<.5?0:1,n2=gatherQty6(),got=[];give6(zmat6(z,k),n2,got);zst6(z).ga++;RUN.loot.items.push(...got);RUN.view={type:'res',title:'採集',text:`採到 ${got.join('、')}。`}}
    else{const L=ZN6[z].lo,pool=V6.EVT.filter(e=>L>=e.lo&&L<=e.hi),seen=RUN.ev6s||(RUN.ev6s=[]),p2=pool.filter(e=>!seen.includes(e.id)),ev=pick(p2.length?p2:pool);seen.push(ev.id);RUN.view={type:'ev6',id:ev.id}}
    save();render();$('#main').scrollTop=0;return}
  const s0=RUN.step;if(!pend&&t==='chest')zst6(z).ch++;const r=_runNext6();if(RUN&&RUN.step>s0&&!RUN.tower)zst6(z).ex++;return r};

/* ============ 探索事件（V6.EVT，每 20 級一組，每組 10 種） ============ */
const EVT6TX=['路邊有個商人在擺攤，貨不多，價錢還算公道。','一座長滿青苔的石壇，上面還留著別人放的花。','岩縫裡傳出低吼，地上散著骨頭。','草叢裡露出一角木箱，鎖已經生鏽。','一個發黑的護符掛在枯枝上，摸起來是冰的。','路旁倒著一個背包，主人不知去向。','泉水泛著淡淡的光，喝起來有點甜。','泥地上有一串很大的腳印，還很新。','石碑上刻著看不懂的字，邊角被磨得發亮。','空氣裂開一道縫，裡面是另一片天空。'];
const ev6Idx=id=>Math.max(0,Math.min(9,parseInt(String(id).slice(-2),10)-1));
const shopBase6=L=>Math.round(60+12*Math.pow(L,1.4));
function ev6Html(){const v=RUN.view,ev=V6.EVT.find(e=>e.id===v.id),i=ev6Idx(v.id),z=zoneOf6(),L=ZN6[z].lo,cost=Math.round(shopBase6(L)*.5);
  const a=i===0?`${ev.a.replace(/花費.*/,'買下')}（${cost} G）`:ev.a;
  return `<div class="panel">${art('area_'+AREAS[RUN.area].id,AREAS[RUN.area].n)}<h3>${esc(ev.n.split('・').pop())}</h3><p>${EVT6TX[i]}</p>
   <div class="row"><button class="btn pri grow" data-a="ev6" data-v="0" ${i===0&&S.gold<cost?'disabled':''}>${esc(a)}</button><button class="btn grow" data-a="ev6" data-v="1">${esc(ev.b.split('，')[0])}</button></div></div>`}
const _vRun6=vRun;
vRun=function(){if(RUN&&RUN.view&&RUN.view.type==='ev6')return ev6Html();return _vRun6()};
function ev6Do(o){const v=RUN.view,i=ev6Idx(v.id),z=zoneOf6(),L=ZN6[z].lo,row=MLV6(L),got=[],res=(title,text)=>{RUN.view={type:'res',title,text};save();render()};
  if(+o===1){res('離開','你沒有多停留。');return}
  if(i===0){const c=Math.round(shopBase6(L)*.5);if(S.gold<c)return;S.gold-=c;gearDrop6(Math.max(1,S.lv),'N',got,{p:GDROP6.EVT,rar:'N',zone:z});RUN.loot.items.push(...got);res('交易',got.length?`買到 ${got.join('、')}。`:'商人收了錢，給你一包乾糧。')}
  else if(i===1){RUN.open6='FOCUS';res('祈禱','心裡安靜了下來。')}
  else if(i===2){RUN.bonus6={mat:2,n:1};startBattle(pick(AREAS[RUN.area].mobs),'elite',0);render()}
  else if(i===3){if(Math.random()<.7){const g=row[12]*2;S.gold+=g;RUN.loot.gold+=g;const r=Math.random(),rar=r<.05?'R':r<.3?'U':'N';gearDrop6(Math.max(1,S.lv),'N',got,{p:GDROP6.EVT,rar,zone:z});RUN.loot.items.push(...got);zst6(z).ch++;res('寶箱',`獲得 ${g} G${got.length?'、'+got.join('、'):''}。`)}else{toast('箱子裡跳出了魔物！');startBattle(pick(AREAS[RUN.area].mobs),'',0);render()}}
  else if(i===4){RUN.open6='CURSE';res('接受','護符碎成了灰。')}
  else if(i===5){const g=row[12]*3;S.gold+=g;RUN.loot.gold+=g;give6(zcons6(z,0),1,got);res('搜尋',`找到 ${g} G、${got.join('、')}。`)}
  else if(i===6){const s=stats();S.hp=Math.min(s.HP,S.hp+Math.round(s.HP*.3));S.mp=Math.min(s.MP,S.mp+Math.round(s.MP*.3));res('飲用','HP 與 MP 回復了 30%。')}
  else if(i===7){RUN.rare6=1;startBattle(pick(AREAS[RUN.area].mobs),'elite',0);render()}
  else if(i===8){const x=expBase6(row[0])*2;RUN.loot.exp+=x;gainExp(x);res('調查',`獲得 ${x} EXP。`)}
  else if(i===9){RUN.bonus6={mat:5,n:1};startBattle(pick(AREAS[RUN.area].mobs),'elite',0);render()}}

/* ============ 討伐委託（V6.QUEST，每區 5 條）＋首領紀錄＋終局 ============ */
let BZ6=null;
const zMid6=z=>Math.round((ZN6[z].lo+ZN6[z].hi)/2);
function q6Need(q){const c=q.cond;let m;if((m=c.match(/普通怪(\d+)/)))return['kN',+m[1]];if((m=c.match(/探索區域(\d+)/)))return['ex',+m[1]];if((m=c.match(/草藥(\d+)/)))return['herb',+m[1]];if((m=c.match(/精英(\d+)/)))return['kE',+m[1]];if((m=c.match(/首領(\d+)/)))return['kB',+m[1]];return['ex',1]}
const q6Z=q=>parseInt(q.z.slice(1),10)-1;
function q6Prog(q){const st=(S.q6||{})[q.id];if(!st||!st.acc)return 0;const [k,n]=q6Need(q),z=q6Z(q);if(k==='herb')return Math.min(n,S.items[zmat6(z,1)]||0);return Math.min(n,zst6(z)[k]-(st.b||0))}
const Q6GEAR=40;
function q6Rw(q,doit){const z=q6Z(q),row=MLV6(zMid6(z)),out=[];let m;const r=q.rw;
  const qlv=(typeof rule246==='function'&&rule246()&&Number.isInteger(q.a))?Math.min((ZN6[z]||ZN6[0]).hi,(ZN6[z]||ZN6[0]).lo+2*q.a+1):row[0];   /* 3.0.2：委託經驗依委託所在地點的等級（晨風村外 Lv2、狼嚎丘陵 Lv4…），不再一律用整區中間等級 */
  const ex=(m=r.match(/EXP(?:基準)?×(\d+)/))?Math.round(expBase6(qlv)*+m[1]*(/一次性/.test(q.rep)?1:regPen6(S.lv,(ZN6[z]||ZN6[0]).hi))):0,gd=(m=r.match(/金幣×(\d+)/))?row[12]*+m[1]:0;
  if(ex)out.push(`${ex} EXP`);if(gd)out.push(`${gd} G`);
  const mats=[];if((m=r.match(/魔晶(\d+)/)))mats.push([zmat6(z,2),+m[1]]);if((m=r.match(/首領印記(\d+)/)))mats.push([zmat6(z,5),+m[1]]);mats.forEach(([id,n])=>out.push(itemN6(id)+'×'+n));
  const rg=/稀有裝備1/.test(r);if(rg&&!doit)out.push(`${Q6GEAR}% 機率獲得裝備（稀有以上）`);   /* v22.7：精英討伐不再必得稀有裝備，改為 40% 裝備掉落、掉落時最低稀有 */
  if(doit){if(gd)S.gold+=gd;mats.forEach(([id,n])=>addItem(id,n));if(rg){const got=[];gearDrop6(zMid6(z),'E',got,{p:Q6GEAR,nomul:1,rar:'R',zone:z});out.push(got.length?got.join('、'):'這次沒有掉裝備')}if(ex)gainExp(ex)}
  return out.join('、')}
/* V7.7：可重接委託每條每天最多回報 Q6CAP 次（一次性委託不受影響） */
const Q6CAP=3;
function q6Cap(q,use){if(/一次性/.test(q.rep))return true;const d=today();if(!S.q6d||S.q6d.d!==d)S.q6d={d,n:{}};const c=S.q6d.n[q.id]||0;if(c>=Q6CAP)return false;if(use)S.q6d.n[q.id]=c+1;return true}
function vBoard6(){const op=AREAS.map((_,i)=>i).filter(i=>i<ZN6.length&&areaOpen6(i));if(BZ6==null||!op.includes(BZ6))BZ6=op[op.length-1]||0;const z=BZ6,Z=ZN6[z],a=AREAS[z];S.q6=S.q6||{};
  const tabs=`<div class="chips">${op.map(i=>`<button class="chip ${i===z?'on':''}" data-a="bz6" data-v="${i}">${AREAS[i].n}</button>`).join('')}</div>`;
  const qs=V6.QUEST.filter(q=>q6Z(q)===z).map(q=>{const st=S.q6[q.id]||{},[k,n]=q6Need(q),p=q6Prog(q),once=/一次性/.test(q.rep),done=once&&st.done;
    const cap=!once&&S.q6d&&S.q6d.d===today()&&(S.q6d.n[q.id]||0)>=Q6CAP;const btn=done?'<span class="tag ok">完成</span>':cap?'<span class="tag off">今日已達上限</span>':!st.acc?`<button class="btn sm" data-a="q6acc" data-v="${q.id}">接受</button>`:p>=n?`<button class="btn pri sm" data-a="q6done" data-v="${q.id}">回報</button>`:`<span class="tag">${p}/${n}</span>${k!=='herb'||p<n?`<button class="btn sm" data-a="startRun" data-v="${z}">前往</button>`:''}`;
    return `<div class="item">${typeof qNpcIco36==='function'?qNpcIco36(q):''}<span class="grow"><b>${esc(q.n)}</b><span class="sub">${esc(q.cond.replace('區域',''))}${once?'・一次':`・每天最多回報 ${Q6CAP} 次`}${st.acc&&p<n?`・在 ${a.n} 完成後回來按「回報」`:''}</span><span class="sub">獎勵：${q6Rw(q)}</span></span>${btn}</div>`}).join('');
  const rec=(S.brec6||{})[a.boss];
  const brec=`<div class="gsec"><b>首領紀錄　${MOBS[a.boss].n}</b><span class="sub">${rec?`勝利 ${rec.w} 次・最快 ${rec.t} 秒・最低承傷 ${rec.dm}`:'還沒有紀錄'}</span></div>`;
  const end=endOn6()?`<div class="gsec"><b>終局難度</b><div class="chips">${['普通','英雄','傳奇'].map((n,i)=>`<button class="chip ${(S.diff6||0)===i?'on':''}" data-a="diff6" data-v="${i}" ${B||RUN?'disabled':''}>${n}</button>`).join('')}</div><span class="sub">終局印記 ${S.items.mark6||0}　<button class="btn sm" data-a="mark6" data-v="0" ${(S.items.mark6||0)<1?'disabled':''}>換魔晶×5</button> <button class="btn sm" data-a="mark6" data-v="1" ${(S.items.mark6||0)<1?'disabled':''}>換首領印記×2</button></span></div>`:'';
  return `<p class="sub">${a.n}　Lv ${Z.lo}–${Z.hi}</p>${tabs}<div class="list">${qs}</div>${brec}${end}`}
Object.assign(ACT,{
  ev6(v){if(RUN&&RUN.view&&RUN.view.type==='ev6')ev6Do(v)},
  bz6(v){BZ6=+v;render()},
  q6acc(id){const q=V6.QUEST.find(x=>x.id===id);if(!q)return;S.q6=S.q6||{};{const s0=S.q6[id];if(s0&&(s0.acc||(s0.done&&/一次性/.test(q.rep))))return}   /* claim1：已接受不重設進度基準；一次性委託完成後不能再接再領 */const [k]=q6Need(q),z=q6Z(q);S.q6[id]={acc:1,b:k==='herb'?0:zst6(z)[k]};save();render()},
  q6done(id){const q=V6.QUEST.find(x=>x.id===id);if(!q)return;const st=(S.q6||{})[id];const [k,n]=q6Need(q);if(!st||!st.acc||q6Prog(q)<n)return;if(!q6Cap(q,1)){toast(`這條委託今天已回報 ${Q6CAP} 次，明天再來`);return}if(k==='herb')addItem(zmat6(q6Z(q),1),-n);const t=q6Rw(q,true);S.q6[id]={done:/一次性/.test(q.rep)?1:0};toast(`委託完成：${t}`);save();render()},
  diff6(v){if(B||RUN)return;S.diff6=+v;save();render()},
  mark6(v){if((S.items.mark6||0)<1)return;addItem('mark6',-1);const z=ZN6.length-1;if(+v===0)addItem(zmat6(z,2),5);else addItem(zmat6(z,5),2);toast('已兌換');save();render()}});

/* ============ 成就（V6.ACH，每區 10 條，取代舊成就） ============ */
(function ach6(){ACH.length=0;
  for(const a of V6.ACH){const z=parseInt(a.z.slice(1),10)-1,c=a.cond;let m,f;
    if((m=c.match(/^探索(\d+)次/)))f=()=>zst6(z).ex>=+m[1];
    else if((m=c.match(/^普通擊殺(\d+)/)))f=()=>zst6(z).kN>=+m[1];
    else if((m=c.match(/^精英擊殺(\d+)/)))f=()=>zst6(z).kE>=+m[1];
    else if((m=c.match(/^首領擊殺(\d+)/)))f=()=>zst6(z).kB>=+m[1];
    else if((m=c.match(/^開箱(\d+)次/)))f=()=>zst6(z).ch>=+m[1];
    else if((m=c.match(/^採集(\d+)次/)))f=()=>zst6(z).ga>=+m[1];
    else if((m=c.match(/取得本區(\d+)種模板/))){const n=+m[1];f=()=>{const Z=ZN6[z];return new Set((S.gear||[]).filter(g=>{const L=g.lv??g.L??g.il;return L>=Z.lo&&L<=Z.hi}).map(g=>g.t||g.tid||g.id)).size>=n}}
    else f=()=>false;
    const cat=/^(普通|精英|首領)擊殺/.test(c)?'討伐':/取得本區/.test(c)?'收藏':'探索';   /* 稱號分類（只影響稱號清單顯示） */
    ACH.push({id:a.id,cat,n:a.n,d:`${AREAS[z]?AREAS[z].n:a.z}：${c}`,c:f,rw:{gold:MLV6(ZN6[z].lo)[12]*5}})}
  if(typeof TACH!=='undefined')ACH.push(...TACH)})();   /* 稱號（沒有獎勵）：等級、轉職、討伐首領、主線、副本、圖鑑等 */
