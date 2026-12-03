/**
 * RemPodo Local Persistence Store (localStorage + JSON Export/Import + Undo support)
 */
window.Store = (function () {
  const STORAGE_KEY = 'rempodo_data_v1';

  const DEFAULT_DATA = {
    version: 1,
    settings: {
      theme: 'light',
      examDate: '',
      dailyNewLimit: 25,
      clozeLevel: 1,
      desiredRetention: 0.9,
      showIllusHint: true,
      soundEnabled: true,
      planHideTitles: false, // false = titles shown, recall key anchors; true = hide titles too
      zenMode: false,
      dailyGoal: 6,        // parties récitées par jour
      newPerSession: 2,    // nouvelles parties apprises par séance
      currentFiche: '',    // fiche en cours d'apprentissage (vide = la 1re pas encore sue)
      ttsRate: 1
    },
    learn: {},   // '<ficheId>_<partIdx>' -> { step: 0..4, best, t }  (4 = partie sue)
    xp: 0,
    cards: {},
    customRems: {},
    occlusions: [],
    juryHistory: [],
    activity: {},
    collapsedNodes: {}
  };

  let data = load();
  const listeners = new Set();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_DATA);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_DATA),
        ...parsed,
        settings: { ...DEFAULT_DATA.settings, ...(parsed.settings || {}) },
        cards: parsed.cards || {},
        customRems: parsed.customRems || {},
        occlusions: Array.isArray(parsed.occlusions) ? parsed.occlusions : [],
        juryHistory: Array.isArray(parsed.juryHistory) ? parsed.juryHistory : [],
        activity: parsed.activity || {},
        collapsedNodes: parsed.collapsedNodes || {},
        learn: parsed.learn || {},
        xp: Number(parsed.xp) || 0
      };
    } catch (e) {
      console.error('Store load error:', e);
      return structuredClone(DEFAULT_DATA);
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      listeners.forEach((fn) => fn(data));
    } catch (e) {
      console.error('Store save error:', e);
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function get() { return data; }

  function todayKey(ts = Date.now()) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function updateSettings(patch) {
    data.settings = { ...data.settings, ...patch };
    save();
  }

  function getCardState(cardId) {
    return data.cards[cardId] || window.FSRS.createCardState();
  }

  function reviewCard(cardId, rating) {
    const prev = data.cards[cardId] ? structuredClone(data.cards[cardId]) : null;
    const base = prev || window.FSRS.createCardState();
    const next = window.FSRS.preview(base, rating, {
      retention: data.settings.desiredRetention,
      examDate: data.settings.examDate
    });
    data.cards[cardId] = next;

    const tk = todayKey();
    if (!data.activity[tk]) data.activity[tk] = { reviews: 0, again: 0, good: 0 };
    data.activity[tk].reviews += 1;
    if (rating === 1) data.activity[tk].again += 1;
    if (rating >= 3) data.activity[tk].good += 1;

    save();
    return { prev, next, tk, rating };
  }

  function undoReview(cardId, snapshot) {
    if (!snapshot) return;
    if (snapshot.prev) data.cards[cardId] = snapshot.prev;
    else delete data.cards[cardId];

    const act = data.activity[snapshot.tk];
    if (act) {
      act.reviews = Math.max(0, act.reviews - 1);
      if (snapshot.rating === 1) act.again = Math.max(0, act.again - 1);
      if (snapshot.rating >= 3) act.good = Math.max(0, act.good - 1);
    }
    save();
  }

  // --- Apprentissage « Par cœur » (niveau de chaque partie, XP, récitations du jour) ---
  function getLearn(key) {
    return data.learn[key] || { step: 0, best: 0 };
  }

  function setLearn(key, patch) {
    data.learn[key] = { ...getLearn(key), ...patch, t: Date.now() };
    save();
  }

  function dayAct(tk = todayKey()) {
    if (!data.activity[tk]) data.activity[tk] = { reviews: 0, again: 0, good: 0 };
    const a = data.activity[tk];
    if (a.xp == null) a.xp = 0;
    if (a.recites == null) a.recites = 0;
    return a;
  }

  function addXp(n) {
    if (!n) return;
    data.xp = (data.xp || 0) + n;
    dayAct().xp += n;
    save();
  }

  function addRecite() {
    dayAct().recites += 1;
    save();
  }

  function scheduleForToday(cardId) {
    const prev = getCardState(cardId);
    data.cards[cardId] = {
      ...prev,
      state: prev.state === 'new' ? 'learning' : 'relearning',
      lapses: (prev.lapses || 0) + 1,
      stability: Math.max(0.2, (prev.stability || 0.5) * 0.6),
      difficulty: Math.min(10, (prev.difficulty || 6) + 0.8),
      due: Date.now() - 1000,
      lastReview: Date.now()
    };
    save();
  }

  function addCustomRem(ficheId, partIdx, text) {
    if (!data.customRems[ficheId]) data.customRems[ficheId] = [];
    const item = {
      id: 'rem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      partIdx,
      text: text.trim(),
      createdAt: Date.now()
    };
    data.customRems[ficheId].push(item);
    save();
    return item;
  }

  function updateCustomRem(ficheId, remId, text) {
    const list = data.customRems[ficheId] || [];
    const found = list.find((r) => r.id === remId);
    if (found) { found.text = text.trim(); save(); }
  }

  function deleteCustomRem(ficheId, remId) {
    if (!data.customRems[ficheId]) return;
    data.customRems[ficheId] = data.customRems[ficheId].filter((r) => r.id !== remId);
    save();
  }

  function saveOcclusion(occ) {
    const idx = data.occlusions.findIndex((o) => o.id === occ.id);
    if (idx >= 0) data.occlusions[idx] = occ;
    else data.occlusions.unshift(occ);
    save();
    return occ;
  }

  function deleteOcclusion(occId) {
    data.occlusions = data.occlusions.filter((o) => o.id !== occId);
    save();
  }

  function addJurySession(entry) {
    data.juryHistory.unshift({ id: 'jury_' + Date.now(), date: Date.now(), ...entry });
    if (data.juryHistory.length > 100) data.juryHistory.length = 100;
    save();
  }

  function toggleCollapsed(nodeId) {
    if (data.collapsedNodes[nodeId]) delete data.collapsedNodes[nodeId];
    else data.collapsedNodes[nodeId] = true;
    save();
  }

  function expandNode(nodeId) {
    if (data.collapsedNodes[nodeId]) {
      delete data.collapsedNodes[nodeId];
      save();
    }
  }

  function getStreak() {
    let streak = 0;
    const now = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const act = data.activity[todayKey(d.getTime())];
      if (act && act.reviews > 0) streak++;
      else if (i > 0) break;
    }
    return streak;
  }

  function getTodayStats() {
    return { reviews: 0, again: 0, good: 0, xp: 0, recites: 0, ...(data.activity[todayKey()] || {}) };
  }

  function exportJSON() { return JSON.stringify(data, null, 2); }

  function importJSON(str) {
    const parsed = JSON.parse(str);
    if (!parsed || typeof parsed !== 'object' || !parsed.cards) {
      throw new Error('Fichier de sauvegarde RemPodo invalide.');
    }
    data = {
      ...structuredClone(DEFAULT_DATA),
      ...parsed,
      settings: { ...DEFAULT_DATA.settings, ...(parsed.settings || {}) },
      learn: parsed.learn || {},
      xp: Number(parsed.xp) || 0
    };
    save();
  }

  function resetProgress() {
    data.cards = {};
    data.activity = {};
    data.juryHistory = [];
    data.learn = {};
    data.xp = 0;
    save();
  }

  return {
    get, subscribe, todayKey, updateSettings, getCardState,
    reviewCard, undoReview, scheduleForToday,
    getLearn, setLearn, addXp, addRecite,
    addCustomRem, updateCustomRem, deleteCustomRem,
    saveOcclusion, deleteOcclusion, addJurySession,
    toggleCollapsed, expandNode, getStreak, getTodayStats,
    exportJSON, importJSON, resetProgress
  };
})();
