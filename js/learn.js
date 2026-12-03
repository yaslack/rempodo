/**
 * RemPodo « Par cœur » — apprendre les 25 fiches partie par partie, en retirant l'aide petit à petit :
 *   1. Découvre  : lire (et écouter) la partie, mots-clés surlignés
 *   2. Complète  : les mots-clés sont cachés, on les dit puis on vérifie
 *   3. Initiales : il ne reste que la 1re lettre de chaque mot
 *   4. Récite    : page blanche, on récite à voix haute puis on coche les phrases dites
 * Une partie est « sue » quand on en récite au moins 80 % sans regarder. La date de la prochaine
 * récitation est calculée par FSRS (carte `oral_<fiche>_p<n>`, la même que celle du reste de l'app).
 */
window.Learn = (function () {
  const COLORS = ['#3B78D0', '#D6453D', '#8A55C9', '#E0922A', '#23998A', '#3F9E5C', '#D9628F', '#1F6B87'];
  const SHORT = ['Intro', 'Étiologie', 'Physiopatho', 'Clinique', 'Diagnostic', 'Traitement', 'Pronostic', 'Prévention'];
  const STEPS = [
    { id: 'read', name: 'Découvre', icon: 'book' },
    { id: 'cloze', name: 'Complète', icon: 'pencil' },
    { id: 'ini', name: 'Initiales', icon: 'letters' },
    { id: 'recite', name: 'Récite', icon: 'mic' }
  ];
  const KNOWN = 4;
  const PASS = 0.8;
  const STOP = new Set(('les des une pour dans avec sur par est sont peut peuvent plus très mais comme aussi cette cet ces qui que dont elle elles ils nous vous leur leurs tout tous toute toutes être avoir fait faire sans sous entre chez quand alors donc ainsi car puis parfois souvent surtout notamment exemple cela ceci même bien peu trop après avant pendant selon vers contre autre autres chaque quel quelle quels quelles notre votre ont été elle aux the du de la le un et ou en il on se ne pas à au si sa son ses').split(' '));

  let S = null;          // séance en cours
  let host = null;       // conteneur (#main-view)
  const infoCache = new Map();

  const esc = (s) => window.Deck.escapeHtml(s);
  const ic = (n, s = 18) => window.Icons.get(n, s);
  const pad = (n) => String(n).padStart(2, '0');
  const color = (i) => COLORS[i % COLORS.length];
  const lkey = (fid, i) => `${fid}_${i}`;
  const cardId = (fid, i) => `oral_${fid}_p${i + 1}`;
  const settings = () => window.Store.get().settings;

  // ---------------------------------------------------------------- progression
  function level(fid, i) { return window.Store.getLearn(lkey(fid, i)).step || 0; }
  function isKnown(fid, i) { return level(fid, i) >= KNOWN; }
  function fiche(fid) { return window.Deck.getFiche(fid); }

  function ficheProgress(fid) {
    const f = fiche(fid);
    if (!f) return { known: 0, total: 0, levels: [], started: false };
    const levels = f.parts.map((_, i) => level(fid, i));
    return {
      known: levels.filter((l) => l >= KNOWN).length,
      total: levels.length,
      levels,
      started: levels.some((l) => l > 0)
    };
  }
  function ficheKnown(fid) { const p = ficheProgress(fid); return p.total > 0 && p.known === p.total; }

  function globalProgress() {
    let parts = 0, known = 0, fichesKnown = 0;
    for (const f of window.PEDI) {
      const p = ficheProgress(f.id);
      parts += p.total; known += p.known;
      if (p.known === p.total) fichesKnown++;
    }
    return { parts, known, fichesKnown, fiches: window.PEDI.length };
  }

  function currentFiche() {
    const s = settings().currentFiche;
    if (s && fiche(s) && !ficheKnown(s)) return s;
    const f = window.PEDI.find((x) => !ficheKnown(x.id));
    return f ? f.id : null;
  }

  function dueParts(fid = null) {
    const now = Date.now();
    const out = [];
    for (const f of window.PEDI) {
      if (fid && f.id !== fid) continue;
      f.parts.forEach((_, i) => {
        if (!isKnown(f.id, i)) return;
        const st = window.Store.getCardState(cardId(f.id, i));
        if (st.state !== 'new' && window.FSRS.isDue(st, now)) out.push({ fid: f.id, i, due: st.due });
      });
    }
    return out.sort((a, b) => a.due - b.due);
  }

  function nextNewParts(fid, n) {
    const f = fiche(fid);
    if (!f) return [];
    return f.parts.map((_, i) => i).filter((i) => !isKnown(fid, i)).slice(0, n);
  }

  function todayPlan() {
    const due = dueParts();
    const fid = currentFiche();
    const fresh = fid ? nextNewParts(fid, settings().newPerSession || 2) : [];
    return { due: due.length, fid, fresh: fresh.length };
  }

  // ---------------------------------------------------------------- texte d'une partie
  function plain(say) { return (say || '').replace(/\*\*([^*]+)\*\*/g, '$1'); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function termRe(term) {
    const body = escRe(term.trim()).replace(/['’]/g, "['’]").replace(/\s+/g, '\\s+');
    return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'giu');
  }

  // Plages [début, fin[ des mots-clés dans `str` (les plus longs d'abord, sans chevauchement)
  function findRanges(str, terms) {
    const taken = new Uint8Array(str.length);
    const ranges = [];
    for (const t of terms) {
      for (const m of str.matchAll(termRe(t))) {
        const s = m.index, e = s + m[0].length;
        let free = true;
        for (let k = s; k < e; k++) if (taken[k]) { free = false; break; }
        if (!free) continue;
        taken.fill(1, s, e);
        ranges.push([s, e]);
      }
    }
    return ranges.sort((a, b) => a[0] - b[0]);
  }

  function markHtml(str, terms) {
    let out = '', pos = 0;
    for (const [s, e] of findRanges(str, terms)) {
      out += esc(str.slice(pos, s)) + `<mark class="kw">${esc(str.slice(s, e))}</mark>`;
      pos = e;
    }
    return out + esc(str.slice(pos));
  }

  function splitSentences(text) {
    const raw = text.match(/[^.!?…]+(?:[.!?…]+["»)]?|$)/g) || [text];
    const out = [];
    for (let s of raw) {
      s = s.trim();
      if (!s) continue;
      if (out.length && (s.length < 26 || /^[a-zà-ÿ]/.test(s))) out[out.length - 1] += ' ' + s;
      else out.push(s);
    }
    // une phrase très longue devient deux idées à cocher
    return out.flatMap((s) => {
      if (s.length < 190) return [s];
      const cut = s.search(/[;:] /);
      return cut > 50 && cut < s.length - 40 ? [s.slice(0, cut + 1), s.slice(cut + 2)] : [s];
    });
  }

  function partInfo(fid, i) {
    const k = lkey(fid, i);
    if (infoCache.has(k)) return infoCache.get(k);
    const f = fiche(fid);
    const p = f.parts[i];
    const text = plain(p.say);
    const memo = (f.memo && f.memo[i] && f.memo[i].k) || '';
    const cand = [];
    for (const m of (p.say || '').matchAll(/\*\*([^*]+)\*\*/g)) cand.push(m[1].trim());
    memo.split(/\s*[·;,+/]\s*/).forEach((c) => {
      c = c.replace(/[()«»"]/g, ' ').replace(/\s+/g, ' ').trim();
      if (c.length >= 3) cand.push(c);
    });
    // garde les termes présents dans le texte ; sinon leurs mots importants
    const terms = [];
    for (const t of [...new Set(cand)]) {
      if (termRe(t).test(text)) { terms.push(t); continue; }
      for (const w of t.split(/[\s'’-]+/)) {
        const strong = w.length >= 5 && !STOP.has(w.toLowerCase());
        const acro = w.length >= 2 && w === w.toUpperCase() && /\p{L}/u.test(w);
        if ((strong || acro) && termRe(w).test(text)) terms.push(w);
      }
    }
    const uniq = [...new Set(terms)].sort((a, b) => b.length - a.length);

    // découpe en unités : mot-clé (bloc), mot, séparateur
    const units = [];
    const pushPlain = (str) => {
      for (const m of str.matchAll(/([\p{L}\p{N}]+)|([^\p{L}\p{N}]+)/gu)) {
        units.push(m[1] ? { k: 'w', text: m[1] } : { k: 's', text: m[2] });
      }
    };
    let pos = 0;
    for (const [s, e] of findRanges(text, uniq)) {
      if (s > pos) pushPlain(text.slice(pos, s));
      units.push({ k: 'key', text: text.slice(s, e) });
      pos = e;
    }
    if (pos < text.length) pushPlain(text.slice(pos));

    // trous : les mots-clés, complétés par des mots longs si besoin
    const words = units.filter((u) => u.k === 'w').length + units.filter((u) => u.k === 'key').length;
    const target = Math.max(3, Math.min(9, Math.round(words / 8)));
    let keys = units.map((u, idx) => (u.k === 'key' ? idx : -1)).filter((x) => x >= 0);
    if (keys.length > 12) keys = keys.filter((_, n) => n % Math.ceil(keys.length / 12) === 0);
    const blanks = new Set(keys);
    if (blanks.size < target) {
      let toggle = false;
      units.forEach((u, idx) => {
        if (blanks.size >= target || u.k !== 'w') return;
        if (u.text.length < 7 || STOP.has(u.text.toLowerCase())) return;
        toggle = !toggle;
        if (toggle) blanks.add(idx);
      });
    }

    const info = {
      f, p, i, text, memo,
      memoChips: memo.split('·').map((s) => s.trim()).filter(Boolean),
      terms: uniq,
      units,
      blankOrder: [...blanks].sort((a, b) => a - b),
      sentences: splitSentences(text),
      illus: window.Deck.getPartIllus(fid, i)
    };
    infoCache.set(k, info);
    return info;
  }

  // ---------------------------------------------------------------- lecture à voix haute
  const TTS = {
    on: false,
    supported() { return 'speechSynthesis' in window; },
    voice() {
      const vs = speechSynthesis.getVoices();
      return vs.find((v) => /^fr[-_]FR/i.test(v.lang) && /Audrey|Amélie|Amelie|Thomas|Marie|Google/i.test(v.name))
        || vs.find((v) => /^fr/i.test(v.lang)) || null;
    },
    speak(text, onEnd) {
      if (!this.supported()) { window.App.toast('Lecture vocale indisponible sur cet appareil'); return; }
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      const v = this.voice();
      if (v) u.voice = v;
      u.rate = settings().ttsRate || 1;
      u.onend = u.onerror = () => { this.on = false; onEnd && onEnd(); };
      this.on = true;
      speechSynthesis.speak(u);
    },
    stop() { if (this.supported()) speechSynthesis.cancel(); this.on = false; }
  };

  // ---------------------------------------------------------------- construction des séances
  function ladder(list) {
    // list : [{fid, i}] — on entrelace les parties pour espacer les répétitions
    const need = list.map((x) => ({ ...x, lv: isKnown(x.fid, x.i) ? 2 : level(x.fid, x.i) }));
    const steps = [];
    need.forEach((x) => {
      if (x.lv < 1) steps.push({ t: 'read', fid: x.fid, i: x.i });
      if (x.lv < 2) steps.push({ t: 'cloze', fid: x.fid, i: x.i });
    });
    need.forEach((x) => { if (x.lv < 3) steps.push({ t: 'ini', fid: x.fid, i: x.i }); });
    need.forEach((x) => steps.push({ t: 'recite', fid: x.fid, i: x.i }));
    return steps;
  }

  function begin(opts) {
    TTS.stop();
    S = {
      kind: opts.kind,
      title: opts.title,
      fid: opts.fid || null,
      back: opts.back || 'dashboard',
      steps: opts.steps,
      pos: 0,
      xp: 0,
      recites: 0,
      passed: [],
      failed: 0,
      pctSum: 0,
      combo: 0,
      bestCombo: 0,
      keysOk: 0,
      keysTotal: 0,
      touched: new Set(opts.steps.map((s) => s.fid)),
      knownBefore: globalProgress().known,
      ui: freshUi()
    };
    window.App.showLearn();
  }

  function freshUi() {
    return { revealed: new Set(), all: false, peek: new Set(), checked: new Set(), hint: false, phase: 'ask', result: null };
  }

  function startDaily(back = 'dashboard') {
    const due = dueParts().slice(0, 12).map((x) => ({ t: 'recite', fid: x.fid, i: x.i, review: true }));
    const fid = currentFiche();
    const fresh = fid ? nextNewParts(fid, settings().newPerSession || 2).map((i) => ({ fid, i })) : [];
    let steps = [...due, ...ladder(fresh)];
    let title = 'Séance du jour';
    if (!steps.length) {
      // tout est su et rien à revoir : on récite la fiche la plus ancienne
      const oldest = [...window.PEDI].sort((a, b) => lastSeen(a.id) - lastSeen(b.id))[0];
      steps = oldest.parts.map((_, i) => ({ t: 'recite', fid: oldest.id, i, review: true }));
      title = `Révision : ${oldest.title}`;
    }
    begin({ kind: 'daily', title, fid, steps, back });
  }

  function lastSeen(fid) {
    const f = fiche(fid);
    return Math.max(0, ...f.parts.map((_, i) => window.Store.getLearn(lkey(fid, i)).t || 0));
  }

  function startFiche(fid, back = 'fiche') {
    const f = fiche(fid);
    if (!f) return;
    const fresh = nextNewParts(fid, settings().newPerSession || 2);
    if (fresh.length) {
      window.Store.updateSettings({ currentFiche: fid });
      const due = dueParts(fid).map((x) => ({ t: 'recite', fid, i: x.i, review: true }));
      begin({ kind: 'fiche', title: f.title, fid, steps: [...due, ...ladder(fresh.map((i) => ({ fid, i })))], back });
    } else {
      startReciteAll(fid, back);
    }
  }

  function startReciteAll(fid, back = 'fiche') {
    const f = fiche(fid);
    begin({ kind: 'all', title: `Toute la fiche : ${f.title}`, fid, back,
      steps: f.parts.map((_, i) => ({ t: 'recite', fid, i, review: isKnown(fid, i) })) });
  }

  function startPart(fid, i, back = 'fiche') {
    const f = fiche(fid);
    const steps = isKnown(fid, i)
      ? [{ t: 'ini', fid, i }, { t: 'recite', fid, i, review: true }]
      : ladder([{ fid, i }]);
    begin({ kind: 'part', title: `${f.title} · ${f.parts[i].title}`, fid, steps, back });
  }

  // Parties ratées à l'oral blanc : initiales puis récitation
  function startParts(fid, list, back = 'fiche') {
    const f = fiche(fid);
    if (!f || !list || !list.length) return;
    const steps = [];
    list.forEach((i) => steps.push({ t: 'ini', fid, i }));
    list.forEach((i) => steps.push({ t: 'recite', fid, i, review: isKnown(fid, i) }));
    begin({ kind: 'part', title: `Oublis : ${f.title}`, fid, steps, back });
  }

  function startKeys(fid, back = 'fiche') {
    let steps;
    let title;
    if (fid) {
      const f = fiche(fid);
      steps = f.parts.map((_, i) => ({ t: 'keys', fid, i }));
      title = `Mots-clés : ${f.title}`;
    } else {
      const pool = [];
      window.PEDI.forEach((f) => f.parts.forEach((_, i) => { if (level(f.id, i) > 0) pool.push({ fid: f.id, i }); }));
      const src = pool.length >= 4 ? pool : window.PEDI.flatMap((f) => f.parts.map((_, i) => ({ fid: f.id, i })));
      steps = shuffle(src).slice(0, 10).map((x) => ({ t: 'keys', ...x }));
      title = 'Mots-clés express';
    }
    begin({ kind: 'keys', title, fid: fid || null, steps, back });
  }

  function shuffle(a) {
    const r = [...a];
    for (let k = r.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [r[k], r[j]] = [r[j], r[k]]; }
    return r;
  }

  // ---------------------------------------------------------------- avancer
  function cur() { return S && S.steps[S.pos]; }

  function bumpLevel(step, n) {
    const L = window.Store.getLearn(lkey(step.fid, step.i));
    if ((L.step || 0) < n) window.Store.setLearn(lkey(step.fid, step.i), { step: n });
  }

  function gain(n) {
    S.xp += n;
    window.Store.addXp(n);
  }

  function next() {
    TTS.stop();
    const step = cur();
    if (step && S.ui.phase !== 'result') {
      if (step.t === 'read') { bumpLevel(step, 1); gain(5); }
      if (step.t === 'cloze') { bumpLevel(step, 2); gain(5); }
      if (step.t === 'ini') { bumpLevel(step, 3); gain(5); }
    }
    S.pos++;
    S.ui = freshUi();
    window.FX && window.FX.pop();
    render();
    host && host.scrollTo({ top: 0 });
    if (S.pos >= S.steps.length) {
      const gp = globalProgress();
      if (S.passed.length || S.keysOk) window.FX && window.FX.celebrate();
      S.knownAfter = gp.known;
    }
  }

  function validateRecite() {
    const step = cur();
    const info = partInfo(step.fid, step.i);
    const total = info.sentences.length || 1;
    const pct = S.ui.checked.size / total;
    const L = window.Store.getLearn(lkey(step.fid, step.i));
    const wasKnown = (L.step || 0) >= KNOWN;
    let rating = pct >= PASS ? 3 : pct >= 0.5 ? 2 : 1;
    if (pct === 1 && !S.ui.hint && wasKnown) rating = 4;
    if (S.ui.hint && rating > 3) rating = 3;
    window.Store.reviewCard(cardId(step.fid, step.i), rating);
    window.Store.addRecite();

    let xp = Math.max(2, Math.round(20 * pct) + (pct === 1 ? 10 : 0) - (S.ui.hint ? 5 : 0));
    const passed = pct >= PASS;
    if (passed) {
      window.Store.setLearn(lkey(step.fid, step.i), { step: KNOWN, best: Math.max(L.best || 0, Math.round(pct * 100)) });
      S.combo++;
      S.bestCombo = Math.max(S.bestCombo, S.combo);
      if (S.combo >= 3) xp += 5;
      if (!S.passed.some((x) => x.fid === step.fid && x.i === step.i)) S.passed.push({ fid: step.fid, i: step.i, firstTime: !wasKnown });
    } else {
      const back = wasKnown ? (pct < 0.5 ? 2 : KNOWN) : 3;
      window.Store.setLearn(lkey(step.fid, step.i), { step: back });
      S.combo = 0;
      S.failed++;
      if ((step.retry || 0) < 2) {
        S.steps.push({ t: 'ini', fid: step.fid, i: step.i, retry: (step.retry || 0) + 1 });
        S.steps.push({ t: 'recite', fid: step.fid, i: step.i, retry: (step.retry || 0) + 1 });
      }
    }
    S.recites++;
    S.pctSum += pct;
    gain(xp);
    const fp = ficheProgress(step.fid);
    S.ui.phase = 'result';
    S.ui.result = { pct, passed, xp, ficheDone: passed && fp.known === fp.total && !wasKnown };
    window.FX && window.FX.rateFeedback(passed ? (pct === 1 ? 4 : 3) : 1);
    if (S.ui.result.ficheDone) window.FX && window.FX.celebrate();
    render();
  }

  function answerKeys(ok) {
    const step = cur();
    S.keysTotal++;
    if (ok) { S.keysOk++; gain(3); }
    window.FX && window.FX.rateFeedback(ok ? 3 : 1);
    if (!ok && (step.retry || 0) < 1) S.steps.push({ ...step, retry: 1 });
    next();
  }

  // ---------------------------------------------------------------- rendu
  function stepsTrack(step) {
    if (step.t === 'keys' || (step.t === 'recite' && step.review)) return '';
    const idx = STEPS.findIndex((s) => s.id === step.t);
    return `
      <div class="ls-ladder" aria-label="Étapes">
        ${STEPS.map((s, k) => `
          <span class="ls-rung ${k < idx ? 'done' : ''} ${k === idx ? 'on' : ''}">
            <span class="ls-rung-ic">${k < idx ? ic('check', 13) : ic(s.icon, 13)}</span><span class="ls-rung-txt">${s.name}</span>
          </span>`).join('')}
      </div>`;
  }

  function band(step, info) {
    const f = info.f;
    return `
      <div class="ls-band">
        <span class="ls-num">${step.i + 1}</span>
        <div class="ls-band-txt">
          <small>Fiche ${f.n} · ${esc(f.title)}</small>
          <strong>${esc(info.p.title)}</strong>
          <em>${esc(info.p.q || '')}</em>
        </div>
        ${step.review ? `<span class="ls-tag">${ic('refresh', 12)} Révision</span>` : ''}
      </div>`;
  }

  function illusRow(info) {
    if (!info.illus.length) return '';
    return `<div class="ls-illus">${info.illus.map((src) => `
      <img src="${esc(src)}" alt="" loading="lazy" class="zoomable-img" data-src="${esc(src)}" data-cap="${esc(info.f.title + ' — ' + info.p.title)}">`).join('')}</div>`;
  }

  function memoChips(info, cls = '') {
    if (!info.memoChips.length) return '';
    return `<div class="ls-chips ${cls}">${info.memoChips.map((c) => `<span class="ls-chip">${esc(c)}</span>`).join('')}</div>`;
  }

  function bodyRead(step, info) {
    return {
      hint: `${ic('volume', 15)} Lis-la <b>à voix haute</b>, deux fois. Dire les mots aide à les retenir.`,
      html: `
        <div class="ls-text">${markHtml(info.text, info.terms)}</div>
        ${info.memoChips.length ? `<div class="ls-sub">${ic('key', 14)} À retenir</div>${memoChips(info)}` : ''}
        ${illusRow(info)}`,
      actions: `
        ${TTS.supported() ? `<button type="button" class="cbtn light" id="ls-tts">${TTS.on ? ic('stop', 16) + ' Stop' : ic('volume', 17) + ' Écouter'}</button>` : ''}
        <button type="button" class="cbtn" data-primary id="ls-next">J'ai lu ${ic('arrowRight', 17)}</button>`
    };
  }

  function bodyCloze(step, info) {
    const order = info.blankOrder;
    const blanks = new Set(order);
    const html = info.units.map((u, idx) => {
      if (!blanks.has(idx)) return u.k === 'key' ? `<span class="kwsoft">${esc(u.text)}</span>` : esc(u.text);
      if (S.ui.revealed.has(idx)) return `<span class="blank open">${esc(u.text)}</span>`;
      const len = Math.min(14, Math.max(3, u.text.length));
      return `<button type="button" class="blank" data-blank="${idx}" style="--len:${len}" aria-label="Mot caché"></button>`;
    }).join('');
    const left = order.filter((idx) => !S.ui.revealed.has(idx)).length;
    return {
      hint: `${ic('pencil', 15)} Dis le mot caché <b>avant</b> de toucher le trou.`,
      html: `<div class="ls-text">${html}</div>
        <div class="ls-count">${order.length - left} / ${order.length} trous</div>`,
      actions: left
        ? `<button type="button" class="cbtn light" id="ls-allblanks">Tout voir</button>
           <button type="button" class="cbtn" data-primary id="ls-oneblank">Trou suivant</button>`
        : `<button type="button" class="cbtn" data-primary id="ls-next">Continuer ${ic('arrowRight', 17)}</button>`
    };
  }

  function initialOf(word) { return word.charAt(0); }

  function bodyIni(step, info) {
    const html = info.units.map((u, idx) => {
      if (u.k === 's') return esc(u.text.replace(/\s+/g, ' '));
      const open = S.ui.all || S.ui.peek.has(idx);
      if (u.k === 'key') {
        if (open) return `<span class="ini-word key">${esc(u.text)}</span>`;
        const ini = u.text.split(/([\s'’-]+)/).map((w) => (/^[\s'’-]+$/.test(w) ? w.replace(/\s+/g, ' ') : initialOf(w))).join('');
        return `<button type="button" class="ini key" data-peek="${idx}">${esc(ini)}</button>`;
      }
      return open ? `<span class="ini-word">${esc(u.text)}</span>` : `<button type="button" class="ini" data-peek="${idx}">${esc(initialOf(u.text))}</button>`;
    }).join('');
    return {
      hint: `${ic('letters', 15)} Récite le texte <b>avec seulement les initiales</b>. Touche une lettre si tu bloques.`,
      html: `<div class="ls-text ls-ini ${S.ui.all ? 'all' : ''}">${html}</div>`,
      actions: `
        <button type="button" class="cbtn light" id="ls-iniall">${S.ui.all ? ic('eyeOff', 16) + ' Cacher' : ic('eye', 16) + ' Voir le texte'}</button>
        <button type="button" class="cbtn" data-primary id="ls-next">Je l'ai dit ${ic('arrowRight', 17)}</button>`
    };
  }

  function bodyRecite(step, info) {
    if (S.ui.phase === 'ask') {
      return {
        hint: '',
        html: `
          <div class="ls-recite">
            <div class="ls-mic">${ic('mic', 34)}</div>
            <p class="ls-big">Récite la partie ${step.i + 1}</p>
            <p class="ls-q">« ${esc(info.p.q || info.p.title)} »</p>
            <p class="ls-muted">À voix haute, sans regarder, comme devant le jury.</p>
            ${S.ui.hint
              ? `<div class="ls-sub">${ic('bulb', 14)} Indice</div>${memoChips(info)}`
              : (info.memoChips.length ? `<button type="button" class="ls-link" id="ls-hint">${ic('bulb', 15)} Un indice ? (mots-clés)</button>` : '')}
          </div>`,
        actions: `<button type="button" class="cbtn" data-primary id="ls-check">J'ai récité, je vérifie</button>`
      };
    }
    const total = info.sentences.length || 1;
    const n = S.ui.checked.size;
    const pct = Math.round((n / total) * 100);
    const rows = info.sentences.map((s, k) => `
      <button type="button" class="ls-check ${S.ui.checked.has(k) ? 'on' : ''}" data-check="${k}" ${S.ui.phase === 'result' ? 'disabled' : ''}>
        <span class="ls-box">${ic('check', 15)}</span>
        <span class="ls-check-txt">${markHtml(s, info.terms)}</span>
      </button>`).join('');
    return {
      hint: `${ic('check', 15)} Touche chaque idée que tu as <b>vraiment dite</b>.`,
      html: `
        <div class="ls-checklist">${rows}</div>
        <div class="ls-score ${pct >= PASS * 100 ? 'ok' : pct >= 50 ? 'mid' : 'low'}">
          <div class="ls-score-bar"><span style="width:${pct}%"></span><i style="left:${PASS * 100}%"></i></div>
          <span class="ls-score-txt">${n} / ${total} · ${pct} %</span>
        </div>`,
      actions: S.ui.phase === 'result' ? '' : `
        <button type="button" class="cbtn light" id="ls-checkall">Tout dit</button>
        <button type="button" class="cbtn" data-primary id="ls-validate">Valider</button>`
    };
  }

  function bodyKeys(step, info) {
    if (S.ui.phase === 'ask') {
      return {
        hint: `${ic('key', 15)} Dis les mots-clés de cette partie, puis vérifie.`,
        html: `
          <div class="ls-recite">
            <div class="ls-mic">${ic('key', 30)}</div>
            <p class="ls-big">${esc(info.p.title)}</p>
            <p class="ls-q">« ${esc(info.p.q || '')} »</p>
          </div>`,
        actions: `<button type="button" class="cbtn" data-primary id="ls-showkeys">Voir les mots-clés</button>`
      };
    }
    return {
      hint: '',
      html: `
        <div class="ls-recite">
          <p class="ls-big">${esc(info.p.title)}</p>
          ${memoChips(info, 'big') || `<div class="ls-text">${markHtml(info.text, info.terms)}</div>`}
        </div>`,
      actions: `
        <button type="button" class="cbtn bad" id="ls-keys-no">${ic('x', 17)} Pas su</button>
        <button type="button" class="cbtn good" data-primary id="ls-keys-ok">${ic('check', 17)} Su</button>`
    };
  }

  function resultSheet() {
    const r = S.ui.result;
    if (!r) return '';
    const pct = Math.round(r.pct * 100);
    const tone = r.passed ? 'good' : r.pct >= 0.5 ? 'mid' : 'bad';
    const title = r.ficheDone ? 'Fiche entière sue !' : r.passed ? (pct === 100 ? 'Parfait !' : 'Partie sue !') : r.pct >= 0.5 ? 'Presque !' : 'On la retravaille';
    const sub = r.ficheDone ? 'Les 8 parties de la fiche sont dans ta tête. Elles reviendront juste avant que tu les oublies.'
      : r.passed ? (S.combo >= 3 ? `Série de ${S.combo} parties réussies d'affilée.` : 'Elle reviendra juste avant que tu l\'oublies.')
        : 'Elle revient tout à l\'heure dans la séance, avec les initiales.';
    return `
      <div class="ls-sheet ${tone}">
        <div class="ls-sheet-head">
          <span class="ls-sheet-ic">${ic(r.passed ? 'check' : 'refresh', 22)}</span>
          <div><strong>${title}</strong><span>${sub}</span></div>
          <span class="ls-sheet-xp">${ic('star', 14)} +${r.xp}</span>
        </div>
        <button type="button" class="cbtn ${tone === 'good' ? 'good' : tone === 'mid' ? 'warn' : 'bad'}" data-primary id="ls-next">Continuer</button>
      </div>`;
  }

  function renderEnd() {
    const gp = globalProgress();
    const avg = S.recites ? Math.round((S.pctSum / S.recites) * 100) : null;
    const goal = settings().dailyGoal || 6;
    const today = window.Store.getTodayStats();
    const newly = S.passed.filter((x) => x.firstTime).length;
    const fichesHtml = [...S.touched].filter(Boolean).map((fid) => {
      const f = fiche(fid);
      const fp = ficheProgress(fid);
      return `
        <div class="end-fiche">
          <div class="end-fiche-head"><span>Fiche ${f.n} · ${esc(f.title)}</span><b>${fp.known}/${fp.total}</b></div>
          ${partBar(fid, true)}
        </div>`;
    }).join('');
    const more = S.fid && !ficheKnown(S.fid) && (S.kind === 'daily' || S.kind === 'fiche');
    host.innerHTML = `
      <div class="ls ls-end">
        <div class="end-hero">
          <div class="end-medal">${ic('trophy', 40)}</div>
          <h1>Séance terminée</h1>
          <p>${newly ? `${newly} nouvelle${newly > 1 ? 's' : ''} partie${newly > 1 ? 's' : ''} apprise${newly > 1 ? 's' : ''} par cœur.` : S.keysTotal ? `${S.keysOk} / ${S.keysTotal} mots-clés retrouvés.` : 'Tes révisions sont faites.'}</p>
        </div>
        <div class="end-tiles">
          <div class="end-tile xp"><b>+${S.xp}</b><span>XP</span></div>
          <div class="end-tile"><b>${avg == null ? S.keysOk : avg + ' %'}</b><span>${avg == null ? 'su' : 'récité'}</span></div>
          <div class="end-tile"><b>${Math.min(today.recites, goal)}/${goal}</b><span>objectif</span></div>
        </div>
        ${fichesHtml ? `<div class="end-fiches">${fichesHtml}</div>` : ''}
        <div class="end-total">${ic('heartFill', 15)} <b>${gp.known}</b> partie${gp.known > 1 ? 's' : ''} sue${gp.known > 1 ? 's' : ''} sur ${gp.parts} · <b>${gp.fichesKnown}</b>/${gp.fiches} fiche${gp.fichesKnown > 1 ? 's' : ''} entière${gp.fichesKnown > 1 ? 's' : ''}</div>
        <div class="ls-actions end-actions">
          ${more ? `<button type="button" class="cbtn" data-primary id="ls-more">${ic('plus', 17)} Encore ${settings().newPerSession || 2} parties</button>` : ''}
          <button type="button" class="cbtn ${more ? 'light' : ''}" ${more ? '' : 'data-primary'} id="ls-close-end">Terminer</button>
        </div>
      </div>`;
    host.querySelector('#ls-more')?.addEventListener('click', () => startFiche(S.fid, S.back));
    host.querySelector('#ls-close-end')?.addEventListener('click', close);
  }

  function render() {
    if (!host || !S) return;
    const step = cur();
    if (!step) { renderEnd(); return; }
    const info = partInfo(step.fid, step.i);
    const body = step.t === 'read' ? bodyRead(step, info)
      : step.t === 'cloze' ? bodyCloze(step, info)
        : step.t === 'ini' ? bodyIni(step, info)
          : step.t === 'recite' ? bodyRecite(step, info)
            : bodyKeys(step, info);
    const pct = Math.round((S.pos / S.steps.length) * 100);

    host.innerHTML = `
      <div class="ls" style="--pc:${color(step.i)}">
        <header class="ls-top">
          <button type="button" class="ls-x" id="ls-close" aria-label="Quitter la séance">${ic('x', 20)}</button>
          <div class="ls-progress"><span style="width:${pct}%"></span></div>
          <span class="ls-xp ${S.combo >= 3 ? 'hot' : ''}">${S.combo >= 3 ? ic('flame', 15) + S.combo : ic('star', 14) + S.xp}</span>
        </header>
        <section class="ls-card card-enter">
          ${band(step, info)}
          ${stepsTrack(step)}
          ${body.hint ? `<p class="ls-hint">${body.hint}</p>` : ''}
          <div class="ls-body">${body.html}</div>
        </section>
        ${body.actions ? `<div class="ls-actions">${body.actions}</div>` : ''}
        ${S.ui.phase === 'result' ? resultSheet() : ''}
      </div>`;
    bind(step, info);
  }

  function bind(step, info) {
    const $ = (sel) => host.querySelector(sel);
    $('#ls-close')?.addEventListener('click', close);
    $('#ls-next')?.addEventListener('click', next);

    $('#ls-tts')?.addEventListener('click', () => {
      if (TTS.on) { TTS.stop(); render(); return; }
      TTS.speak(info.text, () => { if (cur() === step) render(); });
      render();
    });

    host.querySelectorAll('[data-blank]').forEach((b) => b.addEventListener('click', () => {
      S.ui.revealed.add(Number(b.dataset.blank));
      window.FX && window.FX.pop();
      render();
    }));
    $('#ls-oneblank')?.addEventListener('click', () => {
      const idx = info.blankOrder.find((x) => !S.ui.revealed.has(x));
      if (idx != null) S.ui.revealed.add(idx);
      window.FX && window.FX.pop();
      render();
    });
    $('#ls-allblanks')?.addEventListener('click', () => { info.blankOrder.forEach((x) => S.ui.revealed.add(x)); render(); });

    host.querySelectorAll('[data-peek]').forEach((b) => b.addEventListener('click', () => {
      S.ui.peek.add(Number(b.dataset.peek));
      window.FX && window.FX.pop();
      render();
    }));
    $('#ls-iniall')?.addEventListener('click', () => { S.ui.all = !S.ui.all; render(); });

    $('#ls-hint')?.addEventListener('click', () => { S.ui.hint = true; render(); });
    $('#ls-check')?.addEventListener('click', () => { S.ui.phase = 'check'; window.FX && window.FX.pop(); render(); });
    host.querySelectorAll('[data-check]').forEach((b) => b.addEventListener('click', () => {
      const k = Number(b.dataset.check);
      if (S.ui.checked.has(k)) S.ui.checked.delete(k); else S.ui.checked.add(k);
      window.FX && window.FX.pop();
      render();
    }));
    $('#ls-checkall')?.addEventListener('click', () => { info.sentences.forEach((_, k) => S.ui.checked.add(k)); render(); });
    $('#ls-validate')?.addEventListener('click', validateRecite);

    $('#ls-showkeys')?.addEventListener('click', () => { S.ui.phase = 'check'; window.FX && window.FX.pop(); render(); });
    $('#ls-keys-ok')?.addEventListener('click', () => answerKeys(true));
    $('#ls-keys-no')?.addEventListener('click', () => answerKeys(false));

    host.querySelectorAll('.zoomable-img').forEach((img) => img.addEventListener('click', () => window.App.openLightbox(img.dataset.src, img.dataset.cap)));

    if (S.ui.phase === 'result') requestAnimationFrame(() => host.querySelector('.ls-sheet')?.classList.add('in'));
  }

  function close() {
    TTS.stop();
    const back = S ? S.back : 'dashboard';
    const fid = S ? S.fid : null;
    S = null;
    window.App.leaveLearn(back, fid);
  }

  function mount(container) {
    host = container;
    if (!S) startDaily();
    render();
  }

  function active() { return !!S; }

  function handleKeydown(e) {
    if (!S || e.target.matches('input, textarea, select')) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.code === 'Space' || e.key === 'Enter') {
      const btn = host && host.querySelector('[data-primary]');
      if (btn) { e.preventDefault(); btn.click(); }
    }
  }

  // ---------------------------------------------------------------- visuels réutilisés ailleurs
  function partBar(fid, big = false) {
    const fp = ficheProgress(fid);
    return `<div class="pbar ${big ? 'big' : ''}">${fp.levels.map((l, i) => `
      <span class="pseg lv${Math.min(l, KNOWN)}" style="--pc:${color(i)}" title="${i + 1}. ${esc(SHORT[i] || '')}"></span>`).join('')}</div>`;
  }

  function ringSvg(fid, size = 58) {
    const f = fiche(fid);
    const fp = ficheProgress(fid);
    const c = 29, r = 23, n = f.parts.length, gap = 13;
    const arcs = fp.levels.map((l, i) => {
      const a0 = ((-90 + (i * 360) / n + gap / 2) * Math.PI) / 180;
      const a1 = ((-90 + ((i + 1) * 360) / n - gap / 2) * Math.PI) / 180;
      const d = `M${(c + r * Math.cos(a0)).toFixed(2)} ${(c + r * Math.sin(a0)).toFixed(2)}A${r} ${r} 0 0 1 ${(c + r * Math.cos(a1)).toFixed(2)} ${(c + r * Math.sin(a1)).toFixed(2)}`;
      const cls = l >= KNOWN ? 'full' : l > 0 ? 'half' : 'none';
      return `<path d="${d}" class="arc ${cls}" style="--pc:${color(i)}"/>`;
    }).join('');
    return `<svg class="ring8" viewBox="0 0 58 58" width="${size}" height="${size}" aria-hidden="true">${arcs}</svg>`;
  }

  return {
    COLORS, SHORT, color, level, isKnown, ficheProgress, ficheKnown, globalProgress, currentFiche,
    dueParts, todayPlan, partBar, ringSvg,
    startDaily, startFiche, startPart, startParts, startKeys, startReciteAll,
    mount, active, handleKeydown, stopAudio: () => TTS.stop()
  };
})();
