/* ============================================================================
   auth10.js：線上權威角色（伺服器重播驗證）
   - 線上角色的所有遊戲操作（點擊、戰鬥時間步、計時器、確認框）都記錄成操作紀錄
   - 遊戲邏輯使用伺服器發的種子亂數；畫面特效使用原生亂數，不影響結果
   - 伺服器用同一份遊戲程式（Node＋jsdom）重播紀錄，得到正式的角色資料；客戶端結果只用來顯示
   - 這個檔案同時給瀏覽器和伺服器重播程式使用
   ============================================================================ */
const AUTH={on:false,replay:false,inL:0,rng:null,ep:0,tseq:0,T:{},now:0,log:[],cq:null,sent:0,
  ver:0,hash:'',st:'off',pend:null,stepsAll:0,lastSrv:0,bad:0,dbg:null,worker:!!window.__AUTHW};AUTH.replay=AUTH.worker;
const AUTH_NR=Math.random,AUTH_ST=window.setTimeout.bind(window),AUTH_CT=window.clearTimeout.bind(window),AUTH_D=window.Date,AUTH_DN=AUTH_D.now.bind(AUTH_D);
/* ---------- 種子亂數 sfc32（狀態可序列化） ---------- */
function authSeed(hex){const h=String(hex||'0').padEnd(32,'0');const s=[0,1,2,3].map(i=>parseInt(h.slice(i*8,i*8+8),16)>>>0);const r={s};for(let i=0;i<15;i++)authNext(r);return r}
function authNext(r){let [a,b,c,d]=r.s;a>>>=0;b>>>=0;c>>>=0;d>>>=0;let t=(a+b|0)+d|0;d=d+1|0;a=b^b>>>9;b=c+(c<<3)|0;c=c<<21|c>>>11;c=c+t|0;r.s=[a>>>0,b>>>0,c>>>0,d>>>0];return (t>>>0)/4294967296}
/* 裝備掉落與生成：獨立的「掉落亂數」。伺服器每批用新的秘密種子，客戶端事先無法得知（本機只顯示暫定結果，同步後以伺服器為準） */
AUTH.rngD=null;AUTH.randD=function(){if(!AUTH.rngD)AUTH.rngD=authSeed(Array.from({length:4},()=>Math.floor(AUTH_NR()*4294967296).toString(16).padStart(8,'0')).join(''));return authNext(AUTH.rngD)};
function authDrop(fn){if(typeof fn!=='function'||fn.__drop)return fn;const w=function(){if(!AUTH.on||Math.random!==AUTH.rand)return fn.apply(this,arguments);const pr=Math.random;Math.random=AUTH.randD;AUTH.dropUsed=1;try{return fn.apply(this,arguments)}finally{Math.random=pr}};w.__drop=1;return w}
const AUTH_DROPK=new Set(['gear','uid','dex','pity','gbox','items']);
function authHashCore(Sx){const o={};for(const k in Sx)if(!AUTH_DROPK.has(k))o[k]=Sx[k];return authHash(JSON.stringify(o))}
AUTH.rand=function(){if(AUTH.rtr)AUTH.rtr.push(String(new Error().stack).split('\n').slice(2,14).map(x=>x.trim().split(' ')[1]).join('<'));return AUTH.rng?authNext(AUTH.rng):AUTH_NR()};
/* ---------- 邏輯／特效兩種執行環境 ---------- */
function authLogic(fn,self,args){if(AUTH.inL>0||!AUTH.on)return fn.apply(self,args);AUTH.inL++;const pr=Math.random;Math.random=AUTH.rand;try{return fn.apply(self,args)}finally{Math.random=pr;AUTH.inL--;if(AUTH.mon&&!AUTH.inL)AUTH.fp=authFp()}}
/* 除錯：偵測「不在操作紀錄裡」的狀態改動（伺服器不會重播的改動） */
function authFp(){try{const b=B?JSON.stringify([B.hp,B.busy,B.rt&&B.rt.pg,B.rt&&B.rt.t,B.rt&&B.rt.done,(B.adds||[]).map(f=>f.hp),B.rtg,B.st]):'-';return JSON.stringify(S)+'|'+b+'|'+JSON.stringify(RUN&&{s:RUN.step,v:RUN.view&&RUN.view.type,n:RUN.nodes})}catch(e){return 'err'}}
function authNat(fn){if(typeof fn!=='function'||fn.__nat)return fn;const w=function(){if(!AUTH.inL)return fn.apply(this,arguments);const l=AUTH.inL,r=Math.random;AUTH.inL=0;Math.random=AUTH_NR;try{return fn.apply(this,arguments)}finally{AUTH.inL=l;Math.random=r}};w.__nat=1;return w}
/* 時間：邏輯中固定為該筆操作的時間（伺服器會校正） */
{const D=AUTH_D;class AD extends D{constructor(...a){if(!a.length&&AUTH.on&&AUTH.inL>0)super(AUTH.now);else super(...a)}static now(){return AUTH.on&&AUTH.inL>0?AUTH.now:AUTH_DN()}}window.Date=AD}
/* 計時器：邏輯中登記的計時器有序號，觸發時記錄；重播時依紀錄觸發 */
const AUTH_VIS=/v7_fx\.js/;
window.setTimeout=function(fn,ms,...a){if(!AUTH.on||AUTH.inL===0||typeof fn!=='function'||AUTH_VIS.test(String(new Error().stack).split('\n')[2]||'')){if(AUTH.worker)return 0;return AUTH_ST(fn,ms,...a)}
  const id=++AUTH.tseq;if(AUTH.replay){AUTH.T[id]={fn,a,ms:+ms||0,rt:AUTH.now};return -id}
  const h=AUTH_ST(()=>{if(!AUTH.T[id])return;delete AUTH.T[id];authRec(['t',id,authNow()]);authLogic(fn,null,a)},ms);AUTH.T[id]={h,fn,a,ms:+ms||0,rt:AUTH.now};return -id};
