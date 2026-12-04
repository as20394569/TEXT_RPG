/* 大改版 V7.3（使用者企劃表 MMORPG ATB V7.3）
   - 行動制：狀態、冷卻、道具冷卻都以「受影響者自己的行動次數」計算（v6_skill.js stAdd/stTick 已改）
   - 自己行動前：持續傷害跳一次、自然回血回魔；暈眩＝跳過這次行動（仍算一次）
   - 技能配置：4 主動（含零 MP 基礎技）＋ 3 被動，3 組預設；每招最多 2 個自動條件
   - 範圍技（雙體／全體）、蓄力技、新技能效果、新被動
   - 1～4 隻怪：群體倍率、精英隊、首領召喚、伏擊行動條、獎勵合計（v7_map.js）
*/
/* ---------- 共用 ---------- */
const V7=true;
try{FK.push('ac','next','spoiled','summon7','xmul','gmul','dmul','grp7')}catch(e){}
/* v20.9：換目標時，怪物身上的所有資料都跟著牠走（CODE_AUDIT P0-3、P1-3、P2-2）。
   副目標物件只放怪物資料，所以「副目標有的欄位＋FK＋下列戰鬥中才出現的旗標」就是完整的怪物資料；玩家狀態（chg7、p6、psx…）永遠留在 B */
const FKX7=['uid6','lv','dr6Used','mresB6','p22','p23','p24','p34','gdA6','nextInf6','sm70','sm35','ph2','chg','chgSh','chgHp','chgNeed','brkN','brkP','brkFx','mid7','sumGone7','lastP6','fhit6','rage','sx','ac','acts6','mcd','phx6','pen6','st','fb','fshield','rtg','rtw','rta','rth'];
const FKNO7=new Set(['chg7','rt','log','adds','p6','psx','pcd6','fx','tot','auto','busy','menu','icd','acP','pops','ds','actor','preAc','preRes','ally']);
swapFoe=function(i){const a=B.adds[i];if(!a)return;const keys=new Set([...FK,...FKX7,...Object.keys(a)]);const cur={};for(const k of keys){if(FKNO7.has(k))continue;cur[k]=B[k];if(k in a)B[k]=a[k];else delete B[k]}for(const k in cur)if(cur[k]===undefined)delete cur[k];B.adds[i]=cur;B.fhp=null};
const aliveFoes7=()=>B?[B,...(B.adds||[])].filter(f=>f&&f.hp>0):[];
const nAlive7=()=>aliveFoes7().length;/* 召喚物也算敵人數（不給獎勵） */

/* ---------- 技能資料補欄位：目標、標籤、範圍、表上效果 ---------- */
const FX7={};/* 新技能（S7～S16 與沒有寫死的）效果，由表上文字解析 */
const TAGFX7=[['蓄力','big'],['範圍','whirl'],['灼燒','fire'],['減速','ice'],['中毒','stab'],['流血','slash'],['破甲','bash'],['護盾','aegis'],['治療','heal'],['回魔','heal'],['淨化','sanct'],['防禦','guard'],['聖印','holy'],['獵印','snipe'],['腐蝕','curse'],['穿透','pierce'],['迴避','stab'],['連擊','flurry'],['格擋','guard']];
function parseSkFx7(r){const t=r.fx||'',o={};let m;
  if((m=t.match(/附加([A-Z]+)(?:，機率(\d+)%)?/)))o.inf={id:m[1],p:m[2]?+m[2]/100:1};
  if((m=t.match(/跳傷倍率提高(\d+)%/)))o.dotAmp=+m[1]/100;
  if((m=t.match(/^自身([A-Z]+)$/)))o.self=m[1];
  if((m=t.match(/回最大HP(\d+)%/)))o.heal=+m[1]/100;
  if((m=t.match(/回最大MP(\d+)%/)))o.mp=+m[1]/100;
  if((m=t.match(/回實際HP傷害(\d+)%/)))o.ls=+m[1]/100;
  if((m=t.match(/清除(\d+)負面/)))o.cleanse=+m[1];
  if((m=t.match(/^對(.+?)敵增傷(\d+)%$/))){const st=stOf6(m[1].replace(/^已/,''));if(st)o.amp={st,v:+m[2]}}
  if((m=t.match(/^敵HP低於(\d+)%增傷(\d+)%$/)))o.amp={foeLt:+m[1],v:+m[2]};
  if((m=t.match(/^自身HP低於(\d+)%增傷(\d+)%$/)))o.amp={selfLt:+m[1],v:+m[2]};
  if((m=t.match(/^自身上次行動後受傷則增傷(\d+)%$/)))o.amp={last:'hurt',v:+m[1]};
  if((m=t.match(/^上次行動後格擋則增傷(\d+)%$/)))o.amp={last:'block',v:+m[1]};
  if((m=t.match(/^上次行動後迴避則增傷(\d+)%$/)))o.amp={last:'evade',v:+m[1]};
  if((m=t.match(/^上次行動觸發連擊則增傷(\d+)%$/)))o.amp={last:'combo',v:+m[1]};
  if((m=t.match(/^敵行動條退(\d+)百分點$/)))o.push=+m[1];
  if((m=t.match(/^本次穿透(\d+)百分點$/)))o.pen=+m[1];
  if(/本次蓄力，下次行動釋放/.test(t))o.charge=1;
  if((m=t.match(/^自身迴避\+(\d+)百分點，(\d+)次行動$/)))o.selfV={id:'EVAUP',v:+m[1],dur:+m[2]};
  if((m=t.match(/^自身格擋\+(\d+)百分點，(\d+)次行動$/)))o.selfV={id:'BLOCKUP',v:+m[1],dur:+m[2]};
  if((m=t.match(/^自身連擊率\+(\d+)百分點，(\d+)次行動$/)))o.selfV={id:'COMBOUP',v:+m[1],dur:+m[2]};
  return o}
(V6.SKILL||[]).forEach(r=>{const x=SK[r.id];if(!x)return;
  x.tg=r.tg||'單體';x.mx=r.mx||1;x.minE=r.minE||1;x.tags=(r.tags||[]).filter(t=>t&&t!=='None');x.pick=r.pick||'低HP';
  if(x.act&&!x.dmg&&r.pow>0&&r.dt==='無'){x.dmg={s:'MAG',p:r.pow/100,h:1};x.s='MAG';x.pow=r.pow/100;x.d=`魔法 ${r.pow}%`}
  if(x.act&&x.cd==null)x.cd=0;
  const n=+r.id.split('S')[1];if(n>=7||!FXA[r.id])FX7[r.id]=parseSkFx7(r);
  if(!FXA[r.id]){const hit=TAGFX7.find(([t])=>x.tags.includes(t));if(hit&&SKA[hit[1]])SKA[r.id]=SKA[hit[1]]}
  if(x.tg==='雙體'||x.tg==='全體')x.d+=`・${x.tg==='全體'?'全體':'兩個目標'}`;
  if(n===13&&FX7[r.id]&&FX7[r.id].charge)x.d=x.d.replace('，本次蓄力，下次行動釋放','，蓄力一次後釋放')});

/* ---------- 新被動（S14～S16） ---------- */
Object.assign(PSV,{
  J01S14:[{k:'bigdmg',v:6}],J01S15:[{k:'condmp',st:['ARMOR'],v:1}],J01S16:[{k:'drbuff',v:6}],
  J02S14:[{k:'dotk',st:['BURN'],v:10}],J02S15:[{k:'cond',st:SLOWK,v:8}],J02S16:[{k:'mp3',v:3}],
  J03S14:[{k:'pierce',v:5}],J03S15:[{k:'condcrit',st:SLOWK,v:4}],J03S16:[{k:'stat',key:'eva',v:3},{k:'stat',key:'spd',v:2}],
  J04S14:[{k:'cond',st:['SEAL'],v:6}],J04S15:[{k:'healsh',v:3,cd:2}],J04S16:[{k:'zmp',v:1}],
  J05S14:['J05S1','J05S3','J05S7','J05S9','J05S13'].map(sk=>({k:'skdmg',sk,v:6}))/* v22.9：盾擊精通只加「盾系」技能（名稱帶盾：盾劍擊、盾壁反擊、盾震、盾擊、盾衝），不再全技能 +6% */,J05S15:[{k:'evmp',ev:'block',v:1,gap:1}],J05S16:[{k:'counterAmp',v:10}],
  J06S14:[{k:'bigdmg',v:6}],J06S15:[{k:'lsamp',v:15}],J06S16:[{k:'lowhp',th:40,type:'crit',v:5}],
  J07S14:[{k:'dotk',st:['BURN'],v:12}],J07S15:[{k:'shamp',v:10}],J07S16:[{k:'mp3',v:4}],
  J08S14:[{k:'dotk',st:['POISON','CORRODE'],v:10}],J08S15:[{k:'lsamp',v:15}],J08S16:[{k:'debuffamp',v:6}],
  J09S14:[{k:'pierce',v:5}],J09S15:[{k:'condcrit',st:['MARK'],v:5}],J09S16:[{k:'execcd',th:30,v:10}],
  J10S14:[{k:'dotk',st:['BLEED'],v:10}],J10S15:[{k:'cond',st:['POISON'],v:6}],J10S16:[{k:'evmp',ev:'evade',v:1,gap:1}],
  J11S14:[{k:'cond',st:['JUDGE'],v:6}],J11S15:[{k:'cleansh',v:5,cd:2}],J11S16:[{k:'healmp',v:2,cd:2}],
  J12S14:['J12S1','J12S2','J12S3','J12S7','J12S8','J12S10','J12S11','J12S12','J12S13'].map(sk=>({k:'skdmg',sk,v:6}))/* 聖錘精通只加「戰錘打擊」技能，明列清單：聖錘擊、裁決錘、庇護打擊、地震錘、橫錘、治療擊、破甲錘、反擊錘、重裁決（九招都是物理、吃物攻的戰錘揮擊）；聖盾術（J12S9，純護盾、無傷害）不算 */,J12S15:[{k:'shamp',v:10}],J12S16:[{k:'evmp',ev:'block',v:1,gap:1}],
  J13S14:[{k:'stat',key:'double',v:2}],J13S15:[{k:'combomp',v:1}],J13S16:[{k:'stat',key:'spd',v:2},{k:'skdmg',sk:'J13S2',v:4}]});

