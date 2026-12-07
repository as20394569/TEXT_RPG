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
const AUTH_VIS=/v7_fx\.js|fx_audio\.js|disp15\.js/;   /* 純視聽檔案呼叫的計時器一律不登記為邏輯計時器 */
window.setTimeout=function(fn,ms,...a){if(!AUTH.on||AUTH.inL===0||typeof fn!=='function'||AUTH_VIS.test(String(new Error().stack).split('\n')[2]||'')){if(AUTH.worker)return 0;return AUTH_ST(fn,ms,...a)}
  const id=++AUTH.tseq;if(AUTH.replay){AUTH.T[id]={fn,a,ms:+ms||0,rt:AUTH.now};return -id}
  const h=AUTH_ST(()=>{if(!AUTH.T[id])return;delete AUTH.T[id];authRec(['t',id,authNow()]);authLogic(fn,null,a)},ms);AUTH.T[id]={h,fn,a,ms:+ms||0,rt:AUTH.now};return -id};
window.clearTimeout=function(i){if(typeof i==='number'&&i<0){const t=AUTH.T[-i];if(t){if(t.h)AUTH_CT(t.h);delete AUTH.T[-i]}return}return AUTH_CT(i)};
{const _c=window.confirm;window.confirm=function(m){if(!AUTH.on||AUTH.inL===0)return _c.call(window,m);if(AUTH.replay)return AUTH.cq&&AUTH.cq.length?!!AUTH.cq.shift():false;const r=!!_c.call(window,m);authRec(['c',r?1:0]);return r}}
{const _p=window.prompt;window.prompt=function(m,d){if(!AUTH.on||AUTH.inL===0)return _p.call(window,m,d);if(AUTH.replay)return AUTH.cq&&AUTH.cq.length?AUTH.cq.shift():null;const r=_p.call(window,m,d);authRec(['c',r==null?null:String(r).slice(0,40)]);return r}}
/* ---------- 紀錄 ---------- */
function authRec(e){if(!AUTH.on||AUTH.replay||AUTH.st==='taken')return;const L=AUTH.log;if(AUTH.dbg){if(e[0]==='s')e=['s',1];if(AUTH.rtrAll){if(AUTH.rtr)AUTH.rtrAll.push(AUTH.rtr);AUTH.rtr=[]}AUTH.dbg.push(authTr());L.push(e);return}if(e[0]==='s'){const z=L[L.length-1];if(z&&z[0]==='s'){z[1]++;return}e=['s',1]}L.push(e);if(L.length%200===0)authPersist()}
/* 不記錄（不影響角色資料）：社交、帳號、排行榜、回饋、廣播 */
const AUTH_NOLOG=/^(copyArt|bcReload|cosSel)$/;   /* cosSel：帳號外觀，伺服器直接存選用，不改角色 S */
/* 線上角色禁止：建立／重置／匯入存檔 */
const AUTH_BLOCK=new Set(['pickSex','pickCls','start','importSave','reset','accPull','accForce','accSync','accReg','accLogin','xferUp','xferGet','fullAuto','rankAdd','rankDel']);
/* v24.5 已無正式入口的舊操作：只允許已提交紀錄的還原，不接受新請求。 */
const AUTH_RETIRED=new Set(['setTitle','craft','lbuy','bAtk','bGuard','bFlee','bSkill','bItem','bMenu','bAuto']);
const AUTH_LEGACY={setTitle(v){S.title=v||null;save();render();drawModal()},
  bAtk(){pAct('atk')},bGuard(){pAct('guard')},bFlee(){pAct('flee')},bSkill(v){pAct('skill',v)},bItem(v){pAct('item',v)},
  bMenu(v){if(B.busy)return;B.menu=v;render()},
  bAuto(){AUTO=B.auto=!B.auto;render();if(B.auto)setTimeout(autoAct,300)}};
/* 由伺服器擲骰的城鎮操作（強化、精煉、重鑄、製作、分解等）：客戶端不先算，送出後由伺服器用秘密種子決定結果 */
const AUTH_SROLL=new Set(['enh','refine','reforge','gemMake','craft6','bcraft6','dis','disAll','disSel','sockOut','lbuy','cook8','fortune','ordDo8','advance','advFix']);   /* v24.1 advance／advFix 會生成入門裝備並立即穿上（影響 HP 等屬性），一律由伺服器擲骰結算 */
/* 不需要對應按鈕的操作（程式內呼叫、提示框、劇情點擊） */
const AUTH_FREE=new Set(['ahunt36','gath36','gathX36','tab','closeM','openM','tipOk','tipSkip','tipReset','storyNext','storySkip','storyPick','mainAccept','npcRet','npcHome','onlOpen','onlTab','onlRetry','rtAuto','rtPause','rtSpd','helpSel6','coopF6','coopInv6','coopJoin6','coopLeave6','fsay6','fadd6']);
/* 3.2.19：線上功能（聊天、私訊、好友、公會）與公告列：只走網路或純介面，伺服器畫面上沒有這些按鈕，不做按鈕比對 */
const AUTH_FREEX=/^(onl|bc)[A-Z]/;
/* 3.2.25：按鈕比對找不到時，用這個操作自己的時間重畫一次再比對（澆水、收成、孵化等「時間到才出現」的按鈕；原本用上一個操作的時間畫面，按鈕還沒出現） */
function authGateAt(e,o){const t=o.clampT?o.clampT(+e[4]||0):(+e[4]||AUTH.now);if(!(t>AUTH.now))return false;const p=AUTH.now;AUTH.now=t;try{if(MODAL)drawModal();else render()}catch(x){}const ok=authGateOk(e[1],e[2]);if(!ok)AUTH.now=p;return ok}
function authGateOk(name,v){try{const L=document.querySelectorAll('[data-a="'+name+'"]');for(const el of L){if(el.disabled)continue;if(v==null||String(el.dataset.v)===String(v))return true}}catch(e){}return false}
/* 掉落待結算時不能動的裝備操作 */
const AUTH_GEARACT=/^(ordDo8|gboxTake|sellGear|sellAll|shopSellGear|shopSellAll|dis|disAll|disSel|equip|dropEq|lock|enh|refine|reforge|sockIn|sockOut|whIn8|whOut8|autoEq|mkSell|gearS|gearT|advance|advFix)$/;
/* security1：會產生或消耗金幣、道具、裝備的城鎮操作：探索、戰鬥、劇情中也必須對應畫面上可按的按鈕 */
const AUTH_TOWNECO=/^(kjGo37|bkRw37|gcClaim37|grRw37|exGo37|exTake37|vowSide37|vowRoad37|kit37Cook|kit37Serve|kit37Rw|digDeep37|digTool37|musRw37|farmComp37|fwsStart37|fwsTake37|fordDo37|ftkBuy37|fishJerk37|farmCare37|petPat37|petPlay37|kitHeat37|kitSkip37|fishWait37|fishHook37|fTour37|fGear37|fBaitBuy37|fBaitMk37|fStarRw37|pp37Sk|pp37Team|pp37Book|pp37Snack|pp37Egg|pp37Main|pp37Rel|pb37Go|pb37Mv|pb37Quit|pbr37Go|pbr37Hatch|petFeed37|repBuy37|gwClaim37|vow37|vowBuy37|digStart37|dig37|digEnd37|relicRw37|mistBuy37|farmSel37|farmPlant37|farmWater37|farmHarv37|farmAll37|farmBuy37|fishW37|bait37|fishCast37|fishReel37|fishLet37|fishQuit37|fishRw37|up37|gemMerge37|mxCraft36|bxEx36|brew36|refine36|rep36|pet36|par36|mainDone|nstStart|nstEnd|sign|idleEnd|mark6|sqDone|sqAccept|q6done|q6acc|bqDone8|buyGear|buyItem|buyN8|buySp8|sellAll|sellGear|sellItem|shopSellAll|shopSellGear|shopSellItem|whItem8|whIn8|whOut8|ordDo8|gboxTake|dailyGet|weekGet|respec|talReset|templeReset|bless|craft6|bcraft6|brew8|cook8|life6|kiln|fortune|lbuy|gemMake|enh|refine|reforge|sockIn|sockOut|dis|disAll|disSel|advance|advFix)$/;
/* 開始探索／副本／試煉：先向伺服器領票券（票券存在伺服器；未用掉前重領拿到同一顆種子） */
const AUTH_RUNSTART=new Set(['ch36','startRun','startNm','startDg','startTower','trial','nstStart','coopStart']);
const AUTH_INPUTS='#main input[id],#main select[id],#main textarea[id],#modal input[id],#modal select[id],#modal textarea[id]';
/* v24.5 每日／每週經濟名額以伺服器接收新請求的時間判定，不能用延遲送出的舊紀錄重回過去日期。
   已提交探索紀錄的重建不帶 econNow，維持其原本的可信虛擬時間，不重算或回收歷史獎勵。 */