window.clearTimeout=function(i){if(typeof i==='number'&&i<0){const t=AUTH.T[-i];if(t){if(t.h)AUTH_CT(t.h);delete AUTH.T[-i]}return}return AUTH_CT(i)};
{const _c=window.confirm;window.confirm=function(m){if(!AUTH.on||AUTH.inL===0)return _c.call(window,m);if(AUTH.replay)return AUTH.cq&&AUTH.cq.length?!!AUTH.cq.shift():false;const r=!!_c.call(window,m);authRec(['c',r?1:0]);return r}}
{const _p=window.prompt;window.prompt=function(m,d){if(!AUTH.on||AUTH.inL===0)return _p.call(window,m,d);if(AUTH.replay)return AUTH.cq&&AUTH.cq.length?AUTH.cq.shift():null;const r=_p.call(window,m,d);authRec(['c',r==null?null:String(r).slice(0,40)]);return r}}
/* ---------- 紀錄 ---------- */
function authRec(e){if(!AUTH.on||AUTH.replay)return;const L=AUTH.log;if(AUTH.dbg){if(e[0]==='s')e=['s',1];if(AUTH.rtrAll){if(AUTH.rtr)AUTH.rtrAll.push(AUTH.rtr);AUTH.rtr=[]}AUTH.dbg.push(authTr());L.push(e);return}if(e[0]==='s'){const z=L[L.length-1];if(z&&z[0]==='s'){z[1]++;return}e=['s',1]}L.push(e);if(L.length%200===0)authPersist()}
/* 不記錄（不影響角色資料）：社交、帳號、排行榜、回饋、廣播 */
const AUTH_NOLOG=/^(copyArt|bcReload)$/;
/* 線上角色禁止：建立／重置／匯入存檔 */
const AUTH_BLOCK=new Set(['pickSex','pickCls','start','importSave','reset','accPull','accForce','accSync','accReg','accLogin','xferUp','xferGet','fullAuto','rankAdd','rankDel']);
/* 由伺服器擲骰的城鎮操作（強化、精煉、重鑄、製作、分解等）：客戶端不先算，送出後由伺服器用秘密種子決定結果 */
const AUTH_SROLL=new Set(['enh','refine','reforge','inherit','gemMake','craft','craft6','dis','disAll','disSel','sockOut','lbuy','cook8','fortune','ordDo8']);
/* 不需要對應按鈕的操作（程式內呼叫、提示框、劇情點擊） */
const AUTH_FREE=new Set(['tab','closeM','openM','tipOk','storyNext','storySkip','storyPick','mainAccept','npcRet','npcHome','onlOpen','onlTab','onlRetry','rtAuto','rtPause','rtSpd']);
function authGateOk(name,v){try{const L=document.querySelectorAll('[data-a="'+name+'"]');for(const el of L){if(el.disabled)continue;if(v==null||String(el.dataset.v)===String(v))return true}}catch(e){}return false}
/* 掉落待結算時不能動的裝備操作 */
const AUTH_GEARACT=/^(ordDo8|gboxTake|sellGear|sellAll|shopSellGear|shopSellAll|dis|disAll|disSel|equip|dropEq|lock|enh|refine|reforge|inherit|sockIn|sockOut|whIn8|whOut8|autoEq|mkSell|gearS|gearT)$/;
/* security1：會產生或消耗金幣、道具、裝備的城鎮操作：探索、戰鬥、劇情中也必須對應畫面上可按的按鈕 */
const AUTH_TOWNECO=/^(buyGear|buyItem|buyN8|buySp8|sellAll|sellGear|sellItem|shopSellAll|shopSellGear|shopSellItem|whItem8|whIn8|whOut8|ordDo8|gboxTake|dailyGet|weekGet|respec|talReset|templeReset|bless|craft|craft6|cook8|kiln|inscribe|fortune|lbuy|gemMake|enh|refine|reforge|inherit|sockIn|sockOut|dis|disAll|disSel)$/;
/* 開始探索／副本／試煉：先向伺服器領票券（票券存在伺服器；未用掉前重領拿到同一顆種子） */
const AUTH_RUNSTART=new Set(['startRun','startDg','startTower','trial','nstStart']);
/* 分段結算：探索中（不在戰鬥）推進探索的操作都由伺服器發新種子，事先無法得知岔路、事件、下一場戰鬥 */
const authSegAct=k=>!!(RUN&&!B&&!AUTH_FREE.has(k)&&!AUTH_RUNSTART.has(k)&&!AUTH_SROLL.has(k));
const AUTH_INPUTS='#main input[id],#main select[id],#main textarea[id],#modal input[id],#modal select[id],#modal textarea[id]';
function authInputs(){const o={};try{document.querySelectorAll(AUTH_INPUTS).forEach(el=>{if(el.type==='checkbox'){if(el.checked)o[el.id]=true}else if(el.value!=='')o[el.id]=String(el.value).slice(0,60)})}catch(e){}return Object.keys(o).length?o:0}
function authSetInputs(o){if(!o)return;for(const k in o){const el=document.getElementById(k);if(!el)continue;if(el.type==='checkbox')el.checked=!!o[k];else el.value=o[k]}}
function authWrapAct(){for(const k of Object.keys(ACT)){const f=ACT[k];if(typeof f!=='function'||f.__auth)continue;
  const w=function(v,t){if(!AUTH.on&&AUTH.st==='boot'&&!AUTH.worker&&!/^(onl|acc|set|mute|bgm|shake|closeM|openM)/.test(k)){authBlocked();return}
    if(!AUTH.on||AUTH.replay||AUTH.inL>0||AUTH_NOLOG.test(k)||AUTH_NOLOG2.test(k))return f.apply(this,arguments);
    if(AUTH_BLOCK.has(k)){toast('線上角色無法使用這個功能');return}
    if(AUTH_GEARACT.test(k)&&(AUTH.dropUsed||AUTH.dropPend||AUTH.q.some(b=>b.drop))){toast('戰利品待結算：伺服器確認前不能使用、出售或交易');return}
    if(AUTH.st==='offline'||AUTH.st==='stale'){authBlocked();return}
    const vv=(v==null||typeof v==='object')?null:(typeof v==='number'?v:String(v).slice(0,80));const t0=authNow();
    if(AUTH_SROLL.has(k)&&!AUTH.worker)return authSroll(k,vv,authInputs(),t0);
    if(AUTH_RUNSTART.has(k)&&!AUTH.worker){const inp=authInputs(),self=this;return authTicket().then(ok=>{if(!ok)return;const t1=authNow();authRec(['a',k,vv,inp,t1]);AUTH.now=t1;return authLogic(f,self,[vv==null?v:vv,t])})}
    if(AUTH.seg&&!AUTH.worker&&authSegAct(k))return authSegGo(k,vv,authInputs(),t0,f,this,v,t);
    authRec(['a',k,vv,authInputs(),t0]);AUTH.now=t0;
    if(AUTH.rtrAct===k)AUTH.rtr=[];try{return authLogic(f,this,[vv==null?v:vv,t])}finally{if(AUTH.rtrAct===k&&AUTH.rtr){AUTH.rtrOut=AUTH.rtr;AUTH.rtr=null}}};w.__auth=1;w.__f=f;ACT[k]=w}}
