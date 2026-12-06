/* ====== 3.1.0 寵物對戰畫面：競技場背景、雙方大圖、血條、受擊震動、飄字傷害、屬性相剋標示 ======
   只改畫面，不改戰鬥數值。PBFX37 是畫面用的暫存（不寫進存檔）。 */
let PBFX37=null;
{const _mv=ACT.pb37Mv;ACT.pb37Mv=function(){const B0=S.pb37,first=B0&&B0.log&&B0.log[0],r=_mv.apply(this,arguments);try{const B=S.pb37;if(B&&B.log){const k=B.log.indexOf(first);PBFX37={t:B.turn,L:(k<0?B.log:B.log.slice(0,k)).slice()}}}catch(e){}return r}}
const PBBG37=['area_plain','area_forest','area_road','area_mine','area_snow','area_oldcastle','area_castle','area_archive','area_dragon','area_rift'];
function pbFx37(name,lines){let dmg=0,heal=0,hit=0;for(const t of lines||[]){if(t.startsWith(name+' 使用')){const h=t.match(/回復 (\d+)/);if(h)heal+=+h[1]}
  const m=t.match(/^(.+?) 使用「[^」]*」造成 (\d+) 傷害/);if(m&&m[1]!==name){/* 別人打我：交給呼叫端判斷 */}
  const p=t.match(new RegExp('^'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+' 受到毒傷 (\\d+)'));if(p){dmg+=+p[1];hit=1}}return {dmg,heal,hit}}
