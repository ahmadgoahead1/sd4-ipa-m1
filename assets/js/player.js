// Halaman pemain (HP siswa).
(function () {
  const K = window.KUIS, $ = K.$;
  const params = new URLSearchParams(location.search);
  let token = localStorage.getItem("kuis-token");
  if (!token) { token = "p" + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("kuis-token", token); }

  const S = { peer: null, conn: null, pin: null, name: "", avatar: localStorage.getItem("kuis-avatar") || K.AVATARS[0],
    game: null, qi: -1, timer: null, kicked: false, joined: false, reconnectTimer: null, connectTimeout: null, me: null };

  K.loadIce(); // ambil server TURN sejak halaman dibuka agar koneksi langsung siap
  document.body.dataset.theme = "indra";
  $("#deco").innerHTML = ART.deco("indra");

  // ---------- Form gabung ----------
  $("#in-pin").value = (params.get("pin") || "").replace(/\D/g, "").slice(0, 6);
  $("#in-name").value = localStorage.getItem("kuis-name") || "";
  $("#avatars").innerHTML = K.AVATARS.map(a => `<button type="button" data-a="${a}" class="${a === S.avatar ? "sel" : ""}">${a}</button>`).join("");
  $("#avatars").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    S.avatar = b.dataset.a;
    [...$("#avatars").children].forEach(x => x.classList.toggle("sel", x === b));
  });
  $("#in-pin").addEventListener("input", e => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6); });
  if ($("#in-pin").value.length === 6) setTimeout(() => $("#in-name").focus(), 200);

  $("#btn-join").addEventListener("click", () => {
    K.unlockAudio();
    const pin = $("#in-pin").value.trim(), name = $("#in-name").value.trim();
    if (pin.length !== 6) return err("PIN harus 6 angka.");
    if (!name) return err("Tulis nama panggilanmu dulu.");
    S.pin = pin; S.name = name;
    localStorage.setItem("kuis-name", name); localStorage.setItem("kuis-avatar", S.avatar);
    connect();
  });
  [$("#in-pin"), $("#in-name")].forEach(i => i.addEventListener("keydown", e => { if (e.key === "Enter") $("#btn-join").click(); }));
  function err(t) { $("#join-err").textContent = t; K.show("p-join"); }

  // ---------- Koneksi ----------
  function connect() {
    clearTimeout(S.reconnectTimer); clearTimeout(S.connectTimeout);
    K.show("p-connect");
    $("#connect-sub").textContent = S.joined ? "Koneksi terputus, menyambung ulang…" : "Pastikan PIN sama dengan di layar guru";
    const go = () => {
      const conn = S.peer.connect(K.PEER_PREFIX + S.pin, { reliable: true });
      S.conn = conn;
      S.connectTimeout = setTimeout(() => {
        if (!conn.open) { try { conn.close(); } catch (e) {} retryOrFail("Tidak bisa terhubung. Periksa PIN dan internet, lalu coba lagi."); }
      }, 20000);
      conn.on("open", () => {
        clearTimeout(S.connectTimeout);
        conn.send({ t: "join", token, name: S.name, avatar: S.avatar });
      });
      conn.on("data", onData);
      conn.on("close", () => { if (S.conn === conn) lost(); });
      conn.on("error", () => { if (S.conn === conn) lost(); });
    };
    if (S.peer && !S.peer.destroyed && S.peer.open) return go();
    if (S.peer) { try { S.peer.destroy(); } catch (e) {} }
    K.loadIce().then(() => {
    if (!S.joined && K.turnStatus !== "off") $("#connect-sub").textContent = "Pastikan PIN sama dengan di layar guru · " + K.turnLabel();
    S.peer = new Peer(K.PEER_OPTS);
    S.peer.on("open", go);
    S.peer.on("error", e => {
      console.warn("peer error", e.type);
      if (e.type === "peer-unavailable") retryOrFail("PIN " + S.pin + " tidak ditemukan. Periksa lagi PIN di layar guru.");
      else if (["network", "server-error", "socket-error", "socket-closed"].includes(e.type)) retryOrFail("Gagal terhubung ke server. Periksa internet.");
    });
    S.peer.on("disconnected", () => { if (!S.peer.destroyed) setTimeout(() => S.peer && !S.peer.destroyed && S.peer.reconnect(), 1000); });
    });
  }
  function retryOrFail(msg) {
    clearTimeout(S.connectTimeout);
    if (S.joined && !S.kicked) { S.reconnectTimer = setTimeout(connect, 2500); $("#connect-sub").textContent = "Menyambung ulang…"; }
    else err(msg);
  }
  function lost() {
    if (S.kicked) return;
    clearInterval(S.timer);
    if (S.joined) { K.show("p-connect"); $("#connect-sub").textContent = "Koneksi terputus, menyambung ulang…"; S.reconnectTimer = setTimeout(connect, 2000); }
  }

  // ---------- Pesan dari layar guru ----------
  function meBadge() { return `<span style="font-size:1.6rem">${S.me.avatar}</span>${K.esc(S.me.name)}`; }

  function onData(m) {
    if (!m || typeof m !== "object") return;
    switch (m.t) {
      case "welcome":
        S.joined = true; S.me = { name: m.name, avatar: m.avatar }; S.game = m.game;
        document.body.dataset.theme = m.game.theme; $("#deco").innerHTML = ART.deco(m.game.theme);
        document.title = m.game.title;
        $("#me-1").innerHTML = meBadge();
        $("#wait-mascot").innerHTML = ART.mascot(m.game.mascot, "idle");
        $("#wait-text").textContent = "Kamu sudah masuk! 🎉";
        $("#wait-sub").textContent = m.game.title + " · lihat namamu di layar. Tunggu guru memulai.";
        $("#wait-score").style.display = "none";
        K.show("p-wait");
        if (navigator.vibrate) navigator.vibrate(60);
        break;
      case "wait":
        clearInterval(S.timer);
        $("#wait-text").textContent = m.text;
        $("#wait-sub").textContent = "";
        if (typeof m.score === "number") { $("#wait-score").style.display = ""; $("#wait-score").textContent = "Skor: " + K.fmt(m.score); }
        $("#wait-mascot").innerHTML = ART.mascot(S.game ? S.game.mascot : "indra", "think");
        K.show("p-wait");
        break;
      case "lobby":
        $("#wait-text").textContent = "Main lagi! 🔁"; $("#wait-sub").textContent = "Tunggu guru memulai."; $("#wait-score").style.display = "none";
        K.show("p-wait");
        break;
      case "q": showQ(m); break;
      case "ack": clearInterval(S.timer); K.show("p-locked"); break;
      case "res": showRes(m); break;
      case "end": showEnd(m); break;
      case "kicked":
        S.kicked = true; clearInterval(S.timer); K.show("p-kicked");
        try { S.peer.destroy(); } catch (e) {}
        break;
    }
  }

  function showQ(m) {
    S.qi = m.qi;
    $("#pa-num").textContent = (m.qi + 1) + "/" + m.n;
    $("#pa-bonus").style.display = m.bonus ? "" : "none";
    $("#pa-text").textContent = m.text;
    const box = $("#pa-opts");
    box.className = "p-opts" + (m.tf ? " tf" : "");
    box.innerHTML = m.opts.map((t, k) => {
      const cls = m.tf ? "tf" + k : "c" + k, ico = m.tf ? ART.tfIcons[k] : ART.icons[k];
      return `<button class="p-opt ${cls}" data-k="${k}"><span class="ico">${ico}</span><span>${K.esc(t)}</span></button>`;
    }).join("");
    K.show("p-answer");
    const end = Date.now() + m.left;
    clearInterval(S.timer);
    const tick = () => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      $("#pa-timer").textContent = s;
      if (s <= 0) { clearInterval(S.timer); }
    };
    tick(); S.timer = setInterval(tick, 250);
  }
  $("#pa-opts").addEventListener("click", e => {
    const b = e.target.closest(".p-opt"); if (!b || !S.conn || !S.conn.open) return;
    [...$("#pa-opts").children].forEach(x => { x.disabled = true; if (x !== b) x.style.opacity = .35; });
    if (navigator.vibrate) navigator.vibrate(40);
    S.conn.send({ t: "answer", qi: S.qi, choice: Number(b.dataset.k) });
  });

  function showRes(m) {
    clearInterval(S.timer);
    const el = $("#p-result");
    el.classList.toggle("good", m.correct); el.classList.toggle("bad", !m.correct);
    $("#res-mascot").innerHTML = ART.mascot(S.game.mascot, m.correct ? "happy" : "sad");
    $("#res-verdict").textContent = m.correct ? ["Benar! 🎉", "Mantap! ✨", "Hebat! 🔥", "Tepat! 💯"][Math.floor(Math.random() * 4)] : (m.answered ? "Belum tepat 😅" : "Waktu habis ⏰");
    $("#res-pts").textContent = m.correct ? "+" + K.fmt(m.gained) : "+0";
    $("#res-streak").textContent = m.correct && m.streak >= 2 ? `🔥 Beruntun ${m.streak}×  (bonus +${m.streakBonus})` : (m.correct ? "" : "Jawaban: " + m.answer);
    $("#res-x").textContent = m.x;
    $("#res-x").style.display = m.x ? "" : "none";
    $("#res-rank").innerHTML = meBadge() + ` · #${m.rank} dari ${m.of} · ${K.fmt(m.score)} poin`;
    K.show("p-result");
    m.correct ? K.sfx.correct() : K.sfx.wrong();
    if (navigator.vibrate) navigator.vibrate(m.correct ? [40, 60, 40] : 250);
  }

  function showEnd(m) {
    clearInterval(S.timer);
    const medal = ["🥇", "🥈", "🥉"][m.rank - 1];
    $("#end-av").textContent = medal || S.me.avatar;
    $("#end-rank").textContent = "Peringkat " + m.rank + " dari " + m.of;
    $("#end-score").textContent = `${K.fmt(m.score)} poin · ${m.correct} dari ${m.total} benar`;
    const pct = m.correct / m.total;
    $("#end-msg").textContent = pct >= 0.85 ? "Luar biasa! Kamu menguasai bab ini. 🌟" : pct >= 0.6 ? "Bagus! Ulangi bagian yang masih keliru, ya. 👍" : "Tetap semangat! Baca lagi materinya, lalu coba lagi. 💪";
    K.show("p-end");
    if (m.rank <= 3) K.confetti(5000);
  }
})();
