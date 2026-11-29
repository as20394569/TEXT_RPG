/* 伺服器穩定測試（子代理 B2）：node tests/stab_test.js
   (a) sim_worker：同一 worker 連續兩個工作＝各自用新 worker 的結果；啟動瞬間送到的工作與 ready 後的工作結果相同（不重複 migrate）
   (b) play_worker：固定種子跑完整個探索；每段都砍掉 worker、以 open(S0＋前 k 段) 重開，h 與原段相同；中途砍掉後續推的紀錄與 h 相同
   (c) 日期：虛擬時間在午夜前後，真實時鐘偏移 ±12 小時（預載腳本讓視窗的原生 Date 偏移）結果相同
   (d) clock14.js：線上時邏輯外 Date＝伺服器時間、邏輯內不變、單機不介入、cfg 更新不重複加偏移 */
'use strict';
const { spawn } = require('child_process'), path = require('path'), assert = require('assert'), fs = require('fs'), os = require('os'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
/* 預載：讓 jsdom 視窗的原生 Date 偏移 SKEW 毫秒（模擬伺服器真實時鐘不同） */
const PRE = path.join(os.tmpdir(), 'stab_skew_pre.js');
fs.writeFileSync(PRE, "const vm=require('vm'),cc=vm.createContext;const k=+process.env.STAB_SKEW||0;" +
  "vm.createContext=function(o,...a){const c=cc.call(vm,o,...a);if(k)vm.runInContext('(()=>{const D=Date,k='+k+';class X extends D{constructor(...a){if(!a.length)super(D.now()+k);else super(...a)}static now(){return D.now()+k}}globalThis.Date=X})()',c);return c};");
class Wk {
  constructor(file, skew) {
    this.p = spawn(process.execPath, ['-r', PRE, path.join(ROOT, 'tools', file), ROOT], { stdio: ['pipe', 'pipe', 'inherit'], env: Object.assign({}, process.env, { STAB_SKEW: String(skew || 0), TZ: 'Asia/Taipei' }) });
    this.q = new Map(); this.n = 0; this.buf = '';
    this.ready = new Promise(res => { this.q.set(0, res); });
    this.p.stdout.on('data', d => { this.buf += d; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); const j = JSON.parse(l); const f = this.q.get(j.id); if (f) { this.q.delete(j.id); f(j); } } });
  }
  call(o) { const id = ++this.n; return new Promise(res => { this.q.set(id, res); this.p.stdin.write(JSON.stringify(Object.assign({ id }, o)) + '\n'); }); }
  kill() { this.p.kill('SIGKILL'); }
}
const hex = (i, s) => { let x = (i * 2654435761 + s * 40503) >>> 0, o = ''; for (let k = 0; k < 4; k++) { x = Math.imul(x ^ (x >>> 15), 2246822519) >>> 0; x = (x + 0x9e3779b9 + k) >>> 0; o += x.toString(16).padStart(8, '0'); } return o; };
const SKIP = /^(tab|openM|closeM|rtSpd|rtPause|retreat|retreatAsk|onl|acc|set|mute|bgm|shake|copyArt|feedback|rank|gm|dbg)/;
function pick(v) {
  if (v.story) return ['storyNext', null];
  const tip = v.btns.find(b => b[2] === '#tip'); if (tip) return [tip[0], tip[1]];
  if (v.modal) return ['closeM', null];
  if (v.battle && !v.auto) return ['rtAuto', null];
  const b = v.btns.find(b => b[2] === '#main' && !SKIP.test(b[0])); return b ? [b[0], b[1]] : null;
}
const MID = Date.UTC(2026, 10, 29, 15, 59, 59, 500);   // 台北 2026-11-30 00:00 前 0.5 秒
const strip = r => { const o = Object.assign({}, r); delete o.id; delete o.ms; return o; };
const pkt = (o) => JSON.stringify([o.S, o.ui, o.rng, o.tseq, o.lastT, o.hcore, o.res]);