function authEconomyNow(){if(AUTH.worker&&AUTH.econNow>0)return AUTH.econNow;if(AUTH.on&&AUTH.inL>0&&AUTH.now>0)return AUTH.now;return AUTH.worker&&AUTH.now>0?AUTH.now:authNow()}
function authInputs(){const o={};try{document.querySelectorAll(AUTH_INPUTS).forEach(el=>{if(el.type==='checkbox'){if(el.checked)o[el.id]=true}else if(el.value!=='')o[el.id]=String(el.value).slice(0,60)})}catch(e){}return Object.keys(o).length?o:0}
function authSetInputs(o){if(!o)return;for(const k in o){const el=document.getElementById(k);if(!el)continue;if(el.type==='checkbox')el.checked=!!o[k];else el.value=o[k]}}
function authWrapAct(){for(const k of Object.keys(ACT)){const f=ACT[k];if(typeof f!=='function'||f.__auth)continue;
  const w=function(v,t){if(!AUTH.on&&AUTH.st==='boot'&&!AUTH.worker&&!/^(onl|acc|set|mute|bgm|shake|closeM|openM)/.test(k)){authBlocked();return}
    if(!AUTH.on&&AUTH.mode==='create'&&AUTH_BLOCK.has(k)&&!/^(pickSex|pickCls|start)$/.test(k)){toast('請先建立線上角色（舊進度、存檔碼、轉移碼不會轉入）');return}   /* 重置後／新帳號建角中：禁止讀入本機或舊存檔 */
    if(!AUTH.on||AUTH.replay||AUTH.inL>0||AUTH_NOLOG.test(k)||AUTH_NOLOG2.test(k))return f.apply(this,arguments);
    if(AUTH_BLOCK.has(k)){toast('線上角色無法使用這個功能');return}
    if(AUTH_GEARACT.test(k)&&(AUTH.dropUsed||AUTH.dropPend||AUTH.q.some(b=>b.drop))){toast('戰利品待結算：伺服器確認前不能使用、出售或交易');return}
    if(AUTH.st==='offline'||AUTH.st==='stale'||AUTH.st==='taken'){authBlocked();return}
    const vv=(v==null||typeof v==='object')?null:(typeof v==='number'?v:String(v).slice(0,80));const t0=authNow();
    if(AUTH_SROLL.has(k)&&!AUTH.worker)return authSroll(k,vv,authInputs(),t0);
    if(AUTH_RUNSTART.has(k)&&!AUTH.worker){const inp=authInputs(),self=this;return authTicket().then(ok=>{if(!ok)return;const t1=authNow();authRec(['a',k,vv,inp,t1]);AUTH.now=t1;return authLogic(f,self,[vv==null?v:vv,t])})}
    authRec(['a',k,vv,authInputs(),t0]);AUTH.now=t0;
    if(AUTH.rtrAct===k)AUTH.rtr=[];try{return authLogic(f,this,[vv==null?v:vv,t])}finally{if(AUTH.rtrAct===k&&AUTH.rtr){AUTH.rtrOut=AUTH.rtr;AUTH.rtr=null}}};w.__auth=1;w.__f=f;ACT[k]=w}}