/* ---------- 技能配置：4 主動（含基礎技）＋ 3 被動，3 組預設 ---------- */
const CONDS7=[['ALWAYS','無條件'],['HP_LOW','自身 HP 低於',60],['MP_LOW','自身 MP 低於',30],['ENEMY_HP_LOW','敵 HP 低於',30],['STATUS_MISSING','敵身上沒有主要狀態'],['STATUS_PRESENT','敵身上有主要狀態'],
  ['SELF_STATUS_MISSING','自身沒有這招的增益'],['SHIELD_LOW','自身護盾低於',5],['PREVIOUS_BLOCK','上次行動後格擋過'],['PREVIOUS_EVADE','上次行動後迴避過'],['MP_RESERVE','放完後 MP 仍高於',20],['ENEMY_COUNT','敵人至少',2]];
const COND7=Object.fromEntries(CONDS7.map(c=>[c[0],c]));
const baseSk7=()=>jobSk6(null,true)[0];
/* 這招的「主要狀態」：條件 STATUS_* 用 */
function skSt7(k){const f=FX7[k];if(f&&f.inf)return STALIAS[f.inf.id]||f.inf.id;if(f&&f.amp&&f.amp.st)return f.amp.st[0];
  return ({J01S2:'ARMOR',J05S2:'ARMOR',J12S2:'ARMOR',J02S2:'BURN',J07S2:'BURN',J02S3:'FROST',J03S3:'SLOW',J04S2:'SEAL',J11S2:'JUDGE',J08S2:'CORRODE',J09S3:'MARK',J10S2:'POISON'})[k]||null}
function skSelfSt7(k){const f=FX7[k];if(f&&f.self)return f.self;if(f&&f.selfV)return f.selfV.id;return selfSt6(k)||null}
function recoLoad7(j){j=j||job6();const jn=JOBN[j],L=(V6.LOAD||[]).find(r=>r.job===jn&&r.style==='均衡')||{a:[],p:[]};const ok=k=>SK[k]&&skOk6(k);
  const acts=jobSk6(j,true).map(k=>k.id),pas=jobSk6(j,false).map(k=>k.id),base=acts[0];
  const a=[...L.a.filter(k=>k!==base&&ok(k)),...acts.filter(k=>k!==base&&ok(k)&&SK[k].dmg)].filter((k,i,A)=>A.indexOf(k)===i).slice(0,3);
  for(const k of acts)if(a.length<3&&k!==base&&ok(k)&&!a.includes(k))a.push(k);
  const p=[...L.p.filter(ok),...pas.filter(ok)].filter((k,i,A)=>A.indexOf(k)===i).slice(0,3);
  const c={};a.forEach(k=>{const st=skSt7(k),ss=skSelfSt7(k);c[k]=[];if(SK[k].tg==='全體'||SK[k].tg==='雙體')c[k].push({t:'ENEMY_COUNT',v:2});
    else if(st)c[k].push({t:'STATUS_MISSING'});else if(ss)c[k].push({t:'SELF_STATUS_MISSING'});else if(SK[k].heal||FX7[k]&&FX7[k].heal)c[k].push({t:'HP_LOW',v:60});
    if((SK[k].mp||0)>0)c[k].push({t:'MP_RESERVE',v:20});c[k]=c[k].slice(0,2)});
  return {a,p,c}}
function lo7(){if(!S)return null;const j=job6();S.lo7=S.lo7&&S.lo7.j===j?S.lo7:{j,cur:0,sets:[recoLoad7(j),recoLoad7(j),recoLoad7(j)]};const L=S.lo7;
  /* 新解鎖的技能：空欄自動補上 */
  const st=L.sets[L.cur];st.a=(st.a||[]).filter(k=>SK[k]&&SK[k].c===j&&skOk6(k)&&k!==baseSk7().id);st.p=(st.p||[]).filter(k=>SK[k]&&SK[k].c===j&&skOk6(k));st.c=st.c||{};
  if(st.a.length<3){const r=recoLoad7(j);for(const k of r.a)if(st.a.length<3&&!st.a.includes(k)){st.a.push(k);st.c[k]=r.c[k]||[]}}
  if(st.p.length<3){const r=recoLoad7(j);for(const k of r.p)if(st.p.length<3&&!st.p.includes(k))st.p.push(k)}
  return st}
/* 戰鬥指令列：優先順序 1～3，基礎技最後兜底 */
battleSkills=function(){const L=lo7();const b=baseSk7();return [...(L?L.a:[]),b?b.id:null].filter(Boolean)};
mySkills=function(){return jobSk6(null,true).filter(k=>skOk6(k.id)).map(k=>k.id)};
const pasOn7=k=>{const L=lo7();return !!L&&L.p.includes(k)};
/* 被動只算配置的 3 個 */
/* v21.3：明確 ID 映射的天賦（不再依賴文字解析） */
const TALID7={T0532:n=>({k:'counterCdn',sk:'J05S6',th:[4,3,2][Math.max(1,Math.min(3,n))-1]})};
effs6=function(){if(!S)return [];const j=job6(),L=lo7(),key=j+'|'+S.lv+'|'+JSON.stringify(S.tal||{})+'|'+(L?L.p.join(','):'')+'|'+JSON.stringify(S.spec||{})+'|'+(rule246()?6:5)+'|'+JSON.stringify(S.skm||{});if(EFC&&EFCK===key)return EFC;const out=[];
  for(const k of jobSk6(j,false))if(skOk6(k.id)&&pasOn7(k.id))(PSV[k.id]||[]).forEach(e=>out.push(Object.assign({from:k.id},e)));
  for(const t of TALS()){const n=(S.tal||{})[t.id]||0;if(!n)continue;for(const e of TALID7[t.id]?[TALID7[t.id](n)]:talFx6(j,t,n)){e.from=t.id;e.lim=t.lim;out.push(e)}}   /* v24.6 終極天賦：「；」兩段各自生效（talFx6） */
  try{if(typeof specEffs6==='function')for(const e of specEffs6())out.push(e)}catch(e){}
  EFC=out;EFCK=key;return out};

/* ---------- 自動條件 ---------- */
function condOk7(k,c){if(!c||!c.t||c.t==='ALWAYS')return true;const s=rtS6(),v=c.v!=null?c.v:(COND7[c.t]||[])[2],P=B.p6||{};
  switch(c.t){
    case 'HP_LOW':return S.hp<s.HP*v/100;
    case 'MP_LOW':return S.mp<s.MP*v/100;
    case 'ENEMY_HP_LOW':return B.hp<B.max*v/100;
    case 'STATUS_MISSING':{const st=skSt7(k);return !st||!stHas(B,st)}
    case 'STATUS_PRESENT':{const st=skSt7(k);return !!st&&stHas(B,st)}
    case 'SELF_STATUS_MISSING':{const st=skSelfSt7(k);return !st||!stHas('p',st)}
    case 'SHIELD_LOW':{const x=B.psx&&B.psx.SHIELD;return !(x&&stHas('p','SHIELD')&&(x.amt||0)>=s.HP*v/100)}
    case 'PREVIOUS_BLOCK':return !!P.lb;
    case 'PREVIOUS_EVADE':return !!P.le;
    case 'MP_RESERVE':return S.mp-mpCost6(k)>=s.MP*v/100;
    case 'ENEMY_COUNT':return nAlive7()>=v}
  return true}
