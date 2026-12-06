/* ====== 3.0.5 寵物養成（寵物小屋）：個體資質、性格、異色、技能、3 對 3 寵物對戰、訓練家塔、繁殖 ======
   設計原則：
   ・寵物對戰是獨立玩法，不改變主線戰鬥平衡：帶在身上的被動加成仍以 Lv.20 為上限（petLv36 不變）。
   ・所有會改變存檔的操作都是 ACT（伺服器重播）；隨機只在 ACT 內使用 Math.random（由 AUTH.rand 接管）。
     顯示用的個體資料（資質、性格）由角色名＋寵物 id 雜湊決定，不用亂數，客戶端與伺服器一致。
   ・資料：S.pets36[種] 仍是「主力個體」（舊欄位 x 保留），新增 g:{p:[4],n,sh,k:[招],gen}；
     S.pbox37 繁殖得到的額外個體（最多 12）；S.pt37 出戰隊伍（最多 3 種）；S.pb37 進行中的對戰；
     S.ptw37 訓練家塔最高層；S.pbr37 繁殖（蛋與冷卻）；S.pd37 每日練習賽。 */
const PST37=['HP','攻擊','防禦','速度'];
const PNAT37=(()=>{const n=['勇敢','固執','頑皮','孤僻','大膽','淘氣','悠閒','溫和','膽小','急躁','開朗','冷靜'],o=[];let i=0;for(let a=0;a<4;a++)for(let b=0;b<4;b++)if(a!==b)o.push({n:n[i++],up:a,dn:b});return o})();
/* 種族環：每族剋下兩族（傷害 ×1.5），被前兩族剋（×0.7） */
const PRING37=['beast','plant','slime','elemental','construct','flyer','insect','undead','humanoid','demon','dragon'];
const PRN37={beast:'野獸',plant:'植物',slime:'史萊姆',elemental:'元素',construct:'構造體',flyer:'飛行',insect:'昆蟲',undead:'不死',humanoid:'人型',demon:'惡魔',dragon:'龍族'};
const PBASE37={beast:[1,1.15,.9,1.05],plant:[1.15,.9,1.1,.85],slime:[1.3,.85,1,.8],elemental:[.9,1.2,.85,1.05],construct:[1.1,.95,1.3,.7],flyer:[.85,1,.85,1.35],
  insect:[.9,1.05,.95,1.15],undead:[1.05,1.05,1,.9],humanoid:[1,1,1,1],demon:[.95,1.2,.9,1],dragon:[1.15,1.15,1.05,.9]};
function pAdv37(a,b){const i=PRING37.indexOf(a),j=PRING37.indexOf(b);if(i<0||j<0)return 1;const d=(j-i+11)%11;return d===1||d===2?1.5:(d===10||d===9?.7:1)}
/* 技能：t 類型 d=傷害 dp=傷害+中毒 ds=傷害+暈眩 dw=傷害+虛弱 dd=連擊 h=治療 b=增益 s=護盾 pr=先制；p 威力／數值，a 命中 */
const PSKT37={d:'攻擊',dp:'攻擊＋中毒',ds:'攻擊＋暈眩',dw:'攻擊＋虛弱',dd:'連擊',h:'治療',b:'強化',s:'護盾',pr:'先制'};
const PSK37={};
(function(){const N={
 beast:['撲咬','利爪連擊','咆哮','猛衝','撕裂','野性守護','疾風撲','獸王一擊'],plant:['藤鞭','毒孢子','光合作用','根縛','荊棘護盾','種子砲','花粉催眠','大地之力'],
 slime:['黏液彈','分裂連擊','膠質護盾','酸液','吸收','彈跳衝撞','黏稠束縛','巨大化'],elemental:['火花','冰錐','雷擊','元素護盾','魔力湧動','爆裂','元素治癒','元素風暴'],
 construct:['鐵拳','裝甲強化','齒輪連擊','蒸汽噴射','重鎚','修復','電磁脈衝','核心過載'],flyer:['啄擊','旋風','俯衝','羽毛護盾','急速','音波','追風連擊','暴風之翼'],
 insect:['螫刺','毒針','連續叮咬','甲殼防禦','麻痺粉','蛻皮','群飛','致命毒刺'],undead:['骨刃','詛咒','吸取','亡靈護盾','恐懼','腐蝕','死亡之觸','亡者之怒'],
 humanoid:['揮砍','盾擊','鼓舞','包紮','連斬','投擲','戰術撤退','必殺一擊'],demon:['暗影爪','地獄火','魅惑','黑暗護盾','血之契約','惡魔低語','暗影連擊','深淵之門'],
 dragon:['龍爪','龍息','龍鱗','龍威','尾擊','龍之治癒','雙爪連擊','滅世龍炎']};
 const T=[['d',40,95],['dd',22,90],['b',0,100],['pr',30,100],['dw',45,90],['s',25,100],['ds',50,80],['d',85,85]];
 const FIX={plant:{1:['dp',30,90],2:['h',30,100],6:['ds',35,75]},slime:{2:['s',30,100],4:['h',25,100],6:['dw',35,90]},elemental:{4:['b',0,100],6:['h',25,100]},
  construct:{1:['b',0,100],5:['h',25,100]},flyer:{3:['s',25,100],4:['pr',35,100]},insect:{1:['dp',30,95],4:['ds',30,80],5:['h',20,100]},undead:{1:['dw',30,95],2:['dd',20,90],4:['ds',35,75]},
  humanoid:{2:['b',0,100],3:['h',30,100]},demon:{1:['dp',45,85],2:['dw',30,90],4:['h',20,100]},dragon:{2:['s',30,100],5:['h',30,100]}};
 for(const r in N)N[r].forEach((n,i)=>{const t=(FIX[r]&&FIX[r][i])||T[i];PSK37[r+i]={id:r+i,n,race:r,t:t[0],p:t[1],a:t[2]}})})();
