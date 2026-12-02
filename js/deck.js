/**
 * RemPodo Deck & Smart Flashcard Engine (Audited 1-by-1 across all 24 fiches)
 * Produces 7 crystal-clear, high-signal card types:
 *  - plan      : Plan & fil conducteur (8 parties)
 *  - oral      : Cloze progressif "Ce que je dis à l'oral" (3 niveaux)
 *  - quiz      : 96 Questions pièges de Jury (4 par fiche)
 *  - concept   : Notions clés & tableaux comparatifs nettoyés (zéro fragment flou)
 *  - visual    : 69 Photos cliniques (reconnaissance)
 *  - occlusion : Occlusions d'images (RemNote Pro)
 *  - custom    : Cartes personnelles créées en syntaxe RemNote (>>, <>, <<, {{...}})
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

  // Strict quality filters so NO vague bullet fragments ever pollute the FSRS queue
  const BAD_LI_TERMS = /^(définition|hygiène|autres|dépistage|traitement|prévention|pronostic|diagnostic|évolution|soin(s)? de pédicurie|cause(s)?|orientation|examen clinique|tolérance|efficacité|guérison|risques? de|formes? chroniques|causes? réversibles|complications? si|complément podologique|règles|observer|bien sécher|couper|coupe d|rouge foncé|accumulation de|affection de|infection virale|médicaments? antifongiques?|trouble du|modifications? de|lésion cutanée|excroissances|surtout sur|ne prescrit pas|maladie chronique|coureurs|randonneurs|arrêt brutal|lésions bénignes|classées selon|fragilise|réaction inflammatoire|2 à 3|dermatose chronique|dermatose inflammatoire|dermatose érythémato|ulcère neuropathique|ulcération indolore|soulèvement localisé|épaississement anormal|infections superficielles|zones humides|peau intacte|chaussures|observance|interrogatoire|évaluer|vérification|étendue|bilan clinique|action anti|protection solaire|orienter|dépister|traumatismes? (unguéaux|répétés)|acquises|congénitales|mécaniques)/i;
  const BAD_LI_ANS = /^(et |ou |après |visible |à la |de l'|d'un |d'une |présentes? dès|connue à|si besoin|suivre le|limiter l'|dans les |sur les |pour les )/i;
  const BAD_CARD_TITLES = /^(dans tous|diagnostics?|pathologie|autres|forme|surface|local|oral|traumatisme local|musculo-tendineux|péri-unguéal|le coupable|facteurs|4 phénomènes)$/i;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatBold(str) {
    return escapeHtml(str || '').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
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

  function extractKeyTerms(part, memoItem) {
    const terms = new Set();
    const say = part.say || '';
    for (const m of say.matchAll(/\*\*([^*]+)\*\*/g)) terms.add(m[1].trim());
    if (memoItem && memoItem.k) {
      memoItem.k.split(/[·,;]/).forEach((chunk) => {
        const clean = chunk.trim();
        if (clean.length >= 3) terms.add(clean);
      });
    }
    for (const b of (part.blocks || [])) {
      if (b.t === 'li' && b.term && b.term.length >= 3) terms.add(b.term.trim());
      if (b.t === 'chips' && Array.isArray(b.items)) {
        b.items.forEach((it) => { if (it.length >= 4) terms.add(it.trim()); });
      }
    }
    return [...terms].sort((a, b) => b.length - a.length);
  }

  function renderProgressiveCloze(say, keyTerms, level, revealed, revealedIndices = new Set()) {
    const plain = (say || '').replace(/\*\*([^*]+)\*\*/g, '$1');
    if (level === 3) {
      if (revealed) {
        return `<div class="oral-text revealed">${formatBold(say)}</div>`;
      }
      return `
        <div class="cloze-blank-page">
          <div class="blank-icon">${window.Icons.get('mic', 22)}</div>
          <p class="blank-title">Mode Page Blanche — Récite cette partie par cœur</p>
          <p class="blank-sub">Dis tes points clés dans ta tête ou à voix haute, puis touche la carte ou appuie sur <kbd>Espace</kbd>.</p>
        </div>
      `;
    }

    if (level === 1) {
      let idx = 0;
      let html = escapeHtml(say || '');
      html = html.replace(/\*\*([^*]+)\*\*/g, (_, inner) => {
        const id = idx++;
        const isOpen = revealed || revealedIndices.has(id);
        return isOpen
          ? `<span class="cloze-chip open" data-cloze="${id}">${inner}</span>`
          : `<button type="button" class="cloze-chip hidden" data-cloze="${id}" title="Toucher pour révéler">[…]</button>`;
      });

      if (idx < 3) {
        const candidates = keyTerms.filter((t) => t.length >= 4 && !t.includes('→') && !/[()[\]]/.test(t)).slice(0, 8);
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

      if (idx < 2) return renderWordRatioCloze(plain, 0.28, revealed, revealedIndices);
      return `<div class="oral-text">${html}</div>`;
    }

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
      if (isOpen) return `<span class="cloze-chip open" data-cloze="${id}">${escapeHtml(tok)}</span>`;
      const hint = tok.length > 6 ? `${escapeHtml(tok[0])}…` : '…';
      return `<button type="button" class="cloze-chip hidden" data-cloze="${id}">[${hint}]</button>`;
    });

    return `<div class="oral-text">${out.join('')}</div>`;
  }

  function isGoodLiCard(b) {
    const term = (b.term || '').trim();
    const d = (b.d || '').trim();
    if (!term || !d || d.length < 8 || term.length < 3 || term.length > 52) return false;
    if (/^[a-zà-öø-ÿ0-9•→]/.test(term)) return false;
    if (BAD_LI_TERMS.test(term)) return false;
    if (BAD_LI_ANS.test(d)) return false;
    return true;
  }

  function extractGoodCardBlock(b) {
    const title = (b.title || '').trim();
    if (!title || title.length < 3 || title.length > 52) return null;
    if (BAD_CARD_TITLES.test(title)) return null;
    const flat = (b.items || []).map((it) => (
      typeof it === 'string' ? it : (it.text || it.term || (it.items ? it.items.join(' · ') : ''))
    )).filter(Boolean);
    if (!flat.length) return null;
    const joined = flat.join(' · ');
    return joined.length >= 10 ? joined : null;
  }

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
          contextTag: `Fiche #${String(fiche.n).padStart(2, '0')} · ${fiche.title} › ${partTitle}`,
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
          ficheId: fiche.id, ficheNum: fiche.n, ficheTitle: fiche.title, cat: fiche.cat, catName: fiche.catName,
          type: 'custom', subType: 'qa', partIdx: rem.partIdx,
          contextTag: `Fiche #${String(fiche.n).padStart(2, '0')} · ${fiche.title} › ${partTitle}`,
          breadcrumb: `Fiche ${fiche.n} · ${fiche.title} › ${partTitle}`,
          question: a, answer: b, remId: rem.id
        });
        cards.push({
          id: `custom_${rem.id}_r`,
          ficheId: fiche.id, ficheNum: fiche.n, ficheTitle: fiche.title, cat: fiche.cat, catName: fiche.catName,
          type: 'custom', subType: 'qa', partIdx: rem.partIdx,
          contextTag: `Fiche #${String(fiche.n).padStart(2, '0')} · ${fiche.title} › ${partTitle} (sens inverse)`,
          breadcrumb: `Fiche ${fiche.n} · ${fiche.title} › ${partTitle} (inverse)`,
          question: b, answer: a, remId: rem.id
        });
      }
      return cards;
    }

    if (txt.includes('>>')) {
      const [a, b] = txt.split('>>').map((s) => s.trim());
      if (a && b) {
        cards.push({
          id: `custom_${rem.id}_f`,
          ficheId: fiche.id, ficheNum: fiche.n, ficheTitle: fiche.title, cat: fiche.cat, catName: fiche.catName,
          type: 'custom', subType: 'qa', partIdx: rem.partIdx,
          contextTag: `Fiche #${String(fiche.n).padStart(2, '0')} · ${fiche.title} › ${partTitle}`,
          breadcrumb: `Fiche ${fiche.n} · ${fiche.title} › ${partTitle}`,
          question: a, answer: b, remId: rem.id
        });
      }
      return cards;
    }

    if (txt.includes('<<')) {
      const [a, b] = txt.split('<<').map((s) => s.trim());
      if (a && b) {
        cards.push({
          id: `custom_${rem.id}_r`,
          ficheId: fiche.id, ficheNum: fiche.n, ficheTitle: fiche.title, cat: fiche.cat, catName: fiche.catName,
          type: 'custom', subType: 'qa', partIdx: rem.partIdx,
          contextTag: `Fiche #${String(fiche.n).padStart(2, '0')} · ${fiche.title} › ${partTitle}`,
          breadcrumb: `Fiche ${fiche.n} · ${fiche.title} › ${partTitle}`,
          question: b, answer: a, remId: rem.id
        });
      }
    }
    return cards;
  }

  function getAllCards() {
    const cards = [];
    const storeData = window.Store.get();

    for (const f of (window.PEDI || [])) {
      const numStr = String(f.n).padStart(2, '0');
      const cover = getCoverIllus(f.id);

      // 1. Plan card (8-part structure + key memory anchors)
      cards.push({
        id: `plan_${f.id}`,
        ficheId: f.id,
        ficheNum: f.n,
        ficheTitle: f.title,
        cat: f.cat,
        catName: f.catName,
        type: 'plan',
        breadcrumb: `Fiche #${numStr} · ${f.catName}`,
        cover,
        items: f.parts.map((p, idx) => ({
          num: idx + 1,
          title: p.title,
          q: p.q || '',
          memo: (f.memo && f.memo[idx]) ? f.memo[idx].k : ''
        }))
      });

      // 2. Oral Cloze cards (8 per fiche)
      f.parts.forEach((p, idx) => {
        if (!p.say) return;
        const memoItem = (f.memo && f.memo[idx]) || null;
        cards.push({
          id: `oral_${f.id}_p${idx + 1}`,
          ficheId: f.id,
          ficheNum: f.n,
          ficheTitle: f.title,
          cat: f.cat,
          catName: f.catName,
          type: 'oral',
          partIdx: idx,
          partTitle: p.title,
          partQ: p.q || '',
          say: p.say,
          memoK: memoItem ? memoItem.k : '',
          keyTerms: extractKeyTerms(p, memoItem),
          illus: getPartIllus(f.id, idx),
          breadcrumb: `Fiche #${numStr} · ${f.title} › ${idx + 1}. ${p.title}`
        });
      });

      // 3. Hand-crafted Jury Quiz cards (4 per fiche = 96 golden questions!)
      (f.quiz || []).forEach((q, idx) => {
        cards.push({
          id: `quiz_${f.id}_q${idx + 1}`,
          ficheId: f.id,
          ficheNum: f.n,
          ficheTitle: f.title,
          cat: f.cat,
          catName: f.catName,
          type: 'quiz',
          contextTag: `Fiche #${numStr} · ${f.title}`,
          breadcrumb: `Fiche #${numStr} · ${f.title} › Question Jury`,
          question: q.q,
          answer: q.a,
          cover
        });
      });

      // 4. High-signal Key Concept / Comparison Cards (filtered for clarity!)
      const seenTerms = new Set();
      f.parts.forEach((p, pIdx) => {
        (p.blocks || []).forEach((b, bIdx) => {
          if (b.t === 'li' && isGoodLiCard(b)) {
            const k = b.term.toLowerCase().trim();
            if (seenTerms.has(k)) return;
            seenTerms.add(k);
            cards.push({
              id: `rem_${f.id}_p${pIdx + 1}_b${bIdx}`,
              ficheId: f.id,
              ficheNum: f.n,
              ficheTitle: f.title,
              cat: f.cat,
              catName: f.catName,
              type: 'concept',
              partIdx: pIdx,
              contextTag: `Fiche #${numStr} · ${f.title} › ${pIdx + 1}. ${p.title}`,
              breadcrumb: `Fiche #${numStr} · ${f.title} › ${p.title}`,
              question: b.term.trim(),
              answer: b.d.trim(),
              illus: getPartIllus(f.id, pIdx)[0] || cover
            });
          } else if (b.t === 'card') {
            const ans = extractGoodCardBlock(b);
            if (!ans) return;
            const k = b.title.toLowerCase().trim();
            if (seenTerms.has(k)) return;
            seenTerms.add(k);
            cards.push({
              id: `card_${f.id}_p${pIdx + 1}_b${bIdx}`,
              ficheId: f.id,
              ficheNum: f.n,
              ficheTitle: f.title,
              cat: f.cat,
              catName: f.catName,
              type: 'concept',
              partIdx: pIdx,
              contextTag: `Fiche #${numStr} · ${f.title} › ${pIdx + 1}. ${p.title}`,
              breadcrumb: `Fiche #${numStr} · ${f.title} › ${p.title}`,
              question: b.title.trim(),
              answer: ans,
              illus: getPartIllus(f.id, pIdx)[0] || cover
            });
          }
        });
      });

      // 5. Clinical Photo Recognition cards
      (f.photos || []).forEach((ph, idx) => {
        cards.push({
          id: `visual_${f.id}_ph${idx + 1}`,
          ficheId: f.id,
          ficheNum: f.n,
          ficheTitle: f.title,
          cat: f.cat,
          catName: f.catName,
          type: 'visual',
          breadcrumb: `Reconnaissance clinique · ${f.catName}`,
          imageSrc: ph.src,
          caption: ph.cap || f.title,
          credit: ph.cr || '',
          hintSigns: (f.parts[3] || f.parts[0] || {}).say || ''
        });
      });

      // 6. User Custom RemNote Cards
      const userRems = (storeData.customRems && storeData.customRems[f.id]) || [];
      for (const r of userRems) cards.push(...parseCustomRemCards(f, r));
    }

    // 7. User Image Occlusion Cards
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

  function computeStats(cards) {
    const now = Date.now();
    let due = 0, newCount = 0, learning = 0, mastered = 0, retentionSum = 0, reviewedCount = 0;

    for (const c of cards) {
      const st = window.Store.getCardState(c.id);
      if (st.state === 'new') {
        newCount++;
      } else {
        reviewedCount++;
        retentionSum += window.FSRS.retrievability(st, now);
        if (window.FSRS.isDue(st, now)) due++;
        if (st.state === 'learning' || st.state === 'relearning') learning++;
        if (window.FSRS.isMastered(st, now)) mastered++;
      }
    }

    const total = cards.length || 1;
    const masteryPct = Math.min(100, Math.round(((mastered + learning * 0.35) / total) * 100));
    const avgRetention = reviewedCount ? Math.round((retentionSum / reviewedCount) * 100) : 0;

    return { total: cards.length, due, newCount, learning, mastered, reviewedCount, masteryPct, avgRetention };
  }

  return {
    escapeHtml, formatBold, getFiche, getFicheIllus, getPartIllus, getCoverIllus,
    renderProgressiveCloze, parseCustomRemCards, getAllCards, computeStats
  };
})();