function skUsable7(k){const x=SK[k];if(!x||!skReady6(k))return false;if(x.tg==='全體'||x.tg==='雙體'){if(nAlive7()<Math.max(2,x.minE||2)&&!(lo7().c[k]||[]).some(c=>c.t==='ALWAYS'))return false}
  return (lo7().c[k]||[]).every(c=>condOk7(k,c))}
/* 目標：預設剩餘 HP 最低；自動戰鬥會先把目標換到主位 */
function pickTgt7(){const L=aliveFoes7();if(L.length<2)return;let best=L[0];for(const f of L)if(f.hp<best.hp)best=f;if(best===B)return;const i=(B.adds||[]).indexOf(best);if(i>=0){swapFoe(i);B.fhp=null;if(B.rt)B.rt.vhT=0}}

/* ---------- 自己的行動：前後結算 ---------- */
function pPre7(){if(!B||!B.rt)return 'ok';if(B.preAc===acOf('p'))return B.preRes||'ok';B.preAc=acOf('p');B.actor='p';
  B.p6=B.p6||{nx:[],once:{},tcd:0,seq:[],third:{},mpUse:0};
  stTick('p');const s=rtS6();
  if(S.hp>0){const rg=Math.min(3,s.REGEN||0);if(rg>0&&!stHas('p','BURN')){const h=Math.max(1,Math.round(s.HP*rg/100*.5*(stHas('p','SAPPED')?.5:1)));/* v21.2：自然回復 ×0.5 */S.hp=Math.min(s.HP,S.hp+h)}
    const mr=Math.min(3,s.MREGEN||0);if(mr>0)S.mp=Math.min(s.MP,S.mp+Math.max(1,Math.round(s.MP*mr/100)))}
  if(S.hp<=0){B.preRes='dead';if(typeof rtLose==='function')rtLose();return 'dead'}
  if(stHas('p','STUN')){B.preRes='skip';blog(you('你動彈不得'));return 'skip'}
  B.preRes='ok';return 'ok'}
function pPost7(){if(!B)return;const P=B.p6||{};P.lb=P.nb||0;P.le=P.ne||0;P.lh=P.nh||0;P.lc=P.nc||0;P.nb=P.ne=P.nh=P.nc=0;P.mpAct=0;P.trigAct=0;P.cmb=0;/* v21.4：J13S15 連擊回魔每兩次玩家行動之間最多一次 */
  B.acP=(B.acP||0)+1;B.actor=null;B.preAc=-1}
/* 只有真的出手才結算；MP 不足等失敗不算行動 */
{const _pa=pAct;pAct=function(type,arg){if(!B||!B.rt)return _pa.apply(this,arguments);
  const pre=pPre7();if(pre==='dead')return true;
  if(pre==='skip'){B.rt.pg=0;pPost7();render();return true}
  if(B.chg7&&type!=='flee'){const k=B.chg7;B.chg7=null;const r=relCharge7(k);pPost7();if(B&&B.rt){rtAfterP('skill')}return r}
  if(type==='skill'&&B.auto&&SK[arg]&&(SK[arg].tg==='單體'))pickTgt7();
  B.actor='p';const r=_pa.apply(this,arguments);if(r===false){B.actor=null;return r}if(B)pPost7();return r}}
/* 格擋按鈕也算一次行動 */
{const _rd=rtDo;rtDo=function(c){if(B&&B.rt&&c==='@parry'){const pre=pPre7();if(pre==='dead')return;if(pre==='skip'){B.rt.pg=0;pPost7();render();return}const r=_rd.apply(this,arguments);pPost7();return r}return _rd.apply(this,arguments)}}

/* ---------- 蓄力技：這次付 MP、預告，下一次自己行動強制放出（暈眩不取消） ---------- */
function relCharge7(k){const x=SK[k];if(!x||!B)return false;B.actor='p';
  /* v20.9：蓄力放出走一般技能的完整流程（增傷、連擊、吸血、觸發、回魔），只是不再扣 MP、不重算冷卻（CODE_AUDIT P1-5） */
  B.chgRel=k;try{useSkill6(k,rtS6())}finally{if(B)B.chgRel=null}if(B&&B.hp<=0)winSoon(2300);return true}

/* ---------- 新技能的增傷／穿透／爆擊（useSkill6 會呼叫） ---------- */
function lastOk7(w){const P=B&&B.p6||{};return w==='hurt'?!!P.lh:w==='block'?!!P.lb:w==='evade'?!!P.le:w==='combo'?!!P.lc:false}
function skAmp7(k,f){f=f||B;const x=SK[k],o=FX7[k],s=rtS6();let a=0;
  if(o&&o.amp){const A=o.amp;if(A.st&&A.st.some(t=>stHas(f,t)))a+=A.v;if(A.foeLt&&f.hp<f.max*A.foeLt/100)a+=A.v;if(A.selfLt&&S.hp<s.HP*A.selfLt/100)a+=A.v;if(A.last&&lastOk7(A.last))a+=A.v}
  for(const e of effK('tagdmg'))if(x&&x.tags&&x.tags.includes(e.tag))a+=e.v;
  for(const e of effK('bigdmg'))if(x&&x.dmg&&x.pow>=1.5)a+=e.v;
  for(const e of effK('alldmg'))if(x&&x.dmg&&(!e.s||x.s===e.s))a+=e.v;
  for(const e of effK('drbuff'))if(stHas('p','GUARD')||stHas('p','POST'))a+=e.v;
  for(const e of effK('debuffamp'))if(stList(f).some(id=>STX[id]&&STX[id].bad))a+=e.v;
  return a}
function skPen7(k){const o=FX7[k];return (o&&o.pen?o.pen:0)+pierce7(k)}
/* v21.3：穿刺技能物防穿透（J03S14、J09S14）只套物理且傷害標籤為 PIERCE 的技能（傷害標籤規則：弓、匕首＝穿刺） */
function pierce7(k){const x=SK[k];if(!x||!x.dmg||x.s==='MAG'||dmgTag6(k)!=='PIERCE')return 0;return effSum('pierce')}
function skCrit7(f){let c=0;for(const e of effK('condcrit'))if(e.st.some(t=>stHas(f,t)))c+=e.v;return c}
function skCd7(f){let c=0;for(const e of effK('execcd'))if(f.hp<f.max*e.th/100)c+=e.v;return c}
const dotK7=id=>effs6().filter(e=>e.k==='dotk'&&e.st.includes(id)).reduce((a,e)=>a+e.v,0);

/* 新技能的附加效果：每個命中的目標各自判定狀態；自身效果只做一次 */
function fx7Apply(k,s,d,ps,hit,f){const o=FX7[k];if(!o)return;const T=f||B;
  if(o.inf&&hit&&T&&T.hp>0&&Math.random()<o.inf.p){const id=STALIAS[o.inf.id]||o.inf.id,D=STX[id]||{};const src=D.dot==='mag'?{mag:s.MAG}:D.dot?{atk:s.ATK}:null;
    const amp=(o.dotAmp||0)+(effSum('skdot',k)+(rtS6().DOT||0)+dotK7(id)+(id==='POISON'?effSum('dotst'):0))/100;if(stAdd(T,id,src?{src,amp,dur:durOf6(k,D.dur||2)}:{dur:durOf6(k,D.dur||2)}))ps.push(`${T===B?'敵人':T.name}陷入${D.n||id}`)}
  if(o.push&&hit&&T){if(T===B)B.rtg=Math.max(0,(B.rtg||0)-o.push);else T.rtg=Math.max(0,(T.rtg||0)-o.push)}
  if(f&&f!==B)return;
  if(o.self){const id=o.self;if(id==='SHIELD'){const a=s.HP*.12*(1+(effSum('skshield',k)+effSum('shamp'))/100);stAdd('p','SHIELD',{amt:a,dur:durOf6(k,2)});ps.push('獲得護盾')}else{stAdd('p',id,{dur:durOf6(k,2)});ps.push((STX[id]||{}).n||id)}}
  if(o.selfV){stAdd('p',o.selfV.id,{v:o.selfV.v,dur:durOf6(k,o.selfV.dur)});ps.push((STX[o.selfV.id]||{}).n+'提升')}
  if(o.heal)heal6(k,o.heal,0,s,ps);
  if(o.mp){const m=Math.round(s.MP*o.mp);S.mp=Math.min(s.MP,S.mp+m);ps.push(`回復 ${m} MP`)}
  if(o.ls)ls7Rate(o.ls*100);/* v21.3：改走統一吸血流程 ls7Fin（v6_skill.js） */
  if(o.cleanse){let n=0;for(const id of stList('p'))if(n<o.cleanse&&STX[id]&&STX[id].bad&&id!=='STUN'){stClear('p',id);n++}if(n){ps.push(`解除 ${n} 個負面`);trig6('cleanse',{sk:k});cleansh7()}}}
