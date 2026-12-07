/* 伺服器權威探索：客戶端播放與操作佇列（子代理 B）。只在 ONL.flags.play 時啟用。契約見 docs/AUTHORITATIVE_CONTRACT.md
   - 探索（RUNSTART → 結束回城）期間：玩家操作只排入佇列送給伺服器，本機不執行遊戲邏輯
   - 播放伺服器已確定的段（chunk）：照原速逐筆以 authApply 重播；['s',n] 依 20 步/秒×rtSpd 逐步取用
   - 每段播完比對 h；不一致 → play/state 從 S0 完整重播恢復
   - 網路錯誤以同一 k 重送（伺服器冪等）；重新整理／重新登入 → play/state 重建後接續
   - 旗標關閉、非線上角色、伺服器重播視窗（AUTH.worker）：完全不介入 */
(function(){
if(typeof AUTH==='undefined'||AUTH.worker)return;
const PR={starting:0,lastPlay:null,raf:0,lt:0,tick:0,inApply:0,el:null};
AUTH.prx=PR;
const PR_WANT=1000,PR_PREFETCH=1300,PR_PRIO_MAX=2500,PR_WANT_B=500,PR_PREFETCH_B=800;   /* 戰鬥中改用較小的段與預取量（_B）：操作（自動、技能）約 1 秒內生效 */
/* 按下自動／加速的即時顯示：伺服器生效前先顯示玩家選的狀態；na／ns＝尚未重播到的切換次數。只影響畫面與播放速度，不動 S／B */
const PROPT=window.PROPT={auto:null,spd:0,na:0,ns:0};
function prOptReset(){PROPT.auto=null;PROPT.spd=0;PROPT.na=0;PROPT.ns=0}
function prOptClick(k){try{if(!B||!B.rt)return;
  if(k==='rtAuto'){PROPT.auto=!(PROPT.auto!=null?PROPT.auto:!!B.auto);PROPT.na++;const x=document.getElementById('xauto');if(x)x.classList.toggle('on',PROPT.auto)}
  else if(k==='rtSpd'){if(RUN&&RUN.coop)return;PROPT.spd=((PROPT.spd||(S&&S.rtSpd)||1)%3)+1;PROPT.ns++;const x=document.getElementById('xspd');if(x)x.textContent='×'+PROPT.spd}}catch(e){}}
function prOptSeen(L){for(const e of L){if(!Array.isArray(e)||e[0]!=='a')continue;
  if(e[1]==='rtAuto'&&PROPT.na>0&&--PROPT.na===0)PROPT.auto=null;
  if(e[1]==='rtSpd'&&PROPT.ns>0&&--PROPT.ns===0)PROPT.spd=0}}   /* 封測實測：經 Cloudflare 通道每段往返約數百毫秒，緩衝不足 600ms 會停格；提早預取（只取已提交的段，不洩漏未來） */
/* 預取門檻隨段長縮短（首領預告期間伺服器回 ~250ms 短段：門檻也縮到同量級，避免累積多段延遲操作） */
const prInB=()=>!!(typeof B!=='undefined'&&B&&B.rt);
const prPrefetch=pr=>prInB()?PR_PREFETCH_B:PR_PREFETCH;
/* 戰鬥手動操作（技能 rtCmd、道具、防禦／招架、rtAuto、rtPause…）：優先送出 */
const prPrioAct=k=>/^rt/.test(k)||!!(typeof B!=='undefined'&&B&&B.rt);
/* 純介面操作：本機執行、不送出；若動到 S 則本機還原並改為送出。rtSpd／tipOk／story*／rtAuto／rtPause 照常送出；closeM 另行處理 */
const PR_LOCAL=new Set(['tab','openM','closeM','pcOpen','pcTab','bgmT','shakeT','mute']);
const prLocalAct=k=>PR_LOCAL.has(k)||/^onl/.test(k);
const prOn=()=>!!(typeof ONL!=='undefined'&&ONL.flags&&ONL.flags.play&&AUTH.on&&!AUTH.worker);
const prVV=v=>(v==null||typeof v==='object')?null:(typeof v==='number'?v:String(v).slice(0,80));
const prRAF=window.requestAnimationFrame.bind(window),prCAF=window.cancelAnimationFrame.bind(window);

/* ---------- 等待指示 ---------- */
function prInd(){let m='';const pr=AUTH.pr;
  if(pr){if(pr.fail>0)m='連線不穩，重試中…';else if(pr.rec)m='同步中…';else if(!pr.q.length&&(pr.inf||pr.pend.length))m='等待伺服器…'}
  else if(PR.starting)m='等待伺服器…';
  let el=document.getElementById('prwait');
  if(!m){if(el)el.hidden=true;return}
  if(!el){el=document.createElement('div');el.id='prwait';el.style.cssText='position:fixed;left:50%;bottom:72px;transform:translateX(-50%);z-index:9998;background:rgba(20,24,40,.82);color:#fff;font-size:12px;padding:4px 10px;border-radius:10px;pointer-events:none';document.body.appendChild(el)}
  if(el.textContent!==m)el.textContent=m;el.hidden=false}

/* ---------- 狀態 ---------- */
function prNew(run){const pr={run,k:-1,q:[],pend:[],inf:null,busy:0,end:'',prio:0,lastVt:0,fail:0,retryAt:0,recN:0,mism:0,bad:0,rec:0,needRec:0,srvModal:MODAL};AUTH.pr=pr;prPump();return pr}
function prAp(L){PR.inApply=1;try{const r=authApply(L);if(r&&r.bad&&AUTH.pr)AUTH.pr.bad+=r.bad;if(r&&r.err&&r.err.length)PR.lastErr=r.err}finally{PR.inApply=0}if(AUTH.pr)AUTH.pr.srvModal=MODAL}
function prPush(pr,ch){pr.q.push(Object.assign({},ch,{i:0,t:0,sd:0,log:ch.log||[],tm:ch.tm||[],vt:+ch.vt||0}));pr.end=ch.end||'more';if(pr.end==='more'&&+ch.vt>0)pr.lastVt=+ch.vt}
const prRemain=pr=>pr.q.reduce((a,c)=>a+Math.max(0,c.vt-c.t),0);

/* ---------- 播放 ---------- */
function prAdvance(pr,dt){let rem=dt,g=0;
  while(g++<100000&&AUTH.pr===pr&&!pr.rec){const c=pr.q[0];if(!c)break;const L=c.log,T=c.tm;
    if(c.i>=L.length){const left=c.vt-c.t;if(left>0){if(rem<=0)break;const u=Math.min(rem,left);c.t+=u;rem-=u;if(c.t<c.vt)break}pr.q.shift();prChunkDone(pr,c);continue}
    const e=L[c.i],t0=+T[c.i]||0;
    if(c.t<t0){if(rem<=0)break;const u=Math.min(rem,t0-c.t);c.t+=u;rem-=u;if(c.t<t0)break}
    if(Array.isArray(e)&&e[0]==='s'){const n=e[1]|0,d=50/(typeof spdEff==='function'?spdEff():((S&&S.rtSpd)||1));
      const target=rem===Infinity?n:Math.min(n,Math.floor((c.t+rem-t0)/d+1e-6));
      if(target>c.sd){prAp([['s',target-c.sd]]);c.sd=target}
      if(c.sd>=n){const end=t0+n*d;rem-=Math.max(0,end-c.t);c.t=Math.max(c.t,end);c.i++;c.sd=0;continue}
      c.t+=rem;rem=0;break}
    let j=c.i+1;if(Array.isArray(e)&&e[0]==='a')while(j<L.length&&Array.isArray(L[j])&&L[j][0]==='c')j++;   /* 操作連同其後的確認框答案一起重播 */
    const sl=L.slice(c.i,j);prAp(sl);prOptSeen(sl);c.i=j}}
function prChunkDone(pr,c){
  if(c.end==='quiet'){prFinish(pr,c.settled);return}
  if(c.h&&pr.recN<3){const h=authHash(JSON.stringify(S));if(h!==c.h){pr.mism++;pr.recN++;prRecover(pr,'hash')}}}
function prFinish(pr,st){if(AUTH.pr!==pr)return;AUTH.pr=null;prInd();
  if(st&&st.S){const s=Object.assign({},st);if(typeof s.S!=='string')s.S=JSON.stringify(s.S);authAdopt(s,true)}else authResync()}
function prFrame(ts){const pr=AUTH.pr;if(!pr){PR.raf=0;return}PR.raf=prRAF(prFrame);
  let dt=Math.min(100,Math.max(0,ts-(PR.lt||ts)));PR.lt=ts;
  try{const tip=document.getElementById('tip');
    const localPause=(MODAL&&MODAL!==pr.srvModal)||(document.hidden);   /* 自己打開的視窗：比照單機暫停播放（伺服器只會等，不會超前） */
    if(!B||!B.rt){if(PROPT.na||PROPT.ns||PROPT.auto!=null||PROPT.spd)prOptReset()}
    if(B&&B.rt&&!localPause){if(ts<RTK.sl)dt*=.18;if(RTK.hs>0){RTK.hs-=dt;dt=0}
      if(PROPT.spd&&!(RUN&&RUN.coop))dt*=PROPT.spd/((S&&S.rtSpd)||1)}   /* 加速立即有感：已預取的內容先用新速度播放，伺服器生效後比值回到 1 */
    if(!localPause&&!pr.rec)prAdvance(pr,dt)}catch(e){PR.lastErr=[String(e&&e.message||e).slice(0,160)]}
  void 0}
function prPump(){if(!PR.raf){PR.lt=0;PR.raf=prRAF(prFrame)}if(!PR.tick)PR.tick=setInterval(prTick,100)}

/* ---------- 網路 ---------- */
function prTick(){try{prWrapAct();prInd();const pr=AUTH.pr;if(!pr)return;if(pr.busy||pr.rec||AUTH.st==='taken')return;if(Date.now()<pr.retryAt)return;
  if(pr.needRec){prRecover(pr,'retry');return}
  if(pr.inf){prSend(pr);return}
  if(pr.end==='more'&&prRemain(pr)<prPrefetch(pr)){prSend(pr);return}
  if(pr.end==='more'&&pr.prio&&pr.pend.length&&prRemain(pr)<PR_PRIO_MAX){prSend(pr);return}
  if(pr.end==='input'&&pr.pend.length){prSend(pr);return}}catch(e){PR.lastErr=[String(e&&e.message||e).slice(0,160)]}}
function prAsk(m){try{return window.confirm(String(m||'確定嗎？'))?1:0}catch(e){return 0}}
async function prSend(pr){if(pr.busy)return;if(!pr.inf){pr.inf={k:pr.k+1,acts:pr.pend.splice(0)};pr.prio=0}pr.busy=1;let r;
  try{r=await onlApi('play/step',{sid:authSid,run:pr.run,k:pr.inf.k,acts:pr.inf.acts,want:pr.inf.want||(pr.inf.want=prInB()?PR_WANT_B:PR_WANT)})}catch(e){r={s:0,j:{}}}finally{pr.busy=0}
  if(AUTH.pr!==pr)return;const j=r.j||{};
  if(r.s===200&&j.chunk){if(j.k!=null&&j.k!==pr.inf.k){if(j.k<=pr.k)return;}   /* 舊回應：忽略 */
    if(j.field_miss&&j.field_miss.length){try{FIELDST6={};toast('這隻魔物已經被別人搶先了');}catch(e){}}   /* v24.6 野外搶怪失敗 */
    const ch=j.chunk;pr.fail=0;
    if(ch.end==='confirm'){const A=pr.inf.acts;const i=Number.isInteger(ch.ai)?ch.ai:A.length-1;
      if(i<0||!A[i]||(A[i][3]||[]).length>=8){pr.inf=null;pr.retryAt=Date.now()+1000;return}   /* 沒有可作答的操作：放棄這次送出 */
      if(!prAsk(ch.ask)){A.splice(i,1);if(!A.length){pr.inf=null;return}prSend(pr);return}   /* 取消：丟掉這個操作；沒有其他操作就不送（段號未消耗） */
      A[i][3]=(A[i][3]||[]).concat([1]);prSend(pr);return}   /* 同一段帶答案重送 */
    pr.k=j.k!=null?j.k:pr.inf.k;pr.inf=null;prPush(pr,ch);
    if(ch.end==='input'&&pr.pend.length||pr.prio&&pr.pend.length)prTick();return}   /* 優先操作在請求途中排入：這段一回來就接著送 */
  if(r.s===0||r.s>=500||r.s===401||r.s===403){pr.fail++;pr.retryAt=Date.now()+Math.min(8000,400*Math.pow(2,Math.min(5,pr.fail)));return}   /* 同一 k 冪等重送，保留操作 */
  if(r.s===429){pr.retryAt=Date.now()+Math.max(300,Math.min(10000,+j.wait||1500));return}
  if(r.s===409&&j.error==='session'){prTaken();return}
  if(r.s===409&&j.error==='in battle'){toast('戰鬥中無法撤退');const A=pr.inf.acts.filter(a=>!/^retreat/.test(a[0]));pr.inf=A.length?{k:pr.inf.k,acts:A}:null;return}   /* 丟掉撤退操作，其餘同一段重送 */
  prRecover(pr,'err:'+r.s+':'+(j.error||''))}
function prTaken(){AUTH.st='taken';try{authBar();authBlocked()}catch(e){}}

/* ---------- 恢復：play/state 從 S0 完整重播 ---------- */
function prRebuild(pr,run){
  if(pr.inf){if((run.k|0)<pr.inf.k)pr.pend=pr.inf.acts.map(a=>[a[0],a[1],a[2],[]]).concat(pr.pend);pr.inf=null}
  const s0=typeof run.S0==='string'?run.S0:JSON.stringify(run.S0);
  const wasOn=AUTH.on;AUTH.on=false;AUTH.originVersion=['24.1','24.1.1','24.4','24.5','24.6'].includes(run.rulesVersion)?run.rulesVersion:'24.4';const firstRule=(run.log||[]).find(e=>e&&e[0]==='k');AUTH.ruleVersion=firstRule?(['24.5','24.6'].includes(firstRule[4])?firstRule[4]:AUTH.originVersion):'24.6';AUTH.rules=['24.5','24.6'].includes(AUTH.ruleVersion)?'current':'legacy';AUTH.historical=AUTH.rules==='legacy';
  try{S=JSON.parse(s0);try{oldGemPurge6()}catch(e){}EFC=null;B=null;RUN=null;STORY=null;MODAL=null;try{DROPS=[];DROPS6=[]}catch(e){}
    try{prCAF(RTK.raf);RTK.raf=0;RTK.acc=0}catch(e){}for(const k in AUTH.T){try{if(AUTH.T[k].h)AUTH_CT(AUTH.T[k].h)}catch(e){}}AUTH.T={};
    try{const tp=document.getElementById('tip');if(tp)tp.hidden=true}catch(e){}
    authUiSet(run.ui0||{});AUTH.rng=run.rng0?{s:run.rng0.map(x=>x>>>0)}:authSeed(run.seed0);AUTH.tseq=run.tseq0|0;AUTH.now=AUTH.lastA=+run.lastT0||0;AUTH.log=[]}
  finally{AUTH.on=wasOn;AUTH.historical=false}
  prOptReset();pr.srvModal=MODAL;prAp(run.log||[]);
  pr.run=run.id!=null?run.id:pr.run;pr.k=run.k|0;pr.q=[];pr.end=run.end&&run.end!=='quiet'&&run.end!=='confirm'?run.end:'more';pr.fail=0;   /* 上一段的停點（沒有就直接要下一段；伺服器若在等操作會立刻回 input） */
  try{render();if(MODAL)drawModal()}catch(e){}
  if(B&&B.rt&&!RTK.raf){RTK.lt=performance.now();RTK.raf=prRAF(rtLoop)}}
async function prRecover(pr,why){if(pr.rec)return;pr.rec=1;pr.needRec=0;PR.lastRec=why;let r;
  try{r=await onlApi('play/state',{sid:authSid})}catch(e){r={s:0,j:{}}}
  try{if(AUTH.pr!==pr)return;
    if(r.s===200&&r.j&&r.j.run){prRebuild(pr,r.j.run);return}
    if(r.s===200){AUTH.pr=null;await authResync();if(r.j&&r.j.reset)toast('遊戲已更新，這趟探索無法接續，角色回到出發前的狀態');return}   /* 探索已在伺服器結算（或因遊戲更新而結束） */
    if(r.s===409&&r.j&&r.j.error==='session'){prTaken();return}
    pr.needRec=1;pr.retryAt=Date.now()+2000}
  finally{pr.rec=0;prInd()}}
async function prRestore(){let r;try{r=await onlApi('play/state',{sid:authSid})}catch(e){r={s:0,j:{}}}
  if(r.s===200&&r.j&&r.j.reset){toast('遊戲已更新，這趟探索無法接續，角色回到出發前的狀態');try{await authResync()}catch(e){}}
  if(r.s!==200||!r.j||!r.j.run)return false;
  const pr=AUTH.pr||prNew(r.j.run.id);pr.rec=1;try{prRebuild(pr,r.j.run)}finally{pr.rec=0}
  try{TAB='adv';render()}catch(e){}toast('已接續探索');return true}
AUTH.prRestore=prRestore;

/* ---------- 開始探索 ---------- */
async function prStart(k,vv,inp){if(PR.starting||AUTH.pr)return;if(!authQuiet()){toast('請先完成目前的戰鬥或探索');return}
  PR.starting=1;prInd();
  try{if(!await authIdle(10000)){toast('同步中，請稍候再試');return}
    const act=[k,vv,inp];
    for(let n=0;n<8;n++){const r=await onlApi('play/start',Object.assign({sid:authSid,base:AUTH.ver,act,gv:NEWS[0].v},k==='startDg'&&typeof HELPSEL6!=='undefined'&&HELPSEL6?{help:HELPSEL6}:{},k==='coopStart'&&typeof COOPSEL6!=='undefined'&&COOPSEL6?{coop:COOPSEL6}:{}));const j=r.j||{};try{if(r.s===200&&typeof HELP6!=='undefined')HELP6=j.help||null;if(r.s===200&&typeof COOP6!=='undefined')COOP6=j.coop||null}catch(e){}   /* v24.6 組隊副本：隊友資料以伺服器回傳為準 */
      if(r.s===200&&j.chunk){if(j.chunk.end==='confirm'){if(!prAsk(j.chunk.ask))return;act[3]=(act[3]||[]).concat([1]);continue}
        const pr=prNew(j.run);pr.k=j.k|0;prPush(pr,j.chunk);return}
      if(k==='coopStart'&&r.s!==200&&typeof COOPERR6!=='undefined'){toast(COOPERR6[j.error]||('無法開始共鬥：'+(j.error||r.s)));COOPR6=null;return}
      if((r.s===403||r.s===400)&&(j.error==='not friend'||j.error==='bad help')){HELPSEL6=0;HELPC6=null;toast('這位隊友已經不能借用（不是好友或公會成員），請重新選擇');try{render()}catch(e){}return}
      if(r.s===409){if(j.error==='session'){prTaken();return}if(j.error==='in run'){await prRestore();return}if(j.error==='stale'){await authResync();toast('角色已在其他裝置更新，請再試一次');return}toast('無法開始探索：'+(j.error||r.s));return}
      if(r.s===0){toast('伺服器離線，請稍後再試');return}
      toast(r.s===429?'操作太快，請稍候':'伺服器忙碌，請稍後再試');return}}
  finally{PR.starting=0;prInd()}}

/* ---------- 攔截操作 ---------- */
function prLocal(f,self,args,onChange){const s0=S?JSON.stringify(S):null;
  try{return f.apply(self,args)}finally{   /* 純介面操作若動到角色資料（例如看公告記錄已讀）：本機還原，改送伺服器執行 */
    if(s0&&S&&JSON.stringify(S)!==s0){const o=JSON.parse(s0);for(const x of Object.keys(S))if(!(x in o))delete S[x];for(const x in o)if(JSON.stringify(S[x])!==JSON.stringify(o[x]))S[x]=o[x];EFC=null;if(onChange)onChange()}}}
function prWrapAct(){for(const k of Object.keys(ACT)){const f=ACT[k];if(typeof f!=='function'||f.__pr)continue;
  const w=function(v,t){
    if(AUTH.replay||AUTH.inL>0||AUTH.worker)return f.apply(this,arguments);
    const pr=AUTH.pr;
    if(!pr){if(AUTH_RUNSTART.has(k)&&S&&S.idle){toast('背景掛機中不能出發，請先到冒險頁結束掛機');return}
      if(prOn()&&AUTH_RUNSTART.has(k)&&AUTH.st!=='taken'&&AUTH.st!=='offline'){return prStart(k,prVV(v),authInputs())}
      if(PR.starting&&prOn()&&!prLocalAct(k)){toast('正在連線伺服器，請稍候');return}
      return f.apply(this,arguments)}
    /* 探索進行中 */
    if(k==='closeM'){const srv=pr.srvModal&&MODAL===pr.srvModal;prLocal(()=>{MODAL=null;drawModal()},null,[]);if(srv){pr.pend.push(['closeM',null,0,[]]);pr.srvModal=null}return}   /* 邏輯打開的視窗：伺服器也要關，否則伺服器端戰鬥一直暫停 */
    if(prLocalAct(k)){const a=[k,prVV(v),authInputs(),[]];return prLocal(f.__f||f,this,arguments,()=>{pr.pend.push(a);if(pr.end==='input'&&!pr.busy&&!pr.inf)prTick()})}
    if(AUTH_BLOCK.has(k)||AUTH_SROLL.has(k)||AUTH_RUNSTART.has(k)){toast('探索中無法使用這個功能');return}
    if(AUTH_NOLOG.test(k)||AUTH_NOLOG2.test(k))return f.apply(this,arguments);
    if(AUTH.st==='taken'){authBlocked();return}
    const a=[k,prVV(v),authInputs(),[]],z=pr.pend[pr.pend.length-1];
    if(z&&z[0]===a[0]&&z[1]===a[1]&&!/^rt(Auto|Pause|Spd)$/.test(k))return;   /* 連點同一顆按鈕 */
    pr.pend.push(a);prOptClick(k);if(k==='dropEq'&&t&&t.tagName){try{t.disabled=true;t.textContent='換上中…'}catch(e){}}prInd();   /* 換上：按下立刻停用按鈕，伺服器生效後移除 */if(pr.end==='more'&&prPrioAct(k))pr.prio=1;   /* 不等預取門檻：立刻送（途中則等回來後立刻送）；伺服器在下一段開頭生效 */
    if((pr.end==='input'||pr.prio)&&!pr.busy&&!pr.inf)prTick()};
  w.__pr=1;w.__auth=f.__auth;w.__f=f.__f||f;ACT[k]=w}}
prWrapAct();

/* ---------- 本機不得自行推進戰鬥／觸發邏輯 ---------- */
{const _rl=rtLoop;rtLoop=function(ts){if(!AUTH.pr)return _rl.apply(this,arguments);
  RTK.raf=prRAF(rtLoop);RTK.now=ts;RTK.lt=ts;RTK.acc=0;if(!B||!B.rt){prCAF(RTK.raf);RTK.raf=0;return}
  if(document.getElementById('rtb'))try{rtFrame()}catch(e){}}}
{const _rs=rtStep;rtStep=function(){if(AUTH.pr&&!AUTH.replay)return;return _rs.apply(this,arguments)}}
try{const _wd=wdAct;wdAct=function(){if(AUTH.pr&&!AUTH.replay)return;return _wd.apply(this,arguments)};wdAct.__f=_wd.__f||_wd}catch(e){}
try{const _aa=autoAct;autoAct=function(){if(AUTH.pr&&!AUTH.replay&&AUTH.inL===0)return;return _aa.apply(this,arguments)}}catch(e){}

/* ---------- 斷線／重新整理：char/state 帶 play → 重建 ---------- */
{const _oa=onlApi;onlApi=async function(p){const r=await _oa.apply(this,arguments);if(p==='char/state'&&r&&r.s===200&&r.j)PR.lastPlay=r.j.play||null;return r}}
{const _ab=authBoot;authBoot=async function(){PR.lastPlay=null;const r=await _ab.apply(this,arguments);
  if(PR.lastPlay&&AUTH.on&&AUTH.st==='ok'&&ONL.flags&&ONL.flags.play){try{await prRestore()}catch(e){}}return r}}
})();
