/* 伺服器權威探索：一個角色的即時遊戲視窗（契約 docs/AUTHORITATIVE_CONTRACT.md §3）
   用法：node play_worker.js <遊戲目錄>
   標準輸入每行一個 JSON：{id, op:'open'|'step'|'ping'|'close'|'new'|'view', ...}，標準輸出每行一個結果
   - open：重建乾淨的遊戲視窗（若已用過）→ AUTH.play.open；記住這次 open 參數，已提交段清空
   - step：AUTH.play.step；成功的段加入已提交段；需要確認但 cq 不夠（end:'confirm'）或執行出錯時，
           以「最後一次 open＋已提交段」重建視窗，回到這一段開始前的狀態 */
'use strict';
const fs = require('fs'), path = require('path'), readline = require('readline');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require(path.join(__dirname, 'jsdom_bundle.js'))); } catch (e) { ({ JSDOM, VirtualConsole } = require('jsdom')); }
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
let W = null, VER = '', DIRTY = false, BASE = null, CHUNKS = [], NSTEP = 0, NREB = 0;
const errs = [];
let HTML = null;
/* 虛擬時鐘：視窗內的 Date（含邏輯外）一律回傳虛擬時間（AUTH.now；未設定時用 open 的 lastT／step 的 now），不讀真實時鐘 */
const VT0 = 1700000000000;
const VCLK = "(()=>{const D=Date;window.__VT=" + VT0 + ";window.__vnow=function(){let n=0;try{n=+AUTH.now}catch(e){}return n>0?n:(+window.__VT||" + VT0 + ")};" +
  "class VD extends D{constructor(...a){if(!a.length)super(window.__vnow());else super(...a)}static now(){return window.__vnow()}}window.Date=VD})()";
