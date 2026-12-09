(function () {
  var H = window.HRES, model = H.config.models[H.config.defaultModel], tz = model.timeZone;
  var $ = function (id) { return document.getElementById(id); };
  var statusEl = $("ver-status"), body = $("ver-body"), pick = $("station"), tiles = $("tiles");
  var data = null;

  /* variabili nell'ordine in cui compaiono, con il nome usato nel file della verifica */
  var VARS = [
    ["Temperatura", "temperatura"], ["Umidita relativa", "umidita"], ["Velocita vento", "vento"],
    ["Direzione vento", "direzione"], ["Pressione", "pressione"], ["Radiazione solare", "radiazione"]
  ];
  var LOCALE = { it: "it-IT", en: "en-GB", fur: "it-IT", de: "de-DE", sl: "sl-SI" };

  function num(x, digits) {
    return x.toLocaleString(LOCALE[H.getLang()] || "it-IT", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  function withUnit(x, unit) {
    var d = unit === "W/m²" ? 0 : 1;
    return num(x, d) + (unit === "°" || unit === "%" ? "" : "\u00a0") + unit;
  }
  function utc(iso) { return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + "Z"); }
  function timeLabel(iso) {
    var p = H.parts(utc(iso), tz);
    return p.day + " " + p.date + " " + p.time;
  }
  function setStatus(key) {
    statusEl.hidden = !key;
    if (key) { statusEl.dataset.i18n = key; statusEl.textContent = H.t(key); statusEl.dataset.state = key === "ver.error" ? "error" : "loading"; }
  }

  function stationId() {
    var h = location.hash.slice(1);
    if (h && data.stations[h]) return h;
    if (data.stations["505"]) return "505"; // Piancavallo
    return Object.keys(data.stations)[0];
  }

  function buildPick() {
    var keep = pick.value;
    pick.textContent = "";
    Object.keys(data.stations).forEach(function (id) {
      var o = document.createElement("option");
      o.value = id; o.textContent = data.stations[id].name; pick.appendChild(o);
    });
    pick.value = keep && data.stations[keep] ? keep : stationId();
  }

  function render() {
    if (!data) return;
    var id = pick.value, st = data.stations[id];
    $("ver-summary").textContent = H.t("ver.summary", { run: H.runLabel(data.run), until: timeLabel(data.observable_until_utc) });
    $("ver-cell").textContent = typeof st.distance_km === "number" ? H.t("ver.cell", { km: num(st.distance_km, 1) }) : "";
    tiles.textContent = "";
    var byVar = {};
    data.results.forEach(function (r) { if (String(r.station) === id) byVar[r.variable] = r; });

    VARS.forEach(function (v) {
      var r = byVar[v[0]];
      if (!r) return;
      var s = r.stats, art = document.createElement("article"); art.className = "tile";
      var h = document.createElement("h2"); h.textContent = H.t("ver.var." + v[1]); art.appendChild(h);
      var has = s && s.mae !== null && s.mae !== undefined;
      if (!has) {
        var p0 = document.createElement("p"); p0.className = "tile-empty"; p0.textContent = H.t("ver.insufficient"); art.appendChild(p0);
      } else {
        var big = document.createElement("p"); big.className = "tile-big"; big.textContent = withUnit(s.mae, r.unit);
        var lab = document.createElement("p"); lab.className = "tile-label"; lab.textContent = H.t("ver.avg");
        art.appendChild(big); art.appendChild(lab);
        if (v[1] !== "direzione") {
          var d = r.unit === "W/m²" ? 0 : 1, rounded = Number(s.bias.toFixed(d)), tend = document.createElement("p");
          tend.className = "tile-trend";
          tend.textContent = rounded === 0 ? H.t("ver.none")
            : H.t(rounded > 0 ? "ver.over" : "ver.under", { v: withUnit(Math.abs(s.bias), r.unit) });
          art.appendChild(tend);
        }
        var foot = document.createElement("p"); foot.className = "tile-foot";
        var cls = s.sample === "Buono" ? "good" : s.sample === "Parziale" ? "partial" : "low";
        var badge = document.createElement("span"); badge.className = "badge sample-" + cls; badge.textContent = H.t("ver.sample." + cls);
        foot.appendChild(document.createTextNode(H.t("ver.n", { n: s.n }) + " "));
        foot.appendChild(badge); art.appendChild(foot);
      }
      tiles.appendChild(art);
    });
  }

  pick.addEventListener("change", function () { history.replaceState(null, "", "#" + pick.value); render(); });
  window.addEventListener("hashchange", function () { if (data && data.stations[location.hash.slice(1)]) { pick.value = location.hash.slice(1); render(); } });
  document.addEventListener("langchange", function () { if (statusEl.dataset.i18n && !statusEl.hidden) statusEl.textContent = H.t(statusEl.dataset.i18n); render(); });

  setStatus("ver.loading");
  if (!model.baseUrl || !model.verification) { setStatus("ver.error"); return; }
  fetch(model.baseUrl + model.verification + "?t=" + Math.floor(Date.now() / 60000), { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (j) {
      if (!j || !j.stations || !Array.isArray(j.results)) throw new Error("formato");
      data = j; buildPick(); setStatus(null); body.hidden = false; render();
    }).catch(function () { setStatus("ver.error"); });
})();
