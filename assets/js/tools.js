/* PDF Gratis Ya — lógica de herramientas (100% cliente, sin servidor) */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function setStatus(id, msg, type) {
    var el = $(id); if (!el) return;
    el.textContent = msg || "";
    el.className = "status" + (type ? " " + type : "");
  }
  function showResult(id, html) {
    var el = $(id); if (!el) return;
    el.innerHTML = html; el.classList.add("show");
  }
  function fmtMB(bytes) {
    if (!bytes) return "0 KB";
    if (bytes < 1048576) return Math.max(1, Math.round(bytes / 1024)) + " KB";
    return (bytes / 1048576).toFixed(1) + " MB";
  }
  function bindDrop(dropId, inputId, handler) {
    var drop = $(dropId), input = $(inputId);
    if (!drop || !input) return;
    drop.addEventListener("click", function () { input.click(); });
    input.addEventListener("change", function () {
      if (input.files.length) handler(Array.from(input.files));
      input.value = "";
    });
    ["dragover", "dragenter"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); });
    });
    drop.addEventListener("drop", function (e) {
      if (e.dataTransfer.files.length) handler(Array.from(e.dataTransfer.files));
    });
  }
  function isPdf(f) { return f.type === "application/pdf" || /\.pdf$/i.test(f.name); }

  /* ---------- 1. Dividir PDF ---------- */
  function initSplit() {
    if (!$("split-run")) return;
    var state = { bytes: null, name: "", pages: 0 };
    bindDrop("split-drop", "split-input", function (files) {
      var f = files[0];
      if (!isPdf(f)) { setStatus("split-status", "Solo se aceptan archivos PDF. ", "err"); return; }
      f.arrayBuffer().then(function (buf) {
        PDFLib.PDFDocument.load(buf, { ignoreEncryption: true }).then(function (doc) {
          state.bytes = buf; state.name = f.name; state.pages = doc.getPageCount();
          $("split-row").style.display = "flex";
          $("split-name").textContent = f.name;
          $("split-meta").textContent = fmtMB(f.size) + " · " + state.pages + " páginas";
          $("split-run").disabled = false;
          setStatus("split-status", "Archivo listo.", "ok");
        }).catch(function (e) { setStatus("split-status", "No se pudo leer el PDF: " + e.message, "err"); });
      });
    });
    $("split-clear").onclick = function () {
      state = { bytes: null, name: "", pages: 0 };
      $("split-row").style.display = "none"; $("split-run").disabled = true;
      $("split-result").classList.remove("show"); setStatus("split-status", "");
    };
    function parseRanges(text, total) {
      var nums = [];
      text.split(",").forEach(function (tok) {
        tok = tok.trim(); if (!tok) return;
        var m = tok.match(/^(\d+)\s*-\s*(\d+)$/);
        if (m) {
          var a = +m[1], b = +m[2]; if (a > b) { var t = a; a = b; b = t; }
          for (var i = a; i <= b; i++) nums.push(i);
        } else if (/^\d+$/.test(tok)) { nums.push(+tok); }
        else throw new Error("Rango no válido: “" + tok + "”. Usa números como 3 o 1-4.");
      });
      var uniq = Array.from(new Set(nums)).sort(function (x, y) { return x - y; });
      if (uniq.some(function (n) { return n < 1 || n > total; }))
        throw new Error("Hay páginas fuera del rango válido (1–" + total + ").");
      return uniq;
    }
    $("split-run").onclick = async function () {
      if (!state.bytes) return;
      var mode = document.querySelector('input[name="split-mode"]:checked').value;
      try {
        var src = await PDFLib.PDFDocument.load(state.bytes, { ignoreEncryption: true });
        if (mode === "extract") {
          var ranges = parseRanges($("split-ranges").value, state.pages);
          var out = await PDFLib.PDFDocument.create();
          var pages = await out.copyPages(src, ranges.map(function (n) { return n - 1; }));
          pages.forEach(function (p) { out.addPage(p); });
          var blob = await out.save();
          downloadBlob(new Blob([blob], { type: "application/pdf" }), "pdf-seleccion.pdf");
          showResult("split-result", "Descarga lista: <b>pdf-seleccion.pdf</b> con " + ranges.length + " página(s).");
          setStatus("split-status", "Listo. Revisa tu carpeta de descargas.", "ok");
        } else {
          var n = Math.max(1, parseInt($("split-chunks").value, 10) || 1);
          var parts = [], k = 1;
          for (var s = 0; s < state.pages; s += n) {
            var indexes = [];
            for (var j = s; j < Math.min(s + n, state.pages); j++) indexes.push(j);
            var doc = await PDFLib.PDFDocument.create();
            var copied = await doc.copyPages(src, indexes);
            copied.forEach(function (p) { doc.addPage(p); });
            var b = await doc.save();
            parts.push({ name: "parte-" + k + "-de-" + Math.ceil(state.pages / n) + ".pdf", blob: new Blob([b], { type: "application/pdf" }) });
            k++;
          }
          var html = "<b>" + parts.length + " archivos listos:</b><ul>";
          parts.forEach(function (p, i) {
            var url = URL.createObjectURL(p.blob);
            html += '<li><a href="' + url + '" download="' + p.name + '">' + p.name + "</a></li>";
          });
          html += "</ul><p class='hint'>Descarga cada parte desde los enlaces.</p>";
          showResult("split-result", html);
          setStatus("split-status", "Listo: " + parts.length + " partes.", "ok");
        }
      } catch (e) { setStatus("split-status", e.message, "err"); }
    };
  }

  /* ---------- 2. Combinar PDF ---------- */
  function initMerge() {
    if (!$("merge-run")) return;
    var files = [];
    function render() {
      var ul = $("merge-list"); ul.innerHTML = "";
      files.forEach(function (f, i) {
        var li = document.createElement("li"); li.className = "file-row";
        var meta = document.createElement("div"); meta.className = "meta";
        meta.innerHTML = "<b>" + (i + 1) + ". " + f.name + "</b><span>" + fmtMB(f.size) + "</span>";
        var up = document.createElement("button"); up.className = "btn small ghost"; up.textContent = "↑"; up.disabled = i === 0;
        var down = document.createElement("button"); down.className = "btn small ghost"; down.textContent = "↓"; down.disabled = i === files.length - 1;
        var del = document.createElement("button"); del.className = "btn small ghost"; del.textContent = "✕";
        up.onclick = function () { var t = files[i - 1]; files[i - 1] = files[i]; files[i] = t; render(); };
        down.onclick = function () { var t = files[i + 1]; files[i + 1] = files[i]; files[i] = t; render(); };
        del.onclick = function () { files.splice(i, 1); render(); };
        li.append(meta, up, down, del); ul.appendChild(li);
      });
      $("merge-run").disabled = files.length === 0;
    }
    bindDrop("merge-drop", "merge-input", function (fs) {
      var pdfs = fs.filter(isPdf);
      if (!pdfs.length) { setStatus("merge-status", "Solo se aceptan archivos PDF.", "err"); return; }
      var before = files.length;
      files = files.concat(pdfs).slice(0, 15);
      var added = files.length - before;
      var extra = files.length === 15 && before + pdfs.length > 15 ? " (máximo 15 archivos; los restantes no se agregaron)." : ".";
      setStatus("merge-status", added + " archivo(s) agregado(s)" + extra, "ok"); render();
    });
    $("merge-clear").onclick = function () { files = []; render(); $("merge-result").classList.remove("show"); setStatus("merge-status", ""); };
    $("merge-run").onclick = async function () {
      setStatus("merge-status", "Combinando PDFs… no cierres la pestaña.");
      try {
        var merged = await PDFLib.PDFDocument.create();
        for (var i = 0; i < files.length; i++) {
          var src = await PDFLib.PDFDocument.load(await files[i].arrayBuffer(), { ignoreEncryption: true });
          var pages = await merged.copyPages(src, src.getPageIndices());
          pages.forEach(function (p) { merged.addPage(p); });
        }
        var out = await merged.save();
        downloadBlob(new Blob([out], { type: "application/pdf" }), "pdf-combinado.pdf");
        showResult("merge-result", "Descarga lista: <b>pdf-combinado.pdf</b> (" + files.length + " archivos unidos).");
        setStatus("merge-status", "Listo.", "ok");
      } catch (e) { setStatus("merge-status", "No se pudo combinar: " + e.message, "err"); }
    };
  }

  /* ---------- 3. Girar PDF ---------- */
  function initRotate() {
    if (!$("rotate-run")) return;
    var file = null;
    bindDrop("rotate-drop", "rotate-input", function (fs) {
      var f = fs[0];
      if (!isPdf(f)) { setStatus("rotate-status", "Solo se aceptan archivos PDF.", "err"); return; }
      file = f; $("rotate-run").disabled = false;
      $("rotate-name").textContent = f.name;
      $("rotate-meta").textContent = fmtMB(f.size);
      $("rotate-row").style.display = "flex";
      setStatus("rotate-status", "Archivo listo.", "ok");
    });
    $("rotate-run").onclick = async function () {
      if (!file) return;
      var deg = parseInt($("rotate-angle").value, 10);
      setStatus("rotate-status", "Girando páginas…");
      try {
        var doc = await PDFLib.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
        doc.getPages().forEach(function (p) { p.setRotation(PDFLib.degrees(deg)); });
        var out = await doc.save();
        downloadBlob(new Blob([out], { type: "application/pdf" }), "pdf-girado-" + deg + ".pdf");
        showResult("rotate-result", "Descarga lista: <b>pdf-girado-" + deg + ".pdf</b>");
        setStatus("rotate-status", "Listo.", "ok");
      } catch (e) { setStatus("rotate-status", "No se pudo girar: " + e.message, "err"); }
    };
  }

  /* ---------- Cifrado AES-256 (PDF R6) para Proteger PDF ---------- */
  async function cryptoDigest(algo, data) { return new Uint8Array(await crypto.subtle.digest(algo, data)); }
  function concatBytes() {
    var n = 0, i;
    for (i = 0; i < arguments.length; i++) n += arguments[i].length;
    var out = new Uint8Array(n), o = 0;
    for (i = 0; i < arguments.length; i++) { out.set(arguments[i], o); o += arguments[i].length; }
    return out;
  }
  function randBytes(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function toHex(b) { return Array.from(b, function (x) { return x.toString(16).padStart(2, "0"); }).join(""); }
  function passwordBytes(text) { return new TextEncoder().encode(text.normalize("NFKC")).slice(0, 127); }
  async function aesCbc(keyBytes, iv, data, noPad) {
    var key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-CBC" }, false, ["encrypt"]);
    var enc = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: iv }, key, data));
    return noPad ? enc.slice(0, data.length) : enc;
  }
  /* ISO 32000-2 Algorithm 2.B: hash lento de contraseña para R6 */
  async function hashPwd(password, salt, extra) {
    var k = await cryptoDigest("SHA-256", concatBytes(password, salt, extra));
    var e = new Uint8Array([0]), round = 0, i, j, sum;
    while (round < 64 || e[e.length - 1] > round - 32) {
      var block = concatBytes(password, k, extra);
      var k1 = new Uint8Array(block.length * 64);
      for (i = 0; i < 64; i++) k1.set(block, i * block.length);
      e = await aesCbc(k.slice(0, 16), k.slice(16, 32), k1, true);
      sum = 0; for (j = 0; j < 16; j++) sum += e[j];
      var algo = ["SHA-256", "SHA-384", "SHA-512"][sum % 3];
      k = await cryptoDigest(algo, e);
      round++;
    }
    return k.slice(0, 32);
  }
  function permFlags(print, copy, edit) {
    var PERM = { print: 1 << 2, modify: 1 << 3, copy: 1 << 4, annotate: 1 << 5, fillForms: 1 << 8, accessibility: 1 << 9, assemble: 1 << 10, printHigh: 1 << 11 };
    var p = 0xFFFFF0C0;
    p |= PERM.accessibility;
    if (print) p |= PERM.print | PERM.printHigh;
    if (copy) p |= PERM.copy;
    if (edit) p |= PERM.modify | PERM.annotate | PERM.fillForms | PERM.assemble;
    return p | 0;
  }
  async function makeKeys(userText, ownerText, p) {
    var fileKey = randBytes(32);
    var user = passwordBytes(userText), owner = passwordBytes(ownerText);
    var none = new Uint8Array(0), zeroIv = new Uint8Array(16);
    var uVal = randBytes(8), uSalt = randBytes(8);
    var U = concatBytes(await hashPwd(user, uVal, none), uVal, uSalt);
    var UE = await aesCbc(await hashPwd(user, uSalt, none), zeroIv, fileKey, true);
    var oVal = randBytes(8), oSalt = randBytes(8);
    var O = concatBytes(await hashPwd(owner, oVal, U), oVal, oSalt);
    var OE = await aesCbc(await hashPwd(owner, oSalt, U), zeroIv, fileKey, true);
    var perms = new Uint8Array(16);
    new DataView(perms.buffer).setInt32(0, p, true);
    perms.set([0xFF, 0xFF, 0xFF, 0xFF], 4);
    perms.set([0x54, 0x61, 0x64, 0x62], 8);
    perms.set(randBytes(4), 12);
    var Perms = await aesCbc(fileKey, zeroIv, perms, true);
    return { fileKey: fileKey, U: U, UE: UE, O: O, OE: OE, Perms: Perms };
  }
  async function encryptData(fileKey, data) {
    var iv = randBytes(16);
    return concatBytes(iv, await aesCbc(fileKey, iv, data, false));
  }
  async function encryptValue(item, fileKey) {
    var L = PDFLib;
    if (item instanceof L.PDFString || item instanceof L.PDFHexString) {
      return L.PDFHexString.of(toHex(await encryptData(fileKey, item.asBytes())));
    }
    await encryptStrings(item, fileKey);
    return null;
  }
  async function encryptStrings(value, fileKey) {
    var L = PDFLib;
    if (value instanceof L.PDFDict) {
      var entries = value.entries();
      for (var k = 0; k < entries.length; k++) {
        var rep = await encryptValue(entries[k][1], fileKey);
        if (rep) value.set(entries[k][0], rep);
      }
    } else if (value instanceof L.PDFArray) {
      for (var i = 0; i < value.size; i++) {
        var r = await encryptValue(value.get(i), fileKey);
        if (r) value.set(i, r);
      }
    }
  }
  async function encryptObjects(context, fileKey) {
    var L = PDFLib, idx, ref, object;
    var objs = context.enumerateIndirectObjects();
    for (idx = 0; idx < objs.length; idx++) {
      ref = objs[idx][0]; object = objs[idx][1];
      if (object instanceof L.PDFRawStream) {
        var type = object.dict.get(L.PDFName.of("Type"));
        if (type === L.PDFName.of("XRef")) { context.delete(ref); continue; }
        await encryptStrings(object.dict, fileKey);
        var data = await encryptData(fileKey, object.contents);
        context.assign(ref, L.PDFRawStream.of(object.dict, data));
      } else {
        await encryptStrings(object, fileKey);
      }
    }
  }
  async function protectPdf(bytes, options) {
    var L = PDFLib;
    var doc = await L.PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
    var context = doc.context;
    var p = permFlags(!!options.print, !!options.copy, !!options.edit);
    var ownerText = options.ownerPw || toHex(randBytes(16));
    var keys = await makeKeys(options.openPw, ownerText, p);
    await encryptObjects(context, keys.fileKey);
    var hex = function (b) { return L.PDFHexString.of(toHex(b)); };
    var stdCF = context.obj({ AuthEvent: "DocOpen", CFM: "AESV3", Length: 32 });
    var enc = context.obj({
      Filter: "Standard", V: 5, R: 6, Length: 256,
      CF: context.obj({ StdCF: stdCF }), StmF: "StdCF", StrF: "StdCF",
      P: L.PDFNumber.of(p), EncryptMetadata: L.PDFBool.True
    });
    enc.set(L.PDFName.of("U"), hex(keys.U));
    enc.set(L.PDFName.of("UE"), hex(keys.UE));
    enc.set(L.PDFName.of("O"), hex(keys.O));
    enc.set(L.PDFName.of("OE"), hex(keys.OE));
    enc.set(L.PDFName.of("Perms"), hex(keys.Perms));
    context.trailerInfo.Encrypt = context.register(enc);
    var id = hex(randBytes(16));
    context.trailerInfo.ID = context.obj([id, id]);
    var saved = await doc.save({ useObjectStreams: false });
    return new Uint8Array(saved);
  }

  /* ---------- 4. Proteger PDF ---------- */
  function initLock() {
    if (!$("lock-run")) return;
    if (window.pdfjsLib) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://fastly.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    }
    var bytes = null;
    bindDrop("lock-drop", "lock-input", function (fs) {
      var f = fs[0];
      if (!isPdf(f)) { setStatus("lock-status", "Solo se aceptan archivos PDF.", "err"); return; }
      f.arrayBuffer().then(function (buf) {
        bytes = new Uint8Array(buf);
        $("lock-run").disabled = false;
        $("lock-name").textContent = f.name;
        $("lock-meta").textContent = fmtMB(f.size);
        $("lock-row").style.display = "flex";
        setStatus("lock-status", "Archivo listo. La contraseña debe tener al menos 8 caracteres.", "ok");
      });
    });
    $("lock-run").onclick = async function () {
      var pw = $("lock-pw").value, pw2 = $("lock-pw2").value;
      if (pw.length < 8) { setStatus("lock-status", "La contraseña debe tener al menos 8 caracteres.", "err"); return; }
      if (pw !== pw2) { setStatus("lock-status", "Las contraseñas no coinciden.", "err"); return; }
      if (!bytes) return;
      if (!window.crypto || !crypto.subtle) {
        setStatus("lock-status", "Esta herramienta funciona con conexión https (la que da Vercel) o en localhost; no al abrir el archivo con doble clic.", "err");
        return;
      }
      $("lock-run").disabled = true;
      try {
        setStatus("lock-status", "Cifrando con AES-256… no cierres la pestaña.");
        var out = await protectPdf(bytes, { openPw: pw, print: true, copy: false, edit: false });
        if (window.pdfjsLib) {
          try {
            var openWithout = await pdfjsLib.getDocument({ data: out.slice(0) }).promise;
            await openWithout.destroy();
            setStatus("lock-status", "Aviso: el archivo no exigió contraseña; no se descargó.", "err");
            return;
          } catch (err) { /* correcto: pide contraseña */ }
          try {
            var openWith = await pdfjsLib.getDocument({ data: out.slice(0), password: pw }).promise;
            await openWith.destroy();
          } catch (err) {
            setStatus("lock-status", "El archivo no abrió con la contraseña; repite la prueba.", "err");
            return;
          }
        }
        downloadBlob(new Blob([out], { type: "application/pdf" }), "pdf-protegido.pdf");
        showResult("lock-result", "Descarga lista: <b>pdf-protegido.pdf</b>. Cifrado AES-256. Guarda la contraseña en un lugar seguro: no existe recuperación.");
        setStatus("lock-status", "Listo. Impresión permitida; copia y edición bloqueadas.", "ok");
      } catch (e) {
        setStatus("lock-status", "No se pudo proteger: " + e.message, "err");
      } finally {
        $("lock-run").disabled = false;
      }
    };
  }

  /* ---------- 5. Numerar páginas ---------- */
  function initNumber() {
    if (!$("number-run")) return;
    var state = { bytes: null };
    bindDrop("number-drop", "number-input", function (fs) {
      var f = fs[0];
      if (!isPdf(f)) { setStatus("number-status", "Solo se aceptan archivos PDF.", "err"); return; }
      f.arrayBuffer().then(function (buf) {
        state.bytes = buf; $("number-run").disabled = false;
        $("number-name").textContent = f.name;
        $("number-meta").textContent = fmtMB(f.size);
        $("number-row").style.display = "flex";
        setStatus("number-status", "Archivo listo.", "ok");
      });
    });
    $("number-run").onclick = async function () {
      if (!state.bytes) return;
      setStatus("number-status", "Numerando páginas…");
      try {
        var doc = await PDFLib.PDFDocument.load(state.bytes, { ignoreEncryption: true });
        var helv = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
        var pos = $("number-pos").value;
        var size = parseInt($("number-size").value, 10) || 12;
        var margin = parseInt($("number-margin").value, 10) || 28;
        doc.getPages().forEach(function (p, i) {
          var w = p.getWidth(), h = p.getHeight(), x, y;
          if (pos === "br") { x = w - margin - 24; y = margin; }
          else if (pos === "bl") { x = margin; y = margin; }
          else if (pos === "tr") { x = w - margin - 24; y = h - margin - size; }
          else if (pos === "tl") { x = margin; y = h - margin - size; }
          else if (pos === "tc") { x = w / 2 - 8; y = h - margin - size; }
          else { x = w / 2 - 8; y = margin; }
          p.drawText(String(i + 1), { x: x, y: y, size: size, font: helv, color: PDFLib.rgb(0.1, 0.12, 0.16) });
        });
        var out = await doc.save();
        downloadBlob(new Blob([out], { type: "application/pdf" }), "pdf-numerado.pdf");
        showResult("number-result", "Descarga lista: <b>pdf-numerado.pdf</b> con " + doc.getPageCount() + " páginas numeradas.");
        setStatus("number-status", "Listo.", "ok");
      } catch (e) { setStatus("number-status", "No se pudo numerar: " + e.message, "err"); }
    };
  }

  /* ---------- 6. PDF a imagen ---------- */
  function initPdfToImage() {
    if (!$("img-run")) return;
    if (window.pdfjsLib) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://fastly.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    }
    var state = { bytes: null, name: "" };
    bindDrop("img-drop", "img-input", function (fs) {
      var f = fs[0];
      if (!isPdf(f)) { setStatus("img-status", "Solo se aceptan archivos PDF.", "err"); return; }
      f.arrayBuffer().then(function (buf) {
        state.bytes = buf; state.name = f.name; $("img-run").disabled = false;
        $("img-name").textContent = f.name;
        $("img-meta").textContent = fmtMB(f.size);
        $("img-row").style.display = "flex";
        setStatus("img-status", "Archivo listo.", "ok");
      });
    });
    $("img-run").onclick = async function () {
      if (!state.bytes) return;
      setStatus("img-status", "Cargando documento…");
      try {
        var pdf = await pdfjsLib.getDocument({ data: state.bytes.slice(0) }).promise;
        var fmt = $("img-format").value, scale = parseFloat($("img-scale").value);
        var items = [];
        for (var n = 1; n <= pdf.numPages; n++) {
          setStatus("img-status", "Página " + n + " de " + pdf.numPages + "…");
          var page = await pdf.getPage(n);
          var viewport = page.getViewport({ scale: scale });
          var canvas = document.createElement("canvas");
          canvas.width = viewport.width; canvas.height = viewport.height;
          await page.render({ canvasContext: canvas.getContext("2d"), viewport: viewport }).promise;
          var type = fmt === "PNG" ? "image/png" : "image/jpeg";
          var blob = await new Promise(function (res) { canvas.toBlob(res, type, 0.92); });
          items.push({ name: "pagina-" + n + "." + fmt.toLowerCase(), blob: blob });
        }
        var html = "<b>" + items.length + " imagen(es) lista(s):</b><ul>";
        items.forEach(function (it) {
          var url = URL.createObjectURL(it.blob);
          html += '<li><a href="' + url + '" download="' + it.name + '">' + it.name + "</a> (" + fmtMB(it.blob.size) + ")</li>";
        });
        html += "</ul>";
        showResult("img-result", html);
        setStatus("img-status", "Listo: " + items.length + " imágenes.", "ok");
      } catch (e) { setStatus("img-status", "No se pudo convertir: " + e.message, "err"); }
    };
  }

  /* ---------- 7. Imagen a PDF ---------- */
  function initImagesToPdf() {
    if (!$("images-run")) return;
    var files = [];
    function render() {
      var ul = $("images-list"); ul.innerHTML = "";
      files.forEach(function (f, i) {
        var li = document.createElement("li"); li.className = "file-row";
        var meta = document.createElement("div"); meta.className = "meta";
        meta.innerHTML = "<b>" + (i + 1) + ". " + f.name + "</b><span>" + fmtMB(f.size) + "</span>";
        var up = document.createElement("button"); up.className = "btn small ghost"; up.textContent = "↑"; up.disabled = i === 0;
        var down = document.createElement("button"); down.className = "btn small ghost"; down.textContent = "↓"; down.disabled = i === files.length - 1;
        var del = document.createElement("button"); del.className = "btn small ghost"; del.textContent = "✕";
        up.onclick = function () { var t = files[i - 1]; files[i - 1] = files[i]; files[i] = t; render(); };
        down.onclick = function () { var t = files[i + 1]; files[i + 1] = files[i]; files[i] = t; render(); };
        del.onclick = function () { files.splice(i, 1); render(); };
        li.append(meta, up, down, del); ul.appendChild(li);
      });
      $("images-run").disabled = files.length === 0;
    }
    bindDrop("images-drop", "images-input", function (fs) {
      var imgs = fs.filter(function (f) { return f.type === "image/jpeg" || f.type === "image/png"; });
      if (!imgs.length) { setStatus("images-status", "Solo se aceptan imágenes JPG o PNG.", "err"); return; }
      files = files.concat(imgs).slice(0, 30);
      setStatus("images-status", imgs.length + " imagen(es) agregada(s).", "ok"); render();
    });
    $("images-clear").onclick = function () { files = []; render(); $("images-result").classList.remove("show"); setStatus("images-status", ""); };
    $("images-run").onclick = async function () {
      setStatus("images-status", "Convirtiendo imágenes…");
      try {
        var doc = new jspdf.jsPDF({ unit: "mm", format: "a4" });
        var maxW = 190, maxH = 277;
        for (var i = 0; i < files.length; i++) {
          var dataUrl = await new Promise(function (res, rej) {
            var r = new FileReader();
            r.onload = function () { res(r.result); };
            r.onerror = rej;
            r.readAsDataURL(files[i]);
          });
          var img = await new Promise(function (res, rej) {
            var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = dataUrl;
          });
          var w = maxW, h = w * img.height / img.width;
          if (h > maxH) { h = maxH; w = h * img.width / img.height; }
          if (i > 0) doc.addPage("a4", img.width > img.height ? "landscape" : "portrait");
          var x = (doc.internal.pageSize.getWidth() - w) / 2;
          var y = (doc.internal.pageSize.getHeight() - h) / 2;
          doc.addImage(dataUrl, files[i].type === "image/png" ? "PNG" : "JPEG", x, y, w, h);
        }
        var blob = doc.output("blob");
        downloadBlob(blob, "imagenes.pdf");
        showResult("images-result", "Descarga lista: <b>imagenes.pdf</b> (" + files.length + " imagen(es)).");
        setStatus("images-status", "Listo.", "ok");
      } catch (e) { setStatus("images-status", "No se pudo convertir: " + e.message, "err"); }
    };
  }

  /* ---------- 8. Comprimir PDF (ligero) ---------- */
  function initCompress() {
    if (!$("compress-run")) return;
    if (window.pdfjsLib) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://fastly.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    }
    var state = { bytes: null, size: 0 };
    bindDrop("compress-drop", "compress-input", function (fs) {
      var f = fs[0];
      if (!isPdf(f)) { setStatus("compress-status", "Solo se aceptan archivos PDF.", "err"); return; }
      f.arrayBuffer().then(function (buf) {
        state.bytes = buf; state.size = f.size; $("compress-run").disabled = false;
        $("compress-name").textContent = f.name;
        $("compress-meta").textContent = fmtMB(f.size);
        $("compress-row").style.display = "flex";
        setStatus("compress-status", "Archivo listo. Aviso: esta compresión convierte el texto en imagen ligera.", "ok");
      });
    });
    $("compress-run").onclick = async function () {
      if (!state.bytes) return;
      try {
        var high = $("compress-quality") && $("compress-quality").value === "high";
        var scale = high ? 1.5 : 1.15;
        var quality = high ? 0.85 : 0.76;
        setStatus("compress-status", "Renderizando páginas en calidad " + (high ? "alta" : "equilibrada") + "…");
        var pdf = await pdfjsLib.getDocument({ data: state.bytes.slice(0) }).promise;
        var out = await PDFLib.PDFDocument.create();
        for (var n = 1; n <= pdf.numPages; n++) {
          var page = await pdf.getPage(n);
          var viewport = page.getViewport({ scale: scale });
          var canvas = document.createElement("canvas");
          canvas.width = viewport.width; canvas.height = viewport.height;
          var ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: viewport }).promise;
          var blob = await new Promise(function (res) { canvas.toBlob(res, "image/jpeg", quality); });
          var bytes = new Uint8Array(await blob.arrayBuffer());
          var dim = page.getViewport({ scale: 1 }).viewBox;
          var pg = out.addPage([dim[2], dim[3]]);
          var img = await out.embedJpg(bytes);
          pg.drawImage(img, { x: 0, y: 0, width: dim[2], height: dim[3] });
          setStatus("compress-status", "Página " + n + " de " + pdf.numPages + "…");
        }
        var result = await out.save();
        downloadBlob(new Blob([result], { type: "application/pdf" }), "pdf-comprimido.pdf");
        var before = fmtMB(state.size), after = fmtMB(result.length);
        var label = high ? "alta calidad" : "calidad equilibrada";
        var note = result.length > state.size ? " No se redujo: este documento es principalmente texto; la versión imagen pesa más y conviene conservar el original." : "";
        showResult("compress-result", "Descarga lista: <b>pdf-comprimido.pdf</b> (" + label + "). Peso anterior " + before + " → resultado " + after + "." + note);
        setStatus("compress-status", "Listo. Recuerda: el resultado es imagen por página (ya no se puede seleccionar texto).", "ok");
      } catch (e) { setStatus("compress-status", "No se pudo comprimir: " + e.message, "err"); }
    };
  }

  document.addEventListener("DOMContentLoaded", function () {
    var tool = document.body.getAttribute("data-tool");
    if (tool === "split") initSplit();
    else if (tool === "merge") initMerge();
    else if (tool === "rotate") initRotate();
    else if (tool === "lock") initLock();
    else if (tool === "number") initNumber();
    else if (tool === "pdf2img") initPdfToImage();
    else if (tool === "img2pdf") initImagesToPdf();
    else if (tool === "compress") initCompress();
  });
})();