const setVT = t => { if (W && +t > 0) W.__VT = +t; };
async function build() {
  if (W) { try { W.close(); } catch (e) {} W = null; }
  if (!HTML) {
    HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
      const f = path.join(ROOT, src.split('?')[0]);
      return fs.existsSync(f) ? '<script>' + fs.readFileSync(f, 'utf8').replace(/<\/script>/gi, '<\\/script>') + '\n//# sourceURL=' + src.split('?')[0] + '\n</script>' : '';
    });
  }
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (errs.length < 50) errs.push(String(e && e.message || e).slice(0, 200)); });
  const dom = new JSDOM(HTML, { url: 'https://server.local/', runScripts: 'dangerously', virtualConsole: vc, beforeParse(w) {
    w.__AUTHW = 1;
    w.eval(VCLK);
    try { w.localStorage.clear(); w.sessionStorage.clear(); } catch (e) {}   /* 同一程序內 jsdom 的 localStorage 會跨視窗共用：每次建置都從空白開始 */
    w.HTMLCanvasElement.prototype.getContext = function () { const self = this; return new Proxy({}, { get: (t, k) => k === 'canvas' ? self : (k in t ? t[k] : (k === 'measureText' ? () => ({ width: 0 }) : () => ({ addColorStop() {} }))), set: (t, k, v) => { t[k] = v; return true; } }); };
    w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
    w.fetch = () => Promise.reject(new Error('offline'));
    w.Audio = function () { return { play() { return Promise.resolve(); }, pause() {}, addEventListener() {} }; };
    w.requestAnimationFrame = () => 0; w.cancelAnimationFrame = () => {};
    w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = function () {};
    w.setInterval = () => 0; w.clearInterval = () => {};
    w.setTimeout = () => 0; w.clearTimeout = () => {};   /* 原生計時器（畫面用）一律不執行：避免非同步回呼在段與段之間改動 S（例如 tipCheck 的 S.tut） */
    w.alert = () => {};
    w.confirm = () => false; w.prompt = () => null;
  } });
  W = dom.window;
  if (W.document.readyState === 'loading') await new Promise(res => W.document.addEventListener('DOMContentLoaded', () => setImmediate(res), { once: true }));   /* boot6 在 DOMContentLoaded 執行，必須在 open 之前跑完 */
  W.eval("(()=>{const m=document.getElementById('maint');if(m)m.remove();MAINT=false;WARM=1})()");
  try { W.__ART = JSON.parse(fs.readFileSync(path.join(ROOT, 'art', 'list.json'), 'utf8')); W.eval('ARTSET=new Set(window.__ART)'); } catch (e) { errs.push('art list: ' + e.message); }
  VER = W.eval('NEWS[0].v');
  if (W.eval('typeof AUTH.play') !== 'object') throw new Error('play11.js not active');
  DIRTY = false;
}
const call = (fn, j) => { W.__J = JSON.stringify(j); try { return JSON.parse(W.eval('JSON.stringify(' + fn + '(JSON.parse(window.__J)))')); } finally { W.__J = null; } };
async function openFresh(j) { if (!W || DIRTY) await build(); DIRTY = true; setVT(j.lastT); return call('AUTH.play.open', j); }
async function rebuild() { NREB++; const L = [].concat(BASE.log || [], ...CHUNKS); return openFresh(Object.assign({}, BASE, { log: L })); }
async function run(j) {
  if (j.op === 'ping') return { ok: true, ver: VER, open: !!BASE, k: CHUNKS.length, steps: NSTEP, rebuilds: NREB, rss: Math.round(process.memoryUsage().rss / 1048576) };
  if (j.op === 'open') {
    // Only the Python authority supplies expectedH/profile from its committed database row.
    const allowed = ['24.1','24.1.1','24.4','24.5','24.6'];
    if (j.rulesVersion != null && !allowed.includes(j.rulesVersion)) return {ok:false,error:'unsupported replay profile'};
    const logs = Array.isArray(j.log) ? j.log : [];
    const legacy = logs.some(e => Array.isArray(e) && e[0] === 'k' && e[4] !== '24.5' && e[4] !== '24.6');
    const current = logs.some(e => Array.isArray(e) && e[0] === 'k' && e[4] === '24.5') && !logs.some(e => Array.isArray(e) && e[0] === 'k' && e[4] === '24.6') ? '24.5' : '24.6';
    const expected = typeof j.expectedH === 'string' ? j.expectedH : null;
    const candidates = j.rulesVersion ? [j.rulesVersion] : expected && legacy ? ['24.4','24.1','24.1.1'] : [legacy ? '24.4' : current];
    BASE = null; CHUNKS = [];
    for (const rulesVersion of candidates) {
      const p = { S:j.S, ui:j.ui||{}, rng:j.rng||null, seed:j.seed||null, dseed:j.dseed||null, tseq:j.tseq|0, lastT:+j.lastT||0, log:logs, rulesVersion };
      const r = await openFresh(p);
      if ((r.res && (r.res.bad || (r.res.err||[]).length)) || expected && r.h !== expected) continue;
      BASE=p;
      return Object.assign({ok:true,ver:VER},r,{rulesVersion});
    }
    return {ok:false,error:'replay mismatch',ver:VER};
  }
  if (j.op === 'step') {
    if (!BASE) return { ok: false, error: 'not open' };
    NSTEP++;
    setVT(j.now);
    let r;
    try { r = call('AUTH.play.step', { acts: j.acts || [], want: j.want, seed: j.seed, dseed: j.dseed, now: j.now, v0: j.v0 }); }
    catch (e) { try { await rebuild(); } catch (x) { BASE = null; W = null; } return { ok: false, error: String(e && e.message || e).slice(0, 300) }; }
    if (r.rollback) { delete r.rollback; const o = await rebuild(); r.h = o.h; r.hcore = o.hcore; r.log = []; r.tm = []; r.vt = 0; return Object.assign({ ok: true }, r); }
    CHUNKS.push(r.log);
    if (r.end === 'quiet') { /* 探索結束：session 留著直到 close／下一次 open */ }
    return Object.assign({ ok: true }, r);
  }
  if (j.op === 'view') { if (!W) return { ok: false, error: 'no window' }; return Object.assign({ ok: true }, JSON.parse(W.eval('JSON.stringify(AUTH.play.view(' + (j.full ? 1 : 0) + '))'))); }
  if (j.op === 'new') { if (!W || DIRTY) await build(); DIRTY = true; BASE = null; CHUNKS = []; setVT(j.t); W.__J = j; W.eval('AUTH.__pid=__J.pid');
    const r = JSON.parse(W.eval('JSON.stringify(AUTH.newChar(__J.name,__J.cls,__J.sex,__J.seed,__J.t))')); return Object.assign({ ok: true, ver: VER }, r); }
  return { ok: false, error: 'bad op' };
}
/* 依序處理（build 需要等 DOMContentLoaded，是非同步的） */
let chain = build().then(() => process.stdout.write(JSON.stringify({ id: 0, ready: true, ver: VER }) + '\n'));
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', line => {
  let j; try { j = JSON.parse(line); } catch (e) { return; }
  chain = chain.then(async () => {
    if (j.op === 'close') { await new Promise(res => process.stdout.write(JSON.stringify({ id: j.id, ok: true }) + '\n', res)); process.exit(0); }
    let out;
    const t0 = Date.now();
    try { out = await run(j); } catch (e) { out = { ok: false, error: String(e && e.message || e).slice(0, 300) }; }
    out.id = j.id; out.ms = Date.now() - t0;
    process.stdout.write(JSON.stringify(out) + '\n');
  });
});
rl.on('close', () => { chain.then(() => process.exit(0)); });
