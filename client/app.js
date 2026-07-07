/* KSP Crime Intelligence — client controller */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const API = (window.KSP_CONFIG && window.KSP_CONFIG.CRIME_API_URL) || "";
  const T = window.KSP_I18N;

  const state = {
    lang: "en",
    user: null,
    role: null,
    context: {},        // remembered filters for context-aware follow-ups
    history: [],         // {role, text} for PDF export
    audit: [],
    chart: null,
    net: null,
    backendOnline: false
  };

  // ---------- i18n ----------
  function applyLang(lang) {
    state.lang = lang;
    const t = T[lang];
    document.body.classList.toggle("lang-kn", lang === "kn");
    document.querySelectorAll(".lang-btn").forEach((b) => b.classList.toggle("active", b.dataset.lang === lang));
    // Login card
    $("loginTitle").textContent = t.login;
    $("loginSub").textContent = t.subtitle;
    $("lblOfficer").textContent = t.officer;
    $("lblRole").textContent = t.role;
    $("signinBtn").textContent = t.signin;
    const rs = $("roleSelect");
    rs.options[0].textContent = t.roles.investigator;
    rs.options[1].textContent = t.roles.analyst;
    rs.options[2].textContent = t.roles.admin;
    // App chrome
    $("appName").textContent = t.appName;
    $("appSub").textContent = t.subtitle;
    $("dashTitle").textContent = t.dashboard;
    $("stTotalLbl").textContent = t.totalFirs;
    $("stDistLbl").textContent = t.districts;
    $("stPersLbl").textContent = t.persons;
    $("stOpenLbl").textContent = t.open;
    $("sugTitle").textContent = t.suggestions;
    $("vizTitle").textContent = "Insight";
    $("explainTitle").textContent = t.explain;
    $("auditTitle").textContent = t.auditTrail;
    $("chatInput").placeholder = t.ask;
    $("sendBtn").textContent = t.send;
    $("exportBtn").textContent = "\u2B07 " + t.exportPdf;
    $("clearBtn").textContent = t.clear;
    if (state.user) renderSuggestions();
  }

  function renderSuggestions() {
    const t = T[state.lang];
    const wrap = $("suggestions");
    wrap.innerHTML = "";
    t.samples.forEach((s) => {
      const b = document.createElement("button");
      b.className = "chip";
      b.textContent = s;
      b.onclick = () => { $("chatInput").value = s; sendMessage(); };
      wrap.appendChild(b);
    });
  }

  // ---------- Auth ----------
  function login() {
    state.user = $("officerId").value.trim() || "KA-SCRB-0000";
    state.role = $("roleSelect").value;
    $("userId").textContent = state.user;
    $("userRole").textContent = T[state.lang].roles[state.role];
    $("loginOverlay").classList.add("hidden");
    $("app").classList.remove("hidden");
    loadStats();
    renderSuggestions();
    addBot(T[state.lang].welcome, null, null, false);
    checkBackend();
  }
  function logout() {
    state.user = null; state.context = {}; state.history = []; state.audit = [];
    $("chatLog").innerHTML = "";
    $("app").classList.add("hidden");
    $("loginOverlay").classList.remove("hidden");
  }

  // ---------- Backend ----------
  async function checkBackend() {
    if (!API) { setBackendPill(false); return; }
    try {
      const r = await fetch(API + "/health", { method: "GET" });
      state.backendOnline = r.ok;
    } catch (e) { state.backendOnline = false; }
    setBackendPill(state.backendOnline);
  }
  function setBackendPill(online) {
    const pill = $("backendPill");
    pill.textContent = online ? "Catalyst API" : "Local engine";
    pill.className = "pill " + (online ? "pill-ok" : "pill-warn");
  }

  async function ask(text) {
    if (API && state.backendOnline) {
      try {
        const r = await fetch(API + "/query", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, context: state.context, user: state.user, role: state.role })
        });
        if (r.ok) return await r.json();
      } catch (e) { /* fall through to local */ }
    }
    return window.KSP_ENGINE.answer(text, { context: state.context });
  }

  async function loadStats() {
    let s;
    if (API && state.backendOnline) {
      try { s = await (await fetch(API + "/stats")).json(); } catch (e) { /* ignore */ }
    }
    if (!s) s = window.KSP_ENGINE.stats();
    $("stTotal").textContent = s.total_crimes.toLocaleString("en-IN");
    $("stDistricts").textContent = s.districts;
    $("stPersons").textContent = s.total_persons;
    $("stOpen").textContent = s.open;
  }

  // ---------- Chat rendering ----------
  function mdBold(str) {
    const div = document.createElement("div");
    const parts = String(str).split(/(\*\*[^*]+\*\*)/g);
    parts.forEach((p) => {
      if (/^\*\*[^*]+\*\*$/.test(p)) {
        const b = document.createElement("strong");
        b.textContent = p.slice(2, -2);
        div.appendChild(b);
      } else {
        div.appendChild(document.createTextNode(p));
      }
    });
    return div;
  }

  function addUser(text) {
    state.history.push({ role: "user", text });
    const el = document.createElement("div");
    el.className = "msg user";
    el.textContent = text;
    $("chatLog").appendChild(el);
    scrollChat();
  }

  function addTyping() {
    const el = document.createElement("div");
    el.className = "msg bot typing-wrap";
    el.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';
    el.id = "typingMsg";
    $("chatLog").appendChild(el);
    scrollChat();
  }
  function removeTyping() { const t = $("typingMsg"); if (t) t.remove(); }

  function addBot(text, sample, intent, speakable) {
    state.history.push({ role: "assistant", text });
    const el = document.createElement("div");
    el.className = "msg bot";
    el.appendChild(mdBold(text));

    if (sample && sample.length) {
      const tbl = document.createElement("table");
      tbl.className = "sample-table";
      tbl.innerHTML = "<tr><th>FIR</th><th>Type</th><th>District</th><th>Date</th><th>Status</th></tr>" +
        sample.map((r) => `<tr><td>${r.fir}</td><td>${r.type}</td><td>${r.district}</td><td>${r.date}</td><td>${r.status}</td></tr>`).join("");
      el.appendChild(tbl);
    }

    const meta = document.createElement("div");
    meta.className = "msg-meta";
    if (intent) { const tag = document.createElement("span"); tag.className = "msg-tag"; tag.textContent = intent; meta.appendChild(tag); }
    if (speakable !== false) {
      const sp = document.createElement("button");
      sp.className = "speak-btn";
      sp.title = T[state.lang].speak;
      sp.textContent = "🔊";
      sp.onclick = () => speak(text);
      meta.appendChild(sp);
    }
    el.appendChild(meta);
    $("chatLog").appendChild(el);
    scrollChat();
  }

  function scrollChat() { const l = $("chatLog"); l.scrollTop = l.scrollHeight; }

  // ---------- Main flow ----------
  async function sendMessage() {
    const input = $("chatInput");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    addUser(text);
    addTyping();

    const result = await ask(text);
    removeTyping();

    addBot(result.text, result.sample, result.intent, true);
    if (result.newContext) state.context = result.newContext;
    renderExplain(result.explain || []);
    renderViz(result.viz);
    pushAudit(text, result);
  }

  function renderExplain(steps) {
    const list = $("explainList");
    list.innerHTML = "";
    if (!steps.length) { list.innerHTML = '<li class="muted">No trace.</li>'; return; }
    steps.forEach((s) => { const li = document.createElement("li"); li.appendChild(mdBold(s)); list.appendChild(li); });
  }

  function pushAudit(query, result) {
    const item = {
      query,
      intent: result.intent,
      filters: result.filters,
      user: state.user,
      role: state.role,
      at: new Date().toLocaleTimeString()
    };
    state.audit.unshift(item);
    const log = $("auditLog");
    log.innerHTML = state.audit.slice(0, 30).map((a) =>
      `<div class="audit-item"><div class="q">${escapeHtml(a.query)}</div><div class="meta">${a.at} · ${a.user} (${a.role}) · intent: ${a.intent}</div></div>`
    ).join("");
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  // ---------- Visualization ----------
  function resetViz() {
    $("vizArea").querySelector(".viz-empty") && ($("vizArea").querySelector(".viz-empty").style.display = "none");
    if (state.chart) { state.chart.destroy(); state.chart = null; }
    if (state.net) { state.net.destroy(); state.net = null; }
    $("chartCanvas").classList.add("hidden");
    $("networkArea").classList.add("hidden");
  }

  function renderViz(viz) {
    if (!viz) return;
    resetViz();
    $("vizTitle").textContent = viz.title || "Insight";
    if (viz.type === "network") return renderNetwork(viz);
    $("chartCanvas").classList.remove("hidden");
    const ctx = $("chartCanvas").getContext("2d");
    Chart.defaults.color = "#93a0c7";
    Chart.defaults.borderColor = "#26315e";

    if (viz.type === "line") {
      state.chart = new Chart(ctx, {
        type: "line",
        data: {
          labels: viz.labels,
          datasets: [{
            label: "Incidents",
            data: viz.values,
            borderColor: "#f5a623",
            backgroundColor: "rgba(245,166,35,.15)",
            fill: true, tension: .3, pointRadius: 3
          }]
        },
        options: chartOpts(false)
      });
    } else {
      const data = viz.data || [];
      state.chart = new Chart(ctx, {
        type: "bar",
        data: {
          labels: data.map((d) => d.name),
          datasets: [{ label: "Count", data: data.map((d) => d.count), backgroundColor: "#4f7cff", borderRadius: 6 }]
        },
        options: chartOpts(viz.type === "hotspot")
      });
    }
  }

  function chartOpts(horizontal) {
    return {
      indexAxis: horizontal ? "y" : "x",
      responsive: true,
      plugins: { legend: { display: false } },
      scales: { x: { grid: { color: "#26315e" } }, y: { grid: { color: "#26315e" } } }
    };
  }

  function renderNetwork(viz) {
    $("networkArea").classList.remove("hidden");
    const gangColors = { "Silent Rider Gang": "#f87171", "KR Market Ring": "#f5a623", "Northside Crew": "#34d399", "Cyber Cell-7": "#4f7cff", "Highway Hawks": "#c084fc", None: "#64748b" };
    const kp = viz.nodes[0];
    const nodes = viz.nodes.map((n) => ({
      id: n.id,
      label: n.label,
      value: n.degree + 1,
      color: gangColors[n.gang] || "#64748b",
      borderWidth: n.id === (kp && kp.id) ? 4 : 1,
      title: `${n.label}\nGang: ${n.gang}\nDistrict: ${n.district}\nLinks: ${n.degree} · Cases: ${n.cases}`
    }));
    const data = { nodes: new vis.DataSet(nodes), edges: new vis.DataSet(viz.edges.map((e) => ({ from: e.from, to: e.to }))) };
    const options = {
      nodes: { shape: "dot", font: { color: "#e8ecf7", size: 12 }, scaling: { min: 6, max: 26 } },
      edges: { color: { color: "#3a4680", highlight: "#f5a623" }, smooth: { type: "continuous" } },
      physics: { stabilization: true, barnesHut: { gravitationalConstant: -3000, springLength: 120 } },
      interaction: { hover: true, tooltipDelay: 100 }
    };
    state.net = new vis.Network($("networkArea"), data, options);
  }

  // ---------- Voice ----------
  let recognition = null;
  function initVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { $("micBtn").disabled = true; $("micBtn").title = "Voice not supported in this browser"; return; }
    recognition = new SR();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      $("chatInput").value = transcript;
      stopListening();
      sendMessage();
    };
    recognition.onend = stopListening;
    recognition.onerror = stopListening;
  }
  function startListening() {
    if (!recognition) return;
    recognition.lang = state.lang === "kn" ? "kn-IN" : "en-IN";
    try { recognition.start(); } catch (e) { return; }
    $("micBtn").classList.add("listening");
    $("micStatus").textContent = T[state.lang].listening;
  }
  function stopListening() {
    $("micBtn").classList.remove("listening");
    $("micStatus").textContent = "";
  }
  let listening = false;
  function toggleMic() {
    listening = !listening;
    if (listening) startListening(); else { recognition && recognition.stop(); stopListening(); }
  }

  function speak(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const clean = text.replace(/\*\*/g, "").replace(/•/g, "");
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = state.lang === "kn" ? "kn-IN" : "en-IN";
    window.speechSynthesis.speak(u);
  }

  // ---------- PDF export ----------
  function exportPdf() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const W = doc.internal.pageSize.getWidth();
    let y = 50;

    doc.setFillColor(11, 16, 32); doc.rect(0, 0, W, 80, "F");
    doc.setTextColor(245, 166, 35); doc.setFontSize(18); doc.setFont(undefined, "bold");
    doc.text("KSP Crime Intelligence — Conversation Report", 40, 45);
    doc.setTextColor(180, 190, 220); doc.setFontSize(10); doc.setFont(undefined, "normal");
    doc.text(`Officer: ${state.user}  |  Role: ${state.role}  |  Generated: ${new Date().toLocaleString()}`, 40, 65);
    y = 110;

    doc.setTextColor(30, 30, 30);
    state.history.forEach((m) => {
      const isUser = m.role === "user";
      const label = isUser ? `Investigator (${state.user})` : "Assistant";
      const text = m.text.replace(/\*\*/g, "");
      doc.setFont(undefined, "bold"); doc.setFontSize(10);
      doc.setTextColor(isUser ? 79 : 20, isUser ? 124 : 20, isUser ? 255 : 20);
      doc.text(label, 40, y); y += 14;
      doc.setFont(undefined, "normal"); doc.setTextColor(40, 40, 40); doc.setFontSize(11);
      const lines = doc.splitTextToSize(text, W - 80);
      lines.forEach((ln) => { if (y > 780) { doc.addPage(); y = 50; } doc.text(ln, 40, y); y += 15; });
      y += 8;
    });

    if (state.audit.length) {
      if (y > 680) { doc.addPage(); y = 50; }
      doc.setFont(undefined, "bold"); doc.setFontSize(12); doc.setTextColor(20, 20, 20);
      doc.text("Audit Trail", 40, y); y += 18;
      doc.setFont(undefined, "normal"); doc.setFontSize(9); doc.setTextColor(90, 90, 90);
      state.audit.slice().reverse().forEach((a) => {
        if (y > 800) { doc.addPage(); y = 50; }
        doc.text(`${a.at} · ${a.user} (${a.role}) · intent:${a.intent} · "${a.query}"`, 40, y); y += 13;
      });
    }

    doc.save(`KSP_Crime_Report_${Date.now()}.pdf`);
  }

  // ---------- Wire up ----------
  function init() {
    applyLang("en");
    initVoice();
    $("signinBtn").onclick = login;
    $("officerId").addEventListener("keydown", (e) => { if (e.key === "Enter") login(); });
    $("logoutBtn").onclick = logout;
    document.querySelectorAll(".lang-btn").forEach((b) => b.onclick = () => applyLang(b.dataset.lang));
    $("sendBtn").onclick = sendMessage;
    $("chatInput").addEventListener("keydown", (e) => { if (e.key === "Enter") sendMessage(); });
    $("micBtn").onclick = toggleMic;
    $("exportBtn").onclick = exportPdf;
    $("clearBtn").onclick = () => { $("chatLog").innerHTML = ""; state.history = []; state.context = {}; addBot(T[state.lang].welcome, null, null, false); };
  }

  document.addEventListener("DOMContentLoaded", init);
})();
