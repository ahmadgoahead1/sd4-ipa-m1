// Utilitas bersama: jaringan, suara, konfeti, dan helper kecil.
(function () {
  const C = {};

  // Awalan ID PeerJS. PIN 6 digit ditambahkan di belakangnya.
  C.PEER_PREFIX = "kuis-ipas4-socionest-";
  // Server STUN publik. Server TURN (Metered) ditambahkan oleh C.loadIce() jika diisi di turn-config.js.
  C.PEER_OPTS = {
    debug: 1,
    config: {
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun.relay.metered.ca:80" }
      ]
    }
  };
  C.turnStatus = "off"; // off | ok | cache | fail
  // Server TURN Metered langsung dimuat saat halaman dibuka (kredensial di turn-config.js).
  // Daftar server disimpan di HP/laptop sebagai cadangan jika pengambilan berikutnya gagal.
  let icePromise = null;
  const ICE_KEY = "kuis-ipas4-ice";
  function fetchIce(url, tries) {
    const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 7000);
    return fetch(url, { signal: ctrl.signal, cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(list => { if (!Array.isArray(list) || !list.length) throw new Error("kosong"); return list; })
      .catch(e => { if (tries > 1) return C.sleep(1200).then(() => fetchIce(url, tries - 1)); throw e; })
      .finally(() => clearTimeout(to));
  }
  C.loadIce = function () {
    if (icePromise) return icePromise;
    const cfg = window.TURN_CONFIG || {};
    if (!cfg.appName || !cfg.apiKey) return (icePromise = Promise.resolve(C.PEER_OPTS));
    const url = `https://${encodeURIComponent(cfg.appName)}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(cfg.apiKey)}`;
    icePromise = fetchIce(url, 3)
      .then(list => {
        C.PEER_OPTS.config.iceServers = list; C.turnStatus = "ok";
        try { localStorage.setItem(ICE_KEY, JSON.stringify(list)); } catch (e) {}
        return C.PEER_OPTS;
      })
      .catch(e => {
        console.warn("TURN Metered gagal dimuat:", e);
        try {
          const cached = JSON.parse(localStorage.getItem(ICE_KEY) || "null");
          if (Array.isArray(cached) && cached.length) { C.PEER_OPTS.config.iceServers = cached; C.turnStatus = "cache"; return C.PEER_OPTS; }
        } catch (e2) {}
        C.turnStatus = "fail"; return C.PEER_OPTS;
      });
    return icePromise;
  };
  C.turnLabel = () => ({ ok: "TURN aktif ✓", cache: "TURN aktif (cadangan) ✓", fail: "TURN gagal dimuat" }[C.turnStatus] || "");

  C.AVATARS = ["🦊", "🐼", "🐯", "🐸", "🐵", "🦁", "🐨", "🐙", "🦄", "🐧", "🐢", "🦉", "🐬", "🦖", "🐝", "🐞", "🐳", "🦜", "🐹", "🦩"];
  C.COLORS = ["c0", "c1", "c2", "c3"];
  C.LETTERS = ["A", "B", "C", "D"];

  C.$ = (s, r) => (r || document).querySelector(s);
  C.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  C.esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  C.shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  C.fmt = n => Math.round(n).toLocaleString("id-ID");
  C.sleep = ms => new Promise(r => setTimeout(r, ms));
  C.show = id => { C.$$(".screen").forEach(s => s.classList.toggle("active", s.id === id)); };

  C.applyTheme = function (game) {
    document.body.dataset.theme = game.theme;
    const d = C.$("#deco");
    if (d && window.ART) d.innerHTML = ART.deco(game.theme);
  };

  // ---------- Suara (disintesis, tanpa file audio) ----------
  const S = { muted: localStorage.getItem("kuis-muted") === "1", ctx: null, musicTimer: null };
  function ctx() {
    if (!S.ctx) { try { S.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (S.ctx.state === "suspended") S.ctx.resume();
    return S.ctx;
  }
  function tone(freq, dur, type, vol, when) {
    if (S.muted) return;
    const c = ctx(); if (!c) return;
    const t = c.currentTime + (when || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  C.sfx = {
    tick: () => tone(880, 0.06, "square", 0.04),
    tock: () => tone(660, 0.06, "square", 0.04),
    urgent: () => tone(1200, 0.09, "square", 0.07),
    join: () => { tone(660, 0.1, "triangle", 0.12); tone(990, 0.14, "triangle", 0.12, 0.08); },
    go: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, "triangle", 0.14, i * 0.07)); },
    correct: () => { [659, 831, 988, 1319].forEach((f, i) => tone(f, 0.22, "triangle", 0.15, i * 0.08)); },
    wrong: () => { tone(220, 0.25, "sawtooth", 0.08); tone(185, 0.35, "sawtooth", 0.08, 0.18); },
    reveal: () => { tone(392, 0.15, "triangle", 0.13); tone(523, 0.15, "triangle", 0.13, 0.12); tone(784, 0.35, "triangle", 0.15, 0.24); },
    whoosh: () => { [300, 420, 600, 850].forEach((f, i) => tone(f, 0.08, "sine", 0.06, i * 0.03)); },
    fanfare: () => {
      const seq = [[523, 0], [523, .15], [523, .3], [659, .45], [784, .75], [659, 1.05], [784, 1.2], [1047, 1.5]];
      seq.forEach(([f, w]) => { tone(f, 0.35, "triangle", 0.16, w); tone(f / 2, 0.35, "sine", 0.08, w); });
    },
    drum: () => { for (let i = 0; i < 14; i++) tone(120 + i * 6, 0.07, "triangle", 0.05 + i * 0.005, i * 0.09); }
  };
  // Musik lobi sederhana (arpeggio berulang)
  C.music = {
    start(kind) {
      this.stop(); if (S.muted) return;
      const scales = {
        lobby: [262, 330, 392, 494, 392, 330, 294, 349, 440, 523, 440, 349],
        think: [220, 262, 330, 262, 247, 294, 349, 294]
      };
      const notes = scales[kind] || scales.lobby; let i = 0;
      const step = kind === "think" ? 300 : 260;
      S.musicTimer = setInterval(() => {
        const f = notes[i % notes.length];
        tone(f, 0.22, "triangle", kind === "think" ? 0.035 : 0.05);
        if (i % 4 === 0) tone(f / 2, 0.35, "sine", 0.05);
        i++;
      }, step);
    },
    stop() { if (S.musicTimer) clearInterval(S.musicTimer); S.musicTimer = null; }
  };
  C.isMuted = () => S.muted;
  C.toggleMute = function () {
    S.muted = !S.muted; localStorage.setItem("kuis-muted", S.muted ? "1" : "0");
    if (S.muted) C.music.stop();
    return S.muted;
  };
  C.unlockAudio = () => ctx();

  // ---------- Konfeti ----------
  C.confetti = function (duration) {
    const cv = document.createElement("canvas");
    cv.className = "confetti"; document.body.appendChild(cv);
    const g = cv.getContext("2d");
    const resize = () => { cv.width = innerWidth; cv.height = innerHeight; };
    resize(); addEventListener("resize", resize);
    const cols = ["#ff3d5a", "#ffcc00", "#3ee6c1", "#59c3ff", "#b07bff", "#ff7ab6"];
    const P = Array.from({ length: 220 }, () => ({
      x: Math.random() * cv.width, y: -Math.random() * cv.height, w: 6 + Math.random() * 8, h: 8 + Math.random() * 10,
      vy: 2 + Math.random() * 4, vx: -2 + Math.random() * 4, r: Math.random() * 6, vr: -0.2 + Math.random() * 0.4,
      c: cols[Math.floor(Math.random() * cols.length)]
    }));
    const end = performance.now() + (duration || 6000);
    (function loop(now) {
      g.clearRect(0, 0, cv.width, cv.height);
      P.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (p.y > cv.height + 20 && now < end) { p.y = -20; p.x = Math.random() * cv.width; }
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
      });
      if (now < end + 4000) requestAnimationFrame(loop); else { cv.remove(); removeEventListener("resize", resize); }
    })(performance.now());
  };

  // ---------- Skor ----------
  // Benar: 500–1000 poin tergantung kecepatan, ×2 untuk soal bonus, + bonus beruntun.
  C.score = function (correct, elapsedMs, limitSec, bonus, streak) {
    if (!correct) return { base: 0, streakBonus: 0, total: 0 };
    const frac = Math.min(1, Math.max(0, elapsedMs / (limitSec * 1000)));
    let base = Math.round(1000 * (1 - frac / 2));
    if (bonus) base *= 2;
    const streakBonus = Math.min(Math.max(streak - 1, 0), 5) * 100;
    return { base, streakBonus, total: base + streakBonus };
  };

  window.KUIS = C;
})();