/* 戰鬥：固定 0.05 秒時間步，每一步都記錄 */
function authWrapCore(){
  const _rs=rtStep;rtStep=function(dt){if(!AUTH.on)return _rs.apply(this,arguments);if(!AUTH.replay){authRec(['s']);AUTH.stepsAll++}return authLogic(_rs,this,[.05])};
  const _rl=rtLoop;rtLoop=function(ts){if(!AUTH.on||AUTH.replay)return _rl.apply(this,arguments);
    RTK.raf=requestAnimationFrame(rtLoop);RTK.now=ts;const dt=Math.min(.1,Math.max(0,(ts-RTK.lt)/1000));RTK.lt=ts;if(!B||!B.rt){cancelAnimationFrame(RTK.raf);RTK.raf=0;RTK.acc=0;return}
    const R=B.rt,el=document.getElementById('rtb'),tip=$('#tip');
    if(el&&!MODAL&&!STORY&&!(tip&&!tip.hidden)&&!R.paused&&!R.done){let sc=(typeof spdEff==='function'?spdEff():(S.rtSpd||1))*(ts<RTK.sl?.18:1);if(RTK.hs>0){RTK.hs-=dt*1000;sc=0}RTK.acc=(RTK.acc||0)+dt*sc;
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
function authApply(log,o){o=o||{};const res={a:0,s:0,t:0,bad:0,err:[]};AUTH.replay=true;const wasHistorical=AUTH.historical;AUTH.historical=!o.gate&&AUTH.rules==='legacy';
  try{for(let i=0;i<log.length;i++){const e=log[i];if(!Array.isArray(e))continue;const k=e[0];if(o.rtrAll){if(AUTH.rtr)o.rtrAll.push(AUTH.rtr);AUTH.rtr=[]}if(o.trace)o.trace.push(authTr());
    if(k==='a'||k==='x'){const f=ACT[e[1]]||(!o.gate&&AUTH_RETIRED.has(e[1])?AUTH_LEGACY[e[1]]:null);if(!f||o.gate&&AUTH_RETIRED.has(e[1])||AUTH_BLOCK.has(e[1])||AUTH_NOLOG.test(e[1])||AUTH_NOLOG2.test(e[1])||/^(gm|dbg|cheat)/i.test(e[1])){res.bad++;continue}
      if(o.gate&&(k==='a')===AUTH_SROLL.has(e[1])){res.bad++;(res.gate=res.gate||[]).push('roll:'+e[1]);continue}   /* 擲骰操作只能走伺服器擲骰 */
      if(o.gate&&(!(RUN||B||STORY)||AUTH_TOWNECO.test(e[1]))&&!AUTH_FREE.has(e[1])&&!AUTH_FREEX.test(e[1])&&!authGateOk(e[1],e[2])&&!authGateAt(e,o)){   /* 城鎮操作：必須對應畫面上可按的按鈕（探索中的畫面由遊戲狀態檢查） */(res.gate=res.gate||[]).push(e[1]+':'+e[2]);if(o.gate==='enforce'){res.bad++;continue}}
      if(k==='x'){const sd=(o.xseeds||[])[res.x=(res.x||0)];res.x++;if(!sd){res.bad++;continue}AUTH.rng=authSeed(sd)}
      AUTH.cq=[];for(let j=i+1;j<log.length&&log[j]&&log[j][0]==='c';j++)AUTH.cq.push(log[j][1]);
      AUTH.now=o.clampT?o.clampT(+e[4]||0):(+e[4]||AUTH.now);AUTH.lastA=AUTH.now;try{authSetInputs(e[3])}catch(x){}
      if(o.rtrAct===e[1])AUTH.rtr=[];try{authLogic(f.__f||f,ACT,[e[2]==null?undefined:e[2]])}catch(x){if(res.err.length<5)res.err.push(e[1]+': '+String(x&&x.message||x).slice(0,120))}finally{if(AUTH.rtr&&o.rtrAct===e[1]){o.rtrOut=AUTH.rtr;AUTH.rtr=null}}res.a++}
    else if(k==='s'){if(!Number.isInteger(e[1])||e[1]<1||e[1]>200000||e.length!==2){res.bad++;continue}const n=e[1];for(let j=0;j<n;j++){if(B&&B.rt&&!B.rt.done){try{rtStep(.05)}catch(x){if(res.err.length<5)res.err.push('step: '+String(x&&x.message||x).slice(0,120))}res.s++}else{res.bad++;break}}}
    else if(k==='t'){if(o.clampT&&!(typeof e[2]==='number'&&isFinite(e[2]))){res.bad++;continue}const t=AUTH.T[e[1]];if(t&&o.clampT){const tf=o.clampT(+e[2]||0);if(tf<t.rt+t.ms*.8-100){res.bad++;(res.early=res.early||0);res.early++;continue}}if(t){delete AUTH.T[e[1]];try{authLogic(t.fn,null,t.a)}catch(x){if(res.err.length<5)res.err.push('timer: '+String(x&&x.message||x).slice(0,120))}res.t++}else res.bad++}
    else if(k==='w'){const tw=o.clampT?o.clampT(+e[1]||0):(+e[1]||AUTH.now);if(B&&tw-(AUTH.lastA||0)>=9000){AUTH.now=tw;try{authLogic(wdAct.__f||wdAct,null,[])}catch(x){}res.w=(res.w||0)+1}else res.bad++}
    else if(k==='k'){if(typeof e[1]!=='string'||typeof e[2]!=='string'){res.bad++;continue}AUTH.rng=authSeed(e[1]);AUTH.rngD=authSeed(e[2]);AUTH.ruleVersion=['24.5','24.6'].includes(e[4])?e[4]:(AUTH.originVersion||'24.4');AUTH.rules=['24.5','24.6'].includes(AUTH.ruleVersion)?'current':'legacy';AUTH.historical=!o.gate&&AUTH.rules==='legacy';res.k=(res.k||0)+1}   /* 伺服器權威探索：每段開頭換新的秘密種子 */
    else if(k==='b'){AUTH.T={}}
    else res.bad++}}
  finally{AUTH.replay=!!AUTH.worker;AUTH.historical=wasHistorical;AUTH.cq=null}return res}
/* 資料指紋（比對客戶端與伺服器） */
/* 除錯用逐筆狀態：亂數、計時器序號、戰鬥、角色主要數值 */
function authTr(){try{return (AUTH.rng?AUTH.rng.s.join('.'):'')+'|T'+AUTH.tseq+'|'+(B?(B.hp+':'+S.hp+':'+S.mp+':'+(B.rt?B.rt.pg.toFixed(2)+':'+B.rt.t.toFixed(2):'')+':'+(B.adds||[]).map(f=>f.hp).join(',')):'-')+'|'+S.gold+':'+S.exp+':'+S.lv+'|'+(RUN?RUN.step+':'+(RUN.view&&RUN.view.type):'-')}catch(e){return 'err'}}
function authHash(o){const s=typeof o==='string'?o:JSON.stringify(o);let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')+s.length.toString(16)}
const authQuiet=()=>!RUN&&!B&&!STORY&&Object.keys(AUTH.T).length===0;
function authPersist(){if(AUTH.worker||!AUTH.on)return;try{localStorage.setItem('ao_auth',JSON.stringify({n:ACC&&ACC.n,ver:AUTH.ver,log:AUTH.log,rng:AUTH.rng,tseq:AUTH.tseq,ep:AUTH.ep}))}catch(e){}}
function authBlocked(){toast(AUTH.st==='taken'?'這個角色正在其他分頁或裝置操作，重新整理可接管':AUTH.st==='boot'?'正在連線線上角色，請稍候':AUTH.st==='offline'?'伺服器離線：線上角色暫停，恢復連線後即可繼續':'正在同步線上角色，請稍候')}
/* 介面狀態（選中的裝備、分頁、視窗）：伺服器每次重播前還原，讓同一串點擊得到同樣結果 */
const AUTH_UIV=['TAB','MODAL','SMTAB','SMSEL','SMAF','SMCK','NPCRET','SHTAB','ALTAB','TPTAB','INTAB','GLTAB','BAGF','BAGTAB','QTAB','AUTO','IDLESEL','CTAB','SKOPEN','DEXTAB','TALSEL','DEXAR8','DEXSL8','BZ6','BZ8','LOUI','CUR216','SELLBUSY','DGDIFF','SMCL','SMGZ','SHZ8','SMBL','CT','HELP6','COOP6'];
function authUiGet(){const o={};for(const k of AUTH_UIV){try{const v=eval(k);o[k]=v===undefined?null:JSON.parse(JSON.stringify(v))}catch(e){}}return o}
/* v24.4：伺服器 worker 由多個帳號共用。存檔的介面狀態缺少某個欄位（新角色、舊版存檔沒有新加的欄位）時還原成預設值，不沿用上一個帳號留在 worker 裡的值 */
let AUTH_UI0=null;
function authUiSet(o){o=o||{};if(AUTH.worker&&!AUTH_UI0)AUTH_UI0=authUiGet();for(const k of AUTH_UIV){const has=k in o;if(!has&&!(AUTH.worker&&AUTH_UI0&&k in AUTH_UI0))continue;try{AUTH.__v=has?o[k]:JSON.parse(JSON.stringify(AUTH_UI0[k]));eval(k+'=AUTH.__v')}catch(e){}}AUTH.__v=null}
/* 伺服器重播工作：j={S,ui,rng|seed,tseq,log,t0,tmin,tmax} */
AUTH.job=function(j){AUTH.on=true;AUTH.replay=true;AUTH.inL=0;AUTH.T={};try{document.querySelectorAll('.enhfx').forEach(e=>e.remove())}catch(e){}  /* 強化遮罩殘留：上一個工作的特效元素會擋住下一次強化 */
  AUTH.ruleVersion='24.6';AUTH.rules=j.gate==='enforce'?'current':j.rules==='legacy'?'legacy':'current';AUTH.econNow=j.gate==='enforce'&&Number.isFinite(+j.now)&&+j.now>0?+j.now:0;
  S=typeof j.S==='string'?JSON.parse(j.S):j.S;try{oldGemPurge6()}catch(e){}B=null;RUN=null;STORY=null;MODAL=null;DROPS=[];DROPS6=[];FA=null;EFC=null;GM=false;MAINT=false;ISO8=null;try{CT={};if(!AUTH_UIV.includes('CT'))AUTH_UIV.push('CT')}catch(e){}   /* v24.4：二次確認（confirmTap）的狀態不可跨工作／跨角色殘留；改為每個角色各自保存、還原（CT 併入介面狀態清單） */
  
  authUiSet(j.ui||{});AUTH.rng=j.rng?{s:j.rng.map(x=>x>>>0)}:authSeed(j.seed);AUTH.rngD=authSeed(j.dseed||'d0');AUTH.tseq=j.tseq|0;AUTH.now=j.t0||j.tmin||0;
  try{render();if(MODAL)drawModal()}catch(e){}AUTH.T={};
  let last=j.tmin||0;const clampT=t=>{t=Math.max(last,Math.min(j.tmax||last,t||last));last=t;return t};
  const tr=j.trace?[]:null;const oo={clampT,trace:tr,rtrAct:j.rtrAct,rtrAll:j.rtrAll?[]:null,gate:j.gate||null,xseeds:j.xseeds||[]};const r=authApply(j.log||[],oo);if(tr)r.trace=tr;if(oo.rtrOut)r.rtr=oo.rtrOut;if(oo.rtrAll){oo.rtrAll.push(AUTH.rtr||[]);AUTH.rtr=null;r.rtrAll=oo.rtrAll}if(RUN||B){r.open=1}
  B=null;RUN=null;STORY=null;
  const Sstr=JSON.stringify(S),hcore=authHashCore(S);   /* 指紋要在 authInfo（會整理角色快取欄位）之前算，否則和回傳的資料不一致 */
  const out={res:r,S:Sstr,ui:authUiGet(),rng:AUTH.rng.s,tseq:AUTH.tseq,pend:Object.keys(AUTH.T).length,lastT:last,quiet:authQuiet(),info:j.info?authInfo():null,hcore};AUTH.econNow=0;return out};
/* 排行榜資料（與 rankSync 上傳內容相同，但由伺服器計算） */
function authInfo(){EFC=null;const o={lv:S.lv,gold:S.gold,power:0,row:null};try{o.power=power();const s=stats();
  o.row={name:S.name,cls:clsName(),lv:S.lv,hk:HK(),eq:Object.keys(SLOTS).map(sl=>{const g=gearBy(S.eq[sl]);return g?[String(g.id).toLowerCase(),g.r,g.p||0,0,g.set?parseInt(String(g.set).slice(3)):-1]:null}),
    st:[s.HP,s.MP,s.ATK,s.MAG,s.DEF,s.CRIT],ex:{ch:S.main.done?CH.length:S.main.ch,kills:S.st.kills||0,enh:Math.max(0,...(S.gear||[]).map(g=>g.p||0)),nm:S.st.nmboss||0,ab:abSt().best,abw:abW()}}}catch(e){o.err=String(e).slice(0,100)}return o}
AUTH.newChar=function(name,cls,sex,seed,t){AUTH.originVersion=AUTH.ruleVersion='24.6';AUTH.historical=false;AUTH.rules='current';authUiSet({});AUTH.on=true;AUTH.replay=true;AUTH.inL=0;AUTH.T={};AUTH.rng=authSeed(seed);AUTH.tseq=0;AUTH.now=t;B=null;RUN=null;MODAL=null;STORY=null;
  authLogic(()=>{newGame(name,cls,sex);S.pid=AUTH.__pid||S.pid},null,[]);STORY=null;MODAL=null;TAB='town';return {S:JSON.stringify(S),ui:authUiGet(),rng:AUTH.rng.s,tseq:AUTH.tseq,info:authInfo()}};
AUTH.info=function(Sj){S=typeof Sj==='string'?JSON.parse(Sj):Sj;try{oldGemPurge6()}catch(e){}EFC=null;let p=0;try{p=power()}catch(e){}return {lv:S.lv,gold:S.gold,power:p,cls:S.cls,name:S.name,adv:S.adv||''}};

/* ============================ 客戶端：線上角色控制 ============================ */
const AUTH_NOLOG2=/^(mk[A-Z]|mail[A-Z]|dly[A-Z]|ttl[A-Z]|onlGCreate$|onlPl|onlTr[A-Z]|onlChat32$)/;   /* 由伺服器直接改角色的操作（交易所、信箱、每日、公會費用）與帳號稱號（ttlShow／ttlCat，伺服器端點）：不進操作紀錄 */
AUTH.q=[];AUTH.b0=null;AUTH.next=null;AUTH.infl=0;AUTH.mode='';AUTH.booting=0;AUTH.toff=0;AUTH.daily='';AUTH.adoptQ=null;
const authOnFlag=()=>!!(typeof ONL!=='undefined'&&ONL.flags&&ONL.flags.auth);
const authNow=()=>AUTH_DN()+((typeof ONL!=='undefined'&&ONL.cfg&&ONL.cfg.time)?ONL.cfg.time-ONL.cfg.at:0);
const authSid=(()=>{try{let v=sessionStorage.getItem('ao_sid');if(!v){v=Date.now().toString(36)+Math.floor(AUTH_NR()*1e12).toString(36);sessionStorage.setItem('ao_sid',v)}return v}catch(e){return 'nos'+Math.floor(AUTH_NR()*1e12).toString(36)}})();
const authBid=()=>Date.now().toString(36)+Math.floor(AUTH_NR()*1e12).toString(36);
function authBatchStart(){if(AUTH.next&&AUTH.next.seed&&AUTH.next.ep>AUTH.ep){AUTH.ep=AUTH.next.ep;AUTH.rng=authSeed(AUTH.next.seed);AUTH.next=null}AUTH.b0={ep:AUTH.ep,rng0:AUTH.rng.s.slice(),tseq0:AUTH.tseq}}
function authStore(){if(AUTH.worker||AUTH.st==='taken')return;try{if(!AUTH.on){localStorage.removeItem('ao_auth');return}localStorage.setItem('ao_auth',JSON.stringify({n:ACC&&ACC.n,sid:authSid,ver:AUTH.ver,q:AUTH.q,log:AUTH.log,b0:AUTH.b0,ep:AUTH.ep,next:AUTH.next}))}catch(e){}}
authPersist=authStore;
function authAdopt(st,full,nob){const wasOn=AUTH.on;AUTH.on=false;AUTH.ruleVersion='24.6';AUTH.historical=false;AUTH.rules='current';try{
    S=JSON.parse(st.S);try{oldGemPurge6()}catch(e){}EFC=null;AUTH.ver=st.ver;if(st.next&&(!AUTH.next||st.next.ep>=AUTH.next.ep))AUTH.next=st.next;
    if(full){B=null;RUN=null;STORY=null;MODAL=null;try{cancelAnimationFrame(RTK.raf);RTK.raf=0}catch(e){}for(const k in AUTH.T){try{if(AUTH.T[k].h)AUTH_CT(AUTH.T[k].h)}catch(e){}}AUTH.T={};
      authUiSet(st.ui||{});AUTH.rng={s:st.rng.map(x=>x>>>0)};AUTH.tseq=st.tseq|0;AUTH.ep=st.ep|0;AUTH.log=[];AUTH.q=[];AUTH.dropUsed=0;AUTH.dropPend=0;if(!nob)authBatchStart()}
    else if(!AUTH.q.length&&!AUTH.log.length){AUTH.dropUsed=0;AUTH.dropPend=0}
    try{localStorage.setItem(KEY,st.S)}catch(e){}}finally{AUTH.on=true;if(AUTH.mon)AUTH.fp=authFp()}authStore();try{render();if(MODAL)drawModal()}catch(e){}}
function authBar(){let el=document.getElementById('authbar');const m={taken:'這個角色正在其他分頁或裝置操作：這裡暫停（重新整理可接管）',boot:'正在連線線上角色…',offline:'伺服器離線：線上角色暫停，恢復連線後自動繼續（本機不會產生正式資產）',version:'遊戲已更新，請重新整理頁面',sim:'伺服器驗證服務暫停，請稍後'}[AUTH.st];
  if(!m||!AUTH.on&&AUTH.st!=='boot'){if(el)el.remove();return}
  if(!el){el=document.createElement('div');el.id='authbar';el.style.cssText='position:fixed;left:0;right:0;top:0;z-index:9999;background:#7a2e1a;color:#fff;font-size:13px;padding:6px 10px;text-align:center';document.body.appendChild(el)}
  el.innerHTML=esc(m)+(AUTH.st==='version'?' <button class="btn sm" onclick="location.reload()">重新整理</button>':'')}
async function authBoot(){if(AUTH.booting||AUTH.worker)return;AUTH.booting=1;const pv=AUTH.st;AUTH.st='boot';authBar();
  let pend0=null;try{pend0=JSON.parse(localStorage.getItem('ao_auth')||'null')}catch(e){}
  const resume=!!(pend0&&pend0.n===(ACC&&ACC.n)&&(pend0.q&&pend0.q.length||pend0.log&&pend0.log.length));
  try{let r=await onlApi('char/state',Object.assign(resume?{resume:1}:{fresh:1},{sid:authSid}));
    if(r.s===200&&r.j.sbusy){if(confirm('這個線上角色正在其他分頁或裝置操作。\n接管後，對方尚未送出的操作不會套用（會在該處保留紀錄），也不會重複扣款。\n要在這裡接管嗎？')){AUTH.claimed=1;r=await onlApi('char/state',Object.assign(resume?{resume:1}:{fresh:1},{sid:authSid,claim:1}))}else{AUTH.st='taken';AUTH.on=true;return}}
    if(r.s===0){AUTH.st='offline';return}
    if(r.s!==200){AUTH.st=pv==='boot'?'':pv;return}
    if(r.j.gv&&r.j.gv!==NEWS[0].v){AUTH.st='version';AUTH.on=true;return}
    try{if(!localStorage.getItem('ao_local_backup')&&localStorage.getItem(KEY))localStorage.setItem('ao_local_backup',localStorage.getItem(KEY))}catch(e){}
    if(!r.j.exists){try{localStorage.removeItem('ao_auth')}catch(e){}AUTH.mode='create';AUTH.on=false;S=null;B=null;RUN=null;MODAL=null;STORY=null;TAB='town';AUTH.st='';render();toast('請建立線上角色（舊的單機進度不會轉入線上）');return}
    AUTH.mode='';let pend=null;try{pend=JSON.parse(localStorage.getItem('ao_auth')||'null')}catch(e){}
    if(AUTH.claimed&&pend&&pend.sid&&pend.sid!==authSid&&pend.n===ACC.n){if(pend.q&&pend.q.length||pend.log&&pend.log.length)authOrphan({err:'claimed',why:'boot',sid:pend.sid,ver:pend.ver,q:pend.q||[],log:pend.log||[]});pend=null}   /* 接管時：另一個仍在使用的分頁未送出的紀錄不在這裡套用 */
    authAdopt(r.j,true,true);AUTH.st='ok';try{localStorage.setItem('ao_auth_on','1')}catch(e){}let restored=false;
    if(pend&&pend.n===ACC.n&&pend.ver===r.j.ver&&(pend.q&&pend.q.length||pend.log&&pend.log.length)&&pend.b0){
      /* 重新整理前還沒送出的紀錄：先在本機重播還原（含探索與戰鬥），再接續 */
      const L=[].concat(...(pend.q||[]).map(b=>b.log),pend.log||[]);const b0=(pend.q&&pend.q[0]&&pend.q[0].b0)||pend.b0;
      if(b0.tseq0===AUTH.tseq&&b0.ep>=AUTH.ep){restored=true;AUTH.rng={s:b0.rng0.slice()};AUTH.ep=b0.ep;if(AUTH.next&&AUTH.next.ep<=b0.ep)AUTH.next=null;AUTH.b0=b0;
        if(pend.q&&pend.q.length>0&&pend.q.some(b=>b.b0&&b.b0.ep!==b0.ep)){/* 跨越換種子的多批：保守起見只還原第一批 */}
        AUTH.replay=true;try{authApply(L)}catch(e){}AUTH.replay=false;AUTH.log=L;AUTH.q=[];
        for(const id in AUTH.T){const t=AUTH.T[id];t.h=AUTH_ST(()=>{if(!AUTH.T[id])return;delete AUTH.T[id];authRec(['t',+id,authNow()]);authLogic(t.fn,null,t.a)},t.ms||0)}
        if(B&&B.rt){RTK.lt=performance.now();RTK.acc=0;RTK.raf=requestAnimationFrame(rtLoop)}try{render()}catch(e){}toast('已還原上次的進度')}}
    if(!restored)authBatchStart();
    if(!restored&&!RUN&&!B&&!STORY&&!MODAL&&TAB!=='town')try{ACT.tab('town')}catch(e){}   /* 3.2.15：重新進入遊戲一律回城鎮（伺服器保存的畫面可能停在很久以前的任務頁） */
    authStore();authSessMark();setTimeout(authDailyCheck,3000)}
  catch(e){AUTH.st='offline'}finally{AUTH.booting=0;authBar()}}
async function authSend(){if(AUTH.infl||!AUTH.q.length)return;const b=AUTH.q[0];AUTH.infl=1;
  try{const r=await onlFetch('/api/char/sync',Object.assign({name:ACC.n,token:ACC.tk,base:AUTH.ver,ep:b.b0.ep,log:b.log,h:b.h,hc:b.hc,gv:NEWS[0].v,bid:b.bid,sid:authSid},AUTH.dbgS&&b.S?{dbgS:b.S,dbgT:b.T}:{}),30000).catch(()=>({s:0,j:{}}));const j=r.j||{};
    const back=()=>{AUTH.fail=(AUTH.fail||0)+1;AUTH.retryAt=Date.now()+Math.min(60000,1000*Math.pow(2,Math.min(6,AUTH.fail)))};   /* 送不出去：保留這批紀錄，逐步拉長重試間隔，不丟棄 */
    if(r.s===0){AUTH.st='offline';back();return}
    if(r.s>=500){AUTH.st='sim';back();return}
    AUTH.fail=0;AUTH.retryAt=0;if(AUTH.st==='offline'||AUTH.st==='sim')AUTH.st='ok';
    if(r.s===200&&j.dup){AUTH.q.shift();AUTH.ver=j.ver;if(!AUTH.q.length&&!AUTH.log.length&&authQuiet())authAdopt(j,true);else AUTH.adoptQ='resync';return}   /* 這批其實已提交（上次回應遺失）：不重算，採用伺服器結果 */
        if(r.s===200){AUTH.q.shift();AUTH.ver=j.ver;if(j.match&&!AUTH.q.some(x=>x.drop)&&!AUTH.dropUsed)AUTH.dropPend=0;if(j.res&&(j.res.gate||j.res.early||j.res.bad))(AUTH.srvRes=AUTH.srvRes||[]).push(j.res);if(j.next&&(!AUTH.next||j.next.ep>AUTH.next.ep))AUTH.next=j.next;
      if(b.sroll&&j.S){const S0=S;authAdopt(j,true);if(!authAdvNote(b.log[0]&&b.log[0][1],S0))toast('結果已由伺服器確定')}else if(!j.match&&b.drop&&j.hcore===b.hc){AUTH.dropAdopt=(AUTH.dropAdopt||0)+1;if(!AUTH.q.length&&!AUTH.log.length&&authQuiet()){authAdopt(j,true);toast('戰利品已由伺服器結算')}else AUTH.adoptQ='resync'}else if(!j.match){(AUTH.mism=AUTH.mism||[]).push(j.diffk||null);authMismatchReport(j);if(!AUTH.q.length&&!AUTH.log.length&&authQuiet())authAdopt(j,true);else AUTH.adoptQ='resync';AUTH.bad++}
      AUTH.lastOk=authNow()}
    else if(r.s===426){AUTH.st='version'}
    else if(r.s===503){AUTH.st='sim'}
    else if(r.s===409&&j.error==='session'){authTaken('sync');return}
    else if(r.s===409||r.s===429||r.s===404){try{const O=JSON.parse(localStorage.getItem('ao_auth_orphan')||'[]');O.push({t:Date.now(),err:j.error,ver:AUTH.ver,q:AUTH.q.map(x=>({bid:x.bid,b0:x.b0,log:x.log.slice(0,5000)}))});localStorage.setItem('ao_auth_orphan',JSON.stringify(O.slice(-5)))}catch(e){}if(j.error==='session'){AUTH.q=[];AUTH.log=[];AUTH.st='taken';toast('這個角色已在其他分頁或裝置接管；這裡未送出的操作已保留為紀錄，不會套用或扣款');return}if(j.error==='stale'||j.error==='bad epoch')toast('角色已在其他裝置更新，這台未送出的操作無法套用');else if(j.error==='illegal')toast('操作紀錄驗證失敗，已依伺服器資料還原');AUTH.q=[];AUTH.adoptQ=j.S?j:'resync';if(r.s===429)toast('戰鬥速度異常，已依伺服器資料校正')}
    else if(r.s===403){AUTH.st='offline'}
  }finally{AUTH.infl=0;authStore();authBar()}}
/* v24.1 轉職／補領入門裝備：採用伺服器結果後，在本機比對前後裝備，列出補發與卸下的內容（只顯示；不改角色資料、不進操作紀錄；伺服器重播程式不執行） */
function authAdvNote(k,S0){try{if(AUTH.worker||!S0||!S||!S.adv||!(k==='advance'?!S0.adv:k==='advFix'&&!S0.advGear&&S.advGear))return false;
    const had=new Set((S0.gear||[]).concat(S0.gbox||[]).map(g=>g.u)),gen=(S.gear||[]).filter(g=>g.st&&!had.has(g.u)),eq1=new Set(Object.values(S.eq||{}).filter(Boolean)),un=Object.values(S0.eq||{}).filter(u=>u&&!eq1.has(u)).length,b0=new Set((S0.gbox||[]).map(g=>g.u)),bx=(S.gbox||[]).filter(g=>!b0.has(g.u)).length;
    const m=(k==='advance'?`轉職成功：${ADV[S.adv].n}。`:'')+(gen.length?`已補發入門裝備：${gen.map(g=>gearName(g)).join('、')}（已綁定）。`:k==='advance'?'必要部位都已有可用裝備，沒有補發。':'')+(un?`${un} 件舊裝備已卸下放回背包。`:'')+(bx?`背包已滿：${bx} 件裝備移到待領箱。`:'');
    if(!m)return false;const T=document.getElementById('toast'),d=document.createElement('div');d.style.animationDuration='8s';d.textContent=m;T.appendChild(d);AUTH_ST(()=>d.remove(),8000);return true}catch(e){return false}}
function authMismatchReport(j){try{if(AUTH.dbgS)return;const SS=JSON.stringify(S);if(SS.length>400000)return;onlFetch('/api/char/mismatch',{name:ACC.n,token:ACC.tk,ver:j.ver,S:SS,res:j.res||null},10000).catch(()=>{})}catch(e){}}
async function authResync(){const r=await onlApi('char/state');if(r.s===200&&r.j.exists){authAdopt(r.j,true);toast('已依伺服器資料校正角色')}}
/* 每秒：安靜時（沒有探索、戰鬥、計時器）把紀錄封成一批送出 */
function authTick(){if(AUTH.worker||AUTH.hold)return;
  if(ACC&&ACC.tk&&authOnFlag()&&!AUTH.on&&!AUTH.mode&&!AUTH.booting&&AUTH.st!=='version')authBoot();
  if(!AUTH.on){if(AUTH.st==='boot'&&!AUTH.booting&&(!ACC||!ACC.tk)){AUTH.st='';try{localStorage.removeItem('ao_auth_on')}catch(e){}authBar()}return}
  if(!ACC||!ACC.tk){AUTH.on=false;AUTH.st='';authStore();authBar();return}
  if(AUTH.st==='taken')return;
  authSessChk();
  const quiet=authQuiet();
  if(AUTH.adoptQ&&quiet&&!AUTH.infl){const a=AUTH.adoptQ;AUTH.adoptQ=null;AUTH.log=[];AUTH.q=[];if(a==='resync')authResync();else authAdopt(a,true);return}
  if(AUTH.log.length&&quiet){const SS=JSON.stringify(S);AUTH.q.push({bid:authBid(),b0:AUTH.b0,log:AUTH.log,h:authHash(SS),hc:authHashCore(S),drop:!!AUTH.dropUsed,S:AUTH.dbgS?SS:undefined,T:AUTH.dbg?AUTH.dbg.concat([authTr()]):undefined});if(AUTH.dbg)AUTH.dbg=[];if(AUTH.dropUsed)AUTH.dropPend=1;AUTH.dropUsed=0;AUTH.log=[];authBatchStart();authStore()}
  if(AUTH.q.length&&!AUTH.infl&&AUTH.st!=='version'&&Date.now()>=(AUTH.retryAt||0))authSend();
  if(AUTH.st==='offline'&&!AUTH.infl&&!AUTH.q.length&&Date.now()-(AUTH.lastTry||0)>8000){AUTH.lastTry=Date.now();onlCfg(true).then(()=>{if(ONL.flags){AUTH.st='ok';authBar()}})}}
async function authIdle(ms){const t0=Date.now();while(Date.now()-t0<(ms||10000)){authTick();if(!AUTH.q.length&&!AUTH.log.length&&!AUTH.infl&&authQuiet())return true;await new Promise(r=>AUTH_ST(r,150))}return false}
async function authTicket(){if(!authQuiet()){toast('請先完成目前的戰鬥或探索');return false}if(AUTH.tkBusy)return false;AUTH.tkBusy=1;
  try{if(!await authIdle(10000)){toast('同步中，請稍候再試');return false}
    const r=await onlApi('char/ticket',{base:AUTH.ver,sid:authSid});if(r.s===409&&r.j&&r.j.error==='session'){AUTH.st='taken';authBar();authBlocked();return false}if(r.s!==200){if(r.j&&r.j.S)authAdopt(r.j,true);else await authResync();toast('伺服器忙碌，請再試一次');return false}
    AUTH.ep=r.j.ep;AUTH.rng=authSeed(r.j.seed);AUTH.next=null;AUTH.b0={ep:AUTH.ep,rng0:AUTH.rng.s.slice(),tseq0:AUTH.tseq};authStore();return true}finally{AUTH.tkBusy=0}}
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
/* ---------- 信箱介面（線上頁籤）。交易所已移到 market24.js（v24.0 冒險者交易所，入口在蜜可；待領取在交易所內，不經信箱） ---------- */
const MK={mail:null};
function mailItem(g){try{return `<span class="ico c${g.r}">${gIco(g.id)}</span><span class="grow"><b class="c${g.r}">${esc(gearName(g))}</b><span class="sub">${RAR[g.r].n}・Lv.${g.lv}${g.p?`・+${g.p}`:''}</span></span>`}catch(e){return `<span class="grow">${esc(String(g&&g.id))}</span>`}}
function mailView(){if(!AUTH.on)return '<p class="sub">信箱需要線上角色。</p>';if(!MK.mail){mailLoad();return '<p class="sub">讀取中…</p>'}
  return `<div class="list">${MK.mail.map(m=>`<div class="item">${m.item?mailItem(m.item):'<span class="grow"></span>'}<span class="sub">${esc(m.note||'')}</span>${m.gold?`<b>+${m.gold} G</b>`:''}</div>`).join('')||'<p class="empty">信箱是空的</p>'}</div>${MK.mail.length?'<button class="btn pri big" data-a="mailClaim">全部領取</button>':''}`}
async function mailLoad(){const r=await onlApi('mail/list');MK.mail=r.s===200?r.j.list:[];onlRedraw()}
const MAILERR={'bag full':'背包已滿','empty':'沒有可領取的東西'};
const mailMsg=j=>MAILERR[(j&&j.error)||'']||onlMsg(j);
Object.assign(ACT,{
  async mailClaim(){const r=await authMutate('mail/claim');toast(r.s===200?`已領取 ${r.j.n} 封`:mailMsg(r.j));MK.mail=null;drawModal()}
});
if(!AUTH.worker){setInterval(()=>{if(!AUTH.mon||!AUTH.on||AUTH.inL)return;const f=authFp();if(AUTH.fp&&f!==AUTH.fp){const a=AUTH.fp,b=f;let i=0;while(i<a.length&&a[i]===b[i])i++;(AUTH.monHits=AUTH.monHits||[]).push({at:Date.now(),ctx:a.slice(Math.max(0,i-120),i+60),now:b.slice(Math.max(0,i-120),i+60),stack:AUTH.lastNat||''})}AUTH.fp=f},150);setInterval(authTick,1000);window.addEventListener('pagehide',()=>authStore());
  try{if(localStorage.getItem('ao_auth_on')==='1'){AUTH.st='boot';setTimeout(authBar,50)}}catch(e){}}

/* ---------- auth2-C2：被接管分頁（另一分頁／裝置接管同一角色） ----------
   - 偵測：任何 API 回 409 session（含 play/*）、authTick 在有未送紀錄時每 2 秒以 char/state 檢查 sbusy、同瀏覽器分頁的 storage 事件
   - 處理：停止送出；未送出的城鎮紀錄（AUTH.q、AUTH.log）與探索待送操作完整寫入孤兒紀錄 ao_auth_orphan；AUTH.st='taken'；不自動重送 */
function authOrphan(o){if(AUTH.worker)return;try{let O=[];try{O=JSON.parse(localStorage.getItem('ao_auth_orphan')||'[]')}catch(e){}O.push(Object.assign({t:Date.now(),n:ACC&&ACC.n,sid:authSid},o));O=O.slice(-10);
  for(;;){try{localStorage.setItem('ao_auth_orphan',JSON.stringify(O));return}catch(e){if(O.length<=1)return;O.shift()}}}catch(e){}}
function authTaken(why){if(AUTH.worker||AUTH.st==='taken'||!AUTH.on)return;
  const pr=AUTH.pr,pl=pr?{run:pr.run,k:pr.k,inf:pr.inf||null,pend:pr.pend.slice()}:null;
  if(AUTH.q.length||AUTH.log.length||(pl&&(pl.inf||pl.pend.length)))authOrphan({err:'session',why:String(why||''),ver:AUTH.ver,q:AUTH.q.map(x=>({bid:x.bid,b0:x.b0,log:x.log,sroll:x.sroll?1:0})),log:AUTH.log.slice(),play:pl});
  AUTH.q=[];AUTH.log=[];if(pr){pr.pend=[];pr.inf=null}
  try{const v=JSON.parse(localStorage.getItem('ao_auth_play')||'null');if(v&&v.sid===authSid)localStorage.removeItem('ao_auth_play')}catch(e){}   /* 已記入孤兒：重新整理後不得再送 */
  for(const k in AUTH.T){try{if(AUTH.T[k].h)AUTH_CT(AUTH.T[k].h)}catch(e){}}
  AUTH.st='taken';try{toast('這個角色已在其他分頁或裝置接管；這裡未送出的操作已保留為紀錄，不會套用或扣款')}catch(e){}try{authBar()}catch(e){}}
function authSessMark(){try{localStorage.setItem('ao_auth_sess',JSON.stringify({n:ACC&&ACC.n,sid:authSid,t:Date.now()}))}catch(e){}}
function authSessChk(){if(AUTH.chkBusy||AUTH.st!=='ok'||AUTH.pr)return;const has=AUTH.q.length||AUTH.log.length;if(!has)return;
  if(Date.now()-(AUTH.chkAt||0)<2000)return;AUTH.chkAt=Date.now();AUTH.chkBusy=1;
  onlApi('char/state',{sid:authSid}).then(r=>{if(r&&r.s===200&&r.j&&r.j.sbusy)authTaken('check')}).catch(()=>{}).finally(()=>{AUTH.chkBusy=0})}
if(!AUTH.worker){
  try{const _of=onlFetch;onlFetch=async function(path){const r=await _of.apply(this,arguments);try{if(r&&r.s===409&&r.j&&r.j.error==='session'&&AUTH.on)authTaken(String(path).replace('/api/',''))}catch(e){}return r}}catch(e){}
  window.addEventListener('storage',e=>{try{if(e.key!=='ao_auth_sess'||!e.newValue)return;const v=JSON.parse(e.newValue);if(v&&ACC&&v.n===ACC.n&&v.sid!==authSid&&AUTH.on)authTaken('tab')}catch(x){}})}

/* claim1：城鎮領獎／回報／結算一律不能在探索、副本、戰鬥（或劇情播放）中執行。
   包在 authWrapAct 之前，所以客戶端按鈕與伺服器重播（authApply 走 f.__f）執行的是同一個檢查；只看呼叫當下的狀態，不影響探索內事件、寶箱與副本自動結算 */
const TOWN_CLAIM=new Set(['mainDone','sqDone','q6done','bqDone8','sign','dailyGet','weekGet','nstStart','nstEnd','idleEnd','mark6','mailClaim','advFix']);
const CLAIM_MSG='冒險途中不能領取，回到城鎮後再試';
for(const k of TOWN_CLAIM){const f=ACT[k];if(typeof f!=='function'||f.__claim)continue;
  const w=function(){if(RUN||B){toast(CLAIM_MSG);return}if(STORY){toast('劇情播放中，結束後再試');return}return f.apply(this,arguments)};w.__claim=1;ACT[k]=w}
/* 探索／戰鬥中畫面上的領獎按鈕一律停用並標示原因（伺服器的按鈕檢查也因此不通過） */
function claimLock(){try{if(!(RUN||B))return;document.querySelectorAll('#main [data-a],#modal [data-a]').forEach(el=>{const a=el.dataset.a;if(!TOWN_CLAIM.has(a)||el.disabled)return;
  el.disabled=true;el.title=CLAIM_MSG;if(a!=='nstStart')el.textContent=/^(mainDone|sqDone|q6done|nstEnd)$/.test(a)?'回城後回報':a==='mark6'?'回城後兌換':'回城後領取'})}catch(e){}}
{const _r=render;render=function(){const x=_r.apply(this,arguments);claimLock();return x};const _d=drawModal;drawModal=function(){const x=_d.apply(this,arguments);claimLock();return x}}

authWrapAct();authWrapCore();
if(typeof module!=='undefined')module.exports={AUTH};
