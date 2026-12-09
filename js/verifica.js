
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

  var VARS = [
    ["Temperatura", "temperatura"],
    ["Umidita relativa", "umidita"],
    ["Velocita vento", "vento"],
    ["Direzione vento", "direzione"],
    ["Pressione", "pressione"],
    ["Radiazione solare", "radiazione"]
  ];

  var LOCALE = {
    it: "it-IT",
    en: "en-GB",
    fur: "it-IT",
    de: "de-DE",
    sl: "sl-SI"
  };

  function num(x, digits) {
    return Number(x).toLocaleString(
      LOCALE[H.getLang()] || "it-IT",
      {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
      }
    );
  }

  function isNumber(x) {
    return x !== null && x !== undefined &&
      x !== "" && Number.isFinite(Number(x));
  }

  function withUnit(x, unit) {
    var d = unit === "W/m²" ? 0 : 1;
    return num(x, d) +
      (unit === "°" || unit === "%" ? "" : "\u00a0") +
      unit;
  }

  function utc(iso) {
    return new Date(
      /[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + "Z"
    );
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
      statusEl.dataset.state =
        key === "ver.error" ? "error" : "loading";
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

    pick.value =
      keep && data.stations[keep] ? keep : stationId();
  }

  /*
   * Converte il valore sample del JSON nella classe CSS.
   * Supporta Buono, Parziale e Insufficiente.
   */
  function sampleClass(value) {
    var v = String(value || "").trim().toLowerCase();

    if (v === "buono" || v === "good") return "good";
    if (v === "parziale" || v === "partial") return "partial";

    return "low";
  }

  /*
   * Se manca la traduzione, mostra il valore originale
   * proveniente dal JSON anziché una chiave tecnica.
   */
  function sampleLabel(value, cls) {
    var key = "ver.sample." + cls;
    var translated = H.t(key);

    if (!translated || translated === key) {
      return value || "Insufficiente";
    }

    return translated;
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
      if (String(r.station) === id) {
        byVar[r.variable] = r;
      }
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

      var hasMAE = isNumber(s.mae);

      if (!hasMAE) {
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

          tend.textContent =
            rounded === 0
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
          document.createTextNode(
            H.t("ver.n", { n: s.n }) + " "
          )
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
  });

  setStatus("ver.loading");

  if (!model.baseUrl || !model.verification) {
    setStatus("ver.error");
    return;
  }

  var url =
    model.baseUrl +
    model.verification +
    "?t=" +
    Date.now();

  fetch(url, { cache: "no-store" })
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(function (j) {
      if (
        !j ||
        !j.stations ||
        !Array.isArray(j.results) ||
        !j.observable_until_utc
      ) {
        throw new Error("Formato pagella non valido");
      }

      data = j;

      buildPick();
      setStatus(null);
      body.hidden = false;
      render();
    })
    .catch(function (err) {
      console.error("[Verifica WRF]", err);
      setStatus("ver.error");
    });

})();
