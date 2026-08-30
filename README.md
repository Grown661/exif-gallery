# EXIF Galerie

**Live-Demo:** https://grown661.github.io/exif-gallery/

Foto-Galerie, die EXIF-Metadaten (Kamera, Blende, ISO, Belichtungszeit, Brennweite, Aufnahmedatum) **direkt im Browser aus den JPEG-Bytes liest** — mit einem selbst geschriebenen Mini-Parser auf DataView-Basis, ohne externe EXIF-Library. Die Bilder verlassen den Rechner nie.

## Features

- Mehrere JPEGs per Datei-Dialog laden (nichts wird hochgeladen)
- **Eigener EXIF-Parser**: JPEG-Segmente → APP1/Exif → TIFF-Header (II/MM Byte-Order) → IFD0 + Exif-Sub-IFD
- Gelesene Felder: Kamera (Make/Model), Blende, ISO, Belichtungszeit, Brennweite, Aufnahmedatum
- Responsives Galerie-Grid mit Lazy-Loading
- Lightbox mit Grossansicht + Metadaten-Panel (`Esc` zum Schliessen)

## Stack

- HTML, CSS, Vanilla JavaScript
- `DataView` / `ArrayBuffer` fuer das Byte-Parsing
- Keine Dependencies, keine Build-Kette

## Setup & Start

```
index.html im Browser oeffnen, JPEG-Fotos laden — fertig.
```

## Screenshot

_(Screenshot folgt)_
