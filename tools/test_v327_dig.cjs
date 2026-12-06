/* 3.2.7 挖寶畫面：大格子、剛挖的格子、石碑那一列發光。用法：node tools/test_v327_dig.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('d','swordsman','m','dg1',Date.parse('2026-12-04T04:00:00Z'));AUTH.on=false;STORY=null;RUN=null;B=null;S.items.MAP37=5;openM('dig37');ACT.digStart37('0');const D=S.dig37;
const e=[...Array(25).keys()].find(i=>i!==D.t&&!D.tr.includes(i)&&i!==D.rn);ACT.dig37(String(e));ok(D.li===e,'last dug cell recorded');
let b=MV.dig37().b;ok(b.includes('class="dg32"')&&b.includes('c d new'),'new board with the fresh cell animated');ok(!b.includes('⛏️'),'no pickaxe emoji clutter');
D.rnT='石碑：寶藏在第 2 列（橫排）';b=MV.dig37().b;ok((b.match(/class="c[^"]* hl"/g)||[]).length>=4,'rune row glows');
const n0=(b.match(/data-a="dig37"/g)||[]).length;ok(n0===25-1-(Object.keys(D.dug).filter(k=>D.dug[k]!=null).length-1),'one button per undug cell');
return checks})()`);console.log(JSON.stringify({passed:r.length,checks:r}));process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)});
