/**
 * RemPodo — contrôleur : barre du haut, navigation, accueil, liste des fiches, page d'une fiche, réglages.
 */
window.App = (function () {
  let activeView = 'dashboard';
  let activeFicheId = 'verrues';
  let fichesFilter = 'all';

  const esc = (s) => window.Deck.escapeHtml(s);
  const ic = (name, size = 18, cls = '') => window.Icons.get(name, size, cls);
  const pad = (n) => String(n).padStart(2, '0');
  const L = () => window.Learn;

  function shortTitle(t) {
    const s = t.replace(/^(Les |Le |La |L['’])/, '');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function daysToExam() {
    const d = window.Store.get().settings.examDate;
    if (!d) return null;
    return Math.ceil((new Date(d + 'T09:00:00').getTime() - Date.now()) / 86400000);
  }

  // ---------------------------------------------------------------- petits éléments
  function hydrateStaticIcons() {
    document.querySelectorAll('[data-icon]').forEach((el) => {
      el.innerHTML = ic(el.dataset.icon, el.classList.contains('tab-ic') ? 23 : 18);
    });
    const srch = document.getElementById('btn-open-search');
    if (srch) srch.innerHTML = ic('search', 20);
    const closeSrch = document.getElementById('btn-close-search');
    if (closeSrch) closeSrch.innerHTML = ic('x', 18);
  }

  function applyTheme() {
    const theme = window.Store.get().settings.theme || 'light';
    if (theme === 'dark') document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#16131D' : '#FFF6EE');
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function openLightbox(src, caption) {
    const modal = document.getElementById('lightbox-modal');
    const img = document.getElementById('lightbox-img');
    const cap = document.getElementById('lightbox-cap');
    if (!modal || !img) return;
    img.src = src;
    cap.textContent = caption || '';
    modal.classList.add('open');
  }
  function closeLightbox() { document.getElementById('lightbox-modal')?.classList.remove('open'); }

  function goalRing(done, goal, size = 64) {
    const r = 26, c = 2 * Math.PI * r;
    const p = Math.min(1, goal ? done / goal : 0);
    return `<svg class="goal-ring" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="32" cy="32" r="${r}" class="gr-bg"/>
      <circle cx="32" cy="32" r="${r}" class="gr-fg" style="stroke-dasharray:${c.toFixed(1)};stroke-dashoffset:${(c * (1 - p)).toFixed(1)}"/>
    </svg>`;
  }

  function renderChrome() {
    const streak = window.Store.getStreak();
    const xp = window.Store.get().xp || 0;
    const stats = document.getElementById('topbar-stats');
    if (stats) {
      stats.innerHTML = `
        <span class="stat-chip flame ${streak ? 'on' : ''}" title="Jours d'affilée">${ic('flame', 17)}<b>${streak}</b></span>
        <span class="stat-chip star" title="Points d'expérience">${ic('star', 16)}<b>${xp}</b></span>`;
    }
    const due = L().dueParts().length;
    const badge = document.getElementById('tab-due-badge');
    if (badge) { badge.textContent = due > 99 ? '99+' : due; badge.style.display = due ? '' : 'none'; }
    const tabView = { fiche: 'fiches', read: 'fiches', queue: 'dashboard', occlusion: 'stats' }[activeView] || activeView;
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.nav === tabView));
  }

  // ---------------------------------------------------------------- accueil
  function renderDashboard(container) {
    const s = window.Store.get().settings;
    const today = window.Store.getTodayStats();
    const goal = s.dailyGoal || 6;
    const plan = L().todayPlan();
    const gp = L().globalProgress();
    const days = daysToExam();
    const h = new Date().getHours();
    const hello = h < 5 ? 'Encore debout ?' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';

    const cf = plan.fid ? window.Deck.getFiche(plan.fid) : null;
    const cfp = cf ? L().ficheProgress(cf.id) : null;
    const cover = cf ? window.Deck.getCoverIllus(cf.id) : null;

    const todayLine = plan.due || plan.fresh
      ? [plan.due ? `${plan.due} partie${plan.due > 1 ? 's' : ''} à réciter` : '', plan.fresh ? `${plan.fresh} nouvelle${plan.fresh > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')
      : 'Tout est à jour : on récite une fiche pour garder le rythme';

    const tiles = window.PEDI.map((f) => {
      const fp = L().ficheProgress(f.id);
      const done = fp.known === fp.total;
      return `
        <button type="button" class="coll-tile ${done ? 'done' : ''} ${plan.fid === f.id ? 'cur' : ''}" data-open-fiche="${esc(f.id)}" title="${esc(f.title)} · ${fp.known}/${fp.total}">
          <span class="coll-ring">${L().ringSvg(f.id, 54)}<b>${done ? ic('check', 18) : f.n}</b></span>
          <span class="coll-name">${esc(shortTitle(f.title))}</span>
        </button>`;
    }).join('');

    container.innerHTML = `
      <div class="home">
        <section class="hello">
          <p class="kicker">${hello}</p>
          <h1>${days != null && days >= 0 ? `J-${days} <span>avant l'oral</span>` : 'Tes 25 fiches <span>par cœur</span>'}</h1>
          ${days == null ? `<button type="button" class="ls-link" data-nav="stats">${ic('clock', 15)} Ajouter la date de mon oral</button>` : ''}
        </section>

        <section class="today-card">
          <div class="today-top">
            <div class="today-ring">${goalRing(today.recites, goal)}<b>${Math.min(today.recites, goal)}<small>/${goal}</small></b></div>
            <div class="today-txt">
              <span class="today-k">Séance du jour</span>
              <strong>${today.recites >= goal ? 'Objectif atteint, bravo' : `${Math.max(0, goal - today.recites)} récitation${goal - today.recites > 1 ? 's' : ''} pour l'objectif`}</strong>
              <span>${todayLine}</span>
            </div>
          </div>
          <button type="button" class="cbtn white" id="home-go">${ic('play', 16)} C'est parti</button>
        </section>

        ${cf ? `
        <section class="cur-card" style="--pc:${L().color(Math.min(cfp.known, 7))}">
          <div class="cur-main" data-open-fiche="${esc(cf.id)}">
            ${cover ? `<img src="${esc(cover)}" alt="" class="cur-thumb">` : ''}
            <div class="cur-meta">
              <span class="cur-k">Fiche en cours · ${cf.n}/${window.PEDI.length}</span>
              <h2>${esc(cf.title)}</h2>
              ${L().partBar(cf.id)}
              <span class="cur-sub">${cfp.known}/${cfp.total} parties sues</span>
            </div>
          </div>
          <div class="cur-actions">
            <button type="button" class="cbtn" id="home-cur-learn">${cfp.started ? 'Continuer' : 'Commencer'}</button>
            <button type="button" class="cbtn light" id="home-cur-read">${ic('book', 16)} Lire</button>
          </div>
        </section>` : `
        <section class="cur-card all-done">
          <div class="cur-meta"><span class="cur-k">${ic('trophy', 15)} Bravo</span><h2>Les ${window.PEDI.length} fiches sont sues</h2><span class="cur-sub">Entraîne-toi à l'oral blanc pour les garder.</span></div>
        </section>`}

        <section class="stat-row">
          <div class="stat-tile"><b>${gp.fichesKnown}<small>/${gp.fiches}</small></b><span>fiches sues</span></div>
          <div class="stat-tile"><b>${gp.known}<small>/${gp.parts}</small></b><span>parties sues</span></div>
          <div class="stat-tile"><b>${window.Store.getStreak()}<small> j</small></b><span>d'affilée</span></div>
        </section>

        <section class="coll">
          <div class="sec-head"><h2>Mes ${window.PEDI.length} fiches</h2><span class="sec-legend"><i class="lg-full"></i>sue <i class="lg-half"></i>en cours</span></div>
          <div class="coll-grid">${tiles}</div>
        </section>

        <section class="more">
          <h2>Autres entraînements</h2>
          <button type="button" class="more-row" id="home-oral"><span class="more-ic c1">${ic('dice', 20)}</span><span><strong>Oral blanc</strong><small>Une fiche tirée au sort, 15 min, comme le jour J</small></span>${ic('chevronRight', 18)}</button>
          <button type="button" class="more-row" id="home-keys"><span class="more-ic c2">${ic('key', 20)}</span><span><strong>Mots-clés express</strong><small>10 parties au hasard, 2 minutes</small></span>${ic('chevronRight', 18)}</button>
          <button type="button" class="more-row" id="home-cards"><span class="more-ic c3">${ic('layers', 20)}</span><span><strong>Quiz et photos</strong><small>Questions du jury, photos cliniques, notions</small></span>${ic('chevronRight', 18)}</button>
          <button type="button" class="more-row" id="home-occ"><span class="more-ic c4">${ic('image', 20)}</span><span><strong>Images à trous</strong><small>Cacher des zones sur un schéma ou une photo</small></span>${ic('chevronRight', 18)}</button>
        </section>
      </div>`;

    const $ = (sel) => container.querySelector(sel);
    $('#home-go')?.addEventListener('click', () => L().startDaily('dashboard'));
    $('#home-cur-learn')?.addEventListener('click', () => L().startFiche(cf.id, 'dashboard'));
    $('#home-cur-read')?.addEventListener('click', () => openRead(cf.id));
    $('#home-oral')?.addEventListener('click', () => navigate('jury'));
    $('#home-keys')?.addEventListener('click', () => L().startKeys(null, 'dashboard'));
    $('#home-cards')?.addEventListener('click', () => startQueue({ type: 'all', cram: false }));
    $('#home-occ')?.addEventListener('click', () => navigate('occlusion'));
    container.querySelectorAll('[data-open-fiche]').forEach((el) => el.addEventListener('click', () => openFiche(el.dataset.openFiche)));
    container.querySelectorAll('[data-nav]').forEach((el) => el.addEventListener('click', () => navigate(el.dataset.nav)));
  }

  // ---------------------------------------------------------------- liste des fiches
  function renderFiches(container) {
    const cats = [['all', 'Toutes'], ['peau', 'Peau'], ['ongle', 'Ongle'], ['vasc', 'Vasculaire'], ['med', 'Médicaments']];
    const list = window.PEDI.filter((f) => fichesFilter === 'all' || f.cat === fichesFilter);
    container.innerHTML = `
      <div class="fiches-page">
        <h1 class="page-title">Les fiches</h1>
        <div class="chip-tabs">${cats.map(([k, n]) => `<button type="button" class="chip-tab ${fichesFilter === k ? 'on' : ''}" data-cat="${k}">${n}</button>`).join('')}</div>
        <div class="fiche-list">
          ${list.map((f) => {
            const fp = L().ficheProgress(f.id);
            const cover = window.Deck.getCoverIllus(f.id);
            return `
              <button type="button" class="fiche-row" data-open-fiche="${esc(f.id)}">
                <span class="fr-thumb">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : ''}<b>${f.n}</b></span>
                <span class="fr-main">
                  <strong>${esc(f.title)}</strong>
                  ${L().partBar(f.id)}
                  <small>${fp.known === fp.total ? `${ic('check', 13)} Sue` : `${fp.known}/${fp.total} parties`} · ${esc(f.catName)}</small>
                </span>
                ${ic('chevronRight', 18)}
              </button>`;
          }).join('')}
        </div>
      </div>`;
    container.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { fichesFilter = b.dataset.cat; renderFiches(container); }));
    container.querySelectorAll('[data-open-fiche]').forEach((b) => b.addEventListener('click', () => openFiche(b.dataset.openFiche)));
  }

  // ---------------------------------------------------------------- page d'une fiche
  function renderFiche(container) {
    const f = window.Deck.getFiche(activeFicheId) || window.PEDI[0];
    const fp = L().ficheProgress(f.id);
    const cover = window.Deck.getCoverIllus(f.id);
    const nextNew = f.parts.findIndex((_, i) => !L().isKnown(f.id, i));
    const per = window.Store.get().settings.newPerSession || 2;
    const allKnown = nextNew < 0;
    const dueHere = L().dueParts(f.id).length;
    const idx = window.PEDI.indexOf(f);
    const prev = window.PEDI[idx - 1];
    const next = window.PEDI[idx + 1];
    const STEP_LABELS = ['Pas commencée', 'Lue', 'Complétée', 'Initiales', 'Sue'];

    container.innerHTML = `
      <div class="fiche-page">
        <div class="fp-nav">
          <button type="button" class="back-link" id="fp-back">${ic('arrowLeft', 17)} Fiches</button>
          <span class="fp-nav-arrows">
            <button type="button" class="icon-btn" id="fp-prev" ${prev ? '' : 'disabled'} aria-label="Fiche précédente">${ic('arrowLeft', 18)}</button>
            <button type="button" class="icon-btn" id="fp-next" ${next ? '' : 'disabled'} aria-label="Fiche suivante">${ic('arrowRight', 18)}</button>
          </span>
        </div>
        <header class="fp-hero">
          ${cover ? `<img src="${esc(cover)}" alt="" class="fp-cover zoomable-img" data-src="${esc(cover)}" data-cap="${esc(f.title)}">` : ''}
          <div class="fp-head">
            <div class="fp-pills"><span class="cat-pill cat-${esc(f.cat)}">${esc(f.catName)}</span><span class="num-pill">Fiche ${f.n} / ${window.PEDI.length}</span></div>
            <h1>${esc(f.title)}</h1>
            ${L().partBar(f.id, true)}
            <p class="fp-sub">${allKnown ? `${ic('check', 14)} Fiche sue${dueHere ? ` · ${dueHere} partie${dueHere > 1 ? 's' : ''} à réciter` : ''}` : `${fp.known}/${fp.total} parties sues`}</p>
          </div>
        </header>

        <div class="fp-cta">
          <button type="button" class="cbtn" id="fp-learn">${allKnown ? `${ic('mic', 17)} Réciter toute la fiche` : `${ic('play', 16)} ${fp.started ? 'Apprendre la suite' : 'Commencer la fiche'} <small>(${Math.min(per, fp.total - fp.known)} partie${Math.min(per, fp.total - fp.known) > 1 ? 's' : ''})</small>`}</button>
          <div class="fp-cta-row">
            <button type="button" class="cbtn light" id="fp-read">${ic('book', 16)} Lire</button>
            <button type="button" class="cbtn light" id="fp-keys">${ic('key', 16)} Mots-clés</button>
            <button type="button" class="cbtn light" id="fp-oral">${ic('dice', 16)} Oral blanc</button>
          </div>
        </div>

        <h2 class="sec-title">Les ${f.parts.length} parties</h2>
        <div class="fp-parts">
          ${f.parts.map((p, i) => {
            const lv = L().level(f.id, i);
            return `
              <button type="button" class="fp-part ${lv >= 4 ? 'known' : ''} ${i === nextNew ? 'next' : ''}" data-part="${i}" style="--pc:${L().color(i)}">
                <span class="fp-num">${lv >= 4 ? ic('check', 16) : i + 1}</span>
                <span class="fp-ptxt"><strong>${esc(p.title)}</strong><small>${esc(p.q || '')}</small></span>
                <span class="fp-lv" title="${STEP_LABELS[Math.min(lv, 4)]}">${[1, 2, 3, 4].map((k) => `<i class="${lv >= k ? 'on' : ''}"></i>`).join('')}</span>
              </button>`;
          }).join('')}
        </div>
        <p class="fp-legend">Chaque partie passe par 4 étapes : lire, compléter les trous, réciter avec les initiales, puis réciter sans rien. Touche une partie pour la travailler seule.</p>
      </div>`;

    const $ = (sel) => container.querySelector(sel);
    $('#fp-back')?.addEventListener('click', () => navigate('fiches'));
    $('#fp-prev')?.addEventListener('click', () => prev && openFiche(prev.id));
    $('#fp-next')?.addEventListener('click', () => next && openFiche(next.id));
    $('#fp-learn')?.addEventListener('click', () => L().startFiche(f.id, 'fiche'));
    $('#fp-read')?.addEventListener('click', () => openRead(f.id));
    $('#fp-keys')?.addEventListener('click', () => L().startKeys(f.id, 'fiche'));
    $('#fp-oral')?.addEventListener('click', () => startJuryOnFiche(f.id));
    container.querySelectorAll('[data-part]').forEach((b) => b.addEventListener('click', () => L().startPart(f.id, Number(b.dataset.part), 'fiche')));
    container.querySelectorAll('.zoomable-img').forEach((img) => img.addEventListener('click', () => openLightbox(img.dataset.src, img.dataset.cap)));
  }

  // ---------------------------------------------------------------- réglages
  function renderStats(container) {
    const storeData = window.Store.get();
    const settings = storeData.settings;
    const gp = L().globalProgress();

    const days = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const act = storeData.activity[window.Store.todayKey(d.getTime())] || {};
      days.push({ label: `${d.getDate()}/${d.getMonth() + 1}`, n: act.recites || 0 });
    }
    const maxN = Math.max(6, ...days.map((d) => d.n));

    container.innerHTML = `
      <div class="stats-page">
        <h1 class="page-title">Réglages</h1>

        <section class="settings-card">
          <h3>Mon oral</h3>
          <div class="form-row">
            <label for="set-exam-date">Date de l'oral</label>
            <input type="date" id="set-exam-date" class="input-sm" value="${esc(settings.examDate || '')}" />
            <small class="muted-sm">Les révisions se resserrent à l'approche de cette date.</small>
          </div>
          <div class="form-grid">
            <div class="form-row">
              <label for="set-goal">Objectif du jour</label>
              <select id="set-goal" class="select-sm">${[3, 4, 6, 8, 10, 12, 16].map((n) => `<option value="${n}" ${Number(settings.dailyGoal || 6) === n ? 'selected' : ''}>${n} récitations</option>`).join('')}</select>
            </div>
            <div class="form-row">
              <label for="set-new">Nouvelles parties par séance</label>
              <select id="set-new" class="select-sm">${[1, 2, 3, 4].map((n) => `<option value="${n}" ${Number(settings.newPerSession || 2) === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
            </div>
          </div>
          <div class="form-row">
            <label for="set-tts">Vitesse de la voix (Écouter) : <b id="tts-val">${(settings.ttsRate || 1).toFixed(2).replace(/0$/, '')}×</b></label>
            <input type="range" id="set-tts" min="0.7" max="1.3" step="0.05" value="${settings.ttsRate || 1}" />
          </div>
          <label class="toggle-row"><input type="checkbox" id="set-dark" ${settings.theme === 'dark' ? 'checked' : ''} /><span>Thème sombre</span></label>
          <label class="toggle-row"><input type="checkbox" id="set-sound" ${settings.soundEnabled !== false ? 'checked' : ''} /><span>Sons et vibrations</span></label>
        </section>

        <section class="settings-card">
          <h3>Mes récitations (14 jours)</h3>
          <div class="bar-chart">
            ${days.map((d) => `
              <div class="bar-col" title="${d.label} : ${d.n} récitations">
                <div class="bar-val">${d.n || ''}</div>
                <div class="bar-track"><div class="bar-fill" style="height:${Math.round((d.n / maxN) * 100)}%"></div></div>
                <div class="bar-lbl">${d.label}</div>
              </div>`).join('')}
          </div>
          <div class="stats-summary-pills">
            <span><strong>${gp.known}</strong>/${gp.parts} parties sues</span>
            <span><strong>${gp.fichesKnown}</strong>/${gp.fiches} fiches</span>
            <span><strong>${storeData.xp || 0}</strong> XP</span>
          </div>
        </section>

        <section class="settings-card">
          <h3>Outils</h3>
          <div class="tool-list">
            <button type="button" class="more-row" id="st-cards"><span class="more-ic c3">${ic('layers', 20)}</span><span><strong>Quiz et photos (FSRS)</strong><small>Questions du jury, photos, notions, mes cartes</small></span>${ic('chevronRight', 18)}</button>
            <button type="button" class="more-row" id="st-occ"><span class="more-ic c4">${ic('image', 20)}</span><span><strong>Images à trous</strong><small>Occlusion sur les schémas et photos</small></span>${ic('chevronRight', 18)}</button>
          </div>
        </section>

        <section class="settings-card">
          <h3>Sauvegarde (PC ↔ téléphone)</h3>
          <p class="muted-sm">Ta progression reste sur cet appareil. Exporte-la pour la retrouver ailleurs.</p>
          <div class="backup-actions">
            <button type="button" class="btn primary" id="btn-export-json">${ic('download', 16)} Exporter</button>
            <label class="btn ghost file-label">${ic('upload', 16)} Importer<input type="file" id="input-import-json" accept="application/json" hidden /></label>
            <button type="button" class="btn danger-soft" id="btn-reset-progress">Tout remettre à zéro</button>
          </div>
        </section>
      </div>`;

    const $ = (sel) => container.querySelector(sel);
    $('#set-exam-date')?.addEventListener('change', (e) => { window.Store.updateSettings({ examDate: e.target.value }); toast('Date de l’oral enregistrée'); });
    $('#set-goal')?.addEventListener('change', (e) => { window.Store.updateSettings({ dailyGoal: Number(e.target.value) }); });
    $('#set-new')?.addEventListener('change', (e) => { window.Store.updateSettings({ newPerSession: Number(e.target.value) }); });
    $('#set-tts')?.addEventListener('input', (e) => {
      window.Store.updateSettings({ ttsRate: Number(e.target.value) });
      const v = $('#tts-val'); if (v) v.textContent = Number(e.target.value).toFixed(2).replace(/0$/, '') + '×';
    });
    $('#set-dark')?.addEventListener('change', (e) => { window.Store.updateSettings({ theme: e.target.checked ? 'dark' : 'light' }); applyTheme(); });
    $('#set-sound')?.addEventListener('change', (e) => { window.Store.updateSettings({ soundEnabled: e.target.checked }); toast(e.target.checked ? 'Sons activés' : 'Mode silencieux'); });
    $('#st-cards')?.addEventListener('click', () => startQueue({ type: 'all', cram: false }));
    $('#st-occ')?.addEventListener('click', () => navigate('occlusion'));

    $('#btn-export-json')?.addEventListener('click', () => {
      const blob = new Blob([window.Store.exportJSON()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rempodo-sauvegarde-${window.Store.todayKey()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Sauvegarde téléchargée');
    });
    $('#input-import-json')?.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          window.Store.importJSON(reader.result);
          applyTheme();
          renderMain();
          toast('Sauvegarde importée');
        } catch (err) { toast('Erreur : ' + err.message); }
      };
      reader.readAsText(file);
    });
    $('#btn-reset-progress')?.addEventListener('click', () => {
      if (confirm('Remettre toute ta progression à zéro ? (Tes notes et images à trous sont gardées.)')) {
        window.Store.resetProgress();
        renderMain();
        toast('Progression remise à zéro');
      }
    });
  }

  // ---------------------------------------------------------------- navigation
  function renderMain() {
    const main = document.getElementById('main-view');
    if (!main) return;
    if (activeView !== 'jury') window.Jury.stopTimer();
    if (activeView !== 'learn') window.Learn.stopAudio();
    document.body.classList.toggle('immersive', activeView === 'learn');
    document.body.classList.remove('zen-mode');
    document.body.dataset.view = activeView;

    if (activeView === 'dashboard') renderDashboard(main);
    else if (activeView === 'learn') window.Learn.mount(main);
    else if (activeView === 'fiches') renderFiches(main);
    else if (activeView === 'fiche') renderFiche(main);
    else if (activeView === 'read') window.Outliner.render(main, activeFicheId);
    else if (activeView === 'queue') window.Queue.render(main);
    else if (activeView === 'jury') window.Jury.render(main);
    else if (activeView === 'occlusion') window.Occlusion.render(main);
    else if (activeView === 'stats') renderStats(main);

    renderChrome();
    main.scrollTop = 0;
  }

  function navigate(view) {
    if (view === 'learn') {
      if (window.Learn.active()) showLearn();
      else window.Learn.startDaily(activeView === 'learn' ? 'dashboard' : activeView);
      return;
    }
    if (view === 'outliner') view = 'read';
    activeView = view;
    if (view === 'queue') window.Queue.buildQueue({ ficheId: 'all', type: 'all', cram: false });
    renderMain();
  }

  function showLearn() { activeView = 'learn'; renderMain(); }

  function leaveLearn(back, fid) {
    if (fid && (back === 'fiche' || back === 'read')) activeFicheId = fid;
    activeView = back && back !== 'learn' ? back : 'dashboard';
    renderMain();
  }

  function openFiche(ficheId) { activeFicheId = ficheId; activeView = 'fiche'; renderMain(); }
  function openRead(ficheId) { activeFicheId = ficheId; activeView = 'read'; renderMain(); }

  function startQueue(opts) {
    activeView = 'queue';
    window.Queue.buildQueue(opts);
    renderMain();
  }

  function startJuryOnFiche(ficheId) {
    activeView = 'jury';
    renderMain();
    window.Jury.startFiche(ficheId, document.getElementById('main-view'));
  }

  function openOcclusionWithImage(opts) {
    window.Occlusion.loadImage(opts);
    activeView = 'occlusion';
    renderMain();
  }

  // ---------------------------------------------------------------- recherche
  function openSearchModal() {
    const modal = document.getElementById('search-modal');
    const inp = document.getElementById('global-search-input');
    if (!modal || !inp) return;
    modal.classList.add('open');
    inp.value = '';
    renderSearchResults('');
    setTimeout(() => inp.focus(), 40);
  }
  function closeSearchModal() { document.getElementById('search-modal')?.classList.remove('open'); }

  function renderSearchResults(query) {
    const resEl = document.getElementById('global-search-results');
    if (!resEl) return;
    const q = query.trim().toLowerCase();
    const matches = [];
    for (const f of window.PEDI) {
      if (!q || f.title.toLowerCase().includes(q) || String(f.n) === q || f.catName.toLowerCase().includes(q)) {
        matches.push({ ficheId: f.id, title: `${f.n}. ${f.title}`, sub: f.catName });
      } else {
        for (const p of f.parts) {
          if ((p.say || '').toLowerCase().includes(q) || p.title.toLowerCase().includes(q)) {
            matches.push({ ficheId: f.id, title: `${f.n}. ${f.title} › ${p.title}`, sub: (p.say || '').replace(/\*\*/g, '').slice(0, 100) + '…' });
            break;
          }
        }
      }
    }
    resEl.innerHTML = matches.slice(0, 14).map((m) => `
      <button type="button" class="search-res-item" data-search-fiche="${esc(m.ficheId)}">
        <strong>${esc(m.title)}</strong><span>${esc(m.sub)}</span>
      </button>`).join('') || `<div class="muted-sm" style="padding:18px;">Rien trouvé pour « ${esc(query)} ».</div>`;
    resEl.querySelectorAll('[data-search-fiche]').forEach((btn) => btn.addEventListener('click', () => {
      closeSearchModal();
      openFiche(btn.dataset.searchFiche);
    }));
  }

  // ---------------------------------------------------------------- démarrage
  function init() {
    hydrateStaticIcons();
    applyTheme();

    document.querySelectorAll('#tabbar [data-nav], #topbar [data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.nav));
    });
    document.getElementById('btn-open-search')?.addEventListener('click', openSearchModal);
    document.getElementById('btn-close-search')?.addEventListener('click', closeSearchModal);
    document.getElementById('search-modal')?.addEventListener('click', (e) => { if (e.target.id === 'search-modal') closeSearchModal(); });
    document.getElementById('global-search-input')?.addEventListener('input', (e) => renderSearchResults(e.target.value));
    document.getElementById('lightbox-modal')?.addEventListener('click', closeLightbox);

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearchModal(); return; }
      const lb = document.getElementById('lightbox-modal');
      const sm = document.getElementById('search-modal');
      if (e.key === 'Escape' && (lb?.classList.contains('open') || sm?.classList.contains('open'))) {
        closeSearchModal(); closeLightbox(); return;
      }
      if (activeView === 'learn') window.Learn.handleKeydown(e);
      else if (activeView === 'queue') window.Queue.handleKeydown(e, document.getElementById('main-view'));
      else if (activeView === 'jury') window.Jury.handleKeydown(e, document.getElementById('main-view'));
    });

    if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      navigator.serviceWorker.register('./sw.js').then((reg) => reg.update()).catch(() => {});
    }

    renderMain();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    navigate, openFiche, openRead, startQueue, startJuryOnFiche,
    openOcclusionWithImage, openLightbox, toast, showLearn, leaveLearn
  };
})();
