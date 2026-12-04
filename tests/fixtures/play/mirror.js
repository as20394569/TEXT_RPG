/* play_it_test 用：客戶端鏡像重播（Node＋jsdom，建置方式同 tools/sim_worker.js）。
   用法：node mirror.js <遊戲目錄> <authw:0|1>，stdin 一個 JSON：
     {jobs:[{S0,ui0,rng0,seed0,tseq0,lastT0,log}], hash:[S字串...]}
   stdout 一個 JSON：{ok, ver, authw, res:[{h,hcore,res,run,battle,open?}], hash:[...], errs}
   authw=0：不設 window.__AUTHW（像離線的客戶端頁面，旗標關閉）；authw=1：同伺服器重播視窗，另外嘗試 AUTH.play.open。 */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', '..'));
const AUTHW = process.argv[3] === '1';
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require(path.join(ROOT, 'tools', 'jsdom_bundle.js'))); } catch (e) { ({ JSDOM, VirtualConsole } = require('jsdom')); }
const errs = [];
function build() {
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    const f = path.join(ROOT, src.split('?')[0]);
    return fs.existsSync(f) ? '<script>' + fs.readFileSync(f, 'utf8').replace(/<\/script>/gi, '<\\/script>') + '\n//# sourceURL=' + src.split('?')[0] + '\n</script>' : '';
  });
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (errs.length < 50) errs.push(String(e && e.message || e).slice(0, 200)); });
  const dom = new JSDOM(html, { url: 'https://mirror.local/', runScripts: 'dangerously', virtualConsole: vc, beforeParse(w) {
    if (AUTHW) w.__AUTHW = 1;
    w.HTMLCanvasElement.prototype.getContext = function () { const self = this; return new Proxy({}, { get: (t, k) => k === 'canvas' ? self : (k in t ? t[k] : (k === 'measureText' ? () => ({ width: 0 }) : () => ({ addColorStop() {} }))), set: (t, k, v) => { t[k] = v; return true; } }); };
    w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
    w.fetch = () => Promise.reject(new Error('offline'));
    w.Audio = function () { return { play() { return Promise.resolve(); }, pause() {}, addEventListener() {} }; };
    w.requestAnimationFrame = () => 0; w.cancelAnimationFrame = () => {};
    w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = function () {};
    w.setInterval = () => 0; w.clearInterval = () => {};
    w.alert = () => {};
    w.confirm = () => true; w.prompt = () => null;
  } });
  const W = dom.window;
  W.eval("(()=>{const m=document.getElementById('maint');if(m)m.remove();MAINT=false;WARM=1})()");
  try { W.__ART = JSON.parse(fs.readFileSync(path.join(ROOT, 'art', 'list.json'), 'utf8')); W.eval('ARTSET=new Set(window.__ART)'); } catch (e) { errs.push('art list: ' + e.message); }
  return W;
}
const REPLAY = `(function(j){AUTH.on=true;AUTH.replay=true;AUTH.inL=0;AUTH.T={};
  S=typeof j.S0==='string'?JSON.parse(j.S0):j.S0;B=null;RUN=null;STORY=null;MODAL=null;DROPS=[];DROPS6=[];FA=null;EFC=null;GM=false;MAINT=false;window.ISO8=null;
  authUiSet(j.ui0||{});AUTH.rng=j.rng0?{s:j.rng0.map(x=>x>>>0)}:authSeed(j.seed0);AUTH.rngD=authSeed(j.dseed0||'d0');AUTH.tseq=j.tseq0|0;AUTH.now=j.lastT0||0;
  try{render();if(MODAL)drawModal()}catch(e){}AUTH.T={};
  const r=authApply(j.log||[],{});let q=null;try{q=authQuiet()}catch(e){}
  return {h:authHash(JSON.stringify(S)),hcore:authHashCore(S),gold:S.gold,exp:S.exp,lv:S.lv,res:r,run:!!RUN,battle:!!B,quiet:q,worker:!!AUTH.worker}})(window.__J)`;
const OPEN = `(function(j){if(!(AUTH.play&&typeof AUTH.play.open==='function'))return null;
  const o=AUTH.play.open({S:j.S0,ui:j.ui0,rng:j.rng0,seed:j.seed0,tseq:j.tseq0,lastT:j.lastT0,log:j.log});return o&&{h:o.h,hcore:o.hcore,quiet:o.quiet,inRun:o.inRun,vt:o.vt}})(window.__J)`;
let inp = '';
process.stdin.on('data', d => inp += d);
process.stdin.on('end', () => {
  const out = { ok: true, authw: AUTHW, res: [], hash: [] };
  try {
    const J = JSON.parse(inp);
    let W = build(); out.ver = W.eval('NEWS[0].v');
    for (const s of J.hash || []) { W.__S = s; out.hash.push(W.eval('authHash(window.__S)')); }
    for (const j of J.jobs || []) {
      W.__J = j; let r;
      try { r = JSON.parse(JSON.stringify(W.eval(REPLAY))); } catch (e) { r = { error: String(e && e.message || e).slice(0, 300) }; }
      if (AUTHW) { const W2 = build(); W2.__J = j; try { r.open = JSON.parse(JSON.stringify(W2.eval(OPEN))); } catch (e) { r.open = { error: String(e && e.message || e).slice(0, 300) }; } }   // 用乾淨的新視窗，不受上面 REPLAY 殘留狀態影響
      out.res.push(r);
      W = build();    // 每個工作用新視窗，避免狀態殘留
    }
  } catch (e) { out.ok = false; out.error = String(e && e.stack || e).slice(0, 600); }
  out.errs = errs.slice(0, 10);
  process.stdout.write(JSON.stringify(out) + '\n');
  process.exit(0);
});
