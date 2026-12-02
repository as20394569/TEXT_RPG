/* 伺服器權威探索：伺服器遊戲視窗驅動（子代理 A）。客戶端載入但只在 window.__AUTHW 時啟用。契約見 docs/AUTHORITATIVE_CONTRACT.md
   - 所有會改變狀態的事都以一筆紀錄經 authApply 執行（與客戶端播放完全相同的路徑），保證客戶端照紀錄重播得到同樣的 S
   - 虛擬時鐘 V（毫秒，可為小數）：['a'] 與 ['w'] 取整數 ceil(V)；['t'] 記錄觸發當下的精確 V；['s',n] 每步 +50/rtSpd
     open 重播時由紀錄重建同一條時鐘與計時器登記時間，所以斷線重建後的續推與從未中斷完全相同 */
(function(){if(!window.__AUTHW||typeof AUTH==='undefined')return;
const P=AUTH.play={};let V=0,lastW=-1e15,trk=0,used=0,short=null;
const tipVis=()=>{try{const t=document.getElementById('tip');return !!(t&&!t.hidden)}catch(e){return false}};
const canStep=()=>!!(B&&B.rt&&!B.rt.done&&!MODAL&&!STORY&&!tipVis()&&!B.rt.paused);
const dtMs=()=>50/(typeof spdEff==='function'?spdEff():((S&&S.rtSpd)||1));   /* v24.6 共鬥固定 2 倍速 */
/* 首領預告／蓄力（只看遊戲狀態，決定段的切分；不改戰鬥邏輯）：
   B.rtw 為敵人出招前搖：dg（危險技／毀滅一擊，畫面出現 ⚠ 預告）或 k==='chg'（首領開始蓄力）；B.chg＝蓄力中 */
const TELE_MS=250;
const teleW=()=>{const w=B&&B.rt&&B.rtw;return w&&(w.dg||w.k==='chg')?w:null};
const telePend=()=>!!(B&&B.rt&&!B.rt.done&&(teleW()||B.chg));
/* 新登記的邏輯計時器：rt 改為登記當下的虛擬時間（到期＝rt+ms） */
function mark(){for(const id in AUTH.T){const t=AUTH.T[id];if(!t.__v){t.__v=1;t.rt=V}}}
function nextDue(){let b=null;for(const id in AUTH.T){const t=AUTH.T[id],d=t.rt+t.ms;if(!b||d<b.d||(d===b.d&&+id<b.id))b={id:+id,d}}return b}
/* 確認框：只在執行玩家操作時檢查 cq 是否足夠 */
{const _c=window.confirm,_p=window.prompt;
  window.confirm=function(m){if(trk&&AUTH.on&&AUTH.inL>0&&AUTH.replay){if(!AUTH.cq||!AUTH.cq.length){if(short==null)short=String(m==null?'':m);return false}used++}return _c.call(window,m)};
  window.prompt=function(m,d){if(trk&&AUTH.on&&AUTH.inL>0&&AUTH.replay){if(!AUTH.cq||!AUTH.cq.length){if(short==null)short=String(m==null?'':m);return null}used++}return _p.call(window,m,d)}}
const nres=()=>({a:0,s:0,t:0,bad:0,gate:[],err:[]});
function addErr(R,r){for(const x of (r.err||[]))if(R.err.length<10)R.err.push(x)}
/* 執行一筆（'a' 可帶後續 'c'），並維護虛擬時鐘 */
function run1(e,cs,R){const k=e[0];let r;
  if(k==='a'){V=Math.max(V,+e[4]||0);r=authApply([e].concat(cs||[]));if(r.a)R.a++;else R.bad++}
  else if(k==='s'){const n=e[1]|0;for(let i=0;i<n;i++){r=authApply([['s',1]]);if(r.s)R.s++;else R.bad++;V+=dtMs();mark();addErr(R,r)}return}
  else if(k==='t'){V=Math.max(V,+e[2]||0);r=authApply([e]);if(r.t)R.t++;else R.bad++}
  else if(k==='w'){V=Math.max(V,+e[1]||0);lastW=V;r=authApply([e]);if(!r.w)R.bad++}
  else if(k==='c')return;
  else if(k==='k'){if(isFinite(+e[3])&&+e[3]>0)V=Math.max(V,+e[3]);r=authApply([e]);if(r.bad)R.bad++}   /* 段開頭：還原上一段結束時的精確虛擬時間（閒置推進不會留下其他紀錄） */
  else{r=authApply([e]);if(r.bad)R.bad++}
  mark();addErr(R,r)}
function replay(log,R){for(let i=0;i<log.length;i++){const e=log[i];if(!Array.isArray(e))continue;
  if(e[0]==='a'){const cs=[];for(let j=i+1;j<log.length&&Array.isArray(log[j])&&log[j][0]==='c';j++)cs.push(log[j]);run1(e,cs,R)}else run1(e,null,R)}}
const hs=()=>({h:authHash(JSON.stringify(S)),hcore:authHashCore(S)});
P.open=function(j){const firstRules=(Array.isArray(j.log)?j.log:[]).find(e=>Array.isArray(e)&&e[0]==='k');AUTH.originVersion=['24.1','24.1.1','24.4','24.5','24.6'].includes(j.rulesVersion)?j.rulesVersion:'24.4';AUTH.ruleVersion=firstRules?(['24.5','24.6'].includes(firstRules[4])?firstRules[4]:AUTH.originVersion):'24.6';AUTH.rules=['24.5','24.6'].includes(AUTH.ruleVersion)?'current':'legacy';AUTH.historical=AUTH.rules==='legacy';AUTH.on=true;AUTH.replay=true;AUTH.inL=0;AUTH.T={};AUTH.cq=null;try{document.querySelectorAll('.enhfx').forEach(e=>e.remove())}catch(e){}
  S=typeof j.S==='string'?JSON.parse(j.S):j.S;try{oldGemPurge6()}catch(e){}B=null;RUN=null;STORY=null;MODAL=null;DROPS=[];DROPS6=[];FA=null;EFC=null;GM=false;MAINT=false;ISO8=null;try{CT={};if(!AUTH_UIV.includes('CT'))AUTH_UIV.push('CT')}catch(e){}   /* v24.4：二次確認（confirmTap）的狀態不可跨工作／跨角色殘留；改為每個角色各自保存、還原（CT 併入介面狀態清單） */
  
  authUiSet(j.ui||{});AUTH.rng=j.rng?{s:j.rng.map(x=>x>>>0)}:authSeed(j.seed);AUTH.rngD=authSeed(j.dseed||'d0');AUTH.tseq=j.tseq|0;
  V=+j.lastT||0;AUTH.now=V;AUTH.lastA=V;lastW=-1e15;
  const oldHistory=AUTH.historical;AUTH.historical=AUTH.rules==='legacy';try{render();if(MODAL)drawModal()}catch(e){}finally{AUTH.historical=oldHistory}AUTH.T={};
  const R=nres();replay(j.log||[],R);
  const opened=Object.assign(hs(),{quiet:authQuiet(),vt:V,inRun:!!(RUN||B),res:R,rulesVersion:AUTH.originVersion});AUTH.historical=false;return opened};
P.step=function(j){if(isFinite(+j.v0)&&+j.v0>V)V=+j.v0;   /* 伺服器帶回上一段的精確結束時間：worker 重建後補回閒置推進的時間（必須在計算段起點前） */
  const R=nres(),log=[],tm=[],V0=V,want=Math.max(0,Math.min(60000,+j.want||1000));let end=V0+want,tele=0;
  const rec=(e,t0)=>{log.push(e);tm.push(Math.round(t0-V0))};
  const ke=['k',String(j.seed||''),String(j.dseed||''),V,'24.6'];run1(ke,null,R);rec(ke,V);
  /* 玩家操作：閘門 enforce；非法的不執行不記錄 */
  let ai=-1;for(const a of (j.acts||[])){ai++;if(!Array.isArray(a)||typeof a[0]!=='string'){R.gate.push('bad');continue}
    const name=a[0],v0=a[1],vv=(v0==null||typeof v0==='object')?null:(typeof v0==='number'?v0:String(v0).slice(0,80));
    const inp=(a[2]&&typeof a[2]==='object')?a[2]:0,cq=Array.isArray(a[3])?a[3]:[];
    if(AUTH_SROLL.has(name)||AUTH_RUNSTART.has(name)&&(RUN||B||STORY)){R.gate.push((AUTH_SROLL.has(name)?'roll:':'')+name+':'+vv);continue}
    const t=Math.ceil(V),e=['a',name,vv,inp,t],cs=cq.map(x=>['c',x]);
    trk=1;used=0;short=null;let r;try{r=authApply([e].concat(cs),{gate:'enforce'})}finally{trk=0}
    if(short!=null)return Object.assign(hs(),{log,tm,vt:Math.round(V-V0),end:'confirm',ask:short,ai,res:R,view:{run:!!RUN,battle:!!B},rollback:1});
    addErr(R,r);if(!r.a){for(const g of (r.gate||[name+':'+vv]))R.gate.push(g);continue}
    V=t;R.a++;mark();rec(e,V);for(let i=0;i<used;i++)rec(cs[i],V)}
  /* 推進虛擬時間；預告／蓄力進行中：段長上限 TELE_MS（玩家看到預告後仍保有幾乎完整的反應時間） */
  if(telePend()){end=Math.min(end,V0+TELE_MS);tele=1}
  let endR='more',sN=0,sT0=0,guard=0;
  const flushS=()=>{if(sN){rec(['s',sN],sT0);sN=0}};
  while(guard++<200000){const d=nextDue();
    if(d&&d.d<=V){flushS();const e=['t',d.id,V];rec(e,V);run1(e,null,R);continue}
    if(authQuiet()){endR='quiet';break}
    if(canStep()){const dt=dtMs();if(V+dt>end+1e-6){endR='more';break}
      if(!sN)sT0=V;sN++;const w0=teleW(),c0=!!B.chg;const r=authApply([['s',1]]);if(r.s)R.s++;else R.bad++;addErr(R,r);V+=dt;mark();
      if(!authQuiet()&&(teleW()&&teleW()!==w0||B&&B.chg&&!c0)){tele=2;endR='more';break}   /* 預告剛出現：立刻結束本段讓客戶端顯示 */
      continue}
    flushS();
    if(d){if(d.d<=end){V=Math.max(V,d.d);continue}V=Math.max(V,end);endR='more';break}
    /* 戰鬥卡住保險（距上次操作 ≥9 秒、戰鬥中、沒有計時器也無法推進；兩次間隔 ≥10 秒） */
    if(B&&!MODAL&&!STORY&&!(B.rt&&B.rt.paused)&&(B.rt?B.rt.done:B.busy)){const tw=Math.max(Math.ceil(V),Math.ceil((AUTH.lastA||0)+9000),Math.ceil(lastW+10000));
      if(tw<=end){V=tw;const e=['w',tw];rec(e,V);run1(e,null,R);continue}V=Math.max(V,end);endR='more';break}
    endR='input';break}
  flushS();
  const out=Object.assign(hs(),{log,tm,vt:Math.round(V-V0),ve:V,end:endR,res:R,view:Object.assign({run:!!RUN,battle:!!B},typeof coopView6==='function'&&(RUN&&RUN.coop||COOPV6)?{coop:coopView6()}:{},typeof fieldView6==='function'&&(RUN&&RUN.map||FIELDV6)?{field:fieldView6()}:{})});   /* v24.6 共鬥：回報自己對首領的累計傷害 */if(tele)out.tele=tele;
  if(endR==='quiet'){const st={S:JSON.stringify(S),ui:authUiGet(),rng:AUTH.rng.s.slice(),tseq:AUTH.tseq,lastT:Math.ceil(V)};st.info=authInfo();out.state=st}
  return out};
/* 測試／除錯：目前畫面上可按的按鈕與狀態 */
P.view=function(full){const L=[];try{for(const sel of ['#tip','#modal','#main'])document.querySelectorAll(sel+' [data-a]').forEach(el=>{if(!el.disabled&&!(sel==='#tip'&&el.closest('#tip').hidden))L.push([el.dataset.a,el.dataset.v==null?null:el.dataset.v,sel])})}catch(e){}
  return {btns:L,run:!!RUN,battle:!!B,auto:!!(B&&B.auto),rt:!!(B&&B.rt),done:!!(B&&B.rt&&B.rt.done),paused:!!(B&&B.rt&&B.rt.paused),story:!!STORY,modal:MODAL&&MODAL.k||null,tip:tipVis(),view:RUN&&RUN.view&&RUN.view.type||null,timers:Object.keys(AUTH.T).length,V,hp:S&&S.hp,lv:S&&S.lv,gold:S&&S.gold,S:full?JSON.stringify(S):undefined}};
})();
