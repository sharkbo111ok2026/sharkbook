/* 小鲨记账 · 数据仓库（localStorage 持久化） */
(function () {
  'use strict';

  const LEGACY_KEY = 'sharkbook.db.v1';
  const REGISTRY_KEY = 'sharkbook.profiles.v1';
  const DB_PREFIX = 'sharkbook.db.';
  const { CATEGORY_SEED, CATEGORY_COLORS } = window.AppData;

  const DEFAULT_ACCOUNTS = [
    { id: 'acc-cash', name: '现金', type: 'cash', initial: 0, color: '#34C77B', icon: '💵', createdAt: 0 },
    { id: 'acc-cmb', name: '招商银行', type: 'debit', initial: 0, color: '#4C9AFF', icon: '🏦', createdAt: 0 },
    { id: 'acc-alipay', name: '支付宝', type: 'alipay', initial: 0, color: '#1677FF', icon: '支', createdAt: 0 },
    { id: 'acc-wechat', name: '微信钱包', type: 'wechat', initial: 0, color: '#07C160', icon: '微', createdAt: 0 },
    { id: 'acc-credit', name: '信用卡', type: 'credit', initial: 0, color: '#FF6B81', icon: '💳', createdAt: 0 }
  ];

  let db = null;
  let registry = null;
  let dbKey = null;

  /* ---------- 基础工具 ---------- */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayISO() { return ymd(new Date()); }
  function nowTime() {
    const d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function round2Cents(v) { return Math.round(Number(v) || 0); }

  function defaultDB() {
    return {
      version: 1,
      app: 'sharkbook',
      settings: {
        currency: '¥',
        theme: 'light',          // light | dark | auto
        accent: 'mint',          // mint | ocean | coral
        seeded: false,
        createdAt: new Date().toISOString()
      },
      accounts: clone(DEFAULT_ACCOUNTS),
      categories: CATEGORY_SEED.map((c, i) => Object.assign({}, c, { order: i, custom: false })),
      transactions: [],
      gifts: [],
      budgets: { monthly: 0, categories: {} }
    };
  }

  /* ---------- 演示数据 ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildDemo(target) {
    const rnd = mulberry32(0x5EA5EA);
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const demoBalances = {
      'acc-cash': 50000, 'acc-cmb': 1280000, 'acc-alipay': 236500,
      'acc-wechat': 86000, 'acc-credit': 0
    };
    target.accounts.forEach((a) => {
      if (demoBalances[a.id] != null) a.initial = demoBalances[a.id];
    });

    const weights = {
      food: 18, grocery: 5, snack: 3, transport: 11, taxi: 3,
      shopping: 6, clothes: 2, home: 2, utility: 1, telecom: 1,
      fun: 3, medical: 1, edu: 1, gift: 1, pet: 1,
      sport: 1, travel: 1, beauty: 1, digital: 1, other: 2
    };
    const pool = [];
    Object.keys(weights).forEach((id) => {
      const cat = target.categories.find((c) => c.id === id);
      if (!cat) return;
      for (let i = 0; i < weights[id]; i++) pool.push(id);
    });

    const range = {
      food: [1200, 6800], grocery: [2600, 11800], snack: [500, 3200],
      transport: [200, 900], taxi: [1400, 4200], shopping: [2900, 36000],
      clothes: [7900, 42000], home: [1900, 16000], utility: [5000, 16000],
      telecom: [3000, 9900], fun: [2900, 18000], medical: [2000, 26000],
      edu: [4900, 56000], gift: [9900, 66000], pet: [1900, 14000],
      sport: [1900, 16000], travel: [29000, 98000], beauty: [2900, 26000],
      digital: [9900, 120000], other: [1000, 7900]
    };
    const notes = {
      food: ['午饭', '晚饭', '外卖', '牛肉面', '咖啡', '食堂', '奶茶', '火锅'],
      grocery: ['超市采购', '水果', '蔬菜', '周末囤货'],
      snack: ['薯片', '蛋糕', '便利店'],
      transport: ['地铁', '公交', '通勤'],
      taxi: ['打车', '滴滴'],
      shopping: ['日用品', '网购', '纸巾', '收纳'],
      clothes: ['T恤', '外套', '运动鞋'],
      home: ['家居用品', '保洁', '床品'],
      utility: ['电费', '燃气费'],
      telecom: ['话费', '宽带'],
      fun: ['电影', '游戏', '周末聚会'],
      medical: ['感冒药', '体检', '牙科'],
      edu: ['课程', '书籍'],
      gift: ['随礼', '生日礼物', '请客'],
      pet: ['猫粮', '宠物医院'],
      sport: ['健身', '游泳'],
      travel: ['机票', '酒店', '门票'],
      beauty: ['理发', '护肤'],
      digital: ['耳机', '配件', '软件订阅'],
      other: ['杂项', '其他']
    };
    const accountFor = {
      food: ['acc-wechat', 'acc-alipay'], grocery: ['acc-alipay', 'acc-wechat'],
      snack: ['acc-wechat', 'acc-alipay'], transport: ['acc-wechat', 'acc-alipay'],
      taxi: ['acc-alipay', 'acc-wechat'], shopping: ['acc-alipay', 'acc-credit'],
      clothes: ['acc-alipay', 'acc-credit'], home: ['acc-cmb', 'acc-alipay'],
      utility: ['acc-cmb', 'acc-alipay'], telecom: ['acc-alipay', 'acc-cmb'],
      fun: ['acc-wechat', 'acc-alipay'], medical: ['acc-alipay', 'acc-cmb'],
      edu: ['acc-alipay', 'acc-cmb'], gift: ['acc-wechat', 'acc-alipay'],
      pet: ['acc-wechat', 'acc-alipay'], sport: ['acc-wechat', 'acc-alipay'],
      travel: ['acc-credit', 'acc-alipay'], beauty: ['acc-alipay', 'acc-wechat'],
      digital: ['acc-credit', 'acc-alipay'], other: ['acc-wechat', 'acc-alipay']
    };

    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const amountIn = (id) => {
      const r = range[id] || [1000, 5000];
      const cents = r[0] + rnd() * (r[1] - r[0]);
      return Math.max(100, Math.round(cents / 10) * 10);
    };
    const push = (date, time, type, payload) => {
      target.transactions.push(Object.assign({
        id: uid('tx'),
        type: type,
        date: date,
        time: time,
        createdAt: new Date().toISOString(),
        note: ''
      }, payload));
    };

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const date = ymd(d);
      const roll = rnd();
      let count = 0;
      if (roll > 0.1) count = roll > 0.55 ? 1 : roll > 0.86 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const catId = pick(pool);
        const hour = 8 + Math.floor(rnd() * 14);
        const minute = Math.floor(rnd() * 60);
        push(date, pad(hour) + ':' + pad(minute), 'expense', {
          amount: amountIn(catId),
          categoryId: catId,
          accountId: pick(accountFor[catId] || ['acc-alipay']),
          note: rnd() > 0.25 ? pick(notes[catId] || ['']) : ''
        });
      }

      const day = d.getDate();
      if (day === 5) {
        push(date, '09:12', 'expense', {
          amount: 320000, categoryId: 'home', accountId: 'acc-cmb', note: '房租'
        });
      }
      if (day === 10) {
        push(date, '10:02', 'income', {
          amount: 1500000, categoryId: 'salary', accountId: 'acc-cmb', note: '本月工资'
        });
      }
      if (day === 11) {
        push(date, '21:30', 'transfer', {
          amount: 200000, accountId: 'acc-cmb', toAccountId: 'acc-alipay', note: '转到支付宝'
        });
      }
      if (day === 3) {
        push(date, '19:40', 'expense', {
          amount: 16800, categoryId: 'utility', accountId: 'acc-cmb', note: '电费'
        });
      }
      if (day === 8) {
        push(date, '12:20', 'expense', {
          amount: 5900, categoryId: 'telecom', accountId: 'acc-alipay', note: '话费'
        });
      }
    }

    const dayFromNow = (offset) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return ymd(d);
    };
    const demoGifts = [
      { direction: 'in', amount: 200000, event: 'wedding', person: '李阿姨', relation: '亲戚', note: '表弟婚礼', offset: -35 },
      { direction: 'in', amount: 80000, event: 'wedding', person: '王叔', relation: '邻居', note: '表弟婚礼', offset: -35 },
      { direction: 'in', amount: 100000, event: 'baby', person: '小姑', relation: '亲戚', note: '侄女满月', offset: -7 },
      { direction: 'in', amount: 50000, event: 'funeral', person: '陈哥', relation: '同事', note: '奶奶白事', offset: -55 },
      { direction: 'out', amount: 120000, event: 'wedding', person: '表姐', relation: '亲戚', note: '表姐婚礼', offset: -72 },
      { direction: 'out', amount: 60000, event: 'funeral', person: '张伯', relation: '同事', note: '父亲白事', offset: -27 },
      { direction: 'out', amount: 80000, event: 'house', person: '老周', relation: '朋友', note: '乔迁新居', offset: -11 },
      { direction: 'out', amount: 30000, event: 'baby', person: '阿珍', relation: '朋友', note: '宝宝满月', offset: -76 }
    ];
    demoGifts.forEach((g) => {
      target.gifts.push({
        id: uid('g'),
        direction: g.direction,
        amount: g.amount,
        event: g.event,
        person: g.person,
        relation: g.relation,
        note: g.note,
        date: dayFromNow(g.offset),
        createdAt: new Date().toISOString()
      });
    });

    if (target.transactions.length) {
      target.settings.seeded = true;
      target.settings.firstRecordAt = target.transactions[0].date;
      target.budgets = { monthly: 700000, categories: { food: 180000, transport: 50000, shopping: 80000, home: 350000 } };
    }
    target.transactions.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }

  /* ---------- 成员账本 ---------- */
  function newProfile(name, emoji) {
    return {
      id: uid('p'),
      name: ((name || '').trim() || '成员').slice(0, 10),
      emoji: emoji || '🦈',
      createdAt: new Date().toISOString()
    };
  }

  function loadRegistry() {
    try {
      const raw = localStorage.getItem(REGISTRY_KEY);
      if (!raw) return null;
      const reg = JSON.parse(raw);
      if (!reg || !Array.isArray(reg.profiles) || !reg.profiles.length) return null;
      const profiles = reg.profiles.filter((p) => p && p.id && p.name).map((p) => Object.assign({
        emoji: '🦈', createdAt: new Date().toISOString()
      }, p));
      return { version: 1, active: reg.active, profiles: profiles };
    } catch (err) {
      return null;
    }
  }

  function saveRegistry(notify) {
    try {
      localStorage.setItem(REGISTRY_KEY, JSON.stringify(registry));
    } catch (err) {
      console.warn('保存成员信息失败', err);
    }
    if (notify !== false && window.Cloud && window.Cloud.noteLocalChange) {
      window.Cloud.noteLocalChange();
    }
  }

  function initProfiles() {
    let reg = loadRegistry();
    let needDemo = false;

    if (!reg) {
      const profile = newProfile('我', '🦈');
      reg = { version: 1, active: profile.id, profiles: [profile] };
      registry = reg;
      dbKey = DB_PREFIX + profile.id;

      const legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        // 老版本的单账本数据迁移为默认成员账本
        try {
          localStorage.setItem(dbKey, legacy);
          localStorage.removeItem(LEGACY_KEY);
        } catch (err) {
          console.warn('迁移旧数据失败', err);
        }
      } else {
        needDemo = true;
      }
      saveRegistry();
      return { needDemo: needDemo };
    }

    registry = reg;
    if (!registry.profiles.some((p) => p.id === registry.active)) {
      registry.active = registry.profiles[0].id;
    }
    dbKey = DB_PREFIX + registry.active;
    saveRegistry();
    return { needDemo: false };
  }

  function profiles() {
    if (!registry) return [];
    return registry.profiles.map((p) => Object.assign({}, p));
  }

  function activeProfile() {
    if (!registry) return null;
    const found = registry.profiles.find((p) => p.id === registry.active);
    return Object.assign({}, found || registry.profiles[0]);
  }

  function createProfile(name, emoji) {
    const profile = newProfile(name, emoji);
    const fresh = defaultDB();
    try {
      localStorage.setItem(DB_PREFIX + profile.id, JSON.stringify(fresh));
    } catch (err) {
      console.warn('创建账本失败', err);
    }
    registry.profiles.push(profile);
    saveRegistry();
    return Object.assign({}, profile);
  }

  function switchProfile(id) {
    if (!registry || !registry.profiles.some((p) => p.id === id)) return false;
    registry.active = id;
    saveRegistry(false);
    return true;
  }

  function updateProfile(id, patch) {
    const profile = registry && registry.profiles.find((p) => p.id === id);
    if (!profile) return null;
    if (patch.name != null) profile.name = String(patch.name).trim().slice(0, 10) || profile.name;
    if (patch.emoji != null) profile.emoji = patch.emoji;
    saveRegistry();
    return Object.assign({}, profile);
  }

  function deleteProfile(id) {
    if (!registry) return { ok: false, reason: '还没有账本' };
    if (registry.profiles.length <= 1) return { ok: false, reason: '至少保留一个账本' };
    const index = registry.profiles.findIndex((p) => p.id === id);
    if (index < 0) return { ok: false, reason: '账本不存在' };
    const wasActive = registry.active === id;
    try {
      localStorage.removeItem(DB_PREFIX + id);
    } catch (err) {
      console.warn('删除账本数据失败', err);
    }
    registry.profiles.splice(index, 1);
    if (wasActive) registry.active = registry.profiles[0].id;
    saveRegistry();
    return { ok: true, wasActive: wasActive, next: registry.active };
  }

  /* ---------- 存取 ---------- */
  function normalize(raw) {
    const base = defaultDB();
    if (!raw || typeof raw !== 'object') return base;
    const out = Object.assign(base, raw);
    out.settings = Object.assign(base.settings, raw.settings || {});
    out.budgets = Object.assign({ monthly: 0, categories: {} }, raw.budgets || {});
    out.accounts = Array.isArray(raw.accounts) && raw.accounts.length
      ? raw.accounts.filter((a) => a && a.id && a.name).map((a) => Object.assign({
          initial: 0, type: 'other', color: '#8E7CFF', icon: '👛', createdAt: 0
        }, a))
      : base.accounts;
    out.categories = Array.isArray(raw.categories) && raw.categories.length
      ? raw.categories.filter((c) => c && c.id && c.name && c.kind)
      : base.categories;
    out.transactions = Array.isArray(raw.transactions)
      ? raw.transactions.filter((t) => t && t.id && t.amount >= 0 && t.date && /^\d{4}-\d{2}-\d{2}$/.test(t.date))
          .map((t) => Object.assign({}, t, { amount: round2Cents(t.amount) }))
      : [];
    out.gifts = Array.isArray(raw.gifts)
      ? raw.gifts.filter((g) => g && g.id && g.amount >= 0 && g.date && /^\d{4}-\d{2}-\d{2}$/.test(g.date))
          .map((g) => ({
            id: g.id,
            direction: g.direction === 'out' ? 'out' : 'in',
            amount: round2Cents(g.amount),
            event: g.event || 'other',
            person: String(g.person || '').slice(0, 20),
            relation: String(g.relation || '').slice(0, 12),
            note: String(g.note || '').slice(0, 60),
            date: g.date,
            createdAt: g.createdAt || new Date().toISOString()
          }))
      : [];
    return out;
  }

  function init() {
    const setup = initProfiles();
    let raw = null;
    try {
      const text = localStorage.getItem(dbKey);
      if (text) raw = JSON.parse(text);
    } catch (err) {
      console.warn('读取本地数据失败', err);
    }
    if (raw) {
      db = normalize(raw);
    } else {
      db = defaultDB();
      if (setup.needDemo) buildDemo(db);
      persist();
    }
    return db;
  }

  function persist() {
    if (!dbKey) return;
    try {
      localStorage.setItem(dbKey, JSON.stringify(db));
      if (window.Cloud && window.Cloud.noteLocalChange) window.Cloud.noteLocalChange();
    } catch (err) {
      console.warn('保存失败（可能是存储空间不足）', err);
    }
  }

  function save() { persist(); }

  function getAccount(id) { return db.accounts.find((a) => a.id === id) || null; }
  function getCategory(id) {
    return db.categories.find((c) => c.id === id) || { id: 'unknown', name: '未分类', icon: '❓', color: '#9AA5B1', kind: 'expense' };
  }

  function allTransactions() {
    return db.transactions.slice().sort((a, b) => {
      const k = (b.date + ' ' + (b.time || '00:00') + ' ' + (b.createdAt || '')).localeCompare(
        a.date + ' ' + (a.time || '00:00') + ' ' + (a.createdAt || ''));
      return k;
    });
  }

  function monthTransactions(month) {
    return allTransactions().filter((t) => t.date.slice(0, 7) === month);
  }

  function totals(month) {
    const res = { expense: 0, income: 0, count: 0 };
    monthTransactions(month).forEach((t) => {
      if (t.type === 'expense') { res.expense += t.amount; res.count++; }
      else if (t.type === 'income') { res.income += t.amount; res.count++; }
    });
    return res;
  }

  function categoryStats(month, kind) {
    const map = new Map();
    monthTransactions(month).forEach((t) => {
      if (t.type !== kind) return;
      const id = t.categoryId || 'other';
      if (!map.has(id)) map.set(id, { categoryId: id, amount: 0, count: 0 });
      const row = map.get(id);
      row.amount += t.amount;
      row.count++;
    });
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }

  function accountBalance(id) {
    const acc = getAccount(id);
    if (!acc) return 0;
    let bal = Number(acc.initial) || 0;
    db.transactions.forEach((t) => {
      if (t.type === 'expense' && t.accountId === id) bal -= t.amount;
      else if (t.type === 'income' && t.accountId === id) bal += t.amount;
      else if (t.type === 'transfer') {
        if (t.accountId === id) bal -= t.amount;
        if (t.toAccountId === id) bal += t.amount;
      }
    });
    return bal;
  }

  function totalAssets() {
    return db.accounts.reduce((sum, a) => sum + accountBalance(a.id), 0);
  }

  function accountUsage(id) {
    return db.transactions.filter((t) => t.accountId === id || t.toAccountId === id).length;
  }

  function categoryUsage(id) {
    return db.transactions.filter((t) => t.type !== 'transfer' && t.categoryId === id).length;
  }

  function addTransaction(payload) {
    const tx = Object.assign({
      id: uid('tx'),
      type: 'expense',
      amount: 0,
      categoryId: null,
      accountId: null,
      toAccountId: null,
      note: '',
      date: todayISO(),
      time: nowTime(),
      createdAt: new Date().toISOString()
    }, payload);
    tx.amount = round2Cents(tx.amount);
    db.transactions.push(tx);
    if (!db.settings.firstRecordAt) db.settings.firstRecordAt = tx.date;
    persist();
    return tx;
  }

  function updateTransaction(id, patch) {
    const tx = db.transactions.find((t) => t.id === id);
    if (!tx) return null;
    Object.assign(tx, patch);
    tx.amount = round2Cents(tx.amount);
    persist();
    return tx;
  }

  function deleteTransaction(id) {
    const before = db.transactions.length;
    db.transactions = db.transactions.filter((t) => t.id !== id);
    persist();
    return db.transactions.length < before;
  }

  function getTransaction(id) { return db.transactions.find((t) => t.id === id) || null; }

  /* ---------- 红白事 / 人情礼簿 ---------- */
  function allGifts() {
    return (db.gifts || []).slice().sort((a, b) =>
      b.date.localeCompare(a.date) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  function addGift(payload) {
    const gift = Object.assign({
      id: uid('g'),
      direction: 'in',
      amount: 0,
      event: 'other',
      person: '',
      relation: '',
      note: '',
      date: todayISO(),
      createdAt: new Date().toISOString()
    }, payload);
    gift.amount = round2Cents(gift.amount);
    db.gifts.push(gift);
    persist();
    return gift;
  }

  function updateGift(id, patch) {
    const gift = db.gifts.find((g) => g.id === id);
    if (!gift) return null;
    Object.assign(gift, patch);
    gift.amount = round2Cents(gift.amount);
    persist();
    return gift;
  }

  function deleteGift(id) {
    const before = db.gifts.length;
    db.gifts = db.gifts.filter((g) => g.id !== id);
    persist();
    return db.gifts.length < before;
  }

  function giftStats() {
    const res = { totalIn: 0, totalOut: 0, count: 0, net: 0 };
    (db.gifts || []).forEach((g) => {
      if (g.direction === 'out') res.totalOut += g.amount;
      else res.totalIn += g.amount;
      res.count++;
    });
    res.net = res.totalIn - res.totalOut;
    return res;
  }

  function giftPersonStats() {
    const map = new Map();
    (db.gifts || []).forEach((g) => {
      const name = (g.person || '未填写').trim() || '未填写';
      if (!map.has(name)) map.set(name, { person: name, totalIn: 0, totalOut: 0, count: 0, net: 0 });
      const row = map.get(name);
      if (g.direction === 'out') row.totalOut += g.amount;
      else row.totalIn += g.amount;
      row.count++;
    });
    return Array.from(map.values()).map((row) => {
      row.net = row.totalIn - row.totalOut;
      return row;
    }).sort((a, b) => b.net - a.net || (b.totalIn + b.totalOut) - (a.totalIn + a.totalOut));
  }

  function addAccount(payload) {
    const type = payload.type || 'other';
    const meta = window.AppData.ACCOUNT_TYPES.find((t) => t.type === type) || { icon: '👛', color: '#8E7CFF' };
    const acc = {
      id: uid('acc'),
      name: (payload.name || '新账户').trim().slice(0, 12),
      type: type,
      initial: round2Cents(payload.initial),
      color: payload.color || meta.color,
      icon: payload.icon || meta.icon,
      createdAt: Date.now()
    };
    db.accounts.push(acc);
    persist();
    return acc;
  }

  function updateAccount(id, patch) {
    const acc = getAccount(id);
    if (!acc) return null;
    Object.assign(acc, patch);
    if (patch.initial != null) acc.initial = round2Cents(patch.initial);
    persist();
    return acc;
  }

  function deleteAccount(id) {
    if (db.accounts.length <= 1) return { ok: false, reason: '至少保留一个账户' };
    if (accountUsage(id) > 0) return { ok: false, reason: '该账户已有账单，无法删除' };
    db.accounts = db.accounts.filter((a) => a.id !== id);
    persist();
    return { ok: true };
  }

  function addCategory(payload) {
    const list = db.categories.filter((c) => c.kind === payload.kind);
    const color = CATEGORY_COLORS[list.length % CATEGORY_COLORS.length];
    const cat = {
      id: uid('cat'),
      name: (payload.name || '新分类').trim().slice(0, 8),
      icon: payload.icon || '✨',
      color: payload.color || color,
      kind: payload.kind || 'expense',
      order: db.categories.length,
      custom: true
    };
    db.categories.push(cat);
    persist();
    return cat;
  }

  function updateCategory(id, patch) {
    const cat = db.categories.find((c) => c.id === id);
    if (!cat) return null;
    Object.assign(cat, patch);
    persist();
    return cat;
  }

  function deleteCategory(id) {
    const cat = db.categories.find((c) => c.id === id);
    if (!cat) return { ok: false, reason: '分类不存在' };
    if (!cat.custom) return { ok: false, reason: '内置分类不可删除' };
    if (categoryUsage(id) > 0) return { ok: false, reason: '该分类已有账单，无法删除' };
    db.categories = db.categories.filter((c) => c.id !== id);
    if (db.budgets.categories[id] != null) delete db.budgets.categories[id];
    persist();
    return { ok: true };
  }

  function setMonthlyBudget(cents) {
    db.budgets.monthly = Math.max(0, round2Cents(cents));
    persist();
  }

  function setCategoryBudget(id, cents) {
    if (cents > 0) db.budgets.categories[id] = round2Cents(cents);
    else delete db.budgets.categories[id];
    persist();
  }

  function updateSettings(patch) {
    Object.assign(db.settings, patch);
    persist();
  }

  function statsOverview() {
    const dates = new Set(db.transactions.map((t) => t.date));
    return {
      recordCount: db.transactions.length,
      activeDays: dates.size,
      since: db.settings.firstRecordAt || (db.transactions[0] && db.transactions[0].date) || todayISO()
    };
  }

  function exportData() {
    return {
      app: 'sharkbook',
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: activeProfile(),
      data: clone(db)
    };
  }

  function importData(obj) {
    const payload = obj && obj.data ? obj.data : obj;
    if (!payload || !Array.isArray(payload.transactions) || !Array.isArray(payload.accounts)) {
      throw new Error('备份文件格式不正确');
    }
    db = normalize(payload);
    persist();
    return db;
  }

  function reset(opts) {
    opts = opts || {};
    db = defaultDB();
    if (opts.demo) buildDemo(db);
    if (opts.keepSettings) {
      db.settings.theme = opts.keepSettings.theme || db.settings.theme;
      db.settings.accent = opts.keepSettings.accent || db.settings.accent;
    }
    persist();
    return db;
  }

  window.Store = {
    init: init,
    save: save,
    get db() { return db; },
    get storageKey() { return dbKey; },
    profiles: profiles,
    activeProfile: activeProfile,
    createProfile: createProfile,
    switchProfile: switchProfile,
    updateProfile: updateProfile,
    deleteProfile: deleteProfile,
    getAccount: getAccount,
    getCategory: getCategory,
    getTransaction: getTransaction,
    allTransactions: allTransactions,
    monthTransactions: monthTransactions,
    totals: totals,
    categoryStats: categoryStats,
    accountBalance: accountBalance,
    totalAssets: totalAssets,
    accountUsage: accountUsage,
    categoryUsage: categoryUsage,
    addTransaction: addTransaction,
    updateTransaction: updateTransaction,
    deleteTransaction: deleteTransaction,
    allGifts: allGifts,
    addGift: addGift,
    updateGift: updateGift,
    deleteGift: deleteGift,
    giftStats: giftStats,
    giftPersonStats: giftPersonStats,
    addAccount: addAccount,
    updateAccount: updateAccount,
    deleteAccount: deleteAccount,
    addCategory: addCategory,
    updateCategory: updateCategory,
    deleteCategory: deleteCategory,
    setMonthlyBudget: setMonthlyBudget,
    setCategoryBudget: setCategoryBudget,
    updateSettings: updateSettings,
    statsOverview: statsOverview,
    exportData: exportData,
    importData: importData,
    reset: reset,
    todayISO: todayISO,
    nowTime: nowTime,
    uid: uid
  };
})();
