/**
 * RemPodo Flashcard Review Queue — Tactile Swipes, Tap-to-Reveal, Undo, Auto-Scroll, Zen Mode
 */
window.Queue = (function () {
  let state = {
    ficheId: 'all',
    cat: 'all',
    type: 'all', // 'all' | 'plan' | 'oral' | 'quiz' | 'concept' | 'visual' | 'occlusion' | 'custom'
    cram: false,
    express: false,
    queue: [],
    currentIndex: 0,
    revealed: false,
    revealedStepCount: 0,
    revealedClozes: new Set(),
    showHintIllus: false,
    sessionReviewed: 0,
    sessionAgain: 0,
    undoStack: [], // { card, index, insertedAgain, snapshot }
    animClass: 'card-enter'
  };

  function esc(s) { return window.Deck.escapeHtml(s); }

  function buildQueue(opts = {}) {
    state.ficheId = opts.ficheId || 'all';
    state.cat = opts.cat || 'all';
    state.type = opts.type || 'all';
    state.cram = !!opts.cram;
    state.express = !!opts.express;
    state.sessionReviewed = 0;
    state.sessionAgain = 0;
    state.undoStack = [];
    state.animClass = 'card-enter';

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
    } else if (state.express) {
      // 10 smart mixed cards for a 5-min session: 2 plans + 4 oral + 2 quiz + 2 visual
      const pick = (t, n) => {
        const pool = all.filter((c) => c.type === t).sort((a, b) => {
          const sa = window.Store.getCardState(a.id);
          const sb = window.Store.getCardState(b.id);
          const da = window.FSRS.isDue(sa, now) ? -1 : (sa.state === 'new' ? 0 : window.FSRS.retrievability(sa, now));
          const db = window.FSRS.isDue(sb, now) ? -1 : (sb.state === 'new' ? 0 : window.FSRS.retrievability(sb, now));
          return da - db + (Math.random() - 0.5) * 0.25;
        });
        return pool.slice(0, n);
      };
      state.queue = [
        ...pick('plan', 2),
        ...pick('oral', 4),
        ...pick('quiz', 2),
        ...pick('visual', 2)
      ];
    } else if (state.cram) {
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
      const typeOrder = { plan: 0, oral: 1, quiz: 2, occlusion: 3, visual: 4, custom: 5, concept: 6 };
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
      quiz: 'Question Jury',
      concept: 'Notion clé',
      visual: 'Photo clinique',
      occlusion: 'Occlusion d’image',
      custom: 'Ma carte Rem'
    };
    return map[type] || type;
  }

  function autoScrollReveal(container) {
    requestAnimationFrame(() => {
      const target = container.querySelector('.fc-answer-box, .fc-answer-extra, .rating-grid, .plan-step-row.just-opened');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  }

  function reveal(container) {
    if (state.revealed) return;
    state.revealed = true;
    state.animClass = '';
    window.FX && window.FX.pop();
    render(container);
    autoScrollReveal(container);
  }

  function revealNextStep(container) {
    const card = currentCard();
    if (!card) return;
    if (card.type === 'plan' && !state.revealed) {
      state.revealedStepCount = Math.min(card.items.length, state.revealedStepCount + 1);
      if (state.revealedStepCount >= card.items.length) state.revealed = true;
      state.animClass = '';
      window.FX && window.FX.pop();
      render(container);
      requestAnimationFrame(() => {
        const rows = container.querySelectorAll('.plan-step-row.open');
        const last = rows[rows.length - 1];
        if (last) last.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      return;
    }
    if ((card.type === 'oral' || (card.type === 'custom' && card.subType === 'cloze')) && !state.revealed) {
      const nextHidden = container.querySelector('.cloze-chip.hidden');
      if (nextHidden) {
        state.revealedClozes.add(Number(nextHidden.dataset.cloze));
        state.animClass = '';
        window.FX && window.FX.pop();
        render(container);
        requestAnimationFrame(() => {
          const left = container.querySelector('.cloze-chip.hidden');
          if (!left) {
            state.revealed = true;
            render(container);
            autoScrollReveal(container);
          }
        });
      } else {
        reveal(container);
      }
    }
  }

  function rate(rating, container, swipeDir = null) {
    const card = currentCard();
    if (!card) return;

    const shell = container.querySelector('.flashcard-shell');
    const commit = () => {
      const snapshot = window.Store.reviewCard(card.id, rating);
      state.sessionReviewed++;
      let insertedAgain = false;

      if (rating === 1) {
        state.sessionAgain++;
        const insertAt = Math.min(state.queue.length, state.currentIndex + 3);
        state.queue.splice(insertAt, 0, card);
        insertedAgain = true;
      }

      state.undoStack.push({
        card,
        index: state.currentIndex,
        insertedAgain,
        snapshot
      });
      if (state.undoStack.length > 30) state.undoStack.shift();

      state.currentIndex++;
      resetCardUI();
      state.animClass = 'card-enter';
      window.FX && window.FX.rateFeedback(rating);

      render(container);
      const main = document.getElementById('main-view');
      if (main) main.scrollTo({ top: 0, behavior: 'smooth' });

      if (!currentCard() && state.sessionReviewed > 0) {
        window.FX && window.FX.celebrate();
      }
    };

    if (shell && swipeDir) {
      shell.classList.add('fly-' + swipeDir);
      setTimeout(commit, 180);
    } else {
      commit();
    }
  }

  function undo(container) {
    const last = state.undoStack.pop();
    if (!last) return;
    window.Store.undoReview(last.card.id, last.snapshot);
    if (last.insertedAgain) {
      const dupIdx = state.queue.indexOf(last.card, last.index + 1);
      if (dupIdx >= 0) state.queue.splice(dupIdx, 1);
      state.sessionAgain = Math.max(0, state.sessionAgain - 1);
    }
    state.sessionReviewed = Math.max(0, state.sessionReviewed - 1);
    state.currentIndex = last.index;
    resetCardUI();
    state.animClass = 'card-enter';
    window.FX && window.FX.pop();
    window.App.toast('Dernière carte annulée');
    render(container);
  }

  function renderCardBody(card) {
    const settings = window.Store.get().settings;

    if (card.type === 'plan') {
      const hideTitles = !!settings.planHideTitles;
      const shown = state.revealed ? card.items.length : state.revealedStepCount;
      const itemsHtml = card.items.map((it, i) => {
        const isOpen = i < shown;
        const justOpened = i === shown - 1 && !state.revealed;
        return `
          <div class="plan-step-row ${isOpen ? 'open' : 'locked'} ${justOpened ? 'just-opened' : ''}" data-reveal-step="${i + 1}">
            <span class="plan-step-num">${it.num}</span>
            ${isOpen ? `
              <div class="plan-step-content">
                <strong>${esc(it.title)}</strong> <span class="muted-sm">(${esc(it.q)})</span>
                ${it.memo ? `<div class="plan-step-memo">${esc(it.memo)}</div>` : ''}
              </div>
            ` : `
              <div class="plan-step-hidden">
                ${hideTitles
                  ? `Partie ${it.num} — touche pour révéler titre + mots-clés`
                  : `<strong>${esc(it.title)}</strong> <span class="muted-sm">→ récite les mots-clés puis touche</span>`}
              </div>
            `}
          </div>`;
      }).join('');

      return `
        <div class="fc-prompt-head">
          <div class="fc-eyebrow-row">
            <span class="fc-eyebrow">Fil conducteur en 8 parties</span>
            <button class="btn-xs subtle" id="btn-toggle-plan-mode" type="button">
              ${hideTitles ? `${window.Icons.get('eyeOff', 14)} Titres cachés` : `${window.Icons.get('eye', 14)} Titres visibles`}
            </button>
          </div>
          <h2 class="fc-title">Fiche #${String(card.ficheNum).padStart(2, '0')} — ${esc(card.ficheTitle)}</h2>
        </div>
        <div class="plan-steps-list">${itemsHtml}</div>
        ${!state.revealed ? `
          <div class="inline-actions">
            <button class="btn-xs secondary" id="btn-next-step" type="button">+ Partie suivante <kbd>N</kbd></button>
          </div>
        ` : ''}
      `;
    }

    if (card.type === 'oral') {
      const lvl = settings.clozeLevel || 1;
      const clozeHtml = window.Deck.renderProgressiveCloze(
        card.say, card.keyTerms, lvl, state.revealed, state.revealedClozes
      );

      const illusHtml = (card.illus && card.illus.length && (state.showHintIllus || state.revealed))
        ? `<div class="fc-illus-row">${card.illus.map((src) => `<img src="${esc(src)}" alt="Illustration" class="fc-illus zoomable-img" data-src="${esc(src)}" data-cap="${esc(card.breadcrumb)}"/>`).join('')}</div>`
        : '';

      return `
        <div class="fc-prompt-head">
          <div class="fc-eyebrow-row">
            <span class="fc-eyebrow">${card.partIdx + 1}. ${esc(card.partTitle)} · ${esc(card.partQ)}</span>
            <div class="cloze-level-switch" title="Difficulté du texte à trous">
              <button type="button" class="lvl-btn ${lvl === 1 ? 'active' : ''}" data-lvl="1">Niv.1</button>
              <button type="button" class="lvl-btn ${lvl === 2 ? 'active' : ''}" data-lvl="2">Niv.2</button>
              <button type="button" class="lvl-btn ${lvl === 3 ? 'active' : ''}" data-lvl="3">Page blanche</button>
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

        ${!state.revealed ? `
          <div class="inline-actions">
            ${lvl < 3 ? `<button type="button" class="btn-xs secondary" id="btn-next-step">+ Prochain trou <kbd>N</kbd></button>` : ''}
            ${card.illus && card.illus.length ? `<button type="button" class="btn-xs ghost" id="btn-toggle-illus">${state.showHintIllus ? 'Masquer' : 'Afficher'} l'illustration <kbd>I</kbd></button>` : ''}
          </div>
        ` : ''}
      `;
    }

    if (card.type === 'quiz' || card.type === 'concept') {
      return `
        <div class="fc-prompt-head">
          <div class="fc-context-pill">${esc(card.contextTag || card.breadcrumb)}</div>
          <h2 class="fc-title">${esc(card.question)}</h2>
        </div>
        ${state.revealed ? `
          <div class="fc-divider"></div>
          <div class="fc-answer-box">${window.Deck.formatBold(card.answer)}</div>
        ` : `<div class="fc-placeholder">Touche la carte<span class="kbd-hint"> ou appuie sur <kbd>Espace</kbd></span> pour vérifier</div>`}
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
            <div class="visual-reveal-title">Fiche #${String(card.ficheNum).padStart(2, '0')} — ${esc(card.ficheTitle)}</div>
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
            <div class="fc-context-pill">${esc(card.contextTag || card.breadcrumb)}</div>
          </div>
          <div class="oral-text">${html}</div>
        `;
      }
      return `
        <div class="fc-prompt-head">
          <div class="fc-context-pill">${esc(card.contextTag || card.breadcrumb)}</div>
          <h2 class="fc-title">${esc(card.question)}</h2>
        </div>
        ${state.revealed ? `
          <div class="fc-divider"></div>
          <div class="fc-answer-box">${esc(card.answer)}</div>
        ` : `<div class="fc-placeholder">Touche la carte<span class="kbd-hint"> ou appuie sur <kbd>Espace</kbd></span></div>`}
      `;
    }

    return '';
  }

  function attachSwipeGestures(shell, container) {
    if (!shell) return;
    let startX = 0, startY = 0, dx = 0, dy = 0, tracking = false, pointerId = null;
    const badge = shell.querySelector('#swipe-stamp');

    shell.addEventListener('pointerdown', (e) => {
      if (!state.revealed) return;
      if (e.target.closest('button, a, input, select, img.zoomable-img')) return;
      tracking = true;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      dy = 0;
      shell.style.transition = 'none';
    });

    shell.addEventListener('pointermove', (e) => {
      if (!tracking || e.pointerId !== pointerId) return;
      dx = e.clientX - startX;
      dy = e.clientY - startY;
      // Ignore small vertical scrolling attempts unless deliberate
      const absX = Math.abs(dx), absY = Math.abs(dy);
      if (absX < 14 && absY < 14) return;
      if (absX >= absY) {
        const rot = Math.max(-10, Math.min(10, dx / 22));
        shell.style.transform = `translate3d(${dx * 0.65}px, ${dy * 0.15}px, 0) rotate(${rot}deg)`;
        if (badge) {
          if (dx < -45) { badge.innerHTML = `${window.Icons.get('x', 14)} À revoir`; badge.className = 'swipe-stamp show again'; }
          else if (dx > 45) { badge.innerHTML = `${window.Icons.get('check', 14)} Bien`; badge.className = 'swipe-stamp show good'; }
          else { badge.className = 'swipe-stamp'; }
        }
      } else if (dy < -40) {
        shell.style.transform = `translate3d(0, ${dy * 0.45}px, 0)`;
        if (badge) { badge.innerHTML = `${window.Icons.get('zap', 14)} Facile`; badge.className = 'swipe-stamp show easy'; }
      }
    });

    function endDrag() {
      if (!tracking) return;
      tracking = false;
      shell.style.transition = '';
      if (badge) badge.className = 'swipe-stamp';

      if (dx < -95 && Math.abs(dx) > Math.abs(dy)) {
        rate(1, container, 'left');
      } else if (dx > 95 && Math.abs(dx) > Math.abs(dy)) {
        rate(3, container, 'right');
      } else if (dy < -95 && Math.abs(dy) > Math.abs(dx)) {
        rate(4, container, 'up');
      } else {
        shell.style.transform = '';
      }
      dx = 0; dy = 0;
    }

    shell.addEventListener('pointerup', endDrag);
    shell.addEventListener('pointercancel', endDrag);
  }

  function render(container) {
    const card = currentCard();
    const totalLeft = Math.max(0, state.queue.length - state.currentIndex);
    const pct = state.queue.length ? Math.round((state.currentIndex / state.queue.length) * 100) : 100;
    const settings = window.Store.get().settings;
    const isZen = !!settings.zenMode;
    document.body.classList.toggle('zen-mode', isZen);

    const filterBar = `
      <div class="queue-toolbar">
        <div class="queue-filters">
          <select id="q-fiche-filter" class="select-sm" title="Filtrer par fiche">
            <option value="all" ${state.ficheId === 'all' ? 'selected' : ''}>Toutes les ${window.PEDI.length} fiches</option>
            ${window.PEDI.map((f) => `<option value="${esc(f.id)}" ${state.ficheId === f.id ? 'selected' : ''}>#${String(f.n).padStart(2, '0')} ${esc(f.title)}</option>`).join('')}
          </select>
          <select id="q-type-filter" class="select-sm" title="Filtrer par type de carte">
            <option value="all" ${state.type === 'all' ? 'selected' : ''}>Tous les types</option>
            <option value="plan" ${state.type === 'plan' ? 'selected' : ''}>Plans (8 parties)</option>
            <option value="oral" ${state.type === 'oral' ? 'selected' : ''}>Oral par cœur (Cloze)</option>
            <option value="quiz" ${state.type === 'quiz' ? 'selected' : ''}>Questions Jury (96)</option>
            <option value="concept" ${state.type === 'concept' ? 'selected' : ''}>Notions clés</option>
            <option value="visual" ${state.type === 'visual' ? 'selected' : ''}>Photos cliniques (69)</option>
            <option value="occlusion" ${state.type === 'occlusion' ? 'selected' : ''}>Occlusions d'images</option>
            <option value="custom" ${state.type === 'custom' ? 'selected' : ''}>Mes cartes Rem</option>
          </select>
          <button type="button" class="btn-xs ${state.cram ? 'primary' : 'subtle'}" id="q-cram-toggle">
            ${state.cram ? 'Mode Libre' : 'FSRS du jour'}
          </button>
        </div>
        <div class="queue-progress-meta">
          ${state.undoStack.length ? `<button type="button" class="btn-xs ghost" id="btn-undo-card" title="Annuler la dernière carte (Ctrl+Z)">${window.Icons.get('undo', 14)} Annuler</button>` : ''}
          <button type="button" class="btn-xs ghost" id="btn-zen-toggle" title="Mode Zen sans distraction">${isZen ? `${window.Icons.get('minimize', 14)} Quitter` : `${window.Icons.get('expand', 14)} Zen`}</button>
          <span><strong>${totalLeft}</strong> restante${totalLeft > 1 ? 's' : ''}</span>
        </div>
      </div>
      <div class="queue-progress-track"><div class="queue-progress-fill" style="width:${pct}%"></div></div>
    `;

    if (!card) {
      container.innerHTML = `
        <div class="queue-page">
          ${filterBar}
          <div class="empty-queue-card card-enter">
            <div class="empty-icon-wrap">${window.Icons.get('trophy', 26)}</div>
            <h2>${state.sessionReviewed > 0 ? 'Session terminée' : 'Tout est à jour'}</h2>
            <p>${state.sessionReviewed > 0
              ? `Bravo : tu viens de réviser <strong>${state.sessionReviewed} carte${state.sessionReviewed > 1 ? 's' : ''}</strong>. L'algorithme FSRS les reprogrammera pile avant que tu les oublies.`
              : `Aucune carte due pour ce filtre aujourd'hui.`
            }</p>
            <div class="empty-actions">
              <button class="btn primary" id="btn-cram-now">Continuer en révision libre</button>
              <button class="btn secondary" id="btn-go-jury">${window.Icons.get('dice', 16)} Pioche Jury</button>
              <button class="btn ghost" id="btn-go-dash">Accueil</button>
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
        <article class="flashcard-shell ${state.animClass} ${!state.revealed ? 'tap-to-reveal' : ''}" id="active-flashcard">
          <div class="swipe-stamp" id="swipe-stamp"></div>
          <div class="fc-header">
            <div class="fc-breadcrumb">
              <span class="type-badge type-${esc(card.type)}">${renderTypeLabel(card.type)}</span>
              <span>${esc(card.breadcrumb)}</span>
            </div>
            <button type="button" class="btn-xs ghost" id="btn-open-doc" title="Ouvrir la fiche complète">Fiche ${window.Icons.get('arrowUpRight', 13)}</button>
          </div>

          <div class="fc-body" id="fc-body-tap">
            ${renderCardBody(card)}
          </div>

          <div class="fc-footer">
            ${!state.revealed ? `
              <button type="button" class="btn primary lg full-btn" id="btn-reveal">Afficher la réponse <kbd>Espace</kbd></button>
            ` : `
              <div class="swipe-hint-strip">← Glisse gauche : À revoir · Glisse droite : Bien · Glisse haut : Facile ↑</div>
              <div class="rating-grid">
                <button type="button" class="rate-btn again" data-rate="1">
                  <span class="rate-key">1</span>
                  <span class="rate-name">À revoir</span>
                  <span class="rate-int">${previews[0]}</span>
                </button>
                <button type="button" class="rate-btn hard" data-rate="2">
                  <span class="rate-key">2</span>
                  <span class="rate-name">Difficile</span>
                  <span class="rate-int">${previews[1]}</span>
                </button>
                <button type="button" class="rate-btn good" data-rate="3">
                  <span class="rate-key">3</span>
                  <span class="rate-name">Bien</span>
                  <span class="rate-int">${previews[2]}</span>
                </button>
                <button type="button" class="rate-btn easy" data-rate="4">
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

    const shell = container.querySelector('#active-flashcard');
    attachSwipeGestures(shell, container);

    // Tap anywhere on card body to reveal when hidden (ignoring interactive controls)
    container.querySelector('#fc-body-tap')?.addEventListener('click', (e) => {
      if (state.revealed) return;
      if (e.target.closest('button, a, select, input, .zoomable-img, [data-reveal-step], [data-cloze]')) return;
      reveal(container);
    });

    container.querySelector('#btn-open-doc')?.addEventListener('click', () => {
      if (card.ficheId && window.Deck.getFiche(card.ficheId)) {
        document.body.classList.remove('zen-mode');
        window.App.openFiche(card.ficheId);
      }
    });

    container.querySelector('#btn-reveal')?.addEventListener('click', () => reveal(container));
    container.querySelector('#btn-next-step')?.addEventListener('click', () => revealNextStep(container));

    container.querySelector('#btn-toggle-plan-mode')?.addEventListener('click', () => {
      window.Store.updateSettings({ planHideTitles: !window.Store.get().settings.planHideTitles });
      state.animClass = '';
      render(container);
    });

    container.querySelectorAll('[data-reveal-step]').forEach((row) => {
      row.addEventListener('click', () => {
        const target = Number(row.dataset.revealStep);
        if (target > state.revealedStepCount) {
          state.revealedStepCount = target;
          if (state.revealedStepCount >= card.items.length) state.revealed = true;
          state.animClass = '';
          window.FX && window.FX.pop();
          render(container);
        }
      });
    });

    container.querySelectorAll('[data-cloze]').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.revealedClozes.add(Number(chip.dataset.cloze));
        state.animClass = '';
        window.FX && window.FX.pop();
        render(container);
      });
    });

    container.querySelectorAll('[data-lvl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.Store.updateSettings({ clozeLevel: Number(btn.dataset.lvl) });
        state.revealedClozes = new Set();
        state.animClass = '';
        render(container);
      });
    });

    container.querySelector('#btn-toggle-illus')?.addEventListener('click', () => {
      state.showHintIllus = !state.showHintIllus;
      window.Store.updateSettings({ showIllusHint: state.showHintIllus });
      state.animClass = '';
      render(container);
    });

    container.querySelectorAll('[data-rate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = Number(btn.dataset.rate);
        const dir = r === 1 ? 'left' : r === 3 ? 'right' : r === 4 ? 'up' : null;
        rate(r, container, dir);
      });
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
    container.querySelector('#btn-undo-card')?.addEventListener('click', () => undo(container));
    container.querySelector('#btn-zen-toggle')?.addEventListener('click', () => {
      const next = !window.Store.get().settings.zenMode;
      window.Store.updateSettings({ zenMode: next });
      document.body.classList.toggle('zen-mode', next);
      state.animClass = '';
      render(container);
    });
  }

  function handleKeydown(e, container) {
    if (e.target.matches('input, textarea, select')) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo(container);
      return;
    }

    const card = currentCard();
    if (!card) return;

    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (!state.revealed) reveal(container);
      return;
    }

    if (e.key.toLowerCase() === 'n' && !state.revealed) {
      e.preventDefault();
      revealNextStep(container);
      return;
    }

    if (e.key.toLowerCase() === 'i' && card.type === 'oral') {
      e.preventDefault();
      state.showHintIllus = !state.showHintIllus;
      window.Store.updateSettings({ showIllusHint: state.showHintIllus });
      state.animClass = '';
      render(container);
      return;
    }

    if (state.revealed && ['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      const r = Number(e.key);
      rate(r, container, r === 1 ? 'left' : r === 3 ? 'right' : r === 4 ? 'up' : null);
    }
  }

  return { buildQueue, render, handleKeydown };
})();
