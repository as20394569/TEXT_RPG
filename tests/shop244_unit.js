/* v24.4 蜜可：消耗品製作（製藥）／商店區域自由選擇／每日特殊寶石固定價
   執行：node tests/shop244_unit.js            （jsdom，離線；不開任何連接埠；需專案根目錄的 _load.js）
        node tests/shop244_unit.js --table    （另外印出 10 區×4 種的配方損益表 JSON） */
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) { pass++; console.log('  ok  ' + n) } else { fail++; console.log('FAIL  ' + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')) } };

function inPage() {
  const out = [], T = (n, c, i) => out.push([n, !!c, i === undefined ? null : i]);
  ACT.pickSex('m'); ACT.pickCls('swordsman'); document.querySelector('#nm').value = 'T'; ACT.start(); try { STORY = null } catch (e) { }
  const snap = () => JSON.stringify([S.gold, S.items, S.gear.length, (S.npc || {}).sp || null]);
  const setLv = (lv, cl) => { S.lv = lv; S.cleared = {}; for (let i = 0; i < cl; i++)S.cleared[i] = 1; SHZ8 = null; B = null; RUN = null };
  const open = t => { MODAL = null; ACT.tab('town'); openM('shop'); ACT.shTab(t) };   /* 不經 ACT.fac：保留已選區域 */
  const btns = a => [...document.querySelectorAll('#modal [data-a="' + a + '"]')].map(e => e.dataset.v);
  const C = NPC8CFG.brew, table = [];

  /* ---------- 1) 配方數值：40 種全部核算 ---------- */
  {
    const bad = [];
    for (let z = 0; z < 10; z++)for (let k = 1; k <= 4; k++) {
      const id = consId(z, k), I = brewInfo8(id), P = ITEMS[id].price, SP = sellPrice(id), o = I.out;
      const M = I.mats.reduce((a, [m, q]) => a + sellPrice(m) * q, 0), MB = I.mats.reduce((a, [m, q]) => a + shopOfferRaw(m) * q, 0);
      const row = { z, zn: zoneN6(z), k, id, n: ITEMS[id].n, out: o, mats: I.mats.map(([m, q]) => ITEMS[m].n + '×' + q).join('＋'), matSell: M, matBuy: MB, fee: I.fee, shop: P * o, sell: SP * o,
        selfCost: M + I.fee, save: P * o - (M + I.fee), savePct: Math.round((1 - (M + I.fee) / (P * o)) * 100), craftSellVsMat: SP * o - I.fee - M, buyMatCraftSell: SP * o - MB - I.fee, buyMatCraftVsShop: MB + I.fee - P * o, craftSellNet: SP * o - I.fee };
      table.push(row);
      if (!(row.save > 0)) bad.push(['自採製作不比買便宜', id]);
      if (!(row.savePct >= 20)) bad.push(['自採節省不到 20%', id, row.savePct]);
      if (!(row.craftSellVsMat <= 0)) bad.push(['製作後賣出比直接賣素材賺', id, row.craftSellVsMat]);
      if (!(row.buyMatCraftSell < 0)) bad.push(['買素材→製作→賣藥有利潤', id, row.buyMatCraftSell]);
      if (!(row.buyMatCraftVsShop >= 0)) bad.push(['買素材製作比直接買藥便宜', id, row.buyMatCraftVsShop]);
      if (!(I.fee >= Math.ceil(P * o * .05))) bad.push(['製作費低於 5%', id]);
      if (!(SP < P)) bad.push(['賣價不低於買價', id]);
      if (!I.mats.some(([m]) => m === matId(z, 2))) bad.push(['配方沒有用到草藥', id]);
      if (!I.mats.every(([m]) => m.slice(0, 5) === matId(z, 1).slice(0, 5))) bad.push(['用到別區素材', id]);
    }
    function shopOfferRaw(m) { return Math.round(ITEMS[m].sell * NPC8CFG.shop.matMul) }
    T('配方 40 種：自採省 ≥20%、製作後賣出不比賣素材賺、買素材製作賣出虧損、買素材製作不比買藥便宜、都用到同區草藥', !bad.length && table.length === 40, bad.slice(0, 6));
    T('配方設定在 NPC8CFG.brew（batch／out／rec／fee 10 區×4 種）', JSON.stringify(C.batch) === '[1,5,10]' && C.out.length === 10 && C.fee.length === 10 && C.fee.every(r => r.length === 4 && r.every(x => Number.isInteger(x) && x > 0)) && [1, 2, 3, 4].every(k => Array.isArray(C.rec[k])));
    T('沒有新增道具：成品都是既有 40 種區域消耗品', table.every(r => /^IT\d{3}$/.test(r.id) && ITEMS[r.id].use) && Object.keys(ITEMS).filter(k => /^IT\d{3}$/.test(k)).length === 40);
  }

  /* ---------- 2) 等級矩陣 ---------- */
  {
    const M = [[1, 0, [0]], [10, 0, [0]], [11, 0, [0]], [11, 1, [0, 1]], [14, 0, [0]], [14, 1, [0, 1]], [20, 1, [0, 1]], [20, 2, [0, 1]], [29, 2, [0, 1, 2]], [30, 2, [0, 1, 2]], [30, 3, [0, 1, 2]], [50, 0, [0]], [50, 2, [0, 1, 2]], [50, 4, [0, 1, 2, 3, 4]], [100, 3, [0, 1, 2, 3]], [100, 9, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]], [100, 10, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]];
    const bad = [], rows = [];
    for (const [lv, cl, zs] of M) {
      setLv(lv, cl); S.gold = 1e9; S.gear = S.gear.filter(g => Object.values(S.eq).includes(g.u)); const top = zs[zs.length - 1], tag = 'Lv' + lv + '/通關' + cl;
      if (JSON.stringify(shopZones8()) !== JSON.stringify(zs)) bad.push([tag, '區域', shopZones8()]);
      if (shopZone8() !== top) bad.push([tag, '預設不是最高已解鎖區']);
      for (const t of ['item', 'mat', 'brew', 'weapon', 'armor']) {
        open(t); const zb = btns('shZone8').map(Number); if (JSON.stringify(zb) !== JSON.stringify(zs)) bad.push([tag, t, '區域按鈕', zb]);
        const h = document.querySelector('#modal').innerHTML.replace(/<[^>]+>/g, ''); if (/undefined|NaN/.test(h)) bad.push([tag, t, 'undefined/NaN']);
      }
      const gl = {};
      for (const z of zs) {
        ACT.shZone8(String(z)); open('item'); const it = btns('buyN8').map(v => v.split('|')[0]).filter((v, i, a) => a.indexOf(v) === i);
        if (JSON.stringify(it) !== JSON.stringify([1, 2, 3, 4].map(k => consId(z, k)))) bad.push([tag, 'item z' + z, it]);
        open('mat'); const mt = btns('buyN8').map(v => v.split('|')[0]).filter(v => /^MAT/.test(v)).filter((v, i, a) => a.indexOf(v) === i);
        if (JSON.stringify(mt) !== JSON.stringify([1, 2, 3, 4, 5].map(k => matId(z, k)))) bad.push([tag, 'mat z' + z, mt]);
        const sp = btns('buySp8'); if (sp[1] !== '1|' + z) bad.push([tag, '每日強化石區域', sp]);
        open('brew'); const bw = btns('brew8').map(v => v.split('|')[0]).filter((v, i, a) => a.indexOf(v) === i); if (JSON.stringify(bw) !== JSON.stringify([1, 2, 3, 4].map(k => consId(z, k)))) bad.push([tag, 'brew z' + z, bw]);
        const L = Math.min(lv, (z + 1) * 10); gl[z] = L; if (shopGearLv8(z) !== L || L < z * 10 + 1) bad.push([tag, '裝備等級 z' + z, shopGearLv8(z)]);
        open('weapon'); const w = btns('buyGear'); open('armor'); const a = btns('buyGear'); const all = w.concat(a);
        if (!all.length || !all.every(id => { const t = tplOf(id); return t && t.lv === L && eqGenOk6(t.k, t.lv) && craftKs6().includes(t.k) })) bad.push([tag, '裝備清單 z' + z, all]);
        /* 買一件：成功、等級正確、普通品質、扣對的錢 */
        const id = w[0], t = tplOf(id), g0 = S.gold, n0 = S.gear.length; ACT.buyGear(id); const g = S.gear[S.gear.length - 1];
        if (!(S.gear.length === n0 + 1 && g.lv === L && g.k === t.k && g.r === 0 && g.shop8 === 1 && g0 - S.gold === Math.round(basePrice(L) * slotPm(t.k)))) bad.push([tag, '買裝備 z' + z, id]);
      }
      /* 未解鎖區域：全部入口都拒絕 */
      for (let z = 0; z < 10; z++) {
        if (zs.includes(z)) continue; const s0 = snap();
        for (let k = 1; k <= 4; k++) { S.items[matId(z, 2)] = 99; S.items[matId(z, 3)] = 99; S.items[matId(z, 4)] = 99; const s1 = snap(); ACT.buyN8(consId(z, k) + '|1'); ACT.buyItem(consId(z, k)); ACT.brew8(consId(z, k) + '|1'); if (snap() !== s1 || buyN8(consId(z, k), 1).ok || brew8(consId(z, k), 1).ok || shopOffer8(consId(z, k)) != null) bad.push([tag, '未解鎖可買/可做', consId(z, k)]); delete S.items[matId(z, 2)]; delete S.items[matId(z, 3)]; delete S.items[matId(z, 4)] }
        for (let k = 1; k <= 5; k++) { ACT.buyN8(matId(z, k) + '|1'); if (shopOffer8(matId(z, k)) != null) bad.push([tag, '未解鎖素材', matId(z, k)]) }
        ACT.buySp8('1|' + z); ACT.shZone8(String(z)); if (shopZone8() !== top) bad.push([tag, '可選到未解鎖區', z]);
        const L = Math.min(100, (z + 1) * 10), k0 = craftKs6()[0]; if (L > lv || !zs.some(q => shopGearLv8(q) === L)) { ACT.buyGear(tplId(k0, L)); ACT.buyGear(tplId(k0, z * 10 + 1)) }
        if (snap() !== s0) bad.push([tag, '未解鎖區域有東西被改 z' + z])
      }
      /* 超過角色等級、非商店等級的裝備 */
      { const s0 = snap(), k0 = craftKs6()[0]; for (const L of [lv + 1, lv - 1, 1, 5, 100, 0, 101]) { if (L < 1 || L > 100 || zs.some(q => shopGearLv8(q) === L)) continue; ACT.buyGear(tplId(k0, L)) } if (snap() !== s0) bad.push([tag, '非商店等級裝備可買']) }
      /* 補給：買最高已解鎖區域的藥 */
      { S.items = {}; S.sup7 = { tHp: 2, tMp: 1 }; const n = supRestock8(0), ks = Object.keys(S.items).sort(); if (n !== 3 || JSON.stringify(ks) !== JSON.stringify([consId(top, 1), consId(top, 2)])) bad.push([tag, '補給', ks]) }
      rows.push({ lv, cleared: cl, zones: zs.join(''), def: top, gearLv: zs.map(z => zoneN6(z).slice(-2) + ':' + gl[z]).join(' ') });
    }
    T('等級矩陣（Lv.1/10/11/14/20/29/30/50/100＋等級超前但未解鎖）：區域按鈕、預設區、道具／素材／製藥／裝備清單、未解鎖全拒絕、補給', !bad.length, bad.slice(0, 8));
    out.push(['__matrix', true, rows]);
  }

  /* ---------- 3) 購買入口驗證 ---------- */
  {
    setLv(14, 1); S.gold = 100000; S.items = {}; open('item');
    const k = consId(1, 1), p = ITEMS[k].price; ACT.buyN8(k + '|5'); T('合法批量購買：×5 扣 5 倍價、得 5 個', S.items[k] === 5 && S.gold === 100000 - p * 5);
    ACT.buyN8(consId(0, 2) + '|10'); T('已解鎖低等區（草原）不因升級消失：Lv.14 仍可買草原藥', S.items[consId(0, 2)] === 10);
    ACT.buyItem(k); T('舊入口 buyItem：合法商品可買 1 個', S.items[k] === 6);
    const bad = [];
    for (const v of [k + '|0', k + '|-1', k + '|1.5', k + '|2', k + '|3', k + '|11', k + '|99', k + '|100', k + '|1e1', k + '|999999999', k + '| 5', k + '|５', k, k + '|', '|5', 'IT999|1', 'IT000|1', 'IT115|1', 'GEM01|1', 'MAT016|1', 'MAT026|1', 'gem_r|1', 'stone|1', 'dust|1', '__proto__|1', 'constructor|1', 'toString|1', consId(2, 1) + '|1', matId(2, 5) + '|1', 'null|1', 'undefined|1', 'SWORD_014|1']) { const s0 = snap(); let th = null; try { ACT.buyN8(v) } catch (e) { th = String(e) } if (snap() !== s0 || th) bad.push([v, th]) }
    for (const v of ['GEM01', 'MAT016', 'gem_r', 'stone', 'dust', 'potion', 'IT999', '__proto__', 'constructor', null, undefined, 3, -1, {}, consId(2, 1), consId(9, 4), 'hp', 'IT001']) { const s0 = snap(); let th = null; try { ACT.buyItem(v) } catch (e) { th = String(e) } if (snap() !== s0 || th) bad.push(['buyItem', String(v), th]) }
    for (const n of [0, -1, 1.5, 2, 99, 100, NaN, Infinity, '5', null]) { const s0 = snap(); const r = buyN8(k, n); if (r.ok || snap() !== s0) bad.push(['buyN8()', String(n)]) }
    T('偽造拒絕（buyN8／buyItem）：負數、小數、非批次數量、超大數量、不存在 ID、寶石、首領印記、舊制道具、未解鎖區域、原型鍵', !bad.length, bad.slice(0, 8));
    S.gold = p * 5 - 1; const s0 = snap(); ACT.buyN8(k + '|5'); T('金幣不足：不扣錢、不給道具', snap() === s0);
    S.gold = 100000; const badG = [];
    for (const id of ['STAFF_014', 'BOW_014', 'H_CLOTH_014', 'AXE_030', 'SWORD_015', 'SWORD_013', 'SWORD_020', 'SWORD_100', 'SWORD_000', 'SWORD_101', 'SWORD_14', 'SWORD_0014', 'NOPE_014', 'sword', '', null, undefined, 14, 'SWORD_014|2', '__proto___014']) { const s1 = snap(); let th = null; try { ACT.buyGear(id) } catch (e) { th = String(e) } if (snap() !== s1 || th) badG.push([String(id), th]) }
    T('buyGear 偽造拒絕：他職類型、進階專屬、高於角色等級、非商店等級、未解鎖區域等級、不存在模板', !badG.length, badG);
    { const n0 = S.gear.length; ACT.buyGear('SWORD_014'); ACT.buyGear('SWORD_010'); const a = S.gear.slice(n0); T('buyGear 合法：Lv.14（森林＝min(14,20)）與 Lv.10（草原＝min(14,10)）', a.length === 2 && a[0].lv === 14 && a[1].lv === 10 && a.every(g => g.r === 0 && g.shop8 === 1), a.map(g => g.lv)) }
    { const keep = S.gear.slice(); while (S.gear.length < 100) S.gear.push(Object.assign({}, keep[keep.length - 1], { u: 900000 + S.gear.length })); const s1 = snap(); ACT.buyGear('SWORD_014'); T('背包已滿（100）：不能買裝備、不扣錢', snap() === s1 && S.gear.length === 100); S.gear = keep }
    /* 進階職業：專屬類型只在等級達 30 的區域出現 */
    { S.adv = 'berserker'; S.lv = 35; S.cleared = { 0: 1, 1: 1, 2: 1 }; SHZ8 = null; const ks = craftKs6(); const hasAxe = ks.includes('AXE'); const res = {}; for (const z of shopZones8()) { ACT.shZone8(String(z)); open('weapon'); res[z] = btns('buyGear') }
      const s1 = S.gear.length; ACT.buyGear('AXE_020'); ACT.buyGear('AXE_010'); const mid = S.gear.length; ACT.buyGear('AXE_030'); ACT.buyGear('AXE_035');
      T('進階專屬類型（巨斧）：Lv.10／20 的區域不賣，Lv.30／35 的區域可買', !hasAxe || (!res[0].some(x => /^AXE/.test(x)) && !res[1].some(x => /^AXE/.test(x)) && res[2].includes('AXE_030') && res[3].includes('AXE_035') && mid === s1 && S.gear.length === s1 + 2), [hasAxe, res, S.gear.length - s1]); S.adv = ''; S.gear = S.gear.slice(0, s1) }
  }

  /* ---------- 4) 製藥 ---------- */
  {
    setLv(14, 1); S.gold = 1000; S.items = {}; const h0 = matId(0, 2), c0 = matId(0, 3), b0 = matId(0, 4), h1 = matId(1, 2), c1 = matId(1, 3), b1 = matId(1, 4);
    Object.assign(S.items, { [h0]: 40, [c0]: 20, [b0]: 20, [h1]: 40, [c1]: 20, [b1]: 20 }); open('brew');
    const F = C.fee, O = C.out;
    ACT.brew8(consId(1, 1) + '|1'); T('生命藥：森林草藥 2＋製作費 → 森林生命藥', S.items[h1] === 38 && S.items[consId(1, 1)] === O[1] && S.gold === 1000 - F[1][0], [S.items, S.gold]);
    ACT.brew8(consId(1, 2) + '|5'); T('魔力藥 ×5：草藥 5＋魔晶 5＋製作費×5', S.items[h1] === 33 && S.items[c1] === 15 && S.items[consId(1, 2)] === 5 * O[1] && S.gold === 1000 - F[1][0] - 5 * F[1][1]);
    { const g = S.gold; ACT.brew8(consId(0, 3) + '|10'); T('淨化劑 ×10（草原）：草藥 20＋魔晶 10、產量照 out', S.items[h0] === 20 && S.items[c0] === 10 && S.items[consId(0, 3)] === 10 * O[0] && S.gold === g - 10 * F[0][2]) }
    { const g = S.gold; ACT.brew8(consId(0, 4) + '|1'); T('守護藥：草藥 1＋獸材 1', S.items[h0] === 19 && S.items[b0] === 19 && S.items[consId(0, 4)] === O[0] && S.gold === g - F[0][3]) }
    const bad = [], k = consId(1, 1);
    for (const v of [k + '|0', k + '|-1', k + '|1.5', k + '|2', k + '|3', k + '|11', k + '|99', k + '|1e1', k + '|999999999', k, k + '|', k + '|x', 'IT999|1', 'IT000|1', 'IT025|1', 'IT020|1', 'IT115|1', 'GEM01|1', 'MAT012|1', 'ING01|1', 'gem_r|1', '__proto__|1', consId(2, 1) + '|1', consId(9, 4) + '|10', 'it021|1', null, undefined, 5, {}]) { const s0 = snap(); let th = null; try { ACT.brew8(v) } catch (e) { th = String(e) } if (snap() !== s0 || th) bad.push([String(v), th]) }
    for (const n of [0, -1, 1.5, 2, 100, NaN, Infinity, '5', null, undefined]) { const s0 = snap(); const r = brew8(k, n); if (r.ok || snap() !== s0) bad.push(['brew8()', String(n)]) }
    T('製藥偽造拒絕：負數、小數、非批次數量、超大數量、不存在 ID、非消耗品、未解鎖區域', !bad.length, bad.slice(0, 8));
    /* 資源不足：任何一項不夠都完全不扣 */
    { S.items[h1] = 9; const s0 = snap(); ACT.brew8(consId(1, 1) + '|5'); const a = snap() === s0; S.items[h1] = 40; S.items[c1] = 4; const s1 = snap(); ACT.brew8(consId(1, 3) + '|5'); const b = snap() === s1; S.items[c1] = 20; S.gold = F[1][0] * 5 - 1; const s2 = snap(); ACT.brew8(consId(1, 1) + '|5'); const c = snap() === s2;
      delete S.items[b1]; S.gold = 1000; const s3 = snap(); ACT.brew8(consId(1, 4) + '|1'); const d = snap() === s3; S.items[b1] = 20;
      T('資源不足（第一種素材／第二種素材／金幣／完全沒有）：都不扣任何東西', a && b && c && d, [a, b, c, d]) }
    { S.items[h1] = 2; S.gold = F[1][0]; ACT.brew8(consId(1, 1) + '|1'); T('剛好夠：成功，素材用完後不留 0 的欄位、金幣歸 0', !(h1 in S.items) && S.gold === 0) }
    /* 按鈕狀態與提示 */
    { S.items[h1] = 3; S.gold = 100000; SHZ8 = 1; open('brew'); const dis = v => { const e = document.querySelector('#modal [data-a="brew8"][data-v="' + v + '"]'); return e ? e.disabled : null }; const txt = document.querySelector('#modal').textContent;
      T('介面：素材夠的批次才可按；顯示需要、持有、缺少與製作費', dis(consId(1, 1) + '|1') === false && dis(consId(1, 1) + '|5') === true && dis(consId(1, 1) + '|10') === true && /持有 3/.test(txt) && /製作費 \d+ G/.test(txt) && btns('brew8').length === 12, txt.slice(60, 260));
      S.items[h1] = 1; open('brew'); T('介面：不足時顯示「缺少 1」', /缺少 1/.test(document.querySelector('#modal').textContent)) }
    /* 冒險中 */
    { S.items[h1] = 40; S.gold = 100000; const res = {}; for (const m of ['run', 'battle']) { if (m === 'run') RUN = { area: 0, step: 0 }; else B = { hp: 1 }; const s0 = snap(); ACT.brew8(consId(1, 1) + '|1'); ACT.buyN8(consId(1, 1) + '|1'); ACT.buyItem(consId(1, 1)); ACT.buySp8('0'); ACT.buySp8('1|1'); ACT.buyGear('SWORD_014'); res[m] = snap() === s0 && brew8(consId(1, 1), 1).ok === false; RUN = null; B = null }
      T('冒險／戰鬥中：製藥、購買、特殊商品、買裝備全部拒絕', res.run && res.battle, res) }
    /* 套利實測：買素材→製作→賣出；自採→製作→賣出 vs 直接賣素材 */
    { const loss = []; setLv(100, 10); for (let z = 0; z < 10; z++)for (let kk = 1; kk <= 4; kk++) { S.items = {}; S.gold = 1e7; const id = consId(z, kk), I = brewInfo8(id); for (const [m, q] of I.mats) for (let i = 0; i < q; i++)ACT.buyN8(m + '|10'); ACT.brew8(id + '|10'); const n = S.items[id] || 0; for (let i = 0; i < n; i++)sellItemDo(id, 1); const net = S.gold - 1e7; if (!(net < 0) || n !== 10 * I.out || Object.keys(S.items).length) loss.push([id, net, n]) }
      T('實測套利：買素材（×3）→製作 ×10→全部賣出，40 種全部虧損', !loss.length, loss.slice(0, 5)) }
  }

  /* ---------- 5) 每日特殊商品 ---------- */
  {
    const D0 = Date.now, setDay = ms => { Date.now = () => ms }; const t1 = 1796000000000;
    try {
      setDay(t1); const P = NPC8CFG.shop.special.gemPrice, prices = [];
      for (const [lv, cl] of [[1, 0], [10, 0], [14, 1], [30, 2], [50, 4], [100, 9]]) { setLv(lv, cl); S.npc = { v: 1 }; S.gold = 1e6; open('mat'); const e = document.querySelector('#modal [data-a="buySp8"][data-v="0"]'); prices.push(parseInt(e.textContent)) }
      T('每日特殊寶石：任何等級都是固定 ' + P + ' G', P === 100 && prices.every(x => x === P), prices);
      setLv(50, 4); S.npc = { v: 1 }; S.gold = 1000; S.items = {}; open('mat'); const gid = spList8(4)[0].k;
      ACT.buySp8('0'); const a = [S.gold, S.items[gid], S.npc.sp.b[0]]; ACT.buySp8('0'); ACT.buySp8('0');
      T('寶石每日限購 1：第二次起不扣錢、不給', a[0] === 900 && a[1] === 1 && a[2] === 1 && S.gold === 900 && S.items[gid] === 1 && /^GEM(0[1-9]|10)$/.test(gid), [a, S.gold, gid]);
      T('售罄後按鈕停用', document.querySelector('#modal [data-a="buySp8"][data-v="0"]').disabled === true);
      /* 強化石：三個名額不分區域共用；價格照選定區域 */
      ACT.buySp8('1|4'); ACT.buySp8('1|0'); ACT.buySp8('1|2'); const g3 = S.gold; ACT.buySp8('1|4'); ACT.buySp8('1|0'); ACT.buySp8('1|1'); ACT.buySp8('1');
      T('每日強化石：可選已解鎖區域，3 個名額各區共用（換區不會多出名額）', S.items[matId(4, 5)] === 1 && S.items[matId(0, 5)] === 1 && S.items[matId(2, 5)] === 1 && !S.items[matId(1, 5)] && S.gold === g3 && g3 === 900 - 3 * (ITEMS[matId(4, 5)].sell + ITEMS[matId(0, 5)].sell + ITEMS[matId(2, 5)].sell) && S.npc.sp.b[1] === 3, [S.items, S.gold]);
      const bad = []; S.npc.sp = { d: day8(), b: {} }; S.gold = 1e6;
      for (const v of ['2', '-1', '0|4', '0.5', '1|5', '1|9', '1|-1', '1|x', '1|4|4', '1|04', '01', '', null, undefined, {}, '1e0', ' 0', '0 ', 'GEM01', 'a']) { const s0 = snap(); let th = null; try { ACT.buySp8(v) } catch (e) { th = String(e) } if (snap() !== s0 || th) bad.push([String(v), th]) }
      T('特殊商品偽造拒絕：不存在的格子、未解鎖區域、亂格式', !bad.length, bad);
      /* 重登／重新載入：紀錄在存檔內 */
      S.npc.sp = { d: day8(), b: { 0: 1, 1: 3 } }; const j = JSON.stringify(S); S = JSON.parse(j); SHZ8 = null; open('mat'); const s0 = snap(); ACT.buySp8('0'); ACT.buySp8('1|4');
      T('重新載入存檔（等同重新登入）：限購紀錄跟著存檔，不會重置', snap() === s0);
      S.npc.sp.b = { 0: -5, 1: -9 }; { const s1 = snap(); ACT.buySp8('0'); ACT.buySp8('1|4'); T('竄改成負數的限購計數：拒絕', snap() === s1) }
      S.npc.sp.b = { 0: 1, 1: 3 }; setDay(t1 - 86400e3 * 0 - 3600e3); T('同一天內時間往回一小時：仍是同一天、仍售罄', (() => { const s1 = snap(); ACT.buySp8('0'); return snap() === s1 || day8() !== S.npc.sp.d })());
      setDay(t1 + 86400e3); open('mat'); const g = S.gold; ACT.buySp8('0'); T('隔天（伺服器日期換日）才重置：可再買 1 顆', S.gold === g - 100 && S.npc.sp.b[0] === 1 && S.npc.sp.d === day8());
      /* 舊存檔：沒有 S.npc／沒有 sp／sp 格式壞掉 */
      const oks = []; for (const npc of [undefined, null, { v: 1 }, { v: 1, sp: null }, { v: 1, sp: { d: 'x' } }, { v: 1, sp: 5 }, { v: 1, sp: { d: day8() } }, { v: 1, sp: { d: day8(), b: null } }]) { S.npc = npc; S.gold = 1000; S.items = {}; SHZ8 = null; let th = null; try { open('mat'); open('brew'); open('item'); open('weapon'); open('mat'); ACT.buySp8('0') } catch (e) { th = String(e) } oks.push(!th && S.gold === 900 && S.npc.sp.b[0] === 1) }
      T('舊存檔（沒有 S.npc、沒有 sp、sp 格式不完整）：頁面正常、可購買、欄位自動補上', oks.every(Boolean), oks);
    } finally { Date.now = D0 }
    S.npc = { v: 1 }; delete S.sup7; SHZ8 = 7; setLv(1, 0); SHZ8 = 7; let th = null; try { open('item') } catch (e) { th = String(e) } T('介面選到的區域失效（SHZ8 指向未解鎖）：自動回到最高已解鎖區域', !th && shopZone8() === 0 && btns('buyN8')[0] === consId(0, 1) + '|1');
    for (const v of ['x', '-1', '10', '1.5', '', null]) ACT.shZone8(v); T('shZone8 亂值：不影響', shopZone8() === 0);
    setLv(50, 4); ACT.tab('town'); ACT.fac('shop'); ACT.shTab('item'); ACT.shZone8('1'); const z1 = shopZone8(); ACT.shTab('mat'); const z2 = shopZone8(); ACT.closeM(); ACT.fac('shop'); T('選區在商店各分頁間保留；重新走進商店回到預設（最高已解鎖區域）', z1 === 1 && z2 === 1 && shopZone8() === 4, [z1, z2, shopZone8()]);
  }
  out.push(['__table', true, table]);
  return out;
}

require(path.join(ROOT, '_load.js'))().then(({ W, errs }) => {
  const res = W.eval('(' + inPage.toString() + ')()');
  let table = null, matrix = null;
  for (const [n, c, i] of res) { if (n === '__table') { table = i; continue } if (n === '__matrix') { matrix = i; continue } ok(n, c, i) }
  ok('頁面載入沒有錯誤', errs.length === 0, errs.slice(0, 3));
  if (process.argv.includes('--table')) console.log('TABLE ' + JSON.stringify(table) + '\nMATRIX ' + JSON.stringify(matrix));
  console.log(`\n${pass} 通過／${fail} 失敗`); process.exit(fail ? 1 : 0);
}).catch(e => { console.error(e); process.exit(2) });
