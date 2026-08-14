/*
 * pdf.js — Minimaler PDF-Generator ohne Fremdbibliotheken.
 *
 * Erzeugt PDF 1.4 mit den Standardschriften Helvetica / Helvetica-Bold in
 * WinAnsi-Kodierung (deckt deutsche Umlaute und ß korrekt ab).
 * Koordinaten werden von oben-links nach PDF-Konvention (unten-links) gedreht.
 */
(function (global) {
  'use strict';

  /* ---------------------------------------------------------------- Metrik */

  // Helvetica-Zeichenbreiten (Einheiten pro 1000) für ASCII 32..126.
  var W_REG = [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584
  ];

  var W_BOLD = [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
    611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584
  ];

  // Zeichen oberhalb von ASCII, die im Miniplan tatsächlich vorkommen können.
  // In Helvetica haben akzentuierte Glyphen die Breite ihres Grundbuchstabens.
  var EXTRA_REG = {
    0xC4: 667, 0xD6: 778, 0xDC: 722, 0xDF: 556, 0xE4: 556, 0xF6: 556, 0xFC: 556,
    0xE0: 556, 0xE1: 556, 0xE2: 556, 0xE8: 556, 0xE9: 556, 0xEA: 556, 0xEF: 278,
    0xF4: 556, 0xE7: 500, 0xC9: 667, 0xB7: 278, 0xB0: 400, 0xA7: 556, 0xA0: 278,
    0x96: 556, 0x97: 1000, 0x91: 222, 0x92: 222, 0x93: 333, 0x94: 333, 0x84: 333,
    0x85: 1000, 0x95: 350, 0x80: 556
  };

  var EXTRA_BOLD = {
    0xC4: 722, 0xD6: 778, 0xDC: 722, 0xDF: 611, 0xE4: 556, 0xF6: 611, 0xFC: 611,
    0xE0: 556, 0xE1: 556, 0xE2: 556, 0xE8: 556, 0xE9: 556, 0xEA: 556, 0xEF: 278,
    0xF4: 611, 0xE7: 556, 0xC9: 667, 0xB7: 278, 0xB0: 400, 0xA7: 556, 0xA0: 278,
    0x96: 556, 0x97: 1000, 0x91: 278, 0x92: 278, 0x93: 500, 0x94: 500, 0x84: 500,
    0x85: 1000, 0x95: 350, 0x80: 556
  };

  // Unicode-Zeichen, die in WinAnsi auf 0x80..0x9F liegen.
  var WINANSI_HIGH = {
    0x20AC: 0x80, 0x201A: 0x82, 0x201E: 0x84, 0x2026: 0x85, 0x2018: 0x91,
    0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96,
    0x2014: 0x97
  };

  /** Wandelt einen JS-String in WinAnsi-Bytes (als String mit Codes <= 0xFF). */
  function toWinAnsi(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c <= 0xFF) {
        // 0x80..0x9F ist in Latin-1 unbelegt und in WinAnsi anders vergeben.
        out += String.fromCharCode(c < 0x80 || c > 0x9F ? c : 0x3F);
      } else if (WINANSI_HIGH[c] !== undefined) {
        out += String.fromCharCode(WINANSI_HIGH[c]);
      } else {
        out += '?';
      }
    }
    return out;
  }

  /** Breite eines Strings in Punkt, bei gegebener Schriftgröße. */
  function textWidth(str, size, bold) {
    var enc = toWinAnsi(String(str));
    var table = bold ? W_BOLD : W_REG;
    var extra = bold ? EXTRA_BOLD : EXTRA_REG;
    var total = 0;
    for (var i = 0; i < enc.length; i++) {
      var c = enc.charCodeAt(i);
      if (c >= 32 && c <= 126) total += table[c - 32];
      else if (extra[c] !== undefined) total += extra[c];
      else total += 556;
    }
    return (total * size) / 1000;
  }

  /** Kürzt einen String mit Auslassungspunkten auf die verfügbare Breite. */
  function ellipsize(str, maxW, size, bold) {
    str = String(str);
    if (textWidth(str, size, bold) <= maxW) return str;
    var cut = str;
    while (cut.length > 1 && textWidth(cut + '\u2026', size, bold) > maxW) {
      cut = cut.slice(0, -1);
    }
    return cut + '\u2026';
  }

  /** Bricht Text auf maxW um und liefert maximal maxLines Zeilen. */
  function wrapText(str, maxW, size, bold, maxLines) {
    str = String(str || '').trim();
    if (!str) return [];
    var words = str.split(/\s+/);
    var lines = [];
    var line = '';
    for (var i = 0; i < words.length; i++) {
      var probe = line ? line + ' ' + words[i] : words[i];
      if (textWidth(probe, size, bold) <= maxW || !line) {
        line = probe;
      } else {
        lines.push(line);
        line = words[i];
        if (lines.length === maxLines) break;
      }
    }
    if (lines.length < maxLines && line) lines.push(line);
    // Passt der Rest nicht mehr, letzte Zeile kürzen.
    if (lines.length === maxLines) {
      var consumed = lines.join(' ');
      if (consumed.length < str.length) {
        lines[maxLines - 1] = ellipsize(lines[maxLines - 1] + ' \u2026', maxW, size, bold);
      }
    }
    return lines;
  }

  /* ------------------------------------------------------------- Dokument */

  /**
   * Lädt ein Bild und liefert rohe RGB-Pixel plus Maße. Transparente Bereiche
   * werden auf Weiß gelegt, weil PDF-Bilder ohne Maske keinen Alphakanal haben.
   */
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0);
        var px = ctx.getImageData(0, 0, c.width, c.height).data;
        var rgb = new Uint8Array(c.width * c.height * 3);
        for (var i = 0, j = 0; i < px.length; i += 4) {
          rgb[j++] = px[i];
          rgb[j++] = px[i + 1];
          rgb[j++] = px[i + 2];
        }
        resolve({ width: c.width, height: c.height, rgb: rgb });
      };
      img.onerror = function () { reject(new Error('Bild konnte nicht geladen werden.')); };
      img.src = src;
    });
  }

  /** Komprimiert mit zlib (das von PDFs erwartete FlateDecode-Format). */
  function deflate(bytes) {
    if (typeof CompressionStream === 'undefined') return Promise.resolve(null);
    try {
      var cs = new CompressionStream('deflate');
      var w = cs.writable.getWriter();
      w.write(bytes);
      w.close();
      return new Response(cs.readable).arrayBuffer()
        .then(function (b) { return new Uint8Array(b); })
        .catch(function () { return null; });
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  function PDFDoc(width, height) {
    this.width = width;
    this.height = height;
    this.pages = [];
    this.images = [];
    this.buf = null;
    this.newPage();
  }

  /**
   * Registriert ein Bild und liefert dessen Namen. `img` stammt aus loadImage.
   * Muss vor dem ersten drawImage aufgerufen werden.
   */
  PDFDoc.prototype.addImage = function (img) {
    var name = 'Im' + (this.images.length + 1);
    this.images.push({ name: name, data: img });
    return name;
  };

  /**
   * Zeichnet ein registriertes Bild. y ist die Oberkante.
   * mirror kehrt es waagerecht um.
   */
  PDFDoc.prototype.drawImage = function (name, x, y, w, h, mirror) {
    var py = this.height - y - h;
    this.buf.push('q');
    if (mirror) {
      this.buf.push(fmt(-w) + ' 0 0 ' + fmt(h) + ' ' + fmt(x + w) + ' ' + fmt(py) + ' cm');
    } else {
      this.buf.push(fmt(w) + ' 0 0 ' + fmt(h) + ' ' + fmt(x) + ' ' + fmt(py) + ' cm');
    }
    this.buf.push('/' + name + ' Do');
    this.buf.push('Q');
  };

  PDFDoc.prototype.newPage = function () {
    this.buf = [];
    this.pages.push(this.buf);
    return this.pages.length;
  };

  PDFDoc.prototype.pageCount = function () {
    return this.pages.length;
  };

  function fmt(n) {
    return (Math.round(n * 100) / 100).toString();
  }

  function rgb(color) {
    return fmt(color[0] / 255) + ' ' + fmt(color[1] / 255) + ' ' + fmt(color[2] / 255);
  }

  /** Gefülltes Rechteck; y ist die Oberkante (Ursprung oben links). */
  PDFDoc.prototype.rect = function (x, y, w, h, color) {
    this.buf.push(rgb(color) + ' rg');
    this.buf.push(fmt(x) + ' ' + fmt(this.height - y - h) + ' ' + fmt(w) + ' ' + fmt(h) + ' re f');
  };

  PDFDoc.prototype.line = function (x1, y1, x2, y2, color, lineWidth) {
    this.buf.push(rgb(color) + ' RG');
    this.buf.push(fmt(lineWidth) + ' w');
    this.buf.push(fmt(x1) + ' ' + fmt(this.height - y1) + ' m ' +
      fmt(x2) + ' ' + fmt(this.height - y2) + ' l S');
  };

  function escapePdfString(enc) {
    return enc.replace(/([\\()])/g, '\\$1').replace(/[\r\n]/g, ' ');
  }

  /**
   * Text ausgeben. y ist die Grundlinie von oben gemessen.
   * align: 'left' | 'center' | 'right'
   */
  PDFDoc.prototype.text = function (str, x, y, opts) {
    opts = opts || {};
    var size = opts.size || 10;
    var bold = !!opts.bold;
    var color = opts.color || [0, 0, 0];
    var align = opts.align || 'left';
    var s = String(str);
    if (!s) return;

    var px = x;
    if (align !== 'left') {
      var w = textWidth(s, size, bold);
      px = align === 'center' ? x - w / 2 : x - w;
    }

    this.buf.push('BT');
    this.buf.push('/' + (bold ? 'F2' : 'F1') + ' ' + fmt(size) + ' Tf');
    this.buf.push(rgb(color) + ' rg');
    this.buf.push(fmt(px) + ' ' + fmt(this.height - y) + ' Td');
    this.buf.push('(' + escapePdfString(toWinAnsi(s)) + ') Tj');
    this.buf.push('ET');
  };

  /** Häkchen als Vektorpfad, zentriert um (cx, cy). */
  PDFDoc.prototype.check = function (cx, cy, size, color) {
    var s = size / 2;
    this.buf.push(rgb(color) + ' RG');
    this.buf.push(fmt(size * 0.22) + ' w');
    this.buf.push('1 J 1 j');
    var y = this.height - cy;
    this.buf.push(fmt(cx - s) + ' ' + fmt(y + s * 0.05) + ' m ' +
      fmt(cx - s * 0.25) + ' ' + fmt(y - s * 0.6) + ' l ' +
      fmt(cx + s) + ' ' + fmt(y + s * 0.7) + ' l S');
    this.buf.push('0 J 0 j');
  };

  /* -------------------------------------------------------- Serialisierung */

  function bytesToBinaryString(bytes) {
    var s = '';
    // In Blöcken, damit der Aufrufstapel bei großen Bildern nicht überläuft.
    for (var i = 0; i < bytes.length; i += 8192) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return s;
  }

  PDFDoc.prototype.build = function () {
    var self = this;

    // Bilddaten vorab komprimieren (asynchron), dann das Dokument bauen.
    return Promise.all(self.images.map(function (im) {
      return deflate(im.data.rgb).then(function (packed) {
        return { name: im.name, img: im.data, packed: packed };
      });
    })).then(function (images) {
      var objects = [];   // 1-basiert; objects[i] ist der Body von Objekt i+1
      function addObject(body) {
        objects.push(body);
        return objects.length;
      }

      var pageCount = self.pages.length;
      // Objekt-Nummern vorab festlegen: 1 Catalog, 2 Pages, 3 F1, 4 F2,
      // danach die Bilder, danach je Seite ein Page- und ein Contents-Objekt.
      var catalogId = 1, pagesId = 2, f1Id = 3, f2Id = 4;
      var imgStart = 5;
      var pageStart = imgStart + images.length;
      var pageIds = [];
      for (var p = 0; p < pageCount; p++) {
        pageIds.push({ page: pageStart + p * 2, contents: pageStart + p * 2 + 1 });
      }

      addObject('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');

      var kids = pageIds.map(function (ids) { return ids.page + ' 0 R'; }).join(' ');
      addObject('<< /Type /Pages /Count ' + pageCount + ' /Kids [' + kids + '] >>');

      addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

      var xobjRefs = [];
      images.forEach(function (im, idx) {
        var raw = im.packed || im.img.rgb;
        var body = '<< /Type /XObject /Subtype /Image' +
          ' /Width ' + im.img.width + ' /Height ' + im.img.height +
          ' /ColorSpace /DeviceRGB /BitsPerComponent 8' +
          (im.packed ? ' /Filter /FlateDecode' : '') +
          ' /Length ' + raw.length + ' >>\nstream\n' +
          bytesToBinaryString(raw) + '\nendstream';
        addObject(body);
        xobjRefs.push('/' + im.name + ' ' + (imgStart + idx) + ' 0 R');
      });

      var xobjDict = xobjRefs.length
        ? ' /XObject << ' + xobjRefs.join(' ') + ' >>' : '';

      for (var i = 0; i < pageCount; i++) {
        var stream = self.pages[i].join('\n');
        addObject(
          '<< /Type /Page /Parent ' + pagesId + ' 0 R ' +
          '/MediaBox [0 0 ' + fmt(self.width) + ' ' + fmt(self.height) + '] ' +
          '/Resources << /Font << /F1 ' + f1Id + ' 0 R /F2 ' + f2Id + ' 0 R >>' +
          xobjDict + ' >> ' +
          '/Contents ' + pageIds[i].contents + ' 0 R >>'
        );
        addObject('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
      }

      // Zusammensetzen und dabei die Byte-Offsets für die xref-Tabelle mitzählen.
      // Alle Zeichen liegen bei <= 0xFF, daher entspricht String-Länge Byte-Länge.
      var out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
      var offsets = [];
      for (var n = 0; n < objects.length; n++) {
        offsets.push(out.length);
        out += (n + 1) + ' 0 obj\n' + objects[n] + '\nendobj\n';
      }

      var xrefPos = out.length;
      var total = objects.length + 1;
      out += 'xref\n0 ' + total + '\n';
      out += '0000000000 65535 f \n';
      for (var k = 0; k < offsets.length; k++) {
        out += ('0000000000' + offsets[k]).slice(-10) + ' 00000 n \n';
      }
      out += 'trailer\n<< /Size ' + total + ' /Root ' + catalogId + ' 0 R >>\n';
      out += 'startxref\n' + xrefPos + '\n%%EOF\n';

      var bytes = new Uint8Array(out.length);
      for (var b = 0; b < out.length; b++) bytes[b] = out.charCodeAt(b) & 0xFF;
      return new Blob([bytes], { type: 'application/pdf' });
    });
  };

  global.MiniPDF = {
    Doc: PDFDoc,
    textWidth: textWidth,
    wrapText: wrapText,
    ellipsize: ellipsize,
    loadImage: loadImage
  };
})(window);
