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
  LOADED = Date.now(); JOBS = 0;
}
function run(j) {
  if (j.op === 'ping') return { ok: true, ver: VER, jobs: JOBS };
  if (j.op === 'reload') { build(); return { ok: true, ver: VER }; }
  if (!W || JOBS > 400) build();       // 定期重建，避免狀態累積
  JOBS++;
  W.__J = j;
  if (j.op === 'job') return Object.assign({ ok: true, ver: VER }, W.eval('AUTH.job(window.__J)'));
  if (j.op === 'new') { W.eval('AUTH.__pid=__J.pid'); return Object.assign({ ok: true, ver: VER }, W.eval('AUTH.newChar(__J.name,__J.cls,__J.sex,__J.seed,__J.t)')); }
  if (j.op === 'mg') return { ok: true, ver: VER, mg: W.eval('V6.MLV.map(r=>r[12])') };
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
