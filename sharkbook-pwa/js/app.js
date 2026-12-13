/* 小鲨记账 · 应用主控 */
(function () {
  'use strict';

  const U = window.UI;
  const S = U.S;
  const { h, icon } = U;
  const store = window.Store;

  let viewEl, layerEl, tabbarEl;
  let currentKey = null;
  let searchTimer = null;

  /* ---------- 草稿 ---------- */
  function defaultCatId(type) {
    const cats = store.db.categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense'));
    const prefer = type === 'income' ? 'salary' : 'food';
    if (cats.some((c) => c.id === prefer)) return prefer;
    return cats[0] ? cats[0].id : null;
  }

  function makeDraft(type, date) {
    const accounts = store.db.accounts;
    return {
      type: type || 'expense',
      expr: '',
      categoryId: defaultCatId(type || 'expense'),
      accountId: accounts[0] ? accounts[0].id : null,
      toAccountId: accounts[1] ? accounts[1].id : accounts[0] ? accounts[0].id : null,
      date: date || store.todayISO(),
      time: store.nowTime(),
      note: '',
      editingId: null,
      justEquals: false
    };
  }

  function draftFromTx(tx) {
    return {
      type: tx.type,
      expr: (tx.amount / 100).toFixed(2),
      categoryId: tx.categoryId || defaultCatId(tx.type),
      accountId: tx.accountId,
      toAccountId: tx.toAccountId || (store.db.accounts.find((a) => a.id !== tx.accountId) || {}).id,
      date: tx.date,
      time: tx.time || '12:00',
      note: tx.note || '',
      editingId: tx.id,
      justEquals: false
    };
  }

  function getDraft(route) {
    if (route.name === 'edit') {
      const tx = store.getTransaction(route.id);
      if (!tx) return null;
      if (!S.draft || S.draft.editingId !== tx.id) S.draft = draftFromTx(tx);
      return S.draft;
    }
    if (!S.draft || S.draft.editingId) S.draft = makeDraft('expense', route.query && route.query.date);
    return S.draft;
  }

  function syncDraftNote() {
    const el = document.getElementById('noteInput');
    if (el && S.draft) S.draft.note = el.value.slice(0, 30);
  }

  /* ---------- 路由 ---------- */
  function parseRoute() {
    const raw = (location.hash || '').replace(/^#\/?/, '');
    const [pathPart, queryPart] = raw.split('?');
    const parts = pathPart.split('/').filter(Boolean);
    const query = {};
    if (queryPart) {
      new URLSearchParams(queryPart).forEach((v, k) => { query[k] = v; });
    }
    return { name: parts[0] || 'home', id: parts[1] || null, query: query };
  }

  const ROUTES = {
    home: () => window.Views.home(),
    stats: () => window.Views.stats(),
    budget: () => window.Views.budget(),
    me: () => window.Views.me(),
    calendar: () => window.Views.calendar(),
    search: () => window.Views.search(),
    accounts: () => window.Views.accounts(),
    categories: () => window.Views.categories(),
    gifts: () => window.Views.gifts(),
    add: (route) => window.Views.add(getDraft(route)),
    edit: (route) => window.Views.add(getDraft(route))
  };

  const FULL_ROUTES = ['add', 'edit', 'calendar', 'search', 'accounts', 'categories', 'gifts'];

  function setTabbar(name) {
    const full = FULL_ROUTES.indexOf(name) >= 0;
    tabbarEl.classList.toggle('hidden', full);
    viewEl.classList.toggle('tabbed', !full);
    viewEl.classList.toggle('add-mode', name === 'add' || name === 'edit');
    if (full) { tabbarEl.innerHTML = ''; return; }
    const active = name === 'stats' ? 'stats' : name === 'budget' ? 'budget' : name === 'me' ? 'me' : 'home';
    const tabs = [
      `<a class="tab ${active === 'home' ? 'active' : ''}" href="#/home">${icon('list', 'tab-ico')}<span>账单</span></a>`,
      `<a class="tab ${active === 'stats' ? 'active' : ''}" href="#/stats">${icon('chart', 'tab-ico')}<span>图表</span></a>`,
      `<button class="tab-fab" data-action="open-add" aria-label="记一笔"><span class="fab-circle">${icon('plus')}</span></button>`,
      `<a class="tab ${active === 'budget' ? 'active' : ''}" href="#/budget">${icon('coins', 'tab-ico')}<span>预算</span></a>`,
      `<a class="tab ${active === 'me' ? 'active' : ''}" href="#/me">${icon('user', 'tab-ico')}<span>我的</span></a>`
    ];
    tabbarEl.innerHTML = tabs.join('');
  }

  function render() {
    const route = parseRoute();
    if (route.name !== 'add' && route.name !== 'edit') S.draft = null;
    S.route = route;

    let html;
    if (route.name === 'edit' && !store.getTransaction(route.id)) {
      html = window.Views.notFound();
    } else {
      const fn = ROUTES[route.name];
      html = fn ? fn(route) : window.Views.notFound();
    }

    U.closeSheet(true);
    viewEl.innerHTML = html;
    viewEl.scrollTop = 0;
    setTabbar(route.name);
    document.body.dataset.route = route.name;
    if (route.name === 'add' || route.name === 'edit') {
      requestAnimationFrame(() => {
        if (route.name === 'add') {
          const note = document.getElementById('noteInput');
          if (note) note.value = S.draft ? S.draft.note : '';
        }
      });
    }
    currentKey = route.name + (route.id || '');
  }

  function navigate(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  function goBack() {
    if (history.length > 1) history.back();
    else navigate('#/home');
  }

  /* ---------- 选择器 ---------- */
  function monthPickerBody() {
    const selected = S.month;
    const months = Array.from({ length: 12 }, (_, i) => {
      const m = S.pickerYear + '-' + U.pad2(i + 1);
      return `<button class="month-cell ${m === selected ? 'on' : ''}" data-action="choose-month" data-month="${m}">${i + 1}月</button>`;
    }).join('');
    return `<div class="picker-year">
      <button class="icon-btn sm" data-action="picker-year" data-delta="-1" aria-label="上一年">${icon('chevronLeft')}</button>
      <b>${S.pickerYear}年</b>
      <button class="icon-btn sm" data-action="picker-year" data-delta="1" aria-label="下一年">${icon('chevronRight')}</button>
    </div>
    <div class="month-grid">${months}</div>
    <button class="btn ghost block" data-action="back-this-month">回到本月</button>`;
  }

  function openMonthPicker() {
    S.pickerYear = Number(S.month.split('-')[0]);
    U.openSheet({
      title: '选择月份',
      body: monthPickerBody()
    });
  }

  function refreshMonthPicker() {
    const body = document.querySelector('.sheet-body');
    if (body) body.innerHTML = monthPickerBody();
  }

  function openAccountPicker(slot) {
    const accounts = store.db.accounts;
    const current = slot === 'to' ? S.draft.toAccountId : S.draft.accountId;
    const rows = accounts.map((a) => `<button class="option-row ${a.id === current ? 'on' : ''}" data-action="choose-account" data-slot="${slot}" data-id="${a.id}">
      <span class="acc-badge" style="background:${U.hexA(a.color, 0.16)};color:${a.color}">${a.icon}</span>
      <span class="option-main"><b>${h(a.name)}</b><small>${h(window.Views.accountTypeName(a.type))} · 余额 ¥${window.Money.fmt(store.accountBalance(a.id))}</small></span>
      <span class="radio">${icon('check', 'sm-ico')}</span>
    </button>`).join('');
    U.openSheet({
      title: slot === 'to' ? '选择转入账户' : '选择账户',
      body: rows
    });
  }

  function openDatePicker() {
    const d = S.draft;
    const today = store.todayISO();
    const yDate = new Date(today + 'T00:00:00');
    yDate.setDate(yDate.getDate() - 1);
    const yesterdayStr = yDate.getFullYear() + '-' + U.pad2(yDate.getMonth() + 1) + '-' + U.pad2(yDate.getDate());
    U.openSheet({
      title: '选择日期与时间',
      body: `<div class="quick-dates">
          <button class="chip ${d.date === today ? 'on' : ''}" data-action="quick-date" data-date="${today}">今天</button>
          <button class="chip ${d.date === yesterdayStr ? 'on' : ''}" data-action="quick-date" data-date="${yesterdayStr}">昨天</button>
        </div>
        <label class="field"><span>日期</span><input id="dateInput" class="date-input" type="date" value="${d.date}"></label>
        <label class="field"><span>时间</span><input id="timeInput" class="date-input" type="time" value="${d.time}"></label>`,
      foot: `<button class="btn primary block" data-action="confirm-date">确定</button>`
    });
  }

  function openThemeSheet() {
    const current = store.db.settings.theme;
    const opts = [['light', '浅色模式', 'sun'], ['dark', '深色模式', 'moon'], ['auto', '跟随系统', 'shield']];
    U.openSheet({
      title: '外观模式',
      body: opts.map(([value, label, ic]) => `<button class="option-row ${current === value ? 'on' : ''}" data-action="choose-theme" data-value="${value}">
        <span class="acc-badge neutral">${icon(ic)}</span>
        <span class="option-main"><b>${label}</b></span>
        <span class="radio">${icon('check', 'sm-ico')}</span>
      </button>`).join('')
    });
  }

  function openAccentSheet() {
    const current = store.db.settings.accent || 'mint';
    const opts = [
      ['mint', '薄荷绿', '#14B8A6'],
      ['ocean', '海盐蓝', '#3B82F6'],
      ['coral', '珊瑚橘', '#F97362']
    ];
    U.openSheet({
      title: '主题色',
      body: `<div class="accent-list">${opts.map(([value, label, color]) => `<button class="accent-row ${current === value ? 'on' : ''}" data-action="choose-accent" data-value="${value}">
        <span class="accent-swatch" style="background:${color}"></span>
        <span class="accent-name">${label}</span>
        ${current === value ? icon('check', 'sm-ico') : ''}
      </button>`).join('')}</div>`
    });
  }

  function openBudgetSheet() {
    const current = store.db.budgets.monthly || 0;
    U.openSheet({
      title: '设置月度预算',
      body: `<p class="sheet-tip">预算每月 1 日自动重置，不累积到下月。</p>
        <div class="money-input"><span>¥</span><input id="budgetInput" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" value="${current ? (current / 100).toFixed(2) : ''}"></div>
        <div class="quick-amounts">${[1000, 2000, 3000, 5000, 8000].map((v) => `<button class="chip" data-action="quick-budget" data-value="${v}">${v}</button>`).join('')}</div>`,
      foot: `<button class="btn primary block" data-action="save-budget">保存预算</button>`,
      onMount: (layer) => setTimeout(() => { const el = layer.querySelector('#budgetInput'); if (el) el.focus(); }, 150)
    });
  }

  function openCatBudgetSheet() {
    const cats = store.db.categories.filter((c) => c.kind === 'expense');
    const budgets = store.db.budgets.categories || {};
    U.openSheet({
      title: '添加分类预算',
      body: `<p class="sheet-tip">给重点分类单独设上限，超支会变红提醒。</p>
        <div class="pick-cat-list">${cats.map((c) => `<label class="pick-cat">
          <input type="radio" name="bcat" value="${c.id}" ${budgets[c.id] ? '' : ''}>
          <span class="cat-ico" style="background:${U.hexA(c.color, 0.14)}">${c.icon}</span>
          <span>${h(c.name)}</span>
          ${budgets[c.id] ? `<em>已设 ¥${window.Money.fmt(budgets[c.id])}</em>` : ''}
        </label>`).join('')}</div>
        <div class="money-input"><span>¥</span><input id="catBudgetInput" type="number" min="0" step="0.01" inputmode="decimal" placeholder="分类预算金额"></div>`,
      foot: `<button class="btn primary block" data-action="save-cat-budget">保存</button>`
    });
  }

  function openAccountSheet(id) {
    const acc = id ? store.getAccount(id) : null;
    const type = acc ? acc.type : 'debit';
    const types = window.AppData.ACCOUNT_TYPES.map((t) => `<label class="type-chip">
      <input type="radio" name="accType" value="${t.type}" ${type === t.type ? 'checked' : ''}>
      <span>${t.icon} ${t.name}</span>
    </label>`).join('');
    U.openSheet({
      title: acc ? '编辑账户' : '新增账户',
      body: `<label class="field"><span>账户名称</span><input id="accName" maxlength="12" placeholder="如：招商银行" value="${acc ? h(acc.name) : ''}"></label>
        <div class="field"><span>账户类型</span><div class="type-grid">${types}</div></div>
        <label class="field"><span>初始余额</span><input id="accInitial" type="number" step="0.01" inputmode="decimal" value="${acc ? (acc.initial / 100).toFixed(2) : '0'}"><small>开始记账时这个账户的余额，之后由账单自动计算</small></label>
        ${acc ? `<button class="text-btn danger-text" data-action="delete-account" data-id="${acc.id}">删除这个账户</button>` : ''}`,
      foot: `<button class="btn primary block" data-action="save-account" data-id="${acc ? acc.id : ''}">保存</button>`,
      onMount: (layer) => { if (!acc) setTimeout(() => { const el = layer.querySelector('#accName'); if (el) el.focus(); }, 150); }
    });
  }

  function openCategorySheet(id) {
    const cat = id ? store.getCategory(id) : null;
    const kind = cat ? cat.kind : (S.catKind || 'expense');
    const selectedIcon = cat ? cat.icon : '✨';
    const emojis = window.AppData.EMOJI_CHOICES.map((e) => `<label class="emoji-cell">
      <input type="radio" name="catIcon" value="${e}" ${e === selectedIcon ? 'checked' : ''}>
      <span>${e}</span>
    </label>`).join('');
    U.openSheet({
      title: cat ? '编辑分类' : '新增' + (kind === 'income' ? '收入' : '支出') + '分类',
      body: `<label class="field"><span>分类名称</span><input id="catName" maxlength="8" placeholder="如：咖啡" value="${cat ? h(cat.name) : ''}"></label>
        <div class="field"><span>选择图标</span><div class="emoji-grid">${emojis}</div></div>
        ${cat ? `<button class="text-btn danger-text" data-action="delete-category" data-id="${cat.id}">删除这个分类</button>` : ''}`,
      foot: `<button class="btn primary block" data-action="save-category" data-id="${cat ? cat.id : ''}">保存</button>`,
      onMount: (layer) => {
        const checked = layer.querySelector('input[name="catIcon"]:checked');
        if (checked) checked.closest('.emoji-cell').scrollIntoView({ block: 'nearest' });
        if (!cat) setTimeout(() => { const el = layer.querySelector('#catName'); if (el) el.focus(); }, 150);
      }
    });
  }

  function openProfilesSheet() {
    const profiles = store.profiles();
    const active = store.activeProfile();
    U.openSheet({
      title: '成员账本',
      body: `<p class="sheet-tip">每个成员一本独立账本，账单、账户、预算互不打扰。切换后会自动回到首页。</p>
        <div class="profile-list">
          ${profiles.map((p) => `<button class="profile-row ${p.id === active.id ? 'on' : ''}" data-action="switch-profile" data-id="${p.id}">
            <span class="profile-avatar">${h(p.emoji)}</span>
            <span class="option-main"><b>${h(p.name)}</b><small>${p.id === active.id ? '当前账本' : '点击切换'}</small></span>
            <span class="radio">${icon('check', 'sm-ico')}</span>
          </button>`).join('')}
        </div>
        <button class="option-add" data-action="add-profile">${icon('plus', 'sm-ico')} 添加家庭成员</button>
        <button class="text-btn block-text" data-action="edit-profile">${icon('edit', 'sm-ico')} 编辑当前账本</button>
        <p class="muted-note center no-margin">数据保存在本机浏览器，不会同步到其他设备</p>`
    });
  }

  function openProfileForm(mode) {
    const editing = mode === 'edit';
    const profile = editing ? store.activeProfile() : { name: '', emoji: '🦈' };
    const emojis = (window.AppData.PROFILE_EMOJIS || []).map((e) => `<label class="emoji-cell">
      <input type="radio" name="profileEmoji" value="${e}" ${e === profile.emoji ? 'checked' : ''}>
      <span>${e}</span>
    </label>`).join('');
    U.openSheet({
      title: editing ? '编辑当前账本' : '添加家庭成员',
      body: `<p class="sheet-tip">${editing ? '改个昵称和头像，数据不会变化。' : '为家人开一本独立账本，各自记录、互不可见。'}</p>
        <label class="field"><span>昵称</span><input id="profileName" maxlength="10" placeholder="如：妈妈、小明" value="${editing ? h(profile.name) : ''}"></label>
        <div class="field"><span>头像</span><div class="emoji-grid avatar-grid">${emojis}</div></div>
        ${editing && store.profiles().length > 1 ? `<button class="text-btn danger-text" data-action="delete-profile" data-id="${profile.id}">删除这个账本</button>` : ''}`,
      foot: `<button class="btn primary block" data-action="save-profile" data-mode="${mode}">${editing ? '保存' : '创建并进入'}</button>`,
      onMount: (layer) => {
        const checked = layer.querySelector('input[name="profileEmoji"]:checked');
        if (checked) checked.closest('.emoji-cell').scrollIntoView({ block: 'nearest' });
        if (!editing) setTimeout(() => { const el = layer.querySelector('#profileName'); if (el) el.focus(); }, 150);
      }
    });
  }

  function openGiftSheet(id) {
    const gift = id ? store.allGifts().find((g) => g.id === id) : null;
    const data = gift || {
      id: '', direction: 'in', amount: 0, event: 'wedding',
      person: '', relation: '', note: '', date: store.todayISO()
    };
    const events = (window.AppData.GIFT_EVENTS || []).map((e) =>
      `<button type="button" class="gift-event ${data.event === e.id ? 'on' : ''}" data-action="pick-gift-event" data-value="${e.id}"><span>${e.icon}</span>${e.name}</button>`).join('');
    const relations = (window.AppData.GIFT_RELATIONS || []).map((r) =>
      `<button type="button" class="chip ${data.relation === r ? 'on' : ''}" data-action="pick-gift-relation" data-value="${h(r)}">${h(r)}</button>`).join('');
    U.openSheet({
      title: gift ? '编辑礼金记录' : '记一笔红白事',
      body: `<input type="hidden" id="giftId" value="${gift ? gift.id : ''}">
        <input type="hidden" id="giftDirection" value="${data.direction}">
        <input type="hidden" id="giftEvent" value="${data.event}">
        <div class="seg gift-seg">
          <button data-action="gift-direction" data-value="in" class="${data.direction === 'in' ? 'on' : ''}">收礼</button>
          <button data-action="gift-direction" data-value="out" class="${data.direction === 'out' ? 'on' : ''}">送礼</button>
        </div>
        <div class="money-input gift-money"><span>¥</span><input id="giftAmount" type="number" step="0.01" inputmode="decimal" placeholder="0.00" value="${data.amount ? (data.amount / 100).toFixed(2) : ''}"></div>
        <div class="field"><span>事由</span><div class="gift-events">${events}</div></div>
        <label class="field"><span>姓名</span><input id="giftPerson" maxlength="12" placeholder="如：三舅、李阿姨" value="${h(data.person)}"></label>
        <label class="field"><span>关系（可选）</span><input id="giftRelation" maxlength="8" placeholder="亲戚 / 朋友 / 同事…" value="${h(data.relation)}"><div class="chips-row gift-relations">${relations}</div></label>
        <label class="field"><span>日期</span><input id="giftDate" type="date" value="${data.date}"></label>
        <label class="field"><span>备注（可选）</span><input id="giftNote" maxlength="40" placeholder="如：表弟婚礼、XX酒店" value="${h(data.note)}"></label>
        <p class="sheet-tip">只记到日期；礼簿独立统计，不计入日常账单与预算。</p>
        ${gift ? `<button class="text-btn danger-text" data-action="delete-gift" data-id="${gift.id}">删除这条记录</button>` : ''}`,
      foot: `<button class="btn primary block" data-action="save-gift">保存</button>`,
      onMount: (layer) => {
        if (!gift) setTimeout(() => { const el = layer.querySelector('#giftAmount'); if (el) el.focus(); }, 150);
      }
    });
  }

  function exportGiftsCSV() {
    const events = window.AppData.GIFT_EVENTS || [];
    const rows = [['日期', '方向', '事由', '姓名', '关系', '金额(元)', '备注']];
    store.allGifts().slice().sort((a, b) => a.date.localeCompare(b.date)).forEach((g) => {
      const event = events.find((e) => e.id === g.event) || { name: '其他' };
      rows.push([g.date, g.direction === 'in' ? '收礼' : '送礼', event.name, g.person, g.relation, (g.amount / 100).toFixed(2), g.note || '']);
    });
    const csv = '\uFEFF' + rows.map((row) => row.map((cell) => {
      const s = String(cell == null ? '' : cell);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',')).join('\r\n');
    U.downloadFile('小鲨记账_人情礼簿_' + safeProfileName() + '_' + store.todayISO() + '.csv', csv, 'text/csv;charset=utf-8');
    U.toast('礼簿已导出');
  }

  function openInstallSheet() {
    U.openSheet({
      title: '安装到桌面',
      body: `<p class="sheet-tip">小鲨记账是 PWA 应用，可以像原生 App 一样常驻桌面。</p>
        <div class="install-guide">
          <div><b>Android / Chrome</b><span>浏览器菜单 →「添加到主屏幕」</span></div>
          <div><b>iPhone / Safari</b><span>分享按钮 →「添加到主屏幕」</span></div>
          <div><b>电脑 Chrome / Edge</b><span>地址栏右侧的安装图标</span></div>
        </div>
        <p class="muted-note">需要通过 http/https 地址访问才支持安装（本地服务器即可）。</p>`
    });
  }

  /* ---------- 云同步 ---------- */
  function cloudLabel(st) {
    if (!st || !st.signedIn) return '未登录';
    if (st.setupNeeded) return '待初始化';
    if (st.conflict) return '待处理';
    if (st.syncing) return '同步中…';
    if (st.dirty) return '待上传';
    if (st.error) return '异常';
    return '已连接';
  }

  function lastSyncText(iso) {
    if (!iso) return '尚未同步';
    try {
      return new Date(iso).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (err) { return '尚未同步'; }
  }

  function openCloudSheet() {
    if (!window.Cloud) { U.toast('云同步未加载'); return; }
    const st = window.Cloud.status();
    if (st.setupNeeded) openCloudSetupSheet();
    else if (!st.signedIn) openCloudLoginSheet();
    else openCloudAccountSheet();
  }

  function openCloudLoginSheet() {
    U.openSheet({
      title: '云同步',
      body: `<div class="cloud-intro">
          <span class="cloud-badge">${icon('cloud')}</span>
          <div><b>登录后自动同步</b><span>家庭可共用一个账号；个人也可以各自注册，数据互不可见。</span></div>
        </div>
        <label class="field"><span>邮箱</span><input id="cloudEmail" type="email" autocomplete="email" placeholder="you@example.com"></label>
        <label class="field"><span>密码</span><input id="cloudPassword" type="password" autocomplete="current-password" placeholder="至少 6 位"></label>
        <div class="cloud-buttons">
          <button class="btn ghost" data-action="cloud-register">注册</button>
          <button class="btn primary" data-action="cloud-login">登录</button>
        </div>
        <p class="muted-note">首次使用请先注册。若提示需要确认邮箱，请在 Supabase 关闭 Confirm email。</p>`
    });
  }

  function openCloudAccountSheet() {
    const st = window.Cloud.status();
    const summary = window.Cloud.localSummary();
    U.openSheet({
      title: '云同步',
      body: `<div class="cloud-account">
          <span class="cloud-avatar">${icon('cloud')}</span>
          <div><b>${h(st.email)}</b><small>云端版本 v${st.version} · ${lastSyncText(st.lastSyncAt)}</small></div>
        </div>
        <div class="cloud-grid">
          <div><span>状态</span><b>${cloudLabel(st)}</b></div>
          <div><span>本机账本</span><b>${summary.profiles} 个</b></div>
          <div><span>账单 / 礼簿</span><b>${summary.records} / ${summary.gifts}</b></div>
        </div>
        ${st.error ? `<p class="cloud-error">${h(st.error)}</p>` : ''}
        <p class="muted-note">修改后会自动上传；其他设备约 ${Math.round(8000 / 1000)} 秒内拉取更新。家庭共用一个账号时，所有成员账本会一起同步。</p>`,
      foot: `<button class="btn ghost" data-action="cloud-logout">退出</button>
        <button class="btn primary" data-action="cloud-sync">立即同步</button>`
    });
  }

  function openCloudSetupSheet() {
    const sql = window.Cloud.sql();
    const ref = window.Cloud.projectRef();
    const editor = ref ? `https://supabase.com/dashboard/project/${ref}/sql/new` : 'https://supabase.com/dashboard';
    U.openSheet({
      title: '初始化云数据库',
      body: `<p class="sheet-tip">账号已经登录，但云数据库还缺一张表。打开 Supabase 的 SQL Editor，运行下面的 SQL（只需要一次）。</p>
        <pre class="sql-box" id="cloudSql">${h(sql)}</pre>
        <div class="cloud-buttons">
          <button class="btn ghost" data-action="cloud-copy-sql">${icon('edit', 'sm-ico')}复制 SQL</button>
          <a class="btn primary" href="${editor}" target="_blank" rel="noopener">打开 SQL Editor</a>
        </div>
        <p class="muted-note">运行后回到这里点「重新检查」。如果仍然报错，确认表名是 public.ledgers 且 RLS 已开启。</p>`,
      foot: `<button class="btn primary block" data-action="cloud-recheck">我已运行，重新检查</button>`
    });
  }

  function openCloudConflict() {
    const pending = window.Cloud.getPending();
    if (!pending) return;
    S.cloudConflictShown = true;
    const st = window.Cloud.status();
    const summary = window.Cloud.localSummary();
    const remote = pending.remote || {};
    U.openSheet({
      title: pending.reason === 'first' ? '云端已有账本' : '发现同步冲突',
      body: `<p class="sheet-tip">${pending.reason === 'first'
        ? '这个账号在云端已经有数据。请选择保留哪一边；另一边会被覆盖。'
        : '本机和云端都有未合并的修改。选择一边覆盖，之后会继续自动同步。'}</p>
        <div class="cloud-compare">
          <div><span>云端</span><b>版本 v${remote.version || '?'}</b><small>${remote.updated_at ? new Date(remote.updated_at).toLocaleString('zh-CN') : ''}</small></div>
          <div><span>本机</span><b>${summary.profiles} 个账本</b><small>${summary.records} 笔账单 · ${summary.gifts} 笔礼簿</small></div>
        </div>
        <p class="muted-note">提示：换新手机、第一次登录时，通常选「使用云端」。</p>`,
      foot: `<button class="btn ghost" data-action="cloud-use-remote">使用云端</button>
        <button class="btn primary" data-action="cloud-use-local">用本机覆盖</button>`
    });
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      area.remove();
      return ok;
    }
  }

  async function doCloudAuth(mode) {
    const emailEl = document.getElementById('cloudEmail');
    const passEl = document.getElementById('cloudPassword');
    const email = emailEl ? emailEl.value.trim() : '';
    const password = passEl ? passEl.value : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { U.toast('请输入有效邮箱'); return; }
    if (password.length < 6) { U.toast('密码至少 6 位'); return; }
    U.toast(mode === 'login' ? '正在登录…' : '正在注册…');
    try {
      const res = mode === 'login'
        ? await window.Cloud.signIn(email, password)
        : await window.Cloud.signUp(email, password);
      if (res && res.needConfirm) {
        U.toast('注册成功，但需要先确认邮箱');
        return;
      }
      const st = window.Cloud.status();
      U.closeSheet(true);
      if (st.setupNeeded) { openCloudSetupSheet(); return; }
      if (st.conflict) { openCloudConflict(); return; }
      U.toast('云同步已连接');
      render();
    } catch (err) {
      const msg = err && err.message ? err.message : '连接失败';
      U.toast(/email not confirmed/i.test(msg) ? '邮箱未确认，请先关闭 Confirm email' : msg);
    }
  }

  function openAboutSheet() {
    U.openSheet({
      title: '关于小鲨记账',
      body: `<div class="about-hero">${U.shark()}</div>
        <p class="about-title">小鲨记账 <span>v${U.app.version}</span></p>
        <p class="about-desc">一个干净、顺手、不打扰的手机记账本。<br>记一笔只要 3 秒，月底不再心慌。</p>
        <div class="about-tags"><span>本地优先</span><span>可选云同步</span><span>可装到桌面</span></div>
        <p class="muted-note center">默认只保存在本机；开启云同步后，账本会加密传输到你自己创建的 Supabase 项目。</p>`
    });
  }

  /* ---------- 金额键盘 ---------- */
  function currentSegment(expr) {
    const parts = (expr || '').split(/[+\-]/);
    return parts[parts.length - 1] || '';
  }

  function trimCents(cents) {
    let s = (cents / 100).toFixed(2);
    if (/\.00$/.test(s)) s = s.slice(0, -3);
    else if (/0$/.test(s)) s = s.slice(0, -1);
    return s;
  }

  function updateAmount() {
    const el = document.getElementById('amtText');
    if (!el || !S.draft) return;
    const expr = S.draft.expr;
    el.textContent = expr || '0.00';
    el.classList.toggle('sm', expr.length > 8 && expr.length <= 13);
    el.classList.toggle('xs', expr.length > 13);
    const hint = document.getElementById('amtHint');
    if (hint) hint.textContent = /[+\-]/.test(expr.slice(1)) ? '= ¥' + window.Money.fmt(window.Views.amountCents(expr)) : '';
  }

  function handleKey(key) {
    const d = S.draft;
    if (!d) return;
    if (key === 'done') { saveDraft(); return; }
    if (key === 'back') {
      d.expr = d.expr.slice(0, -1);
      d.justEquals = false;
      updateAmount();
      return;
    }
    if (key === '=') {
      if (!d.expr) return;
      d.expr = trimCents(window.Views.amountCents(d.expr));
      d.justEquals = true;
      updateAmount();
      U.vibrate(6);
      return;
    }
    if (key === '+' || key === '-') {
      if (!d.expr) return;
      if (/[+\-]$/.test(d.expr)) d.expr = d.expr.slice(0, -1);
      if (!d.expr) return;
      d.expr += key;
      d.justEquals = false;
      updateAmount();
      return;
    }
    if (key === '.') {
      const seg = currentSegment(d.expr);
      if (seg.indexOf('.') >= 0) return;
      d.expr += seg ? '.' : '0.';
      d.justEquals = false;
      updateAmount();
      return;
    }
    if (!/^\d$/.test(key)) return;
    if (d.justEquals) {
      d.expr = '';
      d.justEquals = false;
    }
    const seg = currentSegment(d.expr);
    if (seg.replace('.', '').length >= 9) return;
    const decimals = seg.split('.')[1];
    if (decimals && decimals.length >= 2) return;
    if (d.expr.length >= 18) return;
    d.expr += key;
    updateAmount();
  }

  function saveDraft() {
    const d = S.draft;
    if (!d) return;
    syncDraftNote();
    const cents = window.Views.amountCents(d.expr);
    if (!(cents > 0)) {
      U.toast('请输入金额');
      U.vibrate(12);
      return;
    }
    if (d.type === 'transfer') {
      if (!d.accountId || !d.toAccountId) { U.toast('请选择转出和转入账户'); return; }
      if (d.accountId === d.toAccountId) { U.toast('转出和转入不能是同一个账户'); return; }
    } else {
      if (!d.categoryId) { U.toast('请选择分类'); return; }
      if (!d.accountId) { U.toast('请选择账户'); return; }
    }
    const payload = {
      type: d.type,
      amount: cents,
      categoryId: d.type === 'transfer' ? null : d.categoryId,
      accountId: d.accountId,
      toAccountId: d.type === 'transfer' ? d.toAccountId : null,
      note: (d.note || '').trim(),
      date: d.date,
      time: d.time
    };
    if (d.editingId) {
      store.updateTransaction(d.editingId, payload);
      U.toast('已保存修改');
    } else {
      store.addTransaction(payload);
      U.toast(d.type === 'transfer' ? '转账成功' : '记账成功');
    }
    if (/^\d{4}-\d{2}$/.test(d.date.slice(0, 7))) S.month = d.date.slice(0, 7);
    S.draft = null;
    U.vibrate(15);
    navigate('#/home');
  }

  async function deleteCurrentTx() {
    const d = S.draft;
    if (!d || !d.editingId) return;
    const ok = await U.confirm('删除这笔账单？', '删除后将无法恢复，统计也会同步更新。', '删除');
    if (!ok) return;
    store.deleteTransaction(d.editingId);
    S.draft = null;
    U.toast('已删除');
    navigate('#/home');
  }

  /* ---------- 数据动作 ---------- */
  function exportCSV() {
    const rows = [['日期', '时间', '类型', '分类', '金额(元)', '账户', '备注']];
    const list = store.allTransactions().slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    list.forEach((tx) => {
      const cat = tx.type === 'transfer' ? '转账' : store.getCategory(tx.categoryId).name;
      const acc = store.getAccount(tx.accountId);
      const to = store.getAccount(tx.toAccountId);
      const accountText = tx.type === 'transfer'
        ? (acc ? acc.name : '') + '→' + (to ? to.name : '')
        : (acc ? acc.name : '');
      rows.push([tx.date, tx.time || '', U.typeLabel(tx.type), cat, (tx.amount / 100).toFixed(2), accountText, tx.note || '']);
    });
    const csv = '\uFEFF' + rows.map((row) => row.map((cell) => {
      const s = String(cell == null ? '' : cell);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',')).join('\r\n');
    U.downloadFile('小鲨记账_' + safeProfileName() + '_' + store.todayISO() + '.csv', csv, 'text/csv;charset=utf-8');
    U.toast('CSV 已导出');
  }

  function safeProfileName() {
    const profile = store.activeProfile();
    return (profile && profile.name ? profile.name : '账本').replace(/[\\/:*?"<>|]/g, '');
  }

  function backupJSON() {
    U.downloadFile('小鲨记账_' + safeProfileName() + '_备份_' + store.todayISO() + '.json', JSON.stringify(store.exportData(), null, 2), 'application/json');
    U.toast('备份文件已下载');
  }

  function restoreJSON() {
    U.pickFile('.json,application/json', (file) => {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const ok = await U.confirm('恢复备份？', '当前账本的数据将被备份文件完全覆盖，建议先备份当前数据。', '恢复');
          if (!ok) return;
          store.importData(parsed);
          U.applyTheme();
          S.month = U.currentMonth();
          U.toast('备份已恢复到当前账本');
          render();
        } catch (err) {
          U.toast(err && err.message === '备份文件格式不正确' ? err.message : '无法读取这个备份文件');
        }
      };
      reader.readAsText(file);
    });
  }

  async function seedDemo() {
    const ok = await U.confirm('载入示例数据？', '将用最近两个月的示例账单覆盖当前数据，方便体验图表和预算。', '载入');
    if (!ok) return;
    const settings = store.db.settings;
    store.reset({ demo: true, keepSettings: { theme: settings.theme, accent: settings.accent } });
    U.applyTheme();
    S.month = U.currentMonth();
    S.calendar = { month: U.currentMonth(), selected: U.todayISO() };
    U.toast('示例数据已载入');
    navigate('#/home');
    render();
  }

  async function clearAll() {
    const ok = await U.confirm('清空所有数据？', '账单、账户、分类和预算都会被删除，且无法恢复。', '全部清空');
    if (!ok) return;
    const settings = store.db.settings;
    store.reset({ demo: false, keepSettings: { theme: settings.theme, accent: settings.accent } });
    U.applyTheme();
    S.month = U.currentMonth();
    U.toast('数据已清空');
    navigate('#/home');
    render();
  }

  /* ---------- 事件 ---------- */
  async function onAction(action, el, event) {
    const id = el.dataset.id;
    switch (action) {
      case 'sheet-close':
        U.closeSheet();
        break;
      case 'confirm-ok': {
        const fn = S.confirmResolve;
        S.confirmResolve = null;
        U.closeSheet();
        if (fn) fn(true);
        break;
      }
      case 'confirm-cancel': {
        const fn = S.confirmResolve;
        S.confirmResolve = null;
        U.closeSheet();
        if (fn) fn(false);
        break;
      }

      case 'month-prev': S.month = U.shiftMonth(S.month, -1); render(); break;
      case 'month-next': S.month = U.shiftMonth(S.month, 1); render(); break;
      case 'pick-month': openMonthPicker(); break;
      case 'picker-year': S.pickerYear += Number(el.dataset.delta); refreshMonthPicker(); break;
      case 'choose-month': S.month = el.dataset.month; U.closeSheet(true); render(); break;
      case 'back-this-month': S.month = U.currentMonth(); U.closeSheet(true); render(); break;

      case 'stats-kind': S.statsKind = el.dataset.kind; render(); break;
      case 'go-budget': location.hash = '#/budget'; break;

      case 'open-add':
      case 'open-add-empty':
        S.draft = makeDraft('expense');
        navigate('#/add');
        break;
      case 'add-on-date':
        S.draft = makeDraft('expense', el.dataset.date);
        navigate('#/add');
        break;
      case 'close-add':
        S.draft = null;
        navigate('#/home');
        break;
      case 'back':
        goBack();
        break;

      case 'set-type': {
        if (!S.draft) break;
        syncDraftNote();
        const type = el.dataset.type;
        if (S.draft.type !== type) {
          S.draft.type = type;
          if (type !== 'transfer') {
            const cats = store.db.categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense'));
            if (!cats.some((c) => c.id === S.draft.categoryId)) S.draft.categoryId = defaultCatId(type);
          }
          render();
        }
        break;
      }
      case 'pick-cat': {
        if (!S.draft) break;
        syncDraftNote();
        S.draft.categoryId = id;
        document.querySelectorAll('.cat[data-id]').forEach((node) => node.classList.toggle('on', node.dataset.id === id));
        U.vibrate(6);
        break;
      }
      case 'key':
        event.preventDefault();
        handleKey(el.dataset.key);
        break;
      case 'pick-account':
        syncDraftNote();
        openAccountPicker(el.dataset.slot === 'to' ? 'to' : 'from');
        break;
      case 'choose-account': {
        if (!S.draft) break;
        if (el.dataset.slot === 'to') S.draft.toAccountId = id;
        else S.draft.accountId = id;
        U.closeSheet(true);
        render();
        break;
      }
      case 'pick-date': syncDraftNote(); openDatePicker(); break;
      case 'quick-date': {
        const input = document.getElementById('dateInput');
        if (input) input.value = el.dataset.date;
        break;
      }
      case 'confirm-date': {
        const dateEl = document.getElementById('dateInput');
        const timeEl = document.getElementById('timeInput');
        if (S.draft) {
          if (dateEl && dateEl.value) S.draft.date = dateEl.value;
          if (timeEl && timeEl.value) S.draft.time = timeEl.value;
        }
        U.closeSheet(true);
        render();
        break;
      }
      case 'delete-tx':
        deleteCurrentTx();
        break;

      case 'edit-budget': openBudgetSheet(); break;
      case 'quick-budget': {
        const input = document.getElementById('budgetInput');
        if (input) input.value = el.dataset.value;
        break;
      }
      case 'save-budget': {
        const input = document.getElementById('budgetInput');
        const value = input ? parseFloat(input.value) : 0;
        store.setMonthlyBudget(isNaN(value) ? 0 : Math.round(value * 100));
        U.closeSheet(true);
        U.toast('预算已更新');
        render();
        break;
      }
      case 'add-cat-budget': openCatBudgetSheet(); break;
      case 'save-cat-budget': {
        const picked = document.querySelector('input[name="bcat"]:checked');
        const input = document.getElementById('catBudgetInput');
        const value = input ? parseFloat(input.value) : 0;
        if (!picked) { U.toast('请选择分类'); break; }
        if (!(value > 0)) { U.toast('请输入预算金额'); break; }
        store.setCategoryBudget(picked.value, Math.round(value * 100));
        U.closeSheet(true);
        U.toast('分类预算已保存');
        render();
        break;
      }
      case 'del-cat-budget': {
        const catId = el.dataset.id;
        const ok = await U.confirm('删除分类预算？', '只删除预算设置，已有账单不受影响。', '删除');
        if (ok) {
          store.setCategoryBudget(catId, 0);
          U.toast('已删除');
          render();
        }
        break;
      }

      case 'go-accounts': location.hash = '#/accounts'; break;
      case 'go-categories': S.catKind = S.catKind || 'expense'; location.hash = '#/categories'; break;
      case 'go-gifts': location.hash = '#/gifts'; break;

      case 'cloud': openCloudSheet(); break;
      case 'cloud-login': await doCloudAuth('login'); break;
      case 'cloud-register': await doCloudAuth('register'); break;
      case 'cloud-logout': {
        const ok = await U.confirm('退出云同步？', '本机账本不会被删除，只是停止自动同步。', '退出');
        if (!ok) break;
        await window.Cloud.signOut();
        U.closeSheet(true);
        U.toast('已退出云同步');
        render();
        break;
      }
      case 'cloud-sync': {
        if (!window.Cloud.status().signedIn) { openCloudLoginSheet(); break; }
        U.toast('正在同步…');
        const res = await window.Cloud.syncNow();
        if (res && res.conflict) { openCloudConflict(); break; }
        if (res && res.error) { U.toast(res.error.message || '同步失败'); break; }
        U.closeSheet(true);
        U.toast(res && res.upToDate ? '已经是最新' : '同步完成');
        render();
        break;
      }
      case 'cloud-use-remote': {
        U.closeSheet(true);
        S.cloudConflictShown = false;
        await window.Cloud.resolveRemote();
        break;
      }
      case 'cloud-use-local': {
        U.closeSheet(true);
        S.cloudConflictShown = false;
        const ok = await window.Cloud.resolveLocal();
        if (ok) {
          U.toast('已用本机覆盖云端');
          render();
        } else {
          U.toast('同步冲突仍然存在，请再试一次');
          openCloudConflict();
        }
        break;
      }
      case 'cloud-copy-sql': {
        const ok = await copyText(window.Cloud.sql());
        U.toast(ok ? 'SQL 已复制' : '复制失败，请长按选择复制');
        break;
      }
      case 'cloud-recheck': {
        await window.Cloud.recheck();
        const st = window.Cloud.status();
        if (st.setupNeeded) { openCloudSetupSheet(); U.toast('还没检测到表，请确认 SQL 已运行'); break; }
        if (st.conflict) { openCloudConflict(); break; }
        U.closeSheet(true);
        U.toast('云同步已连接');
        render();
        break;
      }

      case 'add-gift': openGiftSheet(null); break;
      case 'edit-gift': openGiftSheet(el.dataset.id); break;
      case 'gift-filter': S.giftFilter = el.dataset.kind || 'all'; render(); break;
      case 'gift-direction': {
        const hidden = document.getElementById('giftDirection');
        if (hidden) hidden.value = el.dataset.value;
        document.querySelectorAll('.gift-seg button').forEach((btn) => btn.classList.toggle('on', btn.dataset.value === el.dataset.value));
        break;
      }
      case 'pick-gift-event': {
        const hidden = document.getElementById('giftEvent');
        if (hidden) hidden.value = el.dataset.value;
        document.querySelectorAll('.gift-event').forEach((btn) => btn.classList.toggle('on', btn.dataset.value === el.dataset.value));
        break;
      }
      case 'pick-gift-relation': {
        const input = document.getElementById('giftRelation');
        if (input) input.value = el.dataset.value;
        document.querySelectorAll('.gift-relations .chip').forEach((btn) => btn.classList.toggle('on', btn.dataset.value === el.dataset.value));
        break;
      }
      case 'save-gift': {
        const idEl = document.getElementById('giftId');
        const giftId = idEl ? idEl.value : '';
        const amountEl = document.getElementById('giftAmount');
        const amount = Math.round((parseFloat(amountEl ? amountEl.value : '') || 0) * 100);
        const personEl = document.getElementById('giftPerson');
        const person = personEl ? personEl.value.trim() : '';
        if (!(amount > 0)) { U.toast('请输入礼金金额'); break; }
        if (!person) { U.toast('请填写姓名'); break; }
        const payload = {
          direction: (document.getElementById('giftDirection') || {}).value === 'out' ? 'out' : 'in',
          amount: amount,
          event: (document.getElementById('giftEvent') || {}).value || 'other',
          person: person,
          relation: document.getElementById('giftRelation') ? document.getElementById('giftRelation').value.trim() : '',
          date: document.getElementById('giftDate') ? document.getElementById('giftDate').value : store.todayISO(),
          note: document.getElementById('giftNote') ? document.getElementById('giftNote').value.trim() : ''
        };
        if (giftId) store.updateGift(giftId, payload);
        else {
          store.addGift(payload);
          S.giftFilter = 'all';
        }
        U.closeSheet(true);
        U.toast(giftId ? '礼金记录已保存' : '已记入人情礼簿');
        render();
        break;
      }
      case 'delete-gift': {
        const ok = await U.confirm('删除这条礼金记录？', '删除后无法恢复。', '删除');
        if (!ok) break;
        store.deleteGift(el.dataset.id);
        U.closeSheet(true);
        U.toast('已删除');
        render();
        break;
      }
      case 'export-gifts': exportGiftsCSV(); break;

      case 'profiles': openProfilesSheet(); break;
      case 'add-profile': openProfileForm('create'); break;
      case 'edit-profile': openProfileForm('edit'); break;
      case 'save-profile': {
        const nameEl = document.getElementById('profileName');
        const emojiEl = document.querySelector('input[name="profileEmoji"]:checked');
        const name = nameEl ? nameEl.value.trim() : '';
        if (!name) { U.toast('请输入昵称'); break; }
        const emoji = emojiEl ? emojiEl.value : '🦈';
        if (el.dataset.mode === 'create') {
          const profile = store.createProfile(name, emoji);
          store.switchProfile(profile.id);
          U.closeSheet(true);
          history.replaceState(null, '', '#/home');
          location.reload();
        } else {
          store.updateProfile(store.activeProfile().id, { name: name, emoji: emoji });
          U.closeSheet(true);
          U.toast('账本信息已更新');
          render();
        }
        break;
      }
      case 'switch-profile': {
        const profileId = el.dataset.id;
        if (!profileId || profileId === store.activeProfile().id) { U.closeSheet(); break; }
        store.switchProfile(profileId);
        U.closeSheet(true);
        history.replaceState(null, '', '#/home');
        location.reload();
        break;
      }
      case 'delete-profile': {
        const current = store.activeProfile();
        const ok = await U.confirm('删除账本「' + current.name + '」？', '该账本下的所有账单、账户和预算都会永久删除，无法恢复。', '删除账本');
        if (!ok) break;
        const res = store.deleteProfile(current.id);
        if (!res.ok) { U.toast(res.reason); break; }
        U.closeSheet(true);
        U.toast('账本已删除');
        if (res.wasActive) {
          history.replaceState(null, '', '#/home');
          location.reload();
        } else {
          render();
        }
        break;
      }

      case 'cat-kind': S.catKind = el.dataset.kind; render(); break;
      case 'add-category': openCategorySheet(null); break;
      case 'edit-category': {
        const cat = store.getCategory(id);
        if (cat.custom) openCategorySheet(id);
        else U.toast('内置分类不可编辑');
        break;
      }
      case 'save-category': {
        const nameEl = document.getElementById('catName');
        const iconEl = document.querySelector('input[name="catIcon"]:checked');
        const name = nameEl ? nameEl.value.trim() : '';
        if (!name) { U.toast('请输入分类名称'); break; }
        const icon = iconEl ? iconEl.value : '✨';
        if (id) store.updateCategory(id, { name: name, icon: icon });
        else store.addCategory({ name: name, icon: icon, kind: S.catKind || 'expense' });
        U.closeSheet(true);
        U.toast('分类已保存');
        render();
        break;
      }
      case 'delete-category': {
        const cat = store.getCategory(id);
        const ok = await U.confirm('删除分类「' + cat.name + '」？', '删除后不可恢复，已有账单的分类无法删除。', '删除');
        if (!ok) break;
        const res = store.deleteCategory(id);
        if (!res.ok) { U.toast(res.reason); break; }
        U.closeSheet(true);
        U.toast('分类已删除');
        render();
        break;
      }

      case 'add-account': openAccountSheet(null); break;
      case 'edit-account': openAccountSheet(id); break;
      case 'save-account': {
        const nameEl = document.getElementById('accName');
        const initEl = document.getElementById('accInitial');
        const typeEl = document.querySelector('input[name="accType"]:checked');
        const name = nameEl ? nameEl.value.trim() : '';
        if (!name) { U.toast('请输入账户名称'); break; }
        const type = typeEl ? typeEl.value : 'other';
        const meta = window.AppData.ACCOUNT_TYPES.find((t) => t.type === type) || {};
        const initial = initEl ? Math.round((parseFloat(initEl.value) || 0) * 100) : 0;
        if (id) store.updateAccount(id, { name: name, type: type, initial: initial, color: meta.color, icon: meta.icon });
        else store.addAccount({ name: name, type: type, initial: initial, color: meta.color, icon: meta.icon });
        U.closeSheet(true);
        U.toast('账户已保存');
        render();
        break;
      }
      case 'delete-account': {
        const acc = store.getAccount(id);
        const ok = await U.confirm('删除账户「' + (acc ? acc.name : '') + '」？', '只删除账户本身，已有账单的账户无法删除。', '删除');
        if (!ok) break;
        const res = store.deleteAccount(id);
        if (!res.ok) { U.toast(res.reason); break; }
        U.closeSheet(true);
        U.toast('账户已删除');
        render();
        break;
      }

      case 'pick-theme': openThemeSheet(); break;
      case 'choose-theme': {
        store.updateSettings({ theme: el.dataset.value });
        U.applyTheme();
        U.closeSheet(true);
        render();
        break;
      }
      case 'pick-accent': openAccentSheet(); break;
      case 'choose-accent': {
        store.updateSettings({ accent: el.dataset.value });
        U.applyTheme();
        U.closeSheet(true);
        render();
        break;
      }
      case 'install': {
        if (S.deferredPrompt) {
          S.deferredPrompt.prompt();
          S.deferredPrompt.userChoice.finally(() => { S.deferredPrompt = null; });
        } else {
          openInstallSheet();
        }
        break;
      }
      case 'export-csv': exportCSV(); break;
      case 'backup': backupJSON(); break;
      case 'restore': restoreJSON(); break;
      case 'seed-demo': seedDemo(); break;
      case 'clear-data': clearAll(); break;
      case 'about': openAboutSheet(); break;

      case 'search-kind': S.search.kind = el.dataset.kind; render(); break;
      case 'clear-search': S.search.q = ''; render(); requestAnimationFrame(() => { const input = document.getElementById('searchInput'); if (input) input.focus(); }); break;

      case 'cal-prev':
      case 'cal-next': {
        S.calendar.month = U.shiftMonth(S.calendar.month, action === 'cal-next' ? 1 : -1);
        S.calendar.selected = S.calendar.month === U.currentMonth() ? U.todayISO() : S.calendar.month + '-01';
        render();
        break;
      }
      case 'cal-today':
        S.calendar.month = U.currentMonth();
        S.calendar.selected = U.todayISO();
        render();
        break;
      case 'cal-select': {
        const y = viewEl.scrollTop;
        S.calendar.selected = el.dataset.date;
        render();
        viewEl.scrollTop = y;
        break;
      }
      default:
        break;
    }
  }

  function onDocumentClick(event) {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    if (el.tagName === 'A') event.preventDefault();
    onAction(el.dataset.action, el, event);
  }

  function onDocumentInput(event) {
    const target = event.target;
    if (target.id === 'noteInput' && S.draft) {
      S.draft.note = target.value.slice(0, 30);
      return;
    }
    if (target.id === 'searchInput') {
      S.search.q = target.value;
      const box = target.closest('.search-box');
      if (box) {
        let clear = box.querySelector('.search-clear');
        if (S.search.q && !clear) {
          clear = document.createElement('button');
          clear.className = 'search-clear';
          clear.setAttribute('data-action', 'clear-search');
          clear.setAttribute('aria-label', '清空');
          clear.innerHTML = U.icon('close');
          box.appendChild(clear);
        } else if (!S.search.q && clear) {
          clear.remove();
        }
      }
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        const results = document.getElementById('searchResults');
        if (results) results.innerHTML = window.Views.searchResults();
      }, 140);
    }
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      if (layerEl.classList.contains('open')) U.closeSheet();
      return;
    }
    const name = S.route.name;
    if (name !== 'add' && name !== 'edit') return;
    if (layerEl.classList.contains('open')) return;
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
    if (/^\d$/.test(event.key)) { handleKey(event.key); event.preventDefault(); }
    else if (event.key === '.') { handleKey('.'); event.preventDefault(); }
    else if (event.key === '+' || event.key === '-') { handleKey(event.key); event.preventDefault(); }
    else if (event.key === 'Backspace') { handleKey('back'); event.preventDefault(); }
    else if (event.key === 'Enter') { handleKey('done'); event.preventDefault(); }
  }

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;
    const hadController = !!navigator.serviceWorker.controller;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update())
        .catch((err) => {
          console.warn('Service Worker 注册失败', err);
        });
    });
  }

  function onCloudChange() {
    if (!window.Cloud) return;
    const st = window.Cloud.status();
    document.querySelectorAll('[data-cloud-status]').forEach((el) => {
      el.textContent = cloudLabel(st);
    });
    if (!st.conflict) {
      S.cloudConflictShown = false;
      return;
    }
    if (!S.cloudConflictShown && !layerEl.classList.contains('open')) {
      S.cloudConflictShown = true;
      if (S.route.name === 'me') openCloudConflict();
      else U.toast('云端有新数据，打开「我的 → 云同步」处理');
    }
  }

  function boot() {
    viewEl = document.getElementById('view');
    layerEl = document.getElementById('layer');
    tabbarEl = document.getElementById('tabbar');

    store.init();
    U.applyTheme();
    if (window.Cloud) {
      window.addEventListener('cloud:change', onCloudChange);
      window.Cloud.init();
    }

    S.month = U.currentMonth();
    S.calendar = { month: U.currentMonth(), selected: U.todayISO() };

    document.addEventListener('click', onDocumentClick);
    document.addEventListener('input', onDocumentInput);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('hashchange', render);
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      S.deferredPrompt = event;
    });
    window.addEventListener('appinstalled', () => {
      S.deferredPrompt = null;
      U.toast('已安装到桌面');
    });
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => {
        if (store.db.settings.theme === 'auto') {
          U.applyTheme();
          render();
        }
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
    }

    if (!location.hash) history.replaceState(null, '', '#/home');
    render();
    registerSW();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
