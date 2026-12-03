/**
 * RemPodo Outliner — RemNote-style document with sticky 8-part jump bar, active-recall mask mode & smooth auto-scroll
 */
window.Outliner = (function () {
  let maskOralMode = false;
  let revealedInline = new Set();

  function esc(s) { return window.Deck.escapeHtml(s); }

  const SHORT_PARTS = ['1. Intro', '2. Étio', '3. Physio', '4. Clinique', '5. Diag', '6. TTT', '7. Prono', '8. Prév'];

  function cardStatusClass(cardId) {
    const st = window.Store.getCardState(cardId);
    if (st.state === 'new') return 'new';
    if (window.FSRS.isDue(st)) return 'due';
    if (window.FSRS.isMastered(st)) return 'mastered';
    return 'learning';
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
          return `<li class="rem-item rem-flashcard-line"><span class="rem-bullet card"></span><div class="rem-content"><span class="rem-front">${esc(b.term)}</span><span class="rem-arrow" title="Notion structurée">→</span><span class="rem-back">${esc(b.d)}</span></div></li>`;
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

    const ficheIndex = window.PEDI.findIndex((x) => x.id === fiche.id);
    const prevFiche = ficheIndex > 0 ? window.PEDI[ficheIndex - 1] : null;
    const nextFiche = ficheIndex < window.PEDI.length - 1 ? window.PEDI[ficheIndex + 1] : null;

    const jumpStrip = `
      <div class="sticky-jump-bar">
        ${fiche.parts.map((p, idx) => {
          const stCls = cardStatusClass(`oral_${fiche.id}_p${idx + 1}`);
          return `
            <button type="button" class="jump-pill" data-jump-part="${idx}" title="${esc(p.title)}" style="--pc:${window.Learn.color(idx)}">
              <span class="status-dot ${stCls}"></span>
              <span>${SHORT_PARTS[idx] || (idx + 1)}</span>
            </button>`;
        }).join('')}
        <button type="button" class="jump-pill mode-mask-pill ${maskOralMode ? 'active' : ''}" id="btn-toggle-mask-oral" title="Cacher les mots-clés directement dans la fiche">
          ${maskOralMode ? `${window.Icons.get('eye', 14)} Tout afficher` : `${window.Icons.get('eyeOff', 14)} Cache-Oral`}
        </button>
      </div>
    `;

    const partsHtml = fiche.parts.map((p, idx) => {
      const nodeId = `fiche_${fiche.id}_p${idx}`;
      const isCollapsed = !!collapsed[nodeId];
      const partIllus = window.Deck.getPartIllus(fiche.id, idx);
      const oralCardId = `oral_${fiche.id}_p${idx + 1}`;
      const memoItem = fiche.memo && fiche.memo[idx];
      const partCustomRems = customRems.filter((r) => r.partIdx === idx);
      const stCls = cardStatusClass(oralCardId);

      const oralContent = (() => {
        if (!p.say) return '';
        if (!maskOralMode) return `<p>${window.Deck.formatBold(p.say)}</p>`;
        const key = `${fiche.id}_${idx}`;
        const isRev = revealedInline.has(key);
        const oralCard = allCards.find((c) => c.id === oralCardId);
        return `
          <div class="inline-cloze-wrap" data-reveal-inline="${key}">
            ${window.Deck.renderProgressiveCloze(p.say, oralCard ? oralCard.keyTerms : [], 1, isRev)}
            ${!isRev ? `<div class="muted-sm" style="margin-top:6px;">Touche ce bloc pour révéler tout le paragraphe</div>` : ''}
          </div>
        `;
      })();

      const illusStrip = partIllus.length
        ? `<div class="part-illus-row">${partIllus.map((src) => `
            <div class="illus-thumb-wrap">
              <img src="${esc(src)}" alt="Illustration partie ${idx + 1}" loading="lazy" class="zoomable-img" data-src="${esc(src)}" data-cap="${esc(fiche.title + ' — ' + p.title)}"/>
              <button type="button" class="illus-occ-btn" data-occ-src="${esc(src)}" data-occ-title="${esc(fiche.title + ' · ' + p.title)}" data-occ-fiche="${esc(fiche.id)}">Masquer</button>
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
            <button type="button" class="icon-btn-xs danger del-rem-btn" data-fiche="${esc(fiche.id)}" data-rem="${esc(r.id)}" title="Supprimer">✕</button>
          </li>`;
      }).join('');

      return `
        <div class="rem-node ${isCollapsed ? 'collapsed' : ''}" id="part-node-${idx}" data-node-id="${nodeId}" style="--pc:${window.Learn.color(idx)}">
          <div class="rem-node-header">
            <button type="button" class="collapse-btn" data-toggle-node="${nodeId}" aria-label="Plier / déplier">${isCollapsed ? window.Icons.get('chevronRight', 15) : window.Icons.get('chevronDown', 15)}</button>
            <span class="part-num" style="--pc:${window.Learn.color(idx)}">${idx + 1}</span>
            <div class="part-head-text" data-toggle-node="${nodeId}">
              <span class="part-title">${esc(p.title)}</span>
              <span class="part-q">${esc(p.q || '')}</span>
            </div>
            <div class="part-head-actions">
              <span class="status-dot ${stCls}"></span>
              <button type="button" class="btn-xs ghost practice-part-btn" data-part-idx="${idx}" title="Apprendre cette partie par cœur">Apprendre</button>
            </div>
          </div>

          <div class="rem-node-body">
            ${p.say ? `
              <div class="oral-box">
                <div class="oral-box-label">Ce que je dis à l'oral</div>
                ${oralContent}
                ${memoItem ? `<div class="memo-pill"><strong>Mémo :</strong> ${esc(memoItem.k)}</div>` : ''}
              </div>
            ` : ''}

            ${illusStrip}

            <ul class="rem-tree">
              ${renderBlocksAsRems(p.blocks)}
              ${customListHtml}
            </ul>

            <form class="add-rem-form" data-fiche="${esc(fiche.id)}" data-part="${idx}">
              <input type="text" class="add-rem-input" placeholder="+ Note ou carte RemNote : Terme >> Définition · {{mot caché}}…" />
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
          <span class="muted-sm">Touche « Occlusion » pour créer des caches façon RemNote Pro</span>
        </div>
        <div class="photo-grid">
          ${fiche.photos.map((ph) => `
            <figure class="photo-card">
              <img src="${esc(ph.src)}" alt="${esc(ph.cap)}" loading="lazy" class="zoomable-img" data-src="${esc(ph.src)}" data-cap="${esc(ph.cap)}"/>
              <figcaption>
                <div class="photo-cap">${esc(ph.cap)}</div>
                <div class="photo-actions">
                  <span class="photo-cr">${esc(ph.cr || '')}</span>
                  <button type="button" class="btn-xs subtle" data-occ-src="${esc(ph.src)}" data-occ-title="${esc(ph.cap)}" data-occ-fiche="${esc(fiche.id)}">Occlusion</button>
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
        <button type="button" class="back-link" id="btn-back-fiche">${window.Icons.get('arrowLeft', 17)} Fiche ${fiche.n}</button>
        <div class="doc-header cat-accent-${esc(fiche.cat)}">
          ${cover ? `<img class="doc-cover zoomable-img" src="${esc(cover)}" alt="${esc(fiche.title)}" data-src="${esc(cover)}" data-cap="${esc(fiche.title)}"/>` : ''}
          <div class="doc-header-info">
            <div class="doc-meta-row">
              <span class="cat-pill cat-${esc(fiche.cat)}">${esc(fiche.catName)}</span>
              <span class="num-pill">Fiche #${String(fiche.n).padStart(2, '0')} / ${window.PEDI.length}</span>

            </div>
            <h1 class="doc-title">${esc(fiche.title)}</h1>
            <div class="doc-mastery-row">
              ${window.Learn.partBar(fiche.id)}
              <span class="mastery-label">${window.Learn.ficheProgress(fiche.id).known}/${fiche.parts.length} parties sues</span>
            </div>
            <div class="doc-cta-row">
              <button type="button" class="btn primary" id="btn-review-fiche">${window.Icons.get('heart', 15)} Apprendre par cœur</button>
              <button type="button" class="btn secondary" id="btn-jury-fiche">${window.Icons.get('dice', 15)} Oral blanc</button>
              <button type="button" class="btn ghost" id="btn-expand-all">Déplier</button>
              <button type="button" class="btn ghost" id="btn-collapse-all">Plier</button>
            </div>
          </div>
        </div>

        ${jumpStrip}

        <div class="rem-outline-list">
          ${partsHtml}
        </div>

        ${photosHtml}
        ${quizHtml}
        ${livretHtml}

        <div class="fiche-pager">
          ${prevFiche ? `<button type="button" class="btn ghost" id="btn-prev-fiche">← #${String(prevFiche.n).padStart(2, '0')} ${esc(prevFiche.title)}</button>` : '<span></span>'}
          ${nextFiche ? `<button type="button" class="btn ghost" id="btn-next-fiche">#${String(nextFiche.n).padStart(2, '0')} ${esc(nextFiche.title)} →</button>` : '<span></span>'}
        </div>
      </div>
    `;

    // Bind sticky jump bar (auto-expand + smooth scroll!)
    container.querySelectorAll('[data-jump-part]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.jumpPart);
        const nodeId = `fiche_${fiche.id}_p${idx}`;
        window.Store.expandNode(nodeId);
        const node = document.getElementById(`part-node-${idx}`);
        if (node) {
          node.classList.remove('collapsed');
          const cBtn = node.querySelector('.collapse-btn');
          if (cBtn) cBtn.innerHTML = window.Icons.get('chevronDown', 15);
          node.scrollIntoView({ behavior: 'smooth', block: 'start' });
          node.classList.add('flash-highlight');
          setTimeout(() => node.classList.remove('flash-highlight'), 700);
        }
        window.FX && window.FX.pop();
      });
    });

    container.querySelector('#btn-toggle-mask-oral')?.addEventListener('click', () => {
      maskOralMode = !maskOralMode;
      revealedInline = new Set();
      window.FX && window.FX.pop();
      render(container, fiche.id);
    });

    container.querySelectorAll('[data-reveal-inline]').forEach((wrap) => {
      wrap.addEventListener('click', () => {
        revealedInline.add(wrap.dataset.revealInline);
        window.FX && window.FX.pop();
        render(container, fiche.id);
      });
    });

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
      window.Learn.startFiche(fiche.id, 'read');
    });
    container.querySelector('#btn-back-fiche')?.addEventListener('click', () => window.App.openFiche(fiche.id));

    container.querySelector('#btn-jury-fiche')?.addEventListener('click', () => {
      window.App.startJuryOnFiche(fiche.id);
    });

    container.querySelectorAll('.practice-part-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.Learn.startPart(fiche.id, Number(btn.dataset.partIdx), 'read');
      });
    });

    container.querySelectorAll('.add-rem-form').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = form.querySelector('.add-rem-input');
        const val = input.value.trim();
        if (!val) return;
        window.Store.addCustomRem(form.dataset.fiche, Number(form.dataset.part), val);
        window.FX && window.FX.pop();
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
      img.addEventListener('click', () => window.App.openLightbox(img.dataset.src, img.dataset.cap));
    });

    container.querySelector('#btn-prev-fiche')?.addEventListener('click', () => prevFiche && window.App.openRead(prevFiche.id));
    container.querySelector('#btn-next-fiche')?.addEventListener('click', () => nextFiche && window.App.openRead(nextFiche.id));
  }

  return { render };
})();
