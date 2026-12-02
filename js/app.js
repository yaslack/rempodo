/**
 * RemPodo Main Application Controller — Upgraded Visuals, Express 5-Min, Sound Toggle & Zen Mode
 */
window.App = (function () {
  let activeView = 'dashboard';
  let activeFicheId = 'verrues';
  let sidebarCat = 'all';
  let sidebarQuery = '';

  function esc(s) { return window.Deck.escapeHtml(s); }

  function applyTheme() {
    const s = window.Store.get().settings;
    const theme = s.theme || 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.getElementById('btn-theme-toggle');
    if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
    const snd = document.getElementById('btn-sound-toggle');
    if (snd) snd.textContent = s.soundEnabled === false ? '🔇' : '🔊';
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2800);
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
    const r = 16;
    const c = 2 * Math.PI * r;
    const offset = c - (Math.min(100, Math.max(0, pct)) / 100) * c;
    const color = pct >= 75 ? 'var(--emerald)' : pct >= 30 ? 'var(--primary)' : 'var(--border)';
    return `
      <div class="ring-wrap" title="${pct}% maîtrisé">
        <svg viewBox="0 0 40 40" class="ring-svg">
          <circle cx="20" cy="20" r="${r}" class="ring-bg"/>
          <circle cx="20" cy="20" r="${r}" class="ring-fg" style="stroke:${color};stroke-dasharray:${c};stroke-dashoffset:${offset};"/>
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
        examBox.innerHTML = daysLeft >= 0
          ? `<span class="exam-tag">⏳ Oral dans <strong>J-${daysLeft}</strong></span>`
          : `<span class="exam-tag">🎓 Date d'oral passée</span>`;
      } else {
        examBox.innerHTML = `<button type="button" class="exam-set-link" id="btn-quick-exam">+ Définir ma date d'oral</button>`;
        examBox.querySelector('#btn-quick-exam')?.addEventListener('click', () => navigate('stats'));
      }
    }

    if (!listEl) return;
    const q = sidebarQuery.trim().toLowerCase();
    const filtered = (window.PEDI || []).filter((f) => {
      if (sidebarCat !== 'all' && f.cat !== sidebarCat) return false;
      if (q && !f.title.toLowerCase().includes(q) && !String(f.n).includes(q)) return false;
      return true;
    });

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
      btn.classList.toggle('active', btn.dataset.nav === activeView);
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
      return `<div class="exam-pill-hero">⏳ Compte à rebours actif : <strong>J-${Math.max(0, daysLeft)}</strong> (FSRS compressé avant ton oral)</div>`;
    })() : '';

    const fichesCardsHtml = (window.PEDI || []).map((f) => {
      const fc = allCards.filter((c) => c.ficheId === f.id);
      const st = window.Deck.computeStats(fc);
      const cover = window.Deck.getCoverIllus(f.id);
      return `
        <div class="fiche-grid-card cat-border-${esc(f.cat)}" data-open-fiche="${esc(f.id)}">
          <div class="fgc-top">
            ${cover ? `<img src="${esc(cover)}" alt="${esc(f.title)}" loading="lazy" class="fgc-thumb"/>` : ''}
            <div class="fgc-meta">
              <div class="fgc-badges">
                <span class="num-pill">#${String(f.n).padStart(2, '0')}</span>
                <span class="cat-pill cat-${esc(f.cat)}">${esc(f.catName)}</span>
              </div>
              <h3 class="fgc-title">${esc(f.title)}</h3>
            </div>
            ${progressRingSvg(st.masteryPct)}
          </div>
          <div class="fgc-stats-row">
            <span>${st.total} cartes · ${f.photos ? f.photos.length : 0} photo${(f.photos && f.photos.length > 1) ? 's' : ''}</span>
            <span>${st.due > 0 ? `<strong class="text-rose">${st.due} à revoir</strong>` : `<span class="text-emerald">À jour</span>`}</span>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="dash-page">
        <section class="dash-hero">
          <div class="dash-hero-text">
            ${examBanner}
            <h1>Révisions Pédicurie — Par Cœur & Oral</h1>
            <p>Tes <strong>24 fiches alignées sur le plan officiel en 8 parties</strong>, tes 475 photos & illustrations, et un moteur <strong>FSRS tactile façon RemNote Pro</strong> — 100 % gratuit et hors-ligne.</p>
            <div class="dash-hero-actions">
              <button type="button" class="btn primary lg" id="dash-start-queue">▶ Ma file FSRS (${dueAndNew})</button>
              <button type="button" class="btn accent lg" id="dash-start-express">⚡ Express 5 min (10 cartes)</button>
              <button type="button" class="btn secondary lg" id="dash-start-jury">🎲 Pioche Jury</button>
            </div>
          </div>
          <div class="dash-kpi-grid">
            <div class="kpi-card">
              <div class="kpi-val">${today.reviews}</div>
              <div class="kpi-lbl">Révisions aujourd'hui</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-val">${streak} j</div>
              <div class="kpi-lbl">Série active 🔥</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-val">${stats.masteryPct}%</div>
              <div class="kpi-lbl">Maîtrise globale</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-val">${stats.total}</div>
              <div class="kpi-lbl">Cartes FSRS prêtes</div>
            </div>
          </div>
        </section>

        <section class="quick-modes-grid">
          <button type="button" class="mode-card" data-quick-type="plan">
            <span class="mode-icon">🧭</span>
            <div>
              <strong>Plans en 8 parties</strong>
              <span>Fil conducteur + mots-clés de chaque fiche</span>
            </div>
          </button>
          <button type="button" class="mode-card" data-quick-type="oral">
            <span class="mode-icon">🎙️</span>
            <div>
              <strong>Oral Par Cœur (Cloze)</strong>
              <span>Niv.1 Mots-clés → Niv.2 Trous → Page blanche</span>
            </div>
          </button>
          <button type="button" class="mode-card" data-quick-type="quiz">
            <span class="mode-icon">🎯</span>
            <div>
              <strong>Questions Jury (96)</strong>
              <span>Les 4 questions pièges clés de chaque fiche</span>
            </div>
          </button>
          <button type="button" class="mode-card" data-quick-type="visual">
            <span class="mode-icon">🩺</span>
            <div>
              <strong>Photos Cliniques (69)</strong>
              <span>Reconnaître la pathologie au coup d'œil</span>
            </div>
          </button>
        </section>

        <section class="dash-section">
          <div class="dash-section-head">
            <h2>Les 24 Fiches de Pédicurie</h2>
            <div class="cat-filter-pills">
              <button type="button" class="pill-btn active" data-dash-cat="all">Toutes (24)</button>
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
        <h1>Réglages, Statistiques & Sauvegarde</h1>

        <div class="stats-grid-2">
          <section class="settings-card">
            <h3>Objectif Oral & Algorithme FSRS</h3>
            <div class="form-row">
              <label for="set-exam-date">Date de ton examen oral (compresse FSRS avant le jour J)</label>
              <input type="date" id="set-exam-date" class="input-sm" value="${esc(settings.examDate || '')}" />
            </div>
            <div class="form-row">
              <label for="set-daily-new">Nouvelles cartes max par session</label>
              <input type="number" id="set-daily-new" class="input-sm" min="5" max="200" value="${settings.dailyNewLimit || 25}" />
            </div>
            <div class="form-row">
              <label for="set-retention">Taux de rétention cible FSRS (${Math.round((settings.desiredRetention || 0.9) * 100)}%)</label>
              <input type="range" id="set-retention" min="0.80" max="0.96" step="0.01" value="${settings.desiredRetention || 0.9}" />
            </div>
            <div class="form-row">
              <label for="set-cloze-lvl">Niveau par défaut du Cloze Oral</label>
              <select id="set-cloze-lvl" class="select-sm">
                <option value="1" ${settings.clozeLevel === 1 ? 'selected' : ''}>Niveau 1 — Mots-clés médicaux masqués</option>
                <option value="2" ${settings.clozeLevel === 2 ? 'selected' : ''}>Niveau 2 — 55 % des mots masqués</option>
                <option value="3" ${settings.clozeLevel === 3 ? 'selected' : ''}>Niveau 3 — Page blanche (100 % par cœur)</option>
              </select>
            </div>
            <label class="toggle-row">
              <input type="checkbox" id="set-sound" ${settings.soundEnabled !== false ? 'checked' : ''} />
              <span>Sons doux & vibrations tactiles activés</span>
            </label>
          </section>

          <section class="settings-card">
            <h3>Activité des 14 derniers jours</h3>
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

        <section class="settings-card" style="margin-top:16px;">
          <h3>Sauvegarde & transfert (PC ↔ Mobile)</h3>
          <p class="muted-sm">Tes révisions FSRS, notes RemNote et occlusions sont stockées localement sur ton appareil (100 % privé). Exporte un fichier JSON pour sauvegarder ou transférer sur ton téléphone.</p>
          <div class="backup-actions">
            <button type="button" class="btn primary" id="btn-export-json">⬇ Exporter ma sauvegarde (.json)</button>
            <label class="btn secondary file-label">
              ⬆ Importer une sauvegarde (.json)
              <input type="file" id="input-import-json" accept="application/json" hidden />
            </label>
            <button type="button" class="btn danger-soft" id="btn-reset-progress">Réinitialiser ma progression FSRS</button>
          </div>
        </section>
      </div>
    `;

    container.querySelector('#set-exam-date')?.addEventListener('change', (e) => {
      window.Store.updateSettings({ examDate: e.target.value });
      renderSidebar();
      toast('Date d’oral enregistrée — FSRS ajusté !');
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
      toast('Niveau Cloze mis à jour.');
    });
    container.querySelector('#set-sound')?.addEventListener('change', (e) => {
      window.Store.updateSettings({ soundEnabled: e.target.checked });
      applyTheme();
      toast(e.target.checked ? 'Sons tactiles activés' : 'Sons coupés');
    });

    container.querySelector('#btn-export-json')?.addEventListener('click', () => {
      const blob = new Blob([window.Store.exportJSON()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rempodo-backup-${window.Store.todayKey()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Sauvegarde téléchargée !');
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
          toast('Sauvegarde importée avec succès !');
        } catch (err) {
          toast('Erreur : ' + err.message);
        }
      };
      reader.readAsText(file);
    });

    container.querySelector('#btn-reset-progress')?.addEventListener('click', () => {
      if (confirm('Réinitialiser toute ta progression FSRS et ton historique d’oraux ? (Tes notes perso et occlusions seront conservées.)')) {
        window.Store.resetProgress();
        renderSidebar();
        renderStats(container);
        toast('Progression FSRS réinitialisée.');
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
    setTimeout(() => inp.focus(), 30);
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
            matches.push({ ficheId: f.id, title: `#${String(f.n).padStart(2, '0')} ${f.title} › ${p.title}`, sub: (p.say || '').replace(/\*\*/g, '').slice(0, 110) + '…' });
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
    `).join('') || `<div class="muted-sm" style="padding:16px;">Aucun résultat pour « ${esc(query)} ».</div>`;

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

  function init() {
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

    document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
      const cur = window.Store.get().settings.theme;
      window.Store.updateSettings({ theme: cur === 'dark' ? 'light' : 'dark' });
      applyTheme();
    });

    document.getElementById('btn-sound-toggle')?.addEventListener('click', () => {
      const cur = window.Store.get().settings.soundEnabled !== false;
      window.Store.updateSettings({ soundEnabled: !cur });
      applyTheme();
      toast(!cur ? '🔊 Sons tactiles activés' : '🔇 Mode silencieux');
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
      if (activeView === 'queue') {
        window.Queue.handleKeydown(e, document.getElementById('main-view'));
      } else if (activeView === 'jury') {
        window.Jury.handleKeydown(e, document.getElementById('main-view'));
      }
    });

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    renderMain();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    navigate, openFiche, startQueue, startJuryOnFiche,
    openOcclusionWithImage, openLightbox, toast
  };
})();
