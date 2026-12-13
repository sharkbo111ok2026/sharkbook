/* 小鲨记账 · Supabase 云账号与同步 */
(function () {
  'use strict';

  const cfg = window.CLOUD_CONFIG;
  const TABLE = (cfg && cfg.table) || 'ledgers';
  const BASE = String((cfg && cfg.url) || '').replace(/\/+$/, '');
  const KEY = (cfg && cfg.key) || '';
  const SESSION_KEY = 'sharkbook.cloud.session';
  const META_KEY = 'sharkbook.cloud.meta';
  const REGISTRY_KEY = 'sharkbook.profiles.v1';
  const DB_PREFIX = 'sharkbook.db.';
  const POLL_MS = 8000;

  const state = {
    session: null,
    meta: null,
    pending: null,
    dirty: false,
    syncing: false,
    applying: false,
    setupNeeded: false,
    error: null,
    pollTimer: null,
    pushTimer: null,
    changeSeq: 0,
    ready: false
  };

  /* ---------- 基础工具 ---------- */
  function loadJSON(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (err) { return null; }
  }
  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* ignore */ }
  }
  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }
  function stableStringify(value) {
    if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
    if (value && typeof value === 'object') {
      return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + stableStringify(value[key])).join(',') + '}';
    }
    return JSON.stringify(value);
  }
  function snapshotHash(snapshot) {
    if (!snapshot) return '';
    const profiles = snapshot.registry ? snapshot.registry.profiles : [];
    return hashString(stableStringify({ profiles: profiles, dbs: snapshot.dbs }));
  }
  async function readJSON(res) {
    const text = await res.text();
    if (!text) return null;
    try { return JSON.parse(text); } catch (err) { return text; }
  }
  function httpError(res, data) {
    const message = (data && (data.message || data.error_description || data.msg || data.error)) || ('HTTP ' + res.status);
    const err = new Error(message);
    err.status = res.status;
    err.code = data && data.code;
    err.data = data;
    return err;
  }
  function isMissingTable(err) {
    const msg = String(err && err.message || '');
    return (err && err.code === 'PGRST205') ||
      /Could not find the table|relation .* does not exist|schema cache/i.test(msg);
  }
  function isAuthError(err) {
    return err && (err.status === 401 || err.status === 403);
  }
  function dispatch() {
    window.dispatchEvent(new CustomEvent('cloud:change'));
  }

  /* ---------- 本地快照：把“成员列表 + 每个成员账本”作为一个整体 ---------- */
  function collectSnapshot() {
    const registry = loadJSON(REGISTRY_KEY);
    if (!registry || !Array.isArray(registry.profiles)) return null;
    const dbs = {};
    registry.profiles.forEach((profile) => {
      const db = loadJSON(DB_PREFIX + profile.id);
      if (db) dbs[profile.id] = db;
    });
    return {
      format: 'sharkbook-account',
      version: 1,
      savedAt: new Date().toISOString(),
      registry: registry,
      dbs: dbs
    };
  }

  function applySnapshot(snapshot) {
    if (!snapshot || snapshot.format !== 'sharkbook-account' || !snapshot.registry ||
        !Array.isArray(snapshot.registry.profiles) || !snapshot.dbs) {
      throw new Error('云端数据格式不正确');
    }
    state.applying = true;
    const ids = snapshot.registry.profiles.map((p) => p.id);
    Object.keys(localStorage).forEach((key) => {
      if (key.indexOf(DB_PREFIX) === 0 && ids.indexOf(key.slice(DB_PREFIX.length)) < 0) {
        localStorage.removeItem(key);
      }
    });
    snapshot.registry.profiles.forEach((profile) => {
      if (snapshot.dbs[profile.id]) {
        localStorage.setItem(DB_PREFIX + profile.id, JSON.stringify(snapshot.dbs[profile.id]));
      }
    });
    localStorage.setItem(REGISTRY_KEY, JSON.stringify(snapshot.registry));
    setTimeout(() => location.reload(), 150);
  }

  function localHasData() {
    const snapshot = collectSnapshot();
    if (!snapshot) return false;
    return Object.keys(snapshot.dbs).some((id) => {
      const db = snapshot.dbs[id];
      return db && ((db.transactions && db.transactions.length) || (db.gifts && db.gifts.length));
    });
  }

  function localSummary() {
    const snapshot = collectSnapshot();
    if (!snapshot) return { profiles: 0, records: 0, gifts: 0 };
    let records = 0;
    let gifts = 0;
    Object.keys(snapshot.dbs).forEach((id) => {
      const db = snapshot.dbs[id] || {};
      records += (db.transactions || []).length;
      gifts += (db.gifts || []).length;
    });
    return { profiles: snapshot.registry.profiles.length, records: records, gifts: gifts };
  }

  /* ---------- Supabase Auth ---------- */
  async function authRequest(path, body) {
    const res = await fetch(BASE + path, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await readJSON(res);
    if (!res.ok) throw httpError(res, data);
    return data;
  }

  function setSession(payload) {
    const data = payload && payload.session ? payload.session : payload;
    if (!data || !data.access_token) return false;
    state.session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || (state.session && state.session.refresh_token),
      expires_at: Date.now() + ((data.expires_in || 3600) * 1000) - 30000,
      user: data.user || (state.session && state.session.user) || (payload && payload.user) || null
    };
    saveJSON(SESSION_KEY, state.session);
    return true;
  }

  async function ensureToken() {
    if (!state.session) throw new Error('请先登录');
    if (state.session.expires_at && state.session.expires_at > Date.now() + 5000) {
      return state.session.access_token;
    }
    if (!state.session.refresh_token) throw new Error('登录已过期，请重新登录');
    const data = await authRequest('/auth/v1/token?grant_type=refresh_token', {
      refresh_token: state.session.refresh_token
    });
    if (!setSession(data)) throw new Error('登录已过期，请重新登录');
    return state.session.access_token;
  }

  async function signIn(email, password) {
    const data = await authRequest('/auth/v1/token?grant_type=password', { email: email, password: password });
    setSession(data);
    state.pending = null;
    state.dirty = false;
    state.error = null;
    await bootstrap();
    return { ok: true };
  }

  async function signUp(email, password) {
    const data = await authRequest('/auth/v1/signup', { email: email, password: password });
    if (!setSession(data)) {
      return { ok: false, needConfirm: true };
    }
    state.pending = null;
    state.dirty = false;
    state.error = null;
    await bootstrap();
    return { ok: true };
  }

  async function signOut() {
    try {
      if (state.session) {
        const token = state.session.access_token;
        await fetch(BASE + '/auth/v1/logout', {
          method: 'POST',
          headers: { apikey: KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
        });
      }
    } catch (err) { /* ignore */ }
    state.session = null;
    state.meta = null;
    state.pending = null;
    state.dirty = false;
    state.error = null;
    state.setupNeeded = false;
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(META_KEY);
    stopPolling();
    dispatch();
  }

  /* ---------- Supabase REST ---------- */
  async function dataRequest(path, options) {
    options = options || {};
    const token = await ensureToken();
    const headers = {
      apikey: KEY,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    };
    if (options.prefer) headers.Prefer = options.prefer;
    const res = await fetch(BASE + '/rest/v1' + path, {
      method: options.method || 'GET',
      headers: headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await readJSON(res);
    if (!res.ok) throw httpError(res, data);
    return data;
  }

  async function fetchRemote() {
    const uid = state.session.user.id;
    const rows = await dataRequest('/' + TABLE + '?select=version,data,updated_at&user_id=eq.' + encodeURIComponent(uid));
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  }

  async function createRemote(snapshot) {
    const uid = state.session.user.id;
    const rows = await dataRequest('/' + TABLE, {
      method: 'POST',
      prefer: 'return=representation',
      body: { user_id: uid, data: snapshot, version: 1 }
    });
    return Array.isArray(rows) ? rows[0] : rows;
  }

  async function updateRemote(snapshot, baseVersion) {
    const uid = state.session.user.id;
    const rows = await dataRequest(
      '/' + TABLE + '?user_id=eq.' + encodeURIComponent(uid) + '&version=eq.' + baseVersion,
      {
        method: 'PATCH',
        prefer: 'return=representation',
        body: { data: snapshot, version: baseVersion + 1, updated_at: new Date().toISOString() }
      }
    );
    return Array.isArray(rows) ? rows : [];
  }

  function saveMeta(version, snapshot) {
    state.meta = {
      userId: state.session.user.id,
      version: version,
      lastSyncAt: new Date().toISOString(),
      localHash: snapshotHash(snapshot)
    };
    saveJSON(META_KEY, state.meta);
  }

  /* ---------- 同步状态 ---------- */
  async function bootstrap() {
    if (!state.session) return;
    state.ready = false;
    try {
      state.meta = loadJSON(META_KEY);
      if (state.meta && state.meta.userId !== state.session.user.id) state.meta = null;
      const local = collectSnapshot();
      const localDirty = !!(state.meta && local && state.meta.localHash !== snapshotHash(local));

      let remote;
      try {
        remote = await fetchRemote();
        state.setupNeeded = false;
      } catch (err) {
        if (isMissingTable(err)) {
          state.setupNeeded = true;
          state.error = '云数据库还没初始化';
          dispatch();
          return;
        }
        throw err;
      }

      if (!remote) {
        const snapshot = local || collectSnapshot();
        if (!snapshot) throw new Error('本机没有可上传的账本');
        const row = await createRemote(snapshot);
        saveMeta((row && row.version) || 1, snapshot);
        state.dirty = false;
      } else if (!state.meta) {
        if (!localHasData()) {
          applyRemote(remote);
          return;
        }
        state.pending = { reason: 'first', remote: remote };
        state.dirty = true;
      } else if (remote.version === state.meta.version) {
        if (localDirty) {
          state.dirty = true;
          schedulePush(1200);
        } else {
          state.meta.localHash = local ? snapshotHash(local) : state.meta.localHash;
          saveJSON(META_KEY, state.meta);
        }
      } else if (remote.version > state.meta.version) {
        if (localDirty || state.dirty) {
          state.pending = { reason: 'conflict', remote: remote };
          dispatch();
        } else {
          applyRemote(remote);
          return;
        }
      } else {
        state.dirty = true;
        schedulePush(1200);
      }
      state.error = null;
    } catch (err) {
      handleError(err);
    } finally {
      state.ready = true;
      startPolling();
      dispatch();
    }
  }

  async function pushSnapshot() {
    if (!state.session || !state.meta || state.syncing || state.pending) return { skipped: true };
    state.syncing = true;
    state.error = null;
    const seq = state.changeSeq;
    dispatch();
    try {
      const snapshot = collectSnapshot();
      if (!snapshot) throw new Error('本机没有可上传的账本');
      const base = state.meta.version || 0;
      let rows;
      let version = base + 1;
      if (!base) {
        rows = await createRemote(snapshot);
        version = (rows && rows.version) || 1;
      } else {
        rows = await updateRemote(snapshot, base);
        if (!rows || !rows.length) {
          const remote = await fetchRemote();
          if (remote && remote.version > base) {
            state.pending = { reason: 'conflict', remote: remote };
            state.dirty = true;
            dispatch();
            return { conflict: true };
          }
          if (!remote) {
            rows = await createRemote(snapshot);
            version = (rows && rows.version) || base + 1;
          }
        } else if (rows[0] && rows[0].version) {
          version = rows[0].version;
        }
      }
      saveMeta(version, snapshot);
      if (seq === state.changeSeq) {
        state.dirty = false;
      } else {
        state.dirty = true;
        schedulePush(900);
      }
      return { ok: true, version: version };
    } catch (err) {
      handleError(err);
      return { error: err };
    } finally {
      state.syncing = false;
      dispatch();
    }
  }

  async function applyRemote(remote) {
    if (!remote || !remote.data) return false;
    state.meta = {
      userId: state.session.user.id,
      version: remote.version,
      lastSyncAt: new Date().toISOString(),
      localHash: snapshotHash(remote.data)
    };
    saveJSON(META_KEY, state.meta);
    state.pending = null;
    state.dirty = false;
    state.error = null;
    try {
      applySnapshot(remote.data);
      return true;
    } catch (err) {
      state.error = err.message;
      dispatch();
      return false;
    }
  }

  async function syncNow() {
    if (!state.session) return { error: '请先登录' };
    if (state.pending) return { conflict: true };
    if (state.dirty) {
      const res = await pushSnapshot();
      return res && res.conflict ? { conflict: true } : res;
    }
    try {
      const remote = await fetchRemote();
      if (!remote) {
        const snapshot = collectSnapshot();
        const row = await createRemote(snapshot);
        saveMeta((row && row.version) || 1, snapshot);
        state.dirty = false;
        return { ok: true, created: true };
      }
      if (remote.version > (state.meta ? state.meta.version : 0)) {
        applyRemote(remote);
        return { ok: true, pulled: true };
      }
      if (remote.version < (state.meta ? state.meta.version : 0)) {
        state.dirty = true;
        return pushSnapshot();
      }
      return { ok: true, upToDate: true };
    } catch (err) {
      handleError(err);
      return { error: err };
    }
  }

  async function resolveRemote() {
    const pending = state.pending;
    if (!pending) return false;
    state.pending = null;
    return applyRemote(pending.remote);
  }

  async function resolveLocal() {
    const pending = state.pending;
    if (!pending) return false;
    state.pending = null;
    state.meta = state.meta || { userId: state.session.user.id, version: pending.remote.version, localHash: '' };
    state.meta.version = pending.remote.version;
    state.dirty = true;
    const res = await pushSnapshot();
    if (res && res.conflict) return false;
    return true;
  }

  /* ---------- 自动同步 ---------- */
  function schedulePush(delay) {
    if (!state.session || !state.meta) return;
    clearTimeout(state.pushTimer);
    state.pushTimer = setTimeout(() => {
      if (state.dirty && !state.pending && !state.syncing) {
        pushSnapshot().catch(() => {});
      }
    }, delay || 1200);
  }

  function noteLocalChange() {
    if (!state.session || !state.meta || state.applying || state.pending) return;
    state.changeSeq++;
    state.dirty = true;
    dispatch();
    schedulePush(1200);
  }

  function canApplySilently() {
    const route = document.body.dataset.route || '';
    if (route === 'add' || route === 'edit') return false;
    const layer = document.getElementById('layer');
    if (layer && layer.classList.contains('open')) return false;
    return true;
  }

  async function poll() {
    if (!state.session || state.syncing || state.applying || state.pending) return;
    if (document.visibilityState === 'hidden' || !navigator.onLine) return;
    try {
      const remote = await fetchRemote();
      if (!remote) return;
      const localVersion = state.meta ? state.meta.version : 0;
      if (remote.version > localVersion) {
        if (state.dirty) {
          state.pending = { reason: 'conflict', remote: remote };
          dispatch();
        } else if (canApplySilently()) {
          applyRemote(remote);
        }
      }
    } catch (err) {
      handleError(err, true);
    }
  }

  function startPolling() {
    stopPolling();
    if (!state.session) return;
    state.pollTimer = setInterval(poll, POLL_MS);
  }

  function stopPolling() {
    if (state.pollTimer) clearInterval(state.pollTimer);
    state.pollTimer = null;
  }

  function handleError(err, silent) {
    if (!err) return;
    if (isMissingTable(err)) {
      state.setupNeeded = true;
      state.error = '云数据库还没初始化';
    } else if (isAuthError(err)) {
      state.error = '登录已过期，请重新登录';
    } else {
      state.error = err.message || String(err);
    }
    if (!silent) dispatch();
  }

  /* ---------- 启动 ---------- */
  function init() {
    state.session = loadJSON(SESSION_KEY);
    state.meta = loadJSON(META_KEY);
    if (state.session && state.session.user) {
      bootstrap();
    } else {
      dispatch();
    }
    startPolling();
    window.addEventListener('online', () => {
      if (!state.session) return;
      poll();
      if (state.dirty) schedulePush(300);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.session) poll();
    });
  }

  async function recheck() {
    if (!state.session) return false;
    state.setupNeeded = false;
    state.error = null;
    await bootstrap();
    return true;
  }

  window.Cloud = {
    init: init,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    syncNow: syncNow,
    recheck: recheck,
    resolveRemote: resolveRemote,
    resolveLocal: resolveLocal,
    noteLocalChange: noteLocalChange,
    getPending: function () { return state.pending; },
    localSummary: localSummary,
    status: function () {
      return {
        signedIn: !!state.session,
        email: state.session && state.session.user ? state.session.user.email : '',
        dirty: state.dirty,
        syncing: state.syncing,
        conflict: !!state.pending,
        pendingReason: state.pending ? state.pending.reason : null,
        version: state.meta ? state.meta.version : 0,
        lastSyncAt: state.meta ? state.meta.lastSyncAt : null,
        setupNeeded: state.setupNeeded,
        error: state.error
      };
    },
    sql: function () { return window.CLOUD_SQL || ''; },
    projectRef: function () {
      const match = /^https:\/\/([^.]+)\.supabase\.co/.exec(BASE);
      return match ? match[1] : '';
    }
  };
})();
