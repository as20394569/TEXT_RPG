/* ====== 3.2.12 手機觸控：太小的按鈕加大點擊範圍（只在觸控裝置生效，桌機外觀不變）
   檢查結果（360×740 手機尺寸）：右上「設定」36×19、視窗關閉 × 36×24、寵物／背包篩選小標籤高度 21～26 → 加大到至少 34～40。 ====== */
(function(){try{const st=document.createElement('style');st.textContent=`
@media (pointer:coarse){
 .hud-r .set{min-height:34px;min-width:44px;padding:6px 10px}
 .sheet-h .x{min-width:44px;min-height:40px;font-size:22px}
 .chips .chip{min-height:34px;padding:6px 12px}
 .fchips button{min-height:36px;min-width:44px}
 .btn.sm{min-height:34px}
 .gsec .row .btn.sm{padding-top:6px;padding-bottom:6px}
}`;document.head.appendChild(st)}catch(e){}})();
