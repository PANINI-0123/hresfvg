/* Funzioni condivise: lingua, formattazione degli orari, lettura del manifest. */
(function () {
  var I = window.HRES_I18N, C = window.HRES_CONFIG;
  var KEY = "hresfvg-lang";

  function detectLang() {
    try { var s = localStorage.getItem(KEY); if (s && I.langs[s]) return s; } catch (e) {}
    var n = (navigator.language || "it").toLowerCase().slice(0, 3);
    if (n === "fur") return "fur";
    n = n.slice(0, 2);
    return I.langs[n] ? n : "it";
  }
  var lang = detectLang();

  function t(key, vars) {
    var s = (I[lang] && I[lang][key]) || I.it[key] || key;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.replace("{" + k + "}", vars[k]); });
    return s;
  }

  function applyI18n() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-label]").forEach(function (el) { el.setAttribute("aria-label", t(el.dataset.i18nLabel)); });
    var tk = document.body.dataset.title;
    if (tk) document.title = t(tk);
  }

  function initLangSelect() {
    var sel = document.getElementById("lang");
    Object.keys(I.langs).forEach(function (k) {
      var o = document.createElement("option");
      o.value = k; o.textContent = I.langs[k]; o.lang = k;
      sel.appendChild(o);
    });
    sel.value = lang;
    sel.addEventListener("change", function () {
      lang = sel.value;
      try { localStorage.setItem(KEY, lang); } catch (e) {}
      applyI18n();
      document.dispatchEvent(new CustomEvent("langchange"));
    });
  }

  /* Ora nel fuso del modello: restituisce {day, date, time} */
  function parts(date, tz) {
    var f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    var o = {};
    f.formatToParts(date).forEach(function (p) { o[p.type] = p.value; });
    var wd = new Date(Date.UTC(+o.year, +o.month - 1, +o.day)).getUTCDay();
    return { day: I.days[lang][wd], date: o.day + "/" + o.month, time: o.hour + ":" + o.minute, hour: +o.hour, minute: +o.minute, full: o.day + "/" + o.month + "/" + o.year };
  }

  function parseRun(run) { // "2026-12-08_12" -> Date (UTC)
    var m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})$/.exec(run || "");
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4])) : null;
  }

  function runLabel(run) {
    var d = parseRun(run);
    if (!d) return run || "";
    var p = parts(d, "UTC");
    return p.day + " " + p.full + " " + p.time + " UTC";
  }

  function publishedLabel(iso, tz) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var p = parts(d, tz);
    return p.day + " " + p.full + ", " + p.time;
  }

  /* Ora (UTC) in cui la run è partita: da started_at se c'è, altrimenti dall'ora di avvio
     quotidiana del modello (config.dailyStart) nel giorno della run. */
  function startOf(m, model) {
    if (m.started_at) return { date: new Date(m.started_at), estimated: false };
    var run = /^(\d{4})-(\d{2})-(\d{2})_/.exec(m.run || ""), hm = model && model.dailyStart && /^(\d{2}):(\d{2})$/.exec(model.dailyStart);
    if (!run || !hm) return null;
    var y = +run[1], mo = +run[2] - 1, d = +run[3], hh = +hm[1], mm = +hm[2];
    // scarto del fuso a quell'ora: ora locale meno ora UTC
    var probe = new Date(Date.UTC(y, mo, d, hh, mm)), local = parts(probe, model.timeZone);
    var offset = (local.hour * 60 + local.minute - (hh * 60 + mm)) / 60;
    if (offset > 12) offset -= 24; if (offset < -12) offset += 24;
    return { date: new Date(Date.UTC(y, mo, d, hh, mm) - offset * 3600000), estimated: true };
  }

  /* Tempo impiegato: dall'avvio a finished_at (se c'è) oppure a published_at.
     Restituisce {d, est} oppure null se i dati mancano. */
  function duration(m, model) {
    if (!m) return null;
    var st = startOf(m, model);
    if (!st) return null;
    var min = Math.round((new Date(m.finished_at || m.published_at) - st.date) / 60000);
    if (isNaN(min) || min <= 0 || min > 2880) return null;
    var h = Math.floor(min / 60), r = min % 60;
    return { d: h ? h + " h " + r + " min" : r + " min", est: st.estimated };
  }
  function durationText(m, model) {
    var x = duration(m, model);
    return x ? t(x.est ? "view.durationEst" : "view.duration", { d: x.d, t: model.dailyStart || "" }) : "";
  }

  function modelFromUrl() {
    var id = new URLSearchParams(location.search).get("m") || C.defaultModel;
    return { id: id, model: C.models[id] || null };
  }

  function normalizeIconManifest(m) {
    if (!m || m.model !== "ICON-D2" || !Array.isArray(m.files)) throw new Error("invalid ICON-D2 manifest");
    var match = /^(\d{8})_(\d{4})$/.exec(m.run || "");
    var runTime = new Date(m.run_time_utc), hours = Number(m.forecast_hours);
    if (!match || isNaN(runTime) || !isFinite(hours) || hours <= 0) throw new Error("invalid ICON-D2 run metadata");
    var expected = new Date(Date.UTC(+match[1].slice(0, 4), +match[1].slice(4, 6) - 1, +match[1].slice(6, 8), +match[2].slice(0, 2), +match[2].slice(2, 4)));
    if (+expected !== +runTime) throw new Error("ICON-D2 run metadata does not match");
    var files = m.files.map(function (file) {
      if (!file || typeof file.path !== "string" || !file.path) throw new Error("invalid ICON-D2 file entry");
      return file.path;
    });
    var normalized = {};
    Object.keys(m).forEach(function (key) { normalized[key] = m[key]; });
    normalized.run = match[1].slice(0, 4) + "-" + match[1].slice(4, 6) + "-" + match[1].slice(6, 8) + "_" + match[2].slice(0, 2);
    normalized.files = files;
    normalized.frame_times_unknown = true;
    return normalized;
  }

  function loadManifest(model) {
    var url = model.baseUrl + "manifest.json?t=" + Math.floor(Date.now() / 60000);
    return fetch(url, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("manifest " + r.status);
      return r.json();
    }).then(function (m) {
      return model.manifestFormat === "icon-d2" ? normalizeIconManifest(m) : m;
    });
  }

  window.HRES = {
    t: t, parts: parts, parseRun: parseRun, runLabel: runLabel, publishedLabel: publishedLabel,
    loadManifest: loadManifest, durationText: durationText, modelFromUrl: modelFromUrl, applyI18n: applyI18n, config: C,
    getLang: function () { return lang; }
  };
  initLangSelect();
  applyI18n();
})();