function cleansh7(){const s=rtS6(),P=B.p6;for(const e of effK('cleansh')){if((P['c_'+e.from]||-9)>acOf('p'))continue;P['c_'+e.from]=acOf('p')+e.cd+1;stAdd('p','SHIELD',{amt:s.HP*e.v/100,dur:2})}}
/* 有效治療後：護盾、回魔（各有 2 次行動冷卻） */
{const _h=heal6;heal6=function(k,pct,magR,s,ps){const real=_h.apply(this,arguments);if(real>0&&B&&B.p6){const P=B.p6;
  for(const e of effK('healsh')){if((P['h_'+e.from]||-9)>acOf('p'))continue;P['h_'+e.from]=acOf('p')+e.cd+1;stAdd('p','SHIELD',{amt:s.HP*e.v/100*(1+effSum('shamp')/100),dur:2})}
  for(const e of effK('healmp')){if((P['m_'+e.from]||-9)>acOf('p'))continue;P['m_'+e.from]=acOf('p')+e.cd+1;S.mp=Math.min(s.MP,S.mp+Math.round(s.MP*e.v/100))}}return real}}
/* 零 MP 以外的第三次施放回魔；連擊命中回魔；對指定狀態命中回魔（每次行動一次） */
function afterCast7(k,s,hitOk){const P=B.p6;if(mpCost6(k)>0){P.nz=(P.nz||0)+1;if(P.nz%3===0)for(const e of effK('mp3'))S.mp=Math.min(s.MP,S.mp+Math.round(s.MP*e.v/100))}
  if(hitOk&&!P.mpAct)for(const e of effK('condmp'))if(e.st.some(t=>stHas(B,t))){S.mp=Math.min(s.MP,S.mp+Math.max(1,Math.round(s.MP*e.v/100)));P.mpAct=1}}
function onCombo7(){const P=B.p6,s=rtS6();P.nc=1;if(!P.cmb){for(const e of effK('combomp'))S.mp=Math.min(s.MP,S.mp+Math.max(1,Math.round(s.MP*e.v/100)));P.cmb=1}}
/* 格擋／迴避／受傷：記下「上次行動後」旗標 */
{const _ob=onBlock6;onBlock6=function(){if(B&&B.p6)B.p6.nb=1;return _ob.apply(this,arguments)}}
{const _oe=onEvade6;onEvade6=function(){if(B&&B.p6)B.p6.ne=1;return _oe.apply(this,arguments)}}
{const _oh=onHurt6;onHurt6=function(d){if(B&&B.p6&&d>0)B.p6.nh=1;return _oh.apply(this,arguments)}}

/* ---------- 範圍技：主目標之外的目標（每個目標各自命中、爆擊、狀態） ---------- */
function aoeTargets7(k){const x=SK[k];if(!x||!(x.tg==='雙體'||x.tg==='全體'))return [];const L=(B.adds||[]).filter(f=>f.hp>0).sort((a,b)=>a.hp-b.hp);return x.tg==='雙體'?L.slice(0,1):L.slice(0,3)}
function aoeHit7(k,s,amp,pen,cr,cdB,ps){let tot=0;const x=SK[k];
  const tB=tgtAmp6(k,B);for(const f of aoeTargets7(k)){const r=hitFoe(x.s,x.pow,{skill:1,tag:dmgTag6(k),amp:amp+skAmp7(k,f)-skAmp7(k,B)+tgtAmp6(k,f)-tB,pen,cr:cr+skCrit7(f)-skCrit7(B),cd:cdB,tgt:f});tot+=r.d;if(!r.miss&&B.ls7)B.ls7.d+=r.d;
    if(r.miss)ps.push(`${f.name} 閃開了`);else{f.rth=performance.now()+450;(B.pops=B.pops||[]).push({d:r.d,k:r.cr?'爆擊':'',f});fx7Apply(k,s,r.d,ps,true,f);
      /* 範圍技對副目標也附加原本的狀態（破甲、灼燒…） */
      try{skFx6sub7(k,s,f,ps)}catch(e){}
      if(f.hp<=0)blog(`${f.name} 倒下了`)}}
  return tot}
/* 舊技能（S1～S6）的敵方狀態：只用在範圍技的副目標（目前只有新技能是範圍技，保留給之後） */
function skFx6sub7(){}

/* ---------- 自動戰鬥：依優先序、條件、MP、冷卻，第一個能用的就放；基礎技兜底 ---------- */
autoAct=function(){if(!B||B.busy||!B.auto)return;if(B.rt&&(B.rt.pg<100||B.rt.done))return;if(MODAL&&MODAL.k==='foe')return;
  const s=rtS6(),hpR=S.hp/s.HP;
  if(B.chg7)return pAct('skill',B.chg7);
  /* 道具：HP 低於 30% 用回復藥（占一次行動） */
  if(hpR<.3&&itemReady7()){const p=potBest('hp');if(p&&pAct('item',p)!==false)return}
  const L=battleSkills(),base=L[L.length-1];
  for(const k of L.slice(0,-1))if(skUsable7(k))return pAct('skill',k);
  pAct('skill',base)};
const itemReady7=()=>!B||!(B.icd>acOf('p'));

/* ---------- 道具冷卻：自己的行動數 ---------- */
{const _ui=useItem6;useItem6=function(k,inB){if(inB&&B&&B.rt){const it=ITEMS[k];if(B.icd>acOf('p')){toast(`藥品冷卻中（${B.icd-acOf('p')} 次行動）`);return false}
    const ic=B.icd;B.icd=-1;const r=_ui.apply(this,arguments);if(r!==false)B.icd=acOf('p')+(it&&it.cd||5)+1;else B.icd=ic;return r}return _ui.apply(this,arguments)}}

/* ---------- 行動條：開場雙方 0；伏擊時敵人 20% ---------- */
{const _ri=rtInit;rtInit=function(){_ri.apply(this,arguments);if(!B||!B.rt)return;const amb=!!B.amb7;B.rt.pg=0;B.rt.t=Math.min(B.rt.t,-.4);
  B.rtg=amb?20:0;(B.adds||[]).forEach(f=>{f.rtg=amb?20:0});B.acP=0;B.ac=0;(B.adds||[]).forEach(f=>f.ac=0)}}

/* ---------- 初始職業屬性（企劃表 V7.3）：轉職保留 ---------- */
try{for(const [jn,v] of Object.entries(V6.INIT||{})){const c=JOBK[jn];if(!CLS[c])continue;CLS[c].base={STR:v[0],VIT:v[1],INT:v[2],DEX:v[3],LUK:v[4]}}}catch(e){}

/* ---------- 技能配置畫面 ---------- */
let LOUI=null;/* {k:'a'|'p'|'c', i, ci} 正在挑的欄位 */
const CONDOPT7=[['ALWAYS'],['HP_LOW',30],['HP_LOW',50],['HP_LOW',70],['MP_LOW',20],['MP_LOW',40],['ENEMY_HP_LOW',30],['ENEMY_HP_LOW',50],['STATUS_MISSING'],['STATUS_PRESENT'],['SELF_STATUS_MISSING'],
  ['SHIELD_LOW',5],['SHIELD_LOW',10],['PREVIOUS_BLOCK'],['PREVIOUS_EVADE'],['MP_RESERVE',10],['MP_RESERVE',20],['MP_RESERVE',30],['ENEMY_COUNT',2],['ENEMY_COUNT',3]];
