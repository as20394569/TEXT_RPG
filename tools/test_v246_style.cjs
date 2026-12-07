'use strict';
/* v24.6 裝備流派資料（3.2.18 起改顯示裝備效果）：20 套裝＋8 神話各有流派；角色頁顯示目前流派；只是顯示，戰力與數值不變。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 ok((V6.STYLE||[]).length===9&&V6.STYLE.every(y=>y.id&&y.n&&y.ch&&/^#[0-9a-f]{6}$/i.test(y.col)&&y.d),'9 styles with name, badge char, color, description');
 ok(V6.SET.length===30&&V6.SET.every(s=>STYX[s.sty]),'all 30 sets (incl. 3.0.4 branch sets) tagged with a valid style');
 ok(V6.MYTH.length===8&&V6.MYTH.every(m=>STYX[m.sty]),'all 8 mythics tagged with a valid style');
 ok(V6.STYLE.every(y=>V6.SET.some(s=>s.sty===y.id)),'every style has at least one set');
 /* 4 件效果相同的套裝必須同流派 */
 const by4={};for(const s of V6.SET)(by4[s.s4]=by4[s.s4]||new Set()).add(s.sty);ok(Object.values(by4).every(x=>x.size===1),'sets sharing a 4-piece effect share a style');
 const now=Date.parse('2026-12-02T05:00:00Z');AUTH.newChar('sty','swordsman','m','sty246',now);STORY=null;RUN=null;B=null;S.lv=40;
 ok(/目前沒有生效的裝備效果/.test(eqFx6())&&!/流派/.test(dollHtml()+buildPanel()),'3.2.18: no effects yet, no 流派 text');
 const put=(sl,set,my)=>{const k=Object.keys(V6.EQ).find(k=>slotsOfType(k)[0]===sl);const g=bagAdd(genGear(k,1,4));g.set=set||null;g.my=my||null;S.eq[sl]=g.u;return g};
 put('head','SET01');ok(/再 1 件啟動/.test(eqFx6()),'1 piece: shows how many more needed');
 put('body','SET01');put('feet','SET01');let h=eqFx6();ok(h.includes(SETX.SET01.n+'</b>（3 件）')&&h.includes('2件 '+SETX.SET01.s2)&&h.includes('3件 '+SETX.SET01.s3)&&!h.includes('4件 '),'3 pieces: 2-piece and 3-piece effects listed, 4-piece not');
 put('ring',null,'MY05');h=eqFx6();ok(mythOn6().length?h.includes('神話【'+MYX.MY05.n+'】'):true,'mythic effect listed when active');
 ok(/裝備效果/.test(dollHtml())&&!/class="styb"/.test(dollHtml()+buildPanel())&&styBadge6('SET14')==='','paper doll shows 裝備效果; no style badges');
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
