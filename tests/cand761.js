/* V7.6.1 候選技能 39 招：只在測試模擬器載入，不進正式遊戲。
   C761.on() 套用候選、C761.off() 還原。規格不明處依字面處理，見 V761_TEST_REPORT.md「規格不明」。 */
(()=>{
const C=window.C761={act:false,log:{}};
const hit1=(id)=>{C.log[id]=(C.log[id]||0)+1};
const CAND=['J01S7','J01S8','J02S3','J02S7','J02S8','J03S7','J03S8','J03S15','J04S7','J04S8','J05S7','J05S8','J06S7','J06S8','J07S7','J07S8','J07S15','J07S16','J08S7','J08S8','J08S15',
  'J09S7','J09S8','J09S10','J09S11','J09S14','J10S3','J10S7','J10S8','J10S14','J11S7','J11S8','J11S12','J12S7','J12S8','J12S16','J13S7','J13S8','J13S11'];
C.CAND=CAND;
const NAME={J03S15:'追獵本能',J05S8:'盾擊橫掃',J07S15:'結界精通',J07S16:'奧術回流',J08S15:'噬魂精通',J09S7:'穿雲箭雨',J09S8:'雙星射擊',J09S10:'裂甲箭',J09S11:'凝神瞄準',
  J09S14:'貫甲精通',J10S14:'毒刃精通',J11S8:'審判之雨',J11S12:'聖光守護',J12S16:'聖盾回魔',J13S7:'影步亂斬',J13S11:'交刃破甲'};
const POW={J02S7:.7,J07S7:.8,J03S8:.75};
const HITS={J03S8:3,J13S7:2,J13S8:2,J13S11:2};
const FXN={J02S8:{inf:{id:'FROST',p:.5},push:15},J12S7:{},J09S7:{pen:20}};/* V7.6.1 確認：舊附加效果預設保留；地震錘的破甲明確替換成 100%、1 次目標行動 */
let SAVE=null;
C.KEEP763=['J02S3','J04S7','J10S3'];/* V7.6.3 確認保留：冰縛護盾、聖光波治療、影襲減傷（影步回血在 v762sim c763） */
C.on=function(only){if(C.act&&C.only===(only||null))return;if(C.act)C.off();C.only=only||null;const inC=k=>!C.only||C.only.includes(k);SAVE={sk:{},fx:{},psv:{}};
  for(const k of CAND){const x=SK[k];SAVE.sk[k]={n:x.n,pow:x.pow,dmg:x.dmg?Object.assign({},x.dmg):null};SAVE.fx[k]=FX7[k]?JSON.parse(JSON.stringify(FX7[k])):undefined;SAVE.psv[k]=PSV[k]}
  for(const k in NAME)if(inC(k))SK[k].n=NAME[k];
  for(const k in POW)if(inC(k)){SK[k].pow=POW[k];if(SK[k].dmg)SK[k].dmg.p=POW[k]}
  for(const k in HITS)if(inC(k)&&SK[k].dmg)SK[k].dmg.h=HITS[k];
  for(const k in FXN)if(inC(k))FX7[k]=Object.assign({},FXN[k]);
  if(inC('J10S14'))PSV.J10S14=[{k:'dotk',st:['POISON'],v:10}];
  if(inC('J09S14'))PSV.J09S14=[{k:'pierce',v:5},{k:'markpen7',v:2}];
  C.act=true;EFC=null};
C.off=function(){if(!C.act)return;for(const k of CAND){const x=SK[k],o=SAVE.sk[k];x.n=o.n;x.pow=o.pow;if(o.dmg)x.dmg=o.dmg;if(SAVE.fx[k]===undefined)delete FX7[k];else FX7[k]=SAVE.fx[k];PSV[k]=SAVE.psv[k]}C.act=false;EFC=null};
const isC=k=>C.act&&CAND.includes(k)&&(!C.only||C.only.includes(k));
const SLOW=()=>SLOWK;
/* V7.6.1：同類增益保留較強；相同強度可刷新（不縮短）；較弱不得延長較強 */
function buff761(id,v,dur){const c=B.psx&&B.psx[id],now=acOf('p');if(c&&c.e>now){if((c.v||0)>v){hit1('rule.weakerSkip');return false}if((c.v||0)===v){const e0=c.e;stAdd('p',id,{v,dur});if(B.psx[id]&&B.psx[id].e<e0)B.psx[id].e=e0;hit1('rule.refresh');return true}}return stAdd('p',id,{v,dur})}
/* 同類護盾保留較高剩餘吸收量，不相加 */
function shield761(amt,dur){const c=B.psx&&B.psx.SHIELD;if(c&&c.e>acOf('p')&&(c.amt||0)>=amt){hit1('rule.shieldKeep');return false}return stAdd('p','SHIELD',{amt,dur})}
/* ---- 施放期間的命中紀錄與命中前修正 ---- */
let CUR=null;/* {k,hits:[{f,r}],hp0,low} */
{const _h=hitFoe;hitFoe=function(stat,pow,o){if(!CUR||!o||!o.skill)return _h.apply(this,arguments);o=Object.assign({},o);const k=isC(CUR.k)?CUR.k:'',k0=CUR.k,f=o.tgt||B;
  if(k==='J01S7'&&f!==B){pow*=.7;hit1('J01S7.second70')}
  if(k==='J06S7'&&CUR.low){o.amp=(o.amp||0)+25;hit1('J06S7.low')}
  if(k==='J08S8'){const n=stList(f).filter(id=>STX[id]&&STX[id].bad).length;if(n){o.amp=(o.amp||0)+Math.min(30,n*10);hit1('J08S8.amp')}}
  if(k==='J09S7'&&stHas(f,'MARK')){o.cr=(o.cr||0)+15;hit1('J09S7.crit')}
  if(k==='J10S8'&&stHas(f,'POISON')){o.cr=(o.cr||0)+15;hit1('J10S8.crit')}
  if(k==='J10S7'&&stHas(f,'POISON')){o.amp=(o.amp||0)+15;hit1('J10S7.amp')}/* V762：飛刃改為每命中已中毒敵增傷 15%，不再加迴避 */
  if(k==='J11S8'&&stHas(f,'JUDGE')){o.amp=(o.amp||0)+30;hit1('J11S8.amp')}
  if(isC('J09S14')&&stHas(f,'MARK')&&pierce7(k0)>0){const v=effSum('markpen7');if(v){o.pen=(o.pen||0)+v;hit1('J09S14.mark')}}
  if(isC('J09S11')&&B.c761f&&B.c761f.until>acOf('p')&&SK[k0].tg==='單體'&&stHas(f,'MARK')){o.cr=(o.cr||0)+10;B.c761f=null;hit1('J09S11.crit')}
  let ev0=null;if(isC('J09S10')&&k0==='J09S2'&&B.c761a){if(B.c761a.until>acOf('p')){ev0=f.eva||0;f.eva=ev0-10;hit1('J09S10.acc')}B.c761a=null}
  if(isC('J01S8')&&B.c761n&&SK[k0].tg==='單體'&&SK[k0].dmg){o.amp=(o.amp||0)+B.c761n;B.c761n=0;hit1('J01S8.next')}
  let r;try{r=_h.call(this,stat,pow,o)}finally{if(ev0!=null)f.eva=ev0}CUR.hits.push({f,r});return r}}
{const _us=useSkill6;useSkill6=function(k,s){const rel=B&&B.chgRel===k;if(!C.act||!B)return _us.apply(this,arguments);
  const x=SK[k],sv=CUR;CUR={k,hits:[],hp0:S.hp,low:S.hp<s.HP*.5,pre:k==='J07S8'?new Set(aliveFoes7().filter(f=>SLOWK.some(id=>stHas(f,id)))):null};
  if(isC('J06S7')&&k==='J06S7'&&!rel){const c=Math.ceil(s.HP*.05);S.hp=Math.max(1,S.hp-c);hit1('J06S7.cost')}
  let ret;try{ret=_us.apply(this,arguments)}finally{const H=CUR;CUR=sv;try{post(k,s,H)}catch(e){console.error(e)}}return ret}}
const F216=['J02S3','J04S7','J10S3'];/* v21.6 已正式實作：模擬器不再重複套用 */
function post(k,s,H){if(!isC(k)||!H)return;if(typeof post216==='function'&&F216.includes(k))return;const ok=H.hits.filter(h=>!h.r.miss),n=ok.length,tgts=[...new Set(ok.map(h=>h.f))];
  const self=(id,o)=>buff761(id,o.v,o.dur),sh=(pct)=>shield761(s.HP*pct/100,2);
  switch(k){
    case 'J01S7':for(const f of tgts)if(f!==B){stAdd(f,'ARMOR',{dur:1});hit1('J01S7.armor2')}break;
    case 'J01S8':if(n){B.c761n=Math.min(20,5*n);hit1('J01S8.set')}break;
    case 'J02S3':if(tgts.includes(B)){sh(5);hit1('J02S3.shield')}break;
    case 'J03S7':for(const f of tgts)if(f!==B){stAdd(f,'SLOW',{dur:1});hit1('J03S7.slow2')}break;
    case 'J04S7':if(n){heal6(k,Math.min(4,n)/100,0,s,[]);hit1('J04S7.heal')}break;/* 享受治療加成，每次施放一次治療事件 */
    case 'J04S8':for(const f of tgts)if(f!==B){stAdd(f,'SEAL',{dur:1});hit1('J04S8.seal2')}break;
    case 'J05S7':if(n){sh(Math.min(12,3*n));hit1('J05S7.shield')}break;
    case 'J05S8':if(n){self('BLOCKUP',{v:10,dur:1});hit1('J05S8.block')}break;
    case 'J06S8':if(tgts.some(f=>f.hp<=0&&!f.summon7)){const h=Math.round(s.HP*.05),real=Math.min(h,s.HP-S.hp);S.hp+=real;hit1('J06S8.kill')}break;
    case 'J07S8':for(const f of tgts)if(H.pre&&H.pre.has(f)&&Math.random()<.2)/* V762：已減速判定在施放前 */{if(stAdd(f,'STUN',{dur:1}))hit1('J07S8.stun');else hit1('J07S8.immune')}break;
    case 'J08S7':for(const f of tgts)if(stHas(f,'POISON')){f.p761=1}break;
    case 'J09S8':for(const f of tgts){stAdd(f,'MARK',{dur:1});hit1('J09S8.mark')}break;
    case 'J09S11':B.c761f={until:acOf('p')+2+1};hit1('J09S11.set');break;
    case 'J10S3':if(B){delete B.psx.EVAUP;self('EVAUP',{v:12+fxvOf6(k),dur:durOf6(k,2)});B.c761w=1;hit1('J10S3.ward')}break;
    case 'J11S7':if(n){sh(Math.min(8,2*n));hit1('J11S7.shield')}break;
    case 'J12S7':for(const f of tgts){stAdd(f,'ARMOR',{dur:1});hit1('J12S7.armor')}if(n)self('BLOCKUP',{v:10,dur:1});break;
    case 'J12S8':if(n){B.c761r={until:acOf('p')+1+1};hit1('J12S8.set')}break;
    case 'J13S7':if(ok.some(h=>h.r.cr)&&B.rt){B.rt.pgB=(B.rt.pgB||0)+10;hit1('J13S7.gauge')}break;
    case 'J09S10':B.c761a={until:acOf('p')+2+1};hit1('J09S10.set');break;/* 下次貫星箭忽略敵人 10 百分點迴避，2 次自身行動 */
  }}
/* J07S7：灼燒用同一個狀態 ID 管理層數（第二層存在 BURN.l2），各自到期；其他來源維持單層 */
function burnLayer(T,s,k){const bx=stBox(T),x=bx.BURN,now=acOf(T),dur=durOf6(k,2)+(B.actor===T?1:0),L={e:now+dur,src:{mag:s.MAG},r:x.r,amp:(effSum('skdot',k)+(rtS6().DOT||0)+dotK7('BURN'))/100};
  if(!x.l2||x.l2.e<=now){x.l2=L}else if(x.l2.e<x.e){x.l2=L}else{const l2=x.l2;Object.assign(x,{e:L.e,src:L.src,amp:L.amp});x.l2=l2}hit1('J07S7.stack2')}
{const _fa=fx7Apply;fx7Apply=function(k,s,d,ps,hit,f){if(isC('J07S7')&&k==='J07S7'&&hit){const T=f||B;if(stHas(T,'BURN')){if(Math.random()<.5)burnLayer(T,s,k);const o=FX7[k];FX7[k]={};try{return _fa.apply(this,arguments)}finally{FX7[k]=o}}}
  return _fa.apply(this,arguments)}}
{const _sa=stAdd;stAdd=function(t,id,o){const bx=t&&t!=='p'&&id==='BURN'?stBox(t):null,l2=bx&&bx.BURN&&bx.BURN.l2;const r=_sa.apply(this,arguments);if(l2&&bx.BURN&&!bx.BURN.l2)bx.BURN.l2=l2;return r}}
{const _tk=stTick;stTick=function(t){let x=null,r0=null;try{if(isC('J07S7')&&t&&t!=='p'){const bx=stBox(t);x=bx.BURN;const now=acOf(t);
  if(x&&x.l2){if(x.e<=now&&x.l2.e>now){const l=x.l2;delete x.l2;Object.assign(x,{e:l.e,src:l.src,amp:l.amp})}else if(x.l2.e>now){r0=x.r;x.r=x.r+(x.l2.r||x.r)*((x.l2.src.mag||0)/((x.src&&x.src.mag)||1));hit1('J07S7.tick2')}else delete x.l2}}}catch(e){}
  try{return _tk.apply(this,arguments)}finally{if(x&&r0!=null)x.r=r0}}}
/* J06S7：HP 不足 5% 不能施放（不得致死） */
{const _r=skUsable7;skUsable7=function(k){if(isC('J06S7')&&k==='J06S7'){const s=rtS6();if(S.hp<=Math.ceil(s.HP*.05))return false}return _r.apply(this,arguments)}}
/* J08S7：本技能施毒的目標死亡時，把剩餘毒傳給一個未中毒敵人，最多一次 */
{const _t=foeTake6;foeTake6=function(f,d,src){const r=_t.apply(this,arguments);try{if(isC('J08S7')&&f&&f.hp<=0&&f.p761&&!f.p761done&&B){f.p761done=1;const bx=stBox(f),p=bx.POISON;if(p&&p.e>acOf(f)){if(p.sp761)return r;const L=aliveFoes7().filter(g=>g!==f&&!stHas(g,'POISON'));if(L.length){const g=L[0];stBox(g).POISON=Object.assign({},p,{e:acOf(g)+(p.e-acOf(f)),a:acOf(g),sp761:1});hit1('J08S7.spread')}}}}catch(e){}return r}}
/* J10S3 一次性減傷、J12S8 反彈：玩家承受直接傷害時 */
{const _fh=foeHit6;foeHit6=function(f,k,s,o){const r=_fh.apply(this,arguments);try{if(C.act&&B&&r&&!r.miss&&r.d>0){
  if(B.c761w){r.d=Math.max(1,Math.round(r.d*.85));B.c761w=0;hit1('J10S3.used')}
  if(B.c761r&&B.c761r.until>acOf('p')){const v=Math.max(1,Math.round(r.d*.1));foeTake6(f,v,'反彈');B.c761r=null;hit1('J12S8.reflect')}}}catch(e){}return r}}
})();
