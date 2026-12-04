/* 大改版 V6.3：裝備＋經濟模組（B 線）。資料全部來自 V6（v6data.js） */
/* ---------- 基本表 ---------- */
const SL6=['main','off','head','body','feet','neck','ring'];
const SLOTS={main:'主手',off:'副手',head:'頭部',body:'身體',feet:'腳部',neck:'項鍊',ring:'戒指'};
ICON.off='<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 7v10"/>';
ICON.main=ICON.weapon;
const SLOTCH={main:ic('weapon'),off:ic('off'),head:ic('head'),body:ic('body'),feet:ic('feet'),neck:ic('neck'),ring:ic('ring')};
const RAR=V6.RAR.map(r=>({n:r.n,c:r.c,m:r.m,a:r.a0,my:r.my}));
const RMUL=[1,1.2,1.5,2,3,5];          /* 商店賣價的稀有倍率（裝備經濟表） */
const DISST=[1,2,3,5,8,12];            /* 分解給的同區強化石 */
const EQK=Object.keys(V6.EQ);
const TYK={'單手劍':'SWORD','雙手劍':'GREATSWORD','巨斧':'AXE','匕首':'DAGGER','長弓':'BOW','法杖':'STAFF','短杖':'WAND','咒術書':'BOOK','聖杖':'HOLY','戰錘':'MACE','盾牌':'SHIELD'};
const ARMK={'重甲':'HEAVY','輕甲':'LIGHT','布甲':'CLOTH'};
const WPN=new Set(['SWORD','GREATSWORD','AXE','DAGGER','BOW','STAFF','WAND','BOOK','HOLY','MACE']);
const zoneOf=lv=>Math.max(0,Math.min(9,Math.floor((lv-1)/10)));
const z2=z=>String(z+1).padStart(2,'0');
const matId=(z,k)=>`MAT${z2(z)}${k}`;          /* k：1礦石 2草藥 3魔晶 4獸材 5強化石 6首領印記 */
const consId=(z,k)=>`IT${z2(z)}${k}`;           /* k：1生命藥 2魔力藥 3淨化劑 4守護藥 */
const tplId=(k,lv)=>k+'_'+String(lv).padStart(3,'0');
function tplOf(id){const m=/^([A-Z_]+)_(\d{3})$/.exec(String(id||'').toUpperCase());if(!m||!V6.EQ[m[1]])return null;return {k:m[1],lv:+m[2],e:V6.EQ[m[1]]}}
const tplName=(k,lv)=>V6.EQ[k]?V6.EQ[k].n[Math.min(9,Math.floor((lv-1)/10))]:'未知裝備';
function slotsOfType(k){if(!V6.EQ[k])return [];const s=V6.EQ[k].slot;return s.split('/').map(x=>({'頭':'head','身':'body','腳':'feet','主手':'main','副手':'off','項鍊':'neck','戒指':'ring'})[x]).filter(Boolean)}
const basePrice=lv=>Math.round(60+12*Math.pow(lv,1.4));
const slotPm=k=>WPN.has(k)?1.5:/^B_/.test(k)?1.2:1;
/* 樣板 ID（如 SWORD_001）→ 顯示資料的唯讀查詢（排行榜裝備列、圖鑑、掛機結算用）；查不到回傳 undefined，不產生任何物品 */
const GEAR=new Proxy({},{get(o,id){if(typeof id!=='string')return undefined;const t=tplOf(id);if(!t)return undefined;const sl=slotsOfType(t.k)[0];return {n:tplName(t.k,t.lv),slot:sl,t:zoneOf(t.lv),lv:t.lv,price:Math.round(basePrice(t.lv)*slotPm(t.k)),uniq:0,k:t.k}},has(o,id){return !!tplOf(id)},ownKeys(){return []}});
const TLV=[1,11,21,31,41,51,61,71,81,91];
const GEMS=V6.GEM.map(g=>g.id);
const tierCap=()=>99;
/* ---------- 物品：材料、消耗品、寶石 ---------- */
const CONSD={'恢復HP與MP':v=>`回復 ${v}% HP 與 MP（地區料理）`,'恢復最大HP':v=>`回復 ${v}% HP`,'恢復最大MP':v=>`回復 ${v}% MP`,'清除負面狀態數':v=>`清除 ${v} 個負面狀態`,'護盾占最大HP':v=>`獲得 ${v}% HP 的護盾`};
for(const m of V6.MAT)ITEMS[m.id]={n:m.n,d:{'採集':'採集取得的素材','怪物':'魔物身上取得的素材','分解':'分解裝備取得，強化用','首領':'區域首領掉落'}[m.src]||m.src,sell:m.sell,mat:1,v6:1,z:Math.floor((m.lv-1)/10)};
for(const c of V6.CONS)ITEMS[c.id]={n:c.n,d:CONSD[c.fx](c.v),price:c.price,use:{v6:c.fx,v:c.v},cd:c.cd,lv:c.lv,v6:1};
const GEMST={'力量':'STR','體力':'VIT','智力':'INT','敏捷':'DEX','幸運':'LUK','物攻':'atk','魔攻':'mag','防禦':'def','物防':'def','魔抗':'mres','HP':'hp'};
for(const g of V6.GEM){const m=/^(.+?)\+(\d+)$/.exec(g.fx);ITEMS[g.id]={n:g.n,d:'鑲嵌：'+g.fx,gem6:{[GEMST[m[1]]]:+m[2]},sell:40,mat:1,v6:1}}
/* ---------- 詞條 ---------- */
const AFK6={STR:'STR',VIT:'VIT',INT:'INT',AGI:'DEX',LUK:'LUK',PATK:'atk',MATK:'mag',PATKP:'atkp',MATKP:'magp',CRIT:'crit',CDMG:'cd',COMBO:'double',HP:'hp',HPP:'hpp',DEF:'def',RES:'mres',EVA:'eva',SPD:'spd',MP:'mp',SAVE:'mpcut',REGEN:'regen',MREGEN:'mregen',SKILL:'skill',BOSS:'boss',PEN:'pen',MPEN:'mpen',BLOCK:'block',HEAL:'healp',GOLD:'gold',DROP:'drop',EXP:'exp',HIT:'hit',PDEF:'defp',PRES:'mresp',PMP:'mpp',LIFE:'ls',HEALIN:'healin',PRED:'pred',MRED:'mred',DOT:'dot',TEN:'ten',SHD:'shd',ELITE:'elite',MAT:'mat'};
for(const t of ['SLASH','BLUNT','PIERCE','FIRE','ICE','THUNDER','HOLY','DARK']){AFK6[t+'D']='td_'+t;AFK6[t+'R']='tr_'+t}
const AFF6={};for(const a of V6.AFF)AFF6[a.id]=a;
const AINT=new Set(['STR','VIT','INT','AGI','LUK','PATK','MATK','HP','MP','DEF','RES']);
const STATN={atk:'物攻',mag:'魔攻',def:'物防',mres:'魔抗',hp:'HP',mp:'MP'};
for(const a of V6.AFF)STATN[AFK6[a.id]]=a.n.replace(/加成$/,'');
Object.assign(STATN,{STR:'力量',DEX:'敏捷',INT:'智力',VIT:'體力',LUK:'幸運',atkp:'物攻',magp:'魔攻',hpp:'HP',defp:'防禦',mresp:'魔抗',mpp:'MP'});
const PCT=new Set(Object.values(AFK6).filter(k=>!['STR','VIT','INT','DEX','LUK','atk','mag','hp','mp','def','mres'].includes(k)));
const fmt=(k,v)=>`${STATN[k]||k} +${v}${PCT.has(k)?'%':''}`;
const lvMul=lv=>.15+.85*Math.pow(lv/100,1.2);
function tagsOf(k){const t=new Set(['全部']);const sl=slotsOfType(k);if(WPN.has(k))t.add('武器');if(k==='SHIELD')t.add('盾');if(k==='HOLY')t.add('聖杖');
  for(const s of sl){const w={head:'頭',body:'身',feet:'腳',neck:'項鍊',ring:'戒指'}[s];if(w)t.add(w)}return t}
const affOk=(a,k)=>{const t=tagsOf(k);return a.at.split('/').some(x=>t.has(x))};
function rollTier(){let x=Math.random()*100;for(let i=0;i<V6.TIER.length;i++){x-=V6.TIER[i].p;if(x<0)return i}return 0}
function affVal(a,ti,lv,top){const T=V6.TIER[ti],u=top?T.hi:T.lo+Math.random()*(T.hi-T.lo),v=(a.lo+(a.hi-a.lo)*u)*lvMul(lv);return AINT.has(a.id)?Math.max(1,Math.round(v)):Math.max(.01,Math.round(v*100)/100)}
function pickAff(k,exG){const pool=V6.AFF.filter(a=>affOk(a,k)&&!exG.has(a.g));const tw=pool.reduce((s,a)=>s+a.w,0);let x=Math.random()*tw;for(const a of pool){x-=a.w;if(x<0)return a}return pool[0]}
function rollAffixes(k,lv,n){const out=[],exG=new Set();for(let i=0;i<n;i++){const a=pickAff(k,exG);if(!a)break;exG.add(a.g);const t=rollTier();out.push({id:a.id,t,v:affVal(a,t,lv)})}return out}
const affText=x=>{const a=AFF6[x.id];return a?fmt(AFK6[a.id],x.v):''};
const tierN=t=>V6.TIER[t]?V6.TIER[t].t:'';
/* ---------- 神話、套裝 ---------- */
const MYFOR={'劍/巨劍':['SWORD','GREATSWORD'],'雙持':['SWORD','DAGGER'],'法杖/短杖':['STAFF','WAND'],'巨斧':['AXE'],'盾':['SHIELD'],'弓/匕首':['BOW','DAGGER'],'聖杖':['HOLY'],'咒術書':['BOOK']};
function pickMyth(k){const c=V6.MYTH.filter(m=>(MYFOR[m.for]||[]).includes(k));return pick(c.length?c:V6.MYTH).id}
const MYX={};for(const m of V6.MYTH)MYX[m.id]=m;
const SETX={};for(const s of V6.SET)SETX[s.id]=s;
/* v24.6 裝備流派（純顯示，不改任何數值）：20 套裝＋8 神話各標 1 種流派（V6.STYLE，Excel 的 sty 欄）。
   目前流派：套裝已裝 2 件以上算件數、每個生效的神話算 2；分數最高的 1～2 種 */
const STYX={};for(const y of V6.STYLE||[])STYX[y.id]=y;
const styOf6=id=>{const x=SETX[id]||MYX[id];return x&&STYX[x.sty]||null};
const styBadge6=(id,full)=>{const y=STYX[id]||styOf6(id);return y?`<span class="styb" style="--sc:${y.col}" title="${y.n}流派"><i>${y.ch}</i>${full?y.n:''}</span>`:''};
function styNow6(){const w={},src={};const add=(sty,v,t)=>{if(!sty)return;w[sty]=(w[sty]||0)+v;(src[sty]=src[sty]||[]).push(t)};
  const sc=setCount6();for(const id in sc)if(sc[id]>=2)add(SETX[id].sty,sc[id],`${SETX[id].n} ${sc[id]} 件`);
  for(const id of mythOn6())add(MYX[id].sty,2,`神話【${MYX[id].n}】`);
  return Object.keys(w).sort((a,b)=>w[b]-w[a]||a.localeCompare(b)).map(id=>({id,w:w[id],src:src[id]}))}
function styPanel6(){const L=styNow6(),top=L.filter(x=>x.w>=2).slice(0,2);
  return `<div class="gsec stynow"><b>目前流派　${top.length?top.map(x=>styBadge6(x.id,1)).join(''):'<span class="sub">尚未成形</span>'}</b>${top.map(x=>`<span class="sub">${STYX[x.id].n}：${esc(STYX[x.id].d)}（${x.src.join('、')}）</span>`).join('')||'<span class="sub">同流派的套裝穿 2 件以上，或裝備神話，就會形成流派。</span>'}</div>`}
const SETP={'物攻':'atkp','魔攻':'magp','爆傷':'cd','省魔':'mpcut','敏捷':'DEX','速度':'spd','HP':'hpp','防禦':'defp','物防':'defp','智力':'INT','魔抗穿透':'mpen','狀態傷害':'dot','爆擊':'crit','連擊':'double','幸運':'LUK','迴避':'eva','治療':'healp','MP':'mpp','力量':'STR','物防穿透':'pen'};
function setStat(txt){const m=/^(.+?)\+(\d+(?:\.\d+)?)/.exec(txt||'');return m&&SETP[m[1]]?{[SETP[m[1]]]:+m[2]}:{}}
const SETSL=new Set(['head','body','feet','neck','ring']);
const zoneSets=z=>[V6.SET[2*z],V6.SET[2*z+1]].filter(Boolean).map(s=>s.id);
/* ---------- 職業可用 ---------- */
const jobName=()=>S.adv&&ADV[S.adv]?ADV[S.adv].n:CLS[S.cls].n;
const jobEq=()=>V6.JOBEQ.find(j=>j.job===jobName())||V6.JOBEQ.find(j=>j.job===CLS[S.cls].n)||V6.JOBEQ[0];
const dexMain=()=>jobEq().main_attr==='敏';
/* 主手的第二種武器：狂戰士可用雙手巨斧或雙手劍（Excel 未指定雙手劍職業；同為斬擊、雙手占用） */
/* 劍士：單手劍或雙手劍；狂戰士：巨斧或雙手劍 */
const MAINALT={'劍士':['GREATSWORD'],'狂戰士':['GREATSWORD']};
/* 副手的額外選擇：Excel 劍士副手為「空」，改為主手是單手武器時可拿盾牌（雙手武器一律占用副手） */
const OFFALT={'劍士':['SHIELD']};
const offTypes6=J=>[...(['空','占用'].includes(J.off)?[]:[TYK[J.off]]),...(OFFALT[J.job]||[])];
function canUseType(k,sl){const J=jobEq();if(/^[HBF]_/.test(k))return k.endsWith('_'+ARMK[J.armor])&&(!sl||slotsOfType(k).includes(sl));if(k==='NECK'||k==='RING')return !sl||slotsOfType(k).includes(sl);
  if(sl==='off')return offTypes6(J).includes(k);if(sl==='main'||!sl)return TYK[J.main]===k||(MAINALT[J.job]||[]).includes(k)||(!sl&&offTypes6(J).includes(k));return false}
function equipSlots(g){return slotsOfType(g.k).filter(sl=>canUseType(g.k,sl))}
/* 副手是否被擋：職業沒有副手，或身上（合法）主手是雙手武器 */
const offBlocked=()=>{const J=jobEq();if(!offTypes6(J).length)return true;const m=gearBy(S.eq.main);return !!(m&&m.k&&V6.EQ[m.k]&&V6.EQ[m.k].occ===2&&canUseType(m.k,'main'))};
function canEquip(g,sl){if(!g)return false;sl=sl||equipSlots(g)[0];if(!sl||!canUseType(g.k,sl))return false;if(g.lv>S.lv)return false;if(sl==='off'&&offBlocked())return false;return true}
/* ---------- 裝備實例 ---------- */
function genGear(k,lv,r,exact){lv=Math.max(1,Math.min(100,Math.round(lv)));if(!exact)lv=lv<5?1:Math.floor(lv/5)*5;/* 3.0.2：具名裝備（exact）保留原本的等級需求，例如 Lv4；數值仍依所在 5 級階段 *//* 3.0：裝備等級每 5 級一階（1、5、10…100），同品質同強化下高一階數值一定更高 */const e=V6.EQ[k];const n=(RAR[r].a||0)+(r>=1&&e.occ===2?1:0);
  const g={u:S.uid++,id:tplId(k,lv),k,lv,r,p:0,af:rollAffixes(k,lv,n),sock:r>=4?[null,null]:r>=2?[null]:[],set:null,my:r>=5?pickMyth(k):null,lock:false};return g}
function bagAdd(g){if(!S.gbox)S.gbox=[];if(S.gear.length>=100){S.gbox.push(g);return g}S.gear.push(g);try{dexInit();S.dex.g[tplId(g.k,Math.floor((g.lv-1)/10)*10+1)]=1}catch(e){}return g}
function gearLvNow(){let L=S.lv;try{if(B&&B.L)L=B.L;else if(RUN&&AREAS[RUN.area]&&AREAS[RUN.area].base)L=Math.max(AREAS[RUN.area].base,Math.min(S.lv,AREAS[RUN.area].base+9))}catch(e){}return Math.max(1,Math.min(100,L+R(-2,2)))}
/* 掉落池：全職業均等（22 種，雙手劍由狂戰士使用） */
const DROP_EQK=EQK.slice();
/* v24.0.1 最低生成等級：5 種進階專屬類型（巨斧、匕首、短杖、咒術書、戰錘）Lv.30 起才生成，且只在「已完成轉職」後進入隨機掉落池；其餘 17 種 Lv.1～100。
   有效生成模板 17×100＋5×71＝2055。只限制「新生成」，既有的低等專屬裝備照常讀取、顯示、穿戴、出售、分解、交易。 */
const EQMIN6={AXE:30,DAGGER:30,WAND:30,BOOK:30,MACE:30};
const eqMin6=k=>EQMIN6[k]||1;
const eqGenOk6=(k,lv)=>!!V6.EQ[k]&&lv>=eqMin6(k)&&lv<=100;
/* 掉落池：先決定最終裝備等級（含 ±2 浮動），再依等級與轉職狀態建立合法類型池，池內等機率；抽取仍是一次亂數 */
function dropPool6(lv){const adv=!!(S&&S.adv);return DROP_EQK.filter(k=>!EQMIN6[k]||(adv&&lv>=EQMIN6[k]))}
function pickDrop6(lv){return pick(dropPool6(lv==null?1:lv))}
function pickType6(){if(Math.random()<.8){const J=jobEq(),c=[TYK[J.main],'H_'+ARMK[J.armor],'B_'+ARMK[J.armor],'F_'+ARMK[J.armor],'NECK','RING'];if(!['空','占用'].includes(J.off))c.push(TYK[J.off]);return pick(c)}return pick(dropPool6(S?S.lv:1))}
/* 幸運：每點總 LUK 讓稀有以上（index 2..5）權重 +0.2%，上限 +20%；與裝備「掉寶」、運勢 ×1.3 相乘後重新正規化。權重 0 的稀有度維持 0；不影響掉落機率 */
const luckUp6=()=>{try{return 1+Math.min(20,Math.max(0,((S&&stats().A||{}).LUK||0)*.2))/100}catch(e){return 1}};
function rollRar6(rank,bonus){const row=V6.DROP[{N:0,E:1,B:2}[rank]||0].r.slice();let up=(1+Math.min(20,(S?stats().DROP:0))/100)*(S?luckUp6():1);if(S&&typeof fortK==='function'&&fortK('drop'))up*=1.3;if(bonus)up*=bonus;for(let i=2;i<6;i++)row[i]*=up;const tw=row.reduce((a,b)=>a+b,0);let x=Math.random()*tw;for(let i=0;i<6;i++){x-=row[i];if(x<0)return i}return 0}
let DROPS6=[];
/* 裝備掉落機率（%，每次判定一次；稀有度、詞條另外判定）。各來源由呼叫端以 opt.p 指定：
   普通 12、精英 40、稀有怪 60（精英稀有度表）、中段強敵 50（首領表）、區域首領 70（首領表）、副本最終寶箱 80、商人／寶箱事件 40、祭壇詛咒 40 */
const GDROP6={N:19,E:40,RARE:60,MID:50,B:70,CHEST:80,EVT:40,CURSE:40};
/* 依掉落機率表產生裝備（rank: N 普通 E 精英 B 首領＝稀有度表）。opt.p＝掉落機率%（預設依 rank），opt.extra＝額外判定次數（終局難度用），opt.force＝必掉（只給任務固定獎勵用） */
function dropGear6(lv,rank,opt){opt=opt||{};rank=rank||'N';const p=opt.p!=null?opt.p:GDROP6[rank]!=null?GDROP6[rank]:GDROP6.N,got=[];let n=0;const tries=1+(opt.extra||0);for(let i=0;i<tries;i++)if(opt.force||Math.random()*100<p)n++;
  for(let i=0;i<n;i++){const glv=rank==='B'?lv:Math.max(1,Math.min(100,lv+R(-2,2))),k=pickDrop6(glv);let r=rollRar6(rank,opt.bonus);if(opt.nmUp&&r<2&&Math.random()*100<opt.nmUp)r=2;   /* 惡夢首領：稀有以上機率 +2 個百分點 */
    if(opt.rar)r=Math.max(r,{N:0,U:1,R:2,E:3}[opt.rar]||0);
    const g=genGear(k,glv,r);if(rank==='B'&&slotsOfType(k).some(s=>SETSL.has(s))&&Math.random()<.2)g.set=pick(zoneSets(zoneOf(lv)));
    bagAdd(g);got.push(g);if(r>=2||g.set)DROPS.push(g);if(r>=4)sys(`恭喜 ${S.name} 獲得${RAR[r].n}裝備【${gearName(g)}】！`)}
  return got}   /* v22.7：素材不再跟著裝備判定發放；每隻怪的基礎素材由 spoil 呼叫 lootMat6 結算一次（裝備與素材獨立） */
function lootMat6(lv,rank){const z=zoneOf(lv),add=(k,n)=>{if(n>0)addItem(matId(z,k),n)};const r=Math.random;
  if(rank==='B'){add(6,2);add(3,1+(r()<.5?1:0));add(4,2)}else if(rank==='E'){add(4,1+(r()<.5?1:0));if(r()<.6)add(3,1)}else{if(r()<.3)add(4,1);if(r()<.12)add(3,1)}}
/* v24.5：保留採集節點與礦石／草藥各半；提高單次產量，不排擠戰鬥或劇情。採集詞條仍是最多20%機率額外1個。 */
const GATHER_BASE6=9;
function gatherQty6(){const base=typeof AUTH!=='undefined'&&AUTH.historical?1:GATHER_BASE6;const n=base+(Math.random()*100<Math.max(0,Math.min(20,stats().MAT||0))?1:0);
  if(typeof lifeGain6==='function'&&rule246()){const b=lifeGatherB6();lifeGain6('g',6+3*(RUN?zoneOf6():zoneOf(S.lv)));return n+b}return n}   /* v24.6 生活職業：採集經驗與產量加成（加成以採集前的等級計） */
function gatherMat6(lv){const z=zoneOf(lv||S.lv),k=Math.random()<.5?1:2,n=gatherQty6();addItem(matId(z,k),n);return [matId(z,k),n]}
/* 舊程式的掉寶入口：保留名字，改用新規則 */
/* 舊入口；p（%）有給時先判定一次掉落，沒掉回傳 null */
function rollGear(tier,minR,bonus,hard,p){if(p!=null&&!(Math.random()*100<p))return null;const r=Math.max(minR||0,rollRar6('N',bonus)),lv0=gearLvNow(),g=genGear(pickDrop6(lv0),lv0,r);bagAdd(g);if(r>=2)DROPS.push(g);if(r>=4)sys(`恭喜 ${S.name} 獲得${RAR[r].n}裝備【${gearName(g)}】！`);return g}
/* 依正式樣板 ID 發放一件裝備；ID 不是正式樣板時回傳 null，不會隨機產生 */
function addGear(id,r){const t=tplOf(id);if(!t||!eqGenOk6(t.k,t.lv))return null;return bagAdd(genGear(t.k,t.lv,r||0))}
/* ---------- 數值 ---------- */
const ENHM=p=>(V6.ENH[p]||V6.ENH[0]).m;
function gearStat(g){gfix(g);const e=V6.EQ[g.k],o={};if(!e)return o;const m=RAR[g.r].m*ENHM(g.p);for(const k in e.st){const v=e.st[k][g.lv-1];if(v)o[k]=Math.round(v*m)}return o}
function gearAll(g,inOff){const o=gearStat(g);if(inOff&&o.atk)o.atk=Math.round(o.atk*.6);const ad=(k,v)=>o[k]=Math.round(((o[k]||0)+v)*100)/100;
  for(const x of g.af||[]){const a=AFF6[x.id];if(a)ad(AFK6[a.id],x.v)}for(const gm of g.sock||[])if(gm&&ITEMS[gm]&&ITEMS[gm].gem6)for(const k in ITEMS[gm].gem6)ad(k,ITEMS[gm].gem6[k]);return o}
const gfix=g=>{if(g&&!g.k){const t=tplOf(g.id);if(t){g.k=t.k;g.lv=t.lv}/* 認不得的 ID：不轉換、不產生，顯示為「未知裝備」 */if(g.r==null||g.r>5)g.r=0;g.af=g.af||[];g.sock=g.sock||[];g.p=g.p||0}return g};
const NAMED3BY=Object.fromEntries((V6.NAMED3||[]).map(x=>[x.id,x]));   /* 3.0 具名裝備 */
const gearName=g=>{gfix(g);if(!V6.EQ[g.k])return '未知裝備';if(g.mx36&&typeof mxName36==='function')return mxName36(g);return `${g.nm&&NAMED3BY[g.nm]?'【'+NAMED3BY[g.nm].n+'】':tplName(g.k,g.lv)}${g.p?` +${g.p}`:''}`};
const gearDesc=g=>!V6.EQ[g.k]?'':`Lv.${g.lv}　`+Object.entries(gearStat(g)).map(([k,v])=>fmt(k,v)).join('　')+((g.af||[]).length?`　詞條×${g.af.length}`:'')+(g.set?`　${SETX[g.set].n}`:'')+(g.my?`　【${MYX[g.my].n}】`:'')+((g.sock||[]).length?`　孔 ${(g.sock||[]).filter(Boolean).length}/${g.sock.length}`:'');
/* 身上裝備是否合法（職業／防具類型／副手）。不合法的不計入屬性（客戶端與伺服器重播同一套程式） */
function wornOk6(g,sl){try{return canUseType(g.k,sl)&&!(sl==='off'&&offBlocked())}catch(e){return true}}
function eqList(){const L=[];for(const sl of SL6){const g=gearBy(S.eq&&S.eq[sl]);if(g&&wornOk6(g,sl))L.push([sl,g])}return L}
/* 轉職後卸下不相容裝備：裝備本來就在背包清單內，卸下不佔新格、不會遺失 */
function fixEq6(){let n=0;if(!S||!S.eq)return 0;for(const sl of ['main',...SL6.filter(x=>x!=='main')]){const g=gearBy(S.eq[sl]);if(g&&!wornOk6(g,sl)){S.eq[sl]=null;n++}}return n}
const ownGear6=g=>{try{return equipSlots(g).length>0}catch(e){return true}};
const bulkOk6=g=>!!S.bulkAll||ownGear6(g);
/* ---------- v24.1 首次轉職入門裝備保證 ----------
   必要部位＝新職業的主手（狂戰士：巨斧或雙手劍擇一）、有副手的職業再加副手（騎士／聖殿騎士盾牌、咒術師咒術書、雙劍士／刺客第二把同類武器＝兩件不同實例）、身體、腳部（與新角色的起始裝備相同部位；頭部與飾品不補發）。
   每個部位先看身上合法穿著的、再看背包裡現在就能穿的（類型相符、等級不超過角色）；有就不補發，背包裡的只會裝進「空的」必要欄位，不會換下玩家原本合法的裝備。
   都沒有才生成 Lv.30 精良 +0（正常詞條）並標記 bind:1（角色綁定，伺服器 gear_take 拒絕上架）＋ st:1（入門：出售 0 G、分解無材料）。
   背包已滿：先把一件未穿戴的裝備移到待領箱（S.gbox，優先移新職業不能用的），不刪除任何東西。整段在同一個操作內完成（伺服器重播＝原子結算），S.advGear 保證每個角色只發一次。 */
const STG6={lv:30,r:1};
function advNeed6(){const J=jobEq(),A=ARMK[J.armor],N=[{sl:'main',ks:[TYK[J.main],...(MAINALT[J.job]||[])]}];if(!['空','占用'].includes(J.off))N.push({sl:'off',ks:[TYK[J.off]]});N.push({sl:'body',ks:['B_'+A]},{sl:'feet',ks:['F_'+A]});return N}
function advPlan6(){const used=new Set(),P=[];for(const sl of SL6){const g=gearBy(S.eq[sl]);if(g&&wornOk6(g,sl))used.add(g.u)}
  for(const n of advNeed6()){const w=gearBy(S.eq[n.sl]);if(w&&wornOk6(w,n.sl)){P.push({sl:n.sl,worn:w});continue}
    const c=S.gear.filter(g=>!used.has(g.u)&&gfix(g)&&V6.EQ[g.k]&&n.ks.includes(g.k)&&g.lv<=S.lv&&canUseType(g.k,n.sl)).sort((a,b)=>gearPower(b)-gearPower(a)||a.u-b.u)[0];
    if(c){used.add(c.u);P.push({sl:n.sl,use:c})}else P.push({sl:n.sl,gen:n.ks[0]})}
  return P}
