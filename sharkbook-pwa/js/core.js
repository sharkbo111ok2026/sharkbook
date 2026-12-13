/* 小鲨记账 · 核心工具层 */
(function () {
  'use strict';

  const { APP_INFO } = window.AppData;
  const S = {
    month: currentMonth(),
    statsKind: 'expense',
    search: { q: '', kind: 'all' },
    calendar: { month: currentMonth(), selected: todayISO() },
    giftFilter: 'all',
    draft: null,
    pickerYear: new Date().getFullYear(),
    route: { name: 'home', id: null, query: {} },
    deferredPrompt: null,
    confirmResolve: null
  };

  /* ---------- 日期 ---------- */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function currentMonth() {
    const d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }
  function monthLabel(month, withYear) {
    const parts = month.split('-');
    return (withYear === false ? '' : parts[0] + '年') + Number(parts[1]) + '月';
  }
  function shiftMonth(month, delta) {
    const parts = month.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1 + delta, 1);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }
  function daysInMonth(month) {
    const parts = month.split('-').map(Number);
    return new Date(parts[0], parts[1], 0).getDate();
  }
  function weekdayCN(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    return '周' + '日一二三四五六'.charAt(d.getDay());
  }
  function dateLabel(dateStr) {
    const p = dateStr.split('-');
    return Number(p[1]) + '月' + Number(p[2]) + '日 ' + weekdayCN(dateStr);
  }
  function shortDate(dateStr) {
    const p = dateStr.split('-');
    return Number(p[1]) + '月' + Number(p[2]) + '日';
  }
  function isToday(dateStr) { return dateStr === todayISO(); }
  function isFuture(dateStr) { return dateStr > todayISO(); }
  function pad0(n) { return n < 10 ? '0' + n : '' + n; }

  /* ---------- 杂项 ---------- */
  function h(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }
  function hexA(hex, alpha) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
    if (!m) return 'rgba(154,165,177,' + alpha + ')';
    return 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + alpha + ')';
  }
  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function typeLabel(type) {
    return type === 'income' ? '收入' : type === 'transfer' ? '转账' : '支出';
  }
  function vibrate(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) { /* ignore */ }
  }
  function icon(name, cls) {
    return `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  const ICONS = {
    list: '<path d="M8.5 6h12M8.5 12h12M8.5 18h12"/><circle cx="4" cy="6" r="1.1" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1.1" fill="currentColor" stroke="none"/>',
    chart: '<path d="M3.5 3.5v17h17"/><path d="M18 17V9.5M12.5 17V5.5M7 17v-4"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10.5h18"/><circle cx="17" cy="14.5" r="1.2" fill="currentColor" stroke="none"/>',
    coins: '<ellipse cx="12" cy="6.5" rx="7" ry="3.2"/><path d="M5 6.5v5.2c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2V6.5"/><path d="M5 11.7v5.2c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2v-5.2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.4-3.6 3.6-5.4 7.5-5.4s7.1 1.8 7.5 5.4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M8 14.5h.01M12 14.5h.01M16 14.5h.01M8 18h.01M12 18h.01"/>',
    chevronLeft: '<path d="m15 5-7 7 7 7"/>',
    chevronRight: '<path d="m9 5 7 7-7 7"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    close: '<path d="M6 6 18 18M18 6 6 18"/>',
    trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1.2 13h9.6L18 7M10 11v5.5M14 11v5.5"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    arrowDown: '<path d="M12 4v15m0 0 5.5-5.5M12 19l-5.5-5.5"/>',
    swap: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
    download: '<path d="M12 3v11m0 0 4.5-4.5M12 14 7.5 9.5M4 20h16"/>',
    upload: '<path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M4 20h16"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9 6.3 6.3M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
    tag: '<path d="M20.5 12.5 12 21l-8.5-8.5V4H13l7.5 8.5Z"/><circle cx="8" cy="8" r="1.3"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6 15h3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    shield: '<path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
    sparkles: '<path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9 12 3.5Z"/>',
    cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5 4 4 0 0 1 18 18H7Z"/>',
    gift: '<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M3 13h18M12 9v12"/><path d="M12 9C10.5 5 8 4.6 6.8 5.7 5.6 6.8 6.4 9 9 9h3ZM12 9c1.5-4 4-4.4 5.2-3.3C18.4 6.8 17.6 9 15 9h-3Z"/>',
    install: '<rect x="4" y="2.5" width="16" height="19" rx="3.5"/><path d="M10.5 18.5h3"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    more: '<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
    trend: '<path d="m3 16 6-6 4 4 8-8"/><path d="M15 6h6v6"/>'
  };

  /* 小鲨鱼吉祥物 */
  function shark(cls) {
    return `<svg class="shark ${cls || ''}" viewBox="0 0 220 170" fill="none" aria-hidden="true">
      <ellipse cx="112" cy="152" rx="72" ry="7" fill="rgba(14,124,114,.10)"/>
      <path d="M44 92C28 78 16 70 6 68c6 14 8 28 6 42 12 0 24-8 34-18z" fill="#0E9E93"/>
      <path d="M52 94c4-24 30-42 62-42h30c26 0 46 16 52 38 2 7-4 12-11 12H66c-10 0-16-4-14-8z" fill="url(#sharkBody)"/>
      <path d="M108 54c8-22 22-34 38-36-4 14-2 28 6 40z" fill="#0B8B82"/>
      <path d="M96 112c10 16 22 24 36 26-9-9-13-17-14-26z" fill="#0B8B82"/>
      <circle cx="174" cy="88" r="5.6" fill="#083D39"/>
      <circle cx="176" cy="86" r="1.8" fill="#fff"/>
      <path d="M168 104c8 5 17 4 23-2" stroke="#0B8B82" stroke-width="3" stroke-linecap="round"/>
      <path d="M140 72c-4 8-4 18 0 26M150 70c-4 9-4 20 0 29M160 70c-4 9-4 19 0 28" stroke="#CFF3EE" stroke-width="3" stroke-linecap="round" opacity=".9"/>
      <defs>
        <linearGradient id="sharkBody" x1="70" y1="50" x2="170" y2="122" gradientUnits="userSpaceOnUse">
          <stop stop-color="#2ED3BC"/><stop offset="1" stop-color="#12A99C"/>
        </linearGradient>
      </defs>
    </svg>`;
  }

  /* ---------- 界面通用 ---------- */
  let toastTimer = null;
  function toast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
  }

  function closeSheet(immediate) {
    const layer = document.getElementById('layer');
    if (!layer) return;
    if (S.confirmResolve) {
      const fn = S.confirmResolve;
      S.confirmResolve = null;
      fn(false);
    }
    if (!layer.classList.contains('open')) return;
    layer.classList.remove('show');
    if (immediate) {
      layer.classList.remove('open');
      layer.innerHTML = '';
    } else {
      setTimeout(() => {
        layer.classList.remove('open');
        layer.innerHTML = '';
      }, 230);
    }
    document.body.classList.remove('sheet-open');
  }

  function openSheet(opts) {
    const layer = document.getElementById('layer');
    if (!layer) return;
    closeSheet(true);
    layer.innerHTML = `<div class="sheet-backdrop" data-action="sheet-close"></div>
      <div class="sheet ${opts.className || ''}" role="dialog" aria-modal="true" aria-label="${h(opts.title || '')}">
        <div class="sheet-grab" data-action="sheet-close"></div>
        ${opts.title ? `<div class="sheet-head"><h3>${h(opts.title)}</h3><button class="icon-btn" data-action="sheet-close" aria-label="关闭">${icon('close')}</button></div>` : ''}
        <div class="sheet-body">${opts.body || ''}</div>
        ${opts.foot ? `<div class="sheet-foot">${opts.foot}</div>` : ''}
      </div>`;
    layer.classList.add('open');
    document.body.classList.add('sheet-open');
    requestAnimationFrame(() => layer.classList.add('show'));
    if (opts.onMount) opts.onMount(layer, S);
  }

  function confirmDialog(title, message, confirmLabel) {
    return new Promise((resolve) => {
      S.confirmResolve = null;
      openSheet({
        title: title,
        className: 'sheet-confirm',
        body: `<p class="confirm-text">${h(message)}</p>`,
        foot: `<button class="btn ghost" data-action="confirm-cancel">取消</button>
               <button class="btn danger-solid" data-action="confirm-ok">${h(confirmLabel || '确定')}</button>`
      });
      S.confirmResolve = resolve;
    });
  }

  function downloadFile(filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function pickFile(accept, callback) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept || '';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      input.remove();
      if (file && callback) callback(file);
    });
    document.body.appendChild(input);
    input.click();
  }

  function applyTheme() {
    const settings = window.Store.db.settings;
    let theme = settings.theme || 'light';
    if (theme === 'auto') {
      theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.accent = settings.accent || 'mint';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0B1211' : '#12A594');
    return theme;
  }

  window.UI = {
    S: S,
    h: h,
    icon: icon,
    shark: shark,
    hexA: hexA,
    clamp: clamp,
    pad2: pad2,
    pad0: pad0,
    todayISO: todayISO,
    currentMonth: currentMonth,
    monthLabel: monthLabel,
    shiftMonth: shiftMonth,
    daysInMonth: daysInMonth,
    weekdayCN: weekdayCN,
    dateLabel: dateLabel,
    shortDate: shortDate,
    isToday: isToday,
    isFuture: isFuture,
    typeLabel: typeLabel,
    vibrate: vibrate,
    toast: toast,
    openSheet: openSheet,
    closeSheet: closeSheet,
    confirm: confirmDialog,
    downloadFile: downloadFile,
    pickFile: pickFile,
    applyTheme: applyTheme,
    app: APP_INFO
  };
})();