const PSKLV37=[1,5,10,15,20,30,40,50];
const pskOf37=r=>PSKLV37.map((L,i)=>[L,r+i]);
function pskTxt37(s){if(!s)return '';const t=s.t;return t==='h'?`回復 ${s.p}% HP`:t==='b'?'攻擊、速度 +25%（3 回合）':t==='s'?`護盾 ${s.p}% HP`:`威力 ${s.p}${t==='dd'?'×2':''}・命中 ${s.a}%${t==='dp'?'・中毒':t==='ds'?'・暈眩':t==='dw'?'・虛弱':t==='pr'?'・先制':''}`}
/* 等級：Lv.20 以前每級 30 經驗（與舊版相同），之後每級 60；最高 Lv.50。帶在身上的被動加成仍用 petLv36（上限 20） */
const petLv37=x=>{x=x||0;return x<570?1+Math.floor(x/30):Math.min(50,20+Math.floor((x-570)/60))};
const petNx37=x=>{const L=petLv37(x);if(L>=50)return [0,0];return L<20?[(x||0)%30,30]:[((x||0)-570)%60,60]};
function hs37(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h>>>0}
function prng37(seed){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
/* 主力個體的基因：沒有就依角色名＋種類雜湊產生（不用亂數，與伺服器一致） */
function pg37(id){const o=S.pets36&&S.pets36[id];if(!o)return null;if(o.g)return o.g;const R=prng37(hs37((S.name||'')+'|'+id));return {p:[0,1,2,3].map(()=>Math.floor(R()*16)),n:Math.floor(R()*12),sh:R()<.02?1:0,k:[],gen:0}}
/* 只在 ACT 裡把基因寫進存檔（畫面顯示不改存檔，避免客戶端與伺服器存檔不同） */
function pgW37(id){const o=S.pets36[id];if(!o.g)o.g=pg37(id);return o.g}
function pskAvail37(id,g,x){const p=pet36(id);if(!p)return [];const L=petLv37(x);const own=pskOf37(p.race).filter(e=>L>=e[0]).map(e=>e[1]);for(const k of (g.ex||[]))if(!own.includes(k))own.push(k);return own}
function pskEq37(id,g,x){const av=pskAvail37(id,g,x);let k=(g.k||[]).filter(s=>av.includes(s));if(!k.length)k=av.slice(-4);return k.slice(0,4)}
function pStat37(race,L,g){const b=PBASE37[race]||PBASE37.humanoid,nat=PNAT37[g.n]||PNAT37[0];const f=i=>{let v=(i===0?60:20)*b[i]*(1+L*.12)*(1+(g.p[i]+(g.sh?2:0))/30);if(nat.up===i)v*=1.1;if(nat.dn===i)v*=.9;return Math.round(v)};return [0,1,2,3].map(f)}
function pBlock37(id,src){const p=pet36(id);let g,x;if(src&&src.box!=null){const b=S.pbox37[src.box];g=b.g;x=b.x}else{g=pg37(id);x=(S.pets36[id]||{}).x}
  const L=petLv37(x),st=pStat37(p.race,L,g);return {id,race:p.race,n:p.n,L,g,x,st,k:pskEq37(id,g,x)}}
const pPot37=g=>g.p.reduce((a,b)=>a+b,0)+(g.sh?8:0);
const pStars37=v=>'★'.repeat(Math.round(v/16*5))+'☆'.repeat(5-Math.round(v/16*5));
/* ---------- 訓練家塔：30 層，隊伍由層數雜湊決定 ---------- */
const PTW37=30;
const PTN37=['見習馴獸師小可','牧場少年阿哲','森林獵人莉莉','礦坑工頭老鐵','雪地少女冰冰','要塞衛兵羅德','街頭賣藝人皮皮','書庫學徒安娜','龍谷守護者巴爾','裂谷探險家凱爾','古城騎士團長','寵物大師賽琳'];
function ptwTeam37(f){const R=prng37(hs37('ptw'+f)),L=Math.max(2,Math.round(2+f*1.6)),n=f<3?2:3,t=[];
  const pool=PETS36.filter(p=>{const m=MOB36.find(x=>x.id===p.id);return m&&m.r<=Math.min(9,Math.floor(f/3))});
  for(let i=0;i<n;i++){const p=pool[Math.floor(R()*pool.length)]||PETS36[0];const g={p:[0,1,2,3].map(()=>Math.floor(R()*(6+f/3))),n:Math.floor(R()*12),sh:0,k:[]};const st=pStat37(p.race,L,g);const av=pskOf37(p.race).filter(e=>L>=e[0]).map(e=>e[1]);t.push({id:p.id,race:p.race,n:p.n,L,g,st,k:av.slice(-4)})}
  return {who:PTN37[Math.min(PTN37.length-1,Math.floor((f-1)/2.5))],t}}
function ptwRw37(f){return {gold:300+f*120,book:f%3===0,egg:f%5===0}}
/* ---------- 戰鬥引擎 ---------- */
function pbUnit37(b){return {id:b.id,race:b.race,n:b.n,L:b.L,mx:b.st[0],hp:b.st[0],at:b.st[1],df:b.st[2],sp:b.st[3],k:b.k.slice(),sh:b.g.sh?1:0,ps:0,st:0,wk:0,bf:0,shd:0,cd:{},hu:0}}
function pbNew37(kind,f){const mine=(S.pt37||[]).filter(id=>S.pets36&&S.pets36[id]).slice(0,3).map(id=>pbUnit37(pBlock37(id)));
  let foe,who;if(kind==='tw'){const T=ptwTeam37(f);foe=T.t.map(pbUnit37);who=T.who}else{const L=Math.max(...(S.pt37||[]).map(id=>petLv37((S.pets36[id]||{}).x)),1);const R=prng37(hs37((S.name||'')+'pr'+twDS()+(S.pd37||{}).n));
    foe=[0,1,2].map(()=>{const p=PETS36[Math.floor(R()*PETS36.length)];const g={p:[0,1,2,3].map(()=>Math.floor(R()*12)),n:Math.floor(R()*12),sh:0,k:[]};const av=pskOf37(p.race).filter(e=>L>=e[0]).map(e=>e[1]);return pbUnit37({id:p.id,race:p.race,n:p.n,L,g,st:pStat37(p.race,L,g),k:av.slice(-4)})});who='練習對手'}
  return {kind,f,who,a:mine,b:foe,ai:0,bi:0,log:[],turn:1,end:0}}
function pbAlive37(side){return side.findIndex(u=>u.hp>0)}
function pbAct37(B,me,tg,s,lg){if(me.hp<=0)return;if(me.st>0){me.st--;lg.push(`${me.n} 暈眩中，無法行動`);return}
  const atk=me.at*(me.bf>0?1.25:1)*(me.wk>0?.75:1);if(['h','s','b'].includes(s.t)){me.cd[s.id]=3;if(s.t==='h')me.hu++}
  if(s.t==='h'){const v=Math.round(me.mx*s.p/100);me.hp=Math.min(me.mx,me.hp+v);lg.push(`${me.n} 使用「${s.n}」，回復 ${v}`);return}
  if(s.t==='b'){me.bf=3;lg.push(`${me.n} 使用「${s.n}」，攻擊與速度提升`);return}
  if(s.t==='s'){me.shd=Math.round(me.mx*s.p/100);lg.push(`${me.n} 使用「${s.n}」，展開護盾`);return}
  const hits=s.t==='dd'?2:1;let tot=0,txt='';
  for(let h=0;h<hits;h++){if(tg.hp<=0)break;if(Math.random()*100>=s.a){txt+='（沒打中）';continue}const adv=pAdv37(me.race,tg.race),cr=Math.random()<.08?1.5:1;
    let d=Math.max(1,Math.round(s.p*atk/Math.max(1,tg.df)*.55*(1+.12*me.L)*adv*cr*(.9+Math.random()*.1)));if(tg.shd>0){const a=Math.min(tg.shd,d);tg.shd-=a;d-=a}tg.hp=Math.max(0,tg.hp-d);tot+=d;if(cr>1)txt+='（爆擊）';if(adv>1)txt+='（效果絕佳）';else if(adv<1)txt+='（效果不好）'}
  lg.push(`${me.n} 使用「${s.n}」${tot?`造成 ${tot} 傷害`:''}${txt}`);
  if(tot&&tg.hp>0){if(s.t==='dp'&&!tg.ps){tg.ps=3;lg.push(`${tg.n} 中毒了`)}if(s.t==='ds'&&Math.random()<.5){tg.st=1;lg.push(`${tg.n} 暈眩了`)}if(s.t==='dw'){tg.wk=2;lg.push(`${tg.n} 攻擊下降`)}}
  if(tg.hp<=0)lg.push(`${tg.n} 倒下了`)}
const pbCan37=(u,s)=>!!s&&!((u.cd||{})[s.id]>0)&&!(s.t==='h'&&(u.hu||0)>=2);
function pbAi37(me,tg){let S2=me.k.map(k=>PSK37[k]).filter(s=>pbCan37(me,s));if(!S2.length)S2=[{id:'_',n:'撞擊',t:'d',p:30,a:100,race:me.race}];let best=S2[0],bv=-1;for(const s of S2){let v=s.t==='h'?(me.hp<me.mx*.4?120:5):s.t==='b'?(me.bf>0?0:40):s.t==='s'?(me.shd>0?0:me.hp<me.mx*.6?60:20):s.p*s.a/100*(s.t==='dd'?2:1)*pAdv37(me.race,tg.race)+(s.t==='pr'?5:0);v*=.85+Math.random()*.3;if(v>bv){bv=v;best=s}}return best}
function pbTick37(u,lg){if(u.hp>0&&u.ps>0){const d=Math.max(1,Math.round(u.mx*.06));u.hp=Math.max(0,u.hp-d);u.ps--;lg.push(`${u.n} 受到毒傷 ${d}`);if(u.hp<=0)lg.push(`${u.n} 倒下了`)}if(u.bf>0)u.bf--;if(u.wk>0)u.wk--;for(const k in (u.cd||{}))if(u.cd[k]>0)u.cd[k]--}
/* ---------- ACT ---------- */
let PTAB37='pets',PSEL37=null,PBR37=[];
ACT.pp37Tab=function(v){PTAB37=String(v);drawModal()};
ACT.pp37Sel=function(v){PSEL37=String(v);drawModal()};
ACT.pp37Team=function(v){const id=String(v);if(!S.pets36||!S.pets36[id])return;S.pt37=(S.pt37||[]).filter(x=>S.pets36[x]);const i=S.pt37.indexOf(id);if(i>=0)S.pt37.splice(i,1);else{if(S.pt37.length>=3){toast('隊伍最多 3 隻');return}S.pt37.push(id)}save();drawModal()};
ACT.pp37Sk=function(v){const [id,k]=String(v).split('|');if(!S.pets36||!S.pets36[id])return;const g=pgW37(id),x=S.pets36[id].x;if(!pskAvail37(id,g,x).includes(k))return;let cur=pskEq37(id,g,x);
  if(cur.includes(k)){if(cur.length<=1){toast('至少要帶 1 招');return}cur=cur.filter(s=>s!==k)}else{if(cur.length>=4){toast('最多帶 4 招，先卸下一招');return}cur.push(k)}g.k=cur;save();drawModal()};
ACT.pp37Book=function(v){const id=String(v);if(!S.pets36||!S.pets36[id])return;if((S.items.PB37||0)<1){toast('沒有技能書');return}const g=pgW37(id),p=pet36(id);
  const pool=Object.keys(PSK37).filter(k=>PSK37[k].race!==p.race&&!(g.ex||[]).includes(k));if(!pool.length){toast('已經學會所有技能');return}
  const k=pool[Math.floor(Math.random()*pool.length)];addItem('PB37',-1);g.ex=(g.ex||[]).concat(k).slice(-3);toast(`${p.n} 學會了「${PSK37[k].n}」（${PRN37[PSK37[k].race]}）！`);save();drawModal()};
ACT.pp37Main=function(v){const i=+v,b=(S.pbox37||[])[i];if(!b)return;const cur=S.pets36[b.id];const cg=cur?(cur.g||pg37(b.id)):null;S.pets36[b.id]={x:b.x,g:b.g,fd:cur&&cur.fd,fx:cur&&cur.fx};if(cur)S.pbox37[i]={id:b.id,x:cur.x||0,g:cg};else S.pbox37.splice(i,1);toast(`${pet36(b.id).n} 設為主力`);save();drawModal()};
ACT.pp37Rel=function(v){const i=+v,b=(S.pbox37||[])[i];if(!b)return;S.pbox37.splice(i,1);addItem('PCN37',1+Math.floor(pPot37(b.g)/16));toast('放生了，得到寵物點心');save();drawModal()};
ACT.pp37Snack=function(v){const id=String(v),o=S.pets36&&S.pets36[id];if(!o)return;if((S.items.PCN37||0)<1){toast('沒有寵物點心');return}if(petLv37(o.x)>=50){toast('已經是最高等級');return}addItem('PCN37',-1);const l0=petLv37(o.x);o.x=(o.x||0)+40;toast(`${pet36(id).n} 吃了寵物點心（經驗 +40）${petLv37(o.x)>l0?`，升到 Lv.${petLv37(o.x)}！`:''}`);save();drawModal()};
ACT.pb37Go=function(v){if(S.pb37&&!S.pb37.end){toast('還有一場對戰沒打完');return}const team=(S.pt37||[]).filter(id=>S.pets36&&S.pets36[id]);if(!team.length){toast('先在「隊伍」選 1～3 隻寵物');return}
  if(v==='pr'){const d=S.pd37&&S.pd37.d===twDS()?S.pd37:{d:twDS(),n:0};if(d.n>=5){toast('今天的練習賽已經打完了（每天 5 場）');return}S.pd37=d;S.pb37=pbNew37('pr');d.n++}
  else{const f=(S.ptw37||0)+1;if(f>PTW37){toast('訓練家塔已經全部通關');return}S.pb37=pbNew37('tw',f)}PTAB37='battle';save();drawModal()};
ACT.pb37Mv=function(v){const B=S.pb37;if(!B||B.end)return;const me=B.a[B.ai],tg=B.b[B.bi];if(!me||!tg)return;const lg=[];
  if(String(v).startsWith('sw')){const j=+String(v).slice(2);if(!B.a[j]||B.a[j].hp<=0||j===B.ai)return;B.ai=j;lg.push(`換上 ${B.a[j].n}`);const es=pbAi37(tg,B.a[B.ai]);pbAct37(B,tg,B.a[B.ai],es,lg)}
  else{const s=String(v)==='_'?{id:'_',n:'撞擊',t:'d',p:30,a:100,race:me.race}:PSK37[String(v)];if(!s||(s.id!=='_'&&!me.k.includes(s.id))||(s.id!=='_'&&!pbCan37(me,s)))return;const es=pbAi37(tg,me);const spd=u=>u.sp*(u.bf>0?1.25:1);
    const meFirst=(s.t==='pr'&&es.t!=='pr')||(!(es.t==='pr'&&s.t!=='pr')&&(spd(me)>spd(tg)||(spd(me)===spd(tg)&&Math.random()<.5)));
    if(meFirst){pbAct37(B,me,tg,s,lg);if(tg.hp>0)pbAct37(B,tg,me,es,lg)}else{pbAct37(B,tg,me,es,lg);if(me.hp>0)pbAct37(B,me,tg,s,lg)}}
  pbTick37(B.a[B.ai],lg);pbTick37(B.b[B.bi],lg);
  if(B.b[B.bi].hp<=0){const j=pbAlive37(B.b);if(j<0){B.end=1;lg.push('🏆 勝利！')}else{B.bi=j;lg.push(`對手換上 ${B.b[j].n}`)}}
  if(!B.end&&B.a[B.ai].hp<=0){const j=pbAlive37(B.a);if(j<0){B.end=2;lg.push('全部倒下了……')}else{B.ai=j;lg.push(`換上 ${B.a[j].n}`)}}
  B.turn++;if(!B.end&&B.turn>60){B.end=2;lg.push('時間到，判定落敗')}B.log=lg.concat(B.log).slice(0,14);if(B.end)pbEnd37(B);save();drawModal()};
function pbEnd37(B){const win=B.end===1,ex=win?(B.kind==='tw'?14+Math.floor(B.f/2):10):3,m=[];
  for(const u of B.a){const o=S.pets36[u.id];if(!o||petLv37(o.x)>=50)continue;const l0=petLv37(o.x);o.x=(o.x||0)+Math.round(ex*(1+Math.min(100,o.af||0)/500));if(petLv37(o.x)>l0)m.push(`${u.n} 升到 Lv.${petLv37(o.x)}`)}
  if(win&&B.kind==='tw'&&B.f===(S.ptw37||0)+1){S.ptw37=B.f;const r=ptwRw37(B.f);S.gold+=r.gold;m.push(r.gold+' G');if(r.book){addItem('PB37',1);m.push('技能書')}if(r.egg){addItem('PEG37',1);m.push('神秘寵物蛋')}}
  if(win&&B.kind==='pr'){addItem('PCN37',1);m.push('寵物點心')}
  B.rw=`${win?'勝利':'落敗'}：寵物經驗 +${ex}${m.length?'，'+m.join('、'):''}`;S.pwin37=(S.pwin37||0)+(win?1:0)}
ACT.pb37Quit=function(){const B=S.pb37;if(!B)return;if(!B.end){B.end=2;pbEnd37(B)}S.pb37=null;PTAB37='tower';save();drawModal()};
/* ---------- 神秘寵物蛋：隨機一種已解鎖地區的寵物，個體資質偏高 ---------- */
ACT.pp37Egg=function(){if((S.items.PEG37||0)<1)return;if((S.pbox37||[]).length>=12){toast('寵物小屋已滿（12 隻），先放生一些');return}const top=Math.min(9,Math.floor(((S.ptw37||0))/3));const pool=PETS36.filter(p=>{const m=MOB36.find(x=>x.id===p.id);return m&&m.r<=top});const p=pool[Math.floor(Math.random()*pool.length)];
  const g={p:[0,1,2,3].map(()=>4+Math.floor(Math.random()*12)),n:Math.floor(Math.random()*12),sh:Math.random()<.04?1:0,k:[],gen:0};addItem('PEG37',-1);pAdd37(p.id,g,'神秘蛋');save();drawModal()};
function pAdd37(id,g,how){S.pets36=S.pets36||{};if(!S.pets36[id]){S.pets36[id]={x:0,g};toast(`${how}：獲得 ${g.sh?'✨異色 ':''}${pet36(id).n}！`);return true}
  S.pbox37=S.pbox37||[];if(S.pbox37.length>=12){toast('寵物小屋已滿（12 隻），先放生一些');return false}S.pbox37.push({id,x:0,g});toast(`${how}：獲得 ${g.sh?'✨異色 ':''}${pet36(id).n}（放進小屋）`);return true}
/* ---------- 繁殖：同種族兩隻（主力或小屋），6 小時孵化；子代資質每項取父母之一再浮動 −1～+2，性格 50% 遺傳，可繼承一招 ---------- */
const PBRH37=6*3600e3,PBRCD37=20*3600e3;
const pRef37=r=>{if(r==null)return null;const s=String(r);if(s[0]==='b'){const b=(S.pbox37||[])[+s.slice(1)];return b?{id:b.id,g:b.g,x:b.x,ref:s}:null}const o=S.pets36&&S.pets36[s];return o?{id:s,g:pg37(s),x:o.x,ref:s}:null};
ACT.pbr37Pick=function(v){const s=String(v);const i=PBR37.indexOf(s);if(i>=0)PBR37.splice(i,1);else{if(PBR37.length>=2)PBR37.shift();PBR37.push(s)}drawModal()};
function pbrOk37(a,b){if(!a||!b||a.ref===b.ref)return '選兩隻不同的寵物';if(pet36(a.id).race!==pet36(b.id).race)return '要同一個種族';if(petLv37(a.x)<10||petLv37(b.x)<10)return '兩隻都要 Lv.10 以上';
  const R=S.pbr37||{},now=typeof authEconomyNow==='function'?authEconomyNow():Date.now();for(const p of [a,b])if(((R.cd||{})[p.ref]||0)>now)return `${pet36(p.id).n} 還在休息`;if(R.egg)return '已經有一顆蛋在孵了';return ''}
ACT.pbr37Go=function(){const a=pRef37(PBR37[0]),b=pRef37(PBR37[1]),e=pbrOk37(a,b);if(e){toast(e);return}const cost=2000+300*Math.max(petLv37(a.x),petLv37(b.x));if(S.gold<cost){toast(`需要 ${cost} G`);return}
  const now=typeof authEconomyNow==='function'?authEconomyNow():Date.now(),pk=()=>Math.random()<.5?a:b;
  const g={p:[0,1,2,3].map(i=>Math.max(0,Math.min(15,pk().g.p[i]+Math.floor(Math.random()*4)-1))),n:Math.random()<.5?pk().g.n:Math.floor(Math.random()*12),sh:Math.random()<((a.g.sh||b.g.sh)?.06:.02)?1:0,k:[],gen:Math.max(a.g.gen||0,b.g.gen||0)+1};
  const inh=[...pskEq37(a.id,a.g,a.x),...pskEq37(b.id,b.g,b.x)];if(inh.length)g.ex=[inh[Math.floor(Math.random()*inh.length)]];
  for(const p of [a,b])if(p.ref[0]!=='b')pgW37(p.ref);S.gold-=cost;S.pbr37=S.pbr37||{};S.pbr37.cd=Object.assign({},S.pbr37.cd||{},{[a.ref]:now+PBRCD37,[b.ref]:now+PBRCD37});S.pbr37.egg={id:pk().id,g,t:now+PBRH37};PBR37=[];toast('配對成功！蛋 6 小時後可以孵化');save();drawModal()};
ACT.pbr37Hatch=function(){const R=S.pbr37,E=R&&R.egg;if(!E)return;const now=typeof authEconomyNow==='function'?authEconomyNow():Date.now();if(now<E.t){toast('還沒孵化');return}if(pAdd37(E.id,E.g,'孵化')){R.egg=null;S.pbr37n=(S.pbr37n||0)+1}save();drawModal()};
/* ---------- 物品、成就 ---------- */
(function(){try{ITEMS.PB37={n:'寵物技能書',d:'讓一隻主力寵物隨機學會一招其他種族的技能（最多記住 3 招外族技能）。訓練家塔每 3 層取得',sell:0,mat:1,v6:1};
 ITEMS.PCN37={n:'寵物點心',d:'給寵物吃，經驗 +40（不受每日餵食上限）。練習賽勝利、放生取得',sell:20,mat:1,v6:1};
 ITEMS.PEG37={n:'神秘寵物蛋',d:'在寵物小屋孵化：隨機一種寵物，資質偏高、4% 異色。訓練家塔每 5 層取得',sell:0,mat:1,v6:1}}catch(e){}
 try{ACH.push({id:'pt_10',cat:'收藏',n:'寵物訓練家',d:'訓練家塔通過第 10 層',rw:{items:{PB37:1}},c:()=>(S.ptw37||0)>=10},{id:'pt_20',cat:'收藏',n:'寵物菁英',d:'訓練家塔通過第 20 層',rw:{items:{PEG37:1}},c:()=>(S.ptw37||0)>=20},
  {id:'pt_30',cat:'收藏',n:'寵物大師',d:'訓練家塔通過全部 30 層',rw:{gold:20000},c:()=>(S.ptw37||0)>=30},{id:'pt_br1',cat:'收藏',n:'第一次孵化',d:'繁殖並孵化一顆寵物蛋',rw:{items:{PCN37:5}},c:()=>(S.pbr37n||0)>=1},
  {id:'pt_sh',cat:'收藏',n:'閃閃發光',d:'擁有一隻異色寵物',c:()=>Object.values(S.pets36||{}).some(o=>o.g&&o.g.sh)||(S.pbox37||[]).some(b=>b.g&&b.g.sh)},
  {id:'pt_l50',cat:'收藏',n:'形影不離',d:'把一隻寵物養到 Lv.50',c:()=>Object.values(S.pets36||{}).some(o=>petLv37(o.x)>=50)})}catch(e){}})();
/* 舊的餵食上限判斷改用新等級（Lv.50 才算滿） */
{const _pf=ACT.petFeed37;ACT.petFeed37=function(v){const id=S.pet36,o=id&&S.pets36&&S.pets36[id];if(o&&petLv36(o.x)>=20&&petLv37(o.x)<50){const k=petFood37(v);if(!k){toast('沒有可以餵的東西');return}
  const day=typeof twDS==='function'?twDS():'';if(o.fd!==day){o.fd=day;o.fx=0}if(o.fx>=60){toast('今天吃飽了，明天再餵吧');return}const g=Math.min(petFx37(k),60-o.fx),l0=petLv37(o.x);addItem(k,-1);o.x=(o.x||0)+g;o.fx+=g;toast(`${pet36(id).n} 吃了${ITEMS[k].n}（經驗 +${g}）${petLv37(o.x)>l0?`，升到 Lv.${petLv37(o.x)}！`:''}`);save();render();return}return _pf.apply(this,arguments)}}
/* 打怪經驗：Lv.20 以後也繼續累積（舊版到 Lv.20 會停在 570 附近也照常加） */
/* ---------- 畫面 ---------- */
function pCard37(b,on){const nat=PNAT37[b.g.n]||PNAT37[0],nx=petNx37(b.x);return `<div class="gsec"><div class="row"><div style="width:72px;flex:none">${art('mob_'+b.id,b.n,'r11','mini')}</div><div class="grow"><b>${b.g.sh?'✨':''}${esc(b.n)}</b> Lv.${b.L}${b.g.gen?` <small class="sub">第 ${b.g.gen} 代</small>`:''}<br>
  <small class="sub">${PRN37[b.race]}・性格「${nat.n}」（${PST37[nat.up]}↑ ${PST37[nat.dn]}↓）・資質 ${pStars37(pPot37(b.g)/4)}</small><br><small class="sub">HP ${b.st[0]}　攻擊 ${b.st[1]}　防禦 ${b.st[2]}　速度 ${b.st[3]}${nx[1]?`　經驗 ${nx[0]}／${nx[1]}`:'　（已滿級）'}</small></div></div>${on||''}</div>`}
function pAdvTxt37(r){const i=PRING37.indexOf(r);return `剋 ${PRN37[PRING37[(i+1)%11]]}、${PRN37[PRING37[(i+2)%11]]}／被 ${PRN37[PRING37[(i+10)%11]]}、${PRN37[PRING37[(i+9)%11]]} 剋`}
function pTabs37(){return `<div class="tabs">${[['pets','我的寵物'],['team','隊伍'],['tower','訓練家塔'],['breed','繁殖'],['help','說明']].map(([k,n])=>`<button class="${PTAB37===k||(k==='tower'&&PTAB37==='battle')?'on':''}" data-a="pp37Tab" data-v="${k}">${n}</button>`).join('')}</div>`}
function pvPets37(){const own=PETS36.filter(p=>(S.pets36||{})[p.id]);if(!own.length)return '<p class="sub">還沒有寵物。各地區的稀有魔物有機會掉寵物蛋，世界首領機率更高。</p>';
  if(!PSEL37||!S.pets36[PSEL37])PSEL37=own[0].id;const b=pBlock37(PSEL37),av=pskAvail37(PSEL37,b.g,b.x),eq=b.k;
  let h=`<div class="chips">${own.map(p=>`<button class="chip ${p.id===PSEL37?'on':''}" data-a="pp37Sel" data-v="${p.id}">${(S.pets36[p.id].g||{}).sh?'✨':''}${esc(p.n)} ${petLv37(S.pets36[p.id].x)}</button>`).join('')}</div>`;
  h+=pCard37(b,`<p class="sub">${pAdvTxt37(b.race)}</p>`);
  h+=`<div class="gsec"><b>技能（帶 ${eq.length}／4）</b><div class="list">${av.map(k=>{const s=PSK37[k];return `<div class="item"><span class="grow"><b>${esc(s.n)}</b> <small class="sub">${PSKT37[s.t]}・${pskTxt37(s)}${s.race!==b.race?`・${PRN37[s.race]}技能`:''}</small></span><button class="btn sm ${eq.includes(k)?'pri':''}" data-a="pp37Sk" data-v="${PSEL37}|${k}">${eq.includes(k)?'卸下':'帶上'}</button></div>`}).join('')}</div>
   <p class="sub">還沒學的：${pskOf37(b.race).filter(e=>b.L<e[0]).map(e=>`${PSK37[e[1]].n}（Lv.${e[0]}）`).join('、')||'全部學會了'}</p>
   <div class="row"><button class="btn sm" data-a="pp37Book" data-v="${PSEL37}" ${(S.items.PB37||0)>0?'':'disabled'}>用技能書（${S.items.PB37||0}）</button><button class="btn sm" data-a="pp37Snack" data-v="${PSEL37}" ${(S.items.PCN37||0)>0&&b.L<50?'':'disabled'}>餵寵物點心（${S.items.PCN37||0}）</button>${(S.items.PEG37||0)>0?`<button class="btn sm pri" data-a="pp37Egg" data-v="1">孵化神秘蛋（${S.items.PEG37}）</button>`:''}</div></div>`;
  const box=S.pbox37||[];h+=`<div class="gsec"><b>小屋 ${box.length}／12</b>${box.length?`<div class="list">${box.map((x,i)=>{const p=pet36(x.id),L=petLv37(x.x);return `<div class="item"><span class="grow">${x.g.sh?'✨':''}${esc(p.n)} Lv.${L} <small class="sub">${PNAT37[x.g.n].n}・資質 ${pStars37(pPot37(x.g)/4)}${x.g.gen?`・第 ${x.g.gen} 代`:''}</small></span><button class="btn sm" data-a="pp37Main" data-v="${i}">設為主力</button><button class="btn sm" data-a="pp37Rel" data-v="${i}">放生</button></div>`}).join('')}</div>`:'<p class="sub">繁殖或神秘蛋得到的同種寵物會放在這裡。</p>'}</div>`;return h}
function pvTeam37(){const own=PETS36.filter(p=>(S.pets36||{})[p.id]),t=(S.pt37||[]).filter(id=>S.pets36&&S.pets36[id]);
  return `<p class="sub">選 1～3 隻出戰（依順序上場）。目前：${t.map(id=>esc(pet36(id).n)).join(' → ')||'未選'}</p><div class="list">${own.map(p=>{const b=pBlock37(p.id),i=t.indexOf(p.id);return `<div class="item"><span class="grow">${b.g.sh?'✨':''}<b>${esc(p.n)}</b> Lv.${b.L} <small class="sub">${PRN37[b.race]}・HP ${b.st[0]} 攻 ${b.st[1]} 防 ${b.st[2]} 速 ${b.st[3]}</small></span><button class="btn sm ${i>=0?'pri':''}" data-a="pp37Team" data-v="${p.id}">${i>=0?`第 ${i+1} 位・移出`:'加入'}</button></div>`}).join('')||'<span class="sub">還沒有寵物。</span>'}</div>`}
function pvTower37(){const f=(S.ptw37||0)+1,d=S.pd37&&S.pd37.d===twDS()?S.pd37.n:0;let h=`<p class="sub">訓練家塔 ${S.ptw37||0}／${PTW37} 層。每 3 層給技能書、每 5 層給神秘寵物蛋；第 10、20、30 層有稱號。</p>`;
  if(f<=PTW37){const T=ptwTeam37(f),r=ptwRw37(f);h+=`<div class="gsec"><b>第 ${f} 層：${T.who}</b><span class="sub">${T.t.map(u=>`${esc(u.n)} Lv.${u.L}（${PRN37[u.race]}）`).join('、')}</span><span class="sub">首次通關：${r.gold} G${r.book?'、技能書':''}${r.egg?'、神秘寵物蛋':''}</span><div class="row"><button class="btn pri" data-a="pb37Go" data-v="tw">挑戰</button></div></div>`}
  else h+='<p>🏆 已經通過全部 30 層！</p>';
  h+=`<div class="gsec"><b>練習賽</b><span class="sub">對手等級跟你隊伍最高等級相同；勝利得寵物點心。今天 ${d}／5 場</span><div class="row"><button class="btn" data-a="pb37Go" data-v="pr" ${d>=5?'disabled':''}>開始練習賽</button></div></div>`;return h}
function pvBattle37(){const B=S.pb37;if(!B)return pvTower37();const me=B.a[B.ai],tg=B.b[B.bi];const bar=u=>`<div class="bar"><i style="width:${Math.round(u.hp/u.mx*100)}%"></i></div><small>${u.hp}／${u.mx}${u.shd?` 🛡${u.shd}`:''}${u.ps?' ☠':''}${u.st?' 💫':''}${u.wk?' ↓':''}${u.bf?' ↑':''}</small>`;
  let h=`<div class="gsec"><b>${B.kind==='tw'?`訓練家塔第 ${B.f} 層`:'練習賽'}：${esc(B.who)}</b><span class="sub">第 ${B.turn} 回合</span>
   <div class="row"><div class="grow">${art('mob_'+tg.id,tg.n,'r11','mini')}<b>${esc(tg.n)}</b> Lv.${tg.L} <small class="sub">${PRN37[tg.race]}</small>${bar(tg)}<small class="sub">${B.b.map(u=>u.hp>0?'●':'○').join('')}</small></div>
   <div class="grow">${art('mob_'+me.id,me.n,'r11','mini')}<b>${me.sh?'✨':''}${esc(me.n)}</b> Lv.${me.L} <small class="sub">${PRN37[me.race]}</small>${bar(me)}<small class="sub">${B.a.map(u=>u.hp>0?'●':'○').join('')}</small></div></div></div>`;
  if(B.end)h+=`<div class="gsec"><b>${B.end===1?'🏆 勝利':'落敗'}</b><span class="sub">${esc(B.rw||'')}</span><div class="row"><button class="btn pri" data-a="pb37Quit" data-v="1">結束</button></div></div>`;
  else{h+=`<div class="gsec"><b>選擇招式</b><span class="sub">對手是${PRN37[tg.race]}：你的${PRN37[me.race]}${pAdv37(me.race,tg.race)>1?'有利（傷害 ×1.5）':pAdv37(me.race,tg.race)<1?'不利（傷害 ×0.7）':'沒有相剋'}</span><div class="list">${me.k.map(k=>{const s=PSK37[k],can=pbCan37(me,s);return `<button class="btn" data-a="pb37Mv" data-v="${k}" ${can?'':'disabled'}><b>${esc(s.n)}</b> <small>${pskTxt37(s)}${!can?(me.cd[k]>0?`・冷卻 ${me.cd[k]}`:'・本場已用完'):''}</small></button>`}).join('')}${me.k.every(k=>!pbCan37(me,PSK37[k]))?'<button class="btn" data-a="pb37Mv" data-v="_"><b>撞擊</b> <small>威力 30</small></button>':''}</div>
    <div class="row">${B.a.map((u,j)=>j!==B.ai&&u.hp>0?`<button class="btn sm" data-a="pb37Mv" data-v="sw${j}">換上 ${esc(u.n)}</button>`:'').join('')}<button class="btn sm" data-a="pb37Quit" data-v="1">投降</button></div></div>`}
  return h+`<div class="gsec"><b>戰況</b>${B.log.map(t=>`<small class="sub">${esc(t)}</small>`).join('<br>')}</div>`}
function pvBreed37(){const R=S.pbr37||{},now=typeof authEconomyNow==='function'?authEconomyNow():Date.now();let h='<p class="sub">同種族、都在 Lv.10 以上的兩隻寵物可以配對（主力或小屋都行），6 小時後孵化。子代每項資質從父母之一遺傳再浮動 −1～+2，性格有一半機率遺傳，還會繼承父母的一招；父母要休息 20 小時。代數越多、挑得越好，資質越高。</p>';
  if(R.egg){const left=R.egg.t-now;h+=`<div class="gsec"><b>🥚 ${esc(pet36(R.egg.id).n)}的蛋</b><span class="sub">${left>0?`還要 ${Math.ceil(left/60000)} 分鐘`:'可以孵化了！'}</span>${left<=0?'<div class="row"><button class="btn pri" data-a="pbr37Hatch" data-v="1">孵化</button></div>':''}</div>`}
  const refs=[...PETS36.filter(p=>(S.pets36||{})[p.id]).map(p=>p.id),...(S.pbox37||[]).map((x,i)=>'b'+i)];
  h+=`<div class="list">${refs.map(r=>{const x=pRef37(r);if(!x)return '';const L=petLv37(x.x),cd=((R.cd||{})[r]||0)>now,on=PBR37.includes(r);return `<div class="item"><span class="grow">${x.g.sh?'✨':''}${esc(pet36(x.id).n)} Lv.${L} <small class="sub">${PRN37[pet36(x.id).race]}・${PNAT37[x.g.n].n}・資質 ${pStars37(pPot37(x.g)/4)}${r[0]==='b'?'・小屋':''}${cd?'・休息中':''}</small></span><button class="btn sm ${on?'pri':''}" data-a="pbr37Pick" data-v="${r}" ${L<10||cd?'disabled':''}>${on?'已選':'選擇'}</button></div>`}).join('')}</div>`;
  const a=pRef37(PBR37[0]),b=pRef37(PBR37[1]),e=pbrOk37(a,b),cost=a&&b?2000+300*Math.max(petLv37(a.x),petLv37(b.x)):0;
  return h+`<div class="row"><span class="grow sub">${e||`費用 ${cost} G`}</span><button class="btn pri" data-a="pbr37Go" data-v="1" ${e?'disabled':''}>配對</button></div>`}
function pvHelp37(){return `<p>寵物對戰是 3 對 3 的回合制：每回合選一招，速度快的先出手（「先制」招式一定先出手）。治療、護盾、強化用完要冷卻 3 回合，治療每隻每場最多 2 次。種族互剋：剋制的對手傷害 ×1.5、被剋 ×0.7。</p>
  <p class="sub">${PRING37.map(r=>`${PRN37[r]}：${pAdvTxt37(r)}`).join('<br>')}</p>
  <p class="sub">資質（0～15，4 項）與性格決定成長；異色寵物每項資質 +2。等級上限 Lv.50（Lv.20 前每級 30 經驗，之後每級 60）；跟著打怪、對戰、餵食都能升級。帶在身上的主線加成維持 Lv.20 的數值，不會影響主線戰鬥平衡。</p>`}
MV.pet37=function(){let b=npcSay('npc_beth','寵物小屋・貝絲','每隻寵物都有自己的個性喔。挑對招式、看清種族相剋，再用繁殖把好資質一代代傳下去！');b+=pTabs37();
  b+=PTAB37==='team'?pvTeam37():PTAB37==='tower'?pvTower37():PTAB37==='battle'?pvBattle37():PTAB37==='breed'?pvBreed37():PTAB37==='help'?pvHelp37():pvPets37();return {t:'寵物小屋',b}};
{const _vt=vTown;vTown=function(){let h=_vt.apply(this,arguments);try{if(!rule246())return h;const i=h.indexOf('<div class="grid2">'),j=i>=0?h.indexOf('</button></div>',i):-1;if(j>=0){const k=j+9;const egg=S.pbr37&&S.pbr37.egg&&(typeof authEconomyNow==='function'?authEconomyNow():Date.now())>=S.pbr37.egg.t;
  h=h.slice(0,k)+`<button class="fac" data-a="fac" data-v="pet37"><div class="pt">${art('npc_beth','貝絲','r34','mini')}</div><div><b>寵物小屋${egg||(S.pb37&&!S.pb37.end)?' <span class="tag new">!</span>':''}</b><span>寵物對戰・繁殖</span></div></button>`+h.slice(k)}}catch(e){}return h}}
{const _fac=ACT.fac;ACT.fac=function(v){if(v==='pet37'){PTAB37=S.pb37&&!S.pb37.end?'battle':PTAB37==='battle'?'tower':PTAB37}return _fac.apply(this,arguments)}}