const condTx7=c=>{if(!c)return '＋條件';const d=COND7[c.t];if(!d)return c.t;return d[2]!=null?`${d[1]} ${c.v!=null?c.v:d[2]}${c.t==='ENEMY_COUNT'?' 隻':'%'}`:d[1]};
const skIco7=k=>`<span class="ico c2">${icon(skIcK6(k),ic('skill'))}</span>`;
function loPanel7(inModal){const L=lo7(),b=baseSk7(),cur=S.lo7.cur;if(!L)return '';
  const tabs=`<div class="chips">${[0,1,2].map(i=>`<button class="chip ${cur===i?'on':''}" data-a="lo7set" data-v="${i}">配置 ${i+1}</button>`).join('')}</div>`;
  const aRow=(k,i)=>{const x=SK[k],cs=L.c[k]||[];return `<div class="item lo7"><b class="lo7n">${i+1}</b><button class="lo7s" data-a="lo7pick" data-v="a|${i}">${k?skIco7(k)+`<span>${esc(x.n)}<small>${x.mp?'MP '+mpCost6(k):''}${x.cd?'・冷卻 '+x.cd:''}${x.tg&&x.tg!=='單體'?'・'+x.tg:''}</small></span>`:'<span class="sub">空</span>'}</button>
     ${k?`<span class="lo7c">${[0,1].map(ci=>`<button class="chip ${cs[ci]?'on':''}" data-a="lo7pick" data-v="c|${i}|${ci}">${esc(condTx7(cs[ci]))}</button>`).join('')}</span>`:''}</div>`};
  const a=[0,1,2].map(i=>aRow(L.a[i],i)).join('');
  const base=b?`<div class="item lo7"><b class="lo7n">底</b><span class="lo7s">${skIco7(b.id)}<span>${esc(b.n)}<small>零 MP・前面都不能用時放</small></span></span></div>`:'';
  const p=`<div class="lo7p">${[0,1,2].map(i=>{const k=L.p[i];return `<button class="lo7s" data-a="lo7pick" data-v="p|${i}">${k?skIco7(k)+`<span>${esc(SK[k].n)}<small>${esc(SK[k].fx||'')}</small></span>`:'<span class="sub">空</span>'}</button>`}).join('')}</div>`;
  return `${tabs}<div class="lbl">主動（由上往下，第一個符合條件的就放）</div><div class="list">${a}${base}</div><div class="lbl">被動（3 個）</div>${p}${inModal?'':''}`}
function loPicker7(){const L=lo7(),j=job6(),u=LOUI;if(!u)return '';
  if(u.k==='c'){const k=L.a[u.i];return `<div class="lbl">【${esc(SK[k].n)}】條件 ${u.ci+1}</div><div class="chips">${CONDOPT7.map(([t,v])=>`<button class="chip" data-a="lo7cond" data-v="${t}|${v==null?'':v}">${esc(condTx7({t,v}))}</button>`).join('')}<button class="chip" data-a="lo7cond" data-v="">清除</button></div>`}
  const act=u.k==='a',b=baseSk7(),own=act?L.a:L.p;
  const list=jobSk6(j,act).filter(k=>(!act||k.id!==b.id));
  return `<div class="lbl">選擇${act?'主動':'被動'}（第 ${u.i+1} 格）</div><div class="list">${list.map(k=>{const ok=skOk6(k.id),on=own.includes(k.id);return `<button class="item ${ok?'':'off'}" data-a="lo7put" data-v="${k.id}" ${ok?'':'disabled'}>${skIco7(k.id)}<span class="grow"><b>${esc(k.n)}${on?'<small class="sktag eq">配置中</small>':ok?'<small class="sktag ok">可配置</small>':`<small class="sktag lk">Lv.${k.lv} 解鎖（目前 Lv.${S.lv}）</small>`}</b><span class="sub">${esc(k.d||k.fx||'')}</span>${act?`<span class="sub">${k.mp?'MP '+(ok?mpCost6(k.id):k.mp):'不耗 MP'}・${k.cd?'冷卻 '+k.cd+' 次行動':'無冷卻'}・對象：${esc(k.tg||'單體')}</span>`:'<span class="sub">被動：配置後常駐生效</span>'}</span></button>`}).join('')}</div>`}
MV.lo7=()=>({t:'技能配置',b:B?'<p class="sub">戰鬥中不能更換。</p>'+loPanel7(1):loPanel7(1)+loPicker7()});
Object.assign(ACT,{
  lo7set(v){if(B)return;lo7();S.lo7.cur=+v;LOUI=null;EFC=null;save();drawModal();render()},
  lo7pick(v){if(B)return;const [k,i,ci]=String(v).split('|');LOUI={k,i:+i,ci:ci!=null?+ci:0};if(MODAL&&MODAL.k==='lo7')drawModal();else openM('lo7')},
  lo7put(k){if(B||!LOUI)return;const L=lo7(),own=LOUI.k==='a'?L.a:L.p,i=LOUI.i,j=own.indexOf(k);if(j>=0&&j!==i){own[j]=own[i]}own[i]=k;
    if(LOUI.k==='a'){L.c[k]=L.c[k]||recoLoad7().c[k]||[]}const fl=own.filter(Boolean);own.length=0;own.push(...fl);LOUI=null;EFC=null;save();drawModal();render()},
  lo7cond(v){if(B||!LOUI)return;const L=lo7(),k=L.a[LOUI.i];if(!k)return;const cs=L.c[k]=L.c[k]||[];if(!v){cs.splice(LOUI.ci,1)}else{const [t,x]=v.split('|');cs[LOUI.ci]={t,v:x===''?undefined:+x}}
    L.c[k]=cs.filter(Boolean).slice(0,2);LOUI=null;save();drawModal();render()}});
/* 角色頁「技能」分頁：上方放配置 */
{const _sk=skTab6;skTab6=function(){return `<div class="panel"><h3>技能配置<button class="btn sm" style="float:right" data-a="openM" data-v="lo7">調整</button></h3>${loPanel7(0)}</div>`+_sk.apply(this,arguments)}}
(()=>{const st=document.createElement('style');st.textContent=`.lo7{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.lo7n{width:18px;text-align:center;color:var(--gold,#d9ae4c)}
.lo7s{display:flex;align-items:center;gap:6px;flex:1;min-width:0;background:none;border:0;color:inherit;text-align:left;padding:2px}.lo7s span{display:flex;flex-direction:column;min-width:0}.lo7s small{font-size:10.5px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lo7c{display:flex;gap:4px;width:100%;padding-left:24px}.lo7c .chip{font-size:11px;padding:2px 8px}.lo7p{display:grid;grid-template-columns:1fr;gap:4px}.lo7p .lo7s{border:1px solid var(--line,#444);border-radius:10px;padding:5px 8px}`;document.head.appendChild(st)})();

/* ---------- V7.6.3 自動補給：節省／均衡／安全／自訂／關閉；最低金幣保留（全自動回城補藥用） ----------
   順序：必要防禦（rtAuto 原有判定，成功率不變）→ 蓄力釋放 → 有效治療 → 生命藥 → 魔力藥 → 技能。
   共用道具冷卻沿用 B.icd；生命藥冷卻依模式，魔力藥 10。 */
const SUP7={'節省':{hp:.3,mp:0,cd:5},'均衡':{hp:.45,mp:.15,cd:5},'安全':{hp:.45,mp:.25,cd:4}};   /* 3.0.3：藥水冷卻減半 */
const SUP7M=['關閉','節省','均衡','安全','自訂'];
const supCl7=(v,a,b,d)=>{v=+v;return isFinite(v)?Math.min(b,Math.max(a,v)):d};
function supCfg7(){const o=(S&&S.sup7)||{},m=SUP7M.includes(o.mode)?o.mode:'均衡';   /* 3.0.3：預設改均衡（HP 低於 45% 喝） */if(m==='關閉')return {mode:m,off:1,hp:0,mp:0,cd:5};
  if(m==='自訂')return {mode:m,hp:supCl7(o.hp,.1,.9,.45),mp:supCl7(o.mp,0,.9,.15),cd:Math.round(supCl7(o.cd,3,6,5))};return Object.assign({mode:m},SUP7[m])}
function supKeep7(){const o=(S&&S.sup7)||{};return o.keep!=null&&isFinite(+o.keep)?Math.max(0,Math.floor(+o.keep)):S.lv*12}
const healK7=k=>{const x=SK[k];return !!x&&x.act&&(!!x.heal||k==='J04S3'||k==='J11S3'||!!(FX7[k]&&FX7[k].heal))};
/* 有效治療：缺血量至少達預估治療量 70%，或危急（HP<30%） */
function healOk7(k,s){if(S.hp<s.HP*.3)return true;const x=SK[k]||{},p=k==='J04S3'?.08:k==='J11S3'?.10:(typeof x.heal==='number'?x.heal:(FX7[k]&&FX7[k].heal)||.1);
  const est=s.HP*p*(1+Math.min(30,s.HEALP||0)/100)*healInM6();return s.HP-S.hp>=est*.7}
