/**
 * RemPodo Tactile Feedback: subtle WebAudio pops/chimes, mobile haptics, and micro-confetti
 */
window.FX = (function () {
  let audioCtx = null;

  function getCtx() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function enabled() {
    return window.Store && window.Store.get().settings.soundEnabled !== false;
  }

  function vibrate(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {}
  }

  function tone(freq, duration = 0.08, type = 'sine', gainVal = 0.05, delay = 0) {
    if (!enabled()) return;
    try {
      const ctx = getCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (_) {}
  }

  function pop() {
    vibrate(8);
    tone(520, 0.055, 'sine', 0.035);
  }

  function rateFeedback(rating) {
    if (rating === 1) {
      vibrate([18, 25, 18]);
      tone(220, 0.11, 'triangle', 0.045);
    } else if (rating === 2) {
      vibrate(12);
      tone(370, 0.08, 'sine', 0.04);
    } else if (rating === 3) {
      vibrate(10);
      tone(523.25, 0.07, 'sine', 0.045, 0);
      tone(659.25, 0.09, 'sine', 0.04, 0.05);
    } else {
      vibrate([10, 18, 12]);
      tone(587.33, 0.07, 'sine', 0.045, 0);
      tone(783.99, 0.11, 'sine', 0.045, 0.055);
    }
  }

  function celebrate() {
    vibrate([15, 30, 15, 30, 25]);
    tone(523.25, 0.1, 'sine', 0.05, 0);
    tone(659.25, 0.1, 'sine', 0.05, 0.07);
    tone(783.99, 0.14, 'sine', 0.05, 0.14);
    tone(1046.5, 0.22, 'sine', 0.045, 0.22);

    const colors = ['#4F46E5', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];
    const host = document.createElement('div');
    host.className = 'confetti-host';
    for (let i = 0; i < 34; i++) {
      const p = document.createElement('span');
      p.className = 'confetti-piece';
      p.style.left = `${10 + Math.random() * 80}%`;
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = `${Math.random() * 0.25}s`;
      p.style.setProperty('--dx', `${(Math.random() - 0.5) * 220}px`);
      p.style.setProperty('--rot', `${Math.random() * 540 - 270}deg`);
      host.appendChild(p);
    }
    document.body.appendChild(host);
    setTimeout(() => host.remove(), 1800);
  }

  return { pop, rateFeedback, celebrate, vibrate };
})();
