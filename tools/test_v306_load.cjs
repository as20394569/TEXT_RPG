/* 載入檢查：所有腳本載入時不可有未捕捉的例外（例如包裝順序錯誤）。用法：node tools/test_v306_load.cjs . */
const fs=require('fs'),path=require('path');const ROOT=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const {JSDOM,VirtualConsole}=require(path.join(ROOT,'tools/jsdom_bundle.js'));const errs=[];
const vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(String(e.message||e).slice(0,200)));
let html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8').replace(/<script src="([^"]+)"><\/script>/g,(m,s)=>{let f=path.join(ROOT,s.split('?')[0]);return fs.existsSync(f)?'<script>'+fs.readFileSync(f,'utf8').replace(/<\/script>/gi,'<\\/script>')+'\n</script>':''});
const dom=new JSDOM(html,{url:'https://server.local/',runScripts:'dangerously',virtualConsole:vc,beforeParse(w){w.__AUTHW=1;w.HTMLCanvasElement.prototype.getContext=function(){return new Proxy({},{get:(t,k)=>k==='measureText'?()=>({width:0}):()=>({addColorStop(){}}),set:(t,k,v)=>{t[k]=v;return true}})}}});
setTimeout(()=>{const W=dom.window;const miss=['fishJerk37','pb37Mv','pbr37Go','petFeed37','fGear37','repBuy37','gwClaim37','up37'].filter(k=>W.eval('typeof ACT['+JSON.stringify(k)+']')!=='function');
 console.log(JSON.stringify({errors:errs,missing:miss}));process.exit(errs.length||miss.length?1:0)},1500);