/* 戰鬥：固定 0.05 秒時間步，每一步都記錄 */
function authWrapCore(){
  const _rs=rtStep;rtStep=function(dt){if(!AUTH.on)return _rs.apply(this,arguments);if(!AUTH.replay){authRec(['s']);AUTH.stepsAll++}return authLogic(_rs,this,[.05])};
  const _rl=rtLoop;rtLoop=function(ts){if(!AUTH.on||AUTH.replay)return _rl.apply(this,arguments);
    RTK.raf=requestAnimationFrame(rtLoop);RTK.now=ts;const dt=Math.min(.1,Math.max(0,(ts-RTK.lt)/1000));RTK.lt=ts;if(!B||!B.rt){cancelAnimationFrame(RTK.raf);RTK.raf=0;RTK.acc=0;return}
    const R=B.rt,el=document.getElementById('rtb'),tip=$('#tip');
    if(el&&!MODAL&&!STORY&&!(tip&&!tip.hidden)&&!R.paused&&!R.done){let sc=(S.rtSpd||1)*(ts<RTK.sl?.18:1);if(RTK.hs>0){RTK.hs-=dt*1000;sc=0}RTK.acc=(RTK.acc||0)+dt*sc;
      while(RTK.acc>=.05&&B&&B.rt&&!B.rt.done){RTK.acc-=.05;rtStep(.05)}}
    if(el&&B&&B.rt)rtFrame()};
  for(const n of ['gearDrop6','dropGear6','genGear','rollGear','dgChest7'])try{if(eval('typeof '+n)==='function')eval(n+'=authDrop('+n+')')}catch(e){}
  /* 戰鬥卡住保險：觸發時記錄（伺服器同樣執行） */
  try{const _wd=wdAct;wdAct=function(){if(AUTH.on&&!AUTH.replay&&AUTH.inL===0){const t=authNow();authRec(['w',t]);AUTH.now=t;return authLogic(_wd,this,[])}return _wd.apply(this,arguments)};wdAct.__f=_wd}catch(e){}
  /* 線上角色：存檔（含成就結算）只在邏輯中執行；其他時候（定時、離開頁面）不改動角色資料 */
  const _sv=save;save=function(){if(AUTH.on&&!AUTH.replay&&AUTH.inL===0)return;return _sv.apply(this,arguments)};
  /* 畫面、特效、音效：原生亂數，不記錄計時器 */
  for(const n of ['dropFx','render','drawModal','talk','bub','bgKey','bgList','preload','toast','rtPop','rtCls','rtFx','rtFrame','rtLog','bubPump','pcDraw','bgmAuto','faDraw','playSkillSfx','bcast','rtHero','rtCmdB','rtPauseV'])try{if(typeof window[n]==='function'||eval('typeof '+n)==='function')eval(n+'=authNat('+n+')')}catch(e){}
  for(const o of ['PFX','SFX','SN7'])try{const X=eval(o);if(X)for(const k of Object.keys(X))if(typeof X[k]==='function')X[k]=authNat(X[k])}catch(e){}
}
/* ---------- 重播（伺服器與重新整理還原共用） ---------- */
function authApply(log,o){o=o||{};const res={a:0,s:0,t:0,bad:0,err:[]};AUTH.replay=true;
  try{for(let i=0;i<log.length;i++){const e=log[i];if(!Array.isArray(e))continue;const k=e[0];if(o.rtrAll){if(AUTH.rtr)o.rtrAll.push(AUTH.rtr);AUTH.rtr=[]}if(o.trace)o.trace.push(authTr());
    if(k==='a'||k==='x'){const f=ACT[e[1]];if(!f||AUTH_BLOCK.has(e[1])||AUTH_NOLOG.test(e[1])||AUTH_NOLOG2.test(e[1])||/^(gm|dbg|cheat)/i.test(e[1])){res.bad++;continue}
      if(o.gate&&(k==='a')===(AUTH_SROLL.has(e[1])||!!(o.seg&&authSegAct(e[1])))){res.bad++;(res.gate=res.gate||[]).push('roll:'+e[1]);continue}   /* 擲骰操作只能走伺服器擲骰 */
      if(o.gate&&(!(RUN||B||STORY)||AUTH_TOWNECO.test(e[1]))&&!AUTH_FREE.has(e[1])&&!authGateOk(e[1],e[2])){   /* 城鎮操作：必須對應畫面上可按的按鈕（探索中的畫面由遊戲狀態檢查） */(res.gate=res.gate||[]).push(e[1]+':'+e[2]);if(o.gate==='enforce'){res.bad++;continue}}
      if(k==='x'){const sd=(o.xseeds||[])[res.x=(res.x||0)];res.x++;if(!sd){res.bad++;continue}AUTH.rng=authSeed(sd)}
      AUTH.cq=[];for(let j=i+1;j<log.length&&log[j]&&log[j][0]==='c';j++)AUTH.cq.push(log[j][1]);
      AUTH.now=o.clampT?o.clampT(+e[4]||0):(+e[4]||AUTH.now);AUTH.lastA=AUTH.now;try{authSetInputs(e[3])}catch(x){}
      if(o.rtrAct===e[1])AUTH.rtr=[];try{authLogic(f.__f||f,ACT,[e[2]==null?undefined:e[2]])}catch(x){if(res.err.length<5)res.err.push(e[1]+': '+String(x&&x.message||x).slice(0,120))}finally{if(AUTH.rtr&&o.rtrAct===e[1]){o.rtrOut=AUTH.rtr;AUTH.rtr=null}}res.a++}
    else if(k==='s'){if(!Number.isInteger(e[1])||e[1]<1||e[1]>200000||e.length!==2){res.bad++;continue}const n=e[1];for(let j=0;j<n;j++){if(B&&B.rt&&!B.rt.done){try{rtStep(.05)}catch(x){if(res.err.length<5)res.err.push('step: '+String(x&&x.message||x).slice(0,120))}res.s++}else{res.bad++;break}}}
    else if(k==='t'){if(o.clampT&&!(typeof e[2]==='number'&&isFinite(e[2]))){res.bad++;continue}const t=AUTH.T[e[1]];if(t&&o.clampT){const tf=o.clampT(+e[2]||0);if(tf<t.rt+t.ms*.8-100){res.bad++;(res.early=res.early||0);res.early++;continue}}if(t){delete AUTH.T[e[1]];try{authLogic(t.fn,null,t.a)}catch(x){if(res.err.length<5)res.err.push('timer: '+String(x&&x.message||x).slice(0,120))}res.t++}else res.bad++}
    else if(k==='w'){const tw=o.clampT?o.clampT(+e[1]||0):(+e[1]||AUTH.now);if(B&&tw-(AUTH.lastA||0)>=9000){AUTH.now=tw;try{authLogic(wdAct.__f||wdAct,null,[])}catch(x){}res.w=(res.w||0)+1}else res.bad++}
    else if(k==='b'){AUTH.T={}}
    else res.bad++}}
  finally{AUTH.replay=!!AUTH.worker;AUTH.cq=null}return res}
