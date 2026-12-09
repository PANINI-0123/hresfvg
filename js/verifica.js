
(function () {
  "use strict";

  var H = window.HRES;
  var model = H.config.models[H.config.defaultModel];
  var tz = model.timeZone;

  var $ = function (id) {
    return document.getElementById(id);
  };

  var statusEl = $("ver-status");
  var body = $("ver-body");
  var pick = $("station");
  var tiles = $("tiles");
  var data = null;
  var previousData = null;

  var VARS = [
    ["Temperatura", "temperatura"],
    ["Umidita relativa", "umidita"],
    ["Velocita vento", "vento"],
    ["Direzione vento", "direzione"],
    ["Pressione", "pressione"],
    ["Radiazione solare", "radiazione"]
  ];

  var LOCALE = {
    it: "it-IT", en: "en-GB", fur: "it-IT",
    de: "de-DE", sl: "sl-SI"
  };

  // Soglie indicative MAE per l'indice sperimentale.
  var SCORE_LIMITS = {
    "Temperatura": 2,
    "Umidita relativa": 15,
    "Velocita vento": 3,
    "Direzione vento": 30,
    "Pressione": 2,
    "Radiazione solare": 100
  };

  function num(x, digits) {
    return Number(x).toLocaleString(
      LOCALE[H.getLang()] || "it-IT",
      { minimumFractionDigits: digits, maximumFractionDigits: digits }
    );
  }

  function isNumber(x) {
    return x !== null && x !== undefined &&
      x !== "" && Number.isFinite(Number(x));
  }

  function withUnit(x, unit) {
    var d = unit === "W/m²" ? 0 : 1;
    return num(x, d) +
      (unit === "°" || unit === "%" ? "" : "\u00a0") + unit;
  }

  function utc(iso) {
    return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + "Z");
  }

  function timeLabel(iso) {
    var p = H.parts(utc(iso), tz);
    return p.day + " " + p.date + " " + p.time;
  }

  function setStatus(key) {
    statusEl.hidden = !key;
    if (key) {
      statusEl.dataset.i18n = key;
      statusEl.textContent = H.t(key);
      statusEl.dataset.state = key === "ver.error" ? "error" : "loading";
    }
  }

  function stationId() {
    var h = location.hash.slice(1);
    if (h && data.stations[h]) return h;
    if (data.stations["505"]) return "505";
    return Object.keys(data.stations)[0];
  }

  function buildPick() {
    var keep = pick.value;
    pick.textContent = "";

    Object.keys(data.stations).forEach(function (id) {
      var o = document.createElement("option");
      o.value = id;
      o.textContent = data.stations[id].name;
      pick.appendChild(o);
    });

    pick.value = keep && data.stations[keep] ? keep : stationId();
  }

  function sampleClass(value) {
    var v = String(value || "").trim().toLowerCase();
    if (v === "buono" || v === "good") return "good";
    if (v === "parziale" || v === "partial") return "partial";
    return "low";
  }

  function sampleLabel(value, cls) {
    var key = "ver.sample." + cls;
    var translated = H.t(key);
    return (!translated || translated === key)
      ? (value || "Insufficiente") : translated;
  }

  function calculateScore(report) {
    if (!report || !Array.isArray(report.results)) return null;

    var total = 0;
    var count = 0;

    report.results.forEach(function (r) {
      var s = r.stats || {};
      var limit = SCORE_LIMITS[r.variable];

      if (!limit || !isNumber(s.mae)) return;
      if (sampleClass(s.sample) === "low") return;

      var score = Math.max(0, 100 * (1 - Number(s.mae) / limit));
      total += score;
      count++;
    });

    if (!count) return null;

    return {
      value: Math.round(total / count),
      count: count
    };
  }

  function addPreviousScoreCard() {
    var old = $("ver-previous-score");
    if (old) old.remove();

    if (!previousData) return;

    var result = calculateScore(previousData);
    var card = document.createElement("section");

    card.id = "ver-previous-score";
    card.style.cssText =
      "margin:0 0 20px;padding:18px;border:1px solid var(--border, #ccc);" +
      "border-radius:14px;background:var(--card-bg, transparent);";

    var heading = document.createElement("h2");
    heading.textContent = "Valutazione della run precedente";
    heading.style.cssText = "margin:0 0 8px;font-size:1.15rem;";
    card.appendChild(heading);

    var date = document.createElement("p");
    date.textContent = "Run: " + H.runLabel(previousData.run);
    date.style.cssText = "margin:0 0 12px;opacity:.75;font-size:.9rem;";
    card.appendChild(date);

    if (!result) {
      var unavailable = document.createElement("p");
      unavailable.textContent =
        "Punteggio non disponibile: nessun campione sufficiente.";
      card.appendChild(unavailable);
    } else {
      var score = document.createElement("div");
      score.textContent = result.value + "/100";
      score.style.cssText =
        "font-size:2.4rem;font-weight:750;line-height:1.2;";
      card.appendChild(score);

      var details = document.createElement("p");
      details.textContent =
        "Indice sperimentale · " + result.count +
        " confronti utilizzati";
      details.style.cssText = "margin:5px 0 10px;opacity:.75;font-size:.85rem;";
      card.appendChild(details);

      var bar = document.createElement("div");
      bar.style.cssText =
        "height:9px;border-radius:10px;background:var(--border, #ddd);" +
        "overflow:hidden;";

      var fill = document.createElement("div");
      fill.style.cssText =
        "height:100%;width:" + result.value +
        "%;background:var(--accent, #39865b);border-radius:10px;";
      bar.appendChild(fill);
      card.appendChild(bar);
    }

    var note = document.createElement("p");
    note.textContent =
      "Indice indicativo calcolato dagli errori MAE delle variabili " +
      "con campioni sufficienti. Non è una certificazione scientifica.";
    note.style.cssText =
      "margin:12px 0 0;font-size:.78rem;opacity:.7;line-height:1.4;";
    card.appendChild(note);

    body.insertBefore(card, body.firstChild);
  }

  function render() {
    if (!data) return;

    var id = pick.value;
    var st = data.stations[id];
    if (!st) return;

    $("ver-summary").textContent = H.t("ver.summary", {
      run: H.runLabel(data.run),
      until: timeLabel(data.observable_until_utc)
    });

    $("ver-cell").textContent =
      typeof st.distance_km === "number"
        ? H.t("ver.cell", { km: num(st.distance_km, 1) })
        : "";

    tiles.textContent = "";

    var byVar = {};

    data.results.forEach(function (r) {
      if (String(r.station) === id) byVar[r.variable] = r;
    });

    VARS.forEach(function (v) {
      var r = byVar[v[0]];
      if (!r) return;

      var s = r.stats || {};
      var art = document.createElement("article");
      art.className = "tile";

      var h = document.createElement("h2");
      h.textContent = H.t("ver.var." + v[1]);
      art.appendChild(h);

      if (!isNumber(s.mae)) {
        var p0 = document.createElement("p");
        p0.className = "tile-empty";
        p0.textContent = H.t("ver.insufficient");
        art.appendChild(p0);
      } else {
        var big = document.createElement("p");
        big.className = "tile-big";
        big.textContent = withUnit(s.mae, r.unit);

        var lab = document.createElement("p");
        lab.className = "tile-label";
        lab.textContent = H.t("ver.avg");

        art.appendChild(big);
        art.appendChild(lab);

        if (v[1] !== "direzione" && isNumber(s.bias)) {
          var d = r.unit === "W/m²" ? 0 : 1;
          var rounded = Number(Number(s.bias).toFixed(d));
          var tend = document.createElement("p");

          tend.className = "tile-trend";
          tend.textContent = rounded === 0
            ? H.t("ver.none")
            : H.t(
                rounded > 0 ? "ver.over" : "ver.under",
                { v: withUnit(Math.abs(s.bias), r.unit) }
              );

          art.appendChild(tend);
        }

        var foot = document.createElement("p");
        foot.className = "tile-foot";

        var cls = sampleClass(s.sample);
        var badge = document.createElement("span");
        badge.className = "badge sample-" + cls;
        badge.textContent = sampleLabel(s.sample, cls);

        foot.appendChild(
          document.createTextNode(H.t("ver.n", { n: s.n }) + " ")
        );
        foot.appendChild(badge);
        art.appendChild(foot);
      }

      tiles.appendChild(art);
    });
  }

  pick.addEventListener("change", function () {
    history.replaceState(null, "", "#" + pick.value);
    render();
  });

  window.addEventListener("hashchange", function () {
    if (data && data.stations[location.hash.slice(1)]) {
      pick.value = location.hash.slice(1);
      render();
    }
  });

  document.addEventListener("langchange", function () {
    if (statusEl.dataset.i18n && !statusEl.hidden) {
      statusEl.textContent = H.t(statusEl.dataset.i18n);
    }
    render();
    addPreviousScoreCard();
  });

  setStatus("ver.loading");

  if (!model.baseUrl || !model.verification) {
    setStatus("ver.error");
    return;
  }

  var currentUrl = model.baseUrl + model.verification;
  var previousUrl = currentUrl.replace(
    /pagella\.json(?:\?.*)?$/,
    "pagella_precedente.json"
  );

  Promise.all([
    fetch(currentUrl + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("Pagella principale HTTP " + r.status);
        return r.json();
      }),
    fetch(previousUrl + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) return null;
        return r.json();
      })
      .catch(function () { return null; })
  ])
    .then(function (reports) {
      var j = reports[0];

      if (!j || !j.stations || !Array.isArray(j.results) ||
          !j.observable_until_utc) {
        throw new Error("Formato pagella principale non valido");
      }

      data = j;
      previousData = reports[1];

      buildPick();
      setStatus(null);
      body.hidden = false;
      addPreviousScoreCard();
      render();
    })
    .catch(function (err) {
      console.error("[Verifica WRF]", err);
      setStatus("ver.error");
    });

})();
