/* V7.6.2 測試開關（只在模擬器）：load762 推薦配置、mp762 職業回魔、tal762 天賦增量、c762r2 第二輪候選、supply 自動補給、ally762 同行者。 */
(()=>{
const V={act:{}};window.V762=V;
const LOAD={"劍士": {"均衡": [["J01S1", "J01S2", "J01S3", "J01S12"], ["J01S4", "J01S6", "J01S15"], 25], "輸出": [["J01S1", "J01S2", "J01S10", "J01S3"], ["J01S4", "J01S6", "J01S15"], 20], "續戰": [["J01S1", "J01S2", "J01S3", "J01S9"], ["J01S4", "J01S6", "J01S15"], 20]}, "法師": {"均衡": [["J02S1", "J02S2", "J02S3", "J02S12"], ["J02S4", "J02S6", "J02S5"], 25], "輸出": [["J02S1", "J02S2", "J02S3", "J02S13"], ["J02S4", "J02S6", "J02S5"], 30], "續戰": [["J02S1", "J02S3", "J02S11", "J02S12"], ["J02S4", "J02S6", "J02S5"], 25]}, "遊俠": {"均衡": [["J03S1", "J03S2", "J03S3", "J03S12"], ["J03S4", "J03S6", "J03S15"], 25], "輸出": [["J03S1", "J03S2", "J03S12", "J03S10"], ["J03S4", "J03S6", "J03S15"], 25], "續戰": [["J03S1", "J03S3", "J03S10", "J03S12"], ["J03S4", "J03S6", "J03S15"], 25]}, "神官": {"均衡": [["J04S1", "J04S2", "J04S3", "J04S12"], ["J04S4", "J04S6", "J04S16"], 27], "輸出": [["J04S1", "J04S2", "J04S11", "J04S3"], ["J04S4", "J04S6", "J04S16"], 27], "續戰": [["J04S1", "J04S2", "J04S3", "J04S9"], ["J04S4", "J04S6", "J04S16"], 27]}, "騎士": {"均衡": [["J05S1", "J05S2", "J05S3", "J05S10"], ["J05S4", "J05S6", "J05S15"], 69], "輸出": [["J05S1", "J05S2", "J05S10", "J05S3"], ["J05S4", "J05S6", "J05S15"], 69], "續戰": [["J05S1", "J05S2", "J05S3", "J05S11"], ["J05S4", "J05S6", "J05S15"], 69]}, "狂戰士": {"均衡": [["J06S1", "J06S2", "J06S3", "J06S10"], ["J06S4", "J06S6", "J06S5"], 58], "輸出": [["J06S1", "J06S2", "J06S13", "J06S3"], ["J06S4", "J06S6", "J06S5"], 100], "續戰": [["J06S1", "J06S3", "J06S12", "J06S10"], ["J06S4", "J06S6", "J06S5"], 84]}, "大魔導士": {"均衡": [["J07S1", "J07S2", "J07S3", "J07S12"], ["J07S4", "J07S6", "J07S5"], 84], "輸出": [["J07S1", "J07S2", "J07S13", "J07S3"], ["J07S4", "J07S6", "J07S5"], 100], "續戰": [["J07S1", "J07S3", "J07S10", "J07S11"], ["J07S4", "J07S6", "J07S5"], 69]}, "咒術師": {"均衡": [["J08S1", "J08S2", "J08S3", "J08S7"], ["J08S4", "J08S5", "J08S6"], 43], "輸出": [["J08S1", "J08S2", "J08S12", "J08S3"], ["J08S4", "J08S5", "J08S6"], 84], "續戰": [["J08S1", "J08S2", "J08S3", "J08S11"], ["J08S4", "J08S5", "J08S6"], 69]}, "神射手": {"均衡": [["J09S1", "J09S2", "J09S3", "J09S12"], ["J09S4", "J09S6", "J09S15"], 84], "輸出": [["J09S1", "J09S2", "J09S10", "J09S3"], ["J09S4", "J09S6", "J09S15"], 69], "續戰": [["J09S1", "J09S3", "J09S12", "J09S11"], ["J09S4", "J09S6", "J09S15"], 84]}, "刺客": {"均衡": [["J10S1", "J10S2", "J10S3", "J10S11"], ["J10S4", "J10S6", "J10S16"], 90], "輸出": [["J10S1", "J10S2", "J10S12", "J10S3"], ["J10S4", "J10S6", "J10S16"], 90], "續戰": [["J10S1", "J10S2", "J10S3", "J10S10"], ["J10S4", "J10S6", "J10S16"], 90]}, "主教": {"均衡": [["J11S1", "J11S2", "J11S3", "J11S12"], ["J11S4", "J11S6", "J11S16"], 90], "輸出": [["J11S1", "J11S2", "J11S13", "J11S3"], ["J11S4", "J11S6", "J11S16"], 100], "續戰": [["J11S1", "J11S2", "J11S3", "J11S9"], ["J11S4", "J11S6", "J11S16"], 90]}, "聖殿騎士": {"均衡": [["J12S1", "J12S2", "J12S3", "J12S12"], ["J12S4", "J12S6", "J12S16"], 90], "輸出": [["J12S1", "J12S2", "J12S13", "J12S3"], ["J12S4", "J12S6", "J12S16"], 100], "續戰": [["J12S1", "J12S2", "J12S3", "J12S10"], ["J12S4", "J12S6", "J12S16"], 90]}, "雙劍士": {"均衡": [["J13S1", "J13S2", "J13S3", "J13S12"], ["J13S4", "J13S6", "J13S15"], 84], "輸出": [["J13S1", "J13S2", "J13S13", "J13S3"], ["J13S4", "J13S6", "J13S15"], 100], "續戰": [["J13S1", "J13S2", "J13S3", "J13S10"], ["J13S4", "J13S6", "J13S15"], 69]}};
const K=()=>SIM.knob||{};
const an=()=>SIM.M&&SIM.M.an;
const add=(o,k,v)=>{o[k]=(o[k]||0)+v};
/* ================= 推薦配置 39 套＋等級替補 ================= */
const roleA=k=>{const x=SK[k];if(!x)return '';const t=x.tags||[];if(x.heal||k==='J04S3'||k==='J11S3'||(FX7[k]&&FX7[k].heal)||t.includes('治療'))return 'heal';if(x.tg==='雙體'||x.tg==='全體')return 'aoe';if(!x.dmg||x.tg==='自身'||t.includes('護盾')||t.includes('防禦'))return 'sup';return 'dmg'};
const MPK=['zmp','evmp','healmp','combomp','condmp','mp3','hitmp'];
const roleP=k=>{const P=PSV[k]||[];if(P.some(e=>MPK.includes(e.k)))return 'mp';if(P.length&&P.every(e=>e.k==='stat'))return 'stat';return 'proc'};
const DEP={J04S6:['J04S3','J04S1'],J12S6:['J12S2'],J01S6:['J01S2'],J07S6:['J07S3'],J02S6:['J02S3','J02S2'],J09S10:['J09S2'],J09S6:[],J05S10:[],J12S12:[]};
V.build=function(job,style){const R=(LOAD[job]||{})[style];if(!R)return null;const j=job6(),log=[];
  const all=jobSk6(j,null),pick=(want,isAct,used)=>{if(SK[want]&&skOk6(want))return want;const role=isAct?roleA(want):roleP(want);
    const c=all.filter(x=>x.act===isAct&&skOk6(x.id)&&!used.includes(x.id)&&(isAct?roleA(x.id):roleP(x.id))===role&&(isAct?x.id!==baseSk7().id:true)).sort((a,b)=>b.lv-a.lv)[0];log.push(want+'→'+(c?c.id:'空'));return c?c.id:null};
  /* 先放已解鎖的表定技能，再替補未解鎖的欄位（替補不得與表定技能重複） */
  const okA=R[0].filter(w=>SK[w]&&skOk6(w)),okP=R[1].filter(w=>SK[w]&&skOk6(w));
  const A=[R[0][0]];for(const w of R[0].slice(1)){const k=okA.includes(w)?w:pick(w,true,[...A,...okA]);if(k&&!A.includes(k))A.push(k)}
  const P=[];for(const w of R[1]){const k=okP.includes(w)?w:pick(w,false,[...P,...okP]);if(k&&!P.includes(k))P.push(k)}
  const subd=log.length>0;
  /* 核心依賴：被動或主動依賴的技能已解鎖卻不在配置中，換掉最後一個非依賴主動欄 */
  if(subd)for(const k of [...A,...P])for(const d of (DEP[k]||[]))if(R[0].includes(d)&&SK[d]&&skOk6(d)&&SK[d].act&&!A.includes(d)){const deps=new Set([...A,...P].flatMap(x=>DEP[x]||[]));let i=A.length-1;while(i>0&&deps.has(A[i]))i--;if(i>0){log.push('依賴 '+k+' 需要 '+d+'：取代 '+A[i]);A[i]=d}else if(A.length<4){A.push(d)}}
  return {a:A.slice(1),base:A[0],p:P,log,full:R[2]}};
V.tbl=(job,st)=>((LOAD[job]||{})[st]||[[]])[0];
V.apply=function(style){const job=JOBN[job6()],b=V.build(job,style||SIM.style762||'均衡');if(!b)return null;S.lo7v762={a:b.a.slice(),p:b.p.slice()};const L=lo7();L.a=b.a.slice();L.p=b.p.slice();EFC=null;V.last=b;return b};
{const _lo=lo7;lo7=function(){const st=_lo.apply(this,arguments);try{if(K().load762&&st&&S.lo7v762){st.a=S.lo7v762.a.filter(k=>skOk6(k));st.p=S.lo7v762.p.filter(k=>skOk6(k))}}catch(e){}return st}}
/* ================= 職業回魔 ================= */
const RULE={J01S15:{t:'baseSt',st:['ARMOR'],v:2,rm:true},J03S15:{t:'skSt',sk:'J03S12',st:SLOWK,v:2},J04S16:{t:'healOrSt',st:['SEAL'],v:2,rm:true},J05S15:{ev:2},J06S5:{t:'baseLow',th:40,v:3},
  J08S6:{t:'hitSt',st:['CORRODE'],v:2},J09S15:{t:'hitSt',st:['MARK'],v:2},J10S16:{ev:3},J11S16:{t:'healOrCleanse',v:3,cd:2,rm:true},J12S16:{ev:2},J13S15:{combo:3}};
let SAVE=null;
V.mpOn=function(){if(V.act.mp)return;SAVE={};for(const k in RULE){SAVE[k]=PSV[k];const R=RULE[k],P=(PSV[k]||[]).map(e=>Object.assign({},e));
  if(R.rm)PSV[k]=P.filter(e=>!MPK.includes(e.k));else if(R.ev)PSV[k]=P.map(e=>e.k==='evmp'?Object.assign(e,{v:R.ev}):e);else if(R.combo)PSV[k]=P.map(e=>e.k==='combomp'?Object.assign(e,{v:R.combo}):e);else PSV[k]=P}V.act.mp=true;EFC=null};
V.mpOff=function(){if(!V.act.mp)return;for(const k in SAVE)PSV[k]=SAVE[k];V.act.mp=false;EFC=null};
const on=k=>{try{return skOk6(k)&&pasOn7(k)}catch(e){return false}};
function mpGive(k,R){if(!B||!B.p6)return;const P=B.p6,now=acOf('p');P.m762=P.m762||{};const last=P.m762[k];if(R.cd){if(last!=null&&last+R.cd+1>now)return}else if(last===now)return;
  P.m762[k]=now;const s=rtS6(),m=Math.max(1,Math.round(s.MP*R.v/100)),m0=S.mp;S.mp=Math.min(s.MP,S.mp+m);const a=an();if(a){add(a,'mp762',S.mp-m0);a.mp762n=(a.mp762n||0)+1}}
let CK=null;
{const _us=useSkill6;useSkill6=function(k){const sv=CK;CK={k,hp0:S.hp,corr:B&&stHas(B,'CORRODE')};try{return _us.apply(this,arguments)}finally{CK=sv}}}
{const _h=hitFoe;hitFoe=function(stat,pow,o){o=o||{};const f=o.tgt||B;
  if(K().c762r2&&CK&&CK.k==='J10S7'&&false){}
  const r=_h.apply(this,arguments);try{if(V.act.mp&&CK&&o.skill&&r&&!r.miss){const k=CK.k,base=baseSk7().id,s=rtS6();
    for(const id in RULE){const R=RULE[id];if(!R.t||!on(id))continue;
      if(R.t==='baseSt'&&k===base&&R.st.some(t=>stHas(f,t)))mpGive(id,R);
      else if(R.t==='skSt'&&k===R.sk&&R.st.some(t=>stHas(f,t)))mpGive(id,R);
      else if(R.t==='healOrSt'&&R.st.some(t=>stHas(f,t)))mpGive(id,R);
      else if(R.t==='baseLow'&&k===base&&CK.hp0<s.HP*R.th/100)mpGive(id,R);
      else if(R.t==='hitSt'&&R.st.some(t=>stHas(f,t)))mpGive(id,R)}}}catch(e){SIM.err(e)}return r}}
{const _hl=heal6;heal6=function(){const r=_hl.apply(this,arguments);try{if(V.act.mp&&r>0)for(const id of ['J04S16','J11S16'])if(on(id))mpGive(id,RULE[id])}catch(e){}return r}}
{const _t=trig6;trig6=function(ev){const r=_t.apply(this,arguments);try{if(V.act.mp&&ev==='cleanse'&&on('J11S16'))mpGive('J11S16',RULE.J11S16)}catch(e){}return r}}
/* ================= 天賦增量：T1034／T1035 各自 CD2，不互斥 ================= */
{const _ef=effs6;effs6=function(){const L=_ef.apply(this,arguments);if(!K().tal762)return L;return L.map(e=>e.from==='T1034'&&e.k==='evmp'?Object.assign({},e,{k:'evmp762'}):e.from==='T1035'&&e.k==='gauge'?Object.assign({},e,{k:'gauge762'}):e)}}
{const _oe=onEvade6;onEvade6=function(src){const n0=B&&B.p6?(B.p6.e762n||0):0;const g=B&&!B.evBusy;const r=_oe.apply(this,arguments);try{if(K().tal762&&g&&B&&B.p6){const P=B.p6,now=acOf('p');P.t762=P.t762||{};
  for(const e of effs6()){if(e.k!=='evmp762'&&e.k!=='gauge762')continue;const l=P.t762[e.from];if(l!=null&&l+2+1>now)continue;P.t762[e.from]=now;const s=rtS6();
    if(e.k==='evmp762'){const m0=S.mp;S.mp=Math.min(s.MP,S.mp+Math.max(1,Math.round(s.MP*e.v/100)));const a=an();if(a)add(a,'tal762mp',S.mp-m0)}else if(B.rt){B.rt.pgB=(B.rt.pgB||0)+e.v;const a=an();if(a)add(a,'tal762g',e.v)}}}}catch(err){SIM.err(err)}return r}}
/* ================= 第二輪候選 ================= */
{const _mc=mpCost6;mpCost6=function(k){const c=_mc.apply(this,arguments);try{if(K().c762r2&&k==='J10S11'&&lastOk7('evade'))return Math.max(1,Math.round(c*12/16))}catch(e){}return c}}
{const _oe2=onEvade6;onEvade6=function(){const r=_oe2.apply(this,arguments);try{if(K().c762r2&&B&&B.p6&&on('J10S6'))B.p6.j10h=1}catch(e){}return r}}
{const _h2=hitFoe;hitFoe=function(stat,pow,o){const r=_h2.apply(this,arguments);try{if(K().c762r2&&B&&B.p6&&B.p6.j10h&&o&&o.skill&&r&&!r.miss&&CK){const P=B.p6,now=acOf('p');if(P.j10hT!==now){P.j10hT=now;P.j10h=0;const s=rtS6(),h=Math.round(s.HP*.02*healInM6()),re=Math.min(h,s.HP-S.hp);S.hp+=re;const a=an();if(a)add(a,'j10s6heal',re)}}}catch(e){}return r}}
{const _fh=foeHit6;foeHit6=function(f,k,s,o){const r=_fh.apply(this,arguments);try{if(K().c762r2&&B&&B.chg7==='J07S13'&&!B.j713used&&r&&!r.miss&&r.d>0){r.d=Math.max(1,Math.round(r.d*.8));B.j713used=1;const a=an();if(a)add(a,'j713',1)}}catch(e){}return r}}
{const _us2=useSkill6;useSkill6=function(k){const rel=B&&B.chgRel===k;const r=_us2.apply(this,arguments);try{if(B&&(rel||!B.chg7))B.j713used=0}catch(e){}return r}}
{const _lr=ls7Rate;ls7Rate=function(r){if(K().c762r2&&CK&&CK.k==='J08S3'&&CK.corr)r=r+5;return _lr.call(this,r)}}
{const _su=skUsable7;skUsable7=function(k){if(K().c762r2&&k==='J11S10'){const s=rtS6(),est=s.HP*.15*(1+Math.min(30,s.HEALP||0)/100)*healInM6();if(!((s.HP-S.hp)>=est*.7||S.hp<s.HP*.3))return false}return _su.apply(this,arguments)}}
/* ================= 自動補給（模式） ================= */
V.SUP={'節省':{hp:.3,mp:0,cd:10},'均衡':{hp:.45,mp:.15,cd:10},'安全':{hp:.45,mp:.25,cd:8}};
{const _aa=autoAct;autoAct=function(){const m=K().supply;if(m&&B&&B.rt&&!B.busy&&B.auto&&B.rt.pg>=100){const w=B.rtw;if(w&&w.dg&&!B.guard){const rem=w.dur-w.t;if(rem>.15&&rem<.95){const a=an();if(a)add(a,'supGuard',1);return rtDo(w.mg?'@guard':'@parry')}}}return _aa.apply(this,arguments)}}
/* ================= 同行者 ================= */
{const _mk=mkAlly;mkAlly=function(){const a=_mk.apply(this,arguments);try{const C=K().ally762;if(a&&C){const c=C[a.id];if(c){const s=stats();a.pw=(c.base==='mag'?s.MAG:c.base==='atk'?s.ATK:Math.max(s.ATK,s.MAG))*c.k*(c.bond&&a.id==='luna'?1+Math.min(20,S.bond||0)*.02:1);a.t762=c.tank}}}catch(e){}return a}}
{const _at=allyTgt;allyTgt=function(){const A=B&&B.ally,C=K().ally762;if(!A||!C||A.t762==null)return _at.apply(this,arguments);if(A.hp<=0)return false;if(B.taunt>0){B.taunt--;const a=an();if(a)add(a,'taunt',1);return true}return Math.random()<A.t762}}
{const _ah=allyHurt;allyHurt=function(base){const a=an();if(a){add(a,'allyAbs',base||0);add(a,'allyAbsN',1)}return _ah.apply(this,arguments)}}
{const _aa=allyAct;allyAct=function(){const L=B?[B,...(B.adds||[])]:[];const h0=L.map(f=>f.hp),p0=S.hp;const r=_aa.apply(this,arguments);try{const a=an();if(a){let d=0;L.forEach((f,i)=>{if(f.hp<h0[i])d+=h0[i]-f.hp});add(a,'allyDmg',d);if(S.hp>p0)add(a,'allyHeal',S.hp-p0)}}catch(e){}return r}}
/* 每趟開始：依開關套用 */
SIM.preRun=function(){const k=K();if(k.mp762)V.mpOn();else V.mpOff();if(k.load762)V.apply(k.load762)};
})();
