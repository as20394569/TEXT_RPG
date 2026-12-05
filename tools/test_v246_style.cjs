'use strict';
/* v24.6 裝備流派標示：20 套裝＋8 神話各有流派；角色頁顯示目前流派；只是顯示，戰力與數值不變。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 ok((V6.STYLE||[]).length===9&&V6.STYLE.every(y=>y.id&&y.n&&y.ch&&/^#[0-9a-f]{6}$/i.test(y.col)&&y.d),'9 styles with name, badge char, color, description');
 ok(V6.SET.length===30&&V6.SET.every(s=>STYX[s.sty]),'all 30 sets (incl. 3.0.4 branch sets) tagged with a valid style');
 ok(V6.MYTH.length===8&&V6.MYTH.every(m=>STYX[m.sty]),'all 8 mythics tagged with a valid style');
 ok(V6.STYLE.every(y=>V6.SET.some(s=>s.sty===y.id)),'every style has at least one set');
 /* 4 件效果相同的套裝必須同流派 */
 const by4={};for(const s of V6.SET)(by4[s.s4]=by4[s.s4]||new Set()).add(s.sty);ok(Object.values(by4).every(x=>x.size===1),'sets sharing a 4-piece effect share a style');
 const now=Date.parse('2026-12-02T05:00:00Z');AUTH.newChar('sty','swordsman','m','sty246',now);STORY=null;RUN=null;B=null;S.lv=40;
 ok(styNow6().length===0&&/尚未成形/.test(styPanel6()),'no set pieces: style not formed');
 const put=(sl,set,my)=>{const k=Object.keys(V6.EQ).find(k=>slotsOfType(k)[0]===sl);const g=bagAdd(genGear(k,1,4));g.set=set||null;g.my=my||null;S.eq[sl]=g.u;return g};
 put('head','SET01');ok(styNow6().length===0,'1 piece: not counted');
 put('body','SET01');put('feet','SET01');let L=styNow6();ok(L[0].id==='BURN'&&L[0].w===3,'3 fire pieces: 灼燒 weight 3');
 put('neck','SET04');put('ring','SET04');L=styNow6();ok(L.map(x=>x.id).join()==='BURN,GUARD','fire 3 + guard 2: 灼燒 then 守護');
 const html=styPanel6();ok(/目前流派/.test(html)&&/灼燒/.test(html)&&/守護/.test(html)&&/火焰套裝 3 件/.test(html),'panel shows top styles with sources');
 ok(/class="styb"/.test(buildPanel())&&/class="styb"/.test(dollHtml()),'build panel and paper doll show style badges');
 ok(/灼燒流派/.test(styBadge6('SET14'))&&/守護流派/.test(styBadge6('MY05')),'badges resolve for sets and mythics');
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
