/**
 * FSRS-4.5 Spaced Repetition Scheduler (Free Spaced Repetition Scheduler)
 * Same modern algorithm used by RemNote & modern Anki, with Exam Countdown compression.
 * Ratings: 1 = Again (À revoir), 2 = Hard (Difficile), 3 = Good (Bien), 4 = Easy (Facile)
 */
window.FSRS = (function () {
  const W = [
    0.40255, 1.18385, 3.173, 15.69105,
    7.1949, 0.5345, 1.4604, 0.0046,
    1.54575, 0.1192, 1.01925, 1.9395,
    0.11, 0.29605, 2.2698, 0.2315,
    2.9898, 0.51655, 0.6621
  ];
  const DECAY = -0.5;
  const FACTOR = 19 / 81;
  const DAY_MS = 86400000;
  const MIN_MS = 60000;

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function createCardState() {
    return {
      state: 'new', // 'new' | 'learning' | 'review' | 'relearning'
      stability: 0,
      difficulty: 0,
      reps: 0,
      lapses: 0,
      lastReview: 0,
      due: 0,
      scheduledDays: 0
    };
  }

  function retrievability(card, now = Date.now()) {
    if (!card || card.state === 'new' || !card.stability || !card.lastReview) return 0;
    const elapsedDays = Math.max(0, (now - card.lastReview) / DAY_MS);
    return Math.pow(1 + FACTOR * (elapsedDays / card.stability), DECAY);
  }

  function initDifficulty(rating) {
    return clamp(W[4] - Math.exp(W[5] * (rating - 1)) + 1, 1, 10);
  }

  function initStability(rating) {
    return Math.max(0.1, W[rating - 1]);
  }

  function nextDifficulty(d, rating) {
    const d0 = initDifficulty(3);
    const delta = -W[6] * (rating - 3);
    const next = d + delta * ((10 - d) / 9);
    return clamp(W[7] * d0 + (1 - W[7]) * next, 1, 10);
  }

  function nextRecallStability(d, s, r, rating) {
    const hardPenalty = rating === 2 ? W[15] : 1;
    const easyBonus = rating === 4 ? W[16] : 1;
    return s * (
      1 +
      Math.exp(W[8]) *
      (11 - d) *
      Math.pow(s, -W[9]) *
      (Math.exp((1 - r) * W[10]) - 1) *
      hardPenalty *
      easyBonus
    );
  }

  function nextForgetStability(d, s, r) {
    return Math.max(
      0.1,
      W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14])
    );
  }

  function intervalForStability(s, desiredRetention = 0.9) {
    const raw = (s / FACTOR) * (Math.pow(desiredRetention, 1 / DECAY) - 1);
    return Math.max(1, Math.round(raw));
  }

  function compressForExam(days, examDateStr, now) {
    if (!examDateStr) return days;
    const examMs = new Date(examDateStr + 'T09:00:00').getTime();
    if (!Number.isFinite(examMs)) return days;
    const daysLeft = Math.floor((examMs - now) / DAY_MS);
    if (daysLeft <= 1) return Math.min(days, 1);
    // Keep intervals strictly inside exam horizon so the card returns before exam day
    const maxAllowed = Math.max(1, Math.floor(daysLeft * 0.65));
    return Math.min(days, maxAllowed);
  }

  function preview(card, rating, options = {}) {
    const now = options.now || Date.now();
    const desiredRetention = options.retention || 0.9;
    const examDate = options.examDate || null;
    const c = card ? { ...card } : createCardState();

    let next = { ...c, lastReview: now, reps: (c.reps || 0) + 1 };

    if (c.state === 'new') {
      next.difficulty = initDifficulty(rating);
      next.stability = initStability(rating);
      if (rating === 1) {
        next.state = 'learning';
        next.lapses = (c.lapses || 0) + 1;
        next.scheduledDays = 0;
        next.due = now + 2 * MIN_MS;
      } else if (rating === 2) {
        next.state = 'learning';
        next.scheduledDays = 0;
        next.due = now + 10 * MIN_MS;
      } else if (rating === 3) {
        next.state = 'review';
        const d = compressForExam(Math.max(1, intervalForStability(next.stability, desiredRetention)), examDate, now);
        next.scheduledDays = d;
        next.due = now + d * DAY_MS;
      } else {
        next.state = 'review';
        const d = compressForExam(Math.max(3, intervalForStability(next.stability, desiredRetention)), examDate, now);
        next.scheduledDays = d;
        next.due = now + d * DAY_MS;
      }
      return next;
    }

    if (c.state === 'learning' || c.state === 'relearning') {
      next.difficulty = nextDifficulty(c.difficulty || initDifficulty(3), rating);
      if (rating === 1) {
        next.state = 'relearning';
        next.lapses = (c.lapses || 0) + 1;
        next.stability = Math.max(0.2, (c.stability || 0.4) * 0.7);
        next.scheduledDays = 0;
        next.due = now + 3 * MIN_MS;
      } else if (rating === 2) {
        next.state = 'learning';
        next.scheduledDays = 0;
        next.due = now + 15 * MIN_MS;
      } else if (rating === 3) {
        next.state = 'review';
        next.stability = Math.max(1, c.stability || initStability(3));
        const d = compressForExam(Math.max(1, intervalForStability(next.stability, desiredRetention)), examDate, now);
        next.scheduledDays = d;
        next.due = now + d * DAY_MS;
      } else {
        next.state = 'review';
        next.stability = Math.max(2.5, (c.stability || 1) * 1.8);
        const d = compressForExam(Math.max(3, intervalForStability(next.stability, desiredRetention)), examDate, now);
        next.scheduledDays = d;
        next.due = now + d * DAY_MS;
      }
      return next;
    }

    // Review state
    const r = retrievability(c, now);
    next.difficulty = nextDifficulty(c.difficulty, rating);

    if (rating === 1) {
      next.state = 'relearning';
      next.lapses = (c.lapses || 0) + 1;
      next.stability = nextForgetStability(c.difficulty, c.stability, r);
      next.scheduledDays = 0;
      next.due = now + 5 * MIN_MS;
    } else {
      next.state = 'review';
      next.stability = nextRecallStability(c.difficulty, c.stability, r, rating);
      let d = intervalForStability(next.stability, desiredRetention);
      if (rating === 2) d = Math.max(1, Math.min(d, Math.max(1, Math.round((c.scheduledDays || 1) * 1.2))));
      if (rating === 3) d = Math.max((c.scheduledDays || 0) + 1, d);
      if (rating === 4) d = Math.max((c.scheduledDays || 0) + 2, Math.round(d * 1.3));
      d = compressForExam(d, examDate, now);
      next.scheduledDays = d;
      next.due = now + d * DAY_MS;
    }
    return next;
  }

  function formatInterval(card, now = Date.now()) {
    const diff = Math.max(0, card.due - now);
    const mins = Math.round(diff / MIN_MS);
    if (mins < 60) return `${Math.max(1, mins)} min`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} h`;
    const days = Math.round(diff / DAY_MS);
    if (days < 30) return `${days} j`;
    const months = Math.round(days / 30);
    return `${months} mois`;
  }

  function isDue(card, now = Date.now()) {
    if (!card || card.state === 'new') return false;
    return card.due <= now;
  }

  function isMastered(card, now = Date.now()) {
    if (!card || card.state !== 'review') return false;
    return card.stability >= 3 && retrievability(card, now) >= 0.75;
  }

  return {
    createCardState,
    retrievability,
    preview,
    formatInterval,
    isDue,
    isMastered
  };
})();
