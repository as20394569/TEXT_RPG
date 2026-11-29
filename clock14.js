/* 統一時間：客戶端日期以伺服器時間為準（子代理 B2）。契約見 docs/AUTHORITATIVE_CONTRACT.md §8
   - 只在線上權威角色（AUTH.on）且已取得伺服器時間（ONL.cfg.time）時生效；單機、伺服器視窗（__AUTHW）完全不介入
   - 邏輯中（AUTH.inL>0）的 Date 由 auth10 固定為 AUTH.now，這裡不改
   - 邏輯外的 Date（例如 render() 內的每日判定）＝本機時間＋（ONL.cfg.time-ONL.cfg.at），與 auth10 的 authNow 相同，跨午夜時與伺服器同一天
   - ONL.cfg.at 由 onlCfg 以 Date.now() 記錄；這裡把它校正回真實本機時間，authNow 與偏移量都不會被重複加上 */
(function () {
  if (window.__AUTHW || typeof AUTH === 'undefined') return;
  const D = window.Date;   /* auth10 的 AD：邏輯中回傳 AUTH.now，邏輯外回傳真實時間 */
  let seen = null, lastO = 0;
  const off = () => {
    try {
      const c = typeof ONL !== 'undefined' ? ONL.cfg : null;
      if (c !== seen) { seen = c; if (c && c.at) c.at -= lastO; }   /* 新的 cfg：at 是用上一次回傳的時間記的 → 扣回真實時間 */
      if (!AUTH.on || AUTH.worker || AUTH.inL > 0 || !c || !c.time || !c.at) return (lastO = 0);
      return (lastO = c.time - c.at);
    } catch (e) { return (lastO = 0); }
  };
  class CD extends D {
    constructor(...a) { if (!a.length) { const o = off(); if (o) { super(D.now() + o); return; } } super(...a); }
    static now() { const o = off(); return D.now() + o; }
  }
  window.Date = CD;
  AUTH.clockOff = off;
  /* onlCfg 的快取判斷改用真實經過時間（at 已是真實時間） */
  try {
    const _c = onlCfg;
    onlCfg = function (force) {
      off();
      if (!force && typeof ONL !== 'undefined' && ONL.cfg && ONL.cfg.at && AUTH_DN() - ONL.cfg.at < 120e3) return Promise.resolve(ONL.cfg);
      return Promise.resolve(_c.apply(this, arguments)).then(r => { off(); return r; });
    };
  } catch (e) {}
})();
