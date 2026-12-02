/**
 * RemPodo Pioche Jury — Smooth auto-scrolling oral exam simulator synced to FSRS
 */
window.Jury = (function () {
  let session = null;
  let timerId = null;
  const EXAM_SEC = 15 * 60; // livret 2025 : 15 min d'épreuve, on parle directement

  function esc(s) { return window.Deck.escapeHtml(s); }

  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  function formatTime(sec) {
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  }

  function smoothTop() {
    const main = document.getElementById('main-view');
    if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function smoothToRating(container) {
    requestAnimationFrame(() => {
      const el = container.querySelector('.jury-rate-row');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function startFiche(ficheId, container) {
    stopTimer();
    const fiche = window.Deck.getFiche(ficheId);
    if (!fiche) return;
    session = {
      fiche,
      phase: 'plan',
      planRevealed: false,
      planRating: null,
      partIdx: 0,
      partRevealed: false,
      partShowHint: false,
      partRatings: Array(fiche.parts.length).fill(null),
      elapsedSec: 0,
      paused: false
    };

    timerId = setInterval(() => {
      if (session && !session.paused && session.phase !== 'summary') {
        session.elapsedSec++;
        const el = document.getElementById('jury-timer-val');
        if (el) el.textContent = formatTime(session.elapsedSec);
        el?.closest('.jury-timer-box')?.classList.toggle('over', session.elapsedSec > EXAM_SEC);
      }
    }, 1000);

    window.FX && window.FX.pop();
    if (container) { render(container); smoothTop(); }
  }

  function drawRandom(mode, container) {
    const all = window.PEDI || [];
    let pool = all;
    if (mode === 'weak') {
      const cards = window.Deck.getAllCards();
      const weak = all.filter((f) => window.Deck.computeStats(cards.filter((c) => c.ficheId === f.id)).masteryPct < 65);
      if (weak.length) pool = weak;
    }
    startFiche(pool[Math.floor(Math.random() * pool.length)].id, container);
  }

  function finishSession(container) {
    stopTimer();
    session.phase = 'summary';

    const pts = (r) => (r === 'ok' ? 1 : r === 'mid' ? 0.5 : 0);
    const planPts = pts(session.planRating) * 4;
    const partsPts = session.partRatings.reduce((acc, r) => acc + pts(r) * 2, 0);
    const score20 = Math.round((planPts + partsPts) * 2) / 2;

    const missedParts = [];
    if (session.planRating === 'miss' || session.planRating === 'mid') {
      window.Store.scheduleForToday(`plan_${session.fiche.id}`);
    } else if (session.planRating === 'ok') {
      window.Store.reviewCard(`plan_${session.fiche.id}`, 3);
    }

    session.partRatings.forEach((r, idx) => {
      const cardId = `oral_${session.fiche.id}_p${idx + 1}`;
      if (r === 'miss' || r === 'mid') {
        missedParts.push(idx);
        window.Store.scheduleForToday(cardId);
      } else if (r === 'ok') {
        window.Store.reviewCard(cardId, 3);
      }
    });

    session.score20 = score20;
    session.missedParts = missedParts;

    window.Store.addJurySession({
      ficheId: session.fiche.id,
      ficheNum: session.fiche.n,
      ficheTitle: session.fiche.title,
      score20,
      durationSec: session.elapsedSec,
      planOk: session.planRating === 'ok',
      missedCount: missedParts.length
    });

    render(container);
    smoothTop();
    if (score20 >= 15) window.FX && window.FX.celebrate();
  }

  function render(container) {
    const history = (window.Store.get().juryHistory || []).slice(0, 8);

    if (!session) {
      container.innerHTML = `
        <div class="jury-page">
          <div class="jury-hero card-enter">
            <div class="jury-badge">Simulation d'examen oral</div>
            <h1>Pioche Jury — ${window.PEDI.length} fiches de pédicurie</h1>
            <p>Comme le jour de l'examen : le jury tire un sujet au sort et tu parles <strong>directement</strong>, <strong>15 min d'oral</strong>. Tu récites d'abord le <strong>plan en 8 parties</strong>, puis chaque partie par cœur. Tous tes oublis sont <strong>automatiquement renvoyés dans ta file FSRS du jour</strong>.</p>
            <div class="jury-draw-actions">
              <button type="button" class="btn primary lg" id="btn-draw-all">${window.Icons.get('dice', 17)} Tirer une fiche au sort (1 à ${window.PEDI.length})</button>
              <button type="button" class="btn secondary lg" id="btn-draw-weak">${window.Icons.get('target', 17)} Piocher mes fiches faibles</button>
            </div>
            <div class="jury-manual-pick">
              <span class="muted-sm">Ou choisir une fiche précise :</span>
              <select id="jury-manual-select" class="select-sm">
                <option value="">Sélectionner une fiche…</option>
                ${window.PEDI.map((f) => `<option value="${esc(f.id)}">#${String(f.n).padStart(2, '0')} ${esc(f.title)}</option>`).join('')}
              </select>
            </div>
          </div>

          ${history.length ? `
            <section class="doc-section" style="margin-top:20px;">
              <h3>Derniers oraux blancs</h3>
              <div class="jury-history-list">
                ${history.map((h) => `
                  <div class="jury-hist-row">
                    <div>
                      <strong>#${String(h.ficheNum).padStart(2, '0')} ${esc(h.ficheTitle)}</strong>
                      <div class="muted-sm">${new Date(h.date).toLocaleDateString('fr-FR')} · ${formatTime(h.durationSec || 0)} · ${h.missedCount || 0} partie(s) renvoyée(s) en FSRS</div>
                    </div>
                    <div class="jury-score-pill ${h.score20 >= 15 ? 'good' : h.score20 >= 10 ? 'mid' : 'low'}">${h.score20} / 20</div>
                  </div>
                `).join('')}
              </div>
            </section>
          ` : ''}
        </div>
      `;

      container.querySelector('#btn-draw-all')?.addEventListener('click', () => drawRandom('all', container));
      container.querySelector('#btn-draw-weak')?.addEventListener('click', () => drawRandom('weak', container));
      container.querySelector('#jury-manual-select')?.addEventListener('change', (e) => {
        if (e.target.value) startFiche(e.target.value, container);
      });
      return;
    }

    const f = session.fiche;

    const topBar = `
      <div class="jury-topbar">
        <div class="jury-drawn-pill">
          <span class="cat-pill cat-${esc(f.cat)}">${esc(f.catName)}</span>
          <strong>Fiche #${String(f.n).padStart(2, '0')} — ${esc(f.title)}</strong>
        </div>
        <div class="jury-timer-box ${session.elapsedSec > EXAM_SEC ? 'over' : ''}">
          <span class="timer-dot ${session.paused ? 'paused' : ''}"></span>
          <span id="jury-timer-val" class="mono">${formatTime(session.elapsedSec)}</span><span class="mono muted-sm">/15:00</span>
          ${session.phase !== 'summary' ? `<button type="button" class="btn-xs ghost" id="btn-jury-pause">${session.paused ? 'Reprendre' : 'Pause'}</button>` : ''}
          <button type="button" class="btn-xs ghost" id="btn-jury-quit">Quitter</button>
        </div>
      </div>
    `;

    if (session.phase === 'plan') {
      container.innerHTML = `
        <div class="jury-page">
          ${topBar}
          <div class="jury-stage-card card-enter">
            <div class="fc-eyebrow">Étape 1 / 2 — Annonce du plan au jury</div>
            <h2>Récite les 8 parties du plan pour : ${esc(f.title)}</h2>
            <p class="muted-sm">Énonce les 8 titres dans l'ordre dans ta tête ou à voix haute, puis vérifie<span class="kbd-hint"> (<kbd>Espace</kbd>)</span>.</p>

            ${session.planRevealed ? `
              <div class="plan-steps-list" style="margin:18px 0;">
                ${f.parts.map((p, i) => `
                  <div class="plan-step-row open">
                    <span class="plan-step-num">${i + 1}</span>
                    <div class="plan-step-content"><strong>${esc(p.title)}</strong> <span class="muted-sm">(${esc(p.q)})</span></div>
                  </div>
                `).join('')}
              </div>
              <div class="jury-rate-prompt">Comment s'est passée l'annonce du plan ?</div>
              <div class="jury-rate-row">
                <button type="button" class="btn danger-soft" data-plan-rate="miss">1 · ✗ Oublié</button>
                <button type="button" class="btn warn-soft" data-plan-rate="mid">2 · ~ Hésitant</button>
                <button type="button" class="btn success-soft" data-plan-rate="ok">3 · ✓ Parfait</button>
              </div>
            ` : `
              <div style="margin-top:24px;">
                <button type="button" class="btn primary lg full-btn" id="btn-reveal-plan">Vérifier le plan (8 parties) <kbd>Espace</kbd></button>
              </div>
            `}
          </div>
        </div>
      `;

      bindTopBar(container);
      container.querySelector('#btn-reveal-plan')?.addEventListener('click', () => {
        session.planRevealed = true;
        window.FX && window.FX.pop();
        render(container);
        smoothToRating(container);
      });
      container.querySelectorAll('[data-plan-rate]').forEach((btn) => {
        btn.addEventListener('click', () => {
          session.planRating = btn.dataset.planRate;
          session.phase = 'parts';
          session.partIdx = 0;
          session.partRevealed = false;
          window.FX && window.FX.pop();
          render(container);
          smoothTop();
        });
      });
      return;
    }

    if (session.phase === 'parts') {
      const idx = session.partIdx;
      const p = f.parts[idx];
      const memo = f.memo && f.memo[idx];
      const illus = window.Deck.getPartIllus(f.id, idx);

      container.innerHTML = `
        <div class="jury-page">
          ${topBar}
          <div class="jury-step-dots">
            ${f.parts.map((_, i) => {
              const r = session.partRatings[i];
              return `<span class="j-dot ${i === idx ? 'current' : (r ? `rated-${r}` : '')}" title="Partie ${i + 1}">${i + 1}</span>`;
            }).join('')}
          </div>

          <div class="jury-stage-card card-enter">
            <div class="fc-eyebrow">Étape 2 / 2 — Exposé par cœur · Partie ${idx + 1} / ${f.parts.length}</div>
            <h2>${idx + 1}. ${esc(p.title)}</h2>
            <p class="muted-sm">${esc(p.q || '')} — Explique cette partie comme devant le jury.</p>

            ${!session.partRevealed ? `
              ${session.partShowHint && illus.length ? `
                <div class="fc-illus-row" style="margin:16px 0;">
                  ${illus.map((src) => `<img src="${esc(src)}" class="fc-illus" alt="Indice visuel"/>`).join('')}
                </div>
              ` : ''}
              <div class="jury-part-actions">
                <button type="button" class="btn primary lg full-btn" id="btn-reveal-part">Voir « Ce que je dis à l'oral » <kbd>Espace</kbd></button>
                ${illus.length ? `<button type="button" class="btn ghost" id="btn-jury-hint">${session.partShowHint ? 'Masquer' : 'Afficher'} l'illustration indice</button>` : ''}
              </div>
            ` : `
              <div class="oral-box" style="margin:16px 0;">
                <div class="oral-box-label">Ce que je dis à l'oral</div>
                <p>${window.Deck.formatBold(p.say)}</p>
                ${memo ? `<div class="memo-pill"><strong>Mémo :</strong> ${esc(memo.k)}</div>` : ''}
              </div>
              ${illus.length ? `
                <div class="fc-illus-row" style="margin:12px 0;">
                  ${illus.map((src) => `<img src="${esc(src)}" class="fc-illus zoomable-img" data-src="${esc(src)}" data-cap="${esc(p.title)}" alt="Illustration"/>`).join('')}
                </div>
              ` : ''}
              <div class="jury-rate-prompt">Auto-évaluation de cette partie (synchronisée avec FSRS) :</div>
              <div class="jury-rate-row">
                <button type="button" class="btn danger-soft" data-part-rate="miss">1 · ✗ Oublié (→ FSRS)</button>
                <button type="button" class="btn warn-soft" data-part-rate="mid">2 · ~ Hésitant</button>
                <button type="button" class="btn success-soft" data-part-rate="ok">3 · ✓ Maîtrisé</button>
              </div>
            `}
          </div>
        </div>
      `;

      bindTopBar(container);
      container.querySelector('#btn-jury-hint')?.addEventListener('click', () => {
        session.partShowHint = !session.partShowHint;
        render(container);
      });
      container.querySelector('#btn-reveal-part')?.addEventListener('click', () => {
        session.partRevealed = true;
        window.FX && window.FX.pop();
        render(container);
        smoothToRating(container);
      });
      container.querySelectorAll('[data-part-rate]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const r = btn.dataset.partRate;
          session.partRatings[idx] = r;
          window.FX && window.FX.rateFeedback(r === 'ok' ? 3 : r === 'mid' ? 2 : 1);
          if (idx + 1 < f.parts.length) {
            session.partIdx++;
            session.partRevealed = false;
            session.partShowHint = false;
            render(container);
            smoothTop();
          } else {
            finishSession(container);
          }
        });
      });
      container.querySelectorAll('.zoomable-img').forEach((img) => {
        img.addEventListener('click', () => window.App.openLightbox(img.dataset.src, img.dataset.cap));
      });
      return;
    }

    const missed = session.missedParts || [];
    container.innerHTML = `
      <div class="jury-page">
        ${topBar}
        <div class="jury-stage-card summary card-enter">
          <div class="summary-score ${session.score20 >= 15 ? 'good' : session.score20 >= 10 ? 'mid' : 'low'}">
            ${session.score20} <span>/ 20</span>
          </div>
          <h2>Oral blanc terminé — ${esc(f.title)}</h2>
          <p class="muted-sm">Durée : ${formatTime(session.elapsedSec)} · ${missed.length
            ? `${missed.length} partie(s) renvoyée(s) en priorité dans ta file FSRS !`
            : `Zéro oubli ! Toutes les parties ont progressé dans ton calendrier FSRS.`}</p>

          <div class="plan-steps-list" style="margin:18px 0;">
            ${f.parts.map((p, i) => {
              const r = session.partRatings[i];
              const badge = r === 'ok' ? '✓ Maîtrisé' : r === 'mid' ? '~ Hésitant (→ FSRS)' : '✗ Oublié (→ FSRS)';
              return `
                <div class="plan-step-row open summary-row rated-${r}">
                  <span class="plan-step-num">${i + 1}</span>
                  <div class="plan-step-content"><strong>${esc(p.title)}</strong></div>
                  <span class="summary-tag rated-${r}">${badge}</span>
                </div>`;
            }).join('')}
          </div>

          <div class="empty-actions">
            ${missed.length ? `<button type="button" class="btn primary" id="btn-drill-missed">${window.Icons.get('zap', 16)} Réviser mes ${missed.length} oublis en Cloze</button>` : ''}
            <button type="button" class="btn secondary" id="btn-draw-next">${window.Icons.get('dice', 16)} Piocher une nouvelle fiche</button>
            <button type="button" class="btn ghost" id="btn-open-fiche-after">Revoir la fiche</button>
          </div>
        </div>
      </div>
    `;

    bindTopBar(container);
    container.querySelector('#btn-drill-missed')?.addEventListener('click', () => {
      const fid = f.id;
      session = null;
      window.App.startQueue({ ficheId: fid, type: 'oral', cram: false });
    });
    container.querySelector('#btn-draw-next')?.addEventListener('click', () => drawRandom('all', container));
    container.querySelector('#btn-open-fiche-after')?.addEventListener('click', () => {
      const fid = f.id;
      session = null;
      window.App.openFiche(fid);
    });
  }

  function bindTopBar(container) {
    container.querySelector('#btn-jury-pause')?.addEventListener('click', () => {
      if (session) session.paused = !session.paused;
      render(container);
    });
    container.querySelector('#btn-jury-quit')?.addEventListener('click', () => {
      stopTimer();
      session = null;
      render(container);
    });
  }

  function handleKeydown(e, container) {
    if (!session || e.target.matches('input, textarea, select')) return;
    if (e.code === 'Space' || e.code === 'Enter') {
      if (session.phase === 'plan' && !session.planRevealed) {
        e.preventDefault();
        container.querySelector('#btn-reveal-plan')?.click();
      } else if (session.phase === 'parts' && !session.partRevealed) {
        e.preventDefault();
        container.querySelector('#btn-reveal-part')?.click();
      }
      return;
    }
    if (['1', '2', '3'].includes(e.key)) {
      const map = { '1': 'miss', '2': 'mid', '3': 'ok' };
      if (session.phase === 'plan' && session.planRevealed) {
        e.preventDefault();
        container.querySelector(`[data-plan-rate="${map[e.key]}"]`)?.click();
      } else if (session.phase === 'parts' && session.partRevealed) {
        e.preventDefault();
        container.querySelector(`[data-part-rate="${map[e.key]}"]`)?.click();
      }
    }
  }

  return { render, startFiche, stopTimer, handleKeydown };
})();
