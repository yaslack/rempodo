/**
 * RemPodo Main Controller — Custom SVG Icons, Full-bleed Mobile Shell, Compact Stats & Rings
 */
window.App = (function () {
  let activeView = 'dashboard';
  let activeFicheId = 'verrues';
  let sidebarQuery = '';

  function esc(s) { return window.Deck.escapeHtml(s); }
  function ic(name, size = 17, cls = '') { return window.Icons.get(name, size, cls); }

  function hydrateStaticIcons() {
    document.querySelectorAll('[data-icon]').forEach((el) => {
      const size = el.classList.contains('mb-ic') ? 21 : 18;
      el.innerHTML = ic(el.dataset.icon, size);
    });
    const srch = document.getElementById('btn-open-search');
    if (srch) srch.innerHTML = ic('search', 16);
    const closeSrch = document.getElementById('btn-close-search');
    if (closeSrch) closeSrch.innerHTML = ic('x', 16);
  }

  function applyTheme() {
    const s = window.Store.get().settings;
    const theme = s.theme || 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.getElementById('meta-theme-color');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#090B10' : '#FFFFFF');

    const themeIcon = ic(theme === 'dark' ? 'sun' : 'moon', 17);
    const btn = document.getElementById('btn-theme-toggle');
    if (btn) btn.innerHTML = themeIcon;
    const mobBtn = document.getElementById('btn-mob-theme');
    if (mobBtn) mobBtn.innerHTML = ic(theme === 'dark' ? 'sun' : 'moon', 19);

    const snd = document.getElementById('btn-sound-toggle');
    if (snd) snd.innerHTML = ic(s.soundEnabled === false ? 'mute' : 'volume', 16);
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

  function closeLightbox() {
    document.getElementById('lightbox-modal')?.classList.remove('open');
  }

  function progressRingSvg(pct) {
    const r = 15;
    const c = 2 * Math.PI * r;
    const offset = c - (Math.min(100, Math.max(0, pct)) / 100) * c;
    const color = pct >= 75 ? 'var(--emerald)' : pct >= 25 ? 'var(--primary)' : 'var(--border)';
    return `
      <div class="ring-wrap" title="${pct}% maîtrisé">
        <svg viewBox="0 0 38 38" class="ring-svg">
          <circle cx="19" cy="19" r="${r}" class="ring-bg"/>
          <circle cx="19" cy="19" r="${r}" class="ring-fg" style="stroke:${color};stroke-dasharray:${c};stroke-dashoffset:${offset};"/>
        </svg>
        <span class="ring-txt">${pct}%</span>
      </div>
    `;
  }

  function renderSidebar() {
    const listEl = document.getElementById('sidebar-fiches');
    const allCards = window.Deck.getAllCards();
    const globalStats = window.Deck.computeStats(allCards);

    const dueBadge = document.getElementById('nav-due-badge');
    if (dueBadge) {
      const count = globalStats.due + Math.min(globalStats.newCount, window.Store.get().settings.dailyNewLimit || 25);
      dueBadge.textContent = count;
      dueBadge.style.display = count > 0 ? 'inline-flex' : 'none';
    }

    const examBox = document.getElementById('sidebar-exam-countdown');
    const examDate = window.Store.get().settings.examDate;
    if (examBox) {
      if (examDate) {
        const daysLeft = Math.ceil((new Date(examDate + 'T09:00:00').getTime() - Date.now()) / 86400000);
        examBox.innerHTML = `<span class="exam-tag">${ic('clock', 14)} ${daysLeft >= 0 ? `Oral dans <strong>J-${daysLeft}</strong>` : `Date d'oral passée`}</span>`;
      } else {
        examBox.innerHTML = `<button type="button" class="exam-set-link" id="btn-quick-exam">${ic('clock', 14)} Définir ma date d'oral</button>`;
        examBox.querySelector('#btn-quick-exam')?.addEventListener('click', () => { navigate('stats'); closeMobileSidebar(); });
      }
    }

    if (!listEl) return;
    const q = sidebarQuery.trim().toLowerCase();
    const filtered = (window.PEDI || []).filter((f) => (
      !q || f.title.toLowerCase().includes(q) || String(f.n).includes(q)
    ));

    listEl.innerHTML = filtered.map((f) => {
      const fc = allCards.filter((c) => c.ficheId === f.id);
      const st = window.Deck.computeStats(fc);
      const isActive = activeView === 'outliner' && activeFicheId === f.id;
      return `
        <button type="button" class="sidebar-fiche-item ${isActive ? 'active' : ''}" data-open-fiche="${esc(f.id)}">
          <span class="sf-num">${String(f.n).padStart(2, '0')}</span>
          <span class="sf-title">${esc(f.title)}</span>
          <span class="sf-pct ${st.masteryPct >= 75 ? 'high' : st.masteryPct >= 30 ? 'mid' : ''}">${st.masteryPct}%</span>
        </button>
      `;
    }).join('');

    listEl.querySelectorAll('[data-open-fiche]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openFiche(btn.dataset.openFiche);
        closeMobileSidebar();
      });
    });

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      if (!btn.classList.contains('brand-inline')) {
        btn.classList.toggle('active', btn.dataset.nav === activeView);
      }
    });
  }

  function renderDashboard(container) {
    const allCards = window.Deck.getAllCards();
    const stats = window.Deck.computeStats(allCards);
    const today = window.Store.getTodayStats();
    const streak = window.Store.getStreak();
    const settings = window.Store.get().settings;
    const dueAndNew = stats.due + Math.min(stats.newCount, settings.dailyNewLimit || 25);

    const examBanner = settings.examDate ? (() => {
      const daysLeft = Math.ceil((new Date(settings.examDate + 'T09:00:00').getTime() - Date.now()) / 86400000);
      return `<div class="exam-pill-hero">${ic('clock', 13)} Oral dans <strong>J-${Math.max(0, daysLeft)}</strong> · FSRS ajusté</div>`;
    })() : '';

    const MASTERED = 80; // % de maîtrise pour considérer une fiche « sue »
    const ficheStats = new Map((window.PEDI || []).map((f) =>
      [f.id, window.Deck.computeStats(allCards.filter((c) => c.ficheId === f.id))]));
    const fichesSues = [...ficheStats.values()].filter((st) => st.masteryPct >= MASTERED).length;
    // Fiche du moment: d'abord celle qui a le plus de cartes dues, sinon la 1re pas encore sue (ordre du programme)
    const byDue = (window.PEDI || []).filter((f) => ficheStats.get(f.id).due > 0)
      .sort((a, b) => ficheStats.get(b.id).due - ficheStats.get(a.id).due)[0];
    const focus = byDue || (window.PEDI || []).find((f) => ficheStats.get(f.id).masteryPct < MASTERED);
    const focusHtml = focus ? (() => {
      const st = ficheStats.get(focus.id);
      const cover = window.Deck.getCoverIllus(focus.id);
      const why = st.due > 0 ? `${st.due} carte${st.due > 1 ? 's' : ''} à revoir aujourd'hui`
        : st.reviewedCount === 0 ? 'Nouvelle fiche à apprendre' : `${st.newCount} carte${st.newCount > 1 ? 's' : ''} pas encore vue${st.newCount > 1 ? 's' : ''}`;
      return `
        <section class="focus-card">
          <div class="focus-label">${ic('target', 14)} Ta fiche du moment</div>
          <div class="focus-main" data-open-fiche="${esc(focus.id)}">
            ${cover ? `<img src="${esc(cover)}" alt="" class="focus-thumb"/>` : ''}
            <div class="focus-meta">
              <span class="num-pill">#${String(focus.n).padStart(2, '0')} / ${window.PEDI.length}</span>
              <h2>${esc(focus.title)}</h2>
              <p>${why}</p>
              <div class="focus-bar"><span style="width:${st.masteryPct}%"></span></div>
            </div>
          </div>
          <div class="focus-actions">
            <button type="button" class="btn primary" id="focus-learn">${ic('play', 15)} ${st.reviewedCount === 0 ? 'Apprendre' : 'Réviser'}</button>
            <button type="button" class="btn secondary" id="focus-read">Lire</button>
            <button type="button" class="btn secondary" id="focus-oral">${ic('mic', 15)} Oral blanc</button>
          </div>
        </section>`;
    })() : `<section class="focus-card done"><div class="focus-label">${ic('trophy', 14)} Les ${window.PEDI.length} fiches sont sues — garde le rythme avec la Pioche Jury.</div></section>`;

    const fichesCardsHtml = (window.PEDI || []).map((f) => {
      const st = ficheStats.get(f.id);
      const cover = window.Deck.getCoverIllus(f.id);
      return `
        <div class="fiche-grid-card cat-border-${esc(f.cat)}" data-open-fiche="${esc(f.id)}">
          ${cover ? `<img src="${esc(cover)}" alt="${esc(f.title)}" loading="lazy" class="fgc-thumb"/>` : ''}
          <div class="fgc-meta">
            <div class="fgc-badges">
              <span class="num-pill">#${String(f.n).padStart(2, '0')}</span>
              <span class="cat-pill cat-${esc(f.cat)}">${esc(f.catName)}</span>
              ${st.due > 0 ? `<span class="due-dot-txt">${st.due} due${st.due > 1 ? 's' : ''}</span>` : ''}
            </div>
            <h3 class="fgc-title">${esc(f.title)}</h3>
            <div class="fgc-sub">${st.total} cartes · ${f.photos ? f.photos.length : 0} photo${(f.photos && f.photos.length > 1) ? 's' : ''}</div>
          </div>
          ${progressRingSvg(st.masteryPct)}
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="dash-page">
        <section class="dash-hero">
          <div class="dash-hero-top">
            ${examBanner}
            <h1>Pédicurie par cœur</h1>
            <div class="fiches-progress">
              <div class="fp-head"><strong>${fichesSues}<small>/${window.PEDI.length}</small></strong> fiches sues</div>
              <div class="fp-track">${(window.PEDI || []).map((f) => {
                const m = ficheStats.get(f.id).masteryPct;
                return `<span class="fp-seg ${m >= MASTERED ? 'ok' : m > 0 ? 'mid' : ''}" title="#${f.n} ${esc(f.title)} · ${m}%"></span>`;
              }).join('')}</div>
            </div>
          </div>

          <div class="dash-cta-stack">
            <button type="button" class="btn primary lg cta-main" id="dash-start-queue">
              ${ic('play', 16)} <span>Lancer ma file FSRS</span> <span class="cta-count">${dueAndNew}</span>
            </button>
            <div class="dash-cta-pair">
              <button type="button" class="btn accent cta-sub" id="dash-start-express">
                ${ic('zap', 16)} <span>Express 5 min</span>
              </button>
              <button type="button" class="btn secondary cta-sub" id="dash-start-jury">
                ${ic('dice', 16)} <span>Pioche Jury</span>
              </button>
            </div>
          </div>

          <div class="kpi-strip">
            <div class="kpi-cell">
              <span class="kpi-v">${today.reviews}</span>
              <span class="kpi-l">Aujourd'hui</span>
            </div>
            <div class="kpi-sep"></div>
            <div class="kpi-cell">
              <span class="kpi-v">${streak}j</span>
              <span class="kpi-l">Série</span>
            </div>
            <div class="kpi-sep"></div>
            <div class="kpi-cell">
              <span class="kpi-v">${stats.masteryPct}%</span>
              <span class="kpi-l">Maîtrise</span>
            </div>
            <div class="kpi-sep"></div>
            <div class="kpi-cell">
              <span class="kpi-v">${stats.due}</span>
              <span class="kpi-l">À revoir</span>
            </div>
          </div>
        </section>

        ${focusHtml}

        <section class="quick-modes-rail">
          <button type="button" class="mode-pill-card" data-quick-type="plan">
            <span class="mp-ic indigo">${ic('compass', 18)}</span>
            <div><strong>Plans 8 parties</strong><span>Fil conducteur</span></div>
          </button>
          <button type="button" class="mode-pill-card" data-quick-type="oral">
            <span class="mp-ic emerald">${ic('mic', 18)}</span>
            <div><strong>Oral Cloze</strong><span>3 niveaux</span></div>
          </button>
          <button type="button" class="mode-pill-card" data-quick-type="quiz">
            <span class="mp-ic rose">${ic('target', 18)}</span>
            <div><strong>Quiz Jury</strong><span>96 questions</span></div>
          </button>
          <button type="button" class="mode-pill-card" data-quick-type="visual">
            <span class="mp-ic amber">${ic('camera', 18)}</span>
            <div><strong>Photos cliniques</strong><span>69 photos</span></div>
          </button>
        </section>

        <section class="dash-section">
          <div class="dash-section-head">
            <h2>Les ${window.PEDI.length} fiches</h2>
            <div class="cat-filter-pills">
              <button type="button" class="pill-btn active" data-dash-cat="all">Toutes</button>
              <button type="button" class="pill-btn" data-dash-cat="peau">Peau</button>
              <button type="button" class="pill-btn" data-dash-cat="ongle">Ongle</button>
              <button type="button" class="pill-btn" data-dash-cat="vasc">Vasculaire</button>
              <button type="button" class="pill-btn" data-dash-cat="med">Médicaments</button>
            </div>
          </div>
          <div class="fiches-grid" id="dash-fiches-grid">${fichesCardsHtml}</div>
        </section>
      </div>
    `;

    container.querySelector('#dash-start-queue')?.addEventListener('click', () => startQueue({ type: 'all', cram: false }));
    container.querySelector('#dash-start-express')?.addEventListener('click', () => startQueue({ type: 'all', express: true }));
    container.querySelector('#dash-start-jury')?.addEventListener('click', () => navigate('jury'));
    if (focus) {
      container.querySelector('#focus-learn')?.addEventListener('click', () => startQueue({ ficheId: focus.id, type: 'all', cram: false }));
      container.querySelector('#focus-read')?.addEventListener('click', () => openFiche(focus.id));
      container.querySelector('#focus-oral')?.addEventListener('click', () => startJuryOnFiche(focus.id));
    }

    container.querySelectorAll('[data-quick-type]').forEach((btn) => {
      btn.addEventListener('click', () => startQueue({ type: btn.dataset.quickType, cram: false }));
    });

    container.querySelectorAll('[data-open-fiche]').forEach((card) => {
      card.addEventListener('click', () => openFiche(card.dataset.openFiche));
    });

    container.querySelectorAll('[data-dash-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('[data-dash-cat]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const cat = btn.dataset.dashCat;
        container.querySelectorAll('.fiche-grid-card').forEach((card) => {
          const f = window.Deck.getFiche(card.dataset.openFiche);
          const match = cat === 'all' || (f && (f.cat === cat || f.catName.toLowerCase().startsWith(cat)));
          card.style.display = match ? '' : 'none';
        });
      });
    });
  }

  function renderStats(container) {
    const storeData = window.Store.get();
    const settings = storeData.settings;
    const allCards = window.Deck.getAllCards();
    const stats = window.Deck.computeStats(allCards);

    const days = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const act = storeData.activity[window.Store.todayKey(d.getTime())] || { reviews: 0 };
      days.push({ label: `${d.getDate()}/${d.getMonth() + 1}`, reviews: act.reviews });
    }
    const maxRev = Math.max(10, ...days.map((d) => d.reviews));

    container.innerHTML = `
      <div class="stats-page">
        <h1>Réglages & Statistiques</h1>

        <div class="stats-grid-2">
          <section class="settings-card">
            <h3>Objectif Oral & FSRS</h3>
            <div class="form-row">
              <label for="set-exam-date">Date de ton examen oral</label>
              <input type="date" id="set-exam-date" class="input-sm" value="${esc(settings.examDate || '')}" />
            </div>
            <div class="form-row">
              <label for="set-daily-new">Nouvelles cartes max par session</label>
              <input type="number" id="set-daily-new" class="input-sm" min="5" max="200" value="${settings.dailyNewLimit || 25}" />
            </div>
            <div class="form-row">
              <label for="set-retention">Rétention cible FSRS (${Math.round((settings.desiredRetention || 0.9) * 100)}%)</label>
              <input type="range" id="set-retention" min="0.80" max="0.96" step="0.01" value="${settings.desiredRetention || 0.9}" />
            </div>
            <div class="form-row">
              <label for="set-cloze-lvl">Niveau par défaut du Cloze Oral</label>
              <select id="set-cloze-lvl" class="select-sm">
                <option value="1" ${settings.clozeLevel === 1 ? 'selected' : ''}>Niveau 1 — Mots-clés masqués</option>
                <option value="2" ${settings.clozeLevel === 2 ? 'selected' : ''}>Niveau 2 — 55 % masqué</option>
                <option value="3" ${settings.clozeLevel === 3 ? 'selected' : ''}>Niveau 3 — Page blanche</option>
              </select>
            </div>
            <label class="toggle-row">
              <input type="checkbox" id="set-sound" ${settings.soundEnabled !== false ? 'checked' : ''} />
              <span>Sons doux & vibrations tactiles</span>
            </label>
          </section>

          <section class="settings-card">
            <h3>Activité (14 derniers jours)</h3>
            <div class="bar-chart">
              ${days.map((d) => `
                <div class="bar-col" title="${d.label} : ${d.reviews} révisions">
                  <div class="bar-val">${d.reviews || ''}</div>
                  <div class="bar-track"><div class="bar-fill" style="height:${Math.round((d.reviews / maxRev) * 100)}%"></div></div>
                  <div class="bar-lbl">${d.label}</div>
                </div>
              `).join('')}
            </div>
            <div class="stats-summary-pills">
              <span><strong>${stats.mastered}</strong> maîtrisées</span>
              <span><strong>${stats.learning}</strong> en cours</span>
              <span><strong>${stats.newCount}</strong> nouvelles</span>
              <span>Rétention : <strong>${stats.avgRetention || 0}%</strong></span>
            </div>
          </section>
        </div>

        <section class="settings-card" style="margin-top:14px;">
          <h3>Sauvegarde & transfert (PC / Mobile)</h3>
          <p class="muted-sm">Tes données FSRS, notes RemNote et occlusions sont stockées localement sur ton appareil.</p>
          <div class="backup-actions">
            <button type="button" class="btn primary" id="btn-export-json">${ic('download', 16)} Exporter (.json)</button>
            <label class="btn secondary file-label">
              ${ic('upload', 16)} Importer (.json)
              <input type="file" id="input-import-json" accept="application/json" hidden />
            </label>
            <button type="button" class="btn danger-soft" id="btn-reset-progress">Réinitialiser FSRS</button>
          </div>
        </section>
      </div>
    `;

    container.querySelector('#set-exam-date')?.addEventListener('change', (e) => {
      window.Store.updateSettings({ examDate: e.target.value });
      renderSidebar();
      toast('Date d’oral enregistrée');
    });
    container.querySelector('#set-daily-new')?.addEventListener('change', (e) => {
      window.Store.updateSettings({ dailyNewLimit: Math.max(5, Number(e.target.value) || 25) });
      renderSidebar();
    });
    container.querySelector('#set-retention')?.addEventListener('change', (e) => {
      window.Store.updateSettings({ desiredRetention: Number(e.target.value) });
      renderStats(container);
    });
    container.querySelector('#set-cloze-lvl')?.addEventListener('change', (e) => {
      window.Store.updateSettings({ clozeLevel: Number(e.target.value) });
      toast('Niveau Cloze mis à jour');
    });
    container.querySelector('#set-sound')?.addEventListener('change', (e) => {
      window.Store.updateSettings({ soundEnabled: e.target.checked });
      applyTheme();
      toast(e.target.checked ? 'Sons activés' : 'Mode silencieux');
    });

    container.querySelector('#btn-export-json')?.addEventListener('click', () => {
      const blob = new Blob([window.Store.exportJSON()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rempodo-backup-${window.Store.todayKey()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Sauvegarde téléchargée');
    });

    container.querySelector('#input-import-json')?.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          window.Store.importJSON(reader.result);
          applyTheme();
          renderSidebar();
          renderStats(container);
          toast('Sauvegarde importée');
        } catch (err) {
          toast('Erreur : ' + err.message);
        }
      };
      reader.readAsText(file);
    });

    container.querySelector('#btn-reset-progress')?.addEventListener('click', () => {
      if (confirm('Réinitialiser ta progression FSRS et l’historique d’oraux ? (Tes notes perso et occlusions restent conservées.)')) {
        window.Store.resetProgress();
        renderSidebar();
        renderStats(container);
        toast('Progression réinitialisée');
      }
    });
  }

  function renderMain() {
    const main = document.getElementById('main-view');
    if (!main) return;
    if (activeView !== 'jury') window.Jury.stopTimer();
    if (activeView !== 'queue') document.body.classList.remove('zen-mode');

    if (activeView === 'dashboard') renderDashboard(main);
    else if (activeView === 'queue') window.Queue.render(main);
    else if (activeView === 'outliner') window.Outliner.render(main, activeFicheId);
    else if (activeView === 'jury') window.Jury.render(main);
    else if (activeView === 'occlusion') window.Occlusion.render(main);
    else if (activeView === 'stats') renderStats(main);

    renderSidebar();
    main.scrollTop = 0;
  }

  function navigate(view) {
    activeView = view;
    if (view === 'queue') window.Queue.buildQueue({ ficheId: 'all', type: 'all', cram: false });
    renderMain();
  }

  function openFiche(ficheId) {
    activeFicheId = ficheId;
    activeView = 'outliner';
    renderMain();
  }

  function startQueue(opts) {
    activeView = 'queue';
    window.Queue.buildQueue(opts);
    renderMain();
  }

  function startJuryOnFiche(ficheId) {
    activeView = 'jury';
    const main = document.getElementById('main-view');
    window.Jury.startFiche(ficheId, main);
    renderSidebar();
  }

  function openOcclusionWithImage(opts) {
    window.Occlusion.loadImage(opts);
    activeView = 'occlusion';
    renderMain();
  }

  function openSearchModal() {
    const modal = document.getElementById('search-modal');
    const inp = document.getElementById('global-search-input');
    if (!modal || !inp) return;
    modal.classList.add('open');
    inp.value = '';
    renderSearchResults('');
    setTimeout(() => inp.focus(), 40);
  }

  function closeSearchModal() {
    document.getElementById('search-modal')?.classList.remove('open');
  }

  function renderSearchResults(query) {
    const resEl = document.getElementById('global-search-results');
    if (!resEl) return;
    const q = query.trim().toLowerCase();
    const matches = [];

    for (const f of (window.PEDI || [])) {
      if (!q || f.title.toLowerCase().includes(q) || String(f.n) === q || f.catName.toLowerCase().includes(q)) {
        matches.push({ ficheId: f.id, title: `#${String(f.n).padStart(2, '0')} ${f.title}`, sub: `${f.catName} · Fiche complète` });
      } else {
        for (const p of f.parts) {
          if ((p.say || '').toLowerCase().includes(q) || p.title.toLowerCase().includes(q)) {
            matches.push({ ficheId: f.id, title: `#${String(f.n).padStart(2, '0')} ${f.title} › ${p.title}`, sub: (p.say || '').replace(/\*\*/g, '').slice(0, 100) + '…' });
            break;
          }
        }
      }
    }

    resEl.innerHTML = matches.slice(0, 14).map((m) => `
      <button type="button" class="search-res-item" data-search-fiche="${esc(m.ficheId)}">
        <strong>${esc(m.title)}</strong>
        <span>${esc(m.sub)}</span>
      </button>
    `).join('') || `<div class="muted-sm" style="padding:18px;">Aucun résultat pour « ${esc(query)} ».</div>`;

    resEl.querySelectorAll('[data-search-fiche]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeSearchModal();
        openFiche(btn.dataset.searchFiche);
      });
    });
  }

  function closeMobileSidebar() {
    document.body.classList.remove('sidebar-open');
  }

  function toggleTheme() {
    const cur = window.Store.get().settings.theme;
    window.Store.updateSettings({ theme: cur === 'dark' ? 'light' : 'dark' });
    applyTheme();
  }

  // iOS home-screen app (black-translucent status bar): the viewport is reported
  // ~1 status-bar shorter than the screen, which left a gap under the bottom nav.
  // The standalone app always fills the screen, so size the shell from the screen.
  function fitIosStandalone() {
    if (!navigator.standalone) return;
    const land = innerWidth > innerHeight;
    const h = land ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    document.documentElement.style.setProperty('--app-h', h + 'px');
  }

  function init() {
    fitIosStandalone();
    addEventListener('resize', fitIosStandalone);
    hydrateStaticIcons();
    applyTheme();

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate(btn.dataset.nav);
        closeMobileSidebar();
      });
    });

    document.getElementById('sidebar-search')?.addEventListener('input', (e) => {
      sidebarQuery = e.target.value;
      renderSidebar();
    });

    document.getElementById('btn-theme-toggle')?.addEventListener('click', toggleTheme);
    document.getElementById('btn-mob-theme')?.addEventListener('click', toggleTheme);
    document.getElementById('btn-mob-search')?.addEventListener('click', openSearchModal);
    document.getElementById('btn-close-search')?.addEventListener('click', closeSearchModal);

    document.getElementById('btn-sound-toggle')?.addEventListener('click', () => {
      const cur = window.Store.get().settings.soundEnabled !== false;
      window.Store.updateSettings({ soundEnabled: !cur });
      applyTheme();
      toast(!cur ? 'Sons tactiles activés' : 'Mode silencieux');
    });

    document.getElementById('btn-mobile-menu')?.addEventListener('click', () => {
      document.body.classList.toggle('sidebar-open');
    });
    document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

    document.getElementById('btn-open-search')?.addEventListener('click', openSearchModal);
    document.getElementById('search-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'search-modal') closeSearchModal();
    });
    document.getElementById('global-search-input')?.addEventListener('input', (e) => {
      renderSearchResults(e.target.value);
    });

    document.getElementById('lightbox-modal')?.addEventListener('click', closeLightbox);

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearchModal();
        return;
      }
      if (e.key === 'Escape') {
        closeSearchModal();
        closeLightbox();
        closeMobileSidebar();
        return;
      }
      if (activeView === 'queue') window.Queue.handleKeydown(e, document.getElementById('main-view'));
      else if (activeView === 'jury') window.Jury.handleKeydown(e, document.getElementById('main-view'));
    });

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').then((reg) => reg.update()).catch(() => {});
    }

    renderMain();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    navigate, openFiche, startQueue, startJuryOnFiche,
    openOcclusionWithImage, openLightbox, toast
  };
})();
