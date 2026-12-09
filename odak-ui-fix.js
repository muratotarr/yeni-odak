/* ============================================================
   odak-ui-fix.js — Yeni Odak v8.2 arayüz düzeltme katmanı
   odak-engine.js'den SONRA yüklenmeli.
   Motoru veya veriyi değiştirmez; yalnızca #ok8 içindeki
   düzeni host CSS çakışmalarından korur.
   ============================================================ */
(function () {
    'use strict';

    var CSS = [
        /* ---- 1. Sert sıfırlama: host CSS'in konumlandırmasını iptal et ---- */
        '#ok8, #ok8 *{position:static !important;float:none !important;clear:none !important;',
        'transform:none !important;animation:none !important;transition:none !important;',
        'box-sizing:border-box !important;height:auto !important;min-height:0 !important;',
        'max-height:none !important;inset:auto !important;}',

        /* ---- 2. Temel kap ---- */
        '#ok8{display:block !important;width:100% !important;max-width:1100px;margin:0 auto;',
        'padding:4px 0 48px;font-size:14px;line-height:1.5;}',

        /* ---- 3. Konumlandırma gereken birkaç eleman geri açılır ---- */
        '#ok8 .card,#ok8 .tk,#ok8 .kpi,#ok8 .pb{position:relative !important;}',
        '#ok8 .tk:before{position:absolute !important;}',

        /* ---- 4. Başlık ---- */
        '#ok8 .phead{display:flex !important;flex-wrap:wrap;align-items:flex-end;',
        'justify-content:space-between;gap:14px;margin-bottom:20px;}',
        '#ok8 .phead h2{font-size:23px;font-weight:800;letter-spacing:-.03em;margin:0 0 4px;}',
        '#ok8 .phead p{color:var(--muted,#6b7280);font-size:12.5px;margin:0;max-width:720px;line-height:1.5;}',
        '#ok8 .pha{display:flex !important;gap:8px;flex-wrap:wrap;}',

        /* ---- 5. Kart ---- */
        '#ok8 .card{display:block !important;background:var(--surface,#fff);',
        'border:1px solid var(--border,#e5e7eb);border-radius:16px;padding:18px;overflow:visible !important;}',
        '#ok8 .ch{display:flex !important;align-items:center;justify-content:space-between;',
        'gap:10px;flex-wrap:wrap;margin-bottom:12px;}',
        '#ok8 .ct{font-size:14px;font-weight:800;letter-spacing:-.01em;}',

        /* ---- 6. Izgaralar ---- */
        '#ok8 .g{display:grid !important;gap:14px;}',
        '#ok8 .g2{grid-template-columns:repeat(2,minmax(0,1fr));}',
        '#ok8 .g4{grid-template-columns:repeat(4,minmax(0,1fr));}',
        '@media(max-width:900px){#ok8 .g2,#ok8 .g4{grid-template-columns:1fr !important;}}',

        /* ---- 7. KPI ---- */
        '#ok8 .kpi{display:block !important;background:var(--surface,#fff);',
        'border:1px solid var(--border,#e5e7eb);border-radius:14px;padding:14px;}',
        '#ok8 .kl{font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.07em;',
        'color:var(--muted,#6b7280);margin-bottom:6px;}',
        '#ok8 .kv{font-size:24px;font-weight:800;letter-spacing:-.03em;line-height:1.1;}',
        '#ok8 .kt{font-size:11px;color:var(--muted,#6b7280);margin-top:4px;}',

        /* ---- 8. Sekme çubuğu ---- */
        '#ok8 .seg{display:flex !important;gap:4px;background:var(--surface2,#f4f4f6);',
        'border:1px solid var(--border,#e5e7eb);border-radius:12px;padding:3px;',
        'flex-wrap:wrap;margin-bottom:16px;}',
        '#ok8 .seg button{display:block !important;flex:1 1 auto;min-width:72px;padding:9px 10px;',
        'border:0;border-radius:9px;background:transparent;cursor:pointer;',
        'font:inherit;font-size:12.5px;font-weight:750;color:var(--muted,#6b7280);}',
        '#ok8 .seg button:hover{background:rgba(91,76,245,.08);}',
        '#ok8 .seg button.on{background:var(--grad,linear-gradient(135deg,#5b4cf5,#8b7cff));color:#fff;}',

        /* ---- 9. Soru blokları (ekrandaki asıl bozulma) ---- */
        '#ok8 .qb{display:block !important;padding:16px 0 !important;',
        'border-top:1px solid var(--border,#e5e7eb);overflow:visible !important;}',
        '#ok8 .qb:first-of-type{border-top:0;}',
        '#ok8 .qt{display:block !important;font-size:13.5px;font-weight:750;',
        'margin:0 0 8px !important;line-height:1.45 !important;}',
        '#ok8 .hint{display:block !important;font-size:11.5px;color:var(--muted,#6b7280);',
        'margin:0 0 10px !important;line-height:1.45 !important;}',

        /* ---- 10. Girdi alanları ---- */
        '#ok8 .inp{display:block !important;width:100% !important;max-width:240px;',
        'padding:10px 12px;border:1px solid var(--border,#e5e7eb);border-radius:10px;',
        'background:var(--surface2,#f4f4f6);color:inherit;font:inherit;font-size:13px;}',
        '#ok8 select.inp{max-width:160px;}',
        '#ok8 .inp:focus{outline:2px solid rgba(91,76,245,.35);outline-offset:1px;}',

        /* ---- 11. Seçenek butonları ---- */
        '#ok8 .row{display:flex !important;gap:7px;flex-wrap:wrap;align-items:center;}',
        '#ok8 .opt{display:inline-flex !important;align-items:center;justify-content:center;',
        'padding:9px 15px;border:1px solid var(--border,#e5e7eb);border-radius:10px;',
        'background:var(--surface2,#f4f4f6);color:inherit;cursor:pointer;',
        'font:inherit;font-size:12.5px;font-weight:700;white-space:nowrap;}',
        '#ok8 .opt:hover{border-color:#5b4cf5;}',
        '#ok8 .opt.on{background:var(--grad,linear-gradient(135deg,#5b4cf5,#8b7cff));',
        'color:#fff;border-color:transparent;}',

        /* ---- 12. Görev kartları ---- */
        '#ok8 .tk{display:block !important;border-radius:14px;padding:13px 13px 12px 17px;',
        'background:var(--surface2,#f4f4f6);border:1px solid var(--border,#e5e7eb);',
        'margin-bottom:9px;overflow:hidden !important;}',
        '#ok8 .tk:before{content:"";left:0;top:0;bottom:0;width:4px;',
        'background:var(--tc,#5b4cf5);}',
        '#ok8 .tkt{display:block !important;font-weight:800;font-size:13.5px;line-height:1.4;}',
        '#ok8 .tkm{display:block !important;color:var(--muted,#6b7280);font-size:12px;margin:3px 0 7px;}',
        '#ok8 .tkw{display:block !important;font-size:11.5px;color:var(--muted,#6b7280);',
        'background:var(--accentBg,rgba(91,76,245,.07));border-radius:9px;',
        'padding:8px 10px;margin-bottom:9px;line-height:1.45;}',
        '#ok8 .vd{display:block !important;font-size:11.5px;font-weight:700;color:#5b4cf5;',
        'margin-bottom:6px;word-break:break-word;line-height:1.4;}',

        /* ---- 13. Küçük butonlar ---- */
        '#ok8 .mini{display:inline-flex !important;align-items:center;border:0;cursor:pointer;',
        'border-radius:9px;padding:7px 12px;font:inherit;font-size:11.5px;font-weight:800;}',
        '#ok8 .mini.ok{background:var(--okBg,rgba(16,185,129,.12));color:var(--ok,#0f9d6e);}',
        '#ok8 .mini.wn{background:var(--warnBg,rgba(245,158,11,.14));color:var(--warn,#b45309);}',
        '#ok8 .mini.pp{background:var(--grad,linear-gradient(135deg,#5b4cf5,#8b7cff));color:#fff;}',
        '#ok8 .mini.gy{background:var(--surface,#fff);color:var(--muted,#6b7280);',
        'border:1px solid var(--border,#e5e7eb);}',

        /* ---- 14. Rozet ---- */
        '#ok8 .chip{display:inline-flex !important;align-items:center;gap:4px;',
        'padding:3px 9px;border-radius:99px;font-size:10.5px;font-weight:800;',
        'background:var(--surface2,#f4f4f6);color:var(--muted,#6b7280);',
        'border:1px solid var(--border,#e5e7eb);white-space:nowrap;}',
        '#ok8 .chip.c-ok{background:rgba(16,185,129,.12);color:#0f9d6e;border-color:transparent;}',
        '#ok8 .chip.c-b{background:rgba(239,68,68,.12);color:#dc2626;border-color:transparent;}',
        '#ok8 .chip.c-w{background:rgba(245,158,11,.14);color:#b45309;border-color:transparent;}',
        '#ok8 .chip.c-a{background:rgba(91,76,245,.10);color:#5b4cf5;border-color:transparent;}',
        '#ok8 .chip.c-i{background:var(--surface2,#f4f4f6);color:var(--muted,#6b7280);}',

        /* ---- 15. İlerleme çubuğu ---- */
        '#ok8 .pb{display:block !important;height:9px !important;min-height:9px !important;',
        'border-radius:99px;background:var(--border,#e5e7eb);overflow:hidden !important;}',
        '#ok8 .pb i{display:block !important;height:9px !important;min-height:9px !important;',
        'border-radius:99px;transition:width .7s cubic-bezier(.22,.61,.36,1) !important;}',

        /* ---- 16. Uyarı kutuları ---- */
        '#ok8 .warnbox,#ok8 .badbox{display:block !important;border-radius:12px;padding:13px;',
        'font-size:12.5px;line-height:1.5;margin-bottom:16px;}',
        '#ok8 .warnbox{border:1px solid var(--warn,#f59e0b);background:var(--warnBg,rgba(245,158,11,.1));}',
        '#ok8 .badbox{border:1px solid var(--bad,#ef4444);background:var(--badBg,rgba(239,68,68,.09));}',

        /* ---- 17. Tablo ---- */
        '#ok8 .tw{display:block !important;width:100%;overflow-x:auto !important;}',
        '#ok8 table{width:100%;border-collapse:collapse;font-size:12.5px;}',
        '#ok8 th,#ok8 td{text-align:left;padding:9px 10px;',
        'border-bottom:1px solid var(--border,#e5e7eb);vertical-align:middle;}',
        '#ok8 th{font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;',
        'color:var(--muted,#6b7280);font-weight:800;}',

        /* ---- 18. Boş durum ve genel butonlar ---- */
        '#ok8 .empty{display:block !important;padding:26px;text-align:center;',
        'color:var(--muted,#6b7280);font-size:12.5px;}',
        '#ok8 .btn{display:inline-flex !important;align-items:center;justify-content:center;',
        'gap:6px;padding:10px 16px;border:0;border-radius:11px;cursor:pointer;',
        'font:inherit;font-size:13px;font-weight:750;}',
        '#ok8 .btn.sm{padding:7px 12px;font-size:12px;}',
        '#ok8 .btn-p{background:var(--grad,linear-gradient(135deg,#5b4cf5,#8b7cff));color:#fff;}',
        '#ok8 .btn-g{background:var(--surface2,#f4f4f6);color:inherit;',
        'border:1px solid var(--border,#e5e7eb);}',

        /* ---- 19. Dar ekran ---- */
        '@media(max-width:620px){',
        '#ok8 .phead{flex-direction:column;align-items:flex-start;}',
        '#ok8 .seg button{min-width:0;flex:1 1 30%;font-size:11.5px;padding:8px 6px;}',
        '#ok8 .card{padding:14px;}',
        '#ok8 .inp{max-width:100%;}',
        '}'
    ].join('');

    function injectStyles() {
        var old = document.getElementById('ok8-ui-fix');
        if (old) old.parentNode.removeChild(old);
        var el = document.createElement('style');
        el.id = 'ok8-ui-fix';
        el.textContent = CSS;
        document.head.appendChild(el);   // en sona eklenir, host CSS'i ezer
    }

    /* Her render sonrası stil etiketinin hâlâ en sonda olduğundan emin ol */
    function keepLast() {
        var el = document.getElementById('ok8-ui-fix');
        if (el && el !== document.head.lastElementChild) document.head.appendChild(el);
    }

    function selfCheck() {
        var problems = [];

        if (!window.OK8) problems.push('odak-engine.js yüklenmemiş (window.OK8 yok). index.html\'de script satırını ve dosya adını kontrol et.');
        if (!window.ODAK_VIDEOS) problems.push('videos.js yüklenmemiş (window.ODAK_VIDEOS yok). Dosya adı "videos.js" mi, script satırı doğru mu?');
        if (window.O8 && window.OK8) problems.push('Eski odak8 motoru hâlâ yüklü (window.O8 var). index.html\'den <script id="odak8"> bloğunu sil, iki motor aynı anda çalışmamalı.');
        if (typeof window.genWeek === 'function' && !window.genWeek.__ok8disabled) problems.push('Eski genWeek() hâlâ aktif; motor onu devre dışı bırakamamış.');

        if (window.ODAK_VIDEOS) {
            var exp = { 'AYT Matematik': 63, 'AYT Fizik': 177, 'AYT Kimya': 71, 'AYT Biyoloji': 101 };
            var total = 0;
            Object.keys(exp).forEach(function (k) {
                var list = window.ODAK_VIDEOS[k];
                if (!Array.isArray(list)) { problems.push(k + ' listesi yok.'); return; }
                total += list.length;
                if (list.length !== exp[k]) problems.push(k + ': ' + list.length + ' kayıt, beklenen ' + exp[k] + '.');
            });
            if (total === 412) {
                console.log('%c ui-fix: katalog 412/412 kayıt, arayüz düzeltmesi aktif ',
                    'background:#10b981;color:#fff;padding:2px 6px;border-radius:4px');
            }
        }

        if (problems.length) {
            console.group('%c Yeni Odak kurulum uyarıları ', 'background:#f59e0b;color:#fff;padding:2px 6px;border-radius:4px');
            problems.forEach(function (p) { console.warn('• ' + p); });
            console.groupEnd();
        } else {
            console.log('%c ui-fix: kurulum temiz, uyarı yok ',
                'background:#5b4cf5;color:#fff;padding:2px 6px;border-radius:4px');
        }
    }

    function boot() {
        injectStyles();

        /* render her çalıştığında stil sırasını koru */
        if (typeof window.render === 'function' && !window.render.__ok8styled) {
            var original = window.render;
            var wrapped = function () {
                var r = original.apply(this, arguments);
                keepLast();
                return r;
            };
            wrapped.__ok8styled = true;
            wrapped.__original = original;
            window.render = wrapped;
        }

        setTimeout(selfCheck, 400);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();