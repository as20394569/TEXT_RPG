/* 客戶端恢復：未送出操作持久化、斷線／重新整理恢復、過期操作防護（子代理 C2）。契約見 docs/AUTHORITATIVE_CONTRACT.md §8
   - AUTH.pr 的待送操作（pend）與已凍結的請求（inf={k,acts}）隨時存入 localStorage ao_auth_play（綁帳號、工作階段、run、k）
   - 重新整理／重新登入後（play12 的 authBoot 已用 play/state 重建）：
       同一 run、同一工作階段且 inf.k 仍是下一段 → 以同一 k 重送（伺服器冪等）；inf.k 已提交 → 已生效，丟棄不重送
       pend 只在伺服器段號沒有超過當時已知的段時接續送出
       run 不同、已結算、k 已前進、或是別的工作階段留下的 → 記入孤兒紀錄 ao_auth_orphan，不執行
   - 只包裝 play12 公開的掛點（AUTH.pr、authBoot、onlApi），不改 play12.js */
(function(){
if(typeof AUTH==='undefined'||AUTH.worker)return;
const KEY='ao_auth_play';
const C2={booted:0,last:'',lastRec:null};AUTH.c2=C2;
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){return null}};
const cp=x=>JSON.parse(JSON.stringify(x));
function snap(){const pr=AUTH.pr;if(!pr||(!pr.pend.length&&!pr.inf))return null;
  return {n:ACC&&ACC.n,sid:authSid,run:pr.run,k:pr.k,inf:pr.inf?{k:pr.inf.k,acts:cp(pr.inf.acts)}:null,pend:cp(pr.pend)}}
function save(){if(!C2.booted||AUTH.st==='taken'||!AUTH.on)return;
  const pr=AUTH.pr,r=snap(),s=r?JSON.stringify(r):'';
  if(!pr&&C2.lastRec&&!C2.pr0gone){   /* 探索結束（結算或在別處結算）時還沒送出的操作：不會再送，記入孤兒 */
    const o=C2.lastRec;if(o.pend.length||o.inf)authOrphan({err:'run ended',play:o})}
  C2.pr0gone=!pr;
  if(s===C2.last)return;C2.last=s;C2.lastRec=r;
  try{if(r)localStorage.setItem(KEY,s);else localStorage.removeItem(KEY)}catch(e){}}
C2.save=save;

/* 重新整理後比對：只在同一 run、k 仍是下一段時重送 */
function reconcile(sv){
  if(!sv)return;
  if(!ACC||sv.n!==ACC.n)return;                 /* 別的帳號留下的：不動 */
  try{localStorage.removeItem(KEY)}catch(e){}
  const pr=AUTH.pr,has=(sv.pend&&sv.pend.length)||sv.inf;if(!has)return;
  const orphan=why=>authOrphan({err:'stale play',why,play:sv,srv:pr?{run:pr.run,k:pr.k}:null});
  if(sv.sid!==authSid){orphan('other session');return}
  if(!pr){orphan('no run (settled)');return}
  if(pr.run!==sv.run){orphan('run changed');return}
  const known=sv.inf?sv.inf.k:sv.k;              /* 送出這些操作時客戶端已知（或已請求）的最後一段 */
  if(pr.k>known){orphan('k moved on');return}
  if(sv.inf){
    if(sv.inf.k===pr.k+1)pr.inf={k:sv.inf.k,acts:sv.inf.acts};   /* 同一段冪等重送 */
    else if(sv.inf.k>pr.k+1){orphan('k gap');return}
    /* sv.inf.k<=pr.k：該段已提交（重建時已重播），不重送 */
  }
  if(sv.pend&&sv.pend.length)pr.pend=sv.pend.concat(pr.pend);
  C2.resumed=(C2.resumed||0)+1;
}
{const _ab=authBoot;authBoot=async function(){const sv=load();const r=await _ab.apply(this,arguments);
  if(!C2.booted&&AUTH.on&&AUTH.st==='ok'){try{reconcile(sv)}catch(e){C2.err=String(e)}C2.booted=1;C2.last='';C2.lastRec=null;C2.pr0gone=!AUTH.pr;save()}
  return r}}

/* 凍結請求的那一刻立即存（play12 先設 pr.inf 再呼叫 onlApi） */
{const _oa=onlApi;onlApi=function(p){if(p==='play/step')try{save()}catch(e){}return _oa.apply(this,arguments)}}
setInterval(()=>{try{save()}catch(e){}},100);
window.addEventListener('pagehide',()=>{try{save()}catch(e){}});
})();
