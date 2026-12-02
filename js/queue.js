/**
 * RemPodo Flashcard Review Queue — FSRS spaced repetition + Progressive Oral Cloze + Plan Cards + Occlusions
 */
window.Queue = (function () {
  let state = {
    ficheId: 'all',
    cat: 'all',
    type: 'all', // 'all' | 'plan' | 'oral' | 'concept' | 'visual' | 'occlusion' | 'custom'
    cram: false,
    queue: [],
    currentIndex: 0,
    revealed: false,
    revealedStepCount: 0, // for Plan cards progressive reveal
    revealedClozes: new Set(),
    showHintIllus: false,
    sessionReviewed: 0,
    sessionAgain: 0
  };

  function esc(s) { return window.Deck.escapeHtml(s); }

  function buildQueue(opts = {}) {
    state.ficheId = opts.ficheId || 'all';
    state.cat = opts.cat || 'all';
    state.type = opts.type || 'all';
    state.cram = !!opts.cram;
    state.sessionReviewed = 0;
    state.sessionAgain = 0;

    let all = window.Deck.getAllCards();
    if (state.ficheId !== 'all') all = all.filter((c) => c.ficheId === state.ficheId);
    if (state.cat !== 'all') all = all.filter((c) => c.cat === state.cat);
    if (state.type !== 'all') all = all.filter((c) => c.type === state.type);

    const now = Date.now();
    const limitNew = window.Store.get().settings.dailyNewLimit || 25;

    if (opts.focusCardId) {
      const target = all.find((c) => c.id === opts.focusCardId);
      const rest = all.filter((c) => c.id !== opts.focusCardId);
      state.queue = target ? [target, ...rest] : all;
    } else if (state.cram) {
      // Shuffle lightly, prioritize due & weak cards first
      state.queue = [...all].sort((a, b) => {
        const sa = window.Store.getCardState(a.id);
        const sb = window.Store.getCardState(b.id);
        const ra = sa.state === 'new' ? 0.5 : window.FSRS.retrievability(sa, now);
        const rb = sb.state === 'new' ? 0.5 : window.FSRS.retrievability(sb, now);
        return ra - rb;
      });
    } else {
      const dueCards = [];
      const newCards = [];
      for (const c of all) {
        const st = window.Store.getCardState(c.id);
        if (st.state === 'new') newCards.push(c);
        else if (window.FSRS.isDue(st, now)) dueCards.push({ c, due: st.due });
      }
      dueCards.sort((a, b) => a.due - b.due);
      // Prioritize Plan & Oral cards among new cards for exam readiness
      const typeOrder = { plan: 0, oral: 1, occlusion: 2, visual: 3, custom: 4, concept: 5 };
      newCards.sort((a, b) => (typeOrder[a.type] ?? 9) - (typeOrder[b.type] ?? 9) || a.ficheNum - b.ficheNum);
      state.queue = [...dueCards.map((x) => x.c), ...newCards.slice(0, limitNew)];
    }

    state.currentIndex = 0;
    resetCardUI();
  }

  function resetCardUI() {
    state.revealed = false;
    state.revealedStepCount = 0;
    state.revealedClozes = new Set();
    state.showHintIllus = window.Store.get().settings.showIllusHint;
  }

  function currentCard() {
    return state.queue[state.currentIndex] || null;
  }

  function renderTypeLabel(type) {
    const map = {
      plan: 'Plan (8 parties)',
      oral: 'Oral par cœur',
      concept: 'Notion & Quiz',
      visual: 'Photo clinique',
      occlusion: 'Occlusion d’image',
      custom: 'Ma carte Rem'
    };
    return map[type] || type;
  }

  function renderCardBody(card) {
    const settings = window.Store.get().settings;

    if (card.type === 'plan') {
      const shown = state.revealed ? card.items.length : state.revealedStepCount;
      const itemsHtml = card.items.map((it, i) => {
        const isOpen = i < shown;
        return `
          <div class="plan-step-row ${isOpen ? 'open' : 'locked'}" data-reveal-step="${i + 1}">
            <span class="plan-step-num">${it.num}</span>
            ${isOpen ? `
              <div class="plan-step-content">
                <strong>${esc(it.title)}</strong> <span class="muted-sm">(${esc(it.q)})</span>
                ${it.memo ? `<div class="plan-step-memo">${esc(it.memo)}</div>` : ''}
              </div>
            ` : `
              <div class="plan-step-hidden">Partie ${it.num} — cliquer ou appuyer sur <kbd>N</kbd> pour révéler</div>
            `}
          </div>`;
      }).join('');

      return `
        <div class="fc-prompt-head">
          <div class="fc-eyebrow">Restitue le plan dans l'ordre + l'idée clé de chaque partie</div>
          <h2 class="fc-title">Fiche ${String(card.ficheNum).padStart(2, '0')} — ${esc(card.ficheTitle)}</h2>
        </div>
        <div class="plan-steps-list">${itemsHtml}</div>
        ${!state.revealed ? `
          <div class="inline-actions">
            <button class="btn-xs secondary" id="btn-next-step">+ Révéler la partie suivante (<kbd>N</kbd>)</button>
          </div>
        ` : ''}
      `;
    }

    if (card.type === 'oral') {
      const lvl = settings.clozeLevel || 1;
      const clozeHtml = window.Deck.renderProgressiveCloze(
        card.say,
        card.keyTerms,
        lvl,
        state.revealed,
        state.revealedClozes
      );

      const illusHtml = (card.illus && card.illus.length && (state.showHintIllus || state.revealed))
        ? `<div class="fc-illus-row">${card.illus.map((src) => `<img src="${esc(src)}" alt="Illustration" class="fc-illus zoomable-img" data-src="${esc(src)}" data-cap="${esc(card.breadcrumb)}"/>`).join('')}</div>`
        : '';

      return `
        <div class="fc-prompt-head">
          <div class="fc-eyebrow-row">
            <span class="fc-eyebrow">${card.partIdx + 1}. ${esc(card.partTitle)} · ${esc(card.partQ)}</span>
            <div class="cloze-level-switch" title="Difficulté du texte à trous">
              <button class="lvl-btn ${lvl === 1 ? 'active' : ''}" data-lvl="1">Niv.1 Mots-clés</button>
              <button class="lvl-btn ${lvl === 2 ? 'active' : ''}" data-lvl="2">Niv.2 Trous 55%</button>
              <button class="lvl-btn ${lvl === 3 ? 'active' : ''}" data-lvl="3">Niv.3 Page blanche</button>
            </div>
          </div>
          <h2 class="fc-title">${esc(card.ficheTitle)}</h2>
        </div>

        ${clozeHtml}

        ${state.revealed && card.memoK ? `
          <div class="fc-answer-extra">
            <div class="memo-pill"><strong>Mémo express :</strong> ${esc(card.memoK)}</div>
          </div>
        ` : ''}

        ${illusHtml}

        ${card.illus && card.illus.length && !state.revealed ? `
          <div class="inline-actions">
            <button class="btn-xs ghost" id="btn-toggle-illus">${state.showHintIllus ? 'Masquer' : 'Afficher'} l'illustration indice (<kbd>I</kbd>)</button>
          </div>
        ` : ''}
      `;
    }

    if (card.type === 'concept') {
      return `
        <div class="fc-prompt-head">
          <div class="fc-eyebrow">Rappel actif</div>
          <h2 class="fc-title">${esc(card.question)}</h2>
        </div>
        ${state.revealed ? `
          <div class="fc-divider"></div>
          <div class="fc-answer-box">${window.Deck.formatBold(card.answer)}</div>
        ` : `<div class="fc-placeholder">Formule ta réponse dans ta tête puis appuie sur <kbd>Espace</kbd></div>`}
      `;
    }

    if (card.type === 'visual') {
      return `
        <div class="fc-prompt-head">
          <div class="fc-eyebrow">Reconnaissance clinique & visuelle</div>
          <h2 class="fc-title">Quelle pathologie / quel signe clinique reconnais-tu ?</h2>
        </div>
        <div class="fc-visual-frame">
          <img src="${esc(card.imageSrc)}" alt="Photo clinique" class="fc-visual-img zoomable-img" data-src="${esc(card.imageSrc)}" data-cap="${state.revealed ? esc(card.caption) : 'Photo clinique'}"/>
        </div>
        ${state.revealed ? `
          <div class="fc-divider"></div>
          <div class="fc-answer-box">
            <div class="visual-reveal-title">Fiche ${String(card.ficheNum).padStart(2, '0')} — ${esc(card.ficheTitle)}</div>
            <p class="visual-reveal-cap">${esc(card.caption)}</p>
            ${card.hintSigns ? `<p class="visual-reveal-signs">${window.Deck.formatBold(card.hintSigns)}</p>` : ''}
          </div>
        ` : ''}
      `;
    }

    if (card.type === 'occlusion') {
      const occ = card.occlusion;
      const boxesHtml = (occ.boxes || []).map((b) => {
        const isTarget = b.id === card.targetBoxId;
        const hideAll = occ.mode === 'hide-all';
        const shouldShowMask = isTarget ? !state.revealed : (hideAll && !state.revealed);
        if (!shouldShowMask && !isTarget) return '';
        const cls = isTarget
          ? (state.revealed ? 'occ-box revealed-target' : 'occ-box active-target')
          : 'occ-box passive-mask';
        return `
          <div class="${cls}" style="left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%;">
            ${isTarget && !state.revealed ? `<span class="occ-qmark">?</span>` : ''}
            ${isTarget && state.revealed && b.label ? `<span class="occ-label-pop">${esc(b.label)}</span>` : ''}
          </div>`;
      }).join('');

      const targetBox = (occ.boxes || []).find((b) => b.id === card.targetBoxId);

      return `
        <div class="fc-prompt-head">
          <div class="fc-eyebrow">Occlusion d'image — Identifie la zone encadrée</div>
          <h2 class="fc-title">${esc(occ.title || card.ficheTitle)}</h2>
        </div>
        <div class="occ-review-stage">
          <div class="occ-img-wrap">
            <img src="${esc(occ.imageSrc)}" alt="${esc(occ.title)}" />
            ${boxesHtml}
          </div>
        </div>
        ${state.revealed && targetBox && targetBox.label ? `
          <div class="fc-answer-box" style="margin-top:12px;"><strong>Légende :</strong> ${esc(targetBox.label)}</div>
        ` : ''}
      `;
    }

    if (card.type === 'custom') {
      if (card.subType === 'cloze') {
        let idx = 0;
        const html = esc(card.prompt).replace(/\{\{([^}]+)\}\}/g, (_, inner) => {
          const id = idx++;
          const isOpen = state.revealed || state.revealedClozes.has(id);
          return isOpen
            ? `<span class="cloze-chip open">${inner}</span>`
            : `<button type="button" class="cloze-chip hidden" data-cloze="${id}">[…]</button>`;
        });
        return `
          <div class="fc-prompt-head">
            <div class="fc-eyebrow">Ma carte Cloze RemNote</div>
          </div>
          <div class="oral-text">${html}</div>
        `;
      }
      return `
        <div class="fc-prompt-head">
          <div class="fc-eyebrow">Ma carte RemNote</div>
          <h2 class="fc-title">${esc(card.question)}</h2>
        </div>
        ${state.revealed ? `
          <div class="fc-divider"></div>
          <div class="fc-answer-box">${esc(card.answer)}</div>
        ` : `<div class="fc-placeholder">Appuie sur <kbd>Espace</kbd> pour afficher la réponse</div>`}
      `;
    }

    return '';
  }

  function rate(rating, container) {
    const card = currentCard();
    if (!card) return;
    window.Store.reviewCard(card.id, rating);
    state.sessionReviewed++;

    if (rating === 1) {
      state.sessionAgain++;
      // Re-insert card 2-3 positions ahead so the user re-tests it immediately (RemNote / Anki behavior)
      const insertAt = Math.min(state.queue.length, state.currentIndex + 3);
      state.queue.splice(insertAt, 0, card);
    }

    state.currentIndex++;
    resetCardUI();
    render(container);
  }

  function render(container) {
    const card = currentCard();
    const totalLeft = Math.max(0, state.queue.length - state.currentIndex);
    const pct = state.queue.length ? Math.round((state.currentIndex / state.queue.length) * 100) : 100;
    const settings = window.Store.get().settings;

    const filterBar = `
      <div class="queue-toolbar">
        <div class="queue-filters">
          <select id="q-fiche-filter" class="select-sm" title="Filtrer par fiche">
            <option value="all" ${state.ficheId === 'all' ? 'selected' : ''}>Toutes les 24 fiches</option>
            ${window.PEDI.map((f) => `<option value="${esc(f.id)}" ${state.ficheId === f.id ? 'selected' : ''}>#${String(f.n).padStart(2, '0')} ${esc(f.title)}</option>`).join('')}
          </select>
          <select id="q-type-filter" class="select-sm" title="Filtrer par type de carte">
            <option value="all" ${state.type === 'all' ? 'selected' : ''}>Tous les types</option>
            <option value="plan" ${state.type === 'plan' ? 'selected' : ''}>Plans (8 parties)</option>
            <option value="oral" ${state.type === 'oral' ? 'selected' : ''}>Oral par cœur (Cloze)</option>
            <option value="concept" ${state.type === 'concept' ? 'selected' : ''}>Notions & Quiz</option>
            <option value="visual" ${state.type === 'visual' ? 'selected' : ''}>Photos cliniques</option>
            <option value="occlusion" ${state.type === 'occlusion' ? 'selected' : ''}>Occlusions d'images</option>
            <option value="custom" ${state.type === 'custom' ? 'selected' : ''}>Mes cartes Rem</option>
          </select>
          <button class="btn-xs ${state.cram ? 'primary' : 'subtle'}" id="q-cram-toggle" title="Mode révision libre (ignore les délais FSRS)">
            ${state.cram ? 'Mode Libre actif' : 'Mode FSRS du jour'}
          </button>
        </div>
        <div class="queue-progress-meta">
          <span><strong>${totalLeft}</strong> restante${totalLeft > 1 ? 's' : ''}</span>
          <span class="muted-sm">· ${state.sessionReviewed} révisée${state.sessionReviewed > 1 ? 's' : ''}</span>
        </div>
      </div>
      <div class="queue-progress-track"><div class="queue-progress-fill" style="width:${pct}%"></div></div>
    `;

    if (!card) {
      container.innerHTML = `
        <div class="queue-page">
          ${filterBar}
          <div class="empty-queue-card">
            <div class="empty-emoji">🎉</div>
            <h2>File terminée !</h2>
            <p>${state.sessionReviewed > 0
              ? `Bravo : tu viens de réviser <strong>${state.sessionReviewed} carte${state.sessionReviewed > 1 ? 's' : ''}</strong>. L'algorithme FSRS les reprogrammera pile avant que tu les oublies.`
              : `Aucune carte due pour ce filtre aujourd'hui !`
            }</p>
            <div class="empty-actions">
              <button class="btn primary" id="btn-cram-now">Continuer en révision libre (Cram)</button>
              <button class="btn secondary" id="btn-go-jury">Passer en Pioche Jury (Oral)</button>
              <button class="btn ghost" id="btn-go-dash">Retour au tableau de bord</button>
            </div>
          </div>
        </div>
      `;
      bindToolbar(container);
      container.querySelector('#btn-cram-now')?.addEventListener('click', () => {
        buildQueue({ ficheId: state.ficheId, cat: state.cat, type: state.type, cram: true });
        render(container);
      });
      container.querySelector('#btn-go-jury')?.addEventListener('click', () => window.App.navigate('jury'));
      container.querySelector('#btn-go-dash')?.addEventListener('click', () => window.App.navigate('dashboard'));
      return;
    }

    const st = window.Store.getCardState(card.id);
    const now = Date.now();
    const previews = [1, 2, 3, 4].map((r) => window.FSRS.formatInterval(
      window.FSRS.preview(st, r, { now, retention: settings.desiredRetention, examDate: settings.examDate }),
      now
    ));

    container.innerHTML = `
      <div class="queue-page">
        ${filterBar}
        <article class="flashcard-shell">
          <div class="fc-header">
            <div class="fc-breadcrumb">
              <span class="type-badge type-${esc(card.type)}">${renderTypeLabel(card.type)}</span>
              <span>${esc(card.breadcrumb)}</span>
            </div>
            <button class="btn-xs ghost" id="btn-open-doc" title="Ouvrir la fiche complète dans l'Outliner">Ouvrir la fiche ↗</button>
          </div>

          <div class="fc-body">
            ${renderCardBody(card)}
          </div>

          <div class="fc-footer">
            ${!state.revealed ? `
              <button class="btn primary lg full-btn" id="btn-reveal">Afficher la réponse <kbd>Espace</kbd></button>
            ` : `
              <div class="rating-grid">
                <button class="rate-btn again" data-rate="1">
                  <span class="rate-key">1</span>
                  <span class="rate-name">À revoir</span>
                  <span class="rate-int">${previews[0]}</span>
                </button>
                <button class="rate-btn hard" data-rate="2">
                  <span class="rate-key">2</span>
                  <span class="rate-name">Difficile</span>
                  <span class="rate-int">${previews[1]}</span>
                </button>
                <button class="rate-btn good" data-rate="3">
                  <span class="rate-key">3</span>
                  <span class="rate-name">Bien</span>
                  <span class="rate-int">${previews[2]}</span>
                </button>
                <button class="rate-btn easy" data-rate="4">
                  <span class="rate-key">4</span>
                  <span class="rate-name">Facile</span>
                  <span class="rate-int">${previews[3]}</span>
                </button>
              </div>
            `}
          </div>
        </article>
      </div>
    `;

    bindToolbar(container);

    container.querySelector('#btn-open-doc')?.addEventListener('click', () => {
      if (card.ficheId && window.Deck.getFiche(card.ficheId)) {
        window.App.openFiche(card.ficheId);
      }
    });

    container.querySelector('#btn-reveal')?.addEventListener('click', () => {
      state.revealed = true;
      render(container);
    });

    container.querySelector('#btn-next-step')?.addEventListener('click', () => {
      if (card.type === 'plan') {
        state.revealedStepCount = Math.min(card.items.length, state.revealedStepCount + 1);
        if (state.revealedStepCount >= card.items.length) state.revealed = true;
        render(container);
      }
    });

    container.querySelectorAll('[data-reveal-step]').forEach((row) => {
      row.addEventListener('click', () => {
        const target = Number(row.dataset.revealStep);
        if (target > state.revealedStepCount) {
          state.revealedStepCount = target;
          if (state.revealedStepCount >= card.items.length) state.revealed = true;
          render(container);
        }
      });
    });

    container.querySelectorAll('[data-cloze]').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.revealedClozes.add(Number(chip.dataset.cloze));
        render(container);
      });
    });

    container.querySelectorAll('[data-lvl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.Store.updateSettings({ clozeLevel: Number(btn.dataset.lvl) });
        state.revealedClozes = new Set();
        render(container);
      });
    });

    container.querySelector('#btn-toggle-illus')?.addEventListener('click', () => {
      state.showHintIllus = !state.showHintIllus;
      window.Store.updateSettings({ showIllusHint: state.showHintIllus });
      render(container);
    });

    container.querySelectorAll('[data-rate]').forEach((btn) => {
      btn.addEventListener('click', () => rate(Number(btn.dataset.rate), container));
    });

    container.querySelectorAll('.zoomable-img').forEach((img) => {
      img.addEventListener('click', () => window.App.openLightbox(img.dataset.src, img.dataset.cap));
    });
  }

  function bindToolbar(container) {
    container.querySelector('#q-fiche-filter')?.addEventListener('change', (e) => {
      buildQueue({ ficheId: e.target.value, type: state.type, cram: state.cram });
      render(container);
    });
    container.querySelector('#q-type-filter')?.addEventListener('change', (e) => {
      buildQueue({ ficheId: state.ficheId, type: e.target.value, cram: state.cram });
      render(container);
    });
    container.querySelector('#q-cram-toggle')?.addEventListener('click', () => {
      buildQueue({ ficheId: state.ficheId, type: state.type, cram: !state.cram });
      render(container);
    });
  }

  function handleKeydown(e, container) {
    if (e.target.matches('input, textarea, select')) return;
    const card = currentCard();
    if (!card) return;

    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (!state.revealed) {
        state.revealed = true;
        render(container);
      }
      return;
    }

    if (e.key.toLowerCase() === 'n' && card.type === 'plan' && !state.revealed) {
      e.preventDefault();
      state.revealedStepCount = Math.min(card.items.length, state.revealedStepCount + 1);
      if (state.revealedStepCount >= card.items.length) state.revealed = true;
      render(container);
      return;
    }

    if (e.key.toLowerCase() === 'i' && card.type === 'oral') {
      e.preventDefault();
      state.showHintIllus = !state.showHintIllus;
      window.Store.updateSettings({ showIllusHint: state.showHintIllus });
      render(container);
      return;
    }

    if (state.revealed && ['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      rate(Number(e.key), container);
    }
  }

  return { buildQueue, render, handleKeydown };
})();
