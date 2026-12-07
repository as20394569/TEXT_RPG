/* ============================================================================
   online9.js：線上第一階段（世界聊天、好友、私訊、玩家公會、長輪詢）
   - 伺服器網址沿用 rank.json（免費 Cloudflare 通道）；開發時可用 localStorage 'ao_api' 覆寫
   - 伺服器離線或功能關閉時只顯示提示，不影響單機遊玩與存檔；這些功能不產生任何資產
   - 競爭排行榜：伺服器功能開關 rank 關閉時暫停上榜（可信結算完成前）
   ============================================================================ */
const ONL={cfg:null,flags:null,st:'idle',since:0,poll:false,err:0,world:[],guild:[],dm:{},dmUnread:{},fr:null,gd:null,gl:null,tab:'world',dmWith:null,unread:0,last:0,sess:null};
const ONLK='ao_api';
async function onlBase(){try{const o=localStorage.getItem(ONLK);if(o)return o.replace(/\/$/,'')}catch(e){}return await rankUrl()}
const onlRid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const onlSleep=ms=>new Promise(r=>{const t=setTimeout(()=>{ONL.wake=null;r()},ms);ONL.wake=()=>{clearTimeout(t);ONL.wake=null;r()}});
const onlOn=k=>!!(ONL.flags&&ONL.flags[k]);
async function onlFetch(path,body,ms){const u=await onlBase();if(!u)throw new Error('offline');const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),ms||10000);
  try{const r=await fetch(u+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:ctl.signal}:{cache:'no-store',signal:ctl.signal});let j={};try{j=await r.json()}catch(e){}return {s:r.status,j}}finally{clearTimeout(t)}}
async function onlCfg(force){if(ONL.cfg&&!force&&Date.now()-ONL.cfg.at<120e3)return ONL.cfg;
  try{const r=await onlFetch('/api/config',null,6000);if(r.s===200&&r.j.ok){ONL.cfg={at:Date.now(),time:r.j.time,day:r.j.day,ver:r.j.ver,fee:r.j.fee,gv:r.j.gv,market:r.j.market};ONL.flags=r.j.flags;if(ONL.st==='offline'||ONL.st==='idle')ONL.st='ok'}else{ONL.flags=null;ONL.cfg={at:Date.now(),legacy:1}}}
  catch(e){ONL.st='offline';ONL.flags=null}return ONL.cfg}
/* 需要登入的線上 API：自動帶帳號、token、冪等鍵 */
async function onlApi(path,body,mut){if(!ACC||!ACC.tk)return {s:401,j:{error:'login required'}};const b=Object.assign({name:ACC.n,token:ACC.tk},body||{});if(mut&&!b.rid)b.rid=onlRid();   /* 呼叫端自帶 rid（交易所重試沿用同一個冪等鍵）時不覆蓋 */
  try{const r=await onlFetch('/api/'+path,b,12000);if(r.s===403&&r.j.error==='login required')ONL.st='auth';return r}catch(e){ONL.st='offline';return {s:0,j:{error:'offline'}}}}
const ONLERR={offline:'伺服器離線，稍後再試','login required':'請先登入雲端帳號','feature off':'這個功能目前關閉','too fast':'太快了，稍等一下',blocked:'已封鎖或被封鎖','not friends':'只能私訊好友',
  'friend limit':'好友已達上限','already friends':'已經是好友','no such player':'找不到這個玩家代碼','need lv20':'需要 Lv.20（以線上角色為準）','not enough gold':'金幣不足','no character':'需要線上角色','name taken':'公會名稱已被使用','already in guild':'已經在公會裡',
  'guild full':'公會人數已滿','no permission':'沒有權限','transfer leadership first':'請先轉讓會長','members remain':'還有其他成員，請先轉讓會長或請成員離開','rid reused':'請求重複，請重新操作','too many connections':'連線過多，稍後再試','bad name':'名稱格式不正確（2～12 字）',self:'不能對自己操作',empty:'請輸入內容','not owned':'尚未持有這個外觀','bad cosmetic':'外觀不存在'};
