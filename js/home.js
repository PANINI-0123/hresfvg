(function () {
  var H = window.HRES, model = H.config.models["wrf-boz"];
  var info = document.getElementById("run-info"), pub = document.getElementById("run-published"), dur = document.getElementById("run-duration");
  var data = null, failed = false;

  function render() {
    if (failed) { info.textContent = H.t("home.noData"); pub.textContent = ""; dur.textContent = ""; return; }
    if (!data) return;
    info.textContent = H.t("home.run", { run: H.runLabel(data.run) });
    dur.textContent = H.durationText(data, model);
    pub.textContent = data.published_at ? H.t("home.published", { when: H.publishedLabel(data.published_at, model.timeZone) }) : "";
  }
  H.loadManifest(model).then(function (m) { data = m; render(); }).catch(function () { failed = true; render(); });
  document.addEventListener("langchange", render);

  /* Curve di livello: anelli deformati attorno a una "cima" */
  var svg = document.getElementById("contours"), ns = "http://www.w3.org/2000/svg";
  var cx = 620, cy = 250;
  for (var i = 0; i < 14; i++) {
    var base = 28 + i * 24, pts = [];
    for (var a = 0; a <= 360; a += 4) {
      var th = a * Math.PI / 180;
      var r = base * (1 + 0.16 * Math.sin(2 * th + 0.4 + i * 0.07) + 0.09 * Math.sin(3 * th + 1.7 - i * 0.05) + 0.05 * Math.sin(5 * th + i * 0.11));
      pts.push((cx + r * 1.35 * Math.cos(th)).toFixed(1) + "," + (cy + r * 0.8 * Math.sin(th)).toFixed(1));
    }
    var path = document.createElementNS(ns, "polygon");
    path.setAttribute("points", pts.join(" "));
    path.setAttribute("class", i % 4 === 0 ? "contour major" : "contour");
    svg.appendChild(path);
  }
})();
