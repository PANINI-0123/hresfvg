(function () {
  var H = window.HRES, sel = H.modelFromUrl(), model = sel.model, tz = model ? model.timeZone : "Europe/Rome";
  var $ = function (id) { return document.getElementById(id); };
  var menu = $("menu"), stage = $("stage"), canvas = $("canvas"), ctx = canvas.getContext("2d"), pic = $("pic");
  var status = $("status"), controls = $("controls"), slider = $("slider"), when = $("when"), lead = $("lead");
  var playBtn = $("play"), ticks = $("ticks"), runLine = $("run-line");

  var manifest = null, current = null, token = 0, timer = null;
  var clip = null; // {frames, times, width, height}

  function label(f) {
    var id = productId(f), k = "param." + id, s = H.t(k);
    return s === k ? id.replace(/^icon_/, "").replace(/_/g, " ") : s;
  }
  function idOf(file) { return file.replace(/\.[^.]+$/, ""); }
  function productId(file) {
    var name = idOf(file).split("/").pop();
    var icon = /^ICON_(.+)_ICON_D2_\d{8}_\d{4}$/i.exec(name);
    return icon ? "icon_" + icon[1].toLowerCase() : name;
  }
  function isGif(file) { return /\.gif$/i.test(file); }

  /* ---- menu ---- */
  function buildMenu() {
    menu.textContent = "";
    var maps = manifest.files.filter(function (f) { return isGif(f) && !/^skewt/.test(f); });
    var places = manifest.files.filter(function (f) { return !maps.includes(f); });
    var categoryById = {
      t2m: "view.group.temperature", temperatura_850: "view.group.temperature",
      precip_oraria: "view.group.precipitation", precip_cum: "view.group.precipitation",
      vento10m: "view.group.wind",
      pblh: "view.group.stability", zero_termico: "view.group.stability",
      dewpoint: "view.group.stability", bulbo_umido: "view.group.stability",
      umidita_relativa: "view.group.stability",
      nuvolosita_totale: "view.group.clouds",
      neve_attuale: "view.group.snow", neve_cum: "view.group.snow",
      quota_neve: "view.group.snow", densita_neve: "view.group.snow",
      icon_cloud: "view.group.clouds",
      icon_precip_cum: "view.group.precipitation",
      icon_rh2m: "view.group.stability", icon_td2m: "view.group.stability",
      icon_t2m: "view.group.temperature", icon_wind: "view.group.wind",
      icon_snow_con: "view.group.snow", icon_snow_cover: "view.group.snow",
      icon_snow_density: "view.group.snow", icon_snow_depth: "view.group.snow",
      icon_snow_gsp: "view.group.snow", icon_snow_limit: "view.group.snow",
      icon_snow_water_eq: "view.group.snow"
    };
    var grouped = {};
    [
      "view.group.temperature", "view.group.precipitation", "view.group.wind",
      "view.group.stability", "view.group.clouds", "view.group.snow", "view.group.other"
    ].forEach(function (key) { grouped[key] = []; });
    maps.forEach(function (file) {
      var key = categoryById[productId(file)] || categoryById[idOf(file)] || "view.group.other";
      grouped[key].push(file);
    });
    var groups = [
      ["view.group.temperature", grouped["view.group.temperature"]],
      ["view.group.precipitation", grouped["view.group.precipitation"]],
      ["view.group.wind", grouped["view.group.wind"]],
      ["view.group.stability", grouped["view.group.stability"]],
      ["view.group.clouds", grouped["view.group.clouds"]],
      ["view.group.snow", grouped["view.group.snow"]],
      ["view.group.other", grouped["view.group.other"]],
      ["view.places", places]
    ];
    groups.forEach(function (g) {
      if (!g[1].length) return;
      var section = document.createElement("section"); section.className = "menu-group";
      var h = document.createElement("h2"); h.textContent = H.t(g[0]); h.dataset.i18n = g[0];
      var ul = document.createElement("ul");
      g[1].forEach(function (f) {
        var li = document.createElement("li"), b = document.createElement("button");
        b.type = "button"; b.dataset.file = f; b.textContent = label(f);
        b.addEventListener("click", function () { location.hash = idOf(f); });
        li.appendChild(b); ul.appendChild(li);
      });
      section.appendChild(h); section.appendChild(ul); menu.appendChild(section);
    });
    markActive();
  }
  function relabelMenu() {
    menu.querySelectorAll("h2").forEach(function (h) { h.textContent = H.t(h.dataset.i18n); });
    menu.querySelectorAll("button").forEach(function (b) {
      b.textContent = label(b.dataset.file);
    });
  }
  function markActive() {
    menu.querySelectorAll("button").forEach(function (b) {
      b.setAttribute("aria-current", b.dataset.file === current ? "true" : "false");
    });
  }

  /* ---- selezione ---- */
  function fromHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    var f = manifest.files.filter(function (x) { return idOf(x) === id; })[0];
    return f || manifest.files.filter(isGif)[0] || manifest.files[0];
  }
  function select(file) {
    current = file; markActive(); stop();
    var my = ++token;
    status.hidden = false; status.textContent = H.t("view.loading");
    status.dataset.state = "loading"; status.dataset.i18n = "view.loading";
    canvas.hidden = true; pic.hidden = true; controls.hidden = true;
    var url = manifest_base() + file + "?v=" + encodeURIComponent(manifest.run || "");
    if (isGif(file)) {
      fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(function (buf) {
          var g = window.GifDecoder.decode(new Uint8Array(buf));
          if (my !== token) return;
          showClip(g);
        }).catch(function () { if (my === token) fail(); });
    } else {
      pic.onload = function () { if (my !== token) return; status.hidden = true; pic.hidden = false; };
      pic.onerror = function () { if (my === token) fail(); };
      pic.alt = label(file);
      pic.src = url;
    }
  }
  function manifest_base() { return model.baseUrl; }
  function fail() {
    status.hidden = false; status.dataset.state = "error";
    status.dataset.i18n = "view.error"; status.textContent = H.t("view.error");
  }

  /* ---- animazione con cursore ---- */
  function showClip(g) {
    var n = g.frames.length, from = new Date(manifest.valid_from), to = new Date(manifest.valid_to);
    var hasValidTimes = !manifest.frame_times_unknown && !isNaN(from) && !isNaN(to) && to >= from;
    var step = hasValidTimes && n > 1 ? (to - from) / (n - 1) : 0;
    var times = g.frames.map(function (_, i) { return hasValidTimes ? new Date(+from + i * step) : null; });
    clip = { frames: g.frames, times: times, width: g.width, height: g.height, hasValidTimes: hasValidTimes };
    canvas.width = g.width; canvas.height = g.height;
    status.hidden = true; canvas.hidden = false;
    if (n < 2) { drawFrame(0); controls.hidden = true; return; }
    controls.hidden = false;
    slider.min = 0; slider.max = n - 1;
    var now = Date.now(), best = 0;
    if (hasValidTimes) {
      times.forEach(function (d, i) { if (Math.abs(d - now) < Math.abs(times[best] - now)) best = i; });
    }
    var inRange = hasValidTimes && now >= +times[0] && now <= +times[n - 1];
    slider.value = inRange ? best : 0;
    clip.nowIdx = inRange ? best : -1;
    buildTicks(clip.nowIdx);
    drawFrame(+slider.value);
  }
  function buildTicks(nowIdx) {
    ticks.textContent = "";
    ticks.hidden = !clip.hasValidTimes;
    if (!clip.hasValidTimes) return;
    var n = clip.frames.length;
    clip.times.forEach(function (d, i) {
      var p = H.parts(d, tz), isNow = i === nowIdx;
      if (!(p.hour === 0 && p.minute === 0) && !isNow) return;
      var s = document.createElement("span");
      s.style.setProperty("--f", i / (n - 1));
      s.className = isNow ? "tick now" : "tick";
      s.textContent = isNow ? H.t("view.now") : p.day + " " + p.date;
      ticks.appendChild(s);
    });
  }
  function drawFrame(i) {
    var f = clip.frames[i];
    ctx.putImageData(new ImageData(f.data, clip.width, clip.height), 0, 0);
    if (!clip.hasValidTimes) {
      when.textContent = H.t("view.framePosition", { frame: i + 1, total: clip.frames.length });
      lead.textContent = H.t("view.frameTimeUnknown");
      slider.setAttribute("aria-valuetext", when.textContent);
      return;
    }
    var p = H.parts(clip.times[i], tz);
    when.textContent = p.day + " " + p.date + " · " + p.time;
    var run = H.parseRun(manifest.run);
    lead.textContent = run ? H.t("view.lead", { h: Math.round((clip.times[i] - run) / 3600000) }) : "";
    slider.setAttribute("aria-valuetext", when.textContent);
  }
  function go(i) {
    var n = clip.frames.length;
    slider.value = (i + n) % n; drawFrame(+slider.value);
  }
  function play() {
    if (timer) return;
    playBtn.dataset.playing = "true"; playBtn.textContent = H.t("view.pause");
    var delay = clip && !clip.hasValidTimes && clip.frames[+slider.value].delay;
    timer = setInterval(function () { go(+slider.value + 1); }, delay || 400);
  }
  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    playBtn.dataset.playing = "false"; playBtn.textContent = H.t("view.play");
  }
  playBtn.addEventListener("click", function () { timer ? stop() : play(); });
  $("prev").addEventListener("click", function () { stop(); go(+slider.value - 1); });
  $("next").addEventListener("click", function () { stop(); go(+slider.value + 1); });
  slider.addEventListener("input", function () { stop(); drawFrame(+slider.value); });

  /* ---- avvio ---- */
  function renderRun() {
    if (!manifest) return;
    var s = H.t("view.run", { run: H.runLabel(manifest.run) });
    if (manifest.published_at) s += " · " + H.t("view.published", { when: H.publishedLabel(manifest.published_at, tz) });
    if (manifest.forecast_hours) s += " · " + H.t("view.forecastHours", { h: manifest.forecast_hours });
    var d = H.durationText(manifest, model);
    if (d) s += " · " + d;
    runLine.textContent = s;
  }
  function start() {
    var ok = model && model.baseUrl;
    $("model-name").textContent = model ? model.name : sel.id;
    document.title = (model ? model.name : sel.id) + " · HRESFVG";
    relabelControls();
    document.querySelectorAll("nav[aria-label] a[data-nav]").forEach(function (a) {
      var mine = a.dataset.nav === "own" ? model && model.kind === "own" : a.dataset.nav === "ext" ? model && model.kind === "external" : false;
      if (mine) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (!ok) { status.hidden = false; status.dataset.state = "error"; status.dataset.i18n = "view.notReady"; status.textContent = H.t("view.notReady"); return; }
    run();
  }
  function run() {
    H.loadManifest(model).then(function (m) {
      if (!Array.isArray(m.files)) throw new Error("invalid manifest files");
      if (!m.files.length) {
        status.hidden = false; status.dataset.state = "error";
        status.dataset.i18n = "view.noAssets"; status.textContent = H.t("view.noAssets");
        return;
      }
      manifest = m; renderRun(); buildMenu(); select(fromHash());
    }).catch(function () {
      status.hidden = false; status.dataset.state = "error";
      status.dataset.i18n = "view.errorManifest"; status.textContent = H.t("view.errorManifest");
    });
  }
  function relabelControls() {
    var icon = model && model.manifestFormat === "icon-d2";
    $("prev").setAttribute("aria-label", H.t(icon ? "view.prevFrame" : "view.prev"));
    $("next").setAttribute("aria-label", H.t(icon ? "view.nextFrame" : "view.next"));
    slider.setAttribute("aria-label", H.t(icon ? "view.frameSlider" : "view.time"));
  }
  start();
  window.addEventListener("hashchange", function () { if (manifest) select(fromHash()); });
  document.addEventListener("langchange", function () {
    if (status.dataset.i18n) status.textContent = H.t(status.dataset.i18n);
    relabelControls();
    renderRun(); if (manifest) { relabelMenu(); if (clip && !canvas.hidden && !controls.hidden) { drawFrame(+slider.value); buildTicks(clip.nowIdx); } }
    stop();
  });
})();
