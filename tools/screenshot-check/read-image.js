// Reads the stored size, transparency and damage of a PNG or JPEG from its bytes
// (hq#2826). It does not decode the picture, so a rotation tag cannot change the size.
(function (root) {
  "use strict";

  var PNG_KIND = { 0: "grayscale", 2: "RGB", 3: "palette", 4: "grayscale with alpha", 6: "RGB with alpha" };
  var PNG_CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

  function text(b, at, n) {
    var s = "";
    for (var i = at; i < at + n && i < b.length; i++) s += String.fromCharCode(b[i]);
    return s;
  }
  function u16(b, at) { return b[at] * 256 + b[at + 1]; }
  function u32(b, at) { return b[at] * 16777216 + b[at + 1] * 65536 + b[at + 2] * 256 + b[at + 3]; }

  var CRC = null;
  function crc(b, from, to) {
    var c, i;
    if (!CRC) {
      CRC = new Uint32Array(256);
      for (i = 0; i < 256; i++) {
        c = i;
        for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        CRC[i] = c >>> 0;
      }
    }
    c = 0xffffffff;
    for (i = from; i < to; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // Names other common formats, so a renamed file gets a useful answer.
  function otherFormat(b) {
    var brand = text(b, 8, 4);
    if (/^GIF8/.test(text(b, 0, 4))) return "GIF";
    if (text(b, 0, 4) === "RIFF" && brand === "WEBP") return "WebP";
    if (text(b, 4, 4) === "ftyp") {
      if (/^avi[fs]$/.test(brand)) return "AVIF";
      if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand)) return "HEIC";
      return "video";
    }
    if (text(b, 0, 4) === "II*\0" || text(b, 0, 4) === "MM\0*") return "TIFF";
    if (text(b, 0, 5) === "%PDF-") return "PDF";
    if (text(b, 0, 4) === "8BPS") return "Photoshop";
    if (text(b, 0, 2) === "BM") return "BMP";
    if (/<svg[\s>]/i.test(text(b, 0, 1024))) return "SVG";
    return null;
  }

  // EXIF orientation, 1 to 8, from a TIFF block. 1 when it is missing or broken.
  function orientation(b, at, end) {
    var little = text(b, at, 2) === "II";
    if (!little && text(b, at, 2) !== "MM") return 1;
    function n16(p) { return p + 2 > end ? 0 : little ? b[p] + b[p + 1] * 256 : u16(b, p); }
    function n32(p) { return p + 4 > end ? 0 : little ? b[p] + b[p + 1] * 256 + b[p + 2] * 65536 + b[p + 3] * 16777216 : u32(b, p); }
    var dir = at + n32(at + 4);
    var count = n16(dir);
    for (var i = 0; i < count; i++) {
      var p = dir + 2 + i * 12;
      if (p + 12 > end) break;
      if (n16(p) === 0x0112) {
        var v = n16(p + 8);
        return v >= 1 && v <= 8 ? v : 1;
      }
    }
    return 1;
  }

  function readPng(b) {
    var out = { ok: false, format: "PNG", alpha: false, orientation: 1, damaged: false };
    if (b.length < 33 || text(b, 12, 4) !== "IHDR" || u32(b, 8) !== 13) {
      out.problem = "The file starts like a PNG but its size header is missing or cut off.";
      return out;
    }
    if (crc(b, 12, 29) !== u32(b, 29)) {
      out.problem = "The PNG size header is damaged, so its size cannot be trusted.";
      return out;
    }
    out.width = u32(b, 16);
    out.height = u32(b, 20);
    out.depth = b[24];
    var color = b[25];
    if (!out.width || !out.height || !(color in PNG_KIND)) {
      out.problem = "The PNG size header holds values that are not allowed.";
      return out;
    }
    out.ok = true;
    out.color = PNG_KIND[color];
    out.bits = out.depth * PNG_CHANNELS[color];
    out.rgb24 = color === 2 && out.depth === 8;
    out.alphaChannel = color === 4 || color === 6;
    out.trns = false;
    var pos = 33, data = false, end = false;
    while (pos + 12 <= b.length) {
      var len = u32(b, pos), name = text(b, pos + 4, 4), stop = pos + 8 + len;
      if (stop + 4 > b.length) break;
      if (crc(b, pos + 4, stop) !== u32(b, stop)) { out.damaged = true; break; }
      if (name === "tRNS") out.trns = true;
      if (name === "eXIf") out.orientation = orientation(b, pos + 8, stop);
      if (name === "IDAT" && len) data = true;
      pos = stop + 4;
      if (name === "IEND") { end = true; break; }
    }
    if (!data || !end) out.damaged = true;
    out.alpha = out.alphaChannel || out.trns;
    return out;
  }

  function readJpeg(b) {
    var out = { ok: false, format: "JPEG", alpha: false, orientation: 1, damaged: false };
    var pos = 2, scan = false;
    while (pos + 4 <= b.length) {
      if (b[pos] !== 0xff) break;
      var m = b[pos + 1];
      if (m === 0xff) { pos++; continue; }
      if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { pos += 2; continue; }
      if (m === 0xd9) break;
      var len = u16(b, pos + 2), end = pos + 2 + len;
      if (len < 2 || end > b.length) break;
      if (m === 0xe1 && text(b, pos + 4, 6) === "Exif\0\0") {
        out.orientation = orientation(b, pos + 10, end);
      } else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc && !out.ok && len >= 8) {
        out.depth = b[pos + 4];
        out.height = u16(b, pos + 5);
        out.width = u16(b, pos + 7);
        var parts = b[pos + 9];
        out.color = parts === 1 ? "grayscale" : parts === 3 ? "three color channels" : parts === 4 ? "four color channels" : parts + " channels";
        out.fourChannels = parts === 4;
        if (!out.width || !out.height) break;
        out.ok = true;
      } else if (m === 0xda) {
        scan = true;
        pos = end;
        break;
      }
      pos = end;
    }
    if (!out.ok) {
      out.problem = "The file starts like a JPEG but its size header is missing or cut off.";
      return out;
    }
    // Inside picture data 0xFF is always followed by 0x00, a restart or a new marker,
    // so FF D9 after the first scan is the real end of the picture.
    var closed = false;
    for (; scan && pos + 1 < b.length; pos++) {
      if (b[pos] === 0xff && b[pos + 1] === 0xd9) { closed = true; break; }
    }
    out.damaged = !closed;
    return out;
  }

  function readImage(bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (!b.length) return { ok: false, problem: "The file is empty." };
    if (b[0] === 0x89 && text(b, 1, 7) === "PNG\r\n\x1a\n") return readPng(b);
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return readJpeg(b);
    var other = otherFormat(b);
    return {
      ok: false,
      format: other,
      problem: other
        ? "This is a " + other + " file inside, whatever its name says. Export it as PNG or JPEG. Renaming the file does not convert it."
        : "This is not a PNG or JPEG file, or its first bytes are damaged."
    };
  }

  var api = { readImage: readImage };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ARR_READ_IMAGE = api;
})(typeof window !== "undefined" ? window : null);