const potHP7=k=>((ITEMS[k]||{}).use||{}).v6==='恢復最大HP';
autoAct=function(){if(!B||B.busy||!B.auto)return;if(B.rt&&(B.rt.pg<100||B.rt.done))return;if(MODAL&&MODAL.k==='foe')return;
  const s=rtS6(),hpR=S.hp/s.HP,mpR=S.mp/s.MP,C=supCfg7();
  if(B.chg7)return pAct('skill',B.chg7);
  const L=battleSkills(),base=L[L.length-1],th=C.off?.3:C.hp;
  if(hpR<th){const hk=L.slice(0,-1).find(k=>healK7(k)&&skUsable7(k)&&healOk7(k,s));if(hk)return pAct('skill',hk);
  }
  /* v23.1 共用冷卻的喝藥優先序：HP<25% 先生命藥；否則 MP 低於門檻且付不起最便宜的技能時先魔力藥；其餘依設定（生命藥→魔力藥）。
     缺口不到藥水回復量一半不喝（HP<25% 例外），滿的不喝。回復量、冷卻、行動消耗都不變。 */
  if(!C.off&&itemReady7()){const pv=p=>p?(ITEMS[p].use.v||0)/100:0,hp=potBest('hp'),mp=potBest('mp'),crit=hpR<.40;   /* v23.1.1：HP 低於 40% 一律先生命藥水；HP 不低於 40% 才允許因 MP 不足先喝魔力藥水 */
    const wH=!!hp&&hpR<th&&(crit||1-hpR>=pv(hp)*.5),wM=!!mp&&C.mp>0&&mpR<C.mp&&1-mpR>=pv(mp)*.5;
    const cs=L.slice(0,-1).map(k=>mpCost6(k)).filter(c=>c>0),starve=cs.length>0&&S.mp<Math.min.apply(null,cs);
    const ord=wM&&starve&&!(crit&&wH)?[mp,wH?hp:null]:[wH?hp:null,wM?mp:null];
    for(const p of ord)if(p&&pAct('item',p)!==false)return}
  for(const k of L.slice(0,-1))if(skUsable7(k))return pAct('skill',k);
  pAct('skill',base)};
/* 生命藥冷卻依模式（共用冷卻），其餘道具沿用 it.cd（3.0.3：預設 5） */
{const _ui=useItem6;useItem6=function(k,inB){const r=_ui.apply(this,arguments);try{if(r!==false&&inB&&B&&B.rt&&B.icd>acOf('p')){const C=supCfg7();B.icd=acOf('p')+(potHP7(k)?C.cd:((ITEMS[k]||{}).cd||5))+1}}catch(e){}return r}}
function supPanel7(){const C=supCfg7(),o=S.sup7||{},pc=v=>Math.round(v*100),kp=supKeep7();
  return `<div class="panel"><h3>自動補給</h3><p class="sub">自動戰鬥時的喝藥規則。會先防禦大招、先用有效的治療技能，最後才喝藥。</p>
    <div class="row wrap">${SUP7M.map(m=>`<button class="btn grow${C.mode===m?' pri':''}" data-a="supMode" data-v="${m}">${m}</button>`).join('')}</div>
    <p class="sub">${C.off?'不自動喝藥（治療技能仍會在危急時使用）。':`生命藥：HP 低於 ${pc(C.hp)}%（冷卻 ${C.cd} 次行動）・魔力藥：${C.mp?`MP 低於 ${pc(C.mp)}%（冷卻 10 次行動）`:'關閉'}`}</p>
    <p class="sub">兩種藥水共用冷卻。HP 低於 40% 時先喝生命藥水；HP 在 40% 以上、魔力低到放不出技能時，才會先喝魔力藥水。${C.mode==='節省'?'<b>「節省」模式不會自動喝魔力藥水</b>，需要請改用均衡、安全或自訂。':''}</p>
    ${C.mode==='自訂'?`<div class="row wrap"><label class="grow">HP%<input id="supHp" type="number" min="10" max="90" value="${pc(C.hp)}" style="width:64px"></label><label class="grow">MP%<input id="supMp" type="number" min="0" max="90" value="${pc(C.mp)}" style="width:64px"></label><label class="grow">生命藥冷卻<input id="supCd" type="number" min="3" max="6" value="${C.cd}" style="width:64px"></label></div>`:''}
    <div class="row" style="margin-top:6px"><label class="grow">最低金幣保留（一鍵補給不會花到低於此數）<input id="supKeep" type="number" min="0" value="${kp}" style="width:96px"></label><button class="btn" data-a="supSet">儲存</button></div>
    ${o.keep==null?`<p class="sub">目前為預設值（等級×12）。</p>`:''}</div>`}
{const _st=MV.settings;MV.settings=function(){const o=_st.apply(this,arguments);try{o.b=supPanel7()+o.b}catch(e){}return o}}
ACT.supFill=function(){if(B||RUN){toast('探索或戰鬥中不能補給');return}const n=typeof supRestock8==='function'?supRestock8(supKeep7()):0;toast(n?`補給完成：購入 ${n} 瓶藥水`:'藥水已足夠，或金幣低於保留金額');save();if(MODAL)drawModal();else render()};
ACT.supMode=function(v){if(!SUP7M.includes(v))return;S.sup7=Object.assign({},S.sup7||{},{mode:v});if(v==='自訂'){const C=supCfg7();Object.assign(S.sup7,{hp:C.hp,mp:C.mp,cd:C.cd})}save();drawModal()};
ACT.supSet=function(){const g=id=>{const e=document.getElementById(id);return e?e.value:null};const o=Object.assign({},S.sup7||{});
  if(o.mode==='自訂'){const h=g('supHp'),m=g('supMp'),c=g('supCd');if(h!=null)o.hp=supCl7(h/100,.1,.9,.45);if(m!=null)o.mp=supCl7(m/100,0,.9,.15);if(c!=null)o.cd=Math.round(supCl7(c,3,6,5))}
  const k=g('supKeep');if(k!=null&&k!==''){o.keep=Math.max(0,Math.floor(+k)||0)}S.sup7=o;save();toast('自動補給已儲存');drawModal()};

/* ---------- v21.6：固有MP回復（零MP基礎技直接命中回最大MP 2%，每次自身行動最多一次；同源回魔取高不疊加；法師／大魔導士／咒術師沿用原機制） ---------- */
const MPX216=['法師','大魔導士','咒術師'];
let CUR216=null;/* 目前施放中的技能與命中紀錄 */
{const _us=useSkill6;useSkill6=function(k,s){const sv=CUR216;CUR216={k,hits:[]};let r;try{r=_us.apply(this,arguments)}finally{const H=CUR216;CUR216=sv;try{post216(k,s||rtS6(),H)}catch(e){console.error(e)}}return r}}
{const _h=hitFoe;hitFoe=function(stat,pow,o){const r=_h.apply(this,arguments);try{if(CUR216&&o&&o.skill&&r&&B){CUR216.hits.push({f:o.tgt||B,miss:!!r.miss});
  if(!r.miss){const k=CUR216.k,now=acOf('p');
    /* 固有MP回復 */
    if(!MPX216.includes(JOBN[job6()])){const base=baseSk7();if(base&&k===base.id&&!(SK[k].mp>0)&&B.m216!==now){B.m216=now;const g=Math.max(0,2-(effSum('zmp')||0));if(g>0){const s=rtS6();S.mp=Math.min(s.MP,S.mp+Math.max(1,Math.round(s.MP*g/100)))}}}
    /* J10S6 影步：成功迴避後的下一次直接攻擊回最大HP 2%（每次自身行動一次） */
    if(B.j10h216&&B.j10hT216!==now){B.j10hT216=now;B.j10h216=0;const s=rtS6(),h=Math.round(s.HP*.02*healInM6()),re=Math.max(0,Math.min(h,s.HP-S.hp));S.hp+=re}}}}catch(e){console.error(e)}return r}}
{const _oe=onEvade6;onEvade6=function(){const r=_oe.apply(this,arguments);try{if(B&&skOk6('J10S6')&&pasOn7('J10S6'))B.j10h216=1}catch(e){}return r}}
/* 同類護盾保留較高剩餘吸收量，不相加 */
function shield216(amt,dur){const c=B.psx&&B.psx.SHIELD;if(c&&c.e>acOf('p')&&(c.amt||0)>=amt)return false;return stAdd('p','SHIELD',{amt,dur})}
function post216(k,s,H){if(!B||!H)return;const ok=H.hits.filter(h=>!h.miss);
  switch(k){
    case 'J02S3':if(ok.some(h=>h.f===B))shield216(Math.round(s.HP*.05),2);break;/* 冰縛護盾 */
    case 'J04S7':if(ok.length)heal6(k,Math.min(4,ok.length)/100,0,s,[]);break;/* 聖光波：每命中一敵 1%，最多 4%，一次治療事件 */
    case 'J10S3':if(B.psx)delete B.psx.EVAUP;stAdd('p','EVAUP',{v:12+fxvOf6(k),dur:durOf6(k,2)});B.ward216=1;break;/* 影襲：迴避+12、一次性減傷 15% */
  }}
{const _fh=foeHit6;foeHit6=function(f,k,s,o){const r=_fh.apply(this,arguments);try{if(B&&B.ward216&&!(o&&o.sure)&&r&&!r.miss&&r.d>0){r.d=Math.max(1,Math.round(r.d*.85));B.ward216=0}}catch(e){}return r}}
/* 說明文字與實際效果同步 */
{const T={J02S3:'敵速度降低15%，2次行動；命中後自身獲得最大HP 5%護盾，2次行動',J04S7:'附加WEAK，機率50%；每命中一個敵人回復自身最大HP 1%，最多4%',
  J10S3:'自身迴避+12百分點，2次行動；首次未迴避的直接傷害減少15%',J10S6:'成功迴避後下次直接攻擊增傷20%並回復最大HP 2%，不疊加'};
  for(const k in T)if(SK[k]){const x=SK[k];x.fx=T[k];x.d=x.act&&x.pow?`${x.dt==='物'?'物理':'魔法'} ${Math.round(x.pow*100)}%，${T[k]}`:T[k];if(x.tg==='雙體'||x.tg==='全體')x.d+=`・${x.tg==='全體'?'全體':'兩個目標'}`}}

