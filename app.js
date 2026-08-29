"use strict";

const fileInput = document.getElementById("fileInput");
const gallery = document.getElementById("gallery");
const emptyHint = document.getElementById("emptyHint");
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightboxImg");
const metaPanel = document.getElementById("metaPanel");
const lightboxClose = document.getElementById("lightboxClose");

fileInput.addEventListener("change", async () => {
  const files = [...fileInput.files].filter((f) => /\.jpe?g$/i.test(f.name) || f.type === "image/jpeg");
  if (!files.length) return;
  emptyHint.classList.add("hidden");

  const skipped = [];
  for (const file of files) {
    try {
      const buffer = await file.arrayBuffer();
      const exif = parseExif(buffer);
      const url = URL.createObjectURL(file);
      addCard(file, url, exif);
    } catch (err) {
      // Kaputte/nicht lesbare Datei ueberspringen, restliche Bilder weiter anzeigen
      skipped.push(file.name);
    }
  }
  fileInput.value = "";
  if (skipped.length) {
    alert("Uebersprungen (Datei nicht lesbar): " + skipped.join(", "));
  }
});

function addCard(file, url, exif) {
  const card = document.createElement("figure");
  card.className = "card";

  const img = document.createElement("img");
  img.src = url;
  img.alt = file.name;
  img.loading = "lazy";

  const caption = document.createElement("figcaption");
  const rows = formatExif(exif);
  const camera = rows.find(([k]) => k === "Kamera");
  caption.innerHTML =
    `<strong>${escapeHtml(file.name)}</strong><br>` +
    (camera ? escapeHtml(camera[1]) : "<em>keine EXIF-Daten</em>");

  card.appendChild(img);
  card.appendChild(caption);
  card.addEventListener("click", () => openLightbox(url, file.name, rows));
  gallery.appendChild(card);
}

function openLightbox(url, name, rows) {
  lightboxImg.src = url;
  metaPanel.innerHTML = `<h2>${escapeHtml(name)}</h2>`;

  if (rows.length) {
    const table = document.createElement("table");
    for (const [key, value] of rows) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<th>${escapeHtml(key)}</th><td>${escapeHtml(value)}</td>`;
      table.appendChild(tr);
    }
    metaPanel.appendChild(table);
  } else {
    const p = document.createElement("p");
    p.textContent = "Dieses Bild enthaelt keine lesbaren EXIF-Daten.";
    metaPanel.appendChild(p);
  }
  lightbox.classList.remove("hidden");
}

function closeLightbox() {
  lightbox.classList.add("hidden");
  lightboxImg.src = "";
}

lightboxClose.addEventListener("click", closeLightbox);
lightbox.addEventListener("click", (e) => {
  if (e.target === lightbox) closeLightbox();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeLightbox();
});

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}
