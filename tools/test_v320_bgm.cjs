/* 3.2.0 新配樂：曲目存在、記譜每小節格數正確、場景對應正確。用法：node tools/test_v320_bgm.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();W.__AUTHW=0;W.eval(require('fs').readFileSync(path.join(__dirname,'..','fx_audio.js'),'utf8'));const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};const F=window.FXAU;ok(F&&F.SCORE,'FXAU exposed');
const need=[...Array(10).keys()].flatMap(i=>['z_'+i,'bs_'+i]).concat(['m_fish','m_farm','m_dig','m_kit','m_pet','m_petb','wboss']);
need.forEach(k=>{const P=F.SCORE[k];ok(P,'score '+k);const per=(P.beats||4)*2,bars=P.n.split('|').map(b=>b.trim().split(/\\s+/).length);ok(bars.every(x=>x===per)&&bars.length===P.ch.trim().split(/\\s+/).length,'bars '+k);ok(F.compile(k),'compile '+k)});
AUTH.newChar('b','swordsman','m','bgm1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;
MODAL={k:'fish37'};ok(F.sceneName()==='m_fish','fish');MODAL={k:'farm37'};ok(F.sceneName()==='m_farm','farm');MODAL={k:'dig37'};ok(F.sceneName()==='m_dig','dig');
MODAL={k:'inn'};INTAB='kit';ok(F.sceneName()==='m_kit','kitchen');INTAB='rest';ok(F.sceneName()==='town','inn rest = town');MODAL={k:'pet37'};ok(F.sceneName()==='m_pet','pet');MODAL=null;
RUN={area:3,map:{loc:7}};ok(F.sceneName()==='z_3','branch zone 3');RUN.map.loc=2;ok(F.sceneName()==='r_snow','normal field = region');
B={kind:'boss',id:'icedragon',hp:1,max:2};ok(F.sceneName()==='bs_3','region boss');B={kind:'boss',id:'castleguard',hp:1,max:2};ok(F.sceneName()==='final','final boss kept');
B={kind:'boss',id:'x',wb36:1,hp:1,max:2};ok(F.sceneName()==='wboss','world boss');B={kind:'elite',id:'x'};ok(F.sceneName()==='elite','elite');RUN=null;B=null;
return checks})()`);console.log(JSON.stringify({passed:r.length}));process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)});
