/* v24.1 職業裝備相容／最低生成等級／掉落池／生成入口／既有低等專屬裝備相容／圖鑑分母／裝備資訊顯示
   執行：node tests/gear241_test.js        （jsdom，離線；不開任何連接埠）
   需要專案根目錄的 _load.js（jsdom 載入器）。 */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) { pass++; console.log('  ok  ' + n) } else { fail++; console.log('FAIL  ' + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')) } };

/* 以下函式在遊戲頁面內執行（W.eval），回傳 [名稱, 是否通過, 資訊] 陣列 */
function inPage(MKJ) {
  const out = [], T = (n, c, i) => out.push([n, !!c, i === undefined ? null : i]);
  const rnd0 = Math.random; let seed = 20241130;
  const lcg = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 };
  const ADVK = ['AXE', 'DAGGER', 'WAND', 'BOOK', 'MACE'];
  const OFF = { main: [], off: [] };
  const JOBS = {   /* 官方職業裝備表 */
    swordsman: { n: '劍士', cls: 'swordsman', main: ['SWORD', 'GREATSWORD'], off: ['SHIELD'], arm: 'HEAVY' },
    mage: { n: '法師', cls: 'mage', main: ['STAFF'], off: [], arm: 'CLOTH' },
    ranger: { n: '遊俠', cls: 'ranger', main: ['BOW'], off: [], arm: 'LIGHT' },
    cleric: { n: '神官', cls: 'cleric', main: ['HOLY'], off: [], arm: 'CLOTH' },
    knight: { n: '騎士', cls: 'swordsman', adv: 'knight', main: ['SWORD'], off: ['SHIELD'], arm: 'HEAVY' },
    berserker: { n: '狂戰士', cls: 'swordsman', adv: 'berserker', main: ['AXE', 'GREATSWORD'], off: [], arm: 'HEAVY' },
    dual: { n: '雙劍士', cls: 'dual', main: ['SWORD'], off: ['SWORD'], arm: 'LIGHT' },
    archmage: { n: '大魔導士', cls: 'mage', adv: 'archmage', main: ['STAFF'], off: [], arm: 'CLOTH' },
    warlock: { n: '咒術師', cls: 'mage', adv: 'warlock', main: ['WAND'], off: ['BOOK'], arm: 'CLOTH' },
    sniper: { n: '神射手', cls: 'ranger', adv: 'sniper', main: ['BOW'], off: [], arm: 'LIGHT' },
    assassin: { n: '刺客', cls: 'ranger', adv: 'assassin', main: ['DAGGER'], off: ['DAGGER'], arm: 'LIGHT' },
    bishop: { n: '主教', cls: 'cleric', adv: 'bishop', main: ['HOLY'], off: [], arm: 'CLOTH' },
    templar: { n: '聖殿騎士', cls: 'cleric', adv: 'templar', main: ['MACE'], off: ['SHIELD'], arm: 'HEAVY' },
  };
  const setJob = (key, lv) => { const j = JOBS[key]; S.cls = j.cls; if (j.adv) S.adv = j.adv; else delete S.adv; if (lv) S.lv = lv; try { EFC = null } catch (e) { } };
  const reset = (cls) => { newGame('T', cls || 'swordsman', 'm'); try { STORY = null } catch (e) { } RUN = null; B = null; S.gold = 1e7 };
  const strip = () => { const eq = Object.values(S.eq); S.gear = S.gear.filter(g => eq.includes(g.u)); S.gbox = [] };
  const mk = (k, lv, r, o) => Object.assign(genGear(k, lv, r || 0), o || {});
  try {
    Math.random = lcg;
    reset();
    /* (1) 13 職業 × 22 類型 × 欄位 */
    {
      const bad = []; let n = 0;
      for (const key in JOBS) {
        const j = JOBS[key]; reset(j.cls); setJob(key, 100); S.eq = { main: null, off: null, head: null, body: null, feet: null, neck: null, ring: null };
        if (jobEq().job !== j.n) bad.push([key, 'jobEq', jobEq().job]);
        for (const k of EQK) {
          const sls = slotsOfType(k), arm = /^[HBF]_/.test(k);
          const expAny = arm ? k.endsWith('_' + j.arm) : (k === 'NECK' || k === 'RING') ? true : (j.main.includes(k) || j.off.includes(k));
          n++; if (!!canUseType(k) !== expAny) bad.push([key, k, 'any']);
          for (const sl of ['main', 'off', 'head', 'body', 'feet', 'neck', 'ring']) {
            const exp = arm || k === 'NECK' || k === 'RING' ? (expAny && sls.includes(sl)) : sl === 'main' ? j.main.includes(k) : sl === 'off' ? j.off.includes(k) : false;
            n++; if (!!canUseType(k, sl) !== exp) bad.push([key, k, sl, 'canUseType']);
            const g = { u: 990001, id: tplId(k, 50), k, lv: 50, r: 0, p: 0, af: [], sock: [] };
            n++; if (!!canEquip(g, sl) !== exp) bad.push([key, k, sl, 'canEquip']);
          }
          if (!!eqJobs6(k).includes(j.n) !== expAny) bad.push([key, k, 'eqJobs6']);
        }
        if (!jobGearText6(key) || !/^武器：.+；防具：.+/.test(jobGearText6(key)) || jobGearText6(key) !== jobGearText6(j.n)) bad.push([key, 'jobGearText6', jobGearText6(key)]);
        /* 伺服器 wear 表一致 */
        const cl = EQK.filter(k => canUseType(k)).sort().join(), sv = (MKJ[key] || []).slice().sort().join();
        if (cl !== sv) bad.push([key, 'server MK_JOBS', cl, sv]);
      }
      T(`(1) 13 職業武器／防具相容：canUseType、canEquip、eqJobs6、jobGearText6、伺服器 MK_JOBS 與官方表一致（${n} 項判定）`, !bad.length && Object.keys(JOBS).length === 13 && V6.JOBEQ.length === 13 && Object.keys(MKJ).length === 13, bad.slice(0, 8));
      /* 等級與雙手規則 */
      reset('swordsman'); S.lv = 20;
      const hi = mk('SWORD', 21), lo = mk('SWORD', 20), gs = mk('GREATSWORD', 20), sh = mk('SHIELD', 20); S.gear.push(hi, lo, gs, sh);
      const a = [canEquip(hi, 'main'), canEquip(lo, 'main'), eqSet(gs, 'main'), canEquip(sh, 'off'), eqWhy6(sh, 'off'), eqSet(lo, 'main'), canEquip(sh, 'off'), eqSet(sh, 'off'), eqSet(gs, 'main'), S.eq.off];
      T('(1) 等級不足不能穿；雙手劍占用副手（盾牌不能裝、換雙手武器時副手自動卸下）；單手劍可搭配盾牌', a[0] === false && a[1] === true && a[2] === true && a[3] === false && /副手被占用/.test(a[4]) && a[5] && a[6] === true && a[7] && a[8] && a[9] === null, a);
      reset('mage'); S.lv = 50; const sh2 = mk('SHIELD', 10); S.gear.push(sh2);
      T('(1) 沒有副手的職業（法師）不能裝副手', !canEquip(sh2, 'off') && !canEquip(sh2), eqWhy6(sh2, 'off'));
    }
    /* (2)(3) 最低生成等級、有效模板數 */
    {
      const mins = EQK.map(k => [k, eqMin6(k)]);
      T('(2) 22 類最低生成等級：5 種轉職專屬 Lv.30，其餘 17 種 Lv.1', EQK.length === 22 && mins.every(([k, m]) => m === (ADVK.includes(k) ? 30 : 1)) && mins.filter(x => x[1] === 30).length === 5, mins);
      T('(2) 「只有轉職職業可用」的類型＝最低生成等級 30 的類型', EQK.every(k => eqAdvOnly6(k) === ADVK.includes(k)), EQK.filter(k => eqAdvOnly6(k)));
      let v = 0, x = 0; for (const k of EQK) for (let lv = 1; lv <= 100; lv++) eqGenOk6(k, lv) ? v++ : x++;
      T('(3) 有效生成模板 17×100＋5×71＝2055（不再生成 145）', v === 2055 && x === 145 && !eqGenOk6('AXE', 29) && eqGenOk6('AXE', 30) && !eqGenOk6('SWORD', 0) && !eqGenOk6('SWORD', 101) && !eqGenOk6('NOPE', 5), [v, x]);
    }
    /* (4)-(9) 掉落池大樣本 */
    const sample = (lv, rank, N) => { let req = 0, got = 0; const ill = [], adv = {}, lvs = {}; for (let i = 0; i < N; i++) { const r = dropGear6(lv, rank, { force: 1 }); req++; got += r.length; for (const g of r) { if (!eqGenOk6(g.k, g.lv) || (ADVK.includes(g.k) && !S.adv) || g.id !== tplId(g.k, g.lv)) ill.push(g.id); if (ADVK.includes(g.k)) { adv[g.k] = (adv[g.k] || 0) + 1; lvs[g.lv] = (lvs[g.lv] || 0) + 1 } } strip() } return { req, got, ill, adv, lvs, na: Object.values(adv).reduce((a, b) => a + b, 0) } };
    const sampleR = (N, p) => { let got = 0; const ill = [], adv = {}; let nul = 0; for (let i = 0; i < N; i++) { const g = rollGear(0, 0, 1, 0, p); if (!g) { nul++; continue } got++; if (!eqGenOk6(g.k, g.lv) || (ADVK.includes(g.k) && !S.adv)) ill.push(g.id); if (ADVK.includes(g.k)) adv[g.lv] = (adv[g.lv] || 0) + 1; strip() } return { got, nul, ill, adv, na: Object.values(adv).reduce((a, b) => a + b, 0) } };
    {
      reset('swordsman'); S.lv = 1;
      let a = sample(1, 'N', 3000), b = sampleR(3000);
      T('(4) 未轉職 Lv.1：dropGear6／rollGear 各 3000 次，0 件專屬類型、掉落不被取消', a.got === a.req && !a.ill.length && a.na === 0 && b.got === 3000 && !b.ill.length && b.na === 0 && dropPool6(1).length === 17, [a, b]);
      S.lv = 29; a = sample(29, 'N', 3000); b = sampleR(3000); const e = sample(29, 'E', 1500), bb = sample(29, 'B', 1500);
      T('(5) 未轉職 Lv.29（浮動到 30～31 也一樣）：N／E／B 與 rollGear 皆 0 件專屬類型', [a, e, bb].every(x => x.got === x.req && !x.ill.length && x.na === 0) && !b.ill.length && b.na === 0 && b.got === 3000, [a.ill, e.ill, bb.ill, b]);
      S.lv = 30; a = sample(30, 'N', 3000); b = sampleR(3000); const c = sample(60, 'B', 1500); S.lv = 100; const d = sample(100, 'N', 1500);
      T('(6) Lv.30 以上但未轉職：任何等級都只有 17 類', [a, c, d].every(x => x.got === x.req && !x.ill.length && x.na === 0) && b.na === 0 && b.got === 3000 && dropPool6(30).length === 17 && dropPool6(100).length === 17, [a.ill, c.ill, d.ill, b]);
    }
    {
      reset('ranger'); setJob('assassin', 40);
      const a = sample(40, 'N', 6000), b = sampleR(6000), e = sample(40, 'E', 2000), bb = sample(40, 'B', 2000);
      const share = a.na / a.got;   /* 22 類等機率 → 5/22≈0.227 */
      T('(7) 已轉職（Lv.40）：22 類都會出現、專屬類型占比約 5/22、沒有職業偏向、全部是合法模板', [a, e, bb].every(x => x.got === x.req && !x.ill.length) && !b.ill.length && b.got === 6000 && Object.keys(a.adv).length === 5 && share > .19 && share < .265 && b.na > 0 && dropPool6(40).length === 22, [share, a.adv, b.na]);
      S.lv = 60; const lo = sample(10, 'N', 3000), lo2 = sample(27, 'N', 3000), lo3 = sample(20, 'B', 1500);
      let rr = null; try { RUN = { area: 0 }; rr = sampleR(3000); } finally { RUN = null }
      T('(8) 已轉職回低等區（Lv.10／27 區、Lv.20 首領、低等區 rollGear）：最終等級 < 30，0 件專屬類型', [lo, lo2, lo3].every(x => x.got === x.req && !x.ill.length && x.na === 0) && rr && rr.got === 3000 && !rr.ill.length && rr.na === 0 && dropPool6(29).length === 17, [lo.ill, lo2.ill, lo3.ill, rr]);
      const x28 = sample(28, 'N', 6000), x29 = sample(29, 'N', 6000), x31 = sample(31, 'N', 6000), b29 = sample(29, 'B', 1500), b30 = sample(30, 'B', 1500);
      S.lv = 29; const r29 = sampleR(6000); S.lv = 31; const r31 = sampleR(6000);
      const lvOk = o => Object.keys(o).every(l => +l >= 30);
      T('(9) 等級浮動跨 30：以最終等級決定（28±2、29±2、31±2 的專屬類型全部 Lv.≥30；Lv.30 有出現；首領無浮動）', [x28, x29, x31, b29, b30].every(x => x.got === x.req && !x.ill.length) && lvOk(x28.lvs) && lvOk(x29.lvs) && lvOk(x31.lvs) && x28.lvs[30] > 0 && x29.lvs[30] > 0 && x29.lvs[31] > 0 && x31.lvs[30] > 0 && !x31.lvs[29] && b29.na === 0 && b30.na > 0
        && !r29.ill.length && lvOk(r29.adv) && r29.na > 0 && !r31.ill.length && lvOk(r31.adv) && r29.got === 6000 && r31.got === 6000, [x28.lvs, x29.lvs, x31.lvs, b29.na, b30.na, r29.adv, r31.adv]);
      /* 掉落機率本身不變：p 判定失敗才回 null／空陣列，合法池不會讓成功的掉落消失 */
      S.lv = 29; const rp = sampleR(4000, 50); let n = 0, g = 0; for (let i = 0; i < 4000; i++) { const r = dropGear6(29, 'N', { p: 50 }); n++; g += r.length; strip() }
      T('(9) 機率掉落（p=50%）：成功率仍約 50%（合法池不取消掉落）', Math.abs(rp.got / 4000 - .5) < .04 && Math.abs(g / n - .5) < .04 && !rp.ill.length, [rp.got, g]);
    }
    /* (10) 所有生成入口 */
    {
      reset('ranger'); setJob('assassin', 35); strip();
      const n0 = S.gear.length, bad = [];
      for (const k of ADVK) for (const lv of [1, 12, 29]) { if (addGear(tplId(k, lv), 2) !== null) bad.push(['addGear', k, lv]) }
      for (const id of ['NOPE_010', 'SWORD_000', 'SWORD_101', 'sword', '', null]) if (addGear(id, 0) !== null) bad.push(['addGear', id]);
      const okg = ADVK.map(k => addGear(tplId(k, 30), 1)).concat([addGear('SWORD_001', 0), addGear('AXE_100', 5)]);
      T('(10) addGear：低等專屬模板與非法 ID 回 null、不產生任何東西；Lv.30 專屬與一般模板正常', !bad.length && okg.every(g => g && eqGenOk6(g.k, g.lv)) && S.gear.length === n0 + 7, [bad, S.gear.length - n0]);
      strip(); const g0 = S.gold, n1 = S.gear.length;
      for (const k of ADVK) for (const lv of [1, 29]) ACT.buyGear(tplId(k, lv));
      /* v24.4：商店只賣「已解鎖區域、目前職業可用類型、等級＝min(角色等級, 該區上限)」的普通裝備。
         刺客 Lv.35、通關前三區 → 可買等級 10／20／30／35；專屬類型只有自己職業的、且只在 Lv.30 以上的區域 */
      S.cleared = { 0: 1, 1: 1, 2: 1 }; const myAdv = ADVK.filter(k => craftKs6().includes(k));
      const mid = [S.gold, S.gear.length]; for (const k of ADVK) for (const lv of [10, 20, 30, 35]) ACT.buyGear(tplId(k, lv)); ACT.buyGear('SWORD_005'); ACT.buyGear('RING_005'); ACT.buyGear('RING_036'); ACT.buyGear('RING_010');
      T('(10) buyGear：低等專屬模板不賣、不扣錢；自己職業的 Lv.30／35 專屬與一般模板可買；他職專屬、非商店等級不賣', mid[0] === g0 && mid[1] === n1 && myAdv.length >= 1 && S.gear.length === n1 + myAdv.length * 2 + 1 && S.gold < g0 && S.gear.slice(n1).every(g => eqGenOk6(g.k, g.lv) && g.r === 0 && craftKs6().includes(g.k) && [10, 30, 35].includes(g.lv)), [mid, S.gear.length - n1, myAdv]);
      /* craft6：製作等級＝角色等級 */
      const res = [];
      /* v24.3：製作類型必須屬於目前職業可用類型（由 craft6 驗證），所以每種專屬類型用對應的進階職業測；他職一律拒絕 */
      const jobOf = k => Object.keys(JOBS).find(key => { reset(JOBS[key].cls); setJob(key, 30); return craftKs6().includes(k) });
      for (const k of ADVK) { const jk = jobOf(k); if (!jk) { res.push([k, 'no job']); continue }
        const ok2 = Object.keys(JOBS).find(key => { reset(JOBS[key].cls); setJob(key, 30); return !craftKs6().includes(k) });
        reset(JOBS[ok2].cls); setJob(ok2, 30); strip(); { const c = craftCost(k, 30); S.items[c.ore] = 10; S.items[c.beast] = 10; S.gold = 1e7; SMCK = k; const n = S.gear.length; ACT.craft6(k + '|30'); if (S.gear.length !== n || S.items[c.ore] !== 10 || S.gold !== 1e7) res.push([k, 'other job crafted', ok2]) }
        reset(JOBS[jk].cls); setJob(jk, 30);
        for (const lv of [29, 30]) {
        strip(); S.lv = lv; const c = craftCost(k, lv); S.items[c.ore] = 10; S.items[c.beast] = 10; S.gold = 1e7; SMCK = k; const n = S.gear.length;
        try { ACT.craft6() } catch (e) { res.push([k, lv, 'throw', String(e)]) }
        const made = S.gear.length - n, used = 10 - S.items[c.ore];
        if (lv === 29 ? (made !== 0 || used !== 0 || S.gold !== 1e7) : (made !== 1 || used !== 4 || S.gear[S.gear.length - 1].id !== tplId(k, 30))) res.push([k, lv, made, used]);
      } }
      reset('swordsman'); setJob('swordsman', 29); strip(); S.lv = 29; { const c = craftCost('SWORD', 29); S.items[c.ore] = 10; S.items[c.beast] = 10; SMCK = 'SWORD'; const n = S.gear.length; ACT.craft6(); if (S.gear.length !== n + 1) res.push(['SWORD', 29]) }
      T('(10) craft6：5 種專屬類型 Lv.29 拒絕（不扣素材與金幣）、對應職業 Lv.30 成功、他職拒絕；一般類型 Lv.29 正常', !res.length, res);
      /* 起始裝備 */
      const st = [];
      for (const cls of Object.keys(CLS)) { reset(cls); const eq = Object.entries(S.eq).filter(x => x[1]); if (!eq.length || !S.gear.every(g => eqGenOk6(g.k, g.lv) && g.lv === 1 && !ADVK.includes(g.k)) || !eq.every(([sl, u]) => { const g = gearBy(u); return g && canUseType(g.k, sl) })) st.push([cls, S.gear.map(g => g.id)]) }
      T('(10) 起始裝備：所有職業（含雙劍士）都是合法 Lv.1 模板且可穿戴', !st.length && Object.keys(CLS).length === 5 && CLSV().length >= 4, st);
      /* 任務／事件／寶箱等固定獎勵路徑（force）與首領、精英：已在 (4)-(9) 以 N／E／B＋rollGear 驗證；pickType6（依職業挑選）也只會給合法類型 */
      reset('swordsman'); S.lv = 50; let ill = 0; for (let i = 0; i < 3000; i++) { const k = pickType6(); if (ADVK.includes(k)) ill++ }
      reset('ranger'); setJob('assassin', 20); let ill2 = 0; for (let i = 0; i < 3000; i++) { const k = pickType6(); if (ADVK.includes(k) && !eqGenOk6(k, S.lv)) ill2++ }
      T('(10) pickType6（未轉職）不會挑到專屬類型', ill === 0, [ill, ill2]);
    }
    /* 既有低等專屬裝備相容 */
    {
      reset('ranger'); setJob('assassin', 35); strip();
      const gem = Object.keys(ITEMS).find(k => /^GEM\d/.test(k));
      const old = () => ({ u: S.uid++, id: 'DAGGER_012', k: 'DAGGER', lv: 12, r: 3, p: 5, af: rollAffixes('DAGGER', 12, 3), sock: [gem], set: null, my: null, lock: false });
      const a = old(), b = old(), c = { u: S.uid++, id: 'AXE_005', r: 1 }; S.gear.push(a, b, c);
      const nm = gearName(a), v = MV.gear(a.u), v3 = MV.gear(c.u);
      T('既有 DAGGER Lv.12 +5（詞條＋寶石）：名稱與詳情正常，不是未知裝備；缺 k 的舊物件（AXE_005）也能辨識', nm && !/未知/.test(nm) && / \+5$/.test(nm) && v.t === nm && !/未知裝備/.test(v.b) && /裝備資訊/.test(v.b) && /可使用職業：刺客/.test(v.b) && /需完成轉職/.test(v.b) && /需求等級：Lv\.12/.test(v.b) && /鑲嵌孔/.test(v.b) && /綁定狀態：可交易/.test(v.b) && !/未知/.test(v3.t) && c.k === 'AXE' && c.lv === 5 && GEAR['DAGGER_012'] && tplOf('DAGGER_012'), [nm, v.t, v3.t]);
      ACT.equip(a.u + '|main'); const e1 = S.eq.main === a.u; ACT.equip(b.u + '|off'); const e2 = S.eq.off === b.u; let st = null; try { st = stats() } catch (e) { }
      T('既有低等匕首：刺客可裝備到主手與副手，能力計算正常', e1 && e2 && st && st.HP > 0, [e1, e2]);
      ACT.unequip('off'); ACT.unequip('main');
      const g0 = S.gold, ps = gearSell(a); ACT.sellGear(a.u);
      const sold = !gearBy(a.u) && S.gold === g0 + ps && ps >= 1;
      const z = zoneOf(12), m0 = S.items[matId(z, 5)] || 0, gm0 = S.items[gem] || 0; ACT.dis(b.u);
      T('既有低等匕首：可出售（照價）、可分解（強化石＋寶石退回）', sold && !gearBy(b.u) && (S.items[matId(z, 5)] || 0) === m0 + DISST[3] && (S.items[gem] || 0) === gm0 + 1, [sold, ps, S.items[matId(z, 5)], S.items[gem]]);
      /* 未轉職的角色持有：看得到、說明原因、不會壞 */
      reset('swordsman'); S.lv = 20; const d = old(); S.gear.push(d); const v2 = MV.gear(d.u);
      T('未轉職角色持有低等匕首：詳情正常並說明不能裝備的原因', !/未知/.test(v2.t) && /不能裝備：劍士不能使用「匕首」/.test(v2.b) && /需完成轉職（刺客專用）/.test(v2.b), v2.b.slice(0, 200));
      d.bind = 1; const v4 = MV.gear(d.u); T('綁定狀態文字：g.bind → 已綁定（不可交易）', /綁定狀態：已綁定（不可交易）/.test(v4.b) && !/綁定狀態：可交易/.test(v4.b));
      const sw = S.gear.find(g => g.k === 'SWORD'), v5 = MV.gear(sw.u), ri = mk('RING', 1); S.gear.push(ri); const v6 = MV.gear(ri.u), gsw = mk('GREATSWORD', 5); S.gear.push(gsw); const v7 = MV.gear(gsw.u);
      T('裝備資訊：單手劍（劍士、騎士、雙劍士／不需要轉職／主手或副手）、戒指（全部職業）、雙手劍（占用副手）', /可使用職業：劍士、騎士、雙劍士/.test(v5.b) && /是否需要轉職：不需要/.test(v5.b) && /主手或副手/.test(v5.b) && /可使用職業：全部職業/.test(v6.b) && /可使用職業：劍士、狂戰士/.test(v7.b) && /副手會被占用/.test(v7.b), [v5.b.match(/裝備資訊.*?<\/div>/), v7.b.match(/裝備資訊.*?<\/div>/)]);
    }
    /* 交易所詳情 */
    if (typeof mkGearHtml === 'function') {
      const dg = { u: 7, id: 'DAGGER_030', k: 'DAGGER', lv: 30, r: 2, p: 0, af: [], sock: [null], set: null, my: null, lock: false };
      reset('swordsman'); S.lv = 20; const s0 = JSON.stringify(S); let h = mkGearHtml(dg);
      T('交易所詳情：未轉職 Lv.20 看 Lv.30 匕首 → 不可穿戴、需完成轉職、需要 Lv.30、可以購買但不能穿、可交易；存檔不被改動', /不可穿戴/.test(h) && /可使用職業：刺客/.test(h) && /需求等級：Lv\.30/.test(h) && /是否需要轉職：需完成轉職/.test(h) && /你現在能否穿戴：不能（需完成轉職；劍士不能使用「匕首」；需要 Lv\.30（目前 Lv\.20）/.test(h) && /尚未轉職也可以購買，但完成轉職前不能穿戴/.test(h) && /仍然可以購買/.test(h) && /綁定狀態：可交易/.test(h) && JSON.stringify(S) === s0, h.slice(0, 900));
      reset('ranger'); setJob('assassin', 35); h = mkGearHtml(dg);
      T('交易所詳情：刺客 Lv.35 看 Lv.30 匕首 → 可穿戴', /class="tag ok">可穿戴/.test(h) && /你現在能否穿戴：可以/.test(h) && !/尚未轉職也可以購買/.test(h) && !/穿戴限制/.test(h), h.slice(0, 600));
      S.lv = 25; h = mkGearHtml(dg); T('交易所詳情：刺客 Lv.25 → 只差等級', /你現在能否穿戴：不能（需要 Lv\.30（目前 Lv\.25））/.test(h), h.slice(0, 600));
      reset('swordsman'); S.lv = 60; const gem = Object.keys(ITEMS).find(k => /^GEM\d/.test(k)), my = Object.keys(MYX)[0];
      const rich = { u: 9, id: 'B_HEAVY_040', k: 'B_HEAVY', lv: 40, r: 5, p: 9, af: rollAffixes('B_HEAVY', 40, 5), sock: [gem, gem], set: 'SET01', my, lock: false };
      h = mkGearHtml(rich);
      T('交易所詳情：+9 神話（詞條、2 顆寶石、套裝、神話）全部顯示', /強化 \+9/.test(h) && /稀有度：神話・強化 \+9/.test(h) && /詞條/.test(h) && (h.match(/◆ /g) || []).length === 2 && h.includes(ITEMS[gem].n) && h.includes(SETX.SET01.n) && h.includes('神話【' + MYX[my].n + '】') && /可使用職業：劍士、騎士、狂戰士、聖殿騎士/.test(h) && /你現在能否穿戴：可以/.test(h) && rich.af.length === 5, h.slice(0, 500));
      /* 上架選單不列綁定裝備 */
      strip(); const fr = mk('RING', 10, 2), bd = mk('RING', 10, 3, { bind: 1 }); S.gear.push(fr, bd); MKT.pick = 'gear'; const pv = mkPickView();
      T('上架選單：綁定裝備不列出（並說明有幾件沒有列出）', pv.includes('gear|' + fr.u + '"') && !pv.includes('gear|' + bd.u + '"') && /綁定的裝備不能上架/.test(pv) && /件沒有列出/.test(pv), pv.slice(0, 300));
    } else T('交易所詳情（market24.js 未載入）', false);
    /* 圖鑑 */
    {
      const exp = { swordsman: 80, mage: 60, ranger: 60, cleric: 60, knight: 70, berserker: 68, dual: 60, archmage: 60, warlock: 66, sniper: 60, assassin: 58, bishop: 60, templar: 68 }, bad = [];
      for (const key in JOBS) { reset(JOBS[key].cls); setJob(key, 50); const d = dexGear(); if (d.length !== exp[key] || !d.every(id => { const t = tplOf(id); return eqGenOk6(t.k, t.lv + 9) && GEAR[id] }) || new Set(d).size !== d.length) bad.push([key, d.length]) }
      T('圖鑑分母：每個職業只列目前會生成的模板（專屬類型從「21～30」那格起，共 8 格；Lv.30 計入）', !bad.length, bad);
      reset('swordsman'); setJob('berserker', 50); dexInit(); S.dex.g.AXE_001 = 1; S.dex.g.AXE_011 = 1; S.dex.g.AXE_021 = 1; /* v24.1.1：021 格現在在清單內 */ S.dex.gr = { AXE_001: 3 }; S.ach.dexga = 1; S.ach.dexg = 1;
      let html = '', err = null; DEXTAB = 'g'; try { html = vDex().b } catch (e) { err = String(e) }
      const cnt0 = /裝備 (\d+)\/(\d+)/.exec(html);
      const all = dexGear(), A = id => ACH.find(a => a.id === id);
      const half0 = A('dexg').c(), full0 = A('dexga').c();
      for (const id of all.slice(0, Math.ceil(all.length / 2))) S.dex.g[id] = 1; const half1 = A('dexg').c();
      for (const id of all) S.dex.g[id] = 1; const full1 = A('dexga').c(); checkAch(); let html2 = ''; try { html2 = vDex().b } catch (e) { err = String(e) } DEXTAB = 'm';
      T('圖鑑：已登錄但不在清單內的紀錄（AXE_001 等）保留、畫面不壞；成就用新分母（68）；已取得的成就保留', !err && typeof html === 'string' && html.length > 50 && S.dex.g.AXE_001 === 1 && S.dex.g.AXE_021 === 1 && S.dex.gr.AXE_001 === 3 && !all.includes('AXE_001') && !all.includes('AXE_011') && all.includes('AXE_021') && all.includes('AXE_031') && all.length === 68 && !half0 && !full0 && half1 && full1 && S.ach.dexga === 1 && S.ach.dexg === 1 && cnt0 && cnt0[1] === '3' && cnt0[2] === '68' && html2.includes('裝備 68/68') && (html.match(/class="item /g) || []).length === 68, [err, all.length, half0, full0, half1, full1, cnt0]);
      /* Lv.30 的專屬裝備照常入包（圖鑑鍵記在 021 格，不在清單內也不影響） */
      reset('ranger'); setJob('assassin', 35); const g = addGear('DAGGER_030', 0), g2 = addGear('DAGGER_031', 0);
      T('Lv.30／31 匕首入包：圖鑑紀錄正常寫入、Lv.30 就計入圖鑑（21～30 格）', g && g2 && S.dex.g.DAGGER_021 === 1 && S.dex.g.DAGGER_031 === 1 && dexGear().includes('DAGGER_021') && dexGear().includes('DAGGER_031') && !dexGear().includes('DAGGER_011') && !dexGear().includes('DAGGER_001'));
    }
  } catch (e) { T('測試執行例外', false, String(e && e.stack || e).slice(0, 500)) }
  finally { Math.random = rnd0 }
  return JSON.stringify(out);
}

/* 伺服器的職業→類型表（tools/rank_server.py MK_JOBS） */
function serverJobs() {
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'rank_server.py'), 'utf8'), m = /MK_JOBS = \{[^\n]*\n([\s\S]*?)\n\}/.exec(src), o = {};
  if (m) for (const l of m[1].split('\n')) { const x = /^\s*'(\w+)':\s*(\[.*\]),?\s*$/.exec(l); if (x) o[x[1]] = JSON.parse(x[2]) }
  return o;
}

require(path.join(ROOT, '_load.js'))().then(({ W, errs }) => {
  W.eval("ACT.pickSex('m');ACT.pickCls('swordsman');document.querySelector('#nm').value='T';ACT.start();try{STORY=null}catch(e){}");
  const res = JSON.parse(W.eval('(' + inPage.toString() + ')(' + JSON.stringify(serverJobs()) + ')'));
  for (const [n, c, i] of res) ok(n, c, i === null ? undefined : i);
  ok('頁面載入與測試過程沒有腳本錯誤', !errs.length, errs);
  console.log(`\n${fail ? 'FAILED' : 'ALL OK'}  ${pass}/${pass + fail}`);
  process.exit(fail ? 1 : 0);
}).catch(e => { console.error(e); process.exit(1) });
