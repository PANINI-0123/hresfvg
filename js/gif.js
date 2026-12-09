/* Decodificatore GIF minimale: restituisce tutti i fotogrammi già "composti" (RGBA). */
(function (root) {
  function lzw(data, minCode, total) {
    var clear = 1 << minCode, eoi = clear + 1;
    var codeSize = minCode + 1, next = eoi + 1, mask = (1 << codeSize) - 1;
    var prefix = new Uint16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
    var out = new Uint8Array(total);
    var op = 0, bits = 0, acc = 0, ip = 0, prev = -1, first = 0, i;
    for (i = 0; i < clear; i++) suffix[i] = i;
    while (op < total) {
      while (bits < codeSize) {
        if (ip >= data.length) return out;
        acc |= data[ip++] << bits; bits += 8;
      }
      var code = acc & mask; acc >>= codeSize; bits -= codeSize;
      if (code === clear) { codeSize = minCode + 1; next = eoi + 1; mask = (1 << codeSize) - 1; prev = -1; continue; }
      if (code === eoi) break;
      if (prev === -1) { out[op++] = suffix[code]; prev = code; first = code; continue; }
      var cur = code, sp = 0;
      if (code >= next) { stack[sp++] = first; cur = prev; }
      while (cur >= clear) { stack[sp++] = suffix[cur]; cur = prefix[cur]; }
      first = suffix[cur];
      stack[sp++] = first;
      while (sp > 0 && op < total) out[op++] = stack[--sp];
      if (next < 4096) {
        prefix[next] = prev; suffix[next] = first; next++;
        if ((next & mask) === 0 && next < 4096) { codeSize++; mask = (1 << codeSize) - 1; }
      }
      prev = code;
    }
    return out;
  }

  function deinterlace(idx, w, h) {
    var out = new Uint8Array(idx.length), row = 0;
    [[0, 8], [4, 8], [2, 4], [1, 2]].forEach(function (pass) {
      for (var y = pass[0]; y < h; y += pass[1], row++) {
        out.set(idx.subarray(row * w, row * w + w), y * w);
      }
    });
    return out;
  }

  function decode(buf) {
    var p = 0, sig = String.fromCharCode.apply(null, buf.subarray(0, 6));
    if (!/^GIF8[79]a$/.test(sig)) throw new Error("Non è una GIF valida");
    p = 6;
    var W = buf[p] | (buf[p + 1] << 8), H = buf[p + 2] | (buf[p + 3] << 8);
    var flags = buf[p + 4]; p += 7;
    var gct = null;
    if (flags & 0x80) { var n = 2 << (flags & 7); gct = buf.subarray(p, p + n * 3); p += n * 3; }

    var canvas = new Uint8ClampedArray(W * H * 4);
    var frames = [], gce = null, prevInfo = null, snapshot = null;

    while (p < buf.length) {
      var b = buf[p++];
      if (b === 0x3B) break;
      if (b === 0x21) {
        var label = buf[p++];
        if (label === 0xF9) {
          var f = buf[p + 1];
          gce = { disposal: (f >> 2) & 7, transparent: (f & 1) ? buf[p + 4] : -1, delay: (buf[p + 2] | (buf[p + 3] << 8)) * 10 };
        }
        while (true) { var s = buf[p++]; if (!s) break; p += s; }
      } else if (b === 0x2C) {
        var x = buf[p] | (buf[p + 1] << 8), y = buf[p + 2] | (buf[p + 3] << 8);
        var w = buf[p + 4] | (buf[p + 5] << 8), h = buf[p + 6] | (buf[p + 7] << 8);
        var lf = buf[p + 8]; p += 9;
        var ct = gct;
        if (lf & 0x80) { var m = 2 << (lf & 7); ct = buf.subarray(p, p + m * 3); p += m * 3; }
        var minCode = buf[p++], chunks = [], len = 0;
        while (true) { var sz = buf[p++]; if (!sz) break; chunks.push(buf.subarray(p, p + sz)); p += sz; len += sz; }
        var data = new Uint8Array(len), o = 0;
        chunks.forEach(function (c) { data.set(c, o); o += c.length; });
        var idx = lzw(data, minCode, w * h);
        if (lf & 0x40) idx = deinterlace(idx, w, h);

        // eliminazione del fotogramma precedente
        if (prevInfo) {
          if (prevInfo.disposal === 2) {
            for (var yy = 0; yy < prevInfo.h; yy++) {
              var start = ((prevInfo.y + yy) * W + prevInfo.x) * 4;
              canvas.fill(0, start, start + prevInfo.w * 4);
            }
          } else if (prevInfo.disposal === 3 && snapshot) {
            canvas.set(snapshot);
          }
        }
        var disposal = gce ? gce.disposal : 0;
        if (disposal === 3) snapshot = canvas.slice();
        var tr = gce ? gce.transparent : -1;
        for (var r = 0; r < h; r++) {
          var cy = y + r; if (cy >= H) break;
          for (var c = 0; c < w; c++) {
            var cx = x + c; if (cx >= W) break;
            var v = idx[r * w + c];
            if (v === tr || !ct) continue;
            var d = (cy * W + cx) * 4;
            canvas[d] = ct[v * 3]; canvas[d + 1] = ct[v * 3 + 1]; canvas[d + 2] = ct[v * 3 + 2]; canvas[d + 3] = 255;
          }
        }
        frames.push({ data: canvas.slice(), delay: gce ? gce.delay : 100 });
        prevInfo = { x: x, y: y, w: w, h: h, disposal: disposal };
        gce = null;
      } else {
        break;
      }
    }
    return { width: W, height: H, frames: frames };
  }

  root.GifDecoder = { decode: decode };
  if (typeof module !== "undefined") module.exports = root.GifDecoder;
})(typeof window !== "undefined" ? window : globalThis);
