"use strict";

/**
 * Minimaler EXIF-Parser fuer JPEG — liest die Daten direkt aus den Bytes,
 * ohne externe Library.
 *
 * Vorgehen:
 *  1. JPEG-Segmente durchgehen, bis ein APP1-Segment (0xFFE1) mit "Exif\0\0" kommt
 *  2. Darin steckt ein TIFF-Block: Byte-Order (II/MM) + IFD0
 *  3. IFD0 liefert Make/Model/DateTime + Zeiger auf das Exif-Sub-IFD
 *  4. Exif-IFD liefert Blende, ISO, Belichtungszeit, Brennweite, Aufnahmedatum
 */

const EXIF_TAGS = {
  // IFD0
  0x010f: "Make",
  0x0110: "Model",
  0x0132: "DateTime",
  0x8769: "ExifIFDPointer",
  // Exif-Sub-IFD
  0x829a: "ExposureTime",
  0x829d: "FNumber",
  0x8827: "ISO",
  0x9003: "DateTimeOriginal",
  0x920a: "FocalLength",
};

function parseExif(arrayBuffer) {
  try {
    return parseExifUnsafe(arrayBuffer);
  } catch (e) {
    // Abgeschnittene/kaputte Datei: keine EXIF-Daten statt uncaught Error
    return null;
  }
}

function parseExifUnsafe(arrayBuffer) {
  const view = new DataView(arrayBuffer);

  // JPEG beginnt mit SOI-Marker 0xFFD8
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;

  // Segmente durchlaufen und APP1/Exif suchen
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) return null;
    const marker = view.getUint8(offset + 1);
    if (marker === 0xda) return null; // Start of Scan — keine Metadaten mehr
    const segLength = view.getUint16(offset + 2);

    if (marker === 0xe1) {
      // "Exif\0\0" pruefen
      if (
        offset + 10 <= view.byteLength &&
        view.getUint32(offset + 4) === 0x45786966 && // "Exif"
        view.getUint16(offset + 8) === 0x0000
      ) {
        return parseTiff(view, offset + 10);
      }
    }
    offset += 2 + segLength;
  }
  return null;
}

function parseTiff(view, tiffStart) {
  // TIFF-Header (Byte-Order + Magic + IFD0-Offset) braucht 8 Bytes
  if (tiffStart + 8 > view.byteLength) return null;
  // Byte-Order: "II" = little endian, "MM" = big endian
  const byteOrder = view.getUint16(tiffStart);
  let little;
  if (byteOrder === 0x4949) little = true;
  else if (byteOrder === 0x4d4d) little = false;
  else return null;

  if (view.getUint16(tiffStart + 2, little) !== 0x002a) return null;

  const ifd0Offset = view.getUint32(tiffStart + 4, little);
  const result = {};

  readIfd(view, tiffStart, tiffStart + ifd0Offset, little, result);

  if (result.ExifIFDPointer) {
    readIfd(view, tiffStart, tiffStart + result.ExifIFDPointer, little, result);
    delete result.ExifIFDPointer;
  }
  return Object.keys(result).length ? result : null;
}

function readIfd(view, tiffStart, ifdOffset, little, out) {
  if (ifdOffset + 2 > view.byteLength) return;
  const entryCount = view.getUint16(ifdOffset, little);

  for (let i = 0; i < entryCount; i++) {
    const entry = ifdOffset + 2 + i * 12;
    if (entry + 12 > view.byteLength) return;

    const tag = view.getUint16(entry, little);
    const name = EXIF_TAGS[tag];
    if (!name) continue;

    const type = view.getUint16(entry + 2, little);
    const count = view.getUint32(entry + 4, little);
    const value = readTagValue(view, tiffStart, entry, type, count, little);
    if (value !== null) out[name] = value;
  }
}

function readTagValue(view, tiffStart, entry, type, count, little) {
  const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 10: 8 };
  const size = typeSizes[type];
  if (!size) return null;

  const byteLength = size * count;
  // Werte > 4 Bytes stehen an einem Offset, kleinere direkt im Entry
  const valueOffset =
    byteLength > 4 ? tiffStart + view.getUint32(entry + 8, little) : entry + 8;
  if (valueOffset + byteLength > view.byteLength) return null;

  switch (type) {
    case 2: { // ASCII
      let s = "";
      for (let i = 0; i < count - 1; i++) {
        const c = view.getUint8(valueOffset + i);
        if (c === 0) break;
        s += String.fromCharCode(c);
      }
      return s.trim();
    }
    case 3: // SHORT
      return view.getUint16(valueOffset, little);
    case 4: // LONG
      return view.getUint32(valueOffset, little);
    case 5: { // RATIONAL
      const num = view.getUint32(valueOffset, little);
      const den = view.getUint32(valueOffset + 4, little);
      if (den === 0) return null;
      return { numerator: num, denominator: den, value: num / den };
    }
    case 10: { // SIGNED RATIONAL
      const num = view.getInt32(valueOffset, little);
      const den = view.getInt32(valueOffset + 4, little);
      if (den === 0) return null;
      return { numerator: num, denominator: den, value: num / den };
    }
    default:
      return null;
  }
}

/* --- Anzeige-Formatierung ---------------------------------------------- */

function formatExif(exif) {
  if (!exif) return [];
  const rows = [];

  const camera = [exif.Make, exif.Model].filter(Boolean).join(" ");
  if (camera) rows.push(["Kamera", camera]);

  if (exif.FNumber) rows.push(["Blende", "f/" + trimNum(exif.FNumber.value)]);

  if (exif.ExposureTime) {
    const t = exif.ExposureTime;
    const label =
      t.value >= 1
        ? trimNum(t.value) + " s"
        : `1/${Math.round(t.denominator / t.numerator)} s`;
    rows.push(["Belichtung", label]);
  }

  if (exif.ISO) rows.push(["ISO", String(exif.ISO)]);

  if (exif.FocalLength)
    rows.push(["Brennweite", trimNum(exif.FocalLength.value) + " mm"]);

  const date = exif.DateTimeOriginal || exif.DateTime;
  if (date) rows.push(["Aufnahme", formatExifDate(date)]);

  return rows;
}

function trimNum(n) {
  return Number(n.toFixed(1)).toString();
}

function formatExifDate(s) {
  // EXIF-Format: "YYYY:MM:DD HH:MM:SS"
  const m = s.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}, ${m[4]}` : s;
}
