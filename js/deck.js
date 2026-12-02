/**
 * RemPodo Deck & Smart Flashcard Engine
 * Auto-generates 6 card types from window.PEDI + window.ILLUS_MANIFEST + user Rems + Image Occlusions.
 */
window.Deck = (function () {
  const STOPWORDS = new Set([
    'les','des','une','pour','dans','avec','sur','par','est','sont','peut','peuvent','plus',
    'tres','très','mais','comme','aussi','cette','cet','ces','qui','que','dont','elle','elles',
    'ils','nous','vous','leur','leurs','tout','tous','toute','toutes','être','etre','avoir',
    'fait','faire','sans','sous','entre','chez','quand','alors','donc','ainsi','car','puis',
    'parfois','souvent','surtout','notamment','exemple','cela','ceci','même','meme','bien',
    'peu','trop','après','apres','avant','pendant','selon','vers','contre','autre','autres',
    'chaque','quel','quelle','quels','quelles','mon','ton','son','mes','tes','ses','notre'
  ]);

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getFiche(ficheId) {
    return (window.PEDI || []).find((f) => f.id === ficheId);
  }

  function getFicheIllus(ficheId) {
    const list = (window.ILLUS_MANIFEST && window.ILLUS_MANIFEST[ficheId]) || [];
    return list.map((name) => `illus/${ficheId}/${name}`);
  }

  function getPartIllus(ficheId, partIndex) {
    const list = (window.ILLUS_MANIFEST && window.ILLUS_MANIFEST[ficheId]) || [];
    const prefix = `p${partIndex + 1}`;
    return list
      .filter((name) => name.startsWith(prefix + 'a') || name.startsWith(prefix + 'b') || name === `${prefix}.webp`)
      .map((name) => `illus/${ficheId}/${name}`);
  }

  function getCoverIllus(ficheId) {
    const list = (window.ILLUS_MANIFEST && window.ILLUS_MANIFEST[ficheId]) || [];
    if (list.includes('cover.webp')) return `illus/${ficheId}/cover.webp`;
    if (list.length) return `illus/${ficheId}/${list[0]}`;
    return null;
  }

  /**
   * Extract key terms for a fiche part (from **bold**, memo keywords, li terms, chips)
   */
  function extractKeyTerms(part, memoItem) {
    const terms = new Set();
    const say = part.say || '';
    // Bolded terms in say
    const boldMatches = say.matchAll(/\*\*([^*]+)\*\*/g);
    for (const m of boldMatches) terms.add(m[1].trim());

    // Memo keywords
    if (memoItem && memoItem.k) {
      memoItem.k.split(/[·,;]/).forEach((chunk) => {
        const clean = chunk.trim();
        if (clean.length >= 3) terms.add(clean);
      });
    }

    // Structured blocks
    for (const b of (part.blocks || [])) {
      if (b.t === 'li' && b.term && b.term.length >= 3) terms.add(b.term.trim());
      if (b.t === 'chips' && Array.isArray(b.items)) {
        b.items.forEach((it) => { if (it.length >= 4) terms.add(it.trim()); });
      }
    }
    return [...terms].sort((a, b) => b.length - a.length);
  }

  /**
   * Build progressive cloze HTML for "Ce que je dis à l'oral"
   * level 1: medical/key terms masked
   * level 2: ~55% of content words masked
   * level 3: full blank page (entire oral text masked!)
   */
  function renderProgressiveCloze(say, keyTerms, level, revealed, revealedIndices = new Set()) {
    const plain = (say || '').replace(/\*\*([^*]+)\*\*/g, '$1');
    if (level === 3) {
      if (revealed) {
        return `<div class="oral-text revealed">${formatBold(say)}</div>`;
      }
      return `
        <div class="cloze-blank-page">
          <div class="blank-icon">🎙️</div>
          <p class="blank-title">Mode Page Blanche — Récite cette partie par cœur</p>
          <p class="blank-sub">Annonce tes idées à voix haute ou dans ta tête, puis appuie sur <kbd>Espace</kbd> pour vérifier mot pour mot.</p>
        </div>
      `;
    }

    // Level 1: mark **bold** terms + matching keyTerms (or fallback to long medical/content words)
    if (level === 1) {
      let idx = 0;
      const tokens = [];
      let html = escapeHtml(say || '');
      // First replace **term**
      html = html.replace(/\*\*([^*]+)\*\*/g, (_, inner) => {
        const id = idx++;
        const isOpen = revealed || revealedIndices.has(id);
        return isOpen
          ? `<span class="cloze-chip open" data-cloze="${id}">${inner}</span>`
          : `<button type="button" class="cloze-chip hidden" data-cloze="${id}" title="Cliquer pour révéler">[…]</button>`;
      });

      // Also mask up to 4 additional keyTerms or domain words if few bold terms exist
      if (idx < 3) {
        const candidates = keyTerms
          .filter((t) => t.length >= 4 && !t.includes('→'))
          .slice(0, 8);
        for (const term of candidates) {
          if (idx >= 5) break;
          const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const re = new RegExp(`(?<!<[^>]*)\\b(${esc})\\b(?![^<]*>)`, 'i');
          if (re.test(html)) {
            html = html.replace(re, (m) => {
              const id = idx++;
              const isOpen = revealed || revealedIndices.has(id);
              return isOpen
                ? `<span class="cloze-chip open" data-cloze="${id}">${m}</span>`
                : `<button type="button" class="cloze-chip hidden" data-cloze="${id}">[…]</button>`;
            });
          }
        }
      }

      // Final fallback: mask ~25% of longest content words so EVERY oral card has active recall
      if (idx < 2) {
        return renderWordRatioCloze(plain, 0.28, revealed, revealedIndices);
      }
      return `<div class="oral-text">${html}</div>`;
    }

    // Level 2: mask ~55% of content words (deterministic per card so it feels consistent)
    return renderWordRatioCloze(plain, 0.55, revealed, revealedIndices);
  }

  function renderWordRatioCloze(plain, ratio, revealed, revealedIndices) {
    const parts = plain.split(/([A-Za-zÀ-ÖØ-öø-ÿ0-9'-]+)/);
    let clozeIdx = 0;
    let contentCount = 0;
    const step = ratio >= 0.5 ? 2 : 3;

    const out = parts.map((tok) => {
      if (!/^[A-Za-zÀ-ÖØ-öø-ÿ0-9'-]+$/.test(tok)) return escapeHtml(tok);
      const low = tok.toLowerCase();
      if (tok.length < 4 || STOPWORDS.has(low)) return escapeHtml(tok);
      contentCount++;
      const shouldMask = ratio >= 0.5 ? (contentCount % 2 === 1 || tok.length >= 9) : (contentCount % step === 1);
      if (!shouldMask) return escapeHtml(tok);
      const id = clozeIdx++;
      const isOpen = revealed || revealedIndices.has(id);
      if (isOpen) {
        return `<span class="cloze-chip open" data-cloze="${id}">${escapeHtml(tok)}</span>`;
      }
      const hint = tok.length > 6 ? `${escapeHtml(tok[0])}…` : '…';
      return `<button type="button" class="cloze-chip hidden" data-cloze="${id}">[${hint}]</button>`;
    });

    return `<div class="oral-text">${out.join('')}</div>`;
  }

  function formatBold(str) {
    return escapeHtml(str || '').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }

  /**
   * Parse RemNote syntax in a user custom Rem:
   * - "Front >> Back" (forward card)
   * - "Front << Back" (reverse card)
   * - "Front <> Back" (bidirectional: 2 cards!)
   * - "Text with {{cloze 1}} and {{cloze 2}}" (cloze card!)
   */
  function parseCustomRemCards(fiche, rem) {
    const cards = [];
    const txt = (rem.text || '').trim();
    if (!txt) return cards;
    const partTitle = rem.partIdx >= 0 && fiche.parts[rem.partIdx] ? fiche.parts[rem.partIdx].title : 'Notes personnelles';

    if (txt.includes('{{') && txt.includes('}}')) {
      const clozes = [...txt.matchAll(/\{\{([^}]+)\}\}/g)];
      if (clozes.length) {
        cards.push({
          id: `custom_${rem.id}_cloze`,
          ficheId: fiche.id,
          ficheNum: fiche.n,
          ficheTitle: fiche.title,
          cat: fiche.cat,
          catName: fiche.catName,
          type: 'custom',
          subType: 'cloze',
          partIdx: rem.partIdx,
          breadcrumb: `Fiche ${fiche.n} · ${fiche.title} › ${partTitle}`,
          prompt: txt,
          remId: rem.id
        });
        return cards;
      }
    }

    if (txt.includes('<>')) {
      const [a, b] = txt.split('<>').map((s) => s.trim());
      if (a && b) {
        cards.push({
          id: `custom_${rem.id}_f`,
          ficheId: fiche.id,
          ficheNum: fiche.n,
          ficheTitle: fiche.title,
          cat: fiche.cat,
          catName: fiche.catName,
          type: 'custom',
          subType: 'qa',
          partIdx: rem.partIdx,
          breadcrumb: `Fiche ${fiche.n} · ${fiche.title} › ${partTitle}`,
          question: a,
          answer: b,
          remId: rem.id
        });
        cards.push({
          id: `custom_${rem.id}_r`,
          ficheId: fiche.id,
          ficheNum: fiche.n,
          ficheTitle: fiche.title,
          cat: fiche.cat,
          catName: fiche.catName,
          type: 'custom',
          subType: 'qa',
          partIdx: rem.partIdx,
          breadcrumb: `Fiche ${fiche.n} · ${fiche.title} › ${partTitle} (sens inverse)`,
          question: b,
          answer: a,
          remId: rem.id
        });
      }
      return cards;
    }

    if (txt.includes('>>')) {
      const [a, b] = txt.split('>>').map((s) => s.trim());
      if (a && b) {
        cards.push({
          id: `custom_${rem.id}_f`,
          ficheId: fiche.id,
          ficheNum: fiche.n,
          ficheTitle: fiche.title,
          cat: fiche.cat,
          catName: fiche.catName,
          type: 'custom',
          subType: 'qa',
          partIdx: rem.partIdx,
          breadcrumb: `Fiche ${fiche.n} · ${fiche.title} › ${partTitle}`,
          question: a,
          answer: b,
          remId: rem.id
        });
      }
      return cards;
    }

    if (txt.includes('<<')) {
      const [a, b] = txt.split('<<').map((s) => s.trim());
      if (a && b) {
        cards.push({
          id: `custom_${rem.id}_r`,
          ficheId: fiche.id,
          ficheNum: fiche.n,
          ficheTitle: fiche.title,
          cat: fiche.cat,
          catName: fiche.catName,
          type: 'custom',
          subType: 'qa',
          partIdx: rem.partIdx,
          breadcrumb: `Fiche ${fiche.n} · ${fiche.title} › ${partTitle}`,
          question: b,
          answer: a,
          remId: rem.id
        });
      }
    }

    return cards;
  }

  /**
   * Build the full catalog of cards across all 24 fiches + custom Rems + image occlusions
   */
  function getAllCards() {
    const cards = [];
    const storeData = window.Store.get();

    for (const f of (window.PEDI || [])) {
      const cover = getCoverIllus(f.id);

      // 1. Plan card (Ordered multiline RemNote card!)
      cards.push({
        id: `plan_${f.id}`,
        ficheId: f.id,
        ficheNum: f.n,
        ficheTitle: f.title,
        cat: f.cat,
        catName: f.catName,
        isSpecialPlan: !!f.planTitle,
        planTitle: f.planTitle || 'Plan type standard (8 parties)',
        type: 'plan',
        breadcrumb: `Fiche ${String(f.n).padStart(2, '0')} · ${f.catName}`,
        cover,
        items: f.parts.map((p, idx) => ({
          num: idx + 1,
          title: p.title,
          q: p.q || '',
          memo: (f.memo && f.memo[idx]) ? f.memo[idx].k : ''
        }))
      });

      // 2. Oral Cloze cards (1 per part of the plan)
      f.parts.forEach((p, idx) => {
        if (!p.say) return;
        const memoItem = (f.memo && f.memo[idx]) || null;
        const partIllus = getPartIllus(f.id, idx);
        cards.push({
          id: `oral_${f.id}_p${idx + 1}`,
          ficheId: f.id,
          ficheNum: f.n,
          ficheTitle: f.title,
          cat: f.cat,
          catName: f.catName,
          isSpecialPlan: !!f.planTitle,
          type: 'oral',
          partIdx: idx,
          partTitle: p.title,
          partQ: p.q || '',
          say: p.say,
          memoK: memoItem ? memoItem.k : '',
          keyTerms: extractKeyTerms(p, memoItem),
          illus: partIllus,
          breadcrumb: `Fiche ${String(f.n).padStart(2, '0')} · ${f.title} › ${idx + 1}. ${p.title}`
        });
      });

      // 3. Quiz & key concept cards (from quiz + important li pairs)
      (f.quiz || []).forEach((q, idx) => {
        cards.push({
          id: `quiz_${f.id}_q${idx + 1}`,
          ficheId: f.id,
          ficheNum: f.n,
          ficheTitle: f.title,
          cat: f.cat,
          catName: f.catName,
          isSpecialPlan: !!f.planTitle,
          type: 'concept',
          breadcrumb: `Fiche ${String(f.n).padStart(2, '0')} · ${f.title} › Question Jury`,
          question: q.q,
          answer: q.a,
          cover
        });
      });

      // Also add distinct structured term -> definition cards from blocks
      const seenTerms = new Set();
      f.parts.forEach((p, pIdx) => {
        (p.blocks || []).forEach((b, bIdx) => {
          if (b.t === 'li' && b.term && b.d && b.d.trim().length >= 6) {
            const key = b.term.toLowerCase().trim();
            if (seenTerms.has(key)) return;
            seenTerms.add(key);
            cards.push({
              id: `rem_${f.id}_p${pIdx + 1}_b${bIdx}`,
              ficheId: f.id,
              ficheNum: f.n,
              ficheTitle: f.title,
              cat: f.cat,
              catName: f.catName,
              isSpecialPlan: !!f.planTitle,
              type: 'concept',
              partIdx: pIdx,
              breadcrumb: `Fiche ${String(f.n).padStart(2, '0')} · ${f.title} › ${p.title}`,
              question: b.term,
              answer: b.d,
              illus: getPartIllus(f.id, pIdx)[0] || cover
            });
          }
        });
      });

      // 4. Visual / Clinical Photo Recognition cards
      (f.photos || []).forEach((ph, idx) => {
        cards.push({
          id: `visual_${f.id}_ph${idx + 1}`,
          ficheId: f.id,
          ficheNum: f.n,
          ficheTitle: f.title,
          cat: f.cat,
          catName: f.catName,
          isSpecialPlan: !!f.planTitle,
          type: 'visual',
          breadcrumb: `Reconnaissance clinique · ${f.catName}`,
          imageSrc: ph.src,
          caption: ph.cap || f.title,
          credit: ph.cr || '',
          hintSigns: (f.parts.find((p) => /signes|clinique|formes|aspect/i.test(p.title)) || f.parts[0] || {}).say || ''
        });
      });

      // 5. User custom RemNote syntax cards for this fiche
      const userRems = (storeData.customRems && storeData.customRems[f.id]) || [];
      for (const r of userRems) {
        cards.push(...parseCustomRemCards(f, r));
      }
    }

    // 6. User Image Occlusion cards
    for (const occ of (storeData.occlusions || [])) {
      const f = getFiche(occ.ficheId) || { id: occ.ficheId || 'custom', n: 0, title: occ.title || 'Image perso', cat: 'custom', catName: 'Occlusion' };
      (occ.boxes || []).forEach((box, bIdx) => {
        cards.push({
          id: `occ_${occ.id}_${box.id}`,
          ficheId: f.id,
          ficheNum: f.n,
          ficheTitle: f.title,
          cat: f.cat,
          catName: f.catName,
          type: 'occlusion',
          breadcrumb: `Occlusion d'image · ${occ.title || f.title} (Zone ${bIdx + 1}/${occ.boxes.length})`,
          occlusion: occ,
          targetBoxId: box.id,
          targetBoxIndex: bIdx
        });
      });
    }

    return cards;
  }

  /**
   * Compute mastery & due stats for a subset of cards
   */
  function computeStats(cards) {
    const now = Date.now();
    let due = 0;
    let newCount = 0;
    let learning = 0;
    let mastered = 0;
    let retentionSum = 0;
    let reviewedCount = 0;

    for (const c of cards) {
      const st = window.Store.getCardState(c.id);
      if (st.state === 'new') {
        newCount++;
      } else {
        reviewedCount++;
        const r = window.FSRS.retrievability(st, now);
        retentionSum += r;
        if (window.FSRS.isDue(st, now)) due++;
        if (st.state === 'learning' || st.state === 'relearning') learning++;
        if (window.FSRS.isMastered(st, now)) mastered++;
      }
    }

    const total = cards.length || 1;
    const masteryPct = Math.round(((mastered + learning * 0.35) / total) * 100);
    const avgRetention = reviewedCount ? Math.round((retentionSum / reviewedCount) * 100) : 0;

    return {
      total: cards.length,
      due,
      newCount,
      learning,
      mastered,
      reviewedCount,
      masteryPct: Math.min(100, masteryPct),
      avgRetention
    };
  }

  return {
    escapeHtml,
    formatBold,
    getFiche,
    getFicheIllus,
    getPartIllus,
    getCoverIllus,
    renderProgressiveCloze,
    parseCustomRemCards,
    getAllCards,
    computeStats
  };
})();