/* ---------- v21.7：艾德溫的重置入口（共用角色頁 respec／天賦頁 talReset 與免費次數） ---------- */
{const _tp=MV.temple;MV.temple=function(){const o=_tp.apply(this,arguments);try{const busy=!!(RUN||B),lv=S.lv>=10,fa=freePts(),ft=talUsed6();
  const row=(n,d,cost,a,can)=>`<div class="row"><span class="grow"><b>${n}</b><span class="sub">${d}</span></span><button class="btn sm" data-a="templeReset" data-v="${a}" ${can?'':'disabled'}>${cost?cost+' G':'免費'}</button></div>`;
  o.b+=`<div class="gsec"><b>重置</b><span class="sub">Lv.10 開放。各自第一次免費，之後 Lv×20 G。初始屬性與技能熟練度不變。${busy?'冒險途中不能重置。':''}</span>
    ${row('屬性重置',`退回已分配的 ${fa} 點`,respecCost(),'attr',lv&&!busy&&fa>0&&S.gold>=respecCost())}
    ${row('天賦重置',`退回已投入的 ${ft} 點`,talResetCost6(),'tal',lv&&!busy&&ft>0&&S.gold>=talResetCost6())}</div>`}catch(e){}return o}}
ACT.templeReset=function(v){if(v==='attr')ACT.respec();else if(v==='tal')ACT.talReset();if(MODAL&&MODAL.k==='temple')drawModal()};

/* ---------- v21.8：六位 NPC 統一介面（名稱＋原立繪＋對話、功能分類、人物故事、返回城鎮）；全部沿用既有功能函式 ---------- */
(function(){const st=document.createElement('style');st.textContent=`.npcgrp{display:flex;flex-direction:column;gap:2px;margin:4px 0 6px}.npcg>small{display:block;color:var(--sub,#9aa);font-size:11px;margin:2px 2px 0}
.npcnav{display:flex;gap:4px;flex-wrap:wrap;margin:4px 0 8px}.npcnav button{flex:1;min-width:64px;padding:7px 4px;border-radius:9px;border:1px solid var(--line);background:var(--panel2,transparent);color:inherit;font:inherit;font-size:13px}
.npcnav button.on{border-color:var(--gold);color:var(--hd);background:rgba(217,174,76,.15)}.npcstory{margin-top:10px}.npcback{margin-top:10px}`;document.head.appendChild(st)})();
let NPCRET=null,SHTAB='weapon',ALTAB='fort',TPTAB='adv',INTAB='rest',GLTAB='home';
/* 各 NPC 分頁表（npc8.js 會擴充）與額外分頁內容 */
const NPCTABS={shop:[['購買',[['weapon','武器'],['armor','防具'],['item','道具']]],['其他',[['sell','出售'],['supply','自動補給']]]],temple:[['職業',[['adv','轉職'],['skill','技能配置']]],['重置',[['reset','屬性・天賦重置']]]],altar:[['星象',[['fort','每日占卜'],['drop','掉落情報']]],['圖鑑',[['dex:m','怪物圖鑑'],['dex:g','裝備圖鑑']]]]};
const NPCBODY={shop:{},temple:{},altar:{},inn:{},guild:{}};
const NPCINFO={guild:['莉雅','npc_ria','冒險者公會'],smith:['巴爾德','npc_bald','鐵匠鋪'],shop:['蜜可','npc_miko','道具商店'],inn:['瑪莎','npc_martha','旅店'],temple:['艾德溫','npc_edwin','轉職神殿'],altar:['占星師','npc_oracle','星象台']};
function npcNav7(groups,cur,act){return `<div class="npcgrp">${groups.map(([h,items])=>`<div class="npcg"><small>${h}</small><div class="npcnav">${items.map(([k,n])=>`<button class="${cur===k?'on':''}" data-a="${act}" data-v="${k}">${n}</button>`).join('')}</div></div>`).join('')}</div>`}
function npcTail7(fac){let s='';try{s=nstList(fac)||''}catch(e){}
  return `<div class="gsec npcstory"><b>人物故事</b>${s?`<div class="list">${s}</div>`:'<span class="sub">推進主線後，會有新的故事。</span>'}<button class="btn sm" data-a="npcGo" data-v="q:story|${fac}">全部人物故事</button></div>
    <button class="btn big npcback" data-a="npcHome">返回城鎮</button>`}
/* 莉雅：新首頁（任務、挑戰、故事都導向既有頁面） */
MV.guild=function(){const m=S.main,ch=CH[m.ch];
  const line=m.ch>=CH.length?'北方大道的委託都處理完了。……不過，冒險者是不會失業的。':`現在的主線是「${ch.t}」。${m.acc?(mainReady()?'可以回報了！':'加油，大家都在等你們的好消息。'):'準備好就來接任務吧。'}`;
  const sqN=SQ.filter(q=>q.ch<=S.main.ch&&!(S.side[q.id]||{}).done).length;
  const extra=NPCBODY.guild.nav?NPCBODY.guild.nav():[];const b=npcSay('npc_ria','莉雅',line)+npcNav7([['任務',[['q:main','主線'],['q:side',`支線委託${sqN?'（'+sqN+'）':''}`],['q:board','討伐委託'],...extra]],['挑戰',[['adv','大型副本'],['rank','排行榜']]]],GLTAB,'npcGo')+(GLTAB!=='home'&&NPCBODY.guild[GLTAB]?NPCBODY.guild[GLTAB]():'')+npcTail7('guild');
  return {t:'冒險者公會',b}};