/* 資料指紋（比對客戶端與伺服器） */
/* 除錯用逐筆狀態：亂數、計時器序號、戰鬥、角色主要數值 */
function authTr(){try{return (AUTH.rng?AUTH.rng.s.join('.'):'')+'|T'+AUTH.tseq+'|'+(B?(B.hp+':'+S.hp+':'+S.mp+':'+(B.rt?B.rt.pg.toFixed(2)+':'+B.rt.t.toFixed(2):'')+':'+(B.adds||[]).map(f=>f.hp).join(',')):'-')+'|'+S.gold+':'+S.exp+':'+S.lv+'|'+(RUN?RUN.step+':'+(RUN.view&&RUN.view.type):'-')}catch(e){return 'err'}}
function authHash(o){const s=typeof o==='string'?o:JSON.stringify(o);let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')+s.length.toString(16)}
const authQuiet=()=>!RUN&&!B&&!STORY&&Object.keys(AUTH.T).length===0;
function authPersist(){if(AUTH.worker||!AUTH.on)return;try{localStorage.setItem('ao_auth',JSON.stringify({n:ACC&&ACC.n,ver:AUTH.ver,log:AUTH.log,rng:AUTH.rng,tseq:AUTH.tseq,ep:AUTH.ep}))}catch(e){}}
function authBlocked(){toast(AUTH.st==='boot'?'正在連線線上角色，請稍候':AUTH.st==='offline'?'伺服器離線：線上角色暫停，恢復連線後即可繼續':'正在同步線上角色，請稍候')}
/* 介面狀態（選中的裝備、分頁、視窗）：伺服器每次重播前還原，讓同一串點擊得到同樣結果 */
const AUTH_UIV=['TAB','MODAL','SMTAB','SMSEL','SMAF','SMSRC','SMCK','NPCRET','SHTAB','ALTAB','TPTAB','INTAB','GLTAB','BAGF','BAGTAB','QTAB','AUTO','IDLESEL','CTAB','SKOPEN','DEXTAB','TALSEL','DEXAR8','DEXSL8','BZ6','BZ8','LOUI','CUR216','SELLBUSY'];
function authUiGet(){const o={};for(const k of AUTH_UIV){try{const v=eval(k);o[k]=v===undefined?null:JSON.parse(JSON.stringify(v))}catch(e){}}return o}
function authUiSet(o){for(const k of AUTH_UIV){if(!(k in o))continue;try{AUTH.__v=o[k];eval(k+'=AUTH.__v')}catch(e){}}AUTH.__v=null}
/* 伺服器重播工作：j={S,ui,rng|seed,tseq,log,t0,tmin,tmax} */
AUTH.job=function(j){AUTH.on=true;AUTH.replay=true;AUTH.inL=0;AUTH.T={};AUTH.rtr=null;AUTH.rtrOut=null;AUTH.cq=null;AUTH.dropUsed=0;AUTH.dropPend=0;AUTH.seg=null;AUTH.lastA=j.tmin||0;AUTH.x=0;
  S=typeof j.S==='string'?JSON.parse(j.S):j.S;B=null;RUN=null;STORY=null;MODAL=null;DROPS=[];DROPS6=[];FA=null;EFC=null;GM=false;MAINT=false;ISO8=null;
  authUiSet(j.ui||{});AUTH.rng=j.rng?{s:j.rng.map(x=>x>>>0)}:authSeed(j.seed);AUTH.rngD=authSeed(j.dseed||'d0');AUTH.tseq=j.tseq|0;AUTH.now=j.t0||j.tmin||0;
  try{render();if(MODAL)drawModal()}catch(e){}AUTH.T={};
  let last=j.tmin||0;const clampT=t=>{t=Math.max(last,Math.min(j.tmax||last,t||last));last=t;return t};
  const tr=j.trace?[]:null;const oo={clampT,trace:tr,rtrAct:j.rtrAct,rtrAll:j.rtrAll?[]:null,gate:j.gate||null,seg:j.seg||0,xseeds:j.xseeds||[]};const r=authApply(j.log||[],oo);if(tr)r.trace=tr;if(oo.rtrOut)r.rtr=oo.rtrOut;if(oo.rtrAll){oo.rtrAll.push(AUTH.rtr||[]);AUTH.rtr=null;r.rtrAll=oo.rtrAll}if(RUN||B){r.open=1}if(RUN&&!B&&!STORY)r.segok=1
  B=null;RUN=null;STORY=null;
  const Sstr=JSON.stringify(S),hcore=authHashCore(S);   /* 指紋要在 authInfo（會整理角色快取欄位）之前算，否則和回傳的資料不一致 */
  return {res:r,S:Sstr,ui:authUiGet(),rng:AUTH.rng.s,tseq:AUTH.tseq,pend:Object.keys(AUTH.T).length,lastT:last,quiet:authQuiet(),info:j.info?authInfo():null,hcore}};
/* 排行榜資料（與 rankSync 上傳內容相同，但由伺服器計算） */
function authInfo(){EFC=null;const o={lv:S.lv,gold:S.gold,power:0,row:null};try{o.power=power();const s=stats();
  o.row={name:S.name,cls:clsName(),lv:S.lv,hk:HK(),eq:Object.keys(SLOTS).map(sl=>{const g=gearBy(S.eq[sl]);return g?[String(g.id).toLowerCase(),g.r,g.p||0,0,g.set?parseInt(String(g.set).slice(3)):-1]:null}),
    st:[s.HP,s.MP,s.ATK,s.MAG,s.DEF,s.CRIT],ex:{ch:S.main.done?CH.length:S.main.ch,kills:S.st.kills||0,enh:Math.max(0,...(S.gear||[]).map(g=>g.p||0)),nm:S.st.nmboss||0,ab:abSt().best,abw:abW()}}}catch(e){o.err=String(e).slice(0,100)}return o}
AUTH.newChar=function(name,cls,sex,seed,t){AUTH.on=true;AUTH.replay=true;AUTH.inL=0;AUTH.T={};AUTH.rng=authSeed(seed);AUTH.tseq=0;AUTH.now=t;B=null;RUN=null;MODAL=null;STORY=null;
  authLogic(()=>{newGame(name,cls,sex);S.pid=AUTH.__pid||S.pid},null,[]);STORY=null;MODAL=null;TAB='town';return {S:JSON.stringify(S),ui:authUiGet(),rng:AUTH.rng.s,tseq:AUTH.tseq,info:authInfo()}};
AUTH.info=function(Sj){S=typeof Sj==='string'?JSON.parse(Sj):Sj;EFC=null;let p=0;try{p=power()}catch(e){}return {lv:S.lv,gold:S.gold,power:p,cls:S.cls,name:S.name,adv:S.adv||''}};

/* ============================ 客戶端：線上角色控制 ============================ */
const AUTH_NOLOG2=/^(mk[A-Z]|mail[A-Z]|dly[A-Z]|onlGCreate$)/;   /* 由伺服器直接改角色的操作（交易所、信箱、每日、公會費用）：不進操作紀錄 */
AUTH.q=[];AUTH.b0=null;AUTH.next=null;AUTH.infl=0;AUTH.mode='';AUTH.booting=0;AUTH.toff=0;AUTH.daily='';AUTH.adoptQ=null;
const authOnFlag=()=>!!(typeof ONL!=='undefined'&&ONL.flags&&ONL.flags.auth);
const authNow=()=>AUTH_DN()+((typeof ONL!=='undefined'&&ONL.cfg&&ONL.cfg.time)?ONL.cfg.time-ONL.cfg.at:0);
const authBid=()=>Date.now().toString(36)+Math.floor(AUTH_NR()*1e12).toString(36);
function authBatchStart(){if(AUTH.next&&AUTH.next.seed&&AUTH.next.ep>AUTH.ep){AUTH.ep=AUTH.next.ep;AUTH.rng=authSeed(AUTH.next.seed);AUTH.next=null}AUTH.b0={ep:AUTH.ep,rng0:AUTH.rng.s.slice(),tseq0:AUTH.tseq}}
function authStore(){if(AUTH.worker)return;try{if(!AUTH.on){localStorage.removeItem('ao_auth');return}localStorage.setItem('ao_auth',JSON.stringify({n:ACC&&ACC.n,ver:AUTH.ver,q:AUTH.q,log:AUTH.log,b0:AUTH.b0,ep:AUTH.ep,next:AUTH.next,seg:AUTH.seg||null}))}catch(e){}}
authPersist=authStore;
function authAdopt(st,full,nob){const wasOn=AUTH.on;AUTH.on=false;try{
    S=JSON.parse(st.S);EFC=null;AUTH.ver=st.ver;if(st.next&&(!AUTH.next||st.next.ep>=AUTH.next.ep))AUTH.next=st.next;
    if(full){B=null;RUN=null;STORY=null;MODAL=null;try{cancelAnimationFrame(RTK.raf);RTK.raf=0}catch(e){}for(const k in AUTH.T){try{if(AUTH.T[k].h)AUTH_CT(AUTH.T[k].h)}catch(e){}}AUTH.T={};
      authUiSet(st.ui||{});AUTH.rng={s:st.rng.map(x=>x>>>0)};AUTH.tseq=st.tseq|0;AUTH.ep=st.ep|0;AUTH.log=[];AUTH.q=[];AUTH.seg=null;AUTH.dropUsed=0;AUTH.dropPend=0;if(!nob)authBatchStart()}
    else if(!AUTH.q.length&&!AUTH.log.length){AUTH.dropUsed=0;AUTH.dropPend=0}
    try{localStorage.setItem(KEY,st.S)}catch(e){}}finally{AUTH.on=true;if(AUTH.mon)AUTH.fp=authFp()}authStore();try{render();if(MODAL)drawModal()}catch(e){}}
function authBar(){let el=document.getElementById('authbar');const m={boot:'正在連線線上角色…',offline:'伺服器離線：線上角色暫停，恢復連線後自動繼續（本機不會產生正式資產）',version:'遊戲已更新，請重新整理頁面',sim:'伺服器驗證服務暫停，請稍後'}[AUTH.st];
  if(!m||!AUTH.on&&AUTH.st!=='boot'){if(el)el.remove();return}
  if(!el){el=document.createElement('div');el.id='authbar';el.style.cssText='position:fixed;left:0;right:0;top:0;z-index:9999;background:#7a2e1a;color:#fff;font-size:13px;padding:6px 10px;text-align:center';document.body.appendChild(el)}
  el.innerHTML=esc(m)+(AUTH.st==='version'?' <button class="btn sm" onclick="location.reload()">重新整理</button>':'')}
async function authBoot(){if(AUTH.booting||AUTH.worker)return;AUTH.booting=1;const pv=AUTH.st;AUTH.st='boot';authBar();
  let pend0=null;try{pend0=JSON.parse(localStorage.getItem('ao_auth')||'null')}catch(e){}
  const resume=!!(pend0&&pend0.n===(ACC&&ACC.n)&&(pend0.q&&pend0.q.length||pend0.log&&pend0.log.length));
  try{const r=await onlApi('char/state',resume?{resume:1}:{fresh:1});
    if(r.s===0){AUTH.st='offline';return}
    if(r.s!==200){AUTH.st=pv==='boot'?'':pv;return}
    if(r.j.gv&&r.j.gv!==NEWS[0].v){AUTH.st='version';AUTH.on=true;return}
    try{if(!localStorage.getItem('ao_local_backup')&&localStorage.getItem(KEY))localStorage.setItem('ao_local_backup',localStorage.getItem(KEY))}catch(e){}
    if(!r.j.exists){AUTH.mode='create';AUTH.on=false;S=null;B=null;RUN=null;MODAL=null;STORY=null;TAB='town';AUTH.st='';render();toast('請建立線上角色（舊的單機進度不會轉入線上）');return}
    AUTH.mode='';let pend=null;try{pend=JSON.parse(localStorage.getItem('ao_auth')||'null')}catch(e){}
    authAdopt(r.j,true,true);AUTH.st='ok';try{localStorage.setItem('ao_auth_on','1')}catch(e){}let restored=false;
    if(r.j.run&&r.j.run.log&&r.j.run.log.length){restored=authRunRestore(r.j,pend);pend=null}
    if(pend&&pend.n===ACC.n&&pend.ver===r.j.ver&&(pend.q&&pend.q.length||pend.log&&pend.log.length)&&pend.b0){
      /* 重新整理前還沒送出的紀錄：先在本機重播還原（含探索與戰鬥），再接續 */
      const L=[].concat(...(pend.q||[]).map(b=>b.log),pend.log||[]);const b0=(pend.q&&pend.q[0]&&pend.q[0].b0)||pend.b0;
      if(b0.tseq0===AUTH.tseq&&b0.ep>=AUTH.ep){restored=true;AUTH.rng={s:b0.rng0.slice()};AUTH.ep=b0.ep;if(AUTH.next&&AUTH.next.ep<=b0.ep)AUTH.next=null;AUTH.b0=b0;
        if(pend.q&&pend.q.length>0&&pend.q.some(b=>b.b0&&b.b0.ep!==b0.ep)){/* 跨越換種子的多批：保守起見只還原第一批 */}
        AUTH.replay=true;try{authApply(L)}catch(e){}AUTH.replay=false;AUTH.log=L;AUTH.q=[];
        for(const id in AUTH.T){const t=AUTH.T[id];t.h=AUTH_ST(()=>{if(!AUTH.T[id])return;delete AUTH.T[id];authRec(['t',+id,authNow()]);authLogic(t.fn,null,t.a)},t.ms||0)}
        if(B&&B.rt){RTK.lt=performance.now();RTK.acc=0;RTK.raf=requestAnimationFrame(rtLoop)}try{render()}catch(e){}toast('已還原上次的進度')}}
    if(!restored)authBatchStart();
    authStore();setTimeout(authDailyCheck,3000)}
  catch(e){AUTH.st='offline'}finally{AUTH.booting=0;authBar()}}
async function authSend(){if(AUTH.infl||!AUTH.q.length)return;const b=AUTH.q[0];AUTH.infl=1;
  try{const r=await onlFetch('/api/char/sync',Object.assign({name:ACC.n,token:ACC.tk,base:AUTH.ver,ep:b.b0.ep,log:b.log,h:b.h,hc:b.hc,gv:NEWS[0].v,bid:b.bid},AUTH.dbgS&&b.S?{dbgS:b.S,dbgT:b.T}:{}),30000).catch(()=>({s:0,j:{}}));const j=r.j||{};
    const back=()=>{AUTH.fail=(AUTH.fail||0)+1;AUTH.retryAt=Date.now()+Math.min(60000,1000*Math.pow(2,Math.min(6,AUTH.fail)))};   /* 送不出去：保留這批紀錄，逐步拉長重試間隔，不丟棄 */
    if(r.s===0){AUTH.st='offline';back();return}
    if(r.s>=500){AUTH.st='sim';back();return}
    AUTH.fail=0;AUTH.retryAt=0;if(AUTH.st==='offline'||AUTH.st==='sim')AUTH.st='ok';
    if(r.s===200&&j.dup){AUTH.q.shift();AUTH.ver=j.ver;if(!AUTH.q.length&&!AUTH.log.length&&authQuiet())authAdopt(j,true);else AUTH.adoptQ='resync';return}   /* 這批其實已提交（上次回應遺失）：不重算，採用伺服器結果 */
        if(r.s===200){AUTH.q.shift();AUTH.ver=j.ver;if(j.match&&!AUTH.q.some(x=>x.drop)&&!AUTH.dropUsed)AUTH.dropPend=0;if(j.res&&(j.res.gate||j.res.early||j.res.bad))(AUTH.srvRes=AUTH.srvRes||[]).push(j.res);if(j.next&&(!AUTH.next||j.next.ep>AUTH.next.ep))AUTH.next=j.next;
      if(b.sroll&&j.S){authAdopt(j,true);toast('結果已由伺服器確定')}else if(!j.match&&b.drop&&j.hcore===b.hc){AUTH.dropAdopt=(AUTH.dropAdopt||0)+1;if(!AUTH.q.length&&!AUTH.log.length&&authQuiet()){authAdopt(j,true);toast('戰利品已由伺服器結算')}else AUTH.adoptQ='resync'}else if(!j.match){(AUTH.mism=AUTH.mism||[]).push(j.diffk||null);authMismatchReport(j);if(!AUTH.q.length&&!AUTH.log.length&&authQuiet())authAdopt(j,true);else AUTH.adoptQ='resync';AUTH.bad++}
      AUTH.lastOk=authNow()}
    else if(r.s===426){AUTH.st='version'}
    else if(r.s===503){AUTH.st='sim'}
    else if(r.s===409||r.s===429||r.s===404){try{const O=JSON.parse(localStorage.getItem('ao_auth_orphan')||'[]');O.push({t:Date.now(),err:j.error,ver:AUTH.ver,q:AUTH.q.map(x=>({bid:x.bid,n:x.log.length}))});localStorage.setItem('ao_auth_orphan',JSON.stringify(O.slice(-10)))}catch(e){}if(j.error==='stale'||j.error==='bad epoch')toast('角色已在其他裝置更新，這台未送出的操作無法套用');else if(j.error==='illegal')toast('操作紀錄驗證失敗，已依伺服器資料還原');AUTH.q=[];AUTH.adoptQ=j.S?j:'resync';if(r.s===429)toast('戰鬥速度異常，已依伺服器資料校正')}
    else if(r.s===403){AUTH.st='offline'}
  }finally{AUTH.infl=0;authStore();authBar()}}
function authMismatchReport(j){try{if(AUTH.dbgS)return;const SS=JSON.stringify(S);if(SS.length>400000)return;onlFetch('/api/char/mismatch',{name:ACC.n,token:ACC.tk,ver:j.ver,S:SS,res:j.res||null},10000).catch(()=>{})}catch(e){}}
async function authResync(){const r=await onlApi('char/state');if(r.s===200&&r.j.exists){authAdopt(r.j,true);toast('已依伺服器資料校正角色')}}
/* 每秒：安靜時（沒有探索、戰鬥、計時器）把紀錄封成一批送出 */
function authTick(){if(AUTH.worker||AUTH.hold)return;
  if(ACC&&ACC.tk&&authOnFlag()&&!AUTH.on&&!AUTH.mode&&!AUTH.booting&&AUTH.st!=='version')authBoot();
  if(!AUTH.on){if(AUTH.st==='boot'&&!AUTH.booting&&(!ACC||!ACC.tk)){AUTH.st='';try{localStorage.removeItem('ao_auth_on')}catch(e){}authBar()}return}
  if(!ACC||!ACC.tk){AUTH.on=false;AUTH.st='';authStore();authBar();return}
  const quiet=authQuiet();
  if(AUTH.adoptQ&&quiet&&!AUTH.infl){const a=AUTH.adoptQ;AUTH.adoptQ=null;AUTH.log=[];AUTH.q=[];if(a==='resync')authResync();else authAdopt(a,true);return}
  if(AUTH.log.length&&quiet){const SS=JSON.stringify(S);const sg=AUTH.seg;AUTH.seg=null;AUTH.q.push({bid:authBid(),b0:AUTH.b0,log:sg?AUTH.log.slice(sg.off):AUTH.log,seg:sg?1:0,h:authHash(SS),hc:authHashCore(S),drop:!!AUTH.dropUsed,S:AUTH.dbgS?SS:undefined,T:AUTH.dbg?AUTH.dbg.concat([authTr()]):undefined});if(AUTH.dbg)AUTH.dbg=[];if(AUTH.dropUsed)AUTH.dropPend=1;AUTH.dropUsed=0;AUTH.log=[];authBatchStart();authStore()}
  if(AUTH.q.length&&!AUTH.infl&&AUTH.st!=='version'&&Date.now()>=(AUTH.retryAt||0))authSend();
  if(AUTH.st==='offline'&&!AUTH.infl&&!AUTH.q.length&&Date.now()-(AUTH.lastTry||0)>8000){AUTH.lastTry=Date.now();onlCfg(true).then(()=>{if(ONL.flags){AUTH.st='ok';authBar()}})}}
async function authIdle(ms){const t0=Date.now();while(Date.now()-t0<(ms||10000)){authTick();if(!AUTH.q.length&&!AUTH.log.length&&!AUTH.infl&&authQuiet())return true;await new Promise(r=>AUTH_ST(r,150))}return false}
async function authTicket(){if(!authQuiet()){toast('請先完成目前的戰鬥或探索');return false}if(AUTH.tkBusy)return false;AUTH.tkBusy=1;
  try{if(!await authIdle(10000)){toast('同步中，請稍候再試');return false}
    const r=await onlApi('char/ticket',{base:AUTH.ver});if(r.s!==200){if(r.j&&r.j.S)authAdopt(r.j,true);else await authResync();toast('伺服器忙碌，請再試一次');return false}
    if(r.j.run&&r.j.run.log&&r.j.run.log.length){authAdopt(r.j,true,true);authRunRestore(r.j,null);return false}
    AUTH.ep=r.j.ep;AUTH.rng=authSeed(r.j.seed);AUTH.next=null;AUTH.b0={ep:AUTH.ep,rng0:AUTH.rng.s.slice(),tseq0:AUTH.tseq};AUTH.seg={n:0,seeds:[],off:0};authStore();return true}finally{AUTH.tkBusy=0}}
/* 分段結算：先把這一段紀錄交給伺服器（之後不能改），伺服器驗證後才發這一步的新種子，再在本機執行 */
async function authSegGo(k,vv,inp,t0,f,self,v,t){if(AUTH.segBusy)return;AUTH.segBusy=1;const sg=AUTH.seg;
  try{const e=['x',k,vv,inp,t0],part=AUTH.log.slice(sg.off).concat([e]);const bid=sg.pend&&sg.pend.n===sg.n?sg.pend.bid:authBid();sg.pend={n:sg.n,bid};authStore();
    let r;for(let i=0;i<3;i++){r=await onlApi('char/seg',{base:AUTH.ver,n:sg.n,log:part,bid});if(r.s===200||(r.s>=400&&r.s<500&&r.s!==429))break;await new Promise(z=>AUTH_ST(z,1500*(i+1)))}
    if(r.s!==200){if(r.s===0||r.s>=500||r.s===429){toast('連線不穩，請再按一次（不會重新擲骰）');return}if(r.j&&r.j.S){authAdopt(r.j,true,true);if(r.j.run)authRunRestore(r.j,null)}else await authResync();toast('探索進度已依伺服器資料恢復');return}
    if(AUTH.seg!==sg)return;sg.seeds[r.j.n]=r.j.seed;sg.n=r.j.n+1;sg.pend=null;AUTH.log.push(e);sg.off=AUTH.log.length;AUTH.now=t0;AUTH.rng=authSeed(r.j.seed);authStore();
    return authLogic(f,self,[vv==null?v:vv,t])}finally{AUTH.segBusy=0}}
/* 恢復伺服器保存的探索：從開局前的資料重播已提交的紀錄（同樣的種子，不重新擲骰）；本機還有接在後面、還沒送出的紀錄就一起還原 */
function authRunRestore(st,pend){const run=st.run;let L=run.log.slice(),seeds=run.seeds.slice();
  try{const pl=pend&&pend.seg&&pend.log;if(pl&&pl.length>=L.length&&JSON.stringify(pl.slice(0,L.length))===JSON.stringify(L)&&pend.seg.n===seeds.length)L=pl.slice()}catch(e){}
  AUTH.ep=run.ep;AUTH.rng=authSeed(run.seed);AUTH.next=null;AUTH.b0={ep:run.ep,rng0:AUTH.rng.s.slice(),tseq0:AUTH.tseq};
  AUTH.replay=true;try{authApply(L,{xseeds:seeds})}catch(e){}AUTH.replay=false;AUTH.log=L;AUTH.q=[];AUTH.seg={n:seeds.length,seeds,off:run.log.length};
  for(const id in AUTH.T){const tm=AUTH.T[id];tm.h=AUTH_ST(()=>{if(!AUTH.T[id])return;delete AUTH.T[id];authRec(['t',+id,authNow()]);authLogic(tm.fn,null,tm.a)},tm.ms||0)}
  if(B&&B.rt){RTK.lt=performance.now();RTK.acc=0;RTK.raf=requestAnimationFrame(rtLoop)}try{render();if(MODAL)drawModal()}catch(e){}authStore();toast('已恢復進行中的探索');return true}
/* 伺服器擲骰：先把前面的紀錄送完，再單獨送這一筆，等伺服器回傳結果後採用 */
async function authSroll(k,v,inp,t){if(!authQuiet()){toast('請先完成目前的戰鬥或探索');return}if(AUTH.srBusy)return;AUTH.srBusy=1;
  try{if(!await authIdle(10000)){toast('同步中，請稍候再試');return}
    const g0=S.gold;AUTH.log=[['x',k,v,inp,t]];AUTH.q.push({bid:authBid(),b0:AUTH.b0,log:AUTH.log,h:'',sroll:1});AUTH.log=[];authBatchStart();authStore();toast('伺服器結算中…');
    await authIdle(15000)}finally{AUTH.srBusy=0}}
/* 伺服器直接改角色：先把紀錄同步完，再帶目前版本送出 */
async function authMutate(path,body){if(!AUTH.on){toast('需要線上角色');return {s:0,j:{}}}
  if(!authQuiet()){toast('請先完成目前的戰鬥或探索');return {s:0,j:{}}}
  if(!await authIdle(10000)){toast('同步中，請稍候再試');return {s:0,j:{}}}
  const r=await onlApi(path,Object.assign({base:AUTH.ver},body||{}),1);
  if(r.s===200){const st=r.j.char||r.j;if(st&&st.S)authAdopt(st,false)}else if(r.j&&r.j.error==='stale')await authResync();
  return r}
async function authDailyCheck(){if(!AUTH.on||!onlOn('daily'))return;const day=ONL.cfg&&ONL.cfg.day;if(day&&AUTH.daily===day)return;
  const r=await onlApi('daily/info');if(r.s!==200)return;AUTH.daily=r.j.day;if(r.j.claimed)return;
  const c=await authMutate('daily/claim');if(c.s===200)toast(`🎁 每日登入獎勵：${c.j.reward} G（連續第 ${c.j.streak} 天）`)}
/* 雲端存檔（舊）與排行榜上傳：線上角色不使用 */
{for(const n of ['accPush','accPull','accBoot','accDirty']){try{const f=eval(n);if(typeof f==='function'){AUTH.__f=function(){if(AUTH.on||AUTH.mode||(ACC&&authOnFlag()))return;return f.apply(this,arguments)};eval(n+'=AUTH.__f')}}catch(e){}}}
{const _rs=rankSync;rankSync=async function(force){if(AUTH.on||authOnFlag()){if(!force&&Date.now()-RANKT<60e3)return;RANKT=Date.now();try{const u=await onlBase();const r=await fetch(u+'/api/top?n=300',{cache:'no-store'});RANKTOP=await r.json();RANKERR=0;if(MODAL&&MODAL.k==='rank')drawModal()}catch(e){RANKERR=1}return}return _rs.apply(this,arguments)}}
/* 建立線上角色：沿用原本的建角畫面 */
{const _st=ACT.start;ACT.start=async function(){if(AUTH.mode!=='create')return _st.apply(this,arguments);const n=($('#nm').value||'').trim();if(!n){toast('請輸入冒險者名稱');return}
  const r=await onlApi('char/create',{cname:n,cls:NEWCLS,sex:NEWSEX},1);if(r.s!==200){toast(r.j.error==='bad name'?'名稱 1～8 字，只能用中文、英文、數字':onlMsg(r.j));return}
  AUTH.mode='';authAdopt(r.j,true);AUTH.st='ok';try{localStorage.setItem('ao_auth_on','1')}catch(e){}ACT.tab('quest');try{ACT.mainAccept()}catch(e){}authBar();setTimeout(authDailyCheck,2500)}}
/* ---------- 交易所與信箱介面（線上頁籤） ---------- */
const MK={list:null,mine:null,mail:null,sub:'buy',q:{r:'',sort:''}};
function mkItem(g){try{return `<span class="ico c${g.r}">${gIco(g.id)}</span><span class="grow"><b class="c${g.r}">${esc(gearName(g))}</b><span class="sub">${RAR[g.r].n}・Lv.${g.lv}${g.p?`・+${g.p}`:''}</span></span>`}catch(e){return `<span class="grow">${esc(String(g&&g.id))}</span>`}}
function mkView(){if(!AUTH.on)return '<p class="sub">交易所需要線上角色。</p>';const sub=MK.sub,T=[['buy','購買'],['sell','上架'],['mine','我的上架']];
  let b=`<div class="row">${T.map(([k,n])=>`<button class="btn sm ${sub===k?'pri':''}" data-a="mkSub" data-v="${k}">${n}</button>`).join('')}<span class="grow"></span><b>${S.gold} G</b></div>`;
  if(sub==='buy'){if(!MK.list){mkLoad();return b+'<p class="sub">讀取中…</p>'}
    b+=`<div class="row"><select id="mkR" class="grow"><option value="">全部稀有度</option>${RAR.map((r,i)=>`<option value="${i}" ${String(MK.q.r)===String(i)?'selected':''}>${r.n} 以上</option>`).join('')}</select><button class="btn sm" data-a="mkFind" data-v="">新上架</button><button class="btn sm" data-a="mkFind" data-v="price">便宜</button></div>`;
    b+=`<div class="list">${MK.list.map(m=>`<div class="item">${mkItem(m.item)}<span class="sub">${m.seller?esc(m.seller.name):''}</span><button class="btn sm pri" data-a="mkBuy" data-v="${m.id}|${m.price}">${m.price} G</button></div>`).join('')||'<p class="empty">目前沒有商品</p>'}</div>`}
  else if(sub==='sell'){const eqd=Object.values(S.eq||{});const L=(S.gear||[]).filter(g=>!eqd.includes(g.u)&&!g.lock&&!g.bind);
    b+=`<p class="sub">售出時扣 ${Math.round((ONL.cfg&&ONL.cfg.fee?ONL.cfg.fee.market:.05)*100)}% 手續費，貨款送到信箱。最多同時上架 10 件、3 天到期退回。</p><div class="row"><input id="mkP" class="grow" inputmode="numeric" maxlength="9" placeholder="價格（G）"></div>
      <div class="list">${L.map(g=>`<div class="item">${mkItem(g)}<button class="btn sm" data-a="mkSell" data-v="${g.u}">上架</button></div>`).join('')||'<p class="empty">沒有可上架的裝備（穿戴中、鎖定、綁定不能上架）</p>'}</div>`}
  else{if(!MK.mine){mkLoad('mine');return b+'<p class="sub">讀取中…</p>'}
    b+=`<div class="list">${MK.mine.map(m=>`<div class="item">${mkItem(m.item)}<span class="sub">${{open:'上架中',sold:'已售出',cancel:'已下架',expired:'已到期'}[m.state]||m.state}</span><b>${m.price} G</b>${m.state==='open'?`<button class="btn sm" data-a="mkCancel" data-v="${m.id}">下架</button>`:''}</div>`).join('')||'<p class="empty">沒有上架紀錄</p>'}</div>`}
  return b}
function mailView(){if(!AUTH.on)return '<p class="sub">信箱需要線上角色。</p>';if(!MK.mail){mailLoad();return '<p class="sub">讀取中…</p>'}
  return `<div class="list">${MK.mail.map(m=>`<div class="item">${m.item?mkItem(m.item):'<span class="grow"></span>'}<span class="sub">${esc(m.note||'')}</span>${m.gold?`<b>+${m.gold} G</b>`:''}</div>`).join('')||'<p class="empty">信箱是空的</p>'}</div>${MK.mail.length?'<button class="btn pri big" data-a="mailClaim">全部領取</button>':''}`}
async function mkLoad(w){const r=await onlApi(w==='mine'?'market/mine':'market/list',w==='mine'?{}:{r:MK.q.r,sort:MK.q.sort});if(w==='mine')MK.mine=r.s===200?r.j.list:[];else MK.list=r.s===200?r.j.list:[];onlRedraw()}
async function mailLoad(){const r=await onlApi('mail/list');MK.mail=r.s===200?r.j.list:[];onlRedraw()}
const MKERR={'not enough gold':'金幣不足','sold out':'已經賣掉了','price changed':'價格已變動','equipped':'穿戴中不能上架','locked':'鎖定中不能上架','bound':'綁定裝備不能交易','too many listings':'上架數量已滿','bag full':'背包已滿','bad price':'價格不正確','self':'不能買自己的商品','empty':'沒有可領取的東西'};
const mkMsg=j=>MKERR[(j&&j.error)||'']||onlMsg(j);
Object.assign(ACT,{
  mkSub(v){MK.sub=v;if(v==='buy')MK.list=null;if(v==='mine')MK.mine=null;drawModal()},
  mkFind(v){const s=document.querySelector('#mkR');MK.q={r:s?s.value:'',sort:v||''};MK.list=null;drawModal()},
  async mkBuy(v){const [id,p]=String(v).split('|');if(!confirmTap('mk'+id))return;const r=await authMutate('market/buy',{id:+id,price:+p});toast(r.s===200?'購買完成，裝備已放進背包':mkMsg(r.j));MK.list=null;drawModal()},
  async mkSell(u){const i=document.querySelector('#mkP');const p=Math.floor(+(i&&i.value||0));if(!(p>=1)){toast('請先輸入價格');return}if(!confirmTap('ms'+u))return;const r=await authMutate('market/sell',{u:+u,price:p});toast(r.s===200?'已上架':mkMsg(r.j));MK.mine=null;drawModal()},
  async mkCancel(id){if(!confirmTap('mc'+id))return;const r=await onlApi('market/cancel',{id:+id},1);toast(r.s===200?'已下架，裝備會送到信箱':mkMsg(r.j));MK.mine=null;MK.mail=null;drawModal()},
  async mailClaim(){const r=await authMutate('mail/claim');toast(r.s===200?`已領取 ${r.j.n} 封`:mkMsg(r.j));MK.mail=null;drawModal()}
});
if(!AUTH.worker){setInterval(()=>{if(!AUTH.mon||!AUTH.on||AUTH.inL)return;const f=authFp();if(AUTH.fp&&f!==AUTH.fp){const a=AUTH.fp,b=f;let i=0;while(i<a.length&&a[i]===b[i])i++;(AUTH.monHits=AUTH.monHits||[]).push({at:Date.now(),ctx:a.slice(Math.max(0,i-120),i+60),now:b.slice(Math.max(0,i-120),i+60),stack:AUTH.lastNat||''})}AUTH.fp=f},150);setInterval(authTick,1000);window.addEventListener('pagehide',()=>authStore());
  try{if(localStorage.getItem('ao_auth_on')==='1'){AUTH.st='boot';setTimeout(authBar,50)}}catch(e){}}

authWrapAct();authWrapCore();
if(typeof module!=='undefined')module.exports={AUTH};
