// Layar guru (host): mengatur lobi, soal, penilaian, klasemen, dan podium.
(function () {
  const K = window.KUIS, $ = K.$, $$ = K.$$;
  const params = new URLSearchParams(location.search);
  const game = (window.GAMES || {})[params.get("g")];
  if (!game) { location.href = "index.html"; return; }

  // ---------- Status ----------
  const S = {
    pin: null, peer: null, phase: "lobby", qi: -1, qs: [], qStart: 0, timerId: null, autoId: null,
    players: new Map(),   // id -> {id,name,avatar,score,prev,streak,correct,conn,online,ans:[]}
    answers: new Map(),   // id -> {choice, ms}
    teamMode: false, teams: [], teamCorrect: new Set(), endArmed: 0
  };

  // ---------- Persiapan tampilan ----------
  document.title = game.title + " · Layar Guru";
  K.applyTheme(game);
  $("#game-title").textContent = game.title;
  $("#game-sub").textContent = game.subtitle;
  $("#lobby-mascot").innerHTML = ART.mascot(game.mascot, "idle");
  $("#btn-mute").textContent = K.isMuted() ? "🔇" : "🔊";

  function prepareQuestions() {
    S.qs = game.questions.map((q, i) => {
      let opts;
      if (q.tf) opts = q.o.map((t, k) => ({ text: t, correct: k === q.a }));
      else opts = K.shuffle(q.o.map((t, k) => ({ text: t, correct: k === 0 })));
      return { i, text: q.q, opts, tf: !!q.tf, time: q.t || 20, bonus: !!q.bonus, img: q.img, pic: q.pic, x: q.x };
    });
  }
  prepareQuestions();

  // ---------- Jaringan (PeerJS) ----------
  const joinBase = new URL("play.html", location.href).href;
  function newPin() { return String(Math.floor(100000 + Math.random() * 900000)); }

  function setStatus(cls, text) { const el = $("#net-status"); el.className = "net-status " + cls; el.textContent = text; }

  function renderJoin() {
    $("#pin").textContent = S.pin;
    $("#q-pin").textContent = "PIN " + S.pin;
    const shown = joinBase.replace(/^https?:\/\//, "");
    $("#join-url").textContent = shown;
    try {
      const qr = qrcode(0, "M"); qr.addData(joinBase + "?pin=" + S.pin); qr.make();
      $("#qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch (e) { $("#qr").textContent = "QR"; }
  }

  let retryCount = 0;
  function startPeer(pin) {
    S.pin = pin; sessionStorage.setItem("kuis-pin-" + game.id, pin); renderJoin();
    if (S.peer) { try { S.peer.destroy(); } catch (e) {} }
    setStatus("wait", "Menyiapkan ruang permainan…");
    let peer;
    try { peer = new Peer(K.PEER_PREFIX + pin, K.PEER_OPTS); }
    catch (e) { setStatus("err", "PeerJS gagal dimuat. Periksa koneksi internet, atau pakai Mode Tim."); return; }
    S.peer = peer;
    peer.on("open", () => { retryCount = 0; setStatus("ok", "● Siap! Siswa sudah bisa bergabung." + (K.turnStatus === "fail" ? " (TURN gagal dimuat, cek internet / turn-config.js)" : K.turnStatus !== "off" ? " (" + K.turnLabel() + ")" : "")); updateStartBtn(); });
    peer.on("connection", conn => {
      conn.on("data", msg => onData(conn, msg));
      conn.on("close", () => onClose(conn));
      conn.on("error", () => onClose(conn));
    });
    peer.on("disconnected", () => {
      setStatus("wait", "Koneksi ke server terputus, mencoba lagi…");
      setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500);
    });
    peer.on("error", err => {
      console.warn("peer error", err.type, err);
      if (err.type === "unavailable-id") {
        // PIN masih "tersimpan" di server (mis. setelah halaman dimuat ulang). Coba lagi sebentar, lalu ganti PIN.
        if (retryCount++ < 3) setTimeout(() => startPeer(pin), 2500);
        else { retryCount = 0; startPeer(newPin()); }
      } else if (["network", "server-error", "socket-error", "socket-closed"].includes(err.type)) {
        setStatus("err", "Tidak bisa terhubung ke server. Mencoba lagi… (bisa juga pakai Mode Tim)");
        setTimeout(() => { if (S.peer === peer) startPeer(pin); }, 4000);
      }
    });
  }
  K.loadIce().then(() => startPeer(sessionStorage.getItem("kuis-pin-" + game.id) || newPin()));

  function send(p, msg) { if (p.conn && p.conn.open) { try { p.conn.send(msg); } catch (e) {} } }
  function broadcast(msg) { S.players.forEach(p => send(p, msg)); }

  function cleanName(n) {
    n = String(n || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
    return n || "Pemain";
  }

  function onData(conn, msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.t === "join") {
      const id = String(msg.token || conn.peer).slice(0, 40);
      let p = S.players.get(id);
      if (p) {
        if (p.conn && p.conn !== conn) { try { p.conn.close(); } catch (e) {} }
        p.conn = conn; p.online = true;
      } else {
        let name = cleanName(msg.name), base = name, k = 2;
        const taken = n => [...S.players.values()].some(q => q.name.toLowerCase() === n.toLowerCase());
        while (taken(name)) name = base.slice(0, 13) + " " + k++;
        const avatar = K.AVATARS.includes(msg.avatar) ? msg.avatar : K.AVATARS[Math.floor(Math.random() * K.AVATARS.length)];
        p = { id, name, avatar, score: 0, prev: 0, streak: 0, correct: 0, conn, online: true, ans: [], gain: 0 };
        S.players.set(id, p);
        if (S.phase === "lobby") K.sfx.join();
      }
      conn._pid = id;
      send(p, { t: "welcome", name: p.name, avatar: p.avatar, score: p.score,
        game: { id: game.id, title: game.title, subtitle: game.subtitle, theme: game.theme, mascot: game.mascot }, total: S.qs.length });
      syncPlayer(p);
      renderPlayers();
    } else if (msg.t === "answer") {
      const p = S.players.get(conn._pid);
      if (!p || S.phase !== "question" || msg.qi !== S.qi || S.answers.has(p.id)) return;
      const choice = Number(msg.choice);
      if (!(choice >= 0 && choice < S.qs[S.qi].opts.length)) return;
      S.answers.set(p.id, { choice, ms: performance.now() - S.qStart });
      send(p, { t: "ack", qi: S.qi });
      $("#ans-n").textContent = S.answers.size;
      K.sfx.tick();
      const online = [...S.players.values()].filter(x => x.online).length;
      if (S.answers.size >= online && online > 0) setTimeout(() => { if (S.phase === "question") reveal(); }, 400);
    }
  }

  function onClose(conn) {
    const p = S.players.get(conn._pid);
    if (p && p.conn === conn) { p.online = false; p.conn = null; renderPlayers(); }
  }

  function syncPlayer(p) {
    if (S.phase === "question") {
      if (!S.answers.has(p.id)) sendQuestion(p);
      else send(p, { t: "ack", qi: S.qi });
    } else if (S.phase === "end") sendEnd(p);
    else if (S.phase !== "lobby") send(p, { t: "wait", text: "Bersiap untuk soal berikutnya…", score: p.score });
  }

  function qPayload() {
    const q = S.qs[S.qi];
    const left = Math.max(0, q.time * 1000 - (performance.now() - S.qStart));
    return { t: "q", qi: S.qi, n: S.qs.length, text: q.text, opts: q.opts.map(o => o.text), tf: q.tf, time: q.time, left: Math.round(left), bonus: q.bonus };
  }
  function sendQuestion(p) { send(p, qPayload()); }

  // ---------- Lobi ----------
  function renderPlayers() {
    const box = $("#players");
    const list = [...S.players.values()];
    $("#player-count").textContent = list.filter(p => p.online).length + " pemain";
    if (!list.length) box.innerHTML = '<div class="empty-hint">Menunggu pemain bergabung… 👀</div>';
    else box.innerHTML = list.map(p => `<span class="player-chip ${p.online ? "" : "off"}" data-id="${K.esc(p.id)}" title="Klik untuk mengeluarkan"><span class="av">${p.avatar}</span>${K.esc(p.name)}</span>`).join("");
    updateStartBtn();
  }
  $("#players").addEventListener("click", e => {
    const chip = e.target.closest(".player-chip"); if (!chip) return;
    const p = S.players.get(chip.dataset.id); if (!p) return;
    send(p, { t: "kicked" });
    setTimeout(() => { try { p.conn && p.conn.close(); } catch (err) {} }, 300);
    S.players.delete(p.id); renderPlayers();
  });

  function updateStartBtn() {
    const ok = S.teamMode ? true : [...S.players.values()].some(p => p.online);
    $("#btn-start").disabled = !ok;
  }

  const TEAM_AV = ["🦁", "🐬", "🦉", "🐯", "🦄", "🐢"];
  function renderTeams() {
    const n = Math.min(6, Math.max(2, Number($("#team-n").value) || 4));
    S.teams = Array.from({ length: n }, (_, i) => ({ id: "team" + i, name: "Tim " + (i + 1), avatar: TEAM_AV[i], score: 0, prev: 0, streak: 0, correct: 0, online: true, ans: [], gain: 0 }));
    $("#team-preview").innerHTML = S.teams.map(t => `<div class="team-card">${t.avatar} ${t.name}</div>`).join("");
  }
  $("#opt-team").addEventListener("change", e => {
    S.teamMode = e.target.checked; document.body.classList.toggle("team-mode", S.teamMode);
    if (S.teamMode) renderTeams();
    updateStartBtn();
  });
  $("#team-n").addEventListener("input", renderTeams);

  // ---------- Alur permainan ----------
  const auto = () => $("#opt-auto").checked && !S.teamMode;
  function contestants() { return S.teamMode ? S.teams : [...S.players.values()]; }
  function clearTimers() { clearInterval(S.timerId); clearTimeout(S.autoId); S.timerId = S.autoId = null; }

  $("#btn-start").addEventListener("click", () => { K.unlockAudio(); K.music.stop(); nextQuestion(); });
  // musik lobi dimulai setelah interaksi pertama (aturan browser)
  document.addEventListener("pointerdown", function once() {
    K.unlockAudio(); if (S.phase === "lobby") K.music.start("lobby");
    document.removeEventListener("pointerdown", once);
  });

  function dots() {
    return S.qs.map((q, i) => `<i class="${i < S.qi ? "done" : i === S.qi ? "now" : ""} ${q.bonus ? "bonus" : ""}"></i>`).join("");
  }

  function nextQuestion() {
    clearTimers();
    S.qi++;
    if (S.qi >= S.qs.length) return finish();
    const q = S.qs[S.qi];
    S.phase = "intro";
    $("#intro-num").textContent = "Soal " + (S.qi + 1);
    $("#intro").classList.toggle("bonus", q.bonus);
    $("#intro-dots").innerHTML = dots();
    K.show("intro");
    q.bonus ? K.sfx.fanfare() : K.sfx.whoosh();
    S.players.forEach(p => send(p, { t: "wait", text: q.bonus ? "⭐ Soal bonus! Poin ×2" : "Siap-siap! Soal " + (S.qi + 1), score: p.score }));
    S.autoId = setTimeout(showQuestion, q.bonus ? 2600 : 1900);
  }

  function renderOpts(q) {
    $("#opts").style.gridTemplateColumns = q.tf ? "1fr 1fr" : "";
    $("#opts").innerHTML = q.opts.map((o, k) => {
      const cls = q.tf ? "tf" + k : "c" + k;
      const ico = q.tf ? ART.tfIcons[k] : ART.icons[k];
      return `<div class="opt ${cls}" data-k="${k}"><span class="ico">${ico}</span><span class="tx">${K.esc(o.text)}</span><span class="cnt">0</span><span class="bar-fill"></span></div>`;
    }).join("");
  }

  function showQuestion() {
    const q = S.qs[S.qi];
    S.phase = "question"; S.answers = new Map(); S.teamCorrect = new Set();
    $("#question").classList.remove("revealed");
    $("#q-progress").textContent = `Soal ${S.qi + 1}/${S.qs.length}`;
    $("#q-text").textContent = q.text;
    $("#q-bonus").style.display = q.bonus ? "" : "none";
    const img = q.img && ART.img[q.img];
    $("#q-img").style.display = img || q.pic ? "" : "none";
    $("#q-img").innerHTML = q.pic ? `<img src="assets/img/${q.pic}.png" alt="Gambar soal">` : img ? ART.img[q.img]() : "";
    renderOpts(q);
    $("#ans-n").textContent = "0";
    $("#answers-count span").textContent = "jawaban";
    $("#answers-count").style.display = S.teamMode ? "none" : "";
    $("#btn-next").style.display = S.teamMode ? "" : "none";
    $("#btn-next").textContent = "Tampilkan jawaban ▶";
    $("#teams-judge").innerHTML = '<span class="lab">Tim yang menjawab benar:</span>' +
      (S.teamMode ? S.teams.map(t => `<button class="team-toggle" data-id="${t.id}">${t.avatar} ${t.name}</button>`).join("") : "");
    K.show("question");
    K.music.start("think");
    S.qStart = performance.now();
    S.players.forEach(p => sendQuestion(p));
    const total = q.time * 1000, bar = $("#timer-bar"), C = 326.7;
    let lastSec = q.time + 1;
    bar.style.transition = "none"; bar.style.strokeDashoffset = 0; void bar.offsetWidth; bar.style.transition = "";
    const tickFn = () => {
      const left = Math.max(0, total - (performance.now() - S.qStart));
      const sec = Math.ceil(left / 1000);
      $("#timer-val").textContent = sec;
      bar.style.strokeDashoffset = C * (1 - left / total);
      $("#timer").classList.toggle("low", sec <= 5);
      if (sec !== lastSec) { if (sec <= 5 && sec > 0) K.sfx.urgent(); lastSec = sec; }
      if (left <= 0) reveal();
    };
    tickFn();
    S.timerId = setInterval(tickFn, 200);
  }

  function reveal() {
    if (S.phase !== "question") return;
    clearTimers(); K.music.stop();
    S.phase = "reveal";
    const q = S.qs[S.qi];
    const ci = q.opts.findIndex(o => o.correct);
    // hitung sebaran jawaban
    const counts = q.opts.map(() => 0);
    S.answers.forEach(a => counts[a.choice]++);
    const maxC = Math.max(1, ...counts);
    $$("#opts .opt").forEach((el, k) => {
      el.classList.add(k === ci ? "right" : "wrong");
      el.querySelector(".cnt").textContent = S.teamMode ? "" : counts[k];
      if (!S.teamMode) setTimeout(() => { el.querySelector(".bar-fill").style.width = (counts[k] / maxC * 100) + "%"; }, 100);
    });
    $("#x-text").innerHTML = `<b>Jawaban: ${K.esc(q.opts[ci].text)}.</b> ${K.esc(q.x || "")}`;
    $("#explain-mascot").innerHTML = ART.mascot(game.mascot, "happy");
    $("#question").classList.add("revealed");
    K.sfx.reveal();

    if (!S.teamMode) {
      // nilai pemain
      S.players.forEach(p => {
        p.prev = p.score;
        const a = S.answers.get(p.id);
        const right = !!a && a.choice === ci;
        p.streak = right ? p.streak + 1 : 0;
        const sc = K.score(right, a ? a.ms : 0, q.time, q.bonus, p.streak);
        p.gain = sc.total; p.score += sc.total; if (right) p.correct++;
        p.ans[S.qi] = a ? (right ? 1 : 0) : "";
        p._last = { right, answered: !!a, sc };
      });
      const ranked = ranking();
      ranked.forEach((p, idx) => {
        send(p, { t: "res", qi: S.qi, correct: p._last.right, answered: p._last.answered, gained: p.gain, streakBonus: p._last.sc.streakBonus,
          score: p.score, streak: p.streak, rank: idx + 1, of: ranked.length, answer: q.opts[ci].text, x: q.x || "" });
      });
      const nRight = [...S.players.values()].filter(p => p._last.right).length;
      $("#ans-n").textContent = nRight + "/" + S.players.size;
      $("#answers-count span").textContent = "benar";
    }
    $("#btn-next").style.display = "";
    $("#btn-next").textContent = S.qi + 1 >= S.qs.length ? "Lihat juara 🏆" : "Klasemen ▶";
    if (auto()) S.autoId = setTimeout(goBoard, 9000);
  }

  $("#teams-judge").addEventListener("click", e => {
    const b = e.target.closest(".team-toggle"); if (!b) return;
    const id = b.dataset.id;
    if (S.teamCorrect.has(id)) S.teamCorrect.delete(id); else { S.teamCorrect.add(id); K.sfx.correct(); }
    b.classList.toggle("on", S.teamCorrect.has(id));
  });

  function scoreTeams() {
    const q = S.qs[S.qi];
    S.teams.forEach(t => {
      t.prev = t.score;
      const right = S.teamCorrect.has(t.id);
      t.streak = right ? t.streak + 1 : 0;
      const base = right ? 1000 * (q.bonus ? 2 : 1) : 0;
      const sb = right ? Math.min(Math.max(t.streak - 1, 0), 5) * 100 : 0;
      t.gain = base + sb; t.score += t.gain; if (right) t.correct++;
      t.ans[S.qi] = right ? 1 : 0;
    });
  }

  function ranking() {
    return contestants().slice().sort((a, b) => b.score - a.score || b.correct - a.correct || a.name.localeCompare(b.name));
  }

  function onNext() {
    if (S.phase === "question" && S.teamMode) return reveal();
    if (S.phase === "question") return reveal();
    if (S.phase === "reveal") return goBoard();
    if (S.phase === "board") return nextQuestion();
  }
  $("#btn-next").addEventListener("click", onNext);
  $("#btn-board-next").addEventListener("click", onNext);

  function goBoard() {
    if (S.phase !== "reveal") return;
    clearTimers();
    if (S.teamMode) scoreTeams();
    if (S.qi + 1 >= S.qs.length) return finish();
    S.phase = "board";
    renderBoard();
    K.show("board");
    if (!S.teamMode) S.players.forEach(p => send(p, { t: "wait", text: "Lihat klasemen di layar! 👀", score: p.score }));
    const left = S.qs.length - S.qi - 1;
    $("#board-note").textContent = left === 3 ? "⭐ 3 soal terakhir adalah SOAL BONUS (poin ×2). Semua masih bisa menyalip!" : `Tersisa ${left} soal`;
    $("#btn-board-next").textContent = "Soal berikutnya ▶";
    if (auto()) S.autoId = setTimeout(nextQuestion, 5500);
  }

  function renderBoard() {
    const list = $("#board-list");
    const all = contestants();
    const before = all.slice().sort((a, b) => b.prev - a.prev || a.name.localeCompare(b.name));
    const after = ranking();
    const top = after.slice(0, 5);
    // tampilkan dulu urutan lama (pemain yang masuk top 5 saja), lalu animasikan ke urutan baru
    const shown = before.filter(p => top.includes(p));
    const rowHtml = p => `<div class="row" data-id="${K.esc(p.id)}"><span class="rk"></span><span class="av">${p.avatar}</span><span class="nm">${K.esc(p.name)}</span>
      <span class="streak">${p.streak >= 2 ? "🔥" + p.streak : ""}</span><span class="delta">${p.gain ? "+" + K.fmt(p.gain) : ""}</span><span class="sc">${K.fmt(p.prev)}</span></div>`;
    list.innerHTML = shown.map(rowHtml).join("");
    $$(".row", list).forEach((r, i) => r.querySelector(".rk").textContent = i + 1);
    setTimeout(() => {
      const rows = new Map($$(".row", list).map(r => [r.dataset.id, r]));
      const first = new Map([...rows].map(([id, r]) => [id, r.getBoundingClientRect().top]));
      top.forEach(p => list.appendChild(rows.get(p.id)));
      $$(".row", list).forEach((r, i) => {
        r.querySelector(".rk").textContent = i + 1;
        const dy = first.get(r.dataset.id) - r.getBoundingClientRect().top;
        r.style.transition = "none"; r.style.transform = `translateY(${dy}px)`;
        void r.offsetWidth; r.style.transition = ""; r.style.transform = "";
        const p = top.find(x => x.id === r.dataset.id);
        countUp(r.querySelector(".sc"), p.prev, p.score);
      });
      K.sfx.whoosh();
    }, 700);
    if (!top.length) list.innerHTML = '<div class="empty-hint">Belum ada pemain</div>';
  }

  function countUp(el, from, to) {
    const t0 = performance.now(), d = 900;
    (function f(now) {
      const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 3);
      el.textContent = K.fmt(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  }

  // ---------- Akhir ----------
  function sendEnd(p) {
    const r = ranking(); const idx = r.indexOf(p);
    send(p, { t: "end", rank: idx + 1, of: r.length, score: p.score, correct: p.correct, total: S.qs.length });
  }

  function finish() {
    clearTimers(); K.music.stop();
    if (S.phase === "reveal" && S.teamMode) scoreTeams();
    S.phase = "end";
    const r = ranking();
    S.players.forEach(p => sendEnd(p));
    ["#pod1", "#pod2", "#pod3"].forEach((sel, i) => {
      const p = r[i], el = $(sel);
      el.classList.remove("show");
      el.querySelector(".who").innerHTML = p ? `<span class="av">${p.avatar}</span><div class="nm">${K.esc(p.name)}</div><div class="sc">${K.fmt(p.score)} poin · ${p.correct} benar</div>` : "";
    });
    $("#rest-list").innerHTML = r.slice(3, 30).map((p, i) => `<span>${i + 4}. ${p.avatar} ${K.esc(p.name)} · ${K.fmt(p.score)}</span>`).join("");
    $("#podium-title").textContent = "🏆 Juara " + game.title + "!";
    K.show("podium");
    K.sfx.drum();
    setTimeout(() => $("#pod3").classList.add("show"), 600);
    setTimeout(() => $("#pod2").classList.add("show"), 1600);
    setTimeout(() => { $("#pod1").classList.add("show"); K.sfx.fanfare(); K.confetti(7000); }, 2800);
  }

  $("#btn-skip").addEventListener("click", () => {
    const now = Date.now();
    if (now - S.endArmed < 3000) { S.phase === "question" && reveal(); finish(); }
    else { S.endArmed = now; toast("Tekan \"Selesai\" sekali lagi untuk mengakhiri permainan sekarang"); }
  });

  $("#btn-again").addEventListener("click", () => {
    clearTimers();
    contestants().forEach(p => { p.score = p.prev = p.streak = p.correct = p.gain = 0; p.ans = []; });
    S.qi = -1; S.phase = "lobby"; prepareQuestions();
    broadcast({ t: "lobby" });
    renderPlayers(); K.show("lobby"); K.music.start("lobby");
  });

  $("#btn-csv").addEventListener("click", () => {
    const r = ranking();
    const head = ["Peringkat", "Nama", "Skor", "Jumlah benar"].concat(S.qs.map((_, i) => "S" + (i + 1)));
    const rows = r.map((p, i) => [i + 1, p.name, p.score, p.correct].concat(S.qs.map((_, k) => p.ans[k] === undefined ? "" : p.ans[k])));
    const csv = [head].concat(rows).map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `hasil-${game.id}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  });

  // ---------- Kontrol lain ----------
  function toast(t) {
    const el = document.createElement("div"); el.className = "toast"; el.textContent = t;
    document.body.appendChild(el); setTimeout(() => el.remove(), 2800);
  }
  $("#btn-mute").addEventListener("click", () => {
    const m = K.toggleMute(); $("#btn-mute").textContent = m ? "🔇" : "🔊";
    if (!m && S.phase === "lobby") K.music.start("lobby");
  });
  function fullscreen() { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); else document.exitFullscreen(); }
  $("#btn-full").addEventListener("click", fullscreen);
  document.addEventListener("keydown", e => {
    if (e.target.tagName === "INPUT") return;
    if (e.key === "m" || e.key === "M") $("#btn-mute").click();
    else if (e.key === "f" || e.key === "F") fullscreen();
    else if ([" ", "Enter", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      if (S.phase === "lobby") { if (!$("#btn-start").disabled) $("#btn-start").click(); }
      else if (S.phase === "question" && !S.teamMode) { /* tunggu waktu habis */ }
      else onNext();
    }
  });
  window.addEventListener("beforeunload", e => { if (S.phase !== "lobby" && S.phase !== "end") { e.preventDefault(); e.returnValue = ""; } });
})();
