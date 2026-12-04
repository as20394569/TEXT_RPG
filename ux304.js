/* ====== 3.0.4 新手流程走查修正 ======
   ①冒險頁地區卡：舊版魔物清單（史萊姆、野兔…）跟實際地圖上的 3.0 魔物不同，改成列出這個地區的 5 個區域。 */
{const _va=vAreas;vAreas=function(){let h=_va.apply(this,arguments);try{if(typeof rule246==='function'&&rule246()&&typeof AREA36!=='undefined')AREAS.forEach((a,i)=>{if(!a.mobs)return;
  const old=a.mobs.map(m=>`<span class="chip">${MOBS[m].n}</span>`).join('');if(!old||h.indexOf(old)<0)return;
  const z=AREA36.filter(x=>x.r===i&&x.a<5).sort((x,y)=>x.a-y.a).map(x=>`<span class="chip">📍${esc(x.n)}</span>`).join('');if(z)h=h.replace(old,z)})}catch(e){console.error(e)}return h}}
/* ②地圖上方的世界首領公告：還沒開放那個地區時不顯示（Lv.1 新手不會看到「霜雪山脈有冰龍」） */
{const _mh=mapHtml6;mapHtml6=function(){let h=_mh.apply(this,arguments);try{const w=wbNow36(Date.now());if(typeof h==='string'&&!areaOpen6(w.open?w.r:(w.r+1)%10))h=h.replace(/<p class="sub wbline">[\s\S]*?<\/p>/,'')}catch(e){}return h}}
