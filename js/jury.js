/**
 * RemPodo Pioche Jury — Realistic Oral Exam Simulator synced directly to FSRS!
 */
window.Jury = (function () {
  let session = null;
  let timerId = null;

  function esc(s) { return window.Deck.escapeHtml(s); }

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function startFiche(ficheId, container) {
    stopTimer();
    const fiche = window.Deck.getFiche(ficheId);
    if (!fiche) return;
    session = {
      fiche,
      phase: 'plan', // 'plan' | 'parts' | 'summary'
      planRevealed: false,
      planRating: null, // 'ok' | 'mid' | 'miss'
      partIdx: 0,
      partRevealed: false,
      partShowHint: false,
      partRatings: Array(fiche.parts.length).fill(null),
      elapsedSec: 0,
      paused: false,
      synced: false
    };

    timerId = setInterval(() => {
      if (session && !session.paused && session.phase !== 'summary') {
        session.elapsedSec++;
        const el = document.getElementById('jury-timer-val');
        if (el) el.textContent = formatTime(session.elapsedSec);
      }
    }, 1000);

    if (container) render(container);
  }

  function drawRandom(mode, container) {
    const all = window.PEDI || [];
    let pool = all;
    if (mode === 'weak') {
      const cards = window.Deck.getAllCards();
      const scored = all.map((f) => {
        const fc = cards.filter((c) => c.ficheId === f.id);
        return { f, pct: window.Deck.computeStats(fc).masteryPct };
      });
      const weak = scored.filter((x) => x.pct < 65).map((x) => x.f);
      if (weak.length) pool = weak;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    startFiche(chosen.id, container);
  }

  function finishSession(container) {
    stopTimer();
    session.phase = 'summary';

    // Score out of 20: Plan (4 pts) + 8 parts (2 pts each = 16 pts)
    const pts = (r) => (r === 'ok' ? 1 : r === 'mid' ? 0.5 : 0);
    const planPts = pts(session.planRating) * 4;
    const partsPts = session.partRatings.reduce((acc, r) => acc + pts(r) * 2, 0);
    const score20 = Math.round((planPts + partsPts) * 2) / 2;

    const missedParts = [];
    // Sync directly into FSRS!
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
    session.synced = true;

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
  }

  function render(container) {
    const history = (window.Store.get().juryHistory || []).slice(0, 8);

    if (!session) {
      container.innerHTML = `
        <div class="jury-page">
          <div class="jury-hero">
            <div class="jury-badge">Simulation d'examen oral</div>
            <h1>Pioche Jury — 24 Fiches de Pédicurie</h1>
            <p>Comme le jour de l'examen : le jury tire une fiche au sort. Tu récites d'abord le <strong>plan en 8 parties</strong>, puis tu développes chaque partie par cœur. Tous tes oublis sont <strong>automatiquement renvoyés dans ta file FSRS du jour</strong>.</p>
            <div class="jury-draw-actions">
              <button class="btn primary lg" id="btn-draw-all">🎲 Tirer une fiche au sort (1 à 24)</button>
              <button class="btn secondary lg" id="btn-draw-weak">🎯 Piocher parmi mes fiches faibles</button>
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
            <section class="doc-section" style="margin-top:24px;">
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
        <div class="jury-timer-box">
          <span class="timer-dot ${session.paused ? 'paused' : ''}"></span>
          <span id="jury-timer-val" class="mono">${formatTime(session.elapsedSec)}</span>
          ${session.phase !== 'summary' ? `<button class="btn-xs ghost" id="btn-jury-pause">${session.paused ? 'Reprendre' : 'Pause'}</button>` : ''}
          <button class="btn-xs ghost" id="btn-jury-quit">Quitter</button>
        </div>
      </div>
    `;

    if (session.phase === 'plan') {
      container.innerHTML = `
        <div class="jury-page">
          ${topBar}
          <div class="jury-stage-card">
            <div class="fc-eyebrow">Étape 1 / 2 — Annonce du plan au jury</div>
            <h2>Récite les 8 parties du plan pour : ${esc(f.title)}</h2>
            <p class="muted-sm">Énonce les 8 titres dans l'ordre dans ta tête ou à voix haute, puis vérifie.</p>

            ${session.planRevealed ? `
              <div class="plan-steps-list" style="margin:18px 0;">
                ${f.parts.map((p, i) => `
                  <div class="plan-step-row open">
                    <span class="plan-step-num">${i + 1}</span>
                    <div class="plan-step-content">
                      <strong>${esc(p.title)}</strong> <span class="muted-sm">(${esc(p.q)})</span>
                    </div>
                  </div>
                `).join('')}
              </div>
              <div class="jury-rate-prompt">Comment s'est passée l'annonce du plan ?</div>
              <div class="jury-rate-row">
                <button class="btn danger-soft" data-plan-rate="miss">✗ Oublié / dans le désordre</button>
                <button class="btn warn-soft" data-plan-rate="mid">~ Hésitant</button>
                <button class="btn success-soft" data-plan-rate="ok">✓ Plan parfait</button>
              </div>
            ` : `
              <div style="margin-top:24px;">
                <button class="btn primary lg" id="btn-reveal-plan">Vérifier le plan (8 parties)</button>
              </div>
            `}
          </div>
        </div>
      `;

      bindTopBar(container);
      container.querySelector('#btn-reveal-plan')?.addEventListener('click', () => {
        session.planRevealed = true;
        render(container);
      });
      container.querySelectorAll('[data-plan-rate]').forEach((btn) => {
        btn.addEventListener('click', () => {
          session.planRating = btn.dataset.planRate;
          session.phase = 'parts';
          session.partIdx = 0;
          session.partRevealed = false;
          render(container);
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
              const cls = i === idx ? 'current' : (r ? `rated-${r}` : '');
              return `<span class="j-dot ${cls}" title="Partie ${i + 1}">${i + 1}</span>`;
            }).join('')}
          </div>

          <div class="jury-stage-card">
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
                <button class="btn primary lg" id="btn-reveal-part">Voir « Ce que je dis à l'oral »</button>
                ${illus.length ? `<button class="btn ghost" id="btn-jury-hint">${session.partShowHint ? 'Masquer' : 'Afficher'} l'illustration indice</button>` : ''}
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
                <button class="btn danger-soft" data-part-rate="miss">✗ Oublié (→ FSRS prioritaire)</button>
                <button class="btn warn-soft" data-part-rate="mid">~ Hésitant (→ à revoir)</button>
                <button class="btn success-soft" data-part-rate="ok">✓ Maîtrisé</button>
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
        render(container);
      });
      container.querySelectorAll('[data-part-rate]').forEach((btn) => {
        btn.addEventListener('click', () => {
          session.partRatings[idx] = btn.dataset.partRate;
          if (idx + 1 < f.parts.length) {
            session.partIdx++;
            session.partRevealed = false;
            session.partShowHint = false;
            render(container);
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

    // Summary phase
    const missed = session.missedParts || [];
    container.innerHTML = `
      <div class="jury-page">
        ${topBar}
        <div class="jury-stage-card summary">
          <div class="summary-score ${session.score20 >= 15 ? 'good' : session.score20 >= 10 ? 'mid' : 'low'}">
            ${session.score20} <span>/ 20</span>
          </div>
          <h2>Oral blanc terminé — ${esc(f.title)}</h2>
          <p class="muted-sm">Durée : ${formatTime(session.elapsedSec)} · ${missed.length
            ? `${missed.length} partie(s) marquée(s) « Oublié / Hésitant » ont été reprogrammées en priorité dans ta file FSRS !`
            : `Zéro oubli ! Toutes les parties de cette fiche ont progressé dans ton calendrier FSRS.`}</p>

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
            ${missed.length ? `<button class="btn primary" id="btn-drill-missed">Réviser mes ${missed.length} oublis en Cloze maintenant</button>` : ''}
            <button class="btn secondary" id="btn-draw-next">🎲 Piocher une nouvelle fiche</button>
            <button class="btn ghost" id="btn-open-fiche-after">Revoir la fiche complète</button>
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

  return { render, startFiche, stopTimer };
})();
