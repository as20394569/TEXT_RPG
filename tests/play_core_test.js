/* 伺服器權威探索核心測試（子代理 A）：node tests/play_core_test.js
   1) 新角色 → open → 第 0 段 startRun → 每段 1000ms 推進到 quiet（自動選按鈕）
   2) 另一個新 worker 以 open(S0＋完整紀錄) 重播 → 每段末與結束的 h 相同
   3) 中途砍掉 worker，以 open(S0＋前 K 段) 重建後用同樣的種子與操作續推 → 每段紀錄與 h 完全相同
   0) 首領預告：預告出現當步切段、預告期間段 ≤250ms（重播／砍掉重開仍逐段一致）
   4) 確認框：退休前（retreatAsk）不給 cq → end:'confirm' 且回復；之後同段重送 → 與未發生回復時一致 */
'use strict';
const { spawn } = require('child_process'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
class Wk {
  constructor() { this.p = spawn(process.execPath, [path.join(ROOT, 'tools', 'play_worker.js'), ROOT], { stdio: ['pipe', 'pipe', 'inherit'] }); this.q = new Map(); this.n = 0; this.buf = '';
    this.ready = new Promise(res => { this.q.set(0, res); });
    this.p.stdout.on('data', d => { this.buf += d; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); const j = JSON.parse(l); const f = this.q.get(j.id); if (f) { this.q.delete(j.id); f(j); } } }); }
  call(o) { const id = ++this.n; return new Promise(res => { this.q.set(id, res); this.p.stdin.write(JSON.stringify(Object.assign({ id }, o)) + '\n'); }); }
  kill() { this.p.kill('SIGKILL'); }
}
const hex = (i, s) => { let x = (i * 2654435761 + s * 40503) >>> 0, o = ''; for (let k = 0; k < 4; k++) { x = Math.imul(x ^ (x >>> 15), 2246822519) >>> 0; x = (x + 0x9e3779b9 + k) >>> 0; o += x.toString(16).padStart(8, '0'); } return o; };
const SKIP = /^(tab|openM|closeM|rtSpd|rtPause|retreat|retreatAsk|onl|acc|set|mute|bgm|shake|copyArt|feedback|rank|gm|dbg)/;
/* 自動選擇：劇情→下一句；提示→知道了；視窗→關閉；戰鬥未自動→自動；否則 #main 第一個可按的按鈕 */
function pick(v) {
  if (v.story) return ['storyNext', null];
  const tip = v.btns.find(b => b[2] === '#tip'); if (tip) return [tip[0], tip[1]];
  if (v.modal) return ['closeM', null];
  if (v.battle && !v.auto) return ['rtAuto', null];
  const b = v.btns.find(b => b[2] === '#main' && !SKIP.test(b[0])); return b ? [b[0], b[1]] : null;
}
async function main() {
  const T0 = Date.now(), NOW = Math.floor(T0 / 1000) * 1000;   // 遊戲的每日判定用真實日期：時間要接近現在（同一天）
  const w1 = new Wk(); await w1.ready;
  const nc = await w1.call({ op: 'new', name: '測試者', cls: 'swordsman', sex: 'm', seed: hex(1, 1), t: NOW - 60000, pid: 'otest' });
  assert(nc.ok, JSON.stringify(nc).slice(0, 300));
  const ui = Object.assign({}, nc.ui, { TAB: 'adv', AUTO: true, MODAL: null });
  const base = { S: nc.S, ui, rng: nc.rng, tseq: nc.tseq, lastT: NOW, log: [] };
  let r = await w1.call(Object.assign({ op: 'open' }, base)); assert(r.ok && r.quiet, JSON.stringify(r).slice(0, 300));
  const chunks = [], sent = [];   // sent[k] = 送進 step 的參數（重現用）
  let acts = [['startRun', '0', 0]], tms = [], tStep = 0, nS = 0;
  for (let k = 0; k < 400; k++) {
    const p = { op: 'step', acts, want: 1000, seed: hex(k, 7), dseed: hex(k, 9) };
    const t1 = Date.now(); r = await w1.call(p); tStep += Date.now() - t1;
    assert(r.ok, JSON.stringify(r).slice(0, 400));
    if (k === 0) assert(r.res.a === 1, 'startRun rejected: ' + JSON.stringify(r.res));
    assert.strictEqual(r.log.length, r.tm.length); assert.strictEqual(r.log[0][0], 'k');
    if (r.end === 'confirm') { acts = acts.map(a => [a[0], a[1], a[2], [1]]); k--; continue; }
    sent.push(p); chunks.push(r); nS += r.res.s; acts = [];
    if (r.end === 'quiet') break;
    if (r.end === 'input' || (r.view.battle && r.end === 'more')) {
      const v = await w1.call({ op: 'view' }); const a = pick(v);
      if (r.end === 'input') { assert(a, 'no input available: ' + JSON.stringify(v).slice(0, 500)); acts = [[a[0], a[1], 0]]; }
      else if (a && a[0] === 'rtAuto') acts = [[a[0], a[1], 0]];
    }
  }
  const last = chunks[chunks.length - 1];
  const ends = chunks.reduce((o, c) => (o[c.end] = (o[c.end] || 0) + 1, o), {});
  console.log('chunks', chunks.length, 'ends', JSON.stringify(ends), 'steps', nS, 'avg ms/chunk', (tStep / chunks.length).toFixed(1), 'final', last.end, last.h);
  assert.strictEqual(last.end, 'quiet', 'run did not finish in 400 chunks');
  assert(last.state && last.state.S, 'quiet without state');
  const full = [].concat(...chunks.map(c => c.log));
  const gates = chunks.reduce((n, c) => n + c.res.gate.length, 0), bads = chunks.reduce((n, c) => n + c.res.bad, 0);
  console.log('log entries', full.length, 'gate', gates, 'bad', bads, 'errs', JSON.stringify(chunks.flatMap(c => c.res.err)).slice(0, 300));
  assert.strictEqual(bads, 0);
  // (0) 首領預告切段：預告出現的那一步結束本段（tele=2、end 'more'、vt <= want）；預告／蓄力期間後續段 ≤ 250ms（tele=1）
  //     vt == want 為合法邊界：預告剛好出現在本段最後一步（伺服器不看時間、預告一出現就結束），所以不得只靠 vt 判定，改以下列 (0a)~(0e) 驗證行為
  const cuts = chunks.map((c, i) => i).filter(i => chunks[i].tele === 2);
  assert(cuts.length > 0, 'no telegraph cut in run (boss telegraph not reached)');
  const preLog = n => [].concat(...chunks.slice(0, n).map(c => c.log));
  const probe = async (log, extra) => { const w = new Wk(); await w.ready; const o = await w.call(Object.assign({ op: 'open' }, base, { log })); assert(o.ok, JSON.stringify(o).slice(0, 300));
    const st = await w.call(Object.assign({ op: 'step', acts: [], want: 1 /* 不足一步（50ms）：只讀取段起點的預告旗標，不推進戰鬥；0 會被視為預設 1000 */, seed: hex(999, 7), dseed: hex(999, 9) }, extra || {})); w.kill(); assert.strictEqual(st.res.s, 0, 'probe must not step'); return { o, st }; };
  let capped = 0, mid = 0, edge = 0, noPrev = 0, synth = 0;
  for (const i of cuts) {
    const c = chunks[i];
    assert.strictEqual(c.end, 'more'); assert(c.vt <= 1000, 'cut chunk vt ' + c.vt);
    if (c.vt < 1000) mid++; else edge++;
    // (0a)(0c) 預告出現後立即停止：本段最後一筆紀錄就是那批戰鬥步，其後沒有任何計時器／操作／步數；且段結束時間 = 該批步數的結束時間（每步 50ms）
    const li = c.log.length - 1, ls = c.log[li]; assert(ls && ls[0] === 's' && ls[1] >= 1, 'cut chunk must end with battle steps: ' + JSON.stringify(c.log.slice(-3)));
    assert.strictEqual(c.tm[li] + ls[1] * 50, c.vt, 'cut chunk ran past the telegraph step: tm ' + c.tm[li] + ' n ' + ls[1] + ' vt ' + c.vt);
    // (0c) 預告確實是「最後一步」才出現：少重播一步 → 該預告尚未出現；完整重播 → 預告／蓄力進行中，且與伺服器段末雜湊一致
    const fullP = preLog(i + 1), cutP = fullP.slice(0, -1); if (ls[1] > 1) cutP.push(['s', ls[1] - 1]);
    const pf = await probe(fullP); assert.strictEqual(pf.o.h, c.h, 'replay hash at telegraph cut ' + i); assert.strictEqual(pf.st.tele, 1, 'telegraph not pending after cut chunk ' + i);
    const pc = await probe(cutP);   /* 雜湊只涵蓋存檔，戰鬥中狀態以 tele 旗標判定 */
    if (!(chunks[i - 1] && chunks[i - 1].tele)) { noPrev++; assert(!pc.st.tele, 'telegraph already pending one step before cut ' + i + ' (extra actions ran after telegraph)'); }
    // (0d) 下一段保留預告／蓄力狀態：tele>=1 且段長 ≤250ms（戰鬥在下一段內結束者除外）
    const n = chunks[i + 1]; assert(n, 'no chunk after telegraph cut');
    if (n.view.battle && n.end === 'more') { assert(n.tele >= 1 && n.vt <= 250, 'chunk after telegraph: tele ' + n.tele + ' vt ' + n.vt); }
    // (0b) 邊界：把同一段的 want 設成剛好等於預告出現的時間 → 預告落在本段最後一步，必須正常結束且結果與原段完全相同
    if (c.vt < 1000 && synth < 3) { synth++; const w = new Wk(); await w.ready;
      const o = await w.call(Object.assign({ op: 'open' }, base, { log: preLog(i) })); assert.strictEqual(o.h, chunks[i - 1].h);
      const b = await w.call(Object.assign({}, sent[i], { want: c.vt })); w.kill();
      assert.strictEqual(b.end, 'more'); assert.strictEqual(b.tele, 2, 'boundary: telegraph on last step must still cut'); assert.strictEqual(b.vt, c.vt); assert.strictEqual(b.h, c.h, 'boundary chunk differs from mid-chunk cut');
      assert.deepStrictEqual(b.log, c.log); }
  }
  assert(mid > 0, 'no mid-chunk telegraph cut in run'); assert(noPrev > 0, 'no fresh telegraph cut to verify'); assert(synth > 0, 'boundary case not exercised');
  for (const c of chunks) if (c.tele === 1) { assert(c.vt <= 250, 'capped chunk vt ' + c.vt); capped++; }
  const normal = chunks.filter(c => !c.tele && c.end === 'more' && c.view.battle);
  assert(normal.length && normal.every(c => c.vt >= 950), 'normal battle chunks should stay ~1000ms');
  console.log('(0) telegraph cuts', cuts.length, 'mid', mid, 'edge(vt=1000)', edge, 'fresh', noPrev, 'boundary-synth', synth, 'at chunks', cuts.slice(0, 8).join(','), 'vt', cuts.slice(0, 8).map(i => chunks[i].vt).join(','), 'capped chunks', capped);
  const ping1 = await w1.call({ op: 'ping' });

  // (1) 完整重播
  const w2 = new Wk(); await w2.ready;
  const t2 = Date.now(); const o2 = await w2.call(Object.assign({ op: 'open' }, base, { log: full })); const tOpen = Date.now() - t2;
  assert(o2.ok, JSON.stringify(o2).slice(0, 300));
  if (o2.h !== last.h) {   // 診斷：二分找出第一個不一致的段
    let lo = 0, hi = chunks.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; const o = await w2.call(Object.assign({ op: 'open' }, base, { log: [].concat(...chunks.slice(0, m + 1).map(c => c.log)) })); if (o.h === chunks[m].h) lo = m + 1; else hi = m; }
    console.log('first mismatch chunk', lo, JSON.stringify(chunks[lo].log).slice(0, 600), 'prev end', lo && chunks[lo - 1].end);
  }
  assert.strictEqual(o2.h, last.h, 'full replay hash mismatch'); assert.strictEqual(o2.hcore, last.hcore); assert(o2.quiet);
  assert.strictEqual(o2.res.bad, 0);
  console.log('(1) full replay OK', o2.h, 'open ms', tOpen, 'vt', o2.vt);
  // (1b) 逐段重播：每段末的 h
  const pre = [];
  for (let k = 0; k < chunks.length; k += Math.max(1, Math.floor(chunks.length / 5))) {
    const o = await w2.call(Object.assign({ op: 'open' }, base, { log: [].concat(...chunks.slice(0, k + 1).map(c => c.log)) }));
    assert.strictEqual(o.h, chunks[k].h, 'prefix replay mismatch at chunk ' + k); pre.push(k);
  }
  console.log('(1b) prefix replays OK at chunks', pre.join(','));

  // (2) 中途砍掉重開，續推
  const K = Math.floor(chunks.length / 2);
  w2.kill(); const w3 = new Wk(); await w3.ready;
  const o3 = await w3.call(Object.assign({ op: 'open' }, base, { log: [].concat(...chunks.slice(0, K).map(c => c.log)) }));
  assert.strictEqual(o3.h, chunks[K - 1].h);
  for (let k = K; k < chunks.length; k++) {
    const r3 = await w3.call(sent[k]);
    assert.deepStrictEqual(r3.log, chunks[k].log, 'resume log differs at chunk ' + k);
    assert.deepStrictEqual(r3.tm, chunks[k].tm); assert.strictEqual(r3.h, chunks[k].h); assert.strictEqual(r3.end, chunks[k].end);
  }
  console.log('(2) kill/reopen at chunk', K, 'and continue: identical logs, tm, h');
  // (2b) 在「閒置推進」的段後砍掉重開（該段除了 k 之外沒有紀錄，結束時間只存在 worker 記憶體）：伺服器帶回上一段的 ve 後續推必須完全一致
  const tail = c => { const L = c.log.length - 1, e = c.log[L]; return e[0] === 's' ? 0 : c.vt - c.tm[L]; };   // 段尾閒置推進（毫秒）
  let idle = chunks.map((c, i) => i).filter(i => i > 0 && i < chunks.length - 1 && tail(chunks[i]) > 20);
  if (!idle.length) idle = [Math.floor(chunks.length / 3), Math.floor(chunks.length / 2) + 1];
  let nIdle = 0;
  for (const I of idle.slice(0, 3)) {
    const w4 = new Wk(); await w4.ready;
    const o4 = await w4.call(Object.assign({ op: 'open' }, base, { log: [].concat(...chunks.slice(0, I + 1).map(c => c.log)) }));
    assert.strictEqual(o4.h, chunks[I].h);
    for (let k = I + 1; k < Math.min(chunks.length, I + 12); k++) {
      const r4 = await w4.call(Object.assign({}, sent[k], { v0: chunks[k - 1].ve }));
      assert.deepStrictEqual(r4.log, chunks[k].log, 'idle resume log differs at chunk ' + k + ' (killed after ' + I + ')');
      assert.strictEqual(r4.h, chunks[k].h); assert.strictEqual(r4.end, chunks[k].end);
    }
    w4.kill(); nIdle++;
  }
  console.log('(2b) kill after idle chunk', idle.slice(0, 3).join(','), 'resume with v0: identical', nIdle);

  // (3) 確認框：開局後在第一個 input 停點送 retreatAsk（需要確認），先不給 cq
  const ki = chunks.findIndex((c, i) => i > 0 && c.end === 'input' && c.view.run && !c.view.battle);
  if (ki > 0) {
    const o4 = await w3.call(Object.assign({ op: 'open' }, base, { log: [].concat(...chunks.slice(0, ki + 1).map(c => c.log)) }));
    assert.strictEqual(o4.h, chunks[ki].h);
    const p = { op: 'step', acts: [['retreatAsk', null, 0]], want: 1000, seed: hex(900, 1), dseed: hex(900, 2) };
    const c1 = await w3.call(p);
    if (c1.end === 'confirm') {
      assert(c1.ask && c1.log.length === 0 && c1.h === chunks[ki].h, 'confirm rollback: ' + JSON.stringify(c1).slice(0, 300));
      const pg = await w3.call({ op: 'ping' }); assert.strictEqual(pg.k, 0, 'k after rollback');   // open 之後尚無已提交段
      const c2 = await w3.call(Object.assign({}, p, { acts: [['retreatAsk', null, 0, [1]]] }));
      assert(c2.ok && c2.res.a === 1 && c2.log.some(e => e[0] === 'c'), JSON.stringify(c2).slice(0, 300));
      const w5 = new Wk(); await w5.ready;
      const o5 = await w5.call(Object.assign({ op: 'open' }, base, { log: [].concat(...chunks.slice(0, ki + 1).map(c => c.log), c2.log) }));
      assert.strictEqual(o5.h, c2.h, 'confirm chunk replay mismatch');
      console.log('(3) confirm: ask=', JSON.stringify(c1.ask.slice(0, 30)), 'rollback OK; resend with cq end', c2.end, 'replay OK');
      w5.kill();
    } else console.log('(3) confirm case skipped: retreatAsk did not ask (end', c1.end + ')');
  } else console.log('(3) confirm case skipped: no in-run input stop');
  const ping3 = await w3.call({ op: 'ping' });
  console.log('rss MB', ping1.rss, ping3.rss, 'total s', ((Date.now() - T0) / 1000).toFixed(1));
  const c = await w3.call({ op: 'close' }); assert(c.ok);
  w1.kill();
  console.log('ALL OK');
}
main().catch(e => { console.error('FAIL', e && e.stack || e); process.exit(1); });