async function partA() {
  const w0 = new Wk('sim_worker.js'); await w0.ready;
  const nc = await w0.call({ op: 'new', name: '穩定', cls: 'swordsman', sex: 'm', seed: hex(1, 1), t: MID - 3600e3, pid: 'ostab' });
  assert(nc.ok, JSON.stringify(nc).slice(0, 200)); w0.kill();
  const ui = Object.assign({}, nc.ui, { TAB: 'town' });
  const J1 = { op: 'job', S: nc.S, ui, rng: nc.rng, tseq: nc.tseq, log: [['a', 'tab', 'quest', [], MID - 3000e3], ['a', 'tab', 'town', [], MID - 2990e3]], tmin: MID - 3500e3, tmax: MID - 2000e3, info: 1, gate: 'enforce', dseed: 'd1' };
  const J2 = Object.assign({}, J1, { log: [['a', 'tab', 'bag', [], MID - 2500e3]], tmin: MID - 2900e3 });
  // 啟動瞬間就送工作（不等 ready）
  const wa = new Wk('sim_worker.js'); const pa1 = wa.call(J1); const pa2 = wa.call(J2); await wa.ready;
  const a1 = await pa1, a2 = await pa2; assert(a1.ok && a2.ok, JSON.stringify([a1.error, a2.error]));
  await new Promise(r => setTimeout(r, 1500));   // 讓舊版的頁面計時器有機會在工作之間觸發
  const a3 = await wa.call(J2); wa.kill();
  const wb = new Wk('sim_worker.js'); await wb.ready; await new Promise(r => setTimeout(r, 300)); const b1 = await wb.call(J1); wb.kill();
  const wc = new Wk('sim_worker.js'); await wc.ready; const c2 = await wc.call(J2); wc.kill();
  assert.strictEqual(pkt(a1), pkt(b1), 'startup job differs from fresh-after-ready job');
  assert.strictEqual(pkt(a2), pkt(c2), 'second job on same worker differs from fresh worker');
  assert.strictEqual(pkt(a3), pkt(c2), 'job after idle on same worker differs from fresh worker');
  console.log('(a) sim_worker: startup job == fresh, consecutive/idle jobs == fresh worker');
  return { nc, J1 };
}
async function playRun(base, skew) {
  const w = new Wk('play_worker.js', skew); await w.ready;
  let r = await w.call(Object.assign({ op: 'open' }, base)); assert(r.ok, JSON.stringify(r).slice(0, 300));
  const chunks = [], sent = []; let acts = [['startRun', '0', 0]];
  for (let k = 0; k < 400; k++) {
    const p = { op: 'step', acts, want: 1000, seed: hex(k, 7), dseed: hex(k, 9) };
    r = await w.call(p); assert(r.ok, JSON.stringify(r).slice(0, 300));
    if (r.end === 'confirm') { acts = acts.map(a => [a[0], a[1], a[2], [1]]); k--; continue; }
    sent.push(p); chunks.push(r); acts = [];
    if (r.end === 'quiet') break;
    if (r.end === 'input' || (r.view.battle && r.end === 'more')) {
      const v = await w.call({ op: 'view' }); const a = pick(v);
      if (r.end === 'input') { assert(a, 'no input'); acts = [[a[0], a[1], 0]]; } else if (a && a[0] === 'rtAuto') acts = [[a[0], a[1], 0]];
    }
  }
  w.kill();
  assert.strictEqual(chunks[chunks.length - 1].end, 'quiet', 'run did not finish');
  return { chunks, sent };
}
async function partB(nc) {
  const ui = Object.assign({}, nc.ui, { TAB: 'adv', AUTO: true, MODAL: null });
  const base = { S: nc.S, ui, rng: nc.rng, tseq: nc.tseq, lastT: MID - 20000, log: [] };
  const { chunks, sent } = await playRun(base, 0);
  // 每段：新 worker（砍掉重開）以 open(S0＋前 k+1 段) 重建 → h 相同；用同一個 worker 先 kill 再 spawn
  let w = null, nchk = 0;
  for (let k = 0; k < chunks.length; k++) {
    if (w) w.kill(); w = new Wk('play_worker.js'); await w.ready;
    const o = await w.call(Object.assign({ op: 'open' }, base, { log: [].concat(...chunks.slice(0, k + 1).map(c => c.log)) }));
    assert.strictEqual(o.h, chunks[k].h, 'reopen h mismatch at chunk ' + k); nchk++;
    if (k === (chunks.length >> 1)) {   // 中途：重開後續推到結束
      for (let j = k + 1; j < chunks.length; j++) { const r = await w.call(sent[j]); assert.deepStrictEqual(r.log, chunks[j].log, 'resume log ' + j); assert.strictEqual(r.h, chunks[j].h, 'resume h ' + j); }
      w.kill(); w = null;
    }
  }
  if (w) w.kill();
  console.log('(b) play_worker: kill/reopen per chunk h equal for', nchk, 'chunks; mid-run resume identical');
  return { base, chunks };
}
async function partC(nc, J1, pb) {
  const J = Object.assign({}, J1, { log: [['a', 'tab', 'quest', [], MID - 100], ['a', 'tab', 'town', [], MID + 1000]], tmin: MID - 200, tmax: MID + 5000 });
  const out = [];
  for (const sk of [0, 12 * 3600e3, -12 * 3600e3]) { const w = new Wk('sim_worker.js', sk); await w.ready; out.push(pkt(await w.call(J))); w.kill(); }
  assert.strictEqual(out[0], out[1], 'sim job depends on wall clock (+12h)'); assert.strictEqual(out[0], out[2], 'sim job depends on wall clock (-12h)');
  const r2 = await playRun(pb.base, 12 * 3600e3);
  assert.strictEqual(r2.chunks.length, pb.chunks.length, 'play chunk count differs under skew');
  r2.chunks.forEach((c, k) => assert.strictEqual(c.h, pb.chunks[k].h, 'play h differs under skew at chunk ' + k));
  console.log('(c) date: sim job and full play run identical under wall-clock skew 0/±12h (virtual time at midnight)');
}
function partD() {
  const src = fs.readFileSync(path.join(ROOT, 'clock14.js'), 'utf8');
  const mk = (on) => {
    const c = { window: {}, AUTH: { on, inL: 0, now: 5 }, ONL: { cfg: null }, Promise };
    vm.createContext(c); vm.runInContext('const AUTH_D=Date,AUTH_DN=Date.now.bind(Date);class AD extends Date{constructor(...a){if(!a.length&&AUTH.on&&AUTH.inL>0)super(AUTH.now);else super(...a)}static now(){return AUTH.on&&AUTH.inL>0?AUTH.now:AUTH_DN()}}window.Date=AD;Date=AD;' +
      'var onlCfg=async function(){ONL.cfg={at:Date.now(),time:__T};return ONL.cfg};', c);
    vm.runInContext('window.Date=Date;' + src + ';Date=window.Date', c); return c;
  };
  const OFF = 7 * 3600e3;
  const c = mk(true); c.__T = 0;
  vm.runInContext('__T=AUTH_DN()+' + OFF + ';ONL.cfg={at:Date.now(),time:__T}', c);
  const d1 = vm.runInContext('Date.now()-AUTH_DN()', c); assert(Math.abs(d1 - OFF) < 50, 'online offset ' + d1);
  vm.runInContext('__T=AUTH_DN()+' + OFF + ';ONL.cfg={at:Date.now(),time:__T}', c);   // cfg 更新：at 以已偏移的 Date 記錄
  const d2 = vm.runInContext('Date.now()-AUTH_DN()', c); assert(Math.abs(d2 - OFF) < 50, 'offset after refresh ' + d2);
  assert(Math.abs(vm.runInContext('new Date().getTime()-AUTH_DN()', c) - OFF) < 50);
  assert(Math.abs(vm.runInContext('ONL.cfg.at-AUTH_DN()', c)) < 50, 'cfg.at not real time');
  assert.strictEqual(vm.runInContext('AUTH.inL=1;const _v=[Date.now(),new Date().getTime()];AUTH.inL=0;_v', c).join(), '5,5', 'in-logic Date changed');
  const s = mk(false); vm.runInContext('ONL.cfg={at:Date.now(),time:Date.now()+' + OFF + '}', s);
  assert(Math.abs(vm.runInContext('Date.now()-AUTH_DN()', s)) < 50, 'single-player affected');
  assert.strictEqual(vm.runInContext('new Date(123).getTime()', c), 123);
  console.log('(d) clock14: online offset, refresh stable, in-logic pinned, offline inert');
}
(async () => {
  const T0 = Date.now();
  partD();
  const { nc, J1 } = await partA();
  const pb = await partB(nc);
  await partC(nc, J1, pb);
  console.log('ALL OK', ((Date.now() - T0) / 1000).toFixed(1) + 's');
  process.exit(0);
})().catch(e => { console.error('FAIL', e && e.stack || e); process.exit(1); });
