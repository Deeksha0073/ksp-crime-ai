(function () {
  "use strict";
  const API = (window.KSP_CONFIG && window.KSP_CONFIG.CRIME_API_URL) || "";
  const A = window.KSP_ANALYTICS;
  const charts = {};
  let map, markers = [], net;

  function filters() {
    return {
      district: document.getElementById("districtFilter").value || undefined,
      year: document.getElementById("yearFilter").value || undefined
    };
  }

  async function fetchJson(path) {
    if (!API) return null;
    try { const r = await fetch(API + path); return r.ok ? r.json() : null; } catch (e) { return null; }
  }

  async function loadDashboard() {
    const f = filters();
    const qs = new URLSearchParams();
    if (f.district) qs.set("district", f.district);
    if (f.year) qs.set("year", f.year);
    let data = await fetchJson("/dashboard?" + qs);
    if (!data) data = A.dashboard(f);
    document.getElementById("sourcePill").textContent = data && API ? "Catalyst API" : "Local engine";
    document.getElementById("sourcePill").classList.toggle("ok", !!API);
    renderKPIs(data);
    renderMap(data.hotspots, f.district);
    renderTrend(data.trend);
    renderAlerts(data.anomalies);
    renderRisk(data.risk_scores);
    renderSocio(data.socio_economic);
    renderPatterns(data.patterns);
    renderOffenders(data.repeat_offenders);
    if (f.district) renderDrilldown(A.districtDrilldown(f.district));
    renderNetwork(document.getElementById("gangFilter").value);
  }

  function renderKPIs(d) {
    const s = d.stats;
    document.getElementById("kTotal").textContent = s.total_crimes;
    document.getElementById("kDistricts").textContent = s.districts;
    document.getElementById("kOpen").textContent = s.open;
    document.getElementById("kSolved").textContent = s.solved;
    document.getElementById("kAlerts").textContent = d.anomalies.length;
  }

  function renderMap(hotspots, selected) {
    if (!map) {
      map = L.map("map").setView([14.5, 76.5], 7);
      L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", { attribution: "© OSM" }).addTo(map);
    }
    markers.forEach((m) => map.removeLayer(m));
    markers = [];
    const max = hotspots[0] ? hotspots[0].count : 1;
    hotspots.forEach((h) => {
      const r = 8 + (h.count / max) * 22;
      const col = h.name === selected ? "#f5a623" : "#00d4aa";
      const m = L.circleMarker([h.lat, h.lng], { radius: r, fillColor: col, color: "#fff", weight: 1, fillOpacity: 0.75 })
        .bindPopup("<b>" + h.name + "</b><br>" + h.count + " incidents<br><i>Click to drill down</i>")
        .addTo(map);
      m.on("click", () => {
        document.getElementById("districtFilter").value = h.name;
        loadDashboard();
      });
      markers.push(m);
    });
  }

  function renderTrend(t) {
    const ctx = document.getElementById("trendChart");
    if (charts.trend) charts.trend.destroy();
    Chart.defaults.color = "#8b97bc";
    charts.trend = new Chart(ctx, {
      type: "line",
      data: { labels: t.labels, datasets: [{ label: "Incidents", data: t.values, borderColor: "#00d4aa", backgroundColor: "rgba(0,212,170,.12)", fill: true, tension: 0.3 }] },
      options: { responsive: true, plugins: { legend: { display: false } }, scales: { x: { grid: { color: "#243056" } }, y: { grid: { color: "#243056" } } } }
    });
  }

  function renderAlerts(alerts) {
    const el = document.getElementById("alertList");
    if (!alerts.length) { el.innerHTML = '<div class="hint">No anomalies detected in current scope.</div>'; return; }
    el.innerHTML = alerts.map((a) => '<div class="alert-item ' + a.severity + " " + a.type + '"><strong>' + a.period + '</strong> · ' + a.message + '</div>').join("");
  }

  function renderRisk(scores) {
    document.getElementById("riskList").innerHTML = scores.map((r) =>
      '<div class="risk-row"><span style="width:120px">' + r.district + '</span><div class="risk-bar-wrap"><div class="risk-bar" style="width:' + r.score + '%"></div></div><span class="risk-tag ' + r.level + '">' + r.level + '</span><span>' + r.score + '</span></div>'
    ).join("");
  }

  function renderSocio(s) {
    document.getElementById("socioInsight").textContent = s.insight + " Avg property loss: ₹" + s.avg_property_loss_inr.toLocaleString("en-IN") + " · Cyber share: " + s.cybercrime_share + "% · Youth victims: " + s.youth_victim_share + "%";
    const ctx = document.getElementById("socioChart");
    if (charts.socio) charts.socio.destroy();
    charts.socio = new Chart(ctx, {
      type: "doughnut",
      data: { labels: s.by_age.map((x) => x.name), datasets: [{ data: s.by_age.map((x) => x.count), backgroundColor: ["#00d4aa", "#4f7cff", "#f5a623", "#f87171", "#c084fc"] }] },
      options: { responsive: true, plugins: { legend: { position: "right", labels: { boxWidth: 12 } } } }
    });
  }

  function renderPatterns(p) {
    document.getElementById("patternList").innerHTML = p.detected_patterns.length
      ? p.detected_patterns.map((x) => '<div class="pattern-item">' + x + '</div>').join("")
      : '<div class="hint">No significant patterns in current scope.</div>';
  }

  function renderOffenders(list) {
    document.querySelector("#offenderTable tbody").innerHTML = list.map((o) =>
      '<tr><td>' + o.name + (o.alias ? ' "' + o.alias + '"' : "") + '</td><td>' + o.district + '</td><td>' + o.gang + '</td><td>' + o.cases + '</td><td>' + o.associates + '</td><td class="risk-' + o.risk + '">' + o.risk + '</td></tr>'
    ).join("");
  }

  function renderDrilldown(d) {
    document.getElementById("drillTitle").textContent = d.district + " · " + d.total + " FIRs · Peak hour: " + (d.peak_hour ? d.peak_hour.hour + ":00 (" + d.peak_hour.count + ")" : "N/A");
    const ctx = document.getElementById("drillChart");
    if (charts.drill) charts.drill.destroy();
    charts.drill = new Chart(ctx, {
      type: "bar",
      data: { labels: d.crime_types.map((x) => x.name), datasets: [{ data: d.crime_types.map((x) => x.count), backgroundColor: "#4f7cff", borderRadius: 6 }] },
      options: { indexAxis: "y", responsive: true, plugins: { legend: { display: false } } }
    });
    document.getElementById("drillRecent").innerHTML = "<table><tr><th>FIR</th><th>Type</th><th>Station</th><th>Date</th><th>Status</th></tr>" +
      d.recent.map((r) => "<tr><td>" + r.fir + "</td><td>" + r.type + "</td><td>" + r.station + "</td><td>" + r.date + "</td><td>" + r.status + "</td></tr>").join("") + "</table>";
  }

  function renderNetwork(gang) {
    const data = A.network({ gang });
    const colors = { "Silent Rider Gang": "#f87171", "KR Market Ring": "#f5a623", "Northside Crew": "#00d4aa", "Cyber Cell-7": "#4f7cff", "Highway Hawks": "#c084fc", None: "#64748b" };
    const nodes = new vis.DataSet(data.nodes.map((n) => ({ id: n.id, label: n.label, value: n.degree + 1, color: colors[n.gang] || "#64748b", title: n.label + "\nGang: " + n.gang + "\nCases: " + n.cases })));
    const edges = new vis.DataSet(data.edges.map((e) => ({ from: e.from, to: e.to })));
    if (net) net.destroy();
    net = new vis.Network(document.getElementById("networkGraph"), { nodes, edges }, {
      nodes: { shape: "dot", font: { color: "#e6ebf8", size: 11 } },
      edges: { color: { color: "#243056" } },
      physics: { barnesHut: { gravitationalConstant: -2500 } }
    });
  }

  function initFilters() {
    const dist = document.getElementById("districtFilter");
    [...new Set(window.KSP_DATA.crimes.map((c) => c.district))].sort().forEach((d) => {
      const o = document.createElement("option"); o.value = d; o.textContent = d; dist.appendChild(o);
    });
    dist.addEventListener("change", loadDashboard);
    document.getElementById("yearFilter").addEventListener("change", loadDashboard);
    document.getElementById("gangFilter").addEventListener("change", (e) => renderNetwork(e.target.value));
  }

  document.addEventListener("DOMContentLoaded", () => { initFilters(); loadDashboard(); });
})();