const advWpnMiss6=()=>{try{return advPlan6().some(p=>p.gen&&(p.sl==='main'||p.sl==='off'))}catch(e){return false}};
const advFixOk6=()=>!!(S&&S.adv&&!S.advGear&&advWpnMiss6());
function advGear6(){const out={eq:[],gen:[],box:[]},P=advPlan6(),keep=new Set(P.filter(p=>p.use).map(p=>p.use.u));if(!S.gbox)S.gbox=[];
  for(const p of P){if(p.worn)continue;let g=p.use||null;
    if(!g){if(!eqGenOk6(p.gen,STG6.lv))continue;
      if(S.gear.length>=100){const eqd=Object.values(S.eq),free=S.gear.filter(x=>!eqd.includes(x.u)&&!keep.has(x.u)),mv=free.filter(x=>!ownGear6(x)).pop()||free.pop();if(mv){S.gear=S.gear.filter(x=>x.u!==mv.u);S.gbox.push(mv);out.box.push(mv)}}
      g=genGear(p.gen,STG6.lv,STG6.r);g.p=0;g.bind=1;g.st=1;bagAdd(g);keep.add(g.u);out.gen.push(g)}
    if(S.gear.includes(g)&&!S.eq[p.sl]&&eqSet(g,p.sl))out.eq.push(g)}
  return out}
function advMsg6(o){if(!o)return '';const m=[];if(o.gen.length)m.push(`獲得入門裝備 ${o.gen.length} 件（Lv.${STG6.lv} ${RAR[STG6.r].n}・已綁定）`);const n=o.eq.length-o.eq.filter(g=>g.st).length;if(n>0)m.push(`背包裡 ${n} 件可用裝備已裝上`);if(o.box.length)m.push(`背包已滿：${o.box.length} 件裝備移到待領箱`);return m.join('；')}
/* 轉職確認畫面：這個職業能用什麼、身上哪些沿用／卸下、會補發什麼（只計算，不改資料） */
function advPrev6(k){if(!S||!ADV[k])return '';const a0=S.adv;try{S.adv=k;const J=jobEq(),nm=x=>V6.EQ[x]?V6.EQ[x].type:x,mk=[TYK[J.main],...(MAINALT[J.job]||[])],two=mk.every(x=>V6.EQ[x]&&V6.EQ[x].occ===2);
    const wp='主手 '+mk.map(nm).join(' 或 ')+(['空','占用'].includes(J.off)?(two?'（雙手武器，占用副手）':''):'＋副手 '+nm(TYK[J.off])+(TYK[J.off]===TYK[J.main]?'（雙持，需要兩把）':''));
    const kp=[],un=[];for(const sl of SL6){const g=gearBy(S.eq[sl]);if(g)(wornOk6(g,sl)?kp:un).push(esc(gearName(g)))}
    const P=advPlan6(),gen=P.filter(p=>p.gen).map(p=>nm(p.gen)+(/^[HBF]_/.test(p.gen)?'（'+SLOTS[p.sl]+'）':'')),use=P.filter(p=>p.use).map(p=>esc(gearName(p.use)));
    return `<div class="gsec"><span class="subl">◆ 可用武器：${wp}</span><span class="subl">◆ 防具：${J.armor}</span><span class="subl">◆ 身上沿用：${kp.join('、')||'無'}</span><span class="subl">◆ 會卸下（留在背包）：${un.join('、')||'無'}</span>${use.length?`<span class="subl">◆ 背包裡可用、會自動裝上：${use.join('、')}</span>`:''}<span class="subl">◆ ${gen.length?`補發入門裝備：${gen.join('、')}`:'必要部位都已有可用裝備，不補發'}</span><span class="sub">缺少的必要裝備（武器、身體、腳部）會補發 Lv.${STG6.lv} ${RAR[STG6.r].n}入門裝備：已綁定、不可交易、出售 0 G、分解沒有材料；每個角色只發一次。</span></div>`}catch(e){return ''}finally{S.adv=a0}}
const advFixBtn6=()=>{try{return advFixOk6()?`<div class="row"><span class="grow sub">目前職業缺少可用的武器，可領取一次轉職入門裝備（Lv.${STG6.lv} ${RAR[STG6.r].n}・已綁定）</span><button class="btn sm pri" data-a="advFix">領取轉職入門裝備</button></div>`:''}catch(e){return ''}};
ACT.advFix=function(){if(!S||!S.adv||S.advGear)return;if(RUN||B){toast('冒險途中不能領取，回到城鎮後再試');return}fixEq6();if(!advWpnMiss6()){toast('目前已有可用的武器');return}const o=advGear6();S.advGear=1;EFC=null;clamp();toast(advMsg6(o)||'已確認裝備');save();if(MODAL)drawModal();else render()};
function setCount6(){const c={};for(const [sl,g] of eqList())if(g.set&&SETSL.has(sl))c[g.set]=(c[g.set]||0)+1;return c}
function mythOn6(){const out=[];for(const [sl,g] of eqList())if(g.my&&!out.includes(g.my)&&out.length<2)out.push(g.my);return out}
function setFx6(){const c=setCount6(),o=[];for(const id in c)if(c[id]>=4)o.push(id);return o}
function gearTotals(){const e={},add=o=>{for(const k in o)e[k]=(e[k]||0)+o[k]};const P=typeof skPassive6==='function'?(skPassive6()||{}):{};
  for(const [sl,g] of eqList()){const o=gearAll(g,sl==='off'&&WPN.has(g.k));if(P.watkp&&WPN.has(g.k)){const b=gearStat(g);if(b.atk)o.atk+=Math.round(b.atk*P.watkp/100);if(b.mag)o.mag+=Math.round(b.mag*P.watkp/100)}if(P.wdefp&&g.k==='SHIELD'){const b=gearStat(g);if(b.def)o.def+=Math.round(b.def*P.wdefp/100)}add(o)}
  const c=setCount6();for(const id in c){const s=SETX[id];if(c[id]>=2)add(setStat(s.s2));if(c[id]>=3)add(setStat(s.s3))}
  for(const k in P)if(k!=='watkp'&&k!=='wdefp')e[k]=(e[k]||0)+P[k];return e}
function stats(){const e=gearTotals(),a={},v=k=>e[k]||0,cp=(k,m)=>1+Math.min(m||30,v(k))/100;for(const k in ATTR)a[k]=S.attr[k]+v(k);
  const cm=cmul(),mainA=dexMain()?a.DEX:a.STR,r2=x=>Math.round(x*100)/100,TD={},TR={};
  for(const t of ['SLASH','BLUNT','PIERCE','FIRE','ICE','THUNDER','HOLY','DARK']){TD[t]=Math.min(20,v('td_'+t));TR[t]=Math.min(20,v('tr_'+t))}
  const R={HP:Math.round(((60+a.VIT*14+S.lv*8)*cm[0]+v('hp'))*cp('hpp')),MP:Math.round((20+a.INT*5+S.lv*3+v('mp'))*cp('mpp')),
    ATK:Math.round((mainA*2.5+v('atk'))*cp('atkp')),MAG:Math.round((a.INT*2.5+v('mag'))*cp('magp')),
    DEF:Math.round((a.VIT*1.4*cm[1]+v('def'))*cp('defp')),MRES:Math.round((a.INT*.8+a.VIT*.4+S.lv+v('mres'))*cp('mresp')),
    CRIT:r2(Math.min(75,5+a.LUK*.45+v('crit')+(typeof fortK==='function'&&fortK('crit')?8:0))),CD:r2(Math.min(250,150+a.LUK*.6+v('cd'))),EVA:r2(Math.min(45,a.DEX*.35+v('eva'))),
    DOUBLE:r2(Math.min(20,a.LUK*.12+v('double'))),MPCUT:r2(Math.min(20,a.INT*.12+v('mpcut'))),REGEN:r2(Math.min(3,a.VIT*.02+v('regen'))),MREGEN:r2(Math.min(3,v('mregen'))),
    SPD:r2(Math.min(25,a.DEX*.25+v('spd'))),PEN:r2(Math.min(30,a.STR*.15+v('pen'))),MPEN:r2(Math.min(30,v('mpen'))),BLOCK:r2(Math.min(35,v('block'))),HIT:r2(v('hit')),
    LS:r2(Math.min(10,v('ls'))),HEALP:r2(Math.min(30,v('healp'))),HEALIN:r2(v('healin')),SKILL:r2(Math.min(20,v('skill'))),BOSS:r2(Math.min(25,v('boss'))),ELITE:r2(Math.min(25,v('elite'))),
    DOT:r2(Math.min(20,v('dot'))),TEN:r2(Math.min(30,v('ten'))),SHD:r2(Math.min(30,v('shd'))),PRED:r2(Math.min(40,v('pred'))),MRED:r2(Math.min(40,v('mred'))),
    GOLD:r2(v('gold')),DROP:r2(Math.min(20,v('drop'))),EXP:r2(v('exp')),MAT:r2(Math.min(20,v('mat'))),TYPED:TD,TYPER:TR,MYTH:mythOn6(),SETFX:setFx6(),
    /* 舊戰鬥程式還會讀的欄位：新系統沒有，固定 0 */
    RF:TR.FIRE,RI:TR.ICE,RT:TR.THUNDER,RD:TR.DARK,BURN:0,STUN:0,GUARD:0,SHIELD:0,BACK:0,THORN:0,GALE:0,REAP:0,MPREG:0,RESMAX:0,BRKCD:0,DETAMP:0,FOCUSATK:0,ANSWER:0,FAITHG:0,KW:{},A:a};
  return R}
function wScore6(o){const mg=jobEq().main_attr==='智',W={atk:mg?.6:3,mag:mg?3:.6,def:2,mres:1.5,hp:.25,mp:.2,STR:mg?1:6,DEX:dexMain()?6:3,INT:mg?6:1,VIT:4,LUK:3,atkp:mg?2:12,magp:mg?12:2,crit:6,cd:2,double:6,eva:5,spd:10,pen:6,mpen:6,skill:8,boss:5,elite:4,ls:8,block:5,hpp:5,defp:4,mresp:3,pred:6,mred:6};
  let v=0;for(const k in o)v+=o[k]*(W[k]||2);return v}
function gearPower(g){let v=wScore6(gearAll(g));if(g.my)v+=60;return Math.round(v)}
/* 整套評分（自動換裝用）：單件數值＋套裝 2／3 件屬性＋4 件效果＋神話（最多 2 種生效） */
const SET4V=80,MYTHV=60;
function eqScore6(eq){let sc=0;const cnt={},my=[];for(const sl of SL6){const g=eq[sl];if(!g)continue;sc+=wScore6(gearAll(g,sl==='off'&&WPN.has(g.k)));if(g.set&&SETSL.has(sl))cnt[g.set]=(cnt[g.set]||0)+1;if(g.my&&!my.includes(g.my))my.push(g.my)}
  for(const id in cnt){const X=SETX[id];if(!X)continue;const c=cnt[id];if(c>=2)sc+=wScore6(setStat(X.s2));if(c>=3)sc+=wScore6(setStat(X.s3));if(c>=4)sc+=SET4V}
  return sc+Math.min(2,my.length)*MYTHV}
function power(){const s=stats();return Math.round(s.HP/4+s.MP/4+s.ATK*3+s.MAG*3+s.DEF*2.5+s.MRES*1.5+s.CRIT*4+(s.CD-150)*1.5+s.EVA*3+s.SPD*8+s.PEN*4+s.MPEN*4+s.DOUBLE*4+s.BLOCK*3+s.SKILL*5+s.LS*5)}
const gIco=id=>{const t=tplOf(id);if(!t)return ic('weapon');const k=t.k,ti=Math.min(5,Math.floor((t.lv-1)/17));
  const m={SWORD:'w_swordsman',GREATSWORD:'w_knight',AXE:'w_berserker',DAGGER:'w_assassin',BOW:'w_ranger',STAFF:'w_mage',WAND:'w_warlock',BOOK:'w_warlock',HOLY:'w_cleric',MACE:'w_templar',SHIELD:'w_knight',NECK:'n',RING:'r'};
  let base=m[k];if(!base){const sl=k[0]==='H'?'h':k[0]==='B'?'a':'f';base=sl+(k.endsWith('HEAVY')?'':'b')}
  const nm={GREATSWORD:'greatsword',AXE:'axe',DAGGER:'dagger',WAND:'wand',BOOK:'book',MACE:'mace',SHIELD:'shield',H_CLOTH:'hc',B_CLOTH:'bc',F_CLOTH:'fc'}[k];
  if(nm&&typeof ARTSET!=='undefined'&&ARTSET&&ARTSET.has('icon_'+nm+'_'+ti))return icon('icon_'+nm+'_'+ti,SLOTCH[slotsOfType(k)[0]]);
  let key='icon_'+base+'_'+ti;if(!(key in ATL)){for(let i=ti;i>=0;i--)if(('icon_'+base+'_'+i) in ATL){key='icon_'+base+'_'+i;break}if(!(key in ATL))for(let i=4;i<=5;i++)if(('icon_'+base+'_'+i) in ATL){key='icon_'+base+'_'+i;break}}
  return icon(key,SLOTCH[slotsOfType(k)[0]])};