const onlMsg=j=>ONLERR[(j&&j.error)||'']||((j&&j.error)?'失敗：'+j.error:'失敗');
/* ---------- 長輪詢 ---------- */
async function onlLoop(){if(ONL.poll)return;ONL.poll=true;
  while(ONL.poll){if(!ACC||!ACC.tk||!S){ONL.poll=false;break}
    await onlCfg();if(!onlOn('poll')){await onlSleep(ONL.st==='offline'?30000:60000);continue}
    try{const init=!ONL.inited;const r=await onlFetch('/api/poll',{name:ACC.n,token:ACC.tk,since:ONL.since,init:init?1:0,wait:document.hidden?20:25},40000);
      if(r.s===200){ONL.err=0;if(ONL.st!=='ok'){ONL.st='ok';onlRedraw()}if(init){ONL.inited=1;ONL.world=r.j.world||[];onlLoadFr()}onlEvents(r.j.events||[]);ONL.since=r.j.since||ONL.since;if(r.j.time)ONL.last=r.j.time}
      else if(r.s===403){ONL.st=r.j.error==='login required'?'auth':'off';onlRedraw();await onlSleep(60000)}
      else throw new Error('http '+r.s)}
    catch(e){ONL.err++;if(ONL.st!=='offline'){ONL.st='offline';onlRedraw()}await onlSleep(Math.min(60000,3000*Math.pow(2,Math.min(4,ONL.err))))}}}
function onlStop(){ONL.poll=false;ONL.since=0;ONL.inited=0}
function onlEvents(ev){let ch=0;
  for(const e of ev){const p=e.p||{};
    if(e.kind==='chat'){const m={mid:p.mid,from:p.from,text:p.text,ts:e.ts};if(p.ch==='guild'){ONL.guild.push(m);ONL.guild=ONL.guild.slice(-100)}else{ONL.world.push(m);ONL.world=ONL.world.slice(-100)}ch=1}
    else if(e.kind==='dm'){const other=p.from&&ACC&&p.to&&p.from.tag===onlMe()?p.to:p.from;if(!other)continue;const L=ONL.dm[other.tag]=ONL.dm[other.tag]||[];L.push({mid:p.mid,from:p.from.tag,text:p.text,ts:e.ts});
      if(p.from.tag!==onlMe()&&!(MODAL&&MODAL.k==='online'&&ONL.tab==='dm'&&ONL.dmWith===other.tag)){ONL.dmUnread[other.tag]=(ONL.dmUnread[other.tag]||0)+1;ONL.unread++;toast(`💌 ${p.from.name}：${String(p.text).slice(0,20)}`)}ch=1}
    else if(e.kind==='coop'){try{COOPR6=null}catch(x){}toast(`⚔ ${p.from&&p.from.name||'好友'} 邀請你一起打共鬥首領（到冒險頁接受）`);ch=1}
    else if(e.kind==='friend_req'){ONL.fr=null;ONL.unread++;toast(`👋 ${p.from.name} 想加你為好友`);ch=1}
    else if(e.kind==='friend_ok'||e.kind==='friend_rm'){ONL.fr=null;if(e.kind==='friend_ok')toast(`🤝 ${p.from.name} 接受了好友申請`);ch=1}
    else if(e.kind==='mail'){if(typeof MK!=='undefined')MK.mail=null;toast('📮 信箱有新的項目');ch=1}
    else if(e.kind==='market'){if(typeof MKT!=='undefined'){MKT.pend=null;MKT.badge=null;MKT.badgeAt=-1e9}toast(p.kind==='sold'?`💰 交易所：${String(p.n||'商品').slice(0,16)} 已售出，${p.gold||0} G 在「待領取」`:'📮 交易所有新的待領取項目');ch=1}
    else if(/^g_/.test(e.kind)){ONL.gd=null;if(e.kind==='g_join')toast('🏰 你已加入公會');if(e.kind==='g_kick')toast('你已被移出公會');if(e.kind==='g_disband')toast('公會已解散');ch=1}}
  if(ch)onlRedraw()}
