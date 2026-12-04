/* 3.0.4 新手流程修正：地區卡、共鬥面板位置、世界首領公告、遠程後期 HP。用法：node tools/test_v304_ux.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('u','mage','m','ux1',Date.parse('2026-12-05T04:00:00Z'));STORY=null;
const h=vAreas();ok(h.includes('📍晨風村外')&&!h.includes('<span class="chip">野兔</span>'),'area card lists the 3.0 zones, not old monsters');
const iA=h.indexOf('微風草原'),iC=h.indexOf('兩人共鬥');ok(iC<0||iC>iA,'co-op panel is below the area list when there is no room');
TAB='adv';startRun(0);STORY=null;const w=wbNow36(Date.now()),wr=w.open?w.r:(w.r+1)%10;const m=mapHtml6();ok(areaOpen6(wr)?true:!m.includes('wbline'),'world boss line hidden when its region is locked');RUN=null;
S.lv=40;EFC=null;const a=stats().HP;S.lv=41;EFC=null;const b=stats().HP;ok(b>a*1.1,'mage max HP jumps at Lv41 ('+a+'→'+b+')');
ok(week36()===abW()+1,'weekly challenge uses the same week as the vows');ok(ch36Panel().includes('不會疊加')||!ch36Panel(),'weekly challenge explains it is separate from the vows');MODAL={k:'guild'};ok(MV.guild().b.includes('只在<b>野外</b>'),'vow panel explains field only');MODAL=null;
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