function dropUp(g){const sl=equipSlots(g).find(s=>canEquip(g,s));if(!sl)return 0;const cur=gearBy(S.eq[sl]);if(!cur)return 100;const a=gearPower(g),c=gearPower(cur);return a>c?Math.max(1,Math.round((a-c)/Math.max(1,c)*100)):0}
function dropFx(){if(!DROPS.length)return '';const h=DROPS.map(g=>{const up=dropUp(g);return `<div class="drop d${g.r}"><span class="ico c${g.r}">${gIco(g.id)}</span><span class="grow"><b class="c${g.r}">${gearName(g)}</b><span class="sub">${RAR[g.r].n}・Lv.${g.lv}${g.set?'・'+SETX[g.set].n:''}${g.my?'・'+MYX[g.my].n:''}</span>${up?`<span class="dup">▲ 比身上的強 ${up}%</span>`:''}</span>${up?`<button class="btn sm pri deq" data-a="dropEq" data-v="${g.u}">換上</button>`:''}</div>`}).join('');DROPS=[];setTimeout(()=>{try{SFX.holy(0);buzz([30,40,60])}catch(e){}},350);return `<div class="drops">${h}</div>`}
const gearSell=g=>g&&g.st?0:Math.max(1,Math.round(basePrice(g.lv)*slotPm(g.k)*.2*RMUL[g.r]));
function dismantle(g){/* v24.1 轉職入門裝備（g.st）：不給強化石、魔晶，也不計入每週分解次數；玩家自己鑲的寶石照常退回 */const fr=!!g.st;if(!fr)try{wkSt().sal++}catch(e){}const z=zoneOf(g.lv),st=fr?0:DISST[g.r],cr=fr?0:(g.r>=4?1:0);if(st)addItem(matId(z,5),st);if(cr)addItem(matId(z,3),cr);for(const gm of g.sock||[])if(gm)addItem(gm,1);S.gear=S.gear.filter(x=>x.u!==g.u);return [st,cr,z]}
/* ---------- 工坊費用 ---------- */
const enhNext=g=>V6.ENH[g.p+1];
const enhCost=g=>g.p>=15?0:Math.round(enhNext(g).g*Math.max(.1,g.lv/100));
const enhStone=g=>g.p>=15?0:enhNext(g).mat;
const enhRate=g=>g.p>=15?0:Math.min(100,enhNext(g).p+(typeof lifeEnhB6==='function'?lifeEnhB6():0));   /* v24.6 生活職業：鍛造加成（24.5 規則下為 0） */
const enhMat=g=>matId(zoneOf(g.lv),5);
const canEnh=g=>!!g&&g.p<15&&S.gold>=enhCost(g)&&(S.items[enhMat(g)]||0)>=enhStone(g);
const gBase=g=>basePrice(g.lv);
const reforgeCost=g=>({m:2,g:Math.round(gBase(g)*.5),id:matId(zoneOf(g.lv),3)});
const refineCost=g=>({m:3,g:gBase(g),id:matId(zoneOf(g.lv),3)});
const canReforge=g=>{if(!g||!(g.af||[]).length)return false;const c=reforgeCost(g);return S.gold>=c.g&&(S.items[c.id]||0)>=c.m};
const inscCost=g=>({g:0,s:0,d:0});
const craftCost=(k,lv)=>({ore:matId(zoneOf(lv),1),beast:matId(zoneOf(lv),4),g:Math.round(basePrice(lv)*slotPm(k)*.5)});
/* v24.3 製作等級與寶石素材區域可選：裝備等級＝該類裝備最低生成等級～角色等級；寶石素材＝已解鎖區域。由下方 ACT 重新驗證（伺服器重播同一段程式） */
const craftKs6=()=>{const J=jobEq();return [TYK[J.main],...(['空','占用'].includes(J.off)?[]:[TYK[J.off]]),...((typeof MAINALT!=='undefined'&&MAINALT[J.job])||[]),...((typeof OFFALT!=='undefined'&&OFFALT[J.job])||[]),'H_'+ARMK[J.armor],'B_'+ARMK[J.armor],'F_'+ARMK[J.armor],'NECK','RING'].filter((v,i,a)=>v&&a.indexOf(v)===i)};
/* 3.0.3：裝備等級每 5 級一階（genGear 會把 Lv14 做成 Lv10），製作／首領裝備／商店只能選階段等級，避免付 Lv14 的價錢拿到 Lv10 */
const gTier6=L=>L<5?1:Math.floor(L/5)*5,gTierUp6=L=>L<=1?1:Math.ceil(L/5)*5;
const craftLvOk6=(k,lv)=>Number.isInteger(lv)&&lv>=eqMin6(k)&&lv<=S.lv&&eqGenOk6(k,lv)&&lv===gTier6(lv);
const craftLv6=k=>{const lo=eqMin6(k),hi=Math.min(100,S.lv);let l=SMCL==null?hi:Math.round(+SMCL);if(!(l<=hi))l=hi;if(!(l>=lo))l=lo;l=gTier6(l);if(l<lo)l=gTierUp6(lo);return l};
const gemZones6=()=>{const o=[];for(let z=0;z<10;z++){let ok=z===0;try{ok=areaOpen6(z)}catch(e){}if(ok)o.push(z)}return o};
const gemHave6=z=>Math.min(Math.floor((S.items[matId(z,3)]||0)/3),Math.floor((S.items[matId(z,1)]||0)/2));
const gemZone6=()=>{const zs=gemZones6();if(SMGZ!=null&&zs.includes(+SMGZ))return +SMGZ;for(let i=zs.length-1;i>=0;i--)if(gemHave6(zs[i])>0)return zs[i];return zs[zs.length-1]||0};
const gemCost=z=>{z=z==null?gemZone6():z;return {cr:matId(z,3),ore:matId(z,1),z}};
const zoneN6=z=>{try{return AREAS[z].n}catch(e){return '第 '+(z+1)+' 區'}};
/* v24.4 首領裝備製作：同區首領印記 30＋礦石 8＋獸材 4＋金幣（基礎價×部位係數×1.5）。成品最低稀有；品質權重 BCW6 見下。
   類型＝craftKs6()、等級＝該素材區域內且通過 craftLvOk6（不超過角色等級、進階專屬類型 Lv.30 起）、素材區域必須已解鎖；全部由 ACT.bcraft6 重新驗證 */
const BCN6={get mark(){return typeof AUTH!=='undefined'&&AUTH.historical?10:30},ore:8,beast:4};
/* 品質權重（%）：首領掉落表 V6.DROP[2].r＝[5,25,40,23,6.5,0.5]。排除普通、精良後直接正規化會是 57.1／32.9／9.29／0.71，單件傳說、神話機率比首領掉落高 43%，
   且成品可指定類型；採保守方案：傳說、神話取首領表的一半（3.25／0.25），其餘依 40：23 分給稀有、史詩並取整 */
const BCW6=[0,0,61.5,35,3.25,.25];
const bcCost6=(k,lv)=>{const z=zoneOf(lv);return {z,mark:matId(z,6),ore:matId(z,1),beast:matId(z,4),g:Math.round(basePrice(lv)*slotPm(k)*1.5)}};
const bcZones6=()=>gemZones6().filter(z=>z*10+1<=S.lv);
const bcOk6=(k,lv)=>Object.prototype.hasOwnProperty.call(V6.EQ,k)&&craftKs6().includes(k)&&craftLvOk6(k,lv)&&gemZones6().includes(zoneOf(lv));
const bcLv6=k=>{const zs=bcZones6(),lo=eqMin6(k),hi=Math.min(100,S.lv);let l=SMBL==null?NaN:Math.round(+SMBL);
  if(!(l>=1&&l<=hi&&zs.includes(zoneOf(l)))){let z=zs.length?zs[zs.length-1]:0;for(let i=zs.length-1;i>=0;i--)if((S.items[matId(zs[i],6)]||0)>0){z=zs[i];break}l=Math.min(hi,z*10+10)}
  if(l<lo)l=lo;l=gTier6(l);if(l<lo)l=gTierUp6(lo);return l};
const bcOdds6=()=>{const tw=BCW6.reduce((a,b)=>a+b,0);return BCW6.map((w,i)=>w>0?`${RAR[i].n} ${+(w/tw*100).toFixed(2)}%`:'').filter(Boolean).join('、')};
const bcRow6=(id,n,src)=>{const h=S.items[id]||0;return `<span class="sub">${ITEMS[id].n}：需要 ${n}・持有 ${h}${h<n?`・<b style="color:#e8794a">缺少 ${n-h}</b>`:''}　<small>來源：${src}</small></span>`};
const needRow6=(id,n,z)=>{const h=S.items[id]||0;return `<span class="sub">${ITEMS[id].n}：需要 ${n}・持有 ${h}${h<n?`・<b style="color:#e8794a">缺少 ${n-h}</b>`:''}　<small>來源：${zoneN6(z)}的魔物</small></span>`};
/* v24.1 圖鑑只列目前會生成的模板：低於最低生成等級的格子（5 種轉職專屬類型的 Lv.1／11／21）不列入、不算分母；已登錄的 S.dex 紀錄保留不刪 */
const dexGear=()=>EQK.flatMap(k=>[1,11,21,31,41,51,61,71,81,91].filter(l=>l+9>=eqMin6(k)).map(l=>tplId(k,l))/* v24.1.1：格子涵蓋 l～l+9，進階專屬類型保留 21～30 那格（只有 Lv.30 會生成、會計入） */).filter(id=>{const t=tplOf(id);return canUseType(t.k)});
/* ---------- 使用道具（戰鬥內共用冷卻、消耗行動條） ---------- */
function useItem6(k,inB){const it=ITEMS[k];if(!it||!S.items[k])return false;const s=stats(),u=it.use||{};if(!u.v6)return false;
  const now=B&&B.rt?B.rt.t:Date.now()/1000;
  if(inB&&B){if(now<(B.icd||-1)){toast(`藥品冷卻中（${Math.ceil(B.icd-now)} 秒）`);return false}}
  else if(u.v6!=='恢復最大HP'&&u.v6!=='恢復最大MP'&&u.v6!=='恢復HP與MP'){toast('只能在戰鬥中使用');return false}
  let msg='';
  if(u.v6==='恢復HP與MP'){if(!inB&&S.hp>=s.HP&&S.mp>=s.MP){toast('已經是滿的');return false}const h0=S.hp,m0=S.mp;S.hp=Math.min(s.HP,S.hp+Math.round(s.HP*u.v/100));S.mp=Math.min(s.MP,S.mp+Math.round(s.MP*u.v/100));msg=`回復 ${S.hp-h0} HP、${S.mp-m0} MP`;if(B)B.fx={by:'me',glow:1,heal:S.hp-h0}}
  else if(u.v6==='恢復最大HP'){if(!inB&&S.hp>=s.HP){toast('已經是滿的');return false}const h=Math.round(s.HP*u.v/100),h0=S.hp;S.hp=Math.min(s.HP,S.hp+h);msg=`回復 ${S.hp-h0} HP`;if(B)B.fx={by:'me',glow:1,heal:S.hp-h0}}
  else if(u.v6==='恢復最大MP'){if(!inB&&S.mp>=s.MP){toast('已經是滿的');return false}const m0=S.mp;S.mp=Math.min(s.MP,S.mp+Math.round(s.MP*u.v/100));msg=`回復 ${S.mp-m0} MP`;if(B)B.fx={by:'me',glow:1}}
  else if(u.v6==='清除負面狀態數'){let n=0;if(typeof stClean==='function')n=stClean('p',u.v);else if(B&&B.pst){for(const h of ['stun','poison','burn','bleed','weak'])if(n<u.v&&B.pst[h]>0){B.pst[h]=0;n++}}msg=n?`清除了 ${n} 個負面狀態`:'沒有負面狀態';if(B)B.fx={by:'me',glow:1}}
  else if(u.v6==='護盾占最大HP'){const cap=Math.round(s.HP*.3),add=Math.round(s.HP*u.v/100*(1+s.SHD/100));B.shield=Math.min(cap,(B.shield||0)+add);msg=`獲得 ${add} 護盾`;B.fx={by:'me',glow:1}}
  addItem(k,-1);if(inB&&B){B.icd=now+(it.cd||30);try{blog(`你使用了${it.n}，${msg}`)}catch(e){}}else toast(`使用${it.n}：${msg}`);try{SFX.heal()}catch(e){}return true}
/* ---------- 介面 ---------- */
(function(){const st=document.createElement('style');st.textContent=`
:root,html[data-th=ink]{--r5:#ff6b6b}
.c5{color:var(--r5)}.ico.c5{border-color:var(--r5)}.dslot.r5{border-color:#ff5a5a;box-shadow:0 0 10px rgba(255,90,90,.6)}.drop.d5{color:var(--r5);box-shadow:0 0 18px rgba(255,90,90,.6)}
.ico.c4{border-color:var(--r4)}.ico.c3{border-color:var(--r3)}.ico.c2{border-color:var(--r2)}
.g6af{display:flex;justify-content:space-between;gap:6px;font-size:13px;padding:3px 0;border-bottom:1px dashed var(--line)}
.g6af small{color:var(--sub)}.g6af.sel{background:rgba(217,174,76,.14)}
.g6t{display:inline-block;font-size:10.5px;padding:0 5px;border-radius:5px;background:var(--panel2);color:var(--sub);margin-left:4px}
.g6t.t1{color:#ffb04a}.g6t.t2{color:#c58cff}.g6t.t3{color:#6fb4ff}
.sm6tabs{display:flex;gap:4px;flex-wrap:wrap;margin:4px 0 8px}.sm6tabs button{flex:1;min-width:52px;padding:6px 2px;border-radius:9px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);font-size:12.5px}
.sm6tabs button.on{border-color:var(--gold);color:var(--hd);background:rgba(217,174,76,.15)}
.g6pick{max-height:34vh;overflow:auto}
.styb{display:inline-flex;align-items:center;gap:3px;margin-right:4px;color:var(--sc);font-weight:700;vertical-align:middle}.styb i{display:inline-grid;place-items:center;width:17px;height:17px;border-radius:50%;background:var(--sc);color:#141820;font-style:normal;font-size:10.5px;font-weight:900;line-height:1}.stynow b{display:flex;flex-wrap:wrap;align-items:center;gap:4px}
.doll7 .dcol{gap:6px}.setbar{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.setbar .chip{font-size:11.5px}
`;document.head.appendChild(st)})();
const rarTag=g=>`<span class="tag c${g.r}" style="border-color:currentColor">${RAR[g.r].n}</span>`;
function dollHtml(){const sl=k=>{const g=gearBy(S.eq[k]);return g?`<button class="dslot r${g.r}" data-a="openGear" data-v="${g.u}"><small>${SLOTS[k]}</small><span class="ico c${g.r}">${gIco(g.id)}</span><b class="c${g.r}">${tplName(g.k,g.lv)}</b>${g.p?`<span class="pl">+${g.p}</span>`:''}</button>`:`<button class="dslot empty" data-a="bagSlot" data-v="${k}" ${k==='off'&&offBlocked()?'disabled':''}><small>${SLOTS[k]}</small><span class="ico c0">${SLOTCH[k]}</span><b>${k==='off'&&offBlocked()?'無法使用':'未裝備'}</b></button>`};
  const sc=setCount6(),my=mythOn6();
  const sets=Object.keys(sc).map(id=>`<span class="chip">${styBadge6(id)}${SETX[id].n} ${sc[id]}/4</span>`).join('')+my.map(id=>`<span class="chip c5">${styBadge6(id)}${MYX[id].n}</span>`).join('');
  return `<div class="doll doll7"><div class="dcol">${sl('head')}${sl('body')}${sl('feet')}</div><div class="dmid">${art(hasArt(HK()+'_stand')?HK()+'_stand':HK(),clsName()+'立繪','r34')}</div><div class="dcol">${sl('main')}${sl('off')}${sl('neck')}${sl('ring')}</div></div>${sets?`<div class="setbar">${sets}</div>`:''}`}