function pbHurt37(attacker,lines){let d=0;for(const t of lines||[]){const m=t.match(/^(.+?) 使用「[^」]*」造成 (\d+) 傷害/);if(m&&m[1]===attacker)d+=+m[2]}return d}
{const _pv=pvBattle37;pvBattle37=function(){const h=_pv.apply(this,arguments);try{const B=S.pb37;if(!B)return h;const me=B.a[B.ai],tg=B.b[B.bi],fx=PBFX37&&PBFX37.t===B.turn?PBFX37.L:null;
  const koT=fx&&fx.some(t=>t.startsWith('對手換上')),koM=fx&&fx.some(t=>/^換上 /.test(t)&&!t.startsWith('換上 '+me.n+'X')),toTg=fx&&!koT?pbHurt37(me.n,fx):0,toMe=fx&&!koM?pbHurt37(tg.n,fx):0,fT=pbFx37(tg.n,fx),fM=pbFx37(me.n,fx);
  const col=u=>{const p=u.hp/u.mx;return p>.5?'#5ad16a':p>.2?'#f0c040':'#ff5a4a'};
  const hud=(u,side)=>`<div style="background:rgba(10,14,24,.82);border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:5px 8px;min-width:140px;${side}">
    <div style="display:flex;justify-content:space-between;gap:6px"><b style="font-size:13px">${u.sh?'✨':''}${esc(u.n)}</b><small>Lv.${u.L}</small></div>
    <small class="sub">${PRN37[u.race]}</small><div style="height:8px;border-radius:4px;background:#333;overflow:hidden;margin-top:2px"><div style="height:100%;width:${Math.round(u.hp/u.mx*100)}%;background:${col(u)};transition:width .4s"></div></div>
    <small>${u.hp}／${u.mx}${u.shd?` 🛡${u.shd}`:''}${u.ps?' ☠':''}${u.st?' 💫':''}${u.wk?' ↓':''}${u.bf?' ↑':''}</small></div>`;
  const pop=(n,c)=>n?`<div style="position:absolute;left:50%;top:10%;transform:translateX(-50%);font-weight:900;font-size:24px;color:${c};text-shadow:0 2px 0 #000,0 0 6px #000;animation:pbp37 1.1s ease-out forwards;pointer-events:none">${n}</div>`:'';
  const dots=L=>L.map(u=>`<span style="display:inline-block;width:9px;height:9px;border-radius:50%;margin:0 1px;background:${u.hp>0?'#f0c060':'#444'}"></span>`).join('');
  const bg=PBBG37[((B.f||1)-1)%PBBG37.length];
  const adv=pAdv37(me.race,tg.race);
  const arena=`<style>@keyframes pbp37{0%{opacity:0;transform:translate(-50%,10px) scale(.7)}20%{opacity:1;transform:translate(-50%,0) scale(1.15)}100%{opacity:0;transform:translate(-50%,-34px) scale(1)}}
    @keyframes pbs37{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(8px)}60%{transform:translateX(-5px)}80%{transform:translateX(5px)}}
    @keyframes pbi37{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
    .pbsp37 img,.pbsp37 .art{width:100%!important;height:100%!important;object-fit:contain}</style>
   <div class="gsec" style="display:block;padding:0;overflow:hidden;flex:none">
   <div style="position:relative;height:250px;min-height:250px;flex:none;background:#1b2433 url('art/${bg}.webp') center/cover">
    <div style="position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.15),rgba(0,0,0,.45))"></div>
    <div style="position:absolute;left:8px;top:6px;right:8px;display:flex;justify-content:space-between;align-items:center;color:#fff"><small><b>${B.kind==='tw'?`訓練家塔 ${B.f}F`:'練習賽'}</b>・${esc(B.who)}</small><small>第 ${B.turn} 回合</small></div>
    <div style="position:absolute;right:16px;top:34px;width:120px;height:120px">
      <div style="position:absolute;left:10%;bottom:-6px;width:80%;height:18px;border-radius:50%;background:rgba(0,0,0,.45)"></div>
      <div class="pbsp37" style="position:relative;width:100%;height:100%;${tg.hp<=0?'filter:grayscale(1);opacity:.4;':''}animation:${toTg||fT.hit?'pbs37 .45s':'pbi37 2.2s infinite'}">${art('mob_'+tg.id,tg.n,'r11','mini')}</div>
      ${pop(koT?'KO!':toTg?'-'+toTg:fT.dmg?'-'+fT.dmg:'',koT?'#ffd84a':'#ff6a5a')}${pop(fT.heal?'+'+fT.heal:'','#6af08a')}</div>
    <div style="position:absolute;left:10px;top:40px">${hud(tg,'')}<div style="margin-top:3px">${dots(B.b)}</div></div>
    <div style="position:absolute;left:18px;bottom:10px;width:130px;height:130px">
      <div style="position:absolute;left:10%;bottom:-4px;width:80%;height:20px;border-radius:50%;background:rgba(0,0,0,.5)"></div>
      <div class="pbsp37" style="position:relative;width:100%;height:100%;transform:scaleX(-1)"><div style="width:100%;height:100%;${me.hp<=0?'filter:grayscale(1);opacity:.4;':''}animation:${toMe||fM.hit?'pbs37 .45s':'pbi37 2s infinite'}${me.sh?';filter:drop-shadow(0 0 8px gold)':''}">${art('mob_'+me.id,me.n,'r11','mini')}</div></div>
      ${pop(koM?'GO!':toMe?'-'+toMe:fM.dmg?'-'+fM.dmg:'',koM?'#7ad0ff':'#ff6a5a')}${pop(fM.heal?'+'+fM.heal:'','#6af08a')}</div>
    <div style="position:absolute;right:10px;bottom:14px;text-align:right">${hud(me,'')}<div style="margin-top:3px">${dots(B.a)}</div></div>
    <div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:3px 10px;border-radius:12px;font-size:12px;font-weight:bold;color:#fff;background:${adv>1?'rgba(60,170,80,.85)':adv<1?'rgba(200,70,60,.85)':'rgba(60,60,80,.7)'}">${adv>1?'相剋有利 ×1.5':adv<1?'相剋不利 ×0.7':'無相剋'}</div>
   </div>${fx&&fx.length?`<div style="padding:6px 10px;background:rgba(0,0,0,.35)"><small>${fx.slice().reverse().map(esc).join('　→　')}</small></div>`:''}</div>`;
  return h.replace(/^<div class="gsec"><b>[\s\S]*?<\/div><\/div><\/div>/,arena)}catch(e){return h}}}