const onlMe=()=>ONL.fr&&ONL.fr.me?ONL.fr.me.tag:(ONL.me||'');
function onlRedraw(){try{if(MODAL&&MODAL.k==='online'){const el=document.querySelector('#onlLog');const keep=el?el.scrollHeight-el.scrollTop-el.clientHeight<40:true;const inp=document.querySelector('#onlIn'),v=inp?inp.value:'',f=document.activeElement===inp;drawModal();
    const ni=document.querySelector('#onlIn');if(ni){ni.value=v;if(f)ni.focus()}const nl=document.querySelector('#onlLog');if(nl&&keep)nl.scrollTop=nl.scrollHeight}else if(TAB==='town'&&!B)render()}catch(e){}}
/* 登入狀態變化時啟停輪詢 */
setInterval(()=>{if(ACC&&ACC.tk&&S&&!ONL.poll)onlLoop();if((!ACC||!ACC.tk)&&ONL.poll)onlStop()},3000);
/* ---------- 介面 ---------- */
const onlName=f=>`${esc(f&&f.name||'?')}<small class="sub">#${esc(f&&f.tag||'')}</small>${f&&f.ttl&&typeof ttlTag==='function'?ttlTag(f.ttl):''}`;
const onlTime=ts=>{const d=new Date(ts);return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`};
function onlState(){if(!ACC||!ACC.tk)return `<div class="gsec"><b>尚未登入</b><span class="sub">線上功能需要雲端帳號。到「設定 → 雲端帳號」註冊或登入後再回來。</span><button class="btn" data-a="openM" data-v="settings">前往設定</button></div>`;
  if(ONL.st==='offline')return `<div class="gsec"><b style="color:#e8794a">伺服器離線</b><span class="sub">目前連不上線上伺服器。單機遊戲與存檔不受影響，恢復連線後會自動重連。</span><button class="btn sm" data-a="onlRetry">重新連線</button></div>`;
  if(ONL.st==='auth')return `<div class="gsec"><b>登入已過期</b><span class="sub">請到「設定 → 雲端帳號」重新登入。</span></div>`;
  if(ONL.cfg&&ONL.cfg.legacy)return `<div class="gsec"><b>伺服器尚未支援線上功能</b><span class="sub">伺服器更新後即可使用。</span></div>`;return ''}
MV.online=function(){const st=onlState(),T=[['world','世界'],['dm','私訊'+(ONL.unread?`（${ONL.unread}）`:'')],['friends','好友'],['guild','公會'],['mail','信箱'],['acct','帳號']].filter(([k])=>k==='acct'||onlOn({world:'chat',dm:'dm',friends:'friends',guild:'guild',mail:'auth'}[k]));
  if(!T.some(t=>t[0]===ONL.tab))ONL.tab=T[0]?T[0][0]:'acct';
  let b=`<div class="npcnav">${T.map(([k,n])=>`<button class="${ONL.tab===k?'on':''}" data-a="onlTab" data-v="${k}">${n}</button>`).join('')}</div>`;
  if(st)return {t:'線上',b:b+st};
  if(ONL.tab==='world'||ONL.tab==='guildchat')b+=onlChatBox(ONL.world,'world');
  else if(ONL.tab==='dm')b+=onlDmView();
  else if(ONL.tab==='friends')b+=onlFriendView();
  else if(ONL.tab==='guild')b+=onlGuildView();
  else if(ONL.tab==='mail')b+=(typeof mailView==='function'?mailView():'');
  else b+=onlAcctView();
  return {t:'線上',b}};
function onlChatBox(L,ch){const me=onlMe();return `<div id="onlLog" class="onlLog">${L.map(m=>`<div class="onlm ${m.from&&m.from.tag===me?'me':''}"><span class="sub">${onlTime(m.ts||Date.now())}</span> <b>${onlName(m.from)}</b>　${esc(m.text)}${m.from&&m.from.tag!==me&&m.mid?` <button class="lnk" data-a="onlReport" data-v="${m.mid}">檢舉</button>`:''}</div>`).join('')||'<p class="empty">還沒有訊息</p>'}</div>
  <div class="row"><input id="onlIn" class="grow" maxlength="200" placeholder="${ch==='guild'?'公會頻道':'世界頻道'}（200 字內）"><button class="btn pri" data-a="onlSend" data-v="${ch}">送出</button></div><p class="sub">請友善發言。訊息會保留在伺服器，可檢舉不當內容。</p>`}
function onlDmView(){const F=(ONL.fr&&ONL.fr.friends)||[];if(!ONL.fr)onlLoadFr();
  if(ONL.dmWith){const f=F.find(x=>x.tag===ONL.dmWith)||{tag:ONL.dmWith,name:ONL.dmWith};ONL.unread=Math.max(0,ONL.unread-(ONL.dmUnread[f.tag]||0));ONL.dmUnread[f.tag]=0;const me=onlMe();
    return `<button class="btn sm" data-a="onlDm" data-v="">← 返回</button><h3>${onlName(f)}</h3><div id="onlLog" class="onlLog">${(ONL.dm[f.tag]||[]).map(m=>`<div class="onlm ${m.from===me?'me':''}"><span class="sub">${onlTime(m.ts)}</span> ${esc(m.text)}</div>`).join('')||'<p class="empty">還沒有訊息</p>'}</div>
      <div class="row"><input id="onlIn" class="grow" maxlength="200" placeholder="私訊（200 字內）"><button class="btn pri" data-a="onlSend" data-v="dm">送出</button></div>`}
  return `<div class="list">${F.map(f=>`<button class="item" data-a="onlDm" data-v="${esc(f.tag)}"><span class="grow"><b>${onlName(f)}</b><span class="sub">Lv.${f.lv}</span></span>${ONL.dmUnread[f.tag]?`<span class="tag new">${ONL.dmUnread[f.tag]}</span>`:''}</button>`).join('')||'<p class="empty">只能私訊好友。先到「好友」加好友吧。</p>'}</div>`}
function onlFriendView(){if(!ONL.fr){onlLoadFr();return '<p class="sub">讀取中…</p>'}const R=ONL.fr;
  const row=(f,btns)=>`<div class="item">${typeof frmAv==='function'?frmAv(f.frm,f.hk,f.name):''}<span class="grow"><b>${onlName(f)}</b><span class="sub">Lv.${f.lv}${f.frm&&typeof FRM32!=='undefined'&&FRM32[f.frm]?'・✦ '+FRM32[f.frm].n:''}</span></span>${btns}</div>`;
  const b=(a,v,t,cls)=>`<button class="btn sm ${cls||''}" data-a="${a}" data-v="${esc(v)}">${t}</button>`;
  return `<div class="gsec"><b>我的玩家代碼：${esc(R.me.name)}#${esc(R.me.tag)}</b><span class="sub">把代碼給朋友，對方輸入後就能加你為好友。好友上限 100 人。</span>
    <div class="row"><input id="onlFr" class="grow" maxlength="24" placeholder="輸入對方代碼（例如 ABCDE）"><button class="btn pri" data-a="onlFrAdd">申請</button></div></div>
    ${R.in.length?`<h3>收到的申請</h3><div class="list">${R.in.map(f=>row(f,b('onlFr8','accept|'+f.tag,'接受','pri')+b('onlFr8','decline|'+f.tag,'拒絕'))).join('')}</div>`:''}
    <h3>好友（${R.friends.length}）</h3><div class="list">${R.friends.map(f=>row(f,b('onlDm',f.tag,'私訊')+b('onlFr8','remove|'+f.tag,'刪除')+b('onlFr8','block|'+f.tag,'封鎖'))).join('')||'<p class="empty">還沒有好友</p>'}</div>
    ${R.out.length?`<h3>送出的申請</h3><div class="list">${R.out.map(f=>row(f,b('onlFr8','remove|'+f.tag,'取消'))).join('')}</div>`:''}
    ${R.blocked.length?`<h3>封鎖名單</h3><div class="list">${R.blocked.map(f=>row(f,b('onlFr8','unblock|'+f.tag,'解除封鎖'))).join('')}</div>`:''}`}
function onlGuildView(){if(ONL.gd===null){onlLoadGd();return '<p class="sub">讀取中…</p>'}const G=ONL.gd.guild,me=onlMe();
  if(!G){if(!ONL.gl)onlLoadGl();return `<div class="gsec"><b>建立公會</b><span class="sub">Lv.20 以上可建立（以雲端存檔等級為準），上限 30 人。線上角色建立需要 ${ONL.cfg&&ONL.cfg.fee?ONL.cfg.fee.guild:3000} G（伺服器扣款）。</span>
      <div class="row"><input id="onlGn" class="grow" maxlength="12" placeholder="公會名稱（2～12 字）"><button class="btn pri" data-a="onlGCreate">建立</button></div></div>
      <h3>公會列表</h3><div class="list">${(ONL.gl||[]).map(g=>`<div class="item"><span class="grow"><b>${esc(g.name)}</b><span class="sub">${g.n}/${g.max} 人</span></span>${(ONL.gd.apps||[]).includes(g.id)?`<button class="btn sm" data-a="onlG" data-v="cancel|${g.id}">取消申請</button>`:`<button class="btn sm pri" data-a="onlG" data-v="apply|${g.id}">申請加入</button>`}</div>`).join('')||'<p class="empty">還沒有公會</p>'}</div>`}
  const my=G.members.find(m=>m.tag===me)||{},ld=my.role==='leader',of=ld||my.role==='officer',RN={leader:'會長',officer:'幹部',member:'成員'};
  const btn=(a,v,t)=>`<button class="btn sm" data-a="onlG" data-v="${a}|${esc(v)}">${t}</button>`;
  return `<div class="gsec"><b>🏰 ${esc(G.name)}　<small class="sub">${G.members.length}/${G.max} 人</small></b><span class="sub">${esc(G.notice||'（沒有公告）')}</span>${of?`<div class="row"><input id="onlGNote" class="grow" maxlength="120" placeholder="修改公告"><button class="btn sm" data-a="onlGNote">更新</button></div>`:''}</div>
    ${onlChatBox(ONL.guild,'guild')}
    ${of&&G.apps&&G.apps.length?`<h3>入會申請</h3><div class="list">${G.apps.map(a=>`<div class="item"><span class="grow"><b>${onlName(a)}</b><span class="sub">Lv.${a.lv}</span></span>${btn('approve',a.tag,'核准')}${btn('reject',a.tag,'拒絕')}</div>`).join('')}</div>`:''}
    <h3>成員</h3><div class="list">${G.members.map(m=>`<div class="item"><span class="grow"><b>${onlName(m)}</b><span class="sub">${RN[m.role]}・Lv.${m.lv}</span></span>${m.tag!==me&&ld?(m.role==='member'?btn('promote',m.tag,'升幹部'):m.role==='officer'?btn('demote',m.tag,'降成員'):'')+btn('transfer',m.tag,'轉讓會長'):''}${m.tag!==me&&(ld||(of&&m.role==='member'))?btn('kick',m.tag,'移出'):''}</div>`).join('')}</div>
    <div class="row">${ld?`<button class="btn" data-a="onlG" data-v="disband|">解散公會</button>`:''}<button class="btn" data-a="onlG" data-v="leave|">離開公會</button></div>`}
function onlAcctView(){if(!ONL.sess){onlLoadSess();return '<p class="sub">讀取中…</p>'}
  return `<div class="gsec"><b>登入中的裝置</b><span class="sub">登入有效 30 天。不認得的裝置請撤銷。</span>${ONL.sess.map(s=>`<div class="row"><span class="grow">${esc(s.dev||'未命名裝置')}${s.current?'（這台）':''}<small class="sub">　最後使用 ${new Date(s.last).toLocaleString()}</small></span>${s.current?'':`<button class="btn sm" data-a="onlRevoke" data-v="${esc(s.id)}">撤銷</button>`}</div>`).join('')}
    <button class="btn" data-a="onlRevoke" data-v="*">登出其他所有裝置</button></div><p class="sub">伺服器時間：${ONL.cfg&&ONL.cfg.day||'—'}</p>`}
async function onlLoadFr(){if(ONL._lf)return;ONL._lf=1;const r=await onlApi('friend/list');ONL._lf=0;if(r.s===200){ONL.fr=r.j;ONL.me=r.j.me.tag}onlRedraw()}
async function onlLoadGd(){if(ONL._lg)return;ONL._lg=1;const r=await onlApi('guild/info');ONL._lg=0;ONL.gd=r.s===200?r.j:{guild:null,apps:[]};if(ONL.gd.guild&&!ONL.guild.length){}onlRedraw()}
async function onlLoadGl(){const r=await onlApi('guild/list',{q:''});ONL.gl=r.s===200?r.j.guilds:[];onlRedraw()}
async function onlLoadSess(){const r=await fetch((await onlBase())+'/api/acc/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:ACC.n,token:ACC.tk})}).then(x=>x.json()).catch(()=>null);ONL.sess=r&&r.sessions||[];onlRedraw()}
Object.assign(ACT,{
  onlTab(v){ONL.tab=v;if(v==='mail'&&typeof MK!=='undefined')MK.mail=null;if(v==='friends')ONL.fr=null;if(v==='guild'){ONL.gd=null;ONL.gl=null}if(v==='acct')ONL.sess=null;drawModal();const l=document.querySelector('#onlLog');if(l)l.scrollTop=l.scrollHeight},
  async onlRetry(){ONL.st='idle';ONL.err=0;await onlCfg(true);if(ONL.wake)ONL.wake();if(!ONL.poll)onlLoop();drawModal()},
  async onlSend(ch){const i=document.querySelector('#onlIn');const text=(i&&i.value||'').trim();if(!text)return;let r;
    if(ch==='dm')r=await onlApi('dm/send',{target:ONL.dmWith,text},1);else r=await onlApi('chat/send',{ch,text},1);
    if(r.s===200){i.value=''}else toast(onlMsg(r.j))},
  onlDm(v){ONL.tab='dm';ONL.dmWith=v||null;if(v&&!ONL.dm[v])onlApi('dm/history',{target:v}).then(r=>{if(r.s===200){ONL.dm[v]=r.j.msgs.map(m=>({mid:m.mid,from:m.from===r.j.with.id?v:onlMe(),text:m.text,ts:m.ts}));onlRedraw()}});drawModal()},
  async onlFrAdd(){const i=document.querySelector('#onlFr');const t=(i&&i.value||'').trim();if(!t)return;const r=await onlApi('friend/request',{target:t},1);toast(r.s===200?(r.j.state==='ok'?'已成為好友':'已送出申請'):onlMsg(r.j));ONL.fr=null;drawModal()},
  async onlFr8(v){const [a,t]=String(v).split('|');if((a==='remove'||a==='block')&&!confirmTap('fr'+v))return;const r=await onlApi('friend/'+a,{target:t},1);if(r.s!==200)toast(onlMsg(r.j));ONL.fr=null;drawModal()},
  async onlReport(mid){if(!confirmTap('rep'+mid))return;const r=await onlApi('report',{mid:+mid,reason:'player report'},1);toast(r.s===200?'已檢舉，謝謝回報':onlMsg(r.j))},
  async onlGCreate(){const i=document.querySelector('#onlGn');const gn=(i&&i.value||'').trim();const r=(typeof AUTH!=='undefined'&&AUTH.on)?await authMutate('guild/create',{gname:gn}):await onlApi('guild/create',{gname:gn},1);toast(r.s===200?'公會建立完成':onlMsg(r.j));ONL.gd=null;drawModal()},
  async onlG(v){const [a,x]=String(v).split('|');if(['kick','transfer','disband','leave'].includes(a)&&!confirmTap('g'+v))return;const body=a==='apply'||a==='cancel'?{gid:+x}:{target:x};
    const r=await onlApi('guild/'+a,body,1);if(r.s!==200)toast(onlMsg(r.j));else if(a==='apply')toast('已送出申請');ONL.gd=null;ONL.gl=null;if(['leave','disband'].includes(a))ONL.guild=[];drawModal()},
  async onlGNote(){const i=document.querySelector('#onlGNote');const r=await onlApi('guild/notice',{text:(i&&i.value||'').trim()},1);if(r.s!==200)toast(onlMsg(r.j));ONL.gd=null;drawModal()},
  async onlRevoke(v){if(!confirmTap('rv'+v))return;const b={name:ACC.n,token:ACC.tk};if(v==='*')b.others=1;else b.sid=v;await fetch((await onlBase())+'/api/acc/revoke',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).catch(()=>{});ONL.sess=null;drawModal()}
});
/* Enter 送出 */
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='onlIn'&&MODAL&&MODAL.k==='online'){e.preventDefault();const b=document.querySelector('[data-a="onlSend"]');if(b)b.click()}});
/* 樣式 */
(function(){const st=document.createElement('style');st.textContent=`.onlLog{max-height:46vh;overflow-y:auto;border:1px solid var(--line);border-radius:10px;padding:6px 8px;margin:6px 0;background:rgba(0,0,0,.15);word-break:break-word}.onlm{padding:3px 0;font-size:14px;line-height:1.45}.onlm.me b{color:var(--gold,#d9ae4c)}.onlm small.sub{margin-left:1px}button.lnk{background:none;border:0;color:var(--sub,#999);font-size:11px;padding:0 2px;text-decoration:underline}.qrow .onlb{position:relative}.qrow .onlb i{position:absolute;top:-4px;right:-2px;background:#e8794a;color:#fff;border-radius:9px;font-size:10px;padding:0 5px;font-style:normal}`;document.head.appendChild(st)})();
/* ---------- 入口：城鎮快捷列、瑪莎（好友、聊天）、莉雅（玩家公會） ---------- */
{const _vt=vTown;vTown=function(){let h=_vt.apply(this,arguments);try{if(ACC&&ACC.tk&&(onlOn('chat')||onlOn('friends')||onlOn('guild')||ONL.st==='offline')){h=h.replace('<button class="btn grow" data-a="openM" data-v="fb">',`<button class="btn grow onlb" data-a="onlOpen" data-v="world">線上${ONL.unread?`<i>${ONL.unread}</i>`:''}${ONL.st==='offline'?'⚠':''}</button><button class="btn grow" data-a="openM" data-v="fb">`)}}catch(e){}return h}}
ACT.onlOpen=function(v){NPCRET=null;if(v)ONL.tab=v;if(v==='friends')ONL.fr=null;if(v==='guild'){ONL.gd=null;ONL.gl=null}openM('online');onlCfg();if(ACC&&ACC.tk&&!ONL.poll)onlLoop()};
{const _go=ACT.npcGo;ACT.npcGo=function(v){if(String(v).startsWith('onl:')){const cur=MODAL&&MODAL.k;ACT.onlOpen(String(v).slice(4));NPCRET=cur;drawModal();return}return _go.apply(this,arguments)}}
{const _it=ACT.inTab;ACT.inTab=function(v){if(String(v).startsWith('onl:'))return ACT.npcGo(v);return _it.apply(this,arguments)}}
NPCTABS.inn=[['旅店',[['rest','休息'],['cook','料理'],['intel','旅人情報']]],['線上',[['onl:friends','好友・私訊'],['onl:world','世界聊天']]]];
{const _nav=NPCBODY.guild.nav;NPCBODY.guild.nav=()=>[..._nav(),['onl:guild','玩家公會']]}
{const _mo=MV.online;MV.online=function(){const o=_mo.apply(this,arguments);if(NPCRET&&NPCINFO[NPCRET])o.b+=`<button class="btn big npcback" data-a="npcRet">返回${NPCINFO[NPCRET][0]}</button>`;return o}}
/* ---------- 競爭排行榜：伺服器關閉時暫停上榜 ---------- */
{const _rs=rankSync;rankSync=async function(){await onlCfg();if(ONL.flags&&!ONL.flags.rank){RANKTOP=[];RANKERR=0;return}return _rs.apply(this,arguments)}}
{const _rk=MV.rank;MV.rank=function(){const o=_rk.apply(this,arguments);if(ONL.flags&&!ONL.flags.rank)o.b=`<div class="gsec"><b>競爭排行榜暫停中</b><span class="sub">線上可信結算機制完成前，暫停上榜與排名（只顯示自己的紀錄）。</span></div>`+o.b;return o}}
setTimeout(()=>onlCfg(),2500);
