/* 小鲨记账 · 页面视图 */
(function () {
  'use strict';

  const U = window.UI;
  const S = U.S;
  const { h, icon, shark, hexA, monthLabel, shiftMonth, daysInMonth, dateLabel, shortDate, typeLabel, isToday } = U;

  /* ---------- 通用片段 ---------- */
  function txRow(tx) {
    const acc = window.Store.getAccount(tx.accountId);
    if (tx.type === 'transfer') {
      const to = window.Store.getAccount(tx.toAccountId);
      return `<a class="tx" href="#/edit/${tx.id}">
        <span class="tx-ico transfer">${icon('swap')}</span>
        <span class="tx-main">
          <span class="tx-title">转账</span>
          <span class="tx-sub">${h(acc ? acc.name : '账户')} → ${h(to ? to.name : '账户')}${tx.note ? ' · ' + h(tx.note) : ''}</span>
        </span>
        <span class="tx-amount transfer">¥${window.Money.fmt(tx.amount)}</span>
      </a>`;
    }
    const cat = window.Store.getCategory(tx.categoryId);
    const isExp = tx.type === 'expense';
    return `<a class="tx" href="#/edit/${tx.id}">
      <span class="tx-ico" style="background:${hexA(cat.color, 0.13)}">${cat.icon}</span>
      <span class="tx-main">
        <span class="tx-title">${h(cat.name)}</span>
        <span class="tx-sub">${tx.note ? h(tx.note) + ' · ' : ''}${h(acc ? acc.name : '')}</span>
      </span>
      <span class="tx-amount ${isExp ? 'expense' : 'income'}">${isExp ? '-' : '+'}${window.Money.fmt(tx.amount)}</span>
    </a>`;
  }

  function groupByDay(list) {
    const map = new Map();
    list.forEach((tx) => {
      if (!map.has(tx.date)) map.set(tx.date, { date: tx.date, items: [], expense: 0, income: 0 });
      const g = map.get(tx.date);
      g.items.push(tx);
      if (tx.type === 'expense') g.expense += tx.amount;
      if (tx.type === 'income') g.income += tx.amount;
    });
    return Array.from(map.values());
  }

  function dayGroups(list, opts) {
    const groups = groupByDay(list);
    if (!groups.length) return '';
    return groups.map((g) => `<section class="day-group">
      <div class="day-head">
        <span class="day-date">${dateLabel(g.date)}${isToday(g.date) ? '<em>今天</em>' : ''}</span>
        <span class="day-total">
          ${g.expense ? `<span>支 ¥${window.Money.fmt(g.expense)}</span>` : ''}
          ${g.income ? `<span class="in">收 ¥${window.Money.fmt(g.income)}</span>` : ''}
        </span>
      </div>
      <div class="tx-list">${g.items.map(txRow).join('')}</div>
    </section>`).join('');
  }

  function emptyBlock(title, sub, action, actionLabel) {
    return `<div class="empty">
      ${shark()}
      <p class="empty-title">${h(title)}</p>
      <p class="empty-sub">${h(sub)}</p>
      ${action ? `<button class="btn primary" data-action="${action}">${h(actionLabel || '记一笔')}</button>` : ''}
    </div>`;
  }

  function monthBar(prefix) {
    return `<div class="month-switch">
      <button class="icon-btn sm" data-action="${prefix}-prev" aria-label="上个月">${icon('chevronLeft')}</button>
      <button class="month-label" data-action="pick-month">${monthLabel(S.month)}${icon('chevronDown', 'mini')}</button>
      <button class="icon-btn sm" data-action="${prefix}-next" aria-label="下个月">${icon('chevronRight')}</button>
    </div>`;
  }

  /* ---------- 账单首页 ---------- */
  function home() {
    const store = window.Store;
    const t = store.totals(S.month);
    const list = store.monthTransactions(S.month);
    const budget = store.db.budgets.monthly || 0;
    const pct = budget > 0 ? Math.min(100, Math.round((t.expense / budget) * 100)) : 0;
    const over = budget > 0 && t.expense > budget;
    const remain = budget - t.expense;
    const [intPart, decPart] = window.Money.fmt(t.expense).split('.');
    const balance = t.income - t.expense;
    const isCurrent = S.month === U.currentMonth();

    return `<header class="topbar">
      ${monthBar('month')}
      <div class="top-actions">
        <a class="icon-btn" href="#/search" aria-label="搜索">${icon('search')}</a>
        <a class="icon-btn" href="#/calendar" aria-label="日历">${icon('calendar')}</a>
      </div>
    </header>

    <section class="hero">
      <div class="hero-deco"></div>
      <div class="hero-top"><span>${isCurrent ? '本月支出' : monthLabel(S.month, false) + '支出'}</span><span class="hero-chip">${monthLabel(S.month, false)}</span></div>
      <div class="hero-amount"><span class="cur">¥</span><span class="int">${intPart}</span><span class="dec">.${decPart}</span></div>
      <div class="hero-meta">
        <div><span>收入</span><b>¥${window.Money.fmt(t.income)}</b></div>
        <div><span>结余</span><b>${balance < 0 ? '-' : ''}¥${window.Money.fmt(Math.abs(balance))}</b></div>
      </div>
      ${budget > 0 ? `<div class="hero-budget ${over ? 'over' : ''}">
        <div class="hb-top">
          <span>${over ? '已超支 ¥' + window.Money.fmt(-remain) : '预算剩余 ¥' + window.Money.fmt(remain)}</span>
          <span>${pct}%</span>
        </div>
        <div class="hb-bar"><i style="width:${pct}%"></i></div>
      </div>` : `<button class="hero-budget-set" data-action="go-budget">设置月度预算，管住手 ${icon('chevronRight', 'mini')}</button>`}
    </section>

    <div class="section-head">
      <h2>账单明细</h2>
      <span>${list.length ? '共 ' + list.length + ' 笔' : ''}</span>
    </div>

    ${list.length ? `<div class="days">${dayGroups(list)}</div>`
      : emptyBlock('这个月还没有记账', '每一笔小开销，都值得被记住', 'open-add-empty', '记下第一笔')}

    <div class="list-foot">${list.length ? '已经看到这个月的全部账单啦' : ''}</div>`;
  }

  /* ---------- 图表统计 ---------- */
  function stats() {
    const store = window.Store;
    const month = S.month;
    const kind = S.statsKind;
    const t = store.totals(month);
    const rows = store.categoryStats(month, kind);
    const total = kind === 'expense' ? t.expense : t.income;
    const count = rows.reduce((s, r) => s + r.count, 0);
    const dim = daysInMonth(month);
    const isCurrentMonth = month === U.currentMonth();
    const elapsedDays = isCurrentMonth ? Number(U.todayISO().slice(8, 10)) : dim;
    const avg = total / Math.max(elapsedDays, 1);
    const maxSingle = store.monthTransactions(month)
      .filter((tx) => tx.type === kind)
      .reduce((max, tx) => Math.max(max, tx.amount), 0);
    const catOf = (id) => store.getCategory(id);

    const byDay = new Array(dim + 1).fill(0);
    store.monthTransactions(month).forEach((tx) => {
      if (tx.type === kind) byDay[Number(tx.date.slice(8, 10))] += tx.amount;
    });
    const dailyData = Array.from({ length: dim }, (_, i) => ({
      label: String(i + 1), value: byDay[i + 1], hint: `${monthLabel(month, false)}${i + 1}日`
    }));

    let donutItems = rows.map((r) => {
      const c = catOf(r.categoryId);
      return { name: c.name, value: r.amount, color: c.color };
    });
    if (donutItems.length > 6) {
      const rest = donutItems.slice(5).reduce((s, it) => s + it.value, 0);
      donutItems = donutItems.slice(0, 5).concat([{ name: '其他', value: rest, color: '#B9C6C2' }]);
    }

    const months6 = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));
    const sparkValues = months6.map((m) => store.totals(m).expense);
    const peak = dailyData.reduce((best, item) => (item.value > best.value ? item : best), dailyData[0]);

    return `<header class="page-head">
      <div><h1>统计</h1><p class="page-sub">看看钱都花在哪了</p></div>
      ${monthBar('month')}
    </header>

    <div class="seg seg-wide">
      <button data-action="stats-kind" data-kind="expense" class="${kind === 'expense' ? 'on' : ''}">支出</button>
      <button data-action="stats-kind" data-kind="income" class="${kind === 'income' ? 'on' : ''}">收入</button>
    </div>

    <section class="card summary-card">
      <div class="sc-label">${kind === 'expense' ? '总支出' : '总收入'}</div>
      <div class="sc-total"><span>¥</span>${window.Money.fmt(total)}</div>
      <div class="sc-grid">
        <div><span>笔数</span><b>${count}</b></div>
        <div><span>日均</span><b>¥${window.Money.fmt(avg)}</b></div>
        <div><span>最大一笔</span><b>¥${window.Money.fmt(maxSingle)}</b></div>
      </div>
    </section>

    ${total > 0 ? `<section class="card">
      <div class="card-head"><h3>分类占比</h3><span>${donutItems.length} 个分类</span></div>
      <div class="donut-box">
        ${window.Charts.donut(donutItems)}
        <div class="donut-center"><span>${kind === 'expense' ? '总支出' : '总收入'}</span><b>¥${window.Money.compact(total)}</b></div>
      </div>
      <ul class="rank-list">
        ${rows.map((r) => {
          const c = catOf(r.categoryId);
          const percent = total ? (r.amount / total) * 100 : 0;
          return `<li>
            <span class="rank-ico" style="background:${hexA(c.color, 0.13)}">${c.icon}</span>
            <div class="rank-main">
              <div class="rank-top"><span>${h(c.name)}<em>${percent.toFixed(1)}%</em></span><b>¥${window.Money.fmt(r.amount)}</b></div>
              <div class="rank-bar"><i style="width:${Math.max(3, percent)}%;background:${c.color}"></i></div>
            </div>
          </li>`;
        }).join('')}
      </ul>
    </section>

    <section class="card">
      <div class="card-head"><h3>每日趋势</h3><span>日均 ¥${window.Money.fmt(avg)}</span></div>
      ${window.Charts.bars(dailyData, { labelEvery: 5 })}
      <div class="chart-foot"><span>峰值 ¥${window.Money.fmt(peak.value)} · ${monthLabel(month, false)}${peak.label}日</span><span>共 ${dim} 天</span></div>
    </section>

    <section class="card">
      <div class="card-head"><h3>近 6 个月支出</h3><span>合计 ¥${window.Money.fmt(sparkValues.reduce((a, b) => a + b, 0))}</span></div>
      ${window.Charts.spark(sparkValues)}
      <div class="spark-labels">${months6.map((m) => `<span>${Number(m.split('-')[1])}月</span>`).join('')}</div>
    </section>` : `<section class="card">${emptyBlock('还没有' + (kind === 'expense' ? '支出' : '收入') + '数据', '记一笔后就能看到分类占比啦', 'open-add-empty', '去记一笔')}</section>`}

    <div class="list-foot">数据统计截至今天</div>`;
  }

  /* ---------- 预算 ---------- */
  function budget() {
    const store = window.Store;
    const month = S.month;
    const t = store.totals(month);
    const b = store.db.budgets;
    const total = b.monthly || 0;
    const pctRaw = total > 0 ? (t.expense / total) * 100 : 0;
    const pct = U.clamp(pctRaw, 0, 100);
    const over = total > 0 && t.expense > total;
    const overPct = pctRaw > 100 ? Math.round(pctRaw - 100) : 0;
    const remain = total - t.expense;
    const now = new Date();
    const isThisMonth = month === U.currentMonth();
    const daysLeft = isThisMonth ? Math.max(1, daysInMonth(month) - now.getDate() + 1) : 0;
    const dailyLeft = remain > 0 && daysLeft ? remain / daysLeft : 0;

    const spentMap = new Map();
    store.categoryStats(month, 'expense').forEach((r) => spentMap.set(r.categoryId, r.amount));
    const catBudgets = Object.keys(b.categories || {}).map((id) => ({
      id: id, cat: store.getCategory(id), budget: b.categories[id], spent: spentMap.get(id) || 0
    })).sort((a, b2) => b2.budget - a.budget);

    return `<header class="page-head">
      <div><h1>预算</h1><p class="page-sub">${monthLabel(month)} · 给花钱设个上限</p></div>
      <button class="text-btn" data-action="edit-budget">${icon('edit', 'sm-ico')}编辑</button>
    </header>

    ${total > 0 ? `<section class="card budget-hero ${over ? 'is-over' : ''}">
      <div class="bh-top"><span>本月预算</span><span class="tag">每月自动重置</span></div>
      <div class="bh-amount">¥${window.Money.fmt(total)}</div>
      <div class="bh-progress"><i style="width:${pct}%" class="${pctRaw >= 100 ? 'red' : pctRaw >= 80 ? 'amber' : ''}"></i></div>
      <div class="bh-row">
        <div><span>已支出</span><b>¥${window.Money.fmt(t.expense)}</b></div>
        <div><span>${over ? '已超支' : '剩余'}</span><b class="${over ? 'neg' : 'pos'}">¥${window.Money.fmt(Math.abs(remain))}</b></div>
        <div><span>日均可用</span><b>${daysLeft ? '¥' + window.Money.fmt(dailyLeft) : '—'}</b></div>
      </div>
      <p class="bh-note">${over ? `预算已超 ${overPct}%，下半月要收一收啦` : `已使用 ${Math.round(pctRaw)}%，还剩 ${daysLeft} 天`}</p>
    </section>` : `<section class="card">${emptyBlock('还没有设置预算', '设一个月度预算，花钱更有底气', 'edit-budget', '设置预算')}</section>`}

    <section class="card">
      <div class="card-head">
        <h3>分类预算</h3>
        <button class="text-btn" data-action="add-cat-budget">${icon('plus', 'sm-ico')}添加</button>
      </div>
      ${catBudgets.length ? `<ul class="budget-list">
        ${catBudgets.map((r) => {
          const raw = r.budget > 0 ? (r.spent / r.budget) * 100 : 0;
          const cls = raw >= 100 ? 'red' : raw >= 80 ? 'amber' : '';
          return `<li>
            <span class="rank-ico" style="background:${hexA(r.cat.color, 0.13)}">${r.cat.icon}</span>
            <div class="bl-main">
              <div class="bl-top"><span>${h(r.cat.name)}<em>${Math.round(raw)}%</em></span><b>¥${window.Money.fmt(r.spent)} / ¥${window.Money.fmt(r.budget)}</b></div>
              <div class="rank-bar"><i class="${cls}" style="width:${U.clamp(raw, 0, 100)}%;background:${r.cat.color}"></i></div>
            </div>
            <button class="icon-btn tiny" data-action="del-cat-budget" data-id="${r.id}" aria-label="删除">${icon('close')}</button>
          </li>`;
        }).join('')}
      </ul>` : `<p class="muted-note">还没有分类预算，可以给餐饮、交通等重点分类单独设上限。</p>`}
    </section>

    <div class="tips-card">${icon('info', 'sm-ico')}预算每月 1 日自动重置，不累积到下一月；分类预算与总预算独立计算。</div>`;
  }

  /* ---------- 我的 ---------- */
  function me() {
    const store = window.Store;
    const overview = store.statsOverview();
    const theme = document.documentElement.dataset.theme;
    const themeName = store.db.settings.theme === 'auto' ? '跟随系统' : theme === 'dark' ? '深色' : '浅色';
    const accentNames = { mint: '薄荷绿', ocean: '海盐蓝', coral: '珊瑚橘' };
    const accCount = store.db.accounts.length;
    const catCount = store.db.categories.length;
    const giftCount = (store.db.gifts || []).length;
    const profile = store.activeProfile();
    const profileCount = store.profiles().length;
    const cloudStatus = window.Cloud ? window.Cloud.status() : null;
    const cloudLabel = !cloudStatus || !cloudStatus.signedIn ? '未登录'
      : cloudStatus.setupNeeded ? '待初始化'
      : cloudStatus.conflict ? '待处理'
      : cloudStatus.syncing ? '同步中…'
      : cloudStatus.dirty ? '待上传'
      : '已连接';
    const installed = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;

    return `<header class="me-hero">
      <button class="me-avatar" data-action="profiles" aria-label="切换成员账本">${h(profile.emoji)}</button>
      <div class="me-info">
        <h1>${h(profile.name)}</h1>
        <p>已记账 ${overview.activeDays} 天 · 共 ${overview.recordCount} 笔</p>
      </div>
      <button class="me-switch" data-action="profiles">切换${icon('chevronDown', 'mini')}</button>
      ${shark('me-watermark')}
    </header>

    <div class="menu-group">
      <button class="menu-item" data-action="profiles">
        <span class="menu-ico">${icon('user')}</span><span class="menu-label">成员账本</span>
        <span class="menu-value">${profileCount} 个账本</span>${icon('chevronRight', 'chev')}
      </button>
      <button class="menu-item" data-action="go-gifts">
        <span class="menu-ico">${icon('gift')}</span><span class="menu-label">人情礼簿</span>
        <span class="menu-value">${giftCount} 笔</span>${icon('chevronRight', 'chev')}
      </button>
      <button class="menu-item" data-action="cloud">
        <span class="menu-ico">${icon('cloud')}</span><span class="menu-label">云同步</span>
        <span class="menu-value" data-cloud-status>${cloudLabel}</span>${icon('chevronRight', 'chev')}
      </button>
      <button class="menu-item" data-action="go-accounts">
        <span class="menu-ico">${icon('wallet')}</span><span class="menu-label">账户管理</span>
        <span class="menu-value">${accCount} 个账户</span>${icon('chevronRight', 'chev')}
      </button>
      <button class="menu-item" data-action="go-categories">
        <span class="menu-ico">${icon('tag')}</span><span class="menu-label">分类管理</span>
        <span class="menu-value">${catCount} 个分类</span>${icon('chevronRight', 'chev')}
      </button>
    </div>

    <div class="menu-group">
      <button class="menu-item" data-action="pick-theme">
        <span class="menu-ico">${icon(theme === 'dark' ? 'moon' : 'sun')}</span><span class="menu-label">外观模式</span>
        <span class="menu-value">${themeName}</span>${icon('chevronRight', 'chev')}
      </button>
      <button class="menu-item" data-action="pick-accent">
        <span class="menu-ico">${icon('sparkles')}</span><span class="menu-label">主题色</span>
        <span class="menu-value"><i class="dot" style="background:var(--accent)"></i>${accentNames[store.db.settings.accent] || '薄荷绿'}</span>${icon('chevronRight', 'chev')}
      </button>
      <button class="menu-item" data-action="install">
        <span class="menu-ico">${icon('install')}</span><span class="menu-label">安装到桌面</span>
        <span class="menu-value">${installed ? '已安装' : '像 App 一样使用'}</span>${icon('chevronRight', 'chev')}
      </button>
    </div>

    <div class="menu-group">
      <button class="menu-item" data-action="export-csv">
        <span class="menu-ico">${icon('download')}</span><span class="menu-label">导出 CSV 账单</span>
        <span class="menu-value">Excel 可打开</span>${icon('chevronRight', 'chev')}
      </button>
      <button class="menu-item" data-action="backup">
        <span class="menu-ico">${icon('upload')}</span><span class="menu-label">备份数据</span>
        <span class="menu-value">JSON 文件</span>${icon('chevronRight', 'chev')}
      </button>
      <button class="menu-item" data-action="restore">
        <span class="menu-ico">${icon('shield')}</span><span class="menu-label">恢复备份</span>
        <span class="menu-value">从 JSON 导入</span>${icon('chevronRight', 'chev')}
      </button>
    </div>

    <div class="menu-group">
      <button class="menu-item" data-action="seed-demo">
        <span class="menu-ico">${icon('sparkles')}</span><span class="menu-label">载入示例数据</span>
        <span class="menu-value">覆盖当前数据</span>${icon('chevronRight', 'chev')}
      </button>
      <button class="menu-item danger" data-action="clear-data">
        <span class="menu-ico">${icon('trash')}</span><span class="menu-label">清空所有数据</span>
        ${icon('chevronRight', 'chev')}
      </button>
    </div>

    <button class="about-row" data-action="about">${icon('info', 'sm-ico')} 小鲨记账 v${U.app.version} · 关于</button>
    <p class="me-foot">每个成员账本数据独立，仅保存在本机浏览器</p>`;
  }

  /* ---------- 日历 ---------- */
  function calendar() {
    const store = window.Store;
    const month = S.calendar.month;
    const selected = S.calendar.selected;
    const parts = month.split('-').map(Number);
    const dim = daysInMonth(month);
    const first = new Date(parts[0], parts[1] - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const list = store.monthTransactions(month);
    const byDay = new Map();
    list.forEach((tx) => {
      if (!byDay.has(tx.date)) byDay.set(tx.date, { expense: 0, income: 0, count: 0 });
      const row = byDay.get(tx.date);
      if (tx.type === 'expense') row.expense += tx.amount;
      if (tx.type === 'income') row.income += tx.amount;
      row.count++;
    });
    const selectedTx = list.filter((tx) => tx.date === selected);
    const selectedStats = selectedTx.reduce((acc, tx) => {
      if (tx.type === 'expense') acc.expense += tx.amount;
      if (tx.type === 'income') acc.income += tx.amount;
      return acc;
    }, { expense: 0, income: 0 });

    const cells = [];
    for (let i = 0; i < offset; i++) cells.push('<span class="cal-cell blank"></span>');
    for (let d = 1; d <= dim; d++) {
      const dateStr = `${month}-${U.pad2(d)}`;
      const row = byDay.get(dateStr);
      const cls = [
        'cal-cell',
        isToday(dateStr) ? 'today' : '',
        selected === dateStr ? 'selected' : '',
        row ? 'has' : '',
        d === 1 ? 'first' : ''
      ].filter(Boolean).join(' ');
      cells.push(`<button class="${cls}" data-action="cal-select" data-date="${dateStr}">
        <span class="cal-num">${d}</span>
        <span class="cal-amt">${row && row.expense ? window.Money.compact(row.expense) : ''}</span>
      </button>`);
    }

    return `<header class="page-head">
      <div><h1>日历</h1><p class="page-sub">按天回看每一笔</p></div>
      <button class="icon-btn" data-action="cal-today" aria-label="回到今天">${icon('calendar')}</button>
    </header>

    <section class="card cal-card">
      <div class="cal-head">
        <button class="icon-btn sm" data-action="cal-prev" aria-label="上个月">${icon('chevronLeft')}</button>
        <b>${monthLabel(month)}</b>
        <button class="icon-btn sm" data-action="cal-next" aria-label="下个月">${icon('chevronRight')}</button>
      </div>
      <div class="cal-week">${['一', '二', '三', '四', '五', '六', '日'].map((w) => `<span>${w}</span>`).join('')}</div>
      <div class="cal-grid">${cells.join('')}</div>
    </section>

    <div class="section-head">
      <h2>${dateLabel(selected)}</h2>
      <span>${selectedStats.expense ? '支 ¥' + window.Money.fmt(selectedStats.expense) : ''}</span>
    </div>
    ${selectedTx.length ? `<div class="tx-list card-list">${selectedTx.map(txRow).join('')}</div>` : `<div class="empty small">
      <p class="empty-title">这一天没有账单</p>
      <p class="empty-sub">要不要补记一笔？</p>
      <button class="btn ghost sm" data-action="add-on-date" data-date="${selected}">＋ 补记 ${shortDate(selected)}</button>
    </div>`}`;
  }

  /* ---------- 搜索 ---------- */
  function search() {
    return `<header class="search-head">
      <button class="icon-btn" data-action="back" aria-label="返回">${icon('chevronLeft')}</button>
      <div class="search-box">
        ${icon('search')}
        <input id="searchInput" type="search" placeholder="搜索备注、分类、金额…" value="${h(S.search.q)}" autocomplete="off">
        ${S.search.q ? `<button class="search-clear" data-action="clear-search" aria-label="清空">${icon('close')}</button>` : ''}
      </div>
    </header>
    <div class="chips-row">
      ${[['all', '全部'], ['expense', '支出'], ['income', '收入'], ['transfer', '转账']].map(([k, label]) =>
        `<button class="chip ${S.search.kind === k ? 'on' : ''}" data-action="search-kind" data-kind="${k}">${label}</button>`).join('')}
    </div>
    <div id="searchResults" class="search-results">${searchResults()}</div>`;
  }

  function searchResults() {
    const store = window.Store;
    const q = S.search.q.trim().toLowerCase();
    const kind = S.search.kind;
    let list = store.allTransactions();
    if (kind !== 'all') list = list.filter((tx) => tx.type === kind);
    if (q) {
      list = list.filter((tx) => {
        const cat = store.getCategory(tx.categoryId);
        const acc = store.getAccount(tx.accountId);
        const to = store.getAccount(tx.toAccountId);
        const hay = [
          tx.note, cat.name, acc ? acc.name : '', to ? to.name : '',
          window.Money.fmt(tx.amount), window.Money.fmt(tx.amount, { decimals: 0 }), tx.date, typeLabel(tx.type)
        ].join(' ').toLowerCase();
        return hay.indexOf(q) !== -1;
      });
    }
    if (!q && kind === 'all') {
      return `${emptyBlock('搜点什么吧', '试试“咖啡”“地铁”或一个金额', '', '')}`;
    }
    if (!list.length) {
      return `<div class="empty small"><p class="empty-title">没有找到相关账单</p><p class="empty-sub">换个关键词试试</p></div>`;
    }
    const exp = list.filter((tx) => tx.type === 'expense').reduce((s, tx) => s + tx.amount, 0);
    const inc = list.filter((tx) => tx.type === 'income').reduce((s, tx) => s + tx.amount, 0);
    return `<div class="search-summary">
        <span>找到 <b>${list.length}</b> 笔</span>
        <span>支出 ¥${window.Money.fmt(exp)}</span>
        <span>收入 ¥${window.Money.fmt(inc)}</span>
      </div>
      ${dayGroups(list)}`;
  }

  /* ---------- 账户管理 ---------- */
  function accounts() {
    const store = window.Store;
    const total = store.totalAssets();
    const list = store.db.accounts;
    return `<header class="page-head">
      <div class="with-back"><button class="icon-btn" data-action="back" aria-label="返回">${icon('chevronLeft')}</button><h1>账户</h1></div>
      <button class="text-btn" data-action="add-account">${icon('plus', 'sm-ico')}新增</button>
    </header>

    <section class="assets-card">
      <span>净资产</span>
      <b>¥${window.Money.fmt(total)}</b>
      <small>${list.length} 个账户 · 信用卡余额为负表示欠款</small>
    </section>

    <ul class="account-list">
      ${list.map((a) => {
        const bal = store.accountBalance(a.id);
        return `<li><button class="account-row" data-action="edit-account" data-id="${a.id}">
          <span class="acc-badge" style="background:${hexA(a.color, 0.16)};color:${a.color}">${a.icon}</span>
          <span class="acc-main"><b>${h(a.name)}</b><small>${h(accountTypeName(a.type))}</small></span>
          <span class="acc-bal ${bal < 0 ? 'neg' : ''}">${bal < 0 ? '-' : ''}¥${window.Money.fmt(Math.abs(bal))}</span>
        </button></li>`;
      }).join('')}
    </ul>
    <p class="muted-note center">账户余额 = 初始余额 + 收入 − 支出 ± 转账</p>`;
  }

  function accountTypeName(type) {
    const t = window.AppData.ACCOUNT_TYPES.find((x) => x.type === type);
    return t ? t.name : '其他';
  }

  /* ---------- 分类管理 ---------- */
  function categories() {
    const store = window.Store;
    S.catKind = S.catKind || 'expense';
    const kind = S.catKind;
    const list = store.db.categories.filter((c) => c.kind === kind);
    return `<header class="page-head">
      <div class="with-back"><button class="icon-btn" data-action="back" aria-label="返回">${icon('chevronLeft')}</button><h1>分类</h1></div>
      <button class="text-btn" data-action="add-category">${icon('plus', 'sm-ico')}新增</button>
    </header>

    <div class="seg seg-wide">
      <button data-action="cat-kind" data-kind="expense" class="${kind === 'expense' ? 'on' : ''}">支出分类</button>
      <button data-action="cat-kind" data-kind="income" class="${kind === 'income' ? 'on' : ''}">收入分类</button>
    </div>

    <div class="cat-manage-grid">
      ${list.map((c) => `<button class="cat-tile" data-action="edit-category" data-id="${c.id}">
        ${c.custom ? `<span class="tile-x">×</span>` : ''}
        <span class="cat-ico" style="background:${hexA(c.color, 0.14)}">${c.icon}</span>
        <span class="cat-name">${h(c.name)}</span>
        <span class="cat-count">${store.categoryUsage(c.id)} 笔</span>
      </button>`).join('')}
    </div>
    <p class="muted-note center">内置分类不可删除；自定义分类在没有账单时可删除</p>`;
  }

  /* ---------- 记一笔 / 编辑 ---------- */
  function add(draft) {
    const store = window.Store;
    const type = draft.type;
    const editing = !!draft.editingId;
    const cats = store.db.categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense'));
    const acc = store.getAccount(draft.accountId);
    const toAcc = store.getAccount(draft.toAccountId);
    const expr = draft.expr || '';
    const cents = amountCents(expr);
    const showHint = /[+\-]/.test(expr.slice(1)) && cents > 0;
    const recentTransfers = store.allTransactions().filter((t) => t.type === 'transfer').slice(0, 3);

    return `<div class="add-shell">
      <header class="add-head">
        <button class="icon-btn" data-action="${editing ? 'back' : 'close-add'}" aria-label="${editing ? '返回' : '关闭'}">${icon(editing ? 'chevronLeft' : 'close')}</button>
        <div class="seg seg-type">
          <button data-action="set-type" data-type="expense" class="${type === 'expense' ? 'on' : ''}">支出</button>
          <button data-action="set-type" data-type="income" class="${type === 'income' ? 'on' : ''}">收入</button>
          <button data-action="set-type" data-type="transfer" class="${type === 'transfer' ? 'on' : ''}">转账</button>
        </div>
        ${editing ? `<button class="icon-btn danger" data-action="delete-tx" aria-label="删除">${icon('trash')}</button>` : '<span class="head-spacer"></span>'}
      </header>

      <div class="amount-panel">
        <div class="amount-caption">${type === 'transfer' ? '转账金额' : type === 'income' ? '收入金额' : '支出金额'}</div>
        <div class="amount-line">
          <span class="amount-cur">¥</span>
          <span class="amount-text ${expr.length > 13 ? 'xs' : expr.length > 8 ? 'sm' : ''}" id="amtText">${expr || '0.00'}</span>
        </div>
        <div class="amount-hint" id="amtHint">${showHint ? '= ¥' + window.Money.fmt(cents) : ''}</div>
      </div>

      <div class="cat-scroll" id="catPanel">
        ${type === 'transfer' ? `<div class="transfer-panel">
          <button class="acc-slot" data-action="pick-account" data-slot="from">
            <span class="slot-label">转出</span>
            <span class="slot-main">
              <span class="acc-badge" style="background:${hexA(acc ? acc.color : '#999', 0.16)};color:${acc ? acc.color : '#999'}">${acc ? acc.icon : '?'}</span>
              <span><b>${h(acc ? acc.name : '选择账户')}</b><small>余额 ¥${window.Money.fmt(acc ? store.accountBalance(acc.id) : 0)}</small></span>
            </span>
            ${icon('chevronRight', 'chev')}
          </button>
          <div class="transfer-arrow">${icon('arrowDown')}</div>
          <button class="acc-slot" data-action="pick-account" data-slot="to">
            <span class="slot-label">转入</span>
            <span class="slot-main">
              <span class="acc-badge" style="background:${hexA(toAcc ? toAcc.color : '#999', 0.16)};color:${toAcc ? toAcc.color : '#999'}">${toAcc ? toAcc.icon : '?'}</span>
              <span><b>${h(toAcc ? toAcc.name : '选择账户')}</b><small>余额 ¥${window.Money.fmt(toAcc ? store.accountBalance(toAcc.id) : 0)}</small></span>
            </span>
            ${icon('chevronRight', 'chev')}
          </button>
          <p class="transfer-note">账户之间转一转，不计入收支统计</p>
          ${recentTransfers.length ? `<div class="transfer-recent">
            <div class="tr-head">最近转账</div>
            ${recentTransfers.map((t) => {
              const from = store.getAccount(t.accountId);
              const to = store.getAccount(t.toAccountId);
              return `<div class="tr-row">
                <span>${h(from ? from.name : '账户')} → ${h(to ? to.name : '账户')}<small>${shortDate(t.date)}</small></span>
                <b>¥${window.Money.fmt(t.amount)}</b>
              </div>`;
            }).join('')}
          </div>` : ''}
        </div>` : `<div class="cat-grid">
          ${cats.map((c) => `<button class="cat ${draft.categoryId === c.id ? 'on' : ''}" data-action="pick-cat" data-id="${c.id}">
            <span class="cat-ico" style="background:${hexA(c.color, 0.14)}">${c.icon}</span>
            <span class="cat-name">${h(c.name)}</span>
          </button>`).join('')}
        </div>
        <button class="cat-manage" data-action="go-categories">＋ 管理分类</button>`}
      </div>

      <div class="meta-panel">
        <div class="meta-row">
          ${type !== 'transfer' ? `<button class="chip" data-action="pick-account" data-slot="from" id="accChip">
            <span class="chip-dot" style="background:${acc ? acc.color : '#999'}">${acc ? acc.icon : '?'}</span>${h(acc ? acc.name : '账户')}
          </button>` : ''}
          <button class="chip" data-action="pick-date" id="dateChip">
            ${icon('calendar', 'sm-ico')}${shortDate(draft.date)}${isToday(draft.date) ? ' 今天' : ''}
          </button>
          <input class="note-input" id="noteInput" maxlength="30" placeholder="添加备注…" value="${h(draft.note)}" autocomplete="off">
        </div>
      </div>

      <div class="keypad">
        ${[['1', '1'], ['2', '2'], ['3', '3'], ['back', '⌫'],
           ['4', '4'], ['5', '5'], ['6', '6'], ['+', '+'],
           ['7', '7'], ['8', '8'], ['9', '9'], ['-', '−'],
           ['.', '.'], ['0', '0'], ['=', '='], ['done', '完成']]
          .map(([key, label]) => `<button class="key ${key === 'done' ? 'key-done' : key === 'back' ? 'key-back' : key === '+' || key === '-' || key === '=' ? 'key-op' : ''}" data-action="key" data-key="${key}">${label}</button>`).join('')}
      </div>
    </div>`;
  }

  /* 计算输入表达式（分） */
  function amountCents(expr) {
    const clean = (expr || '').replace(/\s/g, '');
    if (!clean) return 0;
    const parts = clean.split(/([+\-])/);
    let total = 0;
    let op = '+';
    let any = false;
    for (const part of parts) {
      if (part === '+' || part === '-') { op = part; continue; }
      if (!part) continue;
      const val = Math.round(parseFloat(part) * 100);
      if (isNaN(val)) continue;
      total = op === '-' ? total - val : total + val;
      any = true;
      op = '+';
    }
    return any ? Math.max(0, total) : 0;
  }

  /* ---------- 红白事 / 人情礼簿 ---------- */
  function giftEventOf(id) {
    const list = window.AppData.GIFT_EVENTS || [];
    return list.find((e) => e.id === id) || { id: 'other', name: '其他', icon: '🎁', color: '#9AA5B1' };
  }

  function fullDate(dateStr) {
    const p = String(dateStr || '').split('-');
    return p[0] + '年' + Number(p[1]) + '月' + Number(p[2]) + '日';
  }

  function giftRow(g) {
    const ev = giftEventOf(g.event);
    const isIn = g.direction === 'in';
    return `<button class="tx gift-tx" data-action="edit-gift" data-id="${g.id}">
      <span class="tx-ico" style="background:${hexA(ev.color, 0.14)}">${ev.icon}</span>
      <span class="tx-main">
        <span class="tx-title">${h(g.person || '未填写')}${g.relation ? `<em class="gift-rel">${h(g.relation)}</em>` : ''}</span>
        <span class="tx-sub">${h(ev.name)}${g.note ? ' · ' + h(g.note) : ''}</span>
      </span>
      <span class="tx-amount ${isIn ? 'income' : 'expense'}">${isIn ? '+' : '-'}¥${window.Money.fmt(g.amount)}</span>
    </button>`;
  }

  function gifts() {
    const store = window.Store;
    const list = store.allGifts();
    const stats = store.giftStats();
    const people = store.giftPersonStats();
    const filter = S.giftFilter || 'all';
    const filtered = filter === 'all' ? list : list.filter((g) => g.direction === filter);

    const map = new Map();
    filtered.forEach((g) => {
      if (!map.has(g.date)) map.set(g.date, { date: g.date, items: [], totalIn: 0, totalOut: 0 });
      const group = map.get(g.date);
      group.items.push(g);
      if (g.direction === 'in') group.totalIn += g.amount;
      else group.totalOut += g.amount;
    });
    const groups = Array.from(map.values());
    const net = stats.net;
    const netPrefix = net > 0 ? '+' : net < 0 ? '-' : '';

    return `<header class="page-head">
      <div class="with-back">
        <button class="icon-btn" data-action="back" aria-label="返回">${icon('chevronLeft')}</button>
        <div><h1>人情礼簿</h1><p class="page-sub">红白喜事 · 礼金往来</p></div>
      </div>
      <div class="gift-actions">
        <button class="text-btn gift-export" data-action="export-gifts">${icon('download', 'sm-ico')}导出</button>
        <button class="text-btn" data-action="add-gift">${icon('plus', 'sm-ico')}记一笔</button>
      </div>
    </header>

    ${list.length ? `<section class="card gift-summary">
      <div class="gs-top"><span>人情结余</span><span class="tag">${stats.count} 笔记录</span></div>
      <div class="gs-net ${net >= 0 ? 'pos' : 'neg'}">${netPrefix}¥${window.Money.fmt(Math.abs(net))}</div>
      <div class="gs-grid">
        <div><span>收礼</span><b class="pos">¥${window.Money.fmt(stats.totalIn)}</b></div>
        <div><span>送礼</span><b class="neg">¥${window.Money.fmt(stats.totalOut)}</b></div>
        <div><span>往来对象</span><b>${people.length} 位</b></div>
      </div>
      <p class="gs-note">${icon('info', 'sm-ico')}礼簿单独统计，不计入日常账单和预算</p>
    </section>

    <div class="chips-row gift-chips">
      ${[['all', '全部'], ['in', '收礼'], ['out', '送礼']].map(([k, label]) =>
        `<button class="chip ${filter === k ? 'on' : ''}" data-action="gift-filter" data-kind="${k}">${label}</button>`).join('')}
    </div>

    ${filtered.length ? `<div class="days gift-days">
      ${groups.map((g) => `<section class="day-group">
        <div class="day-head">
          <span class="day-date">${fullDate(g.date)}</span>
          <span class="day-total">
            ${g.totalIn ? `<span>收 ¥${window.Money.fmt(g.totalIn)}</span>` : ''}
            ${g.totalOut ? `<span>送 ¥${window.Money.fmt(g.totalOut)}</span>` : ''}
          </span>
        </div>
        <div class="tx-list">${g.items.map(giftRow).join('')}</div>
      </section>`).join('')}
    </div>` : `<div class="empty small"><p class="empty-title">没有${filter === 'in' ? '收礼' : '送礼'}记录</p><p class="empty-sub">换个筛选看看</p></div>`}

    <section class="card">
      <div class="card-head"><h3>往来对象</h3><span>收多待回礼</span></div>
      <ul class="person-list">
        ${people.map((p) => {
          const pnet = p.net;
          const status = pnet > 0 ? '待回礼 ¥' + window.Money.fmt(pnet) : pnet < 0 ? '多送 ¥' + window.Money.fmt(-pnet) : '已平';
          return `<li>
            <span class="person-avatar">${h((p.person || '?').slice(0, 1))}</span>
            <span class="person-main"><b>${h(p.person)}</b><small>收 ¥${window.Money.fmt(p.totalIn)} · 送 ¥${window.Money.fmt(p.totalOut)}</small></span>
            <span class="person-status ${pnet > 0 ? 'warn' : ''}">${status}</span>
          </li>`;
        }).join('')}
      </ul>
      <p class="muted-note">“待回礼”表示对方给你的礼金多于你送出的；对方办事时记得回礼。</p>
    </section>` : emptyBlock('还没有红白事记录', '婚礼、白事、满月、乔迁……礼金往来都记在这里', 'add-gift', '记第一笔')}

    <div class="tips-card">${icon('info', 'sm-ico')}礼簿按天记录，金额只做人情往来统计，不会混入日常支出、收入与预算。</div>`;
  }

  window.Views = {
    home: home,
    stats: stats,
    budget: budget,
    me: me,
    calendar: calendar,
    search: search,
    searchResults: searchResults,
    accounts: accounts,
    categories: categories,
    gifts: gifts,
    add: add,
    amountCents: amountCents,
    accountTypeName: accountTypeName,
    notFound: function () {
      return `<div class="page-head"><h1>页面走丢了</h1></div>
        <div class="empty">${shark()}<p class="empty-title">没有找到这个页面</p><p class="empty-sub">回首页看看吧</p><a class="btn primary" href="#/home">回到账单</a></div>`;
    }
  };
})();
