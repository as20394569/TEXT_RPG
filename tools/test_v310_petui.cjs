/* 3.1.0 寵物對戰畫面。用法：node tools/test_v310_petui.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('p','swordsman','m','pui1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=30;
for(const id of PETS36.slice(0,4).map(p=>p.id))S.pets36=Object.assign(S.pets36||{},{[id]:{x:3000}});S.pt37=PETS36.slice(0,3).map(p=>p.id);
openM('pet37');ACT.pb37Go('tw');ok(S.pb37&&PTAB37==='battle','tower battle starts');drawModal();let h=document.getElementById('modal').innerHTML;
ok(h.includes('pbsp37')&&h.includes('area_')&&h.includes('第 1 回合'),'arena with background and sprites');ok(!/<div class="row"><div class="grow">/.test(h.split('選擇招式')[0]),'old plain header replaced');
ok(h.includes('data-a="pb37Mv"'),'move buttons kept');const k=S.pb37.a[S.pb37.ai].k[0];ACT.pb37Mv(String(k));drawModal();h=document.getElementById('modal').innerHTML;
ok(PBFX37&&PBFX37.L.length>0,'turn effects captured');ok(/pbp37/.test(h)&&/→|使用/.test(h),'damage pop / turn summary shown');
let g=0;while(S.pb37&&!S.pb37.end&&g++<80){const me=S.pb37.a[S.pb37.ai];const kk=me.k.find(x=>pbCan37(me,PSK37[x]));ACT.pb37Mv(kk!=null?String(kk):'_')}drawModal();ok(S.pb37.end&&document.getElementById('modal').innerHTML.includes('pb37Quit'),'battle finishes, end screen ok');
return {passed:checks.length}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
