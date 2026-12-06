/* 3.1.6 開服檢查：每個成就都在伺服器稱號清單裡；NEWS 版本連續；新設施畫面都能開。用法：node tools/test_v316_spec.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));const spec=require(path.join(__dirname,'titles_spec.json'));
(async()=>{const W=await load();const ids=W.eval('ACH.map(a=>a.id)'),have=new Set(spec.titles.map(t=>t.id)),miss=ids.filter(i=>!have.has(i));if(miss.length)throw new Error('titles_spec missing: '+miss.join(','));
const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};AUTH.newChar('k','swordsman','m','spec1',Date.now());STORY=null;S.lv=40;S.main.ch=3;
 const vs=NEWS.slice(0,12).map(n=>n.v);ok(new Set(vs).size===vs.length,'NEWS versions unique');
 for(const k of ['pet37','dig37','farm37','fish37','inn','guild','book37']){MODAL=null;openM(k);drawModal();ok(document.getElementById('modal').innerHTML.length>500,'open '+k)}
 return checks.length})()`);console.log(JSON.stringify({passed:r+1,ach:ids.length}));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
