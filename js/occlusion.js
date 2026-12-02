/**
 * RemPodo Image Occlusion Editor — Free RemNote Pro feature!
 * Draw occlusion boxes on any of the 475 pedicurie photos/illustrations or upload your own image.
 */
window.Occlusion = (function () {
  let editor = {
    id: null,
    ficheId: 'verrues',
    title: '',
    imageSrc: '',
    mode: 'hide-all', // 'hide-all' | 'hide-one'
    boxes: [],
    selectedBoxId: null,
    pickerFicheId: 'verrues'
  };

  function esc(s) { return window.Deck.escapeHtml(s); }

  function loadImage({ ficheId, imageSrc, title, existingId }) {
    if (existingId) {
      const found = (window.Store.get().occlusions || []).find((o) => o.id === existingId);
      if (found) {
        editor = {
          ...structuredClone(found),
          selectedBoxId: null,
          pickerFicheId: found.ficheId || 'verrues'
        };
        return;
      }
    }
    editor = {
      id: 'occ_' + Date.now(),
      ficheId: ficheId || 'verrues',
      title: title || 'Nouvelle occlusion',
      imageSrc: imageSrc || '',
      mode: 'hide-all',
      boxes: [],
      selectedBoxId: null,
      pickerFicheId: ficheId || 'verrues'
    };
  }

  function render(container) {
    const saved = window.Store.get().occlusions || [];
    const pickFiche = window.Deck.getFiche(editor.pickerFicheId) || window.PEDI[0];
    const fichePhotos = (pickFiche.photos || []).map((p) => ({ src: p.src, label: p.cap }));
    const ficheIllus = window.Deck.getFicheIllus(pickFiche.id).map((src) => ({
      src,
      label: `${pickFiche.title} · ${src.split('/').pop().replace('.webp', '')}`
    }));

    const hasImage = !!editor.imageSrc;

    container.innerHTML = `
      <div class="occlusion-page">
        <div class="section-header">
          <div>
            <h1>Occlusion d'images <span class="pro-tag">RemNote Pro gratuit</span></h1>
            <p class="muted-sm">Dessine des rectangles sur n'importe quelle photo clinique, illustration ou schéma personnel. Chaque zone devient automatiquement une carte FSRS.</p>
          </div>
          ${saved.length ? `<button class="btn primary" id="btn-review-all-occ">Réviser mes occlusions (${saved.reduce((s, o) => s + o.boxes.length, 0)} cartes)</button>` : ''}
        </div>

        <div class="occ-workspace">
          <div class="occ-editor-card">
            ${hasImage ? `
              <div class="occ-controls-top">
                <input type="text" id="occ-title-input" class="input-sm" value="${esc(editor.title)}" placeholder="Titre de la planche..." />
                <select id="occ-mode-select" class="select-sm">
                  <option value="hide-all" ${editor.mode === 'hide-all' ? 'selected' : ''}>Tout cacher, tester 1</option>
                  <option value="hide-one" ${editor.mode === 'hide-one' ? 'selected' : ''}>Cacher 1, tester 1</option>
                </select>
                <button class="btn-xs ghost" id="occ-change-img">Changer d'image</button>
              </div>

              <div class="occ-hint-bar">Clique et glisse sur l'image pour dessiner un cache. Clique sur un cache pour le nommer ou le supprimer.</div>

              <div class="occ-canvas-outer">
                <div class="occ-stage" id="occ-stage">
                  <img src="${esc(editor.imageSrc)}" alt="${esc(editor.title)}" draggable="false" />
                  ${editor.boxes.map((b, i) => `
                    <div class="occ-box editor-box ${editor.selectedBoxId === b.id ? 'selected' : ''}"
                         data-box-id="${esc(b.id)}"
                         style="left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%;">
                      <span class="occ-box-idx">${i + 1}</span>
                      ${b.label ? `<span class="occ-box-lbl">${esc(b.label)}</span>` : ''}
                    </div>
                  `).join('')}
                  <div class="occ-draw-preview" id="occ-draw-preview" style="display:none;"></div>
                </div>
              </div>

              <div class="occ-boxes-list">
                ${editor.boxes.length ? editor.boxes.map((b, i) => `
                  <div class="occ-box-row ${editor.selectedBoxId === b.id ? 'selected' : ''}">
                    <span class="occ-box-num">#${i + 1}</span>
                    <input type="text" class="input-xs occ-label-input" data-box-id="${esc(b.id)}" value="${esc(b.label || '')}" placeholder="Légende / réponse (optionnel)..." />
                    <button class="icon-btn-xs danger occ-del-box" data-box-id="${esc(b.id)}" title="Supprimer cette zone">✕</button>
                  </div>
                `).join('') : `<div class="muted-sm" style="padding:8px 0;">Aucune zone dessinée pour l'instant — glisse sur l'image ci-dessus !</div>`}
              </div>

              <div class="occ-save-bar">
                <button class="btn primary" id="occ-save-btn" ${editor.boxes.length === 0 ? 'disabled' : ''}>Enregistrer (${editor.boxes.length} carte${editor.boxes.length > 1 ? 's' : ''} FSRS)</button>
                <button class="btn ghost" id="occ-clear-btn">Tout effacer</button>
              </div>
            ` : `
              <div class="occ-picker">
                <div class="occ-picker-head">
                  <h3>1. Choisis une image de tes 24 fiches ou importe une photo</h3>
                  <label class="btn secondary file-label">
                    Importer une image (PC / mobile)
                    <input type="file" id="occ-file-upload" accept="image/*" hidden />
                  </label>
                </div>

                <div class="occ-picker-filter">
                  <label for="occ-fiche-select">Fiche :</label>
                  <select id="occ-fiche-select" class="select-sm">
                    ${window.PEDI.map((f) => `<option value="${esc(f.id)}" ${f.id === pickFiche.id ? 'selected' : ''}>#${String(f.n).padStart(2, '0')} ${esc(f.title)}</option>`).join('')}
                  </select>
                </div>

                ${fichePhotos.length ? `
                  <h4 class="picker-sub">Photos cliniques (${fichePhotos.length})</h4>
                  <div class="picker-grid">
                    ${fichePhotos.map((it) => `
                      <button class="picker-tile" data-pick-src="${esc(it.src)}" data-pick-title="${esc(it.label)}" data-pick-fiche="${esc(pickFiche.id)}">
                        <img src="${esc(it.src)}" alt="${esc(it.label)}" loading="lazy" />
                        <span>${esc(it.label)}</span>
                      </button>
                    `).join('')}
                  </div>
                ` : ''}

                <h4 class="picker-sub">Illustrations de la fiche (${ficheIllus.length})</h4>
                <div class="picker-grid">
                  ${ficheIllus.map((it) => `
                    <button class="picker-tile" data-pick-src="${esc(it.src)}" data-pick-title="${esc(it.label)}" data-pick-fiche="${esc(pickFiche.id)}">
                      <img src="${esc(it.src)}" alt="${esc(it.label)}" loading="lazy" />
                      <span>${esc(it.label)}</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            `}
          </div>

          <aside class="occ-saved-col">
            <h3>Mes planches d'occlusion (${saved.length})</h3>
            ${saved.length ? saved.map((o) => `
              <div class="saved-occ-item">
                <img src="${esc(o.imageSrc)}" alt="${esc(o.title)}" />
                <div class="saved-occ-info">
                  <div class="saved-occ-title">${esc(o.title)}</div>
                  <div class="muted-sm">${o.boxes.length} zone${o.boxes.length > 1 ? 's' : ''} · ${o.mode === 'hide-all' ? 'Tout cacher' : 'Cacher 1'}</div>
                  <div class="saved-occ-actions">
                    <button class="btn-xs primary occ-edit-saved" data-id="${esc(o.id)}">Modifier</button>
                    <button class="btn-xs danger-ghost occ-del-saved" data-id="${esc(o.id)}">Supprimer</button>
                  </div>
                </div>
              </div>
            `).join('') : `<p class="muted-sm">Aucune planche enregistrée. Choisis une photo ou illustration à gauche pour créer ta première occlusion !</p>`}
          </aside>
        </div>
      </div>
    `;

    // Bind saved list actions
    container.querySelector('#btn-review-all-occ')?.addEventListener('click', () => {
      window.App.startQueue({ type: 'occlusion', cram: true });
    });

    container.querySelectorAll('.occ-edit-saved').forEach((btn) => {
      btn.addEventListener('click', () => {
        loadImage({ existingId: btn.dataset.id });
        render(container);
      });
    });

    container.querySelectorAll('.occ-del-saved').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.Store.deleteOcclusion(btn.dataset.id);
        render(container);
      });
    });

    if (!hasImage) {
      container.querySelector('#occ-fiche-select')?.addEventListener('change', (e) => {
        editor.pickerFicheId = e.target.value;
        render(container);
      });
      container.querySelectorAll('[data-pick-src]').forEach((tile) => {
        tile.addEventListener('click', () => {
          loadImage({
            ficheId: tile.dataset.pickFiche,
            imageSrc: tile.dataset.pickSrc,
            title: tile.dataset.pickTitle
          });
          render(container);
        });
      });
      container.querySelector('#occ-file-upload')?.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          loadImage({
            ficheId: editor.pickerFicheId,
            imageSrc: reader.result,
            title: file.name.replace(/\.[^.]+$/, '')
          });
          render(container);
        };
        reader.readAsDataURL(file);
      });
      return;
    }

    // Editor controls
    container.querySelector('#occ-title-input')?.addEventListener('input', (e) => {
      editor.title = e.target.value;
    });
    container.querySelector('#occ-mode-select')?.addEventListener('change', (e) => {
      editor.mode = e.target.value;
    });
    container.querySelector('#occ-change-img')?.addEventListener('click', () => {
      editor.imageSrc = '';
      editor.boxes = [];
      render(container);
    });
    container.querySelector('#occ-clear-btn')?.addEventListener('click', () => {
      editor.boxes = [];
      editor.selectedBoxId = null;
      render(container);
    });
    container.querySelector('#occ-save-btn')?.addEventListener('click', () => {
      if (!editor.boxes.length) return;
      window.Store.saveOcclusion({
        id: editor.id || 'occ_' + Date.now(),
        ficheId: editor.ficheId,
        title: editor.title.trim() || 'Occlusion',
        imageSrc: editor.imageSrc,
        mode: editor.mode,
        boxes: editor.boxes
      });
      window.App.toast(`Occlusion enregistrée : ${editor.boxes.length} carte(s) ajoutée(s) à ta file FSRS !`);
      render(container);
    });

    container.querySelectorAll('.occ-label-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const b = editor.boxes.find((x) => x.id === inp.dataset.boxId);
        if (b) b.label = inp.value;
      });
    });
    container.querySelectorAll('.occ-del-box').forEach((btn) => {
      btn.addEventListener('click', () => {
        editor.boxes = editor.boxes.filter((x) => x.id !== btn.dataset.boxId);
        render(container);
      });
    });
    container.querySelectorAll('.editor-box').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        editor.selectedBoxId = el.dataset.boxId;
        render(container);
      });
    });

    // Pointer drawing on stage
    const stage = container.querySelector('#occ-stage');
    const preview = container.querySelector('#occ-draw-preview');
    if (stage && preview) {
      let drawing = false;
      let startX = 0;
      let startY = 0;

      function relCoords(ev) {
        const rect = stage.getBoundingClientRect();
        const x = Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100));
        const y = Math.max(0, Math.min(100, ((ev.clientY - rect.top) / rect.height) * 100));
        return { x, y };
      }

      stage.addEventListener('pointerdown', (ev) => {
        if (ev.target.closest('.editor-box')) return;
        drawing = true;
        stage.setPointerCapture(ev.pointerId);
        const pt = relCoords(ev);
        startX = pt.x;
        startY = pt.y;
        preview.style.display = 'block';
        preview.style.left = startX + '%';
        preview.style.top = startY + '%';
        preview.style.width = '0%';
        preview.style.height = '0%';
      });

      stage.addEventListener('pointermove', (ev) => {
        if (!drawing) return;
        const pt = relCoords(ev);
        const x = Math.min(startX, pt.x);
        const y = Math.min(startY, pt.y);
        const w = Math.abs(pt.x - startX);
        const h = Math.abs(pt.y - startY);
        preview.style.left = x + '%';
        preview.style.top = y + '%';
        preview.style.width = w + '%';
        preview.style.height = h + '%';
      });

      stage.addEventListener('pointerup', (ev) => {
        if (!drawing) return;
        drawing = false;
        preview.style.display = 'none';
        const pt = relCoords(ev);
        const x = Math.min(startX, pt.x);
        const y = Math.min(startY, pt.y);
        const w = Math.abs(pt.x - startX);
        const h = Math.abs(pt.y - startY);
        if (w >= 3 && h >= 3) {
          const newBox = {
            id: 'b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            x: Number(x.toFixed(2)),
            y: Number(y.toFixed(2)),
            w: Number(w.toFixed(2)),
            h: Number(h.toFixed(2)),
            label: ''
          };
          editor.boxes.push(newBox);
          editor.selectedBoxId = newBox.id;
          render(container);
        }
      });
    }
  }

  return { loadImage, render };
})();