function buildPanel(){const sc=setCount6(),my=mythOn6(),ks=Object.keys(sc);
  return `<div class="panel bld"><h3>套裝</h3>${styPanel6()}${ks.map(id=>{const s=SETX[id],n=sc[id];return `<div class="bk"><div class="bkh"><b>${styBadge6(id)}${s.n}</b><span class="pips">${[1,2,3,4].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</span></div>${[[2,s.s2],[3,s.s3],[4,s.s4]].map(([c,t])=>`<span class="sub ${n>=c?'son':''}">${c}件　${t}</span>`).join('')}</div>`}).join('')}
   ${my.map(id=>`<div class="gsec"><b class="c5">${styBadge6(id)}${MYX[id].n}</b><span class="sub">${MYX[id].fx}</span></div>`).join('')}
   ${!ks.length&&!my.length?'<p class="sub">首領裝可能帶套裝；神話效果最多 2 種。</p>':''}</div>`}
const BAGSL={all:null,main:['main'],off:['off'],head:['head'],body:['body'],feet:['feet'],neck:['neck'],ring:['ring']};
function vBag(){
  const tabs=`<div class="tabs">${[['gear','裝備'],['use','道具'],['mat','素材']].map(([k,n])=>`<button class="${BAGTAB===k?'on':''}" data-a="bagTab" data-v="${k}">${n}</button>`).join('')}</div>`;
  let body='';if(!BAGSL.hasOwnProperty(BAGF))BAGF='all';
  if(BAGTAB==='gear'){const eqd=Object.values(S.eq),F=BAGSL[BAGF];const BF=S.bagf||(S.bagf={r:0,sort:'pow',up:0});
    const SORT={pow:(a,b)=>gearPower(b)-gearPower(a),rar:(a,b)=>b.r-a.r||gearPower(b)-gearPower(a),new:(a,b)=>b.u-a.u,lv:(a,b)=>b.lv-a.lv||b.r-a.r};
    const gs0=S.gear.filter(g=>(!F||slotsOfType(g.k).some(s=>F.includes(s)))&&g.r>=(BF.r||0));
    const up=g=>!eqd.includes(g.u)&&dropUp(g)>0;
    const gs=gs0.filter(g=>!BF.up||up(g)).sort((a,b)=>(eqd.includes(b.u)-eqd.includes(a.u))||(SORT[BF.sort]||SORT.pow)(a,b));
    const ch=(act,v,on,n)=>`<button class="${on?'on':''}" data-a="${act}" data-v="${v}">${n}</button>`;
    body=`<div class="fchips">${[['all','全部'],['main','主手'],['off','副手'],['head','頭'],['body','身'],['feet','腳'],['neck','項鍊'],['ring','戒指']].map(([k,n])=>ch('gearF',k,BAGF===k,n)).join('')}</div>
      <div class="fchips">${[[0,'全部'],[2,'稀有+'],[3,'史詩+'],[4,'傳說+'],[5,'神話']].map(([k,n])=>ch('gearR',k,(BF.r||0)===k,n)).join('')}${ch('gearT','up',BF.up,'▲更強')}</div>
      <div class="fchips">排序：${[['pow','戰力'],['rar','稀有度'],['lv','等級'],['new','最新']].map(([k,n])=>ch('gearS',k,BF.sort===k,n)).join('')}<span class="sub" style="margin-left:auto">${S.gear.length}/100</span></div>
      ${(S.gbox||[]).length?`<div class="row"><span class="grow sub">待領箱 ${S.gbox.length} 件（背包滿了先放這裡）</span><button class="btn sm pri" data-a="gboxTake">領取</button></div>`:''}${advFixBtn6()}
      <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" data-a="disAll">分解普通、精良</button><button class="btn sm" data-a="sellAll" data-v="1">賣出普通、精良</button><button class="btn sm" data-a="sellAll" data-v="2">賣出稀有以下</button><button class="btn sm${S.bulkAll?' pri':''}" data-a="bulkAll">${S.bulkAll?'☑':'☐'} 一鍵處理含他職裝備</button></div>`+
      (gs.map(g=>`<button class="item" data-a="openGear" data-v="${g.u}"><span class="ico c${g.r}">${gIco(g.id)}</span><span class="grow"><b class="c${g.r}">${gearName(g)}</b><span class="sub">${RAR[g.r].n}・${gearDesc(g)}</span></span>${eqd.includes(g.u)?'<span class="tag ok">裝備中</span>':!equipSlots(g).length?'<span class="tag off">不可用</span>':g.lv>S.lv?`<span class="tag off">Lv.${g.lv}</span>`:up(g)?'<span class="tag upt">▲</span>':''}${g.lock?'<span class="tag off">鎖</span>':''}</button>`).join('')||'<p class="empty">沒有裝備</p>')}
  else{const ks=Object.keys(S.items).filter(k=>ITEMS[k]&&(BAGTAB==='use'?ITEMS[k].use:ITEMS[k].mat));
    body=ks.map(k=>`<div class="item"><span class="ico c0">${icon('item_'+k,ic(BAGTAB==='use'?'potion':'mat'))}</span><span class="grow"><b>${ITEMS[k].n} ×${S.items[k]}</b><span class="sub">${ITEMS[k].d}</span></span>${ITEMS[k].use?`<button class="btn sm" data-a="useItem" data-v="${k}">使用</button>`:''}<button class="btn sm" data-a="sellItem" data-v="${k}">賣 ${sellPrice(k)}G</button>${S.items[k]>=5?`<button class="btn sm" data-a="sellItem" data-v="${k}|5">+5</button>`:''}${S.items[k]>=10?`<button class="btn sm" data-a="sellItem" data-v="${k}|10">+10</button>`:''}</div>`).join('')||'<p class="empty">空空如也</p>'}
  return `<h2>背包</h2>${BAGTAB==='gear'?`<div class="panel">${dollHtml()}</div>`:''}${tabs}<div class="panel"><div class="list">${body}</div></div>`}
function affRows(g,selI){return (g.af||[]).map((x,i)=>`<div class="g6af ${selI===i?'sel':''}"><span>${affText(x)}<span class="g6t t${V6.TIER.length-x.t}">${tierN(x.t)}</span></span>${g.rf===i?'<small>重鑄位置</small>':''}</div>`).join('')||'<p class="sub">沒有詞條</p>'}
let SMTAB='enh',SMSEL=null,SMAF=0,SMCK='main',SMCL=null,SMGZ=null,SMBL=null;
/* v21.8 工坊預覽：只顯示機率與範圍，不先抽結果（避免免費重抽） */
const smLack6=(g,have,need)=>S.gold<g?'<b style="color:#e8794a">　金幣不足</b>':have<need?'<b style="color:#e8794a">　材料不足</b>':'';
function disPrev6(g){if(g.st){const gm0=(g.sock||[]).filter(Boolean);return '無材料（轉職入門裝備）'+(gm0.length?'、退回寶石 '+gm0.map(x=>ITEMS[x]?ITEMS[x].n:x).join('、'):'')}const z=zoneOf(g.lv),out=[`${ITEMS[matId(z,5)]?ITEMS[matId(z,5)].n:'強化石'}×${DISST[g.r]}`];if(g.r>=4&&ITEMS[matId(z,3)])out.push(`${ITEMS[matId(z,3)].n}×1`);const gm=(g.sock||[]).filter(Boolean);if(gm.length)out.push('退回寶石 '+gm.map(x=>ITEMS[x]?ITEMS[x].n:x).join('、'));return out.join('、')}
function craftOdds6(){const row=(V6.DROP[3]||V6.DROP[0]).r,tw=row.reduce((a,b)=>a+b,0);return row.map((w,i)=>w>0?`${RAR[i].n} ${+(w/tw*100).toFixed(1)}%`:'').filter(Boolean).join('、')}
function smPrev6(g,tab,ai){if(!g||!(g.af||[]).length)return '';const i=tab==='reforge'&&g.rf!=null?g.rf:Math.min(ai||0,g.af.length-1),x=g.af[i];if(!x)return '';
  if(tab==='refine'){const top=affVal(AFF6[x.id],x.t,g.lv,true);return `<span class="sub">預覽：${affText(x)} → <b>${affText(Object.assign({},x,{v:top}))}</b>${x.v>=top?'（已是上限）':''}</span>`}
  const exG=new Set(g.af.filter((y,j)=>j!==i).map(y=>AFF6[y.id].g)),pool=V6.AFF.filter(a=>affOk(a,g.k)&&!exG.has(a.g)),tw=pool.reduce((a,b)=>a+b.w,0);
  return `<span class="sub">重鑄第 ${i+1} 條（${affText(x)}）。結果在按下後才決定，預覽不會先抽。</span><span class="sub">可能出現：${pool.map(a=>`${a.n} ${+(a.w/tw*100).toFixed(1)}%`).join('、')}</span><span class="sub">品質機率：${V6.TIER.map((t,j)=>`${tierN(j)} ${t.p}%`).join('、')}</span>`}
/* v22.8 裝備比較（純顯示）：暫時換上再算 stats()，算完還原，不存檔、不動任何狀態 */
/* v24.1 裝備資訊：可使用職業／部位／是否需要轉職（顯示用，不影響任何判定；來源 V6.JOBEQ＋MAINALT／OFFALT，與 canUseType 相同） */
function eqJobs6(k){if(!V6.EQ[k])return [];return V6.JOBEQ.filter(J=>/^[HBF]_/.test(k)?k.endsWith('_'+ARMK[J.armor]):(k==='NECK'||k==='RING')?true:(TYK[J.main]===k||(MAINALT[J.job]||[]).includes(k)||offTypes6(J).includes(k))).map(J=>J.job)}
/* 這個類型是不是「只有轉職後的職業」能用（巨斧、匕首、短杖、咒術書、戰錘） */
function eqAdvOnly6(k){const base=Object.keys(CLS).map(c=>CLS[c].n),js=eqJobs6(k);return js.length>0&&js.every(j=>!base.includes(j))}
function eqHand6(k){const e=V6.EQ[k];if(!e)return '';const sl=slotsOfType(k);if(!WPN.has(k)&&k!=='SHIELD')return SLOTS[sl[0]];
  const oj=V6.JOBEQ.filter(J=>offTypes6(J).includes(k)).map(J=>J.job).join('、');
  if(e.occ===2)return '主手（雙手武器，裝備後副手會被占用，不能再拿副手裝備）';
  if(sl.includes('main')&&sl.includes('off'))return `主手或副手（單手武器；副手限 ${oj||'無'}）`;
  if(sl[0]==='off')return `副手（限 ${oj||'無'}；主手是雙手武器時不能裝備）`;
  return '主手（單手武器，可搭配副手）'}
/* 職業可用裝備的一句話說明；jobKey 可用職業代碼（swordsman、assassin…）或職業名稱 */
function jobGearText6(jobKey){const n=(ADV[jobKey]&&ADV[jobKey].n)||(CLS[jobKey]&&CLS[jobKey].n)||jobKey,J=V6.JOBEQ.find(j=>j.job===n);if(!J)return '';
  const two=t=>V6.EQ[TYK[t]]&&V6.EQ[TYK[t]].occ===2?'（雙手）':'',ty=k=>V6.EQ[k].type,hasOff=!['空','占用'].includes(J.off);
  let w=hasOff&&J.off===J.main?`雙${J.main}（主手＋副手各一把）`:J.main+two(J.main)+(hasOff?'＋'+J.off:'');
  if((OFFALT[J.job]||[]).length)w+=`（可搭配${OFFALT[J.job].map(ty).join('、')}）`;
  for(const k of MAINALT[J.job]||[])w+=`，或${ty(k)}${V6.EQ[k].occ===2?'（雙手）':''}`;
  return `武器：${w}；防具：${J.armor}；飾品：項鍊、戒指`}
/* 裝備詳情的資訊區塊；mk=1 為交易所（別人的裝備）：多顯示稀有度／強化與「你現在能不能穿」 */
function eqInfo6(g,mk){try{const e=V6.EQ[g.k];if(!e)return '';const js=eqJobs6(g.k),advOnly=eqAdvOnly6(g.k),L=[];
  L.push(`可使用職業：${js.length>=V6.JOBEQ.length?'全部職業':js.join('、')||'無'}`);
  L.push(`需求等級：Lv.${g.lv}`);
  L.push(`部位／主副手：${eqHand6(g.k)}`);
  L.push(`是否需要轉職：${advOnly?`需完成轉職（${js.join('、')}專用）`:'不需要'}`);
  if(mk){L.push(`稀有度：${RAR[g.r]?RAR[g.r].n:'普通'}・強化 +${g.p||0}`);
    const why=[];if(!equipSlots(g).length){if(advOnly&&!S.adv)why.push('需完成轉職');why.push(eqWhy6(g,slotsOfType(g.k)[0]))}if(g.lv>S.lv)why.push(`需要 Lv.${g.lv}（目前 Lv.${S.lv}）`);
    L.push(`你現在能否穿戴：${why.length?'不能（'+why.filter((x,i,a)=>x&&a.indexOf(x)===i).join('；')+'）':'可以'}`);
    if(advOnly&&!S.adv)L.push('尚未轉職也可以購買，但完成轉職前不能穿戴。');
    L.push('綁定狀態：可交易（交易所的裝備都沒有綁定）')}
  else L.push(`綁定狀態：${g.bind?'已綁定（不可交易）':'可交易'}`);
  return `<div class="gsec"><b>裝備資訊</b>${L.map(x=>`<span class="subl">${x}</span>`).join('')}</div>`}catch(e){return ''}}
function eqWhy6(g,sl){const J=jobEq(),e=V6.EQ[g.k];if(!canUseType(g.k,sl)){return `${J.job||'目前職業'}不能使用「${e.type}」`}if(g.lv>S.lv)return `需要 Lv.${g.lv}（目前 Lv.${S.lv}）`;if(sl==='off'&&offBlocked()){return offTypes6(J).length?'主手是雙手武器，副手被占用（先換成單手武器）':'這個職業沒有副手欄'}return ''}
function eqDiff6(g,sl){const eq0=Object.assign({},S.eq),hp0=S.hp,mp0=S.mp;let a,b,p0,p1;try{a=stats();p0=power();if(sl==='main'&&V6.EQ[g.k].occ===2)S.eq.off=null;for(const s of SL6)if(S.eq[s]===g.u)S.eq[s]=null;S.eq[sl]=g.u;EFC=null;b=stats();p1=power()}catch(e){b=null}finally{S.eq=eq0;S.hp=hp0;S.mp=mp0;try{EFC=null}catch(e){}}
  if(!a||!b)return '';const N={HP:'HP',MP:'MP',ATK:'物攻',MAG:'魔攻',DEF:'物防',MRES:'魔抗',CRIT:'爆擊%',CD:'爆傷%',EVA:'迴避%',SPD:'速度',PEN:'物穿',MPEN:'魔穿',DOUBLE:'連擊%',BLOCK:'格擋%',SKILL:'技能傷害%',LS:'吸血%'};
  const rows=Object.keys(N).map(k=>[k,+(a[k]||0),+(b[k]||0)]).filter(x=>Math.abs(x[2]-x[1])>1e-9).map(([k,x,y])=>{const d=Math.round((y-x)*10)/10;return `<span>${N[k]}</span><span>${Math.round(x*10)/10} → ${Math.round(y*10)/10}</span><span class="${d>0?'up':'dn'}">${d>0?'+':''}${d}</span>`});
  const cur=gearBy(eq0[sl]),off=sl==='main'&&V6.EQ[g.k].occ===2&&gearBy(eq0.off);
  return `<div class="gsec"><b>換上後的變化（${SLOTS[sl]}${cur?`：取代 ${gearName(cur)}`:'：目前空著'}）</b>${off?`<span class="why">⚠ 這是雙手武器，副手的「${gearName(off)}」會被卸下（已算進下面的變化）</span>`:''}${rows.length?`<div class="cmp">${rows.join('')}<span>戰力</span><span>${p0} → ${p1}</span><span class="${p1>=p0?'up':'dn'}">${p1>=p0?'+':''}${p1-p0}</span></div><span class="sub">戰力只是參考：請看你的職業主要用的能力（物理職業看攻擊，法系看魔力）有沒有變強。</span>`:'<span class="sub">能力沒有變化。</span>'}</div>`}
Object.assign(MV,{
  gear(u){const g=gearBy(u);if(!g)return{t:'裝備',b:'<p class="empty">這件裝備已不存在</p>'};gfix(g);if(!V6.EQ[g.k])return{t:'未知裝備',b:'<p class="empty">未知裝備：無法辨識的裝備資料，已原樣保留，不會轉換成其他物品。</p>'};
    const sls=equipSlots(g),onSl=SL6.find(s=>S.eq[s]===g.u),cur=sls.length?gearBy(S.eq[sls[0]]):null,cmp=!onSl&&cur?gearPower(g)-gearPower(cur):null;
    const s=g.set?SETX[g.set]:null,sc=s?(setCount6()[g.set]||0):0;
    const eqBtns=onSl?`<button class="btn big" data-a="unequip" data-v="${onSl}">卸下</button>`:sls.map(sl=>`<button class="btn pri big" data-a="equip" data-v="${g.u}|${sl}" ${canEquip(g,sl)?'':'disabled'}>裝備到${SLOTS[sl]}</button>${canEquip(g,sl)?'':`<span class="why">✗ 不能裝備：${eqWhy6(g,sl)}</span>`}`).join('')||`<p class="why" style="text-align:center">✗ 不能裝備：${eqWhy6(g,slotsOfType(g.k)[0])}</p>`;
    let cmpH='';try{if(!onSl)cmpH=sls.filter(sl=>canEquip(g,sl)).map(sl=>eqDiff6(g,sl)).join('')}catch(e){}
    return{t:gearName(g),b:`<div class="row"><span class="ico c${g.r}">${gIco(g.id)}</span><div class="grow"><b class="c${g.r}" style="display:block">${gearName(g)}</b><span class="sub">${RAR[g.r].n}・${V6.EQ[g.k].type}・${sls.map(x=>SLOTS[x]).join('／')||SLOTS[slotsOfType(g.k)[0]]}・需求 Lv.${g.lv}・評分 ${gearPower(g)}${cmp!=null?`（${cmp>=0?'+':''}${cmp}）`:''}</span></div></div>
     <div class="gsec"><b>基礎${g.p?`（強化 +${g.p}）`:''}</b><div class="chips">${Object.entries(gearStat(g)).map(([k,v])=>`<span class="chip">${fmt(k,v)}</span>`).join('')}</div></div>
     ${eqInfo6(g)}
     <div class="gsec"><b>詞條</b>${affRows(g)}</div>${cmpH}
     ${(g.sock||[]).length?`<div class="gsec"><b>鑲嵌孔</b>${g.sock.map(gm=>`<span class="subl">◆ ${gm?ITEMS[gm].n+'：'+ITEMS[gm].d.replace('鑲嵌：',''):'空'}</span>`).join('')}</div>`:''}
     ${s?`<div class="gsec"><b>${styBadge6(g.set,1)} ${s.n}（已裝備 ${sc} 件）</b><span class="sub ${sc>=2?'son':''}">2 件：${s.s2}</span><span class="sub ${sc>=3?'son':''}">3 件：${s.s3}</span><span class="sub ${sc>=4?'son':''}">4 件：${s.s4}</span></div>`:''}
     ${g.my?`<div class="gsec"><b class="c5">${styBadge6(g.my,1)} 神話【${MYX[g.my].n}】</b><span class="sub">${MYX[g.my].when}：${MYX[g.my].fx}（${MYX[g.my].lim}）</span></div>`:''}
     ${!onSl&&cur?`<p class="sub">目前裝備：<b class="c${cur.r}">${gearName(cur)}</b>（評分 ${gearPower(cur)}）</p>`:''}
     <div class="row wrap">${eqBtns}</div>
     ${g.bind?`<p class="sub">◆ 已綁定（不可交易）${g.st?'・轉職入門裝備：出售 0 G、分解不會得到材料':''}</p>`:''}<div class="row wrap"><button class="btn grow" data-a="smithOpen" data-v="${g.u}">工坊</button><button class="btn grow" data-a="lock" data-v="${g.u}">${g.lock?'解鎖':'鎖定'}</button></div>
     ${onSl||g.lock?'':`<div class="row"><button class="btn grow" data-a="dis" data-v="${g.u}">${g.st?'分解（無材料）':`分解：${ITEMS[matId(zoneOf(g.lv),5)].n}×${DISST[g.r]}${g.r>=4?'、魔晶×1':''}`}</button><button class="btn grow" data-a="sellGear" data-v="${g.u}">出售 ${gearSell(g)} G</button></div>`}`}},
  smith(){const eqd=Object.values(S.eq);const gs=[...S.gear].sort((a,b)=>eqd.includes(b.u)-eqd.includes(a.u)||b.r-a.r||b.lv-a.lv);
    if(SMSEL&&!gearBy(SMSEL))SMSEL=null;if(!SMSEL&&gs[0])SMSEL=gs[0].u;const g=gearBy(SMSEL);const own=k=>S.items[k]||0,nm=k=>ITEMS[k]?ITEMS[k].n:k;
    const TB=[['enh','強化'],['reforge','重鑄'],['refine','精煉'],['sock','鑲嵌'],['craft','製作'],['bcraft','首領裝備'],['dis','分解'],['order','製作訂單'],...(typeof smX36==='function'&&rule246()?[['mx36','魔物飾品'],['bx36','裝備打造']]:[])];if(!TB.some(t=>t[0]===SMTAB))SMTAB='enh';/* v24.1 強化繼承已移除：舊介面狀態停在已移除的分頁時回到強化 */
    const list=(act,filter)=>`<div class="list g6pick">${gs.filter(filter||(()=>true)).map(x=>`<button class="item ${x.u===SMSEL?'on':''}" data-a="${act}" data-v="${x.u}"><span class="ico c${x.r}">${gIco(x.id)}</span><span class="grow"><b class="c${x.r}">${gearName(x)}</b><span class="sub">${RAR[x.r].n}・Lv.${x.lv}${eqd.includes(x.u)?'・裝備中':''}</span></span></button>`).join('')||'<p class="empty">沒有裝備</p>'}</div>`;
    const FT={reforge:x=>(x.af||[]).length,refine:x=>(x.af||[]).length,sock:x=>(x.sock||[]).length};if(FT[SMTAB]&&!(g&&FT[SMTAB](g))){const f=gs.find(FT[SMTAB]);if(f){SMSEL=f.u;return MV.smith()}}
    let b='';
    if(SMTAB==='enh'){b=g?`<div class="gsec"><b class="c${g.r}">${gearName(g)}</b>${g.p>=15?'<span class="sub">已達強化上限 +15</span>':`<span class="sub">+${g.p} → +${g.p+1}：基礎 ×${ENHM(g.p)} → ×${ENHM(g.p+1)}、成功率 ${enhRate(g)}%，失敗不降級</span><span class="sub">${enhCost(g)} G、${nm(enhMat(g))}×${enhStone(g)}（持有 ${S.gold} G、${own(enhMat(g))} 個）${smLack6(enhCost(g),own(enhMat(g)),enhStone(g))}</span>`}<button class="btn pri big" data-a="enh" data-v="${g.u}" ${canEnh(g)?'':'disabled'}>強化</button></div>`:'';b+=list('smSel')}
    else if(SMTAB==='reforge'||SMTAB==='refine'){const c=g?(SMTAB==='reforge'?reforgeCost(g):refineCost(g)):null;if(g&&g.rf!=null)SMAF=g.rf;
      b=g?`<div class="gsec"><b class="c${g.r}">${gearName(g)}</b>${(g.af||[]).length?`<span class="sub">${SMTAB==='reforge'?'選一個詞條重新抽（每件只能固定一個位置，選了就不能換）':'把選定詞條提高到同品質的上限'}</span>${(g.af||[]).map((x,i)=>`<button class="item ${SMAF===i?'on':''}" data-a="smAf" data-v="${i}" ${SMTAB==='reforge'&&g.rf!=null&&g.rf!==i?'disabled':''}><span class="grow">${affText(x)}<span class="g6t t${V6.TIER.length-x.t}">${tierN(x.t)}</span></span></button>`).join('')}
        ${smPrev6(g,SMTAB,SMAF)}<span class="sub">${c.g} G、${nm(c.id)}×${c.m}（持有 ${S.gold} G、${own(c.id)} 個）${smLack6(c.g,own(c.id),c.m)}</span><button class="btn pri big" data-a="${SMTAB}" data-v="${g.u}" ${S.gold>=c.g&&own(c.id)>=c.m?'':'disabled'}>${SMTAB==='reforge'?'重鑄':'精煉'}</button>`:'<span class="sub">這件沒有詞條</span>'}</div>`:'';b+=list('smSel',x=>(x.af||[]).length)}
    else if(SMTAB==='sock'){const gc=gemCost();b=g?`<div class="gsec"><b class="c${g.r}">${gearName(g)}</b>${(g.sock||[]).length?g.sock.map((gm,i)=>`<div class="row"><span class="grow">孔 ${i+1}：${gm?ITEMS[gm].n+'（'+ITEMS[gm].d.replace('鑲嵌：','')+'）':'空'}</span>${gm?`<button class="btn sm" data-a="sockOut" data-v="${g.u}|${i}">拆除 ${Math.round(gBase(g)*.2)} G</button>`:''}</div>`).join(''):'<span class="sub">稀有 1 孔、傳說以上 2 孔</span>'}</div>`:'';
      b+=`<div class="gsec"><b>寶石</b>${V6.GEM.map(x=>`<div class="row"><span class="grow">${x.n}　<small class="sub">${x.fx}　持有 ${own(x.id)}</small></span>${g&&(g.sock||[]).includes(null)&&!(g.sock||[]).includes(x.id)&&own(x.id)?`<button class="btn sm pri" data-a="sockIn" data-v="${g.u}|${x.id}">鑲上</button>`:''}<button class="btn sm" data-a="gemMake" data-v="${x.id}|${gc.z}" ${own(gc.cr)>=3&&own(gc.ore)>=2?'':'disabled'}>製作</button></div>`).join('')}<span class="sub">製作一顆需要魔晶×3、礦石×2。寶石效果不分區域，選一個已解鎖區域的素材來做：</span><div class="fchips">${gemZones6().map(z=>`<button class="${gc.z===z?'on':''}" data-a="smGz" data-v="${z}">${zoneN6(z)}（魔晶 ${own(matId(z,3))}・礦石 ${own(matId(z,1))}）</button>`).join('')}</div>${needRow6(gc.cr,3,gc.z)}${needRow6(gc.ore,2,gc.z)}</div>`+list('smSel',x=>(x.sock||[]).length)}
    else if(SMTAB==='craft'){const ks=craftKs6();if(!ks.includes(SMCK))SMCK=ks[0];const lo=eqMin6(SMCK),hi=Math.min(100,S.lv),can=hi>=lo,L=craftLv6(SMCK),c=craftCost(SMCK,L),z=zoneOf(L);
      const lb=(t,v)=>{v=gTier6(Math.max(lo,Math.min(hi,v)));if(v<lo)v=gTierUp6(lo);return `<button class="btn sm" data-a="smCl" data-v="${v}" ${can&&v!==L?'':'disabled'}>${t}</button>`};
      b=`<div class="gsec"><b>製作 Lv.${L} 裝備</b><span class="sub">品質照一般魔物掉落的機率抽。可以選擇較低的裝備等級，用手上已有的素材製作。</span><div class="fchips">${ks.map(k=>`<button class="${SMCK===k?'on':''}" data-a="smCk" data-v="${k}">${tplName(k,craftLv6(k))}</button>`).join('')}</div>
        ${can?`<div class="row"><span class="grow">裝備等級 <b>Lv.${L}</b>　<small class="sub">可選 Lv.${gTierUp6(lo)}～${gTier6(hi)}（每 5 級一階）・素材區域：${zoneN6(z)}</small></span></div><div class="row">${lb('最低',lo)}${z>0&&z*10>=lo?lb('上一區素材',z*10):''}${lb('−10',L-10)}${lb('−5',L-5)}${lb('＋5',L+5)}${lb('＋10',L+10)}${lb('目前等級',hi)}</div>
        <span class="sub">成品：<b>${tplName(SMCK,L)}</b>（Lv.${L}）</span>${needRow6(c.ore,4,z)}${needRow6(c.beast,2,z)}<span class="sub">金幣：需要 ${c.g} G・持有 ${S.gold} G${S.gold<c.g?`・<b style="color:#e8794a">缺少 ${c.g-S.gold} G</b>`:''}</span>`:`<span class="sub">這類裝備 Lv.${lo} 起才能製作（目前 Lv.${S.lv}）</span>`}<span class="sub">品質機率：${craftOdds6()}</span><button class="btn pri big" data-a="craft6" data-v="${SMCK}|${L}" ${can&&own(c.ore)>=4&&own(c.beast)>=2&&S.gold>=c.g?'':'disabled'}>製作</button></div>`}
    else if(SMTAB==='bcraft'){const ks=craftKs6();if(!ks.includes(SMCK))SMCK=ks[0];const L=bcLv6(SMCK),ok=bcOk6(SMCK,L),c=bcCost6(SMCK,L),z=c.z,zs=bcZones6(),zlo=gTierUp6(Math.max(z*10+1,eqMin6(SMCK))),zhi=gTier6(Math.min(z*10+10,S.lv,100));
      const lb=(t,v)=>{v=gTier6(Math.max(zlo,Math.min(zhi,v)));return `<button class="btn sm" data-a="smBl" data-v="${v}" ${ok?'':'disabled'}>${t}</button>`};
      const zl=zz=>gTier6(Math.max(eqMin6(SMCK),Math.min(zz*10+10,S.lv,100)));
      b=`<div class="gsec"><b>首領裝備製作</b><span class="sub">用同一區的首領印記製作裝備：品質至少稀有，強化 +0，可以交易。品質是抽的，不保證傳說或神話。</span><div class="fchips">${ks.map(k=>`<button class="${SMCK===k?'on':''}" data-a="smCk" data-v="${k}">${tplName(k,bcLv6(k))}</button>`).join('')}</div>
        <div class="fchips">${zs.map(zz=>`<button class="${zz===z?'on':''}" data-a="smBl" data-v="${zl(zz)}" ${bcOk6(SMCK,zl(zz))?'':'disabled'}>${zoneN6(zz)}<small>　印記 ${S.items[matId(zz,6)]||0}</small></button>`).join('')}</div>
        ${ok?`<div class="row"><span class="grow">裝備等級 <b>Lv.${L}</b>　<small class="sub">${zoneN6(z)}可選 Lv.${zlo}～${zhi}</small></span></div><div class="row">${lb('該區最低',zlo)}${lb('−5',L-5)}${lb('＋5',L+5)}${lb('該區最高',zhi)}</div>
        <span class="sub">成品：<b>${tplName(SMCK,L)}</b>（Lv.${L}）</span>${bcRow6(c.mark,BCN6.mark,zoneN6(z)+'的首領、強敵')}${bcRow6(c.ore,BCN6.ore,zoneN6(z)+'的採集點')}${bcRow6(c.beast,BCN6.beast,zoneN6(z)+'的魔物')}<span class="sub">金幣：需要 ${c.g} G・持有 ${S.gold} G${S.gold<c.g?`・<b style="color:#e8794a">缺少 ${c.g-S.gold} G</b>`:''}</span>`:`<span class="sub">${S.lv<eqMin6(SMCK)?`這類裝備 Lv.${eqMin6(SMCK)} 起才能製作（目前 Lv.${S.lv}）`:`${zoneN6(z)}還沒開放，或這類裝備在這一區不能製作`}</span>`}<span class="sub">品質機率：${bcOdds6()}</span>${S.gear.length>=100?'<span class="sub"><b style="color:#e8794a">背包已滿</b></span>':''}<button class="btn pri big" data-a="bcraft6" data-v="${SMCK}|${L}" ${ok&&own(c.mark)>=BCN6.mark&&own(c.ore)>=BCN6.ore&&own(c.beast)>=BCN6.beast&&S.gold>=c.g&&S.gear.length<100?'':'disabled'}>製作首領裝備</button></div>`}
    else if(SMTAB==='mx36'||SMTAB==='bx36'){b=smX36(SMTAB)}
    else if(SMTAB==='order'){b=typeof vOrders8==='function'?vOrders8():''}
    else{b=`<div class="gsec"><b>分解</b><span class="sub">普通到神話分別得到 1／2／3／5／8／12 個同區強化石，傳說以上多 1 個魔晶。鑲著的寶石會退回。</span><div class="row"><button class="btn grow" data-a="disAll">分解所有普通、精良</button><button class="btn sm${S.bulkAll?' pri':''}" data-a="bulkAll">${S.bulkAll?'☑':'☐'} 含他職裝備</button></div></div>`+`<div class="list g6pick">${gs.filter(x=>!eqd.includes(x.u)&&!x.lock).map(x=>`<button class="item" data-a="disSel" data-v="${x.u}"><span class="ico c${x.r}">${gIco(x.id)}</span><span class="grow"><b class="c${x.r}">${gearName(x)}</b><span class="sub">${RAR[x.r].n}・Lv.${x.lv}　分解得到 ${disPrev6(x)}</span></span></button>`).join('')||'<p class="empty">沒有可分解的裝備（鎖定與穿戴中不會列出）</p>'}</div><p class="sub">點兩下確認分解。</p>`}
    const TG=[['加工',['enh','reforge','refine']],['寶石',['sock']],['製作・分解',['craft','bcraft','dis']],...(TB.some(t=>t[0]==='mx36')?[['魔物素材',['mx36','bx36']]]:[]),['委託',['order']]],TN=Object.fromEntries(TB);
    return{t:'工坊',b:npcSay('npc_bald','巴爾德','要做什麼？')+`<div class="npcgrp">${TG.map(([h,ks])=>`<div class="npcg"><small>${h}</small><div class="sm6tabs">${ks.map(k=>`<button class="${SMTAB===k?'on':''}" data-a="smTab" data-v="${k}">${TN[k]}</button>`).join('')}</div></div>`).join('')}</div>`+b+`<p class="sub">持有 ${S.gold} G</p>`}},
  shop(){const z=zoneOf(S.lv),own=k=>S.items[k]||0;
    const its=[];for(let i=0;i<=z;i++)for(let k=1;k<=4;k++){const id=consId(i,k);if(ITEMS[id]&&(i===z||i===z-1))its.push(id)}
    const J=jobEq(),ks=[TYK[J.main],...(['空','占用'].includes(J.off)?[]:[TYK[J.off]]),...((typeof MAINALT!=='undefined'&&MAINALT[J.job])||[]),...((typeof OFFALT!=='undefined'&&OFFALT[J.job])||[]),'H_'+ARMK[J.armor],'B_'+ARMK[J.armor],'F_'+ARMK[J.armor],'NECK','RING'].filter((v,i,a)=>a.indexOf(v)===i);
    const gl=ks.map(k=>{const id=tplId(k,S.lv),p=Math.round(basePrice(S.lv)*slotPm(k));const st=V6.EQ[k].st,stt=Object.keys(st).map(x=>fmt(x,st[x][S.lv-1])).join('　');return `<div class="item"><span class="ico c0">${gIco(id)}</span><span class="grow"><b>${tplName(k,S.lv)}</b><span class="sub">Lv.${S.lv}・${stt}</span></span><button class="btn sm pri" data-a="buyGear" data-v="${id}" ${S.gold>=p?'':'disabled'}>${p} G</button></div>`}).join('');
    return{t:'道具商店',b:npcSay('npc_miko','蜜可','歡迎光臨！')+`<h3>消耗品</h3><div class="list">${its.map(k=>`<div class="item"><span class="ico c0">${icon('item_'+k,ic('potion'))}</span><span class="grow"><b>${ITEMS[k].n}</b><span class="sub">${ITEMS[k].d}・持有 ${own(k)}</span></span><button class="btn sm pri" data-a="buyItem" data-v="${k}" ${S.gold>=ITEMS[k].price?'':'disabled'}>${ITEMS[k].price} G</button></div>`).join('')}</div><h3>裝備（普通）</h3><div class="list">${gl}</div><p class="sub">持有 ${S.gold} G　藥品戰鬥中共用冷卻，使用會用掉這次行動。</p>`}}
});
function eqSet(g,sl){if(!canEquip(g,sl))return false;if(sl==='main'&&V6.EQ[g.k].occ===2)S.eq.off=null;for(const s of SL6)if(S.eq[s]===g.u)S.eq[s]=null;S.eq[sl]=g.u;clamp();return true}
Object.assign(ACT,{
  equip(v){const [u,sl0]=String(v).split('|'),g=gearBy(+u);if(!g)return;const sl=sl0||equipSlots(g).find(s=>canEquip(g,s));if(!sl||!eqSet(g,sl)){toast(g.lv>S.lv?`需要 Lv.${g.lv}`:sl==='off'&&canUseType(g.k,'off')&&offBlocked()?'雙手武器不能搭配副手':'目前無法裝備');return}toast(`裝備了 ${gearName(g)}`);save();closeM();render()},
  dropEq(u,el){const g=gearBy(+u);if(!g||!dropUp(g))return;const sl=equipSlots(g).find(s=>canEquip(g,s));if(!sl||!eqSet(g,sl))return;try{const b=el&&el.closest?el:document.querySelector('.drop [data-a="dropEq"][data-v="'+g.u+'"]');if(b){const d=b.closest('.drop');if(d)d.classList.add('done');b.remove()}}catch(e){}save();   /* 線上重播時沒有按鈕元素：改從畫面找到那顆按鈕移除，避免還能再按 */toast(`換上 ${gearName(g)}`)},
  unequip(sl){if(!SL6.includes(sl))return;S.eq[sl]=null;clamp();save();closeM();render()},
  gboxTake(){let n=0;while((S.gbox||[]).length&&S.gear.length<100){S.gear.push(S.gbox.shift());n++}toast(n?`領取 ${n} 件`:'背包已滿');save();render()},
  bulkAll(){S.bulkAll=!S.bulkAll;toast(S.bulkAll?'一鍵出售／分解：包含其他職業裝備':'一鍵出售／分解：保護其他職業裝備');save();if(MODAL)drawModal();else render()},
  sellAll(v){const mx=+v||1,eqd=Object.values(S.eq),L=S.gear.filter(g=>g.r<=mx&&!g.lock&&!eqd.includes(g.u)&&!g.set&&!g.st&&bulkOk6(g));if(!L.length){toast('沒有可賣的裝備');return}const sum=L.reduce((a,g)=>a+gearSell(g),0);if(!confirm(`賣出 ${L.length} 件，得到 ${sum} G？`))return;const ids=new Set(L.map(g=>g.u));S.gear=S.gear.filter(g=>!ids.has(g.u));S.gold+=sum;toast(`賣出 ${L.length} 件，+${sum} G`);save();render()},
  sellGear(u){const g=gearBy(+u);if(!g||g.lock||Object.values(S.eq).includes(g.u))return;const p=gearSell(g);S.gold+=p;S.gear=S.gear.filter(x=>x.u!==g.u);toast(g.st?'已丟棄入門裝備（0 G）':`出售獲得 ${p} G`);save();closeM();render()},
  buyGear(id){const t=tplOf(id);if(!t||!eqGenOk6(t.k,t.lv))return;/* v24.4：只賣已解鎖區域、目前職業可用類型、等級＝min(角色等級, 該區上限) 的普通裝備（規則在 npc8.js shopGearOk8） */if(typeof shopGearOk8!=='function'||!shopGearOk8(t.k,t.lv)){toast('商店沒有賣這件裝備');return}const p=Math.round(basePrice(t.lv)*slotPm(t.k));if(S.gold<p)return;if(S.gear.length>=100){toast('背包已滿');return}S.gold-=p;const g=genGear(t.k,t.lv,0);bagAdd(g);toast(`買了 ${gearName(g)}`);save();render()},
  enh(u){const g=gearBy(+u);if(!canEnh(g)||document.querySelector('.enhfx'))return;S.gold-=enhCost(g);addItem(enhMat(g),-enhStone(g));try{track('enh')}catch(e){}
    const rate=enhRate(g),p0=g.p,ok=Math.random()*100<rate;let msg,cls;if(ok){g.p++;cls='ok';msg=`成功！+${p0} → +${g.p}`;if(g.p>=10)sys(`${S.name} 將【${tplName(g.k,g.lv)}】強化到 +${g.p}！`)}else{cls='ng';msg='失敗……強化等級沒有變'}clamp();save();enhFx(g,p0,rate,cls,msg)},
  smithOpen(v){SMSEL=+v;MODAL={k:'smith'};drawModal()},
  smTab(v){SMTAB=v;SMAF=0;drawModal()},smSel(v){SMSEL=+v;SMAF=0;drawModal()},smAf(v){SMAF=+v;drawModal()},smCk(v){SMCK=v;drawModal()},smCl(v){const n=Math.round(+v);SMCL=isFinite(n)?n:null;drawModal()},smGz(v){const n=Math.round(+v);SMGZ=isFinite(n)?n:null;drawModal()},smBl(v){const n=Math.round(+v);SMBL=isFinite(n)?n:null;drawModal()},
  reforge(u){const g=gearBy(+u);if(!g||!(g.af||[]).length)return;const i=g.rf!=null?g.rf:Math.min(SMAF,g.af.length-1),c=reforgeCost(g);if(S.gold<c.g||(S.items[c.id]||0)<c.m)return;S.gold-=c.g;addItem(c.id,-c.m);g.rf=i;
    const exG=new Set(g.af.filter((x,j)=>j!==i).map(x=>AFF6[x.id].g)),a=pickAff(g.k,exG),t=rollTier();g.af[i]={id:a.id,t,v:affVal(a,t,g.lv)};try{SFX.buff()}catch(e){}toast(`重鑄：${affText(g.af[i])}`);clamp();save();drawModal()},
  refine(u){const g=gearBy(+u);if(!g||!(g.af||[]).length)return;const i=Math.min(SMAF,g.af.length-1),c=refineCost(g),x=g.af[i];if(S.gold<c.g||(S.items[c.id]||0)<c.m)return;const top=affVal(AFF6[x.id],x.t,g.lv,true);if(x.v>=top){toast('已經是這個品質的上限');return}S.gold-=c.g;addItem(c.id,-c.m);x.v=top;toast(`精煉：${affText(x)}`);clamp();save();drawModal()},
  sockIn(v){const [u,gm]=String(v).split('|'),g=gearBy(+u);if(!g||!(S.items[gm]>0)||!ITEMS[gm]||!ITEMS[gm].gem6)return;const i=(g.sock||[]).indexOf(null);if(i<0||g.sock.includes(gm))return;g.sock[i]=gm;addItem(gm,-1);toast(`鑲上 ${ITEMS[gm].n}`);clamp();save();drawModal()},
  sockOut(v){const [u,i]=String(v).split('|'),g=gearBy(+u);if(!g||!g.sock[+i])return;const c=Math.round(gBase(g)*.2);if(S.gold<c){toast(`需要 ${c} G`);return}S.gold-=c;addItem(g.sock[+i],1);g.sock[+i]=null;clamp();save();drawModal()},
  gemMake(v){const pp=String(v).split('|'),id=pp[0],z=pp.length>1?(/^\d$/.test(pp[1])?+pp[1]:-1):gemZone6();if(!V6.GEM.some(x=>x.id===id)||!ITEMS[id]||!gemZones6().includes(z))return;const c=gemCost(z);if((S.items[c.cr]||0)<3||(S.items[c.ore]||0)<2)return;addItem(c.cr,-3);addItem(c.ore,-2);addItem(id,1);toast(`做好了 ${ITEMS[id].n}`);save();drawModal()},
  craft6(v){const pp=v==null?[]:String(v).split('|'),k=pp[0]||SMCK,L=pp.length>1?(/^\d{1,3}$/.test(pp[1])?+pp[1]:-1):craftLv6(k);if(!craftKs6().includes(k))return;if(S.lv<eqMin6(k)){toast(`這類裝備 Lv.${eqMin6(k)} 起才能製作`);return}if(!craftLvOk6(k,L))return;const c=craftCost(k,L);if((S.items[c.ore]||0)<4||(S.items[c.beast]||0)<2||S.gold<c.g)return;if(S.gear.length>=100){toast('背包已滿');return}addItem(c.ore,-4);addItem(c.beast,-2);S.gold-=c.g;const row=(V6.DROP[3]||V6.DROP[0]).r.slice(),tw=row.reduce((a,b)=>a+b,0);let x=Math.random()*tw,r=0;for(let i=0;i<6;i++){x-=row[i];if(x<0){r=i;break}}const g=genGear(k,L,r);bagAdd(g);toast(`做出了${RAR[r].n}【${gearName(g)}】`);try{track('craft')}catch(e){}save();drawModal()},
  /* v24.4 首領裝備製作（v="類型|等級"，兩段都必填）：先全部檢查、再扣資源；失敗不扣任何東西。套裝規則與區域首領掉落相同（防具、飾品 20% 帶該區套裝） */
  bcraft6(v){const pp=typeof v==='string'?v.split('|'):[];if(pp.length!==2)return;const k=pp[0],L=/^[1-9]\d{0,2}$/.test(pp[1])?+pp[1]:-1;if(!bcOk6(k,L))return;const c=bcCost6(k,L);
    if((S.items[c.mark]||0)<BCN6.mark||(S.items[c.ore]||0)<BCN6.ore||(S.items[c.beast]||0)<BCN6.beast||S.gold<c.g)return;if(S.gear.length>=100){toast('背包已滿');return}
    addItem(c.mark,-BCN6.mark);addItem(c.ore,-BCN6.ore);addItem(c.beast,-BCN6.beast);S.gold-=c.g;const tw=BCW6.reduce((a,b)=>a+b,0);let x=Math.random()*tw,r=2;for(let i=0;i<6;i++){x-=BCW6[i];if(x<0){r=i;break}}if(r<2)r=2;
    const g=genGear(k,L,r);if(slotsOfType(k).some(s=>SETSL.has(s))&&Math.random()<.2)g.set=pick(zoneSets(c.z));g.craft8=1;bagAdd(g);toast(`做出了${RAR[r].n}【${gearName(g)}】`);try{track('craft')}catch(e){}save();drawModal()},
  disSel(u){if(!confirmTap('dis'+u))return;ACT.dis(u)},
  lock(u){const g=gearBy(+u);if(!g)return;g.lock=!g.lock;save();if(MODAL)drawModal();else render()},
  dis(u){const g=gearBy(+u);if(!g||g.lock||Object.values(S.eq).includes(g.u))return;const [st,cr,z]=dismantle(g);toast(g.st?'已分解入門裝備（沒有材料）':`分解得到 ${ITEMS[matId(z,5)].n}×${st}${cr?'、魔晶×1':''}`);save();if(MODAL&&MODAL.k==='smith')drawModal();else{closeM();render()}},
  disAll(){const eqd=Object.values(S.eq),L=S.gear.filter(g=>g.r<=1&&!g.lock&&!eqd.includes(g.u)&&!g.st&&bulkOk6(g));if(!L.length){toast('沒有可分解的普通、精良裝備');return}let n=0;L.forEach(g=>{n+=dismantle(g)[0]});toast(`分解 ${L.length} 件，強化石×${n}`);save();if(MODAL)drawModal();else render()},
  useItem(k){if(RUN&&B)return;const it=ITEMS[k];if(it&&it.use&&it.use.v6){if(useItem6(k,false)){save();render()}return}const s=stats();if(it.use.hp&&S.hp>=s.HP||it.use.mp&&S.mp>=s.MP){toast('已經是滿的');return}addItem(k,-1);if(it.use.hp)S.hp=Math.min(s.HP,S.hp+it.use.hp);if(it.use.mp)S.mp=Math.min(s.MP,S.mp+it.use.mp);save();render()},
  bagSlot(v){BAGTAB='gear';BAGF=BAGSL.hasOwnProperty(v)?v:'all';ACT.tab('bag')}
});
/* 新角色：Lv.1 普通適用裝備＋草原生命藥×3 */
const _newGame6=newGame;
newGame=function(name,cls,sex){_newGame6(name,cls,sex);S.gear=[];S.eq={main:null,off:null,head:null,body:null,feet:null,neck:null,ring:null};S.gbox=[];S.pity={};
  delete S.items.pot;delete S.items.eth;S.items[consId(0,1)]=3;
  const J=jobEq(),ks=[['main',TYK[J.main]],['body','B_'+ARMK[J.armor]],['feet','F_'+ARMK[J.armor]]];if(!['空','占用'].includes(J.off))ks.push(['off',TYK[J.off]]);
  for(const [sl,k] of ks){const g=bagAdd(genGear(k,1,0));S.eq[sl]=g.u}const s=stats();S.hp=s.HP;S.mp=s.MP;save()};
/* 星象台：每區首領掉的套裝 */
MV.altar=function(){const rows=AREAS.map((A,i)=>{const lock=i>=S.main.ch+1&&!S.main.done;let tr='';try{const t=BTRAIT[weekTrait(A.boss)];if(t)tr=`<span class="subl" style="color:#c2410c">⚠ 本週霧淵首領特性【${t.n}】${t.d}</span>`}catch(e){}
  const z=Math.min(9,i),ss=zoneSets(z).map(id=>styBadge6(id)+SETX[id].n+'（'+(styOf6(id)||{n:''}).n+'）').join('、');return `<div class="gsec"><b>${A.n}　<small class="sub">Lv.${A.lv}</small></b>${lock?'<span class="sub">星象尚未顯現……推進主線後再來。</span>':`${tr}<span class="subl">◆ 首領裝備可能帶套裝：${ss}</span>`}</div>`}).join('');
  const ft=fortune(),FI=FORT[ft&&ft.k];
  return{t:'星象台',b:npcSay('npc_oracle','占星師',FI?`今天的星象是【${FI.n}】。${FI.say}`:'星辰不賣裝備，只告訴你去哪裡找。……要看看今天的星象嗎？')+`<div class="gsec"><b>今日星象</b>${FI?`<span class="subl">✦ ${FI.n}：${FI.d}（今天有效）</span>`:ft?'<span class="sub">本日占卜已使用；舊星象已停用，明日可再次占卜。</span>':`<span class="sub">每天免費占卜一次，抽一個整天有效的祝福。</span><button class="btn pri" data-a="fortune">占卜今天的星象</button>`}</div>`+rows}};

/* 舊獎勵的強化石、星塵：換成目前所在區的強化石／魔晶 */
const _addItem6=addItem;
/* v21.1 合法道具查詢：V7 能用的消耗品只有企劃表的 IT 系列（ITEMS[k].v6）。
   舊版道具 ID（pot、pot2、pot3 治療藥水；eth、eth2 魔力藥水）一律換算成目前等級區域的生命藥／魔力藥，所有地方都用這組函式 */
const CONSK={hp:'恢復最大HP',mp:'恢復最大MP',clean:'清除負面狀態數',shield:'護盾占最大HP'};
const POTOLD={pot:'hp',pot2:'hp',pot3:'hp',eth:'mp',eth2:'mp'};
function potList(kind){const fx=CONSK[kind];if(!S||!fx)return [];return Object.keys(S.items||{}).filter(k=>S.items[k]>0&&ITEMS[k]&&ITEMS[k].v6&&ITEMS[k].use&&ITEMS[k].use.v6===fx)}
function potCount(kind){return potList(kind).reduce((a,k)=>a+S.items[k],0)}
function potBest(kind){return potList(kind).sort((a,b)=>(ITEMS[b].use.v||0)-(ITEMS[a].use.v||0))[0]||null}
/* v24.5：新藥品與補給依已解鎖區域，角色等級不代表區域進度。 */
function potShop(kind){const zs=S?gemZones6():[0],z=typeof AUTH!=='undefined'&&AUTH.historical?zoneOf(S?S.lv:1):zs.length?zs[zs.length-1]:0;return consId(z,{hp:1,mp:2,clean:3,shield:4}[kind]||1)}
function itemCount(id){return POTOLD[id]?potCount(POTOLD[id]):((S&&S.items[id])||0)}
addItem=function(id,n){if(id==='stone'&&S)id=matId(zoneOf(S.lv),5);else if(id==='dust'&&S&&n>0){id=matId(zoneOf(S.lv),3);n=Math.max(1,Math.ceil(n/10))}
  else if(POTOLD[id]&&S){const kind=POTOLD[id];if(n>0)id=potShop(kind);else{let left=-n;for(const k of potList(kind).sort((a,b)=>(ITEMS[a].use.v||0)-(ITEMS[b].use.v||0))){const t=Math.min(left,S.items[k]);_addItem6(k,-t);left-=t;if(!left)break}return}}
  return _addItem6(id,n)};
/* 舊存檔裡的舊版藥水換成新版 */
function migratePots6(){if(!S||!S.items)return;for(const k of Object.keys(POTOLD)){const n=S.items[k]||0;if(n>0){delete S.items[k];_addItem6(consId(zoneOf(S.lv),{hp:1,mp:2}[POTOLD[k]]),n)}else delete S.items[k]}}
{const _ld=load;load=function(){const r=_ld.apply(this,arguments);try{migratePots6()}catch(e){}return r}}
/* ---------- 戰鬥掛鉤（給戰鬥程式呼叫）：神話效果與套裝 4 件效果 ----------
   gearDmgMul6(o)：o={wsk:武器技能累計次數, mag:是否魔法, hpPct:自己HP比例, foeHpPct, foe:{burn,slow,poison,debuff}}，回傳傷害倍率
   gearFatal6()：受到致命傷時呼叫，回傳 true 表示保留 1 HP（神話「不屈」每場一次）
   gearLowHp6()：HP 跌破 30% 時呼叫，回傳護盾量（重甲／熔岩套裝 4 件，每場一次）
   其他觸發型效果（連擊加速、耗魔回復、治療護盾、疾風／法師／雷擊／暗殺／治療套裝 4 件）看 stats().MYTH 與 stats().SETFX 的 ID 由戰鬥程式實作 */
function gearDmgMul6(o){o=o||{};const s=stats(),M=s.MYTH,F=s.SETFX,f=o.foe||{};let m=1;
  if(M.includes('MY01')&&o.my1)m*=1.12;
  if(M.includes('MY04')&&o.hpPct<.3)m*=1.1;
  if(M.includes('MY06')&&o.foeHpPct<.25)m*=1.1;
  if(M.includes('MY08')&&o.mag&&f.debuff)m*=1.08;
  if((F.includes('SET01')||F.includes('SET14'))&&f.burn)m*=1.08;
  if((F.includes('SET02')||F.includes('SET19'))&&f.slow)m*=1.08;
  if((F.includes('SET06')||F.includes('SET18'))&&f.poison)m*=1.08;
  if((F.includes('SET10')||F.includes('SET16'))&&o.hpPct<.3)m*=1.08;
  return m}
/* v21.5：迴避觸發的套裝 4 件效果（原本規格有、程式未實作）：疾風／生命 迴避後行動條 +10（冷卻 2 次自身行動）；暗殺／獵人 迴避後下次攻擊增傷 8%（不疊加） */
function gearEvade6(){if(!B||!B.p6)return;const F=stats().SETFX||[],P=B.p6,now=acOf('p');
  if((F.includes('SET03')||F.includes('SET20'))&&B.rt&&!(P.set3cd>now)){P.set3cd=now+2+1;B.rt.pgB=(B.rt.pgB||0)+10}
  if((F.includes('SET08')||F.includes('SET11'))&&!P.nx.some(n=>n.set8))P.nx.push({sk:null,v:8,pen:0,set8:1})}
function gearFatal6(){if(!B||B.my5)return false;if(!stats().MYTH.includes('MY05'))return false;B.my5=1;return true}
/* v23.0：其餘觸發型神話／套裝 4 件（數值與限制照 V6.MYTH／V6.SET 的文字）。計數放在 B／B.p6，隨戰鬥重置；冷卻只用玩家行動次數 acOf('p')，不用時間與亂數 */
const gearP6=()=>B&&B.p6?B.p6:null;
/* 每次施放呼叫一次（蓄力技只在放出時）：MY01 以「造成傷害的技能施放次數」計，第三次那一整次施放 B.my1=1（多目標、多段、連擊都只算這一次） */
function gearCast6(dmg){if(!B)return;B.my1=0;if(dmg){B.wsk6=(B.wsk6||0)+1;if(B.wsk6%3===0)B.my1=1}}
function gearCastEnd6(){if(B)B.my1=0}
/* 連擊命中：MY02 下一次行動時間×0.95（冷卻 2 次自身行動，不疊加）；雷擊／魔盾 4 件 下次傷害+8% */
function gearCombo6(){const P=gearP6();if(!P)return;const s=stats(),M=s.MYTH||[],F=s.SETFX||[],now=acOf('p');
  if(M.includes('MY02')&&!(P.my2cd>now)){P.my2cd=now+2+1;P.my2=now+1}
  if((F.includes('SET07')||F.includes('SET15'))&&!P.nx.some(n=>n.set7))P.nx.push({sk:null,v:8,pen:0,set7:1})}
/* 技能扣 MP：MY03 累計消耗 100MP 恢復 10MP（每次行動最多一次） */
function gearMp6(c){const P=gearP6();if(!P||!(c>0))return;if(!(stats().MYTH||[]).includes('MY03'))return;
  P.my3=(P.my3||0)+c;if(P.my3>=100){P.my3-=100;S.mp=Math.min(rtS6().MP,S.mp+10)}}
/* 有效治療：MY07 累計達自身 HP 20% 獲得自身 HP 5% 護盾（冷卻 4 次自身行動，持續 2 次行動）；治療／勇士 4 件 下次傷害+8% */
function gearHeal6(real){const P=gearP6();if(!P||!(real>0))return;const s=stats(),M=s.MYTH||[],F=s.SETFX||[],now=acOf('p');
  if(M.includes('MY07')){const hp=rtS6().HP;P.my7=(P.my7||0)+real;if(P.my7>=hp*.2&&!(P.my7cd>now)){P.my7-=hp*.2;P.my7cd=now+4+1;const a=Math.round(hp*.05);stAdd('p','SHIELD',{amt:a,dur:2});try{blog(`【治療護盾】展開護盾（${a}）`)}catch(e){}}}
  if((F.includes('SET09')||F.includes('SET13'))&&!P.nx.some(n=>n.set9))P.nx.push({sk:null,v:8,pen:0,set9:1})}
/* 魔法爆擊：法師／遊俠 4 件 回 MP 2%（冷卻 2 次自身行動） */
function gearCrit6(mag){const P=gearP6();if(!P||!mag)return;const F=stats().SETFX||[],now=acOf('p');
  if((F.includes('SET05')||F.includes('SET17'))&&!(P.set5cd>now)){P.set5cd=now+2+1;const m=rtS6().MP;S.mp=Math.min(m,S.mp+Math.round(m*.02))}}
function gearLowHp6(){if(!B||B.set4hp)return 0;const F=stats().SETFX;if(!F.includes('SET04')&&!F.includes('SET12'))return 0;B.set4hp=1;return Math.round(stats().HP*.1)}
