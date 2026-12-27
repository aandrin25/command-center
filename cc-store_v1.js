/* Command center app v1 - on-device storage.
   Stands in for the Claude page runtime (claude.use) so the same app code runs
   as a home-screen app. Everything is saved on this device in IndexedDB, with a
   second copy in localStorage. Nothing is sent anywhere. */
(() => {
  const DB_NAME = 'command-center', STORE = 'kv', KEY = 'store', LS_KEY = 'cc.store.v1';
  const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const autoId = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-6);

  let mem = {};            // collection path -> { docId: data }
  const listeners = {};    // collection path -> Set of callbacks
  let conn = null;

  function openDb() {
    if (conn) return conn;
    conn = new Promise((res, rej) => {
      if (!('indexedDB' in self)) return rej(new Error('no indexedDB'));
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    conn.catch(() => { conn = null; });
    return conn;
  }

  async function load() {
    let fromIdb = null;
    try {
      const d = await openDb();
      fromIdb = await new Promise((res, rej) => {
        const q = d.transaction(STORE).objectStore(STORE).get(KEY);
        q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error);
      });
    } catch (e) { /* fall back below */ }
    let fromLs = null;
    try { fromLs = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) {}
    const pick = [fromIdb, fromLs].filter(Boolean).sort((a, b) => (b._saved || 0) - (a._saved || 0))[0];
    mem = pick && isObj(pick.data) ? pick.data : {};
  }

  let chain = Promise.resolve(), lastError = null;
  function persist() {
    const snap = { _saved: Date.now(), data: clone(mem) };
    chain = chain.then(async () => {
      let ok = false;
      try {
        const d = await openDb();
        await new Promise((res, rej) => {
          const t = d.transaction(STORE, 'readwrite');
          t.objectStore(STORE).put(snap, KEY);
          t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
        });
        ok = true;
      } catch (e) { lastError = e; }
      try { localStorage.setItem(LS_KEY, JSON.stringify(snap)); ok = true; } catch (e) { lastError = e; }
      if (!ok) { const err = new Error('Storage is full'); err.code = 'quota_exceeded'; throw err; }
    });
    return chain;
  }

  const ready = load().then(() => {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  });

  function snapshot(path) {
    const docs = Object.entries(mem[path] || {}).map(([id, d]) => ({ id, data: () => clone(d), exists: true }));
    return { docs, empty: !docs.length, size: docs.length, metadata: { fromCache: false, hasPendingWrites: false } };
  }
  function notify(path) {
    (listeners[path] || new Set()).forEach(fn => { try { fn(snapshot(path)); } catch (e) { console.error(e); } });
  }
  function merge(a, b) {
    const out = isObj(a) ? { ...a } : {};
    for (const [k, v] of Object.entries(b || {})) out[k] = isObj(v) && isObj(out[k]) ? { ...out[k], ...v } : v;
    return out;
  }

  function docRef(path, id) {
    id = id || autoId();
    return {
      id,
      async set(data) { await ready; (mem[path] = mem[path] || {})[id] = clone(data); notify(path); await persist(); },
      async update(data) { await ready; (mem[path] = mem[path] || {})[id] = merge(mem[path][id], clone(data)); notify(path); await persist(); },
      async delete() { await ready; if (mem[path]) delete mem[path][id]; notify(path); await persist(); },
      async get() { await ready; const d = (mem[path] || {})[id]; return { id, exists: d !== undefined, data: () => clone(d) }; }
    };
  }
  function collection(path) {
    return {
      doc: id => docRef(path, id),
      onSnapshot(cb) {
        (listeners[path] = listeners[path] || new Set()).add(cb);
        ready.then(() => cb(snapshot(path)));
        return () => listeners[path].delete(cb);
      },
      async get() { await ready; return snapshot(path); }
    };
  }
  const db = {
    collection,
    doc(full) { const parts = String(full).split('/'); const id = parts.pop(); return docRef(parts.join('/'), id); }
  };

  /* Saving a file: share sheet where it can take files (Save to Files on iPhone), else a download. */
  async function saveFile({ filename, data, mimeType }) {
    const type = mimeType || (/\.ics$/i.test(filename) ? 'text/calendar' : 'application/json');
    const blob = new Blob([data], { type });
    if (!/\.ics$/i.test(filename) && navigator.canShare) {
      try {
        const file = new File([blob], filename, { type });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: filename }); return true; }
      } catch (e) { if (e && e.name === 'AbortError') return false; }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }

  /* Backup format: { app, version, exportedAt, collections: { path: { id: data } } } */
  const store = {
    ready,
    async exportAll() { await ready; return { app: 'command-center', version: 1, exportedAt: new Date().toISOString(), collections: clone(mem) }; },
    async importAll(obj) {
      await ready;
      if (!obj || obj.app !== 'command-center' || !isObj(obj.collections)) throw new Error('This is not a Command center backup file.');
      let count = 0;
      for (const [path, docs] of Object.entries(obj.collections)) {
        if (!isObj(docs)) continue;
        // Workout log data from any earlier account id goes under this device's id.
        const p = /^data\/users\/[^/]+$/.test(path) ? 'data/users/me' : path;
        mem[p] = mem[p] || {};
        for (const [id, d] of Object.entries(docs)) { if (isObj(d)) { mem[p][id] = clone(d); count++; } }
      }
      await persist();
      Object.keys(mem).forEach(notify);
      return count;
    },
    saveFile,
    usage: async () => (navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : null)
  };

  const services = {
    db,
    user: { id: async () => 'me' },
    downloads: { save: saveFile },
    mcp: null,     // no Claude connectors outside the Claude app
    sample: null   // no photo reading outside the Claude app (yet)
  };
  self.claude = { use: async name => services[name] ?? null };
  self.ccStore = store;
})();
