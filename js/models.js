(function () {
  var H = window.HRES, list = document.getElementById("model-list");
  function render() {
    list.textContent = "";
    Object.keys(H.config.models).forEach(function (id) {
      var m = H.config.models[id];
      if (m.kind !== "external") return;
      var ready = !!m.baseUrl, li = document.createElement("li"), box;
      if (ready) { box = document.createElement("a"); box.href = "model.html?m=" + encodeURIComponent(id); }
      else { box = document.createElement("div"); }
      box.className = "model-item" + (ready ? " ready" : "");
      var n = document.createElement("span"); n.className = "model-name"; n.textContent = m.name;
      var b = document.createElement("span"); b.className = "badge"; b.textContent = H.t(ready ? "models.available" : "models.soon");
      box.appendChild(n); box.appendChild(b); li.appendChild(box); list.appendChild(li);
    });
  }
  render();
  document.addEventListener("langchange", render);
})();
