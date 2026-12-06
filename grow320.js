/* ====== 3.2.2 升級演出：LEVEL UP 大字＋能力變化（HP／MP／攻擊／防禦…舊→新）＋這次拿到的點數；點一下或 2.8 秒自動收起
   只改畫面：不寫存檔、不用遊戲亂數；重播／背景結算時不顯示。必須在 auth10.js 之前載入。 ====== */
(function(){try{const st=document.createElement('style');st.textContent=`
#lvup32{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;background:radial-gradient(rgba(40,30,0,.55),rgba(0,0,0,.72));animation:lvIn .25s ease-out;cursor:pointer}
#lvup32 .bx{position:relative;min-width:250px;max-width:86vw;padding:18px 22px 14px;border-radius:14px;background:linear-gradient(180deg,#2a2210,#15110a);border:1px solid #ecd08a;box-shadow:0 0 30px rgba(236,208,138,.45);text-align:center;color:#f3e6c4}
#lvup32 h2{margin:0;font-size:34px;letter-spacing:.12em;color:#ffe08a;text-shadow:0 0 16px #ff9a3d,0 2px 0 #000;animation:lvPop .45s cubic-bezier(.2,1.6,.4,1)}
#lvup32 .lv{font-size:15px;margin:2px 0 10px;color:#fff}#lvup32 .lv b{font-size:22px;color:#ffe08a}
#lvup32 table{margin:0 auto;border-collapse:collapse;font-size:14px}#lvup32 td{padding:2px 8px}#lvup32 td:first-child{text-align:left;color:#cdb98a}#lvup32 td.o{color:#9a8f78}#lvup32 td.n{color:#fff;font-weight:700}#lvup32 td.d{color:#7dffb5;font-weight:700}
#lvup32 .pt{margin-top:10px;font-size:13px;color:#ffd76a}#lvup32 .tap{margin-top:8px;font-size:11px;color:#8a7f68}
#lvup32 .ray{position:absolute;left:50%;top:22%;width:420px;height:420px;margin:-210px 0 0 -210px;background:repeating-conic-gradient(rgba(255,220,120,.16) 0 8deg,transparent 8deg 22deg);border-radius:50%;animation:lvSpin 6s linear infinite;pointer-events:none;mask:radial-gradient(#000 20%,transparent 70%);-webkit-mask:radial-gradient(#000 20%,transparent 70%)}
@keyframes lvIn{from{opacity:0}to{opacity:1}}@keyframes lvPop{0%{transform:scale(.3);opacity:0}100%{transform:scale(1);opacity:1}}@keyframes lvSpin{to{transform:rotate(360deg)}}`;document.head.appendChild(st)}catch(e){}})();
const LVUP32={q:null,t:0},LV_ST32=window.setTimeout.bind(window),LV_CT32=window.clearTimeout.bind(window);   /* 原生計時器：升級發生在遊戲邏輯裡，不能用被記錄的計時器 */
function lvupQuiet32(){try{if(typeof AUTH!=='undefined'&&(AUTH.replay||AUTH.booting||AUTH.worker||(AUTH.pr&&AUTH.pr.rec)))return true}catch(e){}return !document.body||window.__AUTHW}
function lvupShow32(){const q=LVUP32.q;LVUP32.q=null;if(!q||lvupQuiet32())return;const old=document.getElementById('lvup32');if(old)old.remove();
  const rows=[['HP','HP'],['MP','MP'],['攻擊','ATK'],['魔攻','MAG'],['防禦','DEF'],['魔防','MRES']].filter(([,k])=>q.a[k]!=null&&q.b[k]!=null&&q.b[k]!==q.a[k]).map(([n,k])=>`<tr><td>${n}</td><td class="o">${q.a[k]}</td><td>→</td><td class="n">${q.b[k]}</td><td class="d">+${q.b[k]-q.a[k]}</td></tr>`).join('');
  const d=document.createElement('div');d.id='lvup32';d.innerHTML=`<div class="bx"><div class="ray"></div><h2>LEVEL UP</h2><div class="lv">Lv.${q.l0} → <b>Lv.${q.l1}</b></div>${rows?`<table>${rows}</table>`:''}<div class="pt">屬性點 +${q.pts}${q.sp?'　技能點 +'+q.sp:''}${q.tal?'　天賦點 +'+q.tal:''}</div><div class="tap">點一下關閉</div></div>`;
  d.onclick=()=>d.remove();document.body.appendChild(d);LV_ST32(()=>{if(d.isConnected)d.remove()},2800)}
{const _g=gainExp;gainExp=function(n){if(lvupQuiet32()||!S)return _g.apply(this,arguments);let a=null,l0=S.lv,p0=S.pts,s0=S.sp;try{a=stats()}catch(e){}
  const r=_g.apply(this,arguments);
  try{if(S.lv>l0&&a){const b=stats(),q=LVUP32.q;let tal=0;for(let L=l0+1;L<=S.lv;L++)if(L%5===0&&L<=100)tal++;
    LVUP32.q={l0:q?q.l0:l0,l1:S.lv,a:q?q.a:a,b,pts:(q?q.pts:0)+S.pts-p0,sp:(q?q.sp:0)+S.sp-s0,tal:(q?q.tal:0)+tal};LV_CT32(LVUP32.t);LVUP32.t=LV_ST32(lvupShow32,450)}}catch(e){}return r}}
/* 3.2.3 屬性分配預覽：每個屬性旁邊顯示「再加 1 點會多多少」（暫時加 1 算完立刻還原，不存檔） */
const APV32={ATK:['物攻',0],PEN:['物穿',1],HP:['HP',0],DEF:['物防',0],MRES:['魔抗',0],REGEN:['回血',1],MP:['MP',0],MAG:['魔攻',0],MPCUT:['省 MP',1],EVA:['迴避',1],SPD:['速度',1],CRIT:['爆擊',1],CD:['爆傷',1],DOUBLE:['連擊',1]};
(function(){try{const st=document.createElement('style');st.textContent='.apv32{display:block;font-size:11px;color:#7dffb5;margin-top:1px;letter-spacing:.02em}';document.head.appendChild(st)}catch(e){}})();
function apvPaint32(){try{if(!S||!S.attr||typeof CTAB==='undefined'||CTAB!=='attr')return;const bs=document.querySelectorAll('#app [data-a="addPt"]');if(!bs.length)return;const a=stats();
  bs.forEach(btn=>{const k=btn.dataset.v;if(!(k in S.attr))return;const row=btn.closest('.item,.row,div');if(!row||row.querySelector('.apv32'))return;let b;S.attr[k]++;try{b=stats()}finally{S.attr[k]--}
    const t=Object.keys(APV32).filter(x=>typeof b[x]==='number'&&Math.abs(b[x]-a[x])>1e-9).map(x=>`${APV32[x][0]} +${APV32[x][1]?(+(b[x]-a[x]).toFixed(2))+'%':Math.round(b[x]-a[x])}`).join('　');
    if(!t)return;const tgt=row.querySelector('small,.sub')||row.firstElementChild;if(!tgt)return;const sp=document.createElement('span');sp.className='apv32';sp.textContent='每 +1：'+t;tgt.appendChild(sp)})}catch(e){}}
{const _r=render;render=function(){const r=_r.apply(this,arguments);apvPaint32();return r}}
