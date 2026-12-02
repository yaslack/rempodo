/**
 * RemPodo Local Persistence Store (localStorage + JSON Export/Import)
 */
window.Store = (function () {
  const STORAGE_KEY = 'rempodo_data_v1';

  const DEFAULT_DATA = {
    version: 1,
    settings: {
      theme: 'light', // 'light' | 'dark'
      examDate: '', // YYYY-MM-DD
      dailyNewLimit: 25,
      clozeLevel: 1, // 1 = mots-clés, 2 = 55% masqué, 3 = page blanche
      desiredRetention: 0.9,
      showIllusHint: true
    },
    cards: {}, // cardId -> FSRS card state
    customRems: {}, // ficheId -> [{ id, partIdx, text, createdAt }]
    occlusions: [], // [{ id, ficheId, title, imageSrc, mode: 'hide-all'|'hide-one', boxes: [{id,x,y,w,h,label}] }]
    juryHistory: [], // [{ id, ficheId, date, score20, durationSec, planOk, missedParts: [] }]
    activity: {}, // YYYY-MM-DD -> { reviews: number, again: number, good: number }
    collapsedNodes: {} // nodeId -> true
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
        collapsedNodes: parsed.collapsedNodes || {}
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

  function get() {
    return data;
  }

  function todayKey(ts = Date.now()) {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function updateSettings(patch) {
    data.settings = { ...data.settings, ...patch };
    save();
  }

  function getCardState(cardId) {
    return data.cards[cardId] || window.FSRS.createCardState();
  }

  function reviewCard(cardId, rating) {
    const prev = getCardState(cardId);
    const next = window.FSRS.preview(prev, rating, {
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
    return next;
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
    if (found) {
      found.text = text.trim();
      save();
    }
  }

  function deleteCustomRem(ficheId, remId) {
    if (!data.customRems[ficheId]) return;
    data.customRems[ficheId] = data.customRems[ficheId].filter((r) => r.id !== remId);
    save();
  }

  function saveOcclusion(occ) {
    const idx = data.occlusions.findIndex((o) => o.id === occ.id);
    if (idx >= 0) {
      data.occlusions[idx] = occ;
    } else {
      data.occlusions.unshift(occ);
    }
    save();
    return occ;
  }

  function deleteOcclusion(occId) {
    data.occlusions = data.occlusions.filter((o) => o.id !== occId);
    save();
  }

  function addJurySession(entry) {
    data.juryHistory.unshift({
      id: 'jury_' + Date.now(),
      date: Date.now(),
      ...entry
    });
    if (data.juryHistory.length > 100) data.juryHistory.length = 100;
    save();
  }

  function toggleCollapsed(nodeId) {
    if (data.collapsedNodes[nodeId]) delete data.collapsedNodes[nodeId];
    else data.collapsedNodes[nodeId] = true;
    save();
  }

  function getStreak() {
    let streak = 0;
    const now = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const k = todayKey(d.getTime());
      const act = data.activity[k];
      if (act && act.reviews > 0) {
        streak++;
      } else if (i > 0) {
        break;
      }
    }
    return streak;
  }

  function getTodayStats() {
    return data.activity[todayKey()] || { reviews: 0, again: 0, good: 0 };
  }

  function exportJSON() {
    return JSON.stringify(data, null, 2);
  }

  function importJSON(str) {
    const parsed = JSON.parse(str);
    if (!parsed || typeof parsed !== 'object' || !parsed.cards) {
      throw new Error('Fichier de sauvegarde RemPodo invalide.');
    }
    data = {
      ...structuredClone(DEFAULT_DATA),
      ...parsed,
      settings: { ...DEFAULT_DATA.settings, ...(parsed.settings || {}) }
    };
    save();
  }

  function resetProgress() {
    data.cards = {};
    data.activity = {};
    data.juryHistory = [];
    save();
  }

  return {
    get,
    subscribe,
    todayKey,
    updateSettings,
    getCardState,
    reviewCard,
    scheduleForToday,
    addCustomRem,
    updateCustomRem,
    deleteCustomRem,
    saveOcclusion,
    deleteOcclusion,
    addJurySession,
    toggleCollapsed,
    getStreak,
    getTodayStats,
    exportJSON,
    importJSON,
    resetProgress
  };
})();