/* 蜜可：武器、防具、道具、出售、自動補給（沿用 buyGear／buyItem／sellGear／sellItem／sellAll／supPanel7） */
{const _sh=MV.shop;MV.shop=function(){const o=_sh.apply(this,arguments),z=zoneOf(S.lv),own=k=>S.items[k]||0,J=jobEq();
  const wk=[TYK[J.main],...(['空','占用'].includes(J.off)?[]:[TYK[J.off]]),...((typeof MAINALT!=='undefined'&&MAINALT[J.job])||[]),...((typeof OFFALT!=='undefined'&&OFFALT[J.job])||[])].filter((v,i,a)=>v&&a.indexOf(v)===i),ak=['H_'+ARMK[J.armor],'B_'+ARMK[J.armor],'F_'+ARMK[J.armor],'NECK','RING'].filter(k=>!wk.includes(k));
  /* v24.4：裝備依選定的已解鎖區域販售，等級＝min(角色等級, 該區等級上限)；購買時 buyGear 會重新驗證 */
  const GZ=shopZone8(),GL=shopGearLv8(GZ);
  const gl=ks=>{ks=ks.filter(k=>shopGearOk8(k,GL));return zoneBar8()+`<div class="list">${ks.map(k=>{const id=tplId(k,GL),p=Math.round(basePrice(GL)*slotPm(k)),st=V6.EQ[k].st,stt=Object.keys(st).map(x=>fmt(x,st[x][GL-1])).join('　');return `<div class="item"><span class="ico c0">${gIco(id)}</span><span class="grow"><b>${tplName(k,GL)}</b><span class="sub">Lv.${GL}・${stt}</span></span><button class="btn sm pri" data-a="buyGear" data-v="${id}" ${S.gold>=p&&S.gear.length<100?'':'disabled'}>${p} G</button></div>`}).join('')||'<p class="empty">這個區域沒有你能用的裝備</p>'}</div><p class="sub">${zoneN6(GZ)}的裝備是 Lv.${GL}（不超過你的等級）。商店只賣普通裝備；背包已滿時無法購買。</p>`};
  let body='';
  if(NPCBODY.shop[SHTAB])body=NPCBODY.shop[SHTAB]();else if(SHTAB==='weapon')body=gl(wk);else if(SHTAB==='armor')body=gl(ak);
  else if(SHTAB==='item'){const its=[];for(let i=0;i<=z;i++)for(let k=1;k<=4;k++){const id=consId(i,k);if(ITEMS[id]&&(i===z||i===z-1))its.push(id)}
    body=`<div class="list">${its.map(k=>`<div class="item"><span class="ico c0">${icon('item_'+k,ic('potion'))}</span><span class="grow"><b>${ITEMS[k].n}</b><span class="sub">${ITEMS[k].d}・持有 ${own(k)}</span></span><button class="btn sm pri" data-a="buyItem" data-v="${k}" ${S.gold>=ITEMS[k].price?'':'disabled'}>${ITEMS[k].price} G</button></div>`).join('')}</div><p class="sub">藥品戰鬥中共用冷卻，使用會用掉這次行動。</p>`}
  else if(SHTAB==='sell'){const eqd=Object.values(S.eq),gs=S.gear.filter(g=>!g.lock&&!eqd.includes(g.u)).sort((a,b)=>a.r-b.r||a.lv-b.lv);
    const ms=Object.keys(S.items).filter(k=>S.items[k]>0&&ITEMS[k]&&(()=>{try{return Number.isFinite(sellPrice(k))}catch(e){return false}})()&&!(typeof POTOLD!=='undefined'&&POTOLD[k]));
    body=`<h3>裝備</h3><div class="row wrap"><button class="btn grow" data-a="shopSellAll" data-v="1">賣出所有普通、精良</button></div><div class="list">${gs.map(g=>`<div class="item"><span class="ico c${g.r}">${gIco(g.id)}</span><span class="grow"><b class="c${g.r}">${gearName(g)}</b><span class="sub">${RAR[g.r].n}・Lv.${g.lv}</span></span><button class="btn sm" data-a="shopSellGear" data-v="${g.u}">${gearSell(g)} G</button></div>`).join('')||'<p class="empty">沒有可賣的裝備（鎖定與穿戴中不會列出）</p>'}</div>
      <h3>道具與素材</h3><div class="list">${ms.map(k=>`<div class="item"><span class="ico c0">${icon('item_'+k,ic('mat'))}</span><span class="grow"><b>${ITEMS[k].n} ×${S.items[k]}</b><span class="sub">單價 ${sellPrice(k)} G・全部 ${sellPrice(k)*S.items[k]} G</span></span><button class="btn sm" data-a="shopSellItem" data-v="${k}">賣 1</button>${S.items[k]>=5?`<button class="btn sm" data-a="shopSellItem" data-v="${k}|5">+5</button>`:''}${S.items[k]>=10?`<button class="btn sm" data-a="shopSellItem" data-v="${k}|10">+10</button>`:''}<button class="btn sm" data-a="shopSellItem" data-v="${k}|all">全部</button></div>`).join('')||'<p class="empty">沒有可賣的道具</p>'}</div>`}
  else if(NPCBODY.shop[SHTAB])body=NPCBODY.shop[SHTAB]();
  else body=supPanel7()+`<div class="row"><button class="btn pri grow" data-a="supFill">一鍵補給藥水</button></div><p class="sub">補到設定的生命藥與魔力藥數量，不會花到低於保留金幣。</p>`;
  o.t='道具商店';o.b=npcSay('npc_miko','蜜可','歡迎光臨！主線每推進一章，我就會進新貨喔。')+npcNav7(NPCTABS.shop,SHTAB,'shTab')+body+`<p class="sub">持有 ${S.gold} G</p>`+npcTail7('shop');return o}}
/* 巴爾德：七種工坊功能（分類與預覽在 v6_gear） */
{const _sm=MV.smith;MV.smith=function(){const o=_sm.apply(this,arguments);o.t='鐵匠鋪';o.b+=npcTail7('smith');return o}}
/* 瑪莎：休息＋故事 */
{const _in=MV.inn;MV.inn=function(){const o=_in.apply(this,arguments);if(NPCTABS.inn){const i=o.b.indexOf('</p></div>')+10,say=o.b.slice(0,i),rest=o.b.slice(i);o.b=say+npcNav7(NPCTABS.inn,INTAB,'inTab')+(INTAB!=='rest'&&NPCBODY.inn[INTAB]?NPCBODY.inn[INTAB]():rest)}o.b+=npcTail7('inn');return o}}
ACT.inTab=v=>{INTAB=v;drawModal()};
/* 艾德溫：轉職、屬性重置、天賦重置、技能配置 */
{const _tp=MV.temple;MV.temple=function(){const o=_tp.apply(this,arguments),i=o.b.indexOf('<div class="gsec"><b>重置</b>');const head=i>=0?o.b.slice(0,i):o.b,reset=i>=0?o.b.slice(i):'';
  const j=head.indexOf('</p></div>')+10,say=j>9?head.slice(0,j):'',adv=j>9?head.slice(j):head;
  const body=NPCBODY.temple[TPTAB]?NPCBODY.temple[TPTAB]():TPTAB==='reset'?reset:TPTAB==='skill'?`<div class="gsec"><b>技能配置</b><span class="sub">主動技能優先序、施放條件與被動都在角色頁設定；這裡和角色頁是同一份配置。</span><button class="btn pri" data-a="npcGo" data-v="char:skill">前往技能配置</button></div>`:adv;
  o.b=say+npcNav7(NPCTABS.temple,TPTAB,'tpTab')+body+npcTail7('temple');return o}}
/* 占星師：每日占卜、怪物圖鑑、裝備圖鑑、掉落情報 */
{const _al=MV.altar;MV.altar=function(){const o=_al.apply(this,arguments),i=o.b.indexOf('<div class="gsec"><b>今日星象</b>');if(i<0){o.b+=npcTail7('altar');return o}
  const say=o.b.slice(0,i),rest=o.b.slice(i),k=rest.indexOf('</div>')+6,fort=rest.slice(0,k),drop=rest.slice(k);
  const body=NPCBODY.altar[ALTAB]?NPCBODY.altar[ALTAB]():ALTAB==='drop'?`<p class="sub">各區首領可能掉落的套裝，以及本週霧淵首領的特性。</p>${drop}`:fort;
  o.b=say+npcNav7(NPCTABS.altar,ALTAB,'alTab')+body+npcTail7('altar');return o}}
/* 從 NPC 開啟的圖鑑、排行榜：加「返回」 */
for(const k of ['rank','dex']){const _f=MV[k];MV[k]=function(){const o=_f.apply(this,arguments);if(NPCRET&&NPCINFO[NPCRET])o.b+=`<button class="btn big npcback" data-a="npcRet">返回${NPCINFO[NPCRET][0]}</button>`;return o}}
{const _om=ACT.openM;ACT.openM=function(v){NPCRET=null;return _om.apply(this,arguments)}}
ACT.fac=function(v){NPCRET=null;GLTAB='home';openM(v)};
ACT.npcHome=function(){NPCRET=null;closeM();ACT.tab('town')};
ACT.npcRet=function(){const r=NPCRET;NPCRET=null;if(r&&NPCINFO[r])openM(r);else closeM()};
ACT.npcGo=function(v){const cur=MODAL&&MODAL.k;if(cur==='guild'&&NPCBODY.guild[v]){GLTAB=GLTAB===v?'home':v;drawModal();return}const [a,b]=String(v).split(':');
  if(a==='q'){const [tab]=String(b).split('|');closeM();QTAB=tab;ACT.tab('quest')}
  else if(a==='adv'){closeM();ACT.tab('adv')}
  else if(a==='rank'){NPCRET=cur;openM('rank')}
  else if(a==='dex'){NPCRET=cur;DEXTAB=b==='g'?'g':'m';openM('dex')}
  else if(a==='char'){closeM();CTAB=b||'skill';ACT.tab('char')}};
ACT.shTab=v=>{SHTAB=v;drawModal()};ACT.tpTab=v=>{TPTAB=v;drawModal()};
ACT.alTab=v=>{if(String(v).startsWith('dex:'))return ACT.npcGo(v);ALTAB=v;drawModal()};
ACT.shopSellGear=function(u){ACT.sellGear(u);if(!MODAL)openM('shop');else drawModal()};
ACT.shopSellItem=function(v){const [k,all]=String(v).split('|');const n=all==='all'?(S.items[k]|0):all==='5'?5:all==='10'?10:1;   /* 3.0.3：快速賣出 +5／+10 */const r=sellItemDo(k,n);if(!r.ok){if(r.why)toast(r.why)}else{toast(`賣出 ${ITEMS[k].n}×${n}，+${r.gold} G`);save();render()}if(MODAL)drawModal()};
ACT.shopSellAll=function(v){ACT.sellAll(v);if(MODAL)drawModal()};
