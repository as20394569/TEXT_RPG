/* 伺服器重播程式：用正式遊戲程式（jsdom）重播線上角色的操作紀錄
   用法：node sim_worker.js <遊戲目錄>
   標準輸入每行一個 JSON 工作：{id, op:'job'|'new'|'info'|'ping'|'reload', ...}，標準輸出每行一個結果 */
'use strict';
const fs = require('fs'), path = require('path'), readline = require('readline');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require(path.join(__dirname, 'jsdom_bundle.js'))); } catch (e) { ({ JSDOM, VirtualConsole } = require('jsdom')); }
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
let W = null, VER = '', LOADED = 0, JOBS = 0;
const errs = [];
function build() {
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    const f = path.join(ROOT, src.split('?')[0]);
    return fs.existsSync(f) ? '<script>' + fs.readFileSync(f, 'utf8').replace(/<\/script>/gi, '<\\/script>') + '\n//# sourceURL=' + src.split('?')[0] + '\n</script>' : '';
  });
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (errs.length < 50) errs.push(String(e && e.message || e).slice(0, 200)); });
  const dom = new JSDOM(html, { url: 'https://server.local/', runScripts: 'dangerously', virtualConsole: vc, beforeParse(w) {
    w.__AUTHW = 1;
    w.HTMLCanvasElement.prototype.getContext = function () { const self = this; return new Proxy({}, { get: (t, k) => k === 'canvas' ? self : (k in t ? t[k] : (k === 'measureText' ? () => ({ width: 0 }) : () => ({ addColorStop() {} }))), set: (t, k, v) => { t[k] = v; return true; } }); };
    w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
    w.fetch = () => Promise.reject(new Error('offline'));
    w.Audio = function () { return { play() { return Promise.resolve(); }, pause() {}, addEventListener() {} }; };
    w.requestAnimationFrame = () => 0; w.cancelAnimationFrame = () => {};
    w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = function () {};
    w.setInterval = () => 0; w.clearInterval = () => {};
    w.alert = () => {};
    w.confirm = () => false; w.prompt = () => null;
  } });
  W = dom.window;
  W.eval("(()=>{const m=document.getElementById('maint');if(m)m.remove();MAINT=false;WARM=1})()");
  try { W.__ART = JSON.parse(fs.readFileSync(path.join(ROOT, 'art', 'list.json'), 'utf8')); W.eval('ARTSET=new Set(window.__ART)'); } catch (e) { errs.push('art list: ' + e.message); }
  VER = W.eval("NEWS[0].v");
  snapTake(html);
  LOADED = Date.now(); JOBS = 0;
}
/* 重播環境殘留：同一個 jsdom 視窗連續跑多個角色的工作，頂層 let/var 變數（快取、選單狀態、計數器）會帶到下一個工作。
   載入後記下所有「純資料」頂層變數的初始值，每個工作開始前還原，讓每次重播都從同樣的乾淨環境開始。 */
let SNAP = null;
function topNames(src) {
  const out = new Set(), re = /^(?:let|var)\s+([^;]*)/gm; let m;
  while ((m = re.exec(src))) {
    const t = m[1]; let d = 0, q = '', part = '';
    const push = () => { const n = /^\s*([A-Za-z_$][\w$]*)/.exec(part); if (n) out.add(n[1]); part = ''; };
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; else if (c === ',' && d === 0) { push(); continue; }
      part += c; }
    push();
  }
  return [...out];
}
function snapTake(html) {
  W.__SN = topNames(html);
  W.eval(`window.__SNV=(()=>{const plain=(v,n)=>{if(n>6)return false;if(v===null||typeof v!=='object')return typeof v!=='function'&&typeof v!=='symbol'&&typeof v!=='bigint';const p=Object.getPrototypeOf(v);if(!Array.isArray(v)&&p!==Object.prototype&&p!==null)return false;for(const k in v)if(!plain(v[k],n+1))return false;return true};
    const o={};for(const n of window.__SN){if(n==='S'||n==='ACC'||n==='KEY')continue;try{const v=eval(n);if(v===undefined){o[n]=['u'];continue}if(!plain(v,0))continue;const j=JSON.stringify(v);if(j.length<200000)o[n]=['j',j]}catch(e){}}return o})()`);
  SNAP = Object.keys(W.__SNV).length;
}
function snapRestore() {
  W.eval(`for(const n in window.__SNV){const e=window.__SNV[n];try{window.__SNx=e[0]==='u'?undefined:JSON.parse(e[1]);eval(n+'=window.__SNx')}catch(x){}}window.__SNx=null`);
}
function run(j) {
  if (j.op === 'ping') return { ok: true, ver: VER, jobs: JOBS, snap: SNAP };
  if (j.op === 'reload') { build(); return { ok: true, ver: VER }; }
  if (!W || JOBS > 400) build();       // 定期重建，避免狀態累積
  JOBS++;
  if (j.op === 'job' || j.op === 'new') snapRestore();
  W.__J = j;
  if (j.op === 'job') return Object.assign({ ok: true, ver: VER }, W.eval('AUTH.job(window.__J)'));
  if (j.op === 'new') { W.eval('AUTH.__pid=__J.pid'); return Object.assign({ ok: true, ver: VER }, W.eval('AUTH.newChar(__J.name,__J.cls,__J.sex,__J.seed,__J.t)')); }
  if (j.op === 'info') return Object.assign({ ok: true, ver: VER }, W.eval('AUTH.info(__J.S)'));
  return { ok: false, error: 'bad op' };
}
build();
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', line => {
  let j; try { j = JSON.parse(line); } catch (e) { return; }
  let out;
  const t0 = Date.now();
  try { out = run(j); } catch (e) { out = { ok: false, error: String(e && e.message || e).slice(0, 300) }; W = null; }
  out.id = j.id; out.ms = Date.now() - t0;
  process.stdout.write(JSON.stringify(out) + '\n');
});
process.stdout.write(JSON.stringify({ id: 0, ready: true, ver: VER }) + '\n');
