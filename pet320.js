/* ====== 3.2.9 寵物互動：親密度
   每隻寵物每天可以「摸摸」一次、「陪牠玩」一次。陪玩時看牠在做什麼，猜牠想玩哪個玩具（猜對親密度加更多）。
   親密度 0～100（5 顆心），寵物對戰得到的經驗 +1%／每 5 點（最多 +20%）。
   每天的狀態由日期＋寵物 id 雜湊決定（不用亂數）；只有 ACT 會改存檔。 ====== */
const PTOY37=[{k:'ball',e:'🧶',n:'毛線球'},{k:'bone',e:'🦴',n:'骨頭'},{k:'fea',e:'🪶',n:'羽毛棒'}];
/* 提示依種族寫，不提到牠沒有的身體部位 */
const PHINT37={slime:['把自己縮成一顆球彈來彈去','把你的鞋子整個包進身體裡','朝著窗外飛過的小鳥一直伸長身體'],plant:['葉子沙沙作響，在地上轉圈圈','用藤蔓纏住你的鞋子','葉子一直朝窗外飛過的小鳥擺動'],
  construct:['在地上滾來滾去，發出喀啦喀啦的聲音','一直推著你的鞋子','對著窗外飛過的小鳥閃閃發光'],elemental:['化成一團在地上滾動','繞著你的鞋子打轉','追著窗外飛過的小鳥飄過去'],
  def:['在地上滾來滾去，精力旺盛','一直拉著你的鞋子不放','盯著窗外飛過的小鳥看']};
const pHint37=(id,t)=>{let r='def';try{r=pet36(id).race}catch(e){}return (PHINT37[r]||PHINT37.def)[t]};
const pDay37=()=>typeof twDS==='function'?twDS():'';
const pWant37=id=>hs37('pw|'+pDay37()+'|'+id)%3;
const pAf37=id=>{const o=(S.pets36||{})[id];return o?Math.max(0,Math.min(100,o.af||0)):0};
ACT.petPat37=function(v){const id=String(v),o=(S.pets36||{})[id];if(!o)return;const d=pDay37();if(o.ad===d){toast('今天已經摸過了');return}o.ad=d;o.af=Math.min(100,(o.af||0)+5);toast(`${PETS36.find(p=>p.id===id).n} 開心地蹭了蹭你（親密度 +5）`);save();drawModal()};
ACT.petPlay37=function(v){const [id,k]=String(v).split('|'),o=(S.pets36||{})[id],t=PTOY37.findIndex(x=>x.k===k);if(!o||t<0)return;const d=pDay37();if(o.pd===d){toast('今天已經陪牠玩過了');return}o.pd=d;
  const ok=t===pWant37(id),g=ok?15:5;o.af=Math.min(100,(o.af||0)+g);toast(ok?`${PTOY37[t].e} 猜對了！牠玩得超開心（親密度 +${g}）`:`牠玩了一下就沒興趣了……（親密度 +${g}）`);save();drawModal()};
(function(){try{const st=document.createElement('style');st.textContent=`
.pr32{position:relative;height:130px;border-radius:12px;overflow:hidden;margin:6px 0;background:linear-gradient(#f6e3c4 0 62%,#c99a62 62%);box-shadow:inset 0 0 0 2px rgba(0,0,0,.15)}
.pr32 .prwin{position:absolute;left:10%;top:10%;width:46px;height:36px;border-radius:4px;background:linear-gradient(#bfe6ff,#e8f6ff);box-shadow:0 0 0 3px #9a6a3a}
.pr32 .prrug{position:absolute;left:50%;bottom:6px;width:150px;height:26px;margin-left:-75px;border-radius:50%;background:radial-gradient(#d65a4a,#a63b30)}
.pr32 .prpt{position:absolute;left:50%;bottom:14px;width:96px;height:96px;margin-left:-48px;animation:prB 1.8s ease-in-out infinite}
.pr32 .prpt img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 4px 3px rgba(0,0,0,.3))}
.pr32 .prbub{position:absolute;right:8%;top:10%;max-width:46%;padding:6px 8px;border-radius:12px;background:#fff;color:#333;font-size:12px;box-shadow:0 2px 4px rgba(0,0,0,.25)}
.pr32 .prht{position:absolute;left:10px;bottom:8px;font-size:14px}
.pr32.happy .prpt{animation:prH .5s ease-in-out 3}
@keyframes prB{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
@keyframes prH{0%,100%{transform:translateY(0) rotate(0)}30%{transform:translateY(-14px) rotate(-6deg)}60%{transform:translateY(-6px) rotate(5deg)}}`;document.head.appendChild(st)}catch(e){}})();
{const _pp=pvPets37;pvPets37=function(){let h=_pp.apply(this,arguments);try{const id=PSEL37,o=id&&(S.pets36||{})[id];if(!o)return h;const P=PETS36.find(p=>p.id===id),d=pDay37(),af=pAf37(id),wi=pWant37(id);
  const img=typeof ARTSET!=='undefined'&&ARTSET&&ARTSET.has('mob_'+id)?`<img src="art/mob_${id}.webp" alt=""${(o.g||{}).sh?' style="filter:hue-rotate(150deg) saturate(1.4)"':''}>`:`<div style="font-size:60px;text-align:center">🐾</div>`;
  const hearts='❤️'.repeat(Math.floor(af/20))+'🤍'.repeat(5-Math.floor(af/20)),patD=o.ad===d,plD=o.pd===d;
  const sec=`<div class="gsec"><b>互動</b><span class="sub">親密度 ${af}／100　${hearts}　<small>（寵物對戰經驗 +${Math.floor(af/5)}%）</small></span>
    <div class="pr32${patD&&plD?' happy':''}"><div class="prwin"></div><div class="prrug"></div><div class="prpt">${img}</div>${plD?'':`<div class="prbub">${esc(P?P.n:'牠')}${pHint37(id,wi)}……</div>`}<div class="prht">${patD?'💕':''}</div></div>
    <div class="row"><button class="btn grow ${patD?'':'pri'}" data-a="petPat37" data-v="${id}" ${patD?'disabled':''}>🤚 摸摸${patD?'（明天再來）':''}</button></div>
    ${plD?'<p class="sub">今天已經陪牠玩過了，明天牠會想玩別的。</p>':`<p class="sub">陪牠玩：看牠在做什麼，猜牠想玩哪個玩具。</p><div class="row">${PTOY37.map(t=>`<button class="btn grow" data-a="petPlay37" data-v="${id}|${t.k}">${t.e} ${t.n}</button>`).join('')}</div>`}</div>`;
  const i=h.indexOf('<div class="gsec"><b>技能（帶');if(i>=0)h=h.slice(0,i)+sec+h.slice(i)}catch(e){}return h}}
