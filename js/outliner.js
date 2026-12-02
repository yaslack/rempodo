/**
 * RemPodo Outliner — RemNote-style hierarchical document & inline card editor
 */
window.Outliner = (function () {
  function esc(s) { return window.Deck.escapeHtml(s); }

  function renderCardStatusDot(cardId) {
    const st = window.Store.getCardState(cardId);
    if (st.state === 'new') return `<span class="status-dot new" title="Nouvelle carte"></span>`;
    if (window.FSRS.isDue(st)) return `<span class="status-dot due" title="À réviser maintenant"></span>`;
    if (window.FSRS.isMastered(st)) return `<span class="status-dot mastered" title="Maîtrisée (stabilité ${Math.round(st.stability)} j)"></span>`;
    return `<span class="status-dot learning" title="En cours d'apprentissage"></span>`;
  }

  function renderBlocksAsRems(blocks) {
    if (!blocks || !blocks.length) return '';
    return blocks.map((b) => {
      if (b.t === 'h') {
        return `<li class="rem-item rem-subhead"><span class="rem-bullet"></span><div class="rem-content"><strong>${esc(b.text)}</strong></div></li>`;
      }
      if (b.t === 'badge') {
        return `<li class="rem-item"><span class="rem-bullet accent"></span><div class="rem-content"><span class="rem-badge">${esc(b.text)}</span></div></li>`;
      }
      if (b.t === 'txt') {
        return `<li class="rem-item"><span class="rem-bullet"></span><div class="rem-content">${esc(b.text)}</div></li>`;
      }
      if (b.t === 'li') {
        if (b.d) {
          return `<li class="rem-item rem-flashcard-line"><span class="rem-bullet card"></span><div class="rem-content"><span class="rem-front">${esc(b.term)}</span><span class="rem-arrow" title="Carte FSRS générée automatiquement">→</span><span class="rem-back">${esc(b.d)}</span></div></li>`;
        }
        return `<li class="rem-item"><span class="rem-bullet"></span><div class="rem-content"><strong>${esc(b.term)}</strong></div></li>`;
      }
      if (b.t === 'chips') {
        const chips = (b.items || []).map((it) => `<span class="chip">${esc(it)}</span>`).join('');
        return `<li class="rem-item"><span class="rem-bullet"></span><div class="rem-content chip-row">${chips}</div></li>`;
      }
      if (b.t === 'card') {
        const subItems = (b.items || []).map((it) => {
          const txt = typeof it === 'string' ? it : (it.text || it.term || (it.items ? it.items.join(' · ') : ''));
          return txt ? `<li class="rem-item"><span class="rem-bullet sm"></span><div class="rem-content">${esc(txt)}</div></li>` : '';
        }).join('');
        return `
          <li class="rem-item">
            <span class="rem-bullet card"></span>
            <div class="rem-content">
              <div class="rem-card-title">${esc(b.title)}</div>
              ${subItems ? `<ul class="rem-tree nested">${subItems}</ul>` : ''}
            </div>
          </li>`;
      }
      return '';
    }).join('');
  }

  function highlightRemSyntax(txt) {
    let html = esc(txt);
    html = html.replace(/\{\{([^}]+)\}\}/g, '<span class="syntax-cloze">{{$1}}</span>');
    html = html.replace(/&lt;&gt;/g, '<span class="syntax-arrow">&lt;&gt;</span>');
    html = html.replace(/&gt;&gt;/g, '<span class="syntax-arrow">&gt;&gt;</span>');
    html = html.replace(/&lt;&lt;/g, '<span class="syntax-arrow">&lt;&lt;</span>');
    return html;
  }

  function render(container, ficheId) {
    const fiche = window.Deck.getFiche(ficheId) || window.PEDI[0];
    const allCards = window.Deck.getAllCards().filter((c) => c.ficheId === fiche.id);
    const stats = window.Deck.computeStats(allCards);
    const cover = window.Deck.getCoverIllus(fiche.id);
    const storeData = window.Store.get();
    const collapsed = storeData.collapsedNodes || {};
    const customRems = (storeData.customRems && storeData.customRems[fiche.id]) || [];

    const partsHtml = fiche.parts.map((p, idx) => {
      const nodeId = `fiche_${fiche.id}_p${idx}`;
      const isCollapsed = !!collapsed[nodeId];
      const partIllus = window.Deck.getPartIllus(fiche.id, idx);
      const oralCardId = `oral_${fiche.id}_p${idx + 1}`;
      const memoItem = fiche.memo && fiche.memo[idx];
      const partCustomRems = customRems.filter((r) => r.partIdx === idx);

      const illusStrip = partIllus.length
        ? `<div class="part-illus-row">${partIllus.map((src) => `
            <div class="illus-thumb-wrap">
              <img src="${esc(src)}" alt="Illustration partie ${idx + 1}" loading="lazy" class="zoomable-img" data-src="${esc(src)}" data-cap="${esc(fiche.title + ' — ' + p.title)}"/>
              <button class="illus-occ-btn" data-occ-src="${esc(src)}" data-occ-title="${esc(fiche.title + ' · ' + p.title)}" data-occ-fiche="${esc(fiche.id)}" title="Créer une occlusion d'image sur cette illustration">Masquer</button>
            </div>`).join('')}</div>`
        : '';

      const customListHtml = partCustomRems.map((r) => {
        const spawned = window.Deck.parseCustomRemCards(fiche, r).length;
        return `
          <li class="rem-item user-rem-item" data-rem-id="${esc(r.id)}">
            <span class="rem-bullet user"></span>
            <div class="rem-content user-rem-body">
              <span>${highlightRemSyntax(r.text)}</span>
              ${spawned ? `<span class="mini-badge">${spawned} carte${spawned > 1 ? 's' : ''} FSRS</span>` : ''}
            </div>
            <button class="icon-btn-xs danger del-rem-btn" data-fiche="${esc(fiche.id)}" data-rem="${esc(r.id)}" title="Supprimer">✕</button>
          </li>`;
      }).join('');

      return `
        <div class="rem-node ${isCollapsed ? 'collapsed' : ''}" data-node-id="${nodeId}">
          <div class="rem-node-header">
            <button class="collapse-btn" data-toggle-node="${nodeId}" aria-label="Plier / déplier">${isCollapsed ? '▸' : '▾'}</button>
            <span class="part-num">${idx + 1}</span>
            <div class="part-head-text" data-toggle-node="${nodeId}">
              <span class="part-title">${esc(p.title)}</span>
              <span class="part-q">${esc(p.q || '')}</span>
            </div>
            <div class="part-head-actions">
              ${renderCardStatusDot(oralCardId)}
              <button class="btn-xs ghost practice-part-btn" data-card-id="${esc(oralCardId)}" title="Réviser cette partie en Cloze oral">Réviser</button>
            </div>
          </div>

          <div class="rem-node-body">
            ${p.say ? `
              <div class="oral-box">
                <div class="oral-box-label">Ce que je dis à l'oral</div>
                <p>${window.Deck.formatBold(p.say)}</p>
                ${memoItem ? `<div class="memo-pill"><strong>Mémo :</strong> ${esc(memoItem.k)}</div>` : ''}
              </div>
            ` : ''}

            ${illusStrip}

            <ul class="rem-tree">
              ${renderBlocksAsRems(p.blocks)}
              ${customListHtml}
            </ul>

            <form class="add-rem-form" data-fiche="${esc(fiche.id)}" data-part="${idx}">
              <input type="text" class="add-rem-input" placeholder="+ Ajouter une note ou carte RemNote (ex: Terme >> Définition ou {{mot caché}})..." />
              <button type="submit" class="btn-xs primary">Ajouter</button>
            </form>
          </div>
        </div>
      `;
    }).join('');

    const photosHtml = (fiche.photos || []).length ? `
      <section class="doc-section">
        <div class="doc-section-head">
          <h3>Photos cliniques (${fiche.photos.length})</h3>
          <span class="muted-sm">Clique sur « Masquer » pour créer des cartes d'occlusion d'images façon RemNote Pro</span>
        </div>
        <div class="photo-grid">
          ${fiche.photos.map((ph) => `
            <figure class="photo-card">
              <img src="${esc(ph.src)}" alt="${esc(ph.cap)}" loading="lazy" class="zoomable-img" data-src="${esc(ph.src)}" data-cap="${esc(ph.cap)}"/>
              <figcaption>
                <div class="photo-cap">${esc(ph.cap)}</div>
                <div class="photo-actions">
                  <span class="photo-cr">${esc(ph.cr || '')}</span>
                  <button class="btn-xs subtle" data-occ-src="${esc(ph.src)}" data-occ-title="${esc(ph.cap)}" data-occ-fiche="${esc(fiche.id)}">Occlusion d'image</button>
                </div>
              </figcaption>
            </figure>
          `).join('')}
        </div>
      </section>
    ` : '';

    const quizHtml = (fiche.quiz || []).length ? `
      <section class="doc-section">
        <div class="doc-section-head">
          <h3>Questions pièges de Jury (${fiche.quiz.length})</h3>
        </div>
        <ul class="rem-tree">
          ${fiche.quiz.map((q) => `
            <li class="rem-item rem-flashcard-line">
              <span class="rem-bullet card"></span>
              <div class="rem-content">
                <span class="rem-front">${esc(q.q)}</span>
                <span class="rem-arrow">→</span>
                <span class="rem-back">${esc(q.a)}</span>
              </div>
            </li>
          `).join('')}
        </ul>
      </section>
    ` : '';

    const livretHtml = fiche.livret ? `
      <section class="doc-section">
        <details class="livret-details">
          <summary>Contenu complet du livret de référence</summary>
          <div class="livret-body">${fiche.livret}</div>
        </details>
      </section>
    ` : '';

    container.innerHTML = `
      <div class="outliner-page">
        <div class="doc-header">
          ${cover ? `<img class="doc-cover zoomable-img" src="${esc(cover)}" alt="${esc(fiche.title)}" data-src="${esc(cover)}" data-cap="${esc(fiche.title)}"/>` : ''}
          <div class="doc-header-info">
            <div class="doc-meta-row">
              <span class="cat-pill cat-${esc(fiche.cat)}">${esc(fiche.catName)}</span>
              <span class="num-pill">Fiche ${String(fiche.n).padStart(2, '0')} / 24</span>
              <span class="plan-pill">Plan officiel · 8 parties</span>
            </div>
            <h1 class="doc-title">${esc(fiche.title)}</h1>
            <div class="doc-mastery-row">
              <div class="progress-bar lg"><div class="progress-fill" style="width:${stats.masteryPct}%"></div></div>
              <span class="mastery-label">${stats.masteryPct}% maîtrisé · ${stats.due} à revoir · ${stats.total} cartes</span>
            </div>
            <div class="doc-cta-row">
              <button class="btn primary" id="btn-review-fiche" data-fiche="${esc(fiche.id)}">Réviser cette fiche (${stats.due || stats.total})</button>
              <button class="btn secondary" id="btn-jury-fiche" data-fiche="${esc(fiche.id)}">Simulation Oral sur cette fiche</button>
              <button class="btn ghost" id="btn-expand-all">Tout déplier</button>
              <button class="btn ghost" id="btn-collapse-all">Tout plier</button>
            </div>
          </div>
        </div>

        <div class="syntax-tip-bar">
          <span><strong>Astuce RemNote :</strong> ajoute tes propres notes sous n'importe quelle partie : <code>Question >> Réponse</code> · <code>Terme &lt;&gt; Définition</code> · <code>{{mot à cacher}}</code> → ajoutées direct à ta file FSRS.</span>
        </div>

        <div class="rem-outline-list">
          ${partsHtml}
        </div>

        ${photosHtml}
        ${quizHtml}
        ${livretHtml}
      </div>
    `;

    // Bind events
    container.querySelectorAll('[data-toggle-node]').forEach((el) => {
      el.addEventListener('click', () => {
        window.Store.toggleCollapsed(el.dataset.toggleNode);
        render(container, fiche.id);
      });
    });

    container.querySelector('#btn-expand-all')?.addEventListener('click', () => {
      const d = window.Store.get();
      fiche.parts.forEach((_, idx) => delete d.collapsedNodes[`fiche_${fiche.id}_p${idx}`]);
      window.Store.updateSettings({});
      render(container, fiche.id);
    });

    container.querySelector('#btn-collapse-all')?.addEventListener('click', () => {
      const d = window.Store.get();
      fiche.parts.forEach((_, idx) => { d.collapsedNodes[`fiche_${fiche.id}_p${idx}`] = true; });
      window.Store.updateSettings({});
      render(container, fiche.id);
    });

    container.querySelector('#btn-review-fiche')?.addEventListener('click', () => {
      window.App.startQueue({ ficheId: fiche.id, type: 'all', cram: stats.due === 0 && stats.newCount === 0 });
    });

    container.querySelector('#btn-jury-fiche')?.addEventListener('click', () => {
      window.App.startJuryOnFiche(fiche.id);
    });

    container.querySelectorAll('.practice-part-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.App.startQueue({ ficheId: fiche.id, focusCardId: btn.dataset.cardId, type: 'oral', cram: true });
      });
    });

    container.querySelectorAll('.add-rem-form').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = form.querySelector('.add-rem-input');
        const val = input.value.trim();
        if (!val) return;
        window.Store.addCustomRem(form.dataset.fiche, Number(form.dataset.part), val);
        render(container, fiche.id);
      });
    });

    container.querySelectorAll('.del-rem-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.Store.deleteCustomRem(btn.dataset.fiche, btn.dataset.rem);
        render(container, fiche.id);
      });
    });

    container.querySelectorAll('[data-occ-src]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.App.openOcclusionWithImage({
          ficheId: btn.dataset.occFiche,
          imageSrc: btn.dataset.occSrc,
          title: btn.dataset.occTitle
        });
      });
    });

    container.querySelectorAll('.zoomable-img').forEach((img) => {
      img.addEventListener('click', () => {
        window.App.openLightbox(img.dataset.src, img.dataset.cap);
      });
    });
  }

  return { render };
})();
