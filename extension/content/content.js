// NaraVisi · extension/content/content.js
// Fungsi   : Content script: memindai gambar, panel aksesibel (Shadow DOM), membacakan deskripsi (Web Speech API).
// Disuntik sesuai permintaan (Alt+Shift+K / popup) atau mode Baca berurutan; aman bila disuntik berulang.
// Di halaman hanya alt / aria-label, data-naravisi, dan live region #naravisi-live yang disentuh.
// Kebutuhan: RF-06, RF-07, RF-08, RF-09, RF-11, RF-12, RF-19, RF-20, PF-02, PF-03, PF-05, PF-06, PF-07, PF-08, RNF-02, RNF-03, RNF-06
// Terkait  : background.js (pesan NV_*), shared/tokens.css (warna panel)

(() => {
  if (window.__naraVisiLoaded) return;
  window.__naraVisiLoaded = true;

  const MIN_SIDE = 100; // sisi terpendek < 100 px = ikon/hiasan, bukan konten
  const ROW_PX = 24; // urutan visual: posisi atas dibulatkan per baris 24 px
  const AUTO_RESERVE = 2; // sama dengan shared/config.js: sisakan kuota untuk pilihan manual
  const AUTO_PREFIX = 'Deskripsi NaraVisi: ';
  const HOST_ID = 'naravisi-host';
  const LIVE_ID = 'naravisi-live';
  const MARK_ATTR = 'data-naravisi-mark';
  const QUICK_MIN_WAIT_MS = 1000; // PF-05: AI menjawab sebelum 1 detik → deskripsi kilat dilewati
  const QUICK_MAX_WAIT_MS = 10000; // deskripsi lengkap tidak menunggu kilat lebih lama dari ini
  const SPEECH_START_TIMEOUT_MS = 2500; // mesin suara tak kunjung mulai → kalimat dianggap gagal, antrean lanjut

  const state = {
    open: false,
    images: [],
    index: 0,
    busy: false,
    lang: 'id',
    lastText: '',
    paused: false,
    cache: new Map(),
    host: null,
    root: null,
    markStyle: null,
    lastFocus: null,
    tts: null, // pengaturan suara dari server (UC-AKS-03)
    loggedIn: true,
    autoUsed: 0, // permintaan mode otomatis di dokumen ini (batas per halaman)
    autoDone: new Set(), // src yang sudah diproses → rute SPA baru tidak memproses ulang
    focusOn: false,
    focusBusy: false,
    pending: null, // PF-05: permintaan manual yang sedang menunggu AI { reqId, startedAt }
    antrean: null, // PF-05: Promise selesai dibacakannya antrean suara (lapis lokal → deskripsi AI)
    suaraGen: 0, // naik setiap suara dihentikan → kalimat yang masih mengantre dibatalkan
    lokal: null, // PF-05..PF-08: bagian lapis lokal untuk permintaan manual terakhir
    qrKode: null, // PF-07: { token, domain } tautan QR gambar terpilih (URL lengkap tetap di service worker)
    qrKonfirmasi: null, // PF-07: { token, sampai } menunggu tekan kedua "Buka …"
    reqSeq: 0,
  };

  // -------------------------------------------------------------------------
  // Pesan dari background
  // -------------------------------------------------------------------------
  // [RF-06] Memindai gambar — perintah dari service worker: buka panel, hitung gambar, mode otomatis
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) return; // hanya dari service worker NaraVisi sendiri
    if (message?.type === 'NV_TOGGLE') {
      if (state.open) closePanel();
      else openPanel();
      sendResponse({ open: state.open, count: state.images.length });
    } else if (message?.type === 'NV_COUNT') {
      // Pengumuman saat halaman dibuka: hanya menghitung, tidak menandai atau mengirim apa pun.
      sendResponse({ count: scanImages().length });
    } else if (message?.type === 'NV_AUTO_START') {
      autoDescribe(Number(message.max) || 0).then(sendResponse, () => sendResponse({ described: 0, stopped: 'error' }));
      return true; // respons asinkron
    } else if (message?.type === 'NV_LIVE' && typeof message.text === 'string') {
      announce(message.text.slice(0, 300));
      sendResponse({ ok: true });
    } else if (message?.type === 'NV_QUICK') {
      onQuick(message);
      sendResponse({ ok: true });
    } else if (message?.type === 'NV_FOCUS_ENABLE') {
      if (!state.focusOn) {
        state.focusOn = true;
        document.addEventListener('focusin', onFocusIn, true);
      }
      sendResponse({ ok: true });
    }
    return undefined;
  });

  // -------------------------------------------------------------------------
  // UC-GBR-01 Memindai gambar
  // -------------------------------------------------------------------------
  // [RF-06] Memindai gambar — gambar tersembunyi/terlalu kecil diabaikan
  function isVisible(el, rect) {
    if (rect.width < 1 || rect.height < 1) return false;
    if (typeof el.checkVisibility === 'function') {
      // Termasuk leluhur yang opacity 0 / visibility hidden.
      return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true });
    }
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0;
  }

  function toAbsolute(raw) {
    if (!raw || raw.startsWith('javascript:')) return null;
    try {
      return new URL(raw, document.baseURI).href;
    } catch {
      return null;
    }
  }

  // Ikon, logo, avatar, iklan: dikenali dari nama file atau kelas/id elemen & dua leluhurnya.
  const NOISE_RE = /(^|[^a-z])(icons?|ikon|logos?|avatars?|sprites?|emoji|badges?|ads?|advert\w*|iklan|sponsor\w*|tracking|pixel|spacer)([^a-z]|$)/i;
  // Alt yang tidak menjelaskan apa-apa ("image", "IMG_1234.jpg") dianggap tidak ada.
  const GENERIC_ALT_RE = /^(image|img|gambar|foto|photo|picture|pic|untitled|tanpa judul|thumbnail|thumb|null|undefined|-)$/i;
  const FILE_ALT_RE = /\.(jpe?g|png|gif|webp|avif|svg|bmp)$|^(img|dsc|image|photo|foto|screenshot)[-_ ]?\d+/i;

  const clip = (text, max = 120) => {
    const t = (text || '').replace(/\s+/g, ' ').trim();
    return t.length > max ? `${t.slice(0, max - 1)}…` : t;
  };

  function fileName(src) {
    if (!/^https?:/i.test(src || '')) return '';
    try {
      return decodeURIComponent(new URL(src).pathname.split('/').pop() || '');
    } catch {
      return '';
    }
  }

  /** "banjir-samarinda_800x600.jpg" → "banjir samarinda"; kosong bila hanya angka/hash. */
  function cleanFileName(src) {
    const name = fileName(src)
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/@\dx/gi, '')
      .replace(/[-_.+]+/g, ' ')
      .replace(/\b\d{2,4}x\d{2,4}\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (name.length < 3 || /^\d+$/.test(name) || /^[0-9a-f ]{8,}$/i.test(name) || FILE_ALT_RE.test(name)) return '';
    return name;
  }

  // [RF-07] Menampilkan gambar terdeteksi — menilai apakah alt asli bermakna ("image", "IMG_1234.jpg" = tidak)
  function isMeaningfulAlt(alt, src) {
    const t = (alt || '').trim();
    if (t.length < 3 || GENERIC_ALT_RE.test(t) || FILE_ALT_RE.test(t)) return false;
    return t.toLowerCase() !== fileName(src).toLowerCase();
  }

  // Alt asli sebelum disuntik NaraVisi (alt yang kita ubah tidak dikirim balik sebagai petunjuk).
  const originalAlts = new WeakMap();
  function originalAlt(item) {
    if (originalAlts.has(item.el)) return originalAlts.get(item.el);
    return item.el.hasAttribute('data-naravisi') ? '' : clip(item.alt, 300);
  }

  // [RF-06] Memindai gambar — ikon, logo, avatar & iklan diabaikan
  function isNoise(el, src) {
    if (NOISE_RE.test(fileName(src))) return true;
    for (let n = el, depth = 0; n && depth < 3; n = n.parentElement, depth += 1) {
      if (NOISE_RE.test(`${n.getAttribute('class') || ''} ${n.id || ''}`)) return true;
    }
    return false;
  }

  /** Keterangan terdekat: figcaption → aria-describedby → elemen ber-kelas caption/keterangan di sekitarnya. */
  function captionOf(el) {
    const figcaption = el.closest('figure')?.querySelector('figcaption');
    if (clip(figcaption?.textContent)) return clip(figcaption.textContent);
    const described = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent || '').join(' ');
    if (clip(described)) return clip(described);
    // Pola CMS umum: <div class="wp-caption"><img><p class="wp-caption-text">…</p></div>
    for (const scope of [el.parentElement, el.parentElement?.parentElement]) {
      const cap = scope?.querySelector(':scope > [class*="caption" i], :scope > [class*="keterangan" i]');
      if (cap && !cap.contains(el) && clip(cap.textContent)) return clip(cap.textContent);
    }
    return '';
  }

  /** Gambar latar CSS pertama yang berupa url(...) — gradien diabaikan. */
  function backgroundUrl(style) {
    const bg = style.backgroundImage;
    if (!bg || bg === 'none') return null;
    const match = bg.match(/url\(\s*(['"]?)(.*?)\1\s*\)/);
    return match ? toAbsolute(match[2]) : null;
  }

  // Kunci tetap per elemen <svg>, juga saat panel dibuka ulang.
  const svgKeys = new WeakMap();
  let svgCounter = 0;
  function inlineSvgKey(el) {
    if (!svgKeys.has(el)) svgKeys.set(el, `inline-svg:${++svgCounter}`);
    return svgKeys.get(el);
  }

  // [RF-06] Memindai gambar — mengenali <img>, SVG inline, dan gambar latar CSS
  /**
   * Satu elemen → item gambar, atau null bila bukan konten: terlalu kecil, dekoratif (alt="",
   * aria-hidden, role presentation/none), tidak terlihat, atau ikon/logo/avatar/iklan.
   */
  function inspect(el) {
    if (el.id === HOST_ID || el.id === LIVE_ID || el.closest(`#${HOST_ID}`)) return null;
    if (el.closest('[aria-hidden="true"]') || ['presentation', 'none'].includes(el.getAttribute('role'))) return null;
    const tag = el.localName;
    let kind;
    let src;
    let alt;

    if (tag === 'img' || (tag === 'input' && el.type === 'image')) {
      if (tag === 'img' && el.hasAttribute('alt') && !el.getAttribute('alt').trim()) return null; // alt="" = dekoratif (WCAG)
      src = toAbsolute(el.currentSrc || el.src || el.getAttribute('data-src') || '');
      kind = src && (/\.svg(?:[?#]|$)/i.test(src) || src.startsWith('data:image/svg')) ? 'svg' : 'img';
      alt = el.getAttribute('alt') || el.getAttribute('aria-label') || '';
    } else if (tag === 'svg') {
      if (el.parentElement?.closest('svg')) return null;
      src = inlineSvgKey(el); // kunci cache; isi SVG diambil saat dideskripsikan
      kind = 'inline-svg';
      alt = el.getAttribute('aria-label') || el.querySelector(':scope > title')?.textContent || '';
    } else {
      if (el.closest('svg')) return null; // elemen di dalam SVG bukan gambar latar
      src = backgroundUrl(getComputedStyle(el));
      kind = 'background';
      alt = el.getAttribute('aria-label') || '';
    }
    if (!src) return null;

    const rect = el.getBoundingClientRect();
    if (!isVisible(el, rect) || Math.min(rect.width, rect.height) < MIN_SIDE) return null;
    if (el.naturalWidth && Math.min(el.naturalWidth, el.naturalHeight) < MIN_SIDE) return null;
    if (isNoise(el, kind === 'inline-svg' ? '' : src)) return null;
    return {
      el,
      src,
      kind,
      alt: alt.trim(),
      title: (el.getAttribute('title') || '').trim(),
      inMain: Boolean(el.closest('main, article, [role="main"]')),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      // Posisi visual di dokumen: baris dibulatkan per 24 px, lalu kiri → kanan.
      row: Math.round((rect.top + window.scrollY) / ROW_PX),
      left: Math.round(rect.left + window.scrollX),
    };
  }

  /**
   * Apakah CSS mengubah urutan tampilan elemen ini dari urutan DOM? (flex/grid `order`,
   * arah terbalik, `grid-auto-flow: dense`, atau penempatan grid dengan nomor garis.)
   */
  function cssReordered(el) {
    for (let n = el, depth = 0; n?.parentElement && depth < 6; n = n.parentElement, depth += 1) {
      const parent = getComputedStyle(n.parentElement);
      if (!/flex|grid/.test(parent.display)) continue;
      const own = getComputedStyle(n);
      if (own.order !== '0') return true;
      if (parent.display.includes('flex') && /reverse/.test(`${parent.flexDirection} ${parent.flexWrap}`)) return true;
      if (parent.display.includes('grid')
        && (parent.gridAutoFlow.includes('dense') || /^-?\d/.test(own.gridRowStart) || /^-?\d/.test(own.gridColumnStart))) return true;
    }
    return false;
  }

  // [RF-07] Menampilkan gambar terdeteksi — mengurutkan gambar sesuai urutan baca pembaca layar
  /**
   * Urutan baca = urutan DOM (urutan NVDA/JAWS membaca halaman). Bila CSS menyusun ulang tampilan,
   * pakai posisi visual (atas → bawah, kiri → kanan). Gambar di <main>/<article> didahulukan, tetap berurutan.
   */
  function readingOrder(items) {
    const ordered = items.some((it) => cssReordered(it.el))
      ? items.map((it, dom) => ({ it, dom })).sort((a, b) => a.it.row - b.it.row || a.it.left - b.it.left || a.dom - b.dom).map(({ it }) => it)
      : items;
    return [...ordered.filter((it) => it.inMain), ...ordered.filter((it) => !it.inMain)];
  }

  // [RF-06] Memindai gambar — memindai seluruh halaman, tanpa duplikat
  /** Gambar konten tanpa duplikat src, dalam urutan baca. querySelectorAll sudah mengikuti urutan DOM. */
  function scanImages() {
    const seen = new Set();
    const found = [];
    for (const el of document.body?.querySelectorAll('*') ?? []) {
      const item = inspect(el);
      if (!item || seen.has(item.src)) continue;
      seen.add(item.src);
      found.push(item);
    }
    return readingOrder(found);
  }

  // -------------------------------------------------------------------------
  // SVG inline → data URL. Gaya dari CSS halaman (fill, stroke, ...) disalin ke atribut
  // style agar gambar tetap berwarna setelah dilepas dari halaman.
  // -------------------------------------------------------------------------
  const SVG_STYLE_PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'opacity',
    'font-family', 'font-size', 'font-weight', 'display', 'visibility'];
  const MAX_SVG_NODES = 3000;

  // [RF-09] Mengirim gambar ke AI — SVG inline diubah menjadi data URL sebelum dikirim
  function inlineSvgToDataUrl(svg) {
    const clone = svg.cloneNode(true);
    const originals = [svg, ...svg.querySelectorAll('*')];
    const copies = [clone, ...clone.querySelectorAll('*')];
    if (originals.length <= MAX_SVG_NODES) {
      originals.forEach((orig, i) => {
        const computed = getComputedStyle(orig);
        const css = SVG_STYLE_PROPS.map((p) => `${p}:${computed.getPropertyValue(p)}`).join(';');
        copies[i].setAttribute('style', `${copies[i].getAttribute('style') || ''};${css}`);
      });
    }
    const rect = svg.getBoundingClientRect();
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(Math.round(rect.width)));
    clone.setAttribute('height', String(Math.round(rect.height)));
    // <use href="#id"> yang menunjuk sprite di luar elemen ini: salin definisinya ke dalam klon.
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    clone.insertBefore(defs, clone.firstChild); // dipasang dulu agar sprite yang sama tidak disalin dua kali
    for (const use of clone.querySelectorAll('use')) {
      const ref = use.getAttribute('href') || use.getAttribute('xlink:href') || '';
      if (!ref.startsWith('#') || clone.querySelector(`#${CSS.escape(ref.slice(1))}`)) continue;
      const target = document.getElementById(ref.slice(1));
      if (target) defs.appendChild(target.cloneNode(true));
    }
    if (!defs.childNodes.length) defs.remove();
    const xml = new XMLSerializer().serializeToString(clone);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  }

  // [RF-07] Menampilkan gambar terdeteksi — menandai gambar terdeteksi dengan garis di halaman
  function markImages() {
    state.markStyle = document.createElement('style');
    state.markStyle.textContent = `
      [${MARK_ATTR}] { outline: 3px dashed #E8A33D !important; outline-offset: 2px !important; }
      [${MARK_ATTR}="active"] { outline: 4px solid #14213D !important; outline-offset: 3px !important;
        box-shadow: 0 0 0 3px #E8A33D !important; }
    `;
    document.documentElement.appendChild(state.markStyle);
    state.images.forEach((img) => img.el.setAttribute(MARK_ATTR, ''));
  }

  function unmarkImages() {
    state.images.forEach((img) => img.el.removeAttribute(MARK_ATTR));
    state.markStyle?.remove();
    state.markStyle = null;
  }

  // -------------------------------------------------------------------------
  // Panel (UC-GBR-02 Melihat daftar gambar, UC-GBR-03 Memilih gambar)
  // -------------------------------------------------------------------------
  // Salinan token warna dari shared/tokens.css (Shadow DOM tidak bisa memuat berkas extension
  // tanpa web_accessible_resources, yang akan membuat situs bisa mendeteksi NaraVisi).
  // e2e/run.mjs memastikan nilai di sini sama dengan tokens.css.
  const PANEL_CSS = `
    :host { all: initial; }
    [hidden] { display: none !important; }
    *, *::before, *::after { box-sizing: border-box; }
    .panel {
      --nv-paper: #F7F3EA;
      --nv-surface: #FFFDF8;
      --nv-tint: #FBEBD0;
      --nv-ink: #14213D;
      --nv-ink-muted: #5A5446;
      --nv-on-ink: #F7F3EA;
      --nv-line: #E2D9C6;
      --nv-field: #6E6553;
      --nv-marigold: #E8A33D;
      --nv-focus-inner: #14213D;
      --nv-error: #A63D2F;
      --nv-error-bg: #F8E3DE;
      --nv-ok: #2F6B3F;
      --nv-ok-bg: #E2EEDF;
      --nv-motion: 120ms;
      position: fixed; right: 16px; bottom: 16px; z-index: 2147483647;
      width: min(400px, calc(100vw - 32px)); max-height: min(600px, calc(100vh - 32px));
      display: flex; flex-direction: column;
      background: var(--nv-paper); color: var(--nv-ink);
      border: 2px solid var(--nv-ink); border-radius: 14px;
      box-shadow: 0 6px 20px rgba(20, 33, 61, .22);
      font: 16px/1.5 "NaraVisi Atkinson", system-ui, -apple-system, "Segoe UI", sans-serif;
      text-align: left;
    }
    @media (prefers-color-scheme: dark) {
      .panel {
        --nv-paper: #111A2C;
        --nv-surface: #1A2438;
        --nv-tint: #2A3550;
        --nv-ink: #F2ECDD;
        --nv-ink-muted: #BDB5A3;
        --nv-on-ink: #14213D;
        --nv-line: #2E3A55;
        --nv-field: #8C93A6;
        --nv-marigold: #E8A33D;
        --nv-focus-inner: #111A2C;
        --nv-error: #F08A78;
        --nv-error-bg: #3A2224;
        --nv-ok: #7CC48F;
        --nv-ok-bg: #1E3327;
        box-shadow: 0 6px 20px rgba(0, 0, 0, .5);
      }
    }
    @media (prefers-reduced-motion: reduce) { .panel { --nv-motion: 0ms; } }

    :focus-visible { outline: 3px solid var(--nv-marigold); outline-offset: 2px; box-shadow: 0 0 0 2px var(--nv-focus-inner); }
    header { display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 8px 8px 8px 14px; border-bottom: 1px solid var(--nv-line); }
    .brand { display: flex; align-items: center; gap: 8px; }
    .brand svg { flex: none; }
    h2 { margin: 0; font-size: 18px; font-weight: 700; line-height: 1.25; }
    h3 { margin: 0 0 4px; font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--nv-ink-muted); }
    .status { margin: 0; padding: 10px 14px; background: var(--nv-surface); border-bottom: 1px solid var(--nv-line); font-size: 15px; }
    .status:empty { display: none; }
    .status[data-tone="error"] { background: var(--nv-error-bg); color: var(--nv-error); font-weight: 700; }
    ul { list-style: none; margin: 0; padding: 8px; overflow-y: auto; flex: 1 1 auto; min-height: 60px; display: grid; gap: 4px; align-content: start; }
    ul:focus { outline: 3px solid var(--nv-marigold); outline-offset: -3px; box-shadow: inset 0 0 0 5px var(--nv-focus-inner); }
    li { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px; cursor: pointer; border: 2px solid transparent; }
    li .label { min-width: 0; }
    .thumb { flex: none; width: 48px; height: 48px; object-fit: cover; border-radius: 6px;
      border: 1px solid var(--nv-line); background: var(--nv-surface); }
    li:hover { background: var(--nv-surface); }
    li[aria-selected="true"] { background: var(--nv-tint); border-color: var(--nv-ink); box-shadow: inset 4px 0 0 var(--nv-marigold); }
    li .title { display: block; font-weight: 700; }
    li .meta { display: block; font-size: 13px; color: var(--nv-ink-muted); }
    .result { padding: 12px 14px; border-top: 1px solid var(--nv-line); background: var(--nv-surface); }
    .text { margin: 0 0 10px; font-size: 17px; }
    .controls { display: flex; flex-wrap: wrap; gap: 6px; }
    button { display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      min-height: 44px; min-width: 44px; padding: 6px 14px; border-radius: 10px;
      border: 2px solid var(--nv-ink); background: var(--nv-surface); color: var(--nv-ink);
      font: inherit; font-size: 15px; font-weight: 700; cursor: pointer;
      transition: background-color var(--nv-motion) ease-out; }
    button:hover { background: var(--nv-tint); }
    button[type="submit"], .action { background: var(--nv-ink); color: var(--nv-on-ink); }
    button[type="submit"]:hover, .action:hover { background: var(--nv-ink); text-decoration: underline; text-decoration-color: var(--nv-marigold); }
    .close { width: 44px; height: 44px; padding: 0; border-color: transparent; background: transparent; }
    .close svg { width: 22px; height: 22px; }
    .action { margin: 10px 14px 4px; }
    .report { display: grid; gap: 6px; margin-top: 12px; }
    .report label { font-weight: 700; font-size: 15px; }
    .report textarea, .report select { font: inherit; font-size: 15px; padding: 8px 10px; color: var(--nv-ink);
      background: var(--nv-paper); border: 2px solid var(--nv-field); border-radius: 10px; }
    .report textarea { min-height: 88px; resize: vertical; }
    .report select { min-height: 44px; }
    .help { margin: 0; padding: 8px 14px; font-size: 13px; line-height: 1.7; color: var(--nv-ink-muted); border-top: 1px solid var(--nv-line); }
    kbd { font: 12px ui-monospace, Consolas, monospace; color: var(--nv-ink); border: 1px solid currentColor; border-bottom-width: 2px; border-radius: 5px; padding: 0 4px; }
    @media (forced-colors: active) {
      li[aria-selected="true"] { outline: 2px solid Highlight; }
      :focus-visible { outline-color: Highlight; box-shadow: none; }
    }
  `;

  // Pilihan alasan laporan (RF-20) — sama dengan KATEGORI_LAPORAN di backend/src/services/reportService.js.
  const REPORT_CATEGORIES = [
    ['objek_salah', 'Objek atau orang disebut salah'],
    ['teks_salah', 'Tulisan di gambar salah dibaca'],
    ['kurang_lengkap', 'Deskripsi kurang lengkap'],
    ['jenis_salah', 'Jenis gambar salah'],
    ['tidak_pantas', 'Bahasa tidak pantas atau menyinggung'],
    ['lainnya', 'Lainnya'],
  ];
  // Teks statis milik extension (bukan data halaman) → aman untuk kerangka innerHTML panel.
  const REPORT_OPTIONS = ['<option value="">Pilih alasan…</option>', ...REPORT_CATEGORIES.map(([v, l]) => `<option value="${v}">${l}</option>`)].join('');

  // Logo & ikon tutup: SVG statis milik extension sendiri (tidak ada data halaman di dalamnya).
  const LOGO_SVG = `<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true" focusable="false">
    <path d="M4 24C11 13 37 13 44 24C37 35 11 35 4 24Z" fill="#E8A33D" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
    <path d="M16 23v2M20 21v6M24 18.5v11M28 21v6M32 23v2" fill="none" stroke="#14213D" stroke-width="2.75" stroke-linecap="round"/></svg>`;
  const CLOSE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor"
    stroke-width="2.25" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

  // Atkinson Hyperlegible: byte font diminta dari service worker lalu dipasang dengan FontFace,
  // jadi berkas font tidak perlu dibuka untuk situs. Gagal → panel memakai huruf sistem.
  let fontRequested = false;
  async function loadPanelFont() {
    if (fontRequested || !('fonts' in document)) return;
    fontRequested = true;
    try {
      const res = await chrome.runtime.sendMessage({ type: 'NV_FONTS' });
      for (const { weight, base64 } of res?.data ?? []) {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const face = new FontFace('NaraVisi Atkinson', bytes, { weight: String(weight) });
        document.fonts.add(await face.load());
      }
    } catch {
      // huruf sistem tetap terbaca
    }
  }

  // [RF-07] Menampilkan gambar terdeteksi — membangun panel Shadow DOM berisi daftar gambar
  // [RNF-02] Pembaca layar — panel memakai role listbox, label & live region
  function buildPanel() {
    const host = document.createElement('div');
    host.id = HOST_ID;
    host.dataset.tts = 'idle';
    host.dataset.state = 'idle';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>${PANEL_CSS}</style>
      <div class="panel" role="dialog" aria-modal="false" aria-labelledby="nv-title">
        <header>
          <div class="brand">${LOGO_SVG}<h2 id="nv-title">NaraVisi</h2></div>
          <button type="button" class="close" data-act="close" aria-label="Tutup NaraVisi">${CLOSE_SVG}</button>
        </header>
        <p class="status" id="nv-status" role="status" aria-live="polite"></p>
        <button type="button" class="action" id="nv-action" hidden></button>
        <ul id="nv-list" role="listbox" tabindex="0" aria-label="Daftar gambar pada halaman"></ul>
        <section class="result" id="nv-result" aria-labelledby="nv-result-title" hidden>
          <h3 id="nv-result-title">Deskripsi gambar<span id="nv-kind"></span></h3>
          <p class="text" id="nv-text" tabindex="-1"></p>
          <p class="text" id="nv-tambahan" hidden></p>
          <div class="controls" id="nv-qr" role="group" aria-label="Tautan kode QR" hidden>
            <button type="button" data-act="qr-salin">Salin tautan</button>
            <button type="button" data-act="qr-buka">Buka tautan…</button>
          </div>
          <div class="controls" role="group" aria-label="Kontrol suara">
            <button type="button" data-act="play">Putar</button>
            <button type="button" data-act="pause">Jeda</button>
            <button type="button" data-act="repeat">Ulang</button>
            <button type="button" data-act="stop">Berhenti</button>
            <button type="button" data-act="report">Laporkan</button>
          </div>
          <form class="report" id="nv-report" hidden>
            <label for="nv-kategori">Apa yang salah dari deskripsi ini?</label>
            <select id="nv-kategori">${REPORT_OPTIONS}</select>
            <label for="nv-reason">Catatan (opsional, maks. 500 karakter; wajib bila memilih Lainnya)</label>
            <textarea id="nv-reason" rows="3" maxlength="500"></textarea>
            <div class="controls">
              <button type="submit">Kirim laporan</button>
              <button type="button" data-act="report-cancel">Batal</button>
            </div>
          </form>
        </section>
        <p class="help">
          <kbd>↑</kbd>/<kbd>↓</kbd> pilih · <kbd>Enter</kbd> deskripsikan · <kbd>Spasi</kbd> jeda/lanjut ·
          <kbd>R</kbd> ulang · <kbd>S</kbd> berhenti · <kbd>L</kbd> laporkan · <kbd>Esc</kbd> tutup
        </p>
      </div>`;

    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onReportSubmit);
    return { host, root };
  }

  const $ = (sel) => state.root.querySelector(sel);

  function setStatus(message, tone = 'info') {
    const el = $('#nv-status');
    el.dataset.tone = tone;
    // Kosongkan dulu agar pembaca layar mengumumkan ulang pesan yang sama.
    el.textContent = '';
    requestAnimationFrame(() => {
      el.textContent = message;
    });
  }

  // Tombol tindakan kontekstual di bawah status (mis. "Masuk", "Lihat Premium").
  function setAction(label, page) {
    const btn = $('#nv-action');
    if (!label) {
      btn.hidden = true;
      btn.dataset.page = '';
      return;
    }
    btn.textContent = label;
    btn.dataset.page = page;
    btn.hidden = false;
  }

  const KIND_LABEL = { svg: 'Gambar vektor', 'inline-svg': 'Gambar vektor', background: 'Gambar latar' };

  /**
   * "Gambar 2 dari 6" + keterangan terdekat (figcaption/caption). Tanpa keterangan: alt asli, title,
   * atau nama file. Pendek supaya cepat didengar saat menelusuri daftar dengan panah.
   */
  function describeItemLabel(item, i) {
    const parts = [];
    if (KIND_LABEL[item.kind]) parts.push(KIND_LABEL[item.kind]);
    const caption = captionOf(item.el);
    const alt = originalAlt(item);
    const name = cleanFileName(item.src);
    if (caption) parts.push(caption);
    else if (alt) parts.push(`teks alternatif: “${clip(alt)}”`);
    else if (item.title) parts.push(clip(item.title));
    else if (name) parts.push(`nama file: ${name}`);
    else parts.push('tanpa keterangan');
    if (state.cache.has(item.src)) parts.push('sudah dideskripsikan');
    return { title: `Gambar ${i + 1} dari ${state.images.length}`, meta: parts.join(' · ') };
  }

  // [RF-07] Menampilkan gambar terdeteksi — isi daftar "Gambar 2 dari 6 · keterangan"
  function renderList() {
    const list = $('#nv-list');
    list.textContent = '';
    state.images.forEach((item, i) => {
      const li = document.createElement('li');
      const label = describeItemLabel(item, i);
      li.id = `nv-opt-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-label', `${label.title} · ${label.meta}`);
      li.dataset.index = String(i);
      // Thumbnail kecil untuk pengguna yang masih bisa melihat; disembunyikan dari pembaca layar.
      const thumb = document.createElement(item.kind === 'inline-svg' ? 'span' : 'img');
      thumb.className = 'thumb';
      thumb.setAttribute('aria-hidden', 'true');
      if (thumb.localName === 'img') {
        thumb.alt = '';
        thumb.loading = 'lazy';
        thumb.src = item.src;
      }
      const text = document.createElement('span');
      text.className = 'label';
      // Spasi di antara judul & keterangan: teks yang terlihat menjadi bagian dari nama aksesibel (WCAG 2.5.3,
      // penting bagi pengguna perintah suara). Nama yang dibacakan NVDA tetap dari aria-label di atas.
      text.innerHTML = '<span class="title"></span> <span class="meta"></span>';
      text.querySelector('.title').textContent = label.title;
      text.querySelector('.meta').textContent = label.meta;
      li.append(thumb, text);
      list.appendChild(li);
    });
    list.hidden = state.images.length === 0;
  }

  // [RF-08] Memilih gambar — memindah pilihan & aria-activedescendant
  function select(index, { scroll = true } = {}) {
    if (!state.images.length) return;
    state.index = (index + state.images.length) % state.images.length;
    const list = $('#nv-list');
    list.querySelectorAll('[role="option"]').forEach((li, i) => {
      li.setAttribute('aria-selected', String(i === state.index));
    });
    list.setAttribute('aria-activedescendant', `nv-opt-${state.index}`);
    $(`#nv-opt-${state.index}`)?.scrollIntoView({ block: 'nearest' });

    state.images.forEach((img, i) => img.el.setAttribute(MARK_ATTR, i === state.index ? 'active' : ''));
    const current = state.images[state.index];
    if (scroll && current.el.isConnected) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      current.el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    }
  }

  // [RF-07] Menampilkan gambar terdeteksi — membuka panel dan mengumumkan jumlah gambar
  function openPanel() {
    state.images = scanImages();
    const { host, root } = buildPanel();
    state.host = host;
    state.root = root;
    state.index = 0;
    state.lastFocus = document.activeElement;
    document.documentElement.appendChild(host);
    state.open = true;

    renderList();
    markImages();
    loadTts();
    loadPanelFont();

    const n = state.images.length;
    if (n === 0) {
      const msg = 'Tidak ada gambar yang dapat dideskripsikan pada halaman ini.';
      setStatus(msg);
      speak(msg);
      $('[data-act="close"]').focus();
      return;
    }
    select(0, { scroll: n === 1 });
    $('#nv-list').focus();
    const msg =
      n === 1
        ? '1 gambar ditemukan dan sudah dipilih. Tekan Enter untuk mendeskripsikan.'
        : `${n} gambar ditemukan. Gunakan panah atas dan bawah untuk memilih, lalu Enter untuk mendeskripsikan.`;
    setStatus(msg);
    speak(msg);
  }

  async function loadTts() {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'NV_GET_TTS' });
      if (res?.ok) {
        state.tts = res.data;
        state.lang = res.data.bahasa_deskripsi || state.lang;
        state.loggedIn = res.loggedIn;
        if (!res.loggedIn && state.open) setAction('Masuk atau daftar NaraVisi', 'masuk');
      }
    } catch {
      // extension diperbarui — ditangani saat mendeskripsikan
    }
  }

  // [RNF-03] Navigasi keyboard — Esc menutup panel; fokus kembali ke elemen semula
  function closePanel() {
    stopSpeech();
    unmarkImages();
    state.host?.remove();
    state.host = null;
    state.root = null;
    state.open = false;
    state.images = [];
    state.lastText = '';
    state.current = null;
    if (state.lastFocus && typeof state.lastFocus.focus === 'function' && state.lastFocus.isConnected) {
      state.lastFocus.focus();
    }
  }

  // -------------------------------------------------------------------------
  // UC-GBR-04..06 Mengirim gambar & menampilkan deskripsi
  // -------------------------------------------------------------------------
  async function blobUrlToDataUrl(url) {
    const blob = await (await fetch(url)).blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // [RNF-06] Pesan error jelas — kode galat → kalimat yang aman dibacakan
  function friendlyError(err) {
    const msg = String(err?.message || '');
    if (msg.includes('Extension context invalidated')) {
      return 'NaraVisi baru saja diperbarui. Muat ulang halaman ini lalu coba lagi.';
    }
    return msg || 'Terjadi kesalahan saat mendeskripsikan gambar.';
  }

  // Jenis gambar dari Gemini (ADR-22); kosong bila provider cadangan tidak mengenali jenis.
  const JENIS_LABEL = {
    foto: 'Foto', ilustrasi: 'Ilustrasi', grafik: 'Grafik', infografis: 'Infografis', tangkapan_layar: 'Tangkapan layar',
    diagram: 'Diagram', logo: 'Logo', meme: 'Meme', dokumen: 'Dokumen', lainnya: 'Lainnya',
  };

  // [RF-11] Menampilkan deskripsi teks — menampilkan teks deskripsi di panel
  function showResult(text, jenis, tambahan = '') {
    $('#nv-result').hidden = false;
    $('#nv-text').textContent = text;
    $('#nv-kind').textContent = JENIS_LABEL[jenis] ? ` · ${JENIS_LABEL[jenis]}` : '';
    state.host.dataset.jenis = jenis || '';
    tampilkanTambahan(tambahan);
    renderQr();
  }

  // [PF-07] Kode QR & barcode — info lapis lokal setelah deskripsi AI (mis. "Ada kode QR menuju rri.co.id.")
  function tampilkanTambahan(tambahan) {
    if (!state.root) return;
    const el = $('#nv-tambahan');
    el.textContent = tambahan || '';
    el.hidden = !tambahan;
  }

  // [RF-09] Mengirim gambar ke AI — meminta deskripsi ke service worker (pesan NV_DESCRIBE)
  /** Mengirim satu gambar ke service worker. `auto` = 'page' | 'focus' (mode otomatis) atau kosong (manual). */
  async function fetchDescription(item, auto, reqId) {
    let dataUrl = null;
    if (item.kind === 'inline-svg') dataUrl = inlineSvgToDataUrl(item.el);
    else if (item.src.startsWith('blob:')) dataUrl = await blobUrlToDataUrl(item.src);
    const res = await chrome.runtime.sendMessage({
      type: 'NV_DESCRIBE',
      src: item.kind === 'inline-svg' ? null : item.src,
      dataUrl,
      pageUrl: location.href,
      // Petunjuk untuk AI (bukan untuk disalin): alt asli, keterangan terdekat, judul halaman.
      context: { alt: originalAlt(item), caption: captionOf(item.el), page_title: clip(document.title, 300) },
      auto,
      reqId,
    });
    if (!res?.ok) {
      const e = new Error(res?.message || 'Server gagal memproses gambar.');
      e.code = res?.code;
      e.spoken = res?.spoken;
      e.sisa = res?.sisa;
      e.sederhana = res?.sederhana; // PF-05: deskripsi sederhana tanpa AI (bila server/AI gagal)
      e.pembuka = res?.pembuka; // PF-13: "Layanan AI sedang penuh. …" dibacakan sebelum hasil di perangkat
      throw e;
    }
    state.lang = res.data.lang || state.lang;
    state.cache.set(item.src, { text: res.data.text, riwayatId: res.data.riwayat_id, jenis: res.data.jenis });
    return res.data;
  }

  // [PF-04] Cadangan AI Gemini → BLIP — pemberitahuan sopan saat deskripsi dibuat model cadangan (mis. kuota Gemini habis)
  const FALLBACK_NOTE = ' Layanan AI utama sedang sibuk, jadi deskripsi ini dibuat oleh model cadangan dan mungkin lebih singkat.';

  // [RF-09] Mengirim gambar ke AI — Enter pada gambar terpilih → minta deskripsi
  // [RF-11] Menampilkan deskripsi teks — hasil ditampilkan lalu dibacakan
  async function describeCurrent() {
    const item = state.images[state.index];
    if (!item || state.busy) return;
    const number = state.index + 1;

    const cached = state.cache.get(item.src);
    if (cached) {
      stopSpeech();
      state.current = cached;
      state.qrKode = cached.qrKode ?? null;
      applyAlt(item, cached.text);
      showResult(cached.text, cached.jenis, cached.tambahan);
      setStatus(`Deskripsi gambar ${number}.`);
      state.antrean = speak(cached.tambahan ? `${cached.text} ${cached.tambahan}` : cached.text);
      return;
    }

    state.busy = true;
    state.host.dataset.state = 'loading';
    stopSpeech();
    setStatus(`Mendeskripsikan gambar ${number}… mohon tunggu.`);
    state.reqSeq += 1;
    const reqId = `${Date.now().toString(36)}-${state.reqSeq}-${Math.random().toString(36).slice(2, 8)}`;
    state.pending = { reqId, startedAt: performance.now() };
    // [PF-05] Deteksi objek lokal — lapis lokal permintaan ini: bagian yang tiba, yang sudah diantrekan, status AI
    state.lokal = { reqId, bagian: new Map(), sudah: new Set(), menunggu: [], mulai: false, ai: null };
    state.qrKode = null;
    state.qrKonfirmasi = null;
    const lokal = state.lokal;
    setTimeout(() => mulaiKilat(lokal), QUICK_MIN_WAIT_MS);

    try {
      const data = await fetchDescription(item, undefined, reqId);
      const { text, riwayat_id: riwayatId, kuota, jenis, fallback } = data;
      state.pending = null;
      await waitQuick(); // bagian lokal yang sudah diantrekan dibacakan dulu (tanpa tumpang tindih)
      if (!state.open) return; // panel ditutup saat menunggu

      // [PF-06] Teks di gambar (OCR) — Gemini sudah memuat teks_dalam_gambar → tulisan OCR tidak dibacakan lagi
      lokal.ai = { adaTeks: typeof data.teks_dalam_gambar === 'string' && data.teks_dalam_gambar.trim() !== '' };
      const tambahan = tambahanSetelahAi(lokal);
      state.current = { text, riwayatId, jenis, tambahan };
      const entri = state.cache.get(item.src);
      if (entri) Object.assign(entri, { tambahan, qrKode: state.qrKode });
      // Deskripsi juga masuk ke gambar asli → terbaca NVDA saat menelusuri halaman (tombol G). Hanya teks AI.
      applyAlt(item, text);
      showResult(text, jenis, tambahan);
      state.host.dataset.state = 'done';
      setAction(null);
      const sisa = kuota && kuota.batas != null ? ` Sisa kuota hari ini: ${kuota.sisa}.` : '';
      setStatus(`Deskripsi gambar ${number} siap.${fallback ? FALLBACK_NOTE : ''}${sisa}`);
      state.antrean = speak(tambahan ? `${text} ${tambahan}` : text);
    } catch (err) {
      state.pending = null;
      await waitQuick();
      if (!state.open) return;
      lokal.ai = { gagal: true };
      const message = friendlyError(err);
      state.host.dataset.state = 'error';
      setStatus(message, 'error');
      if (err.code === 'QUOTA_EXCEEDED') setAction('Lihat paket Premium', 'premium');
      else if (['NOT_LOGGED_IN', 'UNAUTHORIZED', 'SESSION_EXPIRED'].includes(err.code)) setAction('Masuk atau daftar NaraVisi', 'masuk');
      if (typeof err.sederhana === 'string' && err.sederhana) {
        // [PF-05] Deteksi objek lokal — cadangan: tidak di-cache, tidak masuk alt/riwayat; Enter lagi mencoba AI lagi
        state.current = { text: err.sederhana, riwayatId: null, jenis: null, lokal: true };
        showResult(err.sederhana, null);
        if (err.code === 'CONSENT_REQUIRED') {
          // Tanpa persetujuan data: hanya hasil di perangkat; alasan ditulis di status (tidak dibacakan ulang tiap gambar)
          setStatus(message, 'error');
          state.antrean = speak(`${err.pembuka || ''} ${err.sederhana}`.trim());
        } else if (typeof err.pembuka === 'string' && err.pembuka) {
          // [PF-13] Cadangan AI cloud gratis — AI cloud penuh: pesan jelas dulu, lalu hasil pengenalan di perangkat
          setStatus(`${err.pembuka} Kuota Anda tidak terpakai.`, 'error');
          state.antrean = speak(`${err.pembuka} ${err.sederhana} Kuota Anda tidak terpakai.`);
        } else state.antrean = speak(`${err.sederhana} ${message}`);
      } else if (!err.spoken) speak(message); // sudah dibacakan service worker → jangan dobel
    } finally {
      state.pending = null;
      state.busy = false;
    }
  }

  const URUTAN_BAGIAN = ['benda', 'tulisan', 'kode'];

  // [PF-05] Deteksi objek lokal — satu antrean suara: kalimat berikutnya baru dimulai setelah yang sebelumnya selesai
  function antre(text) {
    const gen = state.suaraGen;
    state.antrean = (state.antrean ?? Promise.resolve()).then(() => {
      if (gen !== state.suaraGen || !state.open) return undefined; // dihentikan (S, Esc, gambar lain)
      return speak(text);
    });
    return state.antrean;
  }

  // [PF-05] Deteksi objek lokal — bagian lokal (benda+warna → tulisan → kode QR) tiba dari service worker
  function onQuick({ reqId, bagian, text: quickText, kode }) {
    const lokal = state.lokal;
    if (!lokal || lokal.reqId !== reqId || typeof quickText !== 'string' || !quickText.trim()) return;
    const nama = URUTAN_BAGIAN.includes(bagian) ? bagian : 'benda';
    const text = clip(quickText, 400); // kalimat disusun service worker (shared/lapis-lokal.js)
    lokal.bagian.set(nama, text);
    if (nama === 'kode') simpanKode(kode);
    if (state.pending?.reqId === reqId) {
      // Menunggu AI: dibacakan bila AI belum menjawab setelah 1 detik (AI < 1 dtk → kilat dilewati).
      if (lokal.mulai) antreKilat(lokal, nama);
      else lokal.menunggu.push(nama);
    } else if (lokal.ai && !lokal.ai.gagal) {
      // Tiba setelah deskripsi AI: tambahkan di belakangnya bila masih perlu (QR; tulisan bila AI tanpa teks).
      const extra = tambahanSetelahAi(lokal);
      if (extra) {
        if (state.current) state.current.tambahan = [state.current.tambahan, extra].filter(Boolean).join(' ');
        tampilkanTambahan(state.current?.tambahan);
        antre(extra);
      }
    }
  }

  // [PF-05] Deteksi objek lokal — detik ke-1: AI belum menjawab → bacakan bagian lokal yang sudah tiba, berurutan
  function mulaiKilat(lokal) {
    if (state.lokal !== lokal || state.pending?.reqId !== lokal.reqId || !state.open) return;
    lokal.mulai = true;
    for (const nama of URUTAN_BAGIAN) if (lokal.menunggu.includes(nama)) antreKilat(lokal, nama);
    lokal.menunggu = [];
  }

  function antreKilat(lokal, nama) {
    if (lokal.sudah.has(nama)) return;
    lokal.sudah.add(nama);
    const text = lokal.bagian.get(nama);
    if (nama === 'benda') setStatus(`${text} Deskripsi lengkap sedang dibuat…`);
    antre(text);
  }

  // [PF-06] Teks di gambar (OCR) — tambahan setelah deskripsi AI. Aturannya sama dengan perluSetelahAi di
  // shared/lapis-lokal.js (content script tidak bisa mengimpor modul): kode QR selalu, tulisan hanya bila AI tidak
  // memuat teks gambar, benda tidak; bagian yang sudah terdengar tidak diulang.
  function tambahanSetelahAi(lokal) {
    const out = [];
    for (const nama of URUTAN_BAGIAN) {
      const text = lokal.bagian.get(nama);
      if (!text || lokal.sudah.has(nama)) continue;
      if (nama === 'kode' || (nama === 'tulisan' && !lokal.ai?.adaTeks)) {
        lokal.sudah.add(nama);
        out.push(text);
      }
    }
    return out.join(' ');
  }

  // [PF-05] Deteksi objek lokal — menunggu antrean suara lokal selesai dibacakan (dibatasi 10 detik)
  async function waitQuick() {
    const quick = state.antrean;
    if (!quick) return;
    let timer;
    await Promise.race([quick, new Promise((resolve) => { timer = setTimeout(resolve, QUICK_MAX_WAIT_MS); })]);
    clearTimeout(timer);
  }

  // [PF-07] Kode QR & barcode — panel hanya menyimpan domain + token; URL lengkap tetap di service worker
  function simpanKode(kode) {
    const tautan = (Array.isArray(kode) ? kode : []).find((k) => k?.jenis === 'tautan' && typeof k.token === 'string');
    state.qrKode = tautan ? { token: tautan.token, domain: String(tautan.domain || '').slice(0, 253) } : null;
    state.qrKonfirmasi = null;
    renderQr();
  }

  function renderQr() {
    if (!state.root) return;
    const box = $('#nv-qr');
    const k = state.qrKode;
    box.hidden = !k;
    if (!k) return;
    $('[data-act="qr-salin"]').textContent = `Salin tautan ${k.domain}`;
    $('[data-act="qr-buka"]').textContent = `Buka ${k.domain}…`;
  }

  // [PF-07] Kode QR & barcode — "Salin tautan": URL diminta dari service worker lewat token, lalu disalin
  async function qrSalin() {
    const k = state.qrKode;
    if (!k) return;
    const res = await chrome.runtime.sendMessage({ type: 'NV_QR_LINK', token: k.token, aksi: 'salin' }).catch(() => null);
    let ok = false;
    if (res?.ok && typeof res.data?.url === 'string') {
      try {
        await navigator.clipboard.writeText(res.data.url);
        ok = true;
      } catch {
        const area = document.createElement('textarea');
        area.value = res.data.url;
        state.root.append(area);
        area.select();
        ok = document.execCommand('copy');
        area.remove();
      }
    }
    const pesan = ok ? `Tautan ke ${k.domain} disalin.` : res?.message || 'Tautan tidak dapat disalin.';
    setStatus(pesan, ok ? 'info' : 'error');
    stopSpeech();
    speak(pesan);
  }

  // [PF-07] Kode QR & barcode — tab baru dibuka HANYA setelah konfirmasi yang dibacakan (tekan dua kali dalam 10 dtk)
  async function qrBuka() {
    const k = state.qrKode;
    if (!k) return;
    const now = Date.now();
    const konfirmasi = state.qrKonfirmasi;
    if (!konfirmasi || konfirmasi.token !== k.token || now > konfirmasi.sampai) {
      state.qrKonfirmasi = { token: k.token, sampai: now + 10000 };
      const tanya = `Buka ${k.domain} di tab baru? Tekan tombol Buka ${k.domain} sekali lagi dalam 10 detik untuk membuka.`;
      setStatus(tanya);
      stopSpeech();
      speak(tanya);
      return;
    }
    state.qrKonfirmasi = null;
    const res = await chrome.runtime.sendMessage({ type: 'NV_QR_LINK', token: k.token, aksi: 'buka' }).catch(() => null);
    const pesan = res?.ok ? `${k.domain} dibuka di tab baru.` : res?.message || 'Tautan tidak dapat dibuka.';
    setStatus(pesan, res?.ok ? 'info' : 'error');
    stopSpeech();
    speak(pesan);
  }

  // -------------------------------------------------------------------------
  // Mode otomatis: deskripsi dimasukkan ke alt gambar agar NVDA/JAWS membacanya saat menelusuri.
  // Pemeriksaan keamanan (http/https, Incognito, pengecualian, kuota) diulang di service worker.
  // -------------------------------------------------------------------------
  const hasPasswordField = () => Boolean(document.querySelector('input[type="password"]'));

  /** Tunggu halaman tenang: ±2 detik lalu saat browser menganggur. */
  const settle = () =>
    new Promise((resolve) => setTimeout(resolve, 2000)).then(
      () => new Promise((resolve) => ('requestIdleCallback' in window ? requestIdleCallback(resolve, { timeout: 2000 }) : resolve())),
    );

  // <img>, <input type=image>, dan <svg> inline bisa membawa nama untuk pembaca layar; gambar latar CSS tidak.
  const canHoldAlt = (item) => item.kind === 'img' || item.kind === 'svg' || item.kind === 'inline-svg';

  // [PF-03] Deskripsi ke alt gambar — deskripsi disuntikkan ke alt gambar asli; alt bermakna tidak ditimpa
  /**
   * Suntikkan deskripsi ke gambar asli supaya NVDA/JAWS membacanya saat menelusuri halaman (panah, H, G):
   * - tanpa alt              → alt="<deskripsi>"
   * - alt pendek/generik      → alt="<alt asli>. Deskripsi NaraVisi: <deskripsi>"
   * - alt bermakna            → TIDAK disentuh
   * Hanya atribut nama (alt, atau aria-label bila gambar memakainya / SVG inline) dan data-naravisi="1".
   */
  function applyAlt(item, text) {
    const el = item.el;
    if (!el.isConnected || !canHoldAlt(item) || el.hasAttribute('aria-labelledby')) return false;
    const attr = item.kind === 'inline-svg' || el.hasAttribute('aria-label') ? 'aria-label' : 'alt';
    const base = originalAlts.has(el) ? originalAlts.get(el) : item.kind === 'inline-svg' ? item.alt : (el.getAttribute(attr) || '').trim();
    if (isMeaningfulAlt(base, item.src)) return false;
    originalAlts.set(el, base);
    el.setAttribute(attr, base ? `${base.replace(/[\s.]+$/, '')}. ${AUTO_PREFIX}${text}` : text);
    if (item.kind === 'inline-svg' && !el.hasAttribute('role')) el.setAttribute('role', 'img');
    el.setAttribute('data-naravisi', '1');
    return true;
  }

  async function describeFor(item, auto) {
    const cached = state.cache.get(item.src);
    if (cached) return { text: cached.text, fresh: false };
    const data = await fetchDescription(item, auto);
    return { text: data.text, kuota: data.kuota, fresh: true };
  }

  // --- Pengumuman sopan (aria-live="polite") untuk pembaca layar: tidak menyela NVDA yang sedang membaca.
  let liveRegion = null;
  function ensureLive() {
    if (liveRegion?.isConnected) return liveRegion;
    const host = document.createElement('div');
    host.id = LIVE_ID;
    // Tersembunyi secara visual, tetap terbaca pembaca layar.
    host.style.cssText = 'position:fixed!important;width:1px!important;height:1px!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important;margin:-1px!important;';
    const root = host.attachShadow({ mode: 'open' });
    const region = document.createElement('div');
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    root.append(region);
    (document.body || document.documentElement).appendChild(host);
    liveRegion = region;
    return region;
  }

  // [RNF-02] Pembaca layar — pengumuman sopan lewat live region tersembunyi
  function announce(text) {
    const region = ensureLive();
    region.textContent = '';
    region.getRootNode().host.dataset.last = text; // dipakai uji otomatis
    setTimeout(() => {
      region.textContent = text;
    }, 100);
  }

  // -------------------------------------------------------------------------
  // Mode "Baca berurutan": gambar tanpa alt bermakna diproses SATU PER SATU dari atas ke bawah,
  // yang terlihat/hampir terlihat lebih dulu, lalu lanjut saat pengguna menggulir/membaca. Maks. N per halaman.
  // -------------------------------------------------------------------------
  const seq = { near: new Set(), observer: null, candidates: [], total: 0, described: 0, skippedPlain: 0, running: false, stopped: null, kuota: null, onIdle: null };

  const STOP_TEXT = {
    quota: (sisa) => `Baca berurutan berhenti: sisa kuota hari ini ${sisa}, disisakan untuk pilihan Anda.`,
    daily: () => 'Baca berurutan berhenti: batas harian tercapai.',
    password: () => 'Baca berurutan berhenti karena halaman ini memiliki kolom kata sandi.',
  };

  function finishSequence(stopped) {
    seq.stopped = seq.stopped || stopped;
    seq.observer?.disconnect();
    seq.observer = null;
  }

  function settleIdle() {
    const done = seq.onIdle;
    seq.onIdle = null;
    done?.({ described: seq.described, stopped: seq.stopped, kuota: seq.kuota, candidates: seq.total, polos: seq.skippedPlain });
  }

  // [PF-02] Baca berurutan — memproses antrean gambar satu per satu dari atas ke bawah
  /** Ambil gambar berikutnya (urutan baca) yang sedang/hampir terlihat; tidak ada → menunggu guliran. */
  async function pump() {
    if (seq.running) return;
    const budgetLeft = seq.described < seq.total && !seq.stopped;
    const next = budgetLeft ? seq.candidates.find((it) => !state.autoDone.has(it.src) && seq.near.has(it.el)) : null;
    if (!next) {
      if (!budgetLeft) finishSequence();
      settleIdle(); // jawaban pertama ke service worker; proses tetap lanjut saat pengguna menggulir
      return;
    }
    seq.running = true;
    state.autoDone.add(next.src);
    try {
      if (hasPasswordField()) {
        finishSequence('password');
        announce(STOP_TEXT.password());
        return;
      }
      const result = await describeFor(next, 'page');
      if (result.fresh) {
        state.autoUsed += 1;
        seq.kuota = result.kuota ?? seq.kuota;
      }
      if (applyAlt(next, result.text)) {
        seq.described += 1;
        announce(`Gambar ${seq.described} dari ${seq.total} sudah dideskripsikan.`);
      }
      const k = seq.kuota;
      if (seq.described < seq.total && k && k.batas != null && k.sisa <= AUTO_RESERVE) {
        finishSequence('quota');
        setTimeout(() => announce(STOP_TEXT.quota(k.sisa)), 1500); // setelah pengumuman progres
      }
    } catch (err) {
      if (err.code === 'AUTO_SKIPPED_PLAIN') {
        // [PF-05] Deteksi objek lokal — gambar hampir polos tanpa objek dilewati; urutan lanjut ke gambar berikutnya
        seq.skippedPlain += 1;
        const left = seq.candidates.filter((it) => !state.autoDone.has(it.src)).length;
        seq.total = Math.min(seq.total, seq.described + left);
      } else {
        const reason = { AUTO_RESERVE: 'quota', AUTO_DAILY_LIMIT: 'daily' }[err.code] || 'error';
        finishSequence(reason);
        if (reason === 'quota') announce(STOP_TEXT.quota(err.sisa ?? AUTO_RESERVE));
        else if (reason === 'daily') announce(STOP_TEXT.daily());
      }
    } finally {
      seq.running = false;
    }
    pump();
  }

  // [PF-02] Baca berurutan — memulai Baca berurutan dengan batas per halaman
  async function autoDescribe(max) {
    await settle();
    if (hasPasswordField()) return { described: 0, skipped: 'password' };
    if (seq.observer) return { described: 0, stopped: 'running', candidates: seq.total }; // sudah berjalan di dokumen ini
    const budget = Math.max(0, max - state.autoUsed);
    seq.candidates = scanImages().filter(
      (it) => canHoldAlt(it) && !it.el.hasAttribute('data-naravisi') && !isMeaningfulAlt(it.alt, it.src) && !state.autoDone.has(it.src),
    );
    seq.total = Math.min(budget, seq.candidates.length);
    seq.described = 0;
    seq.skippedPlain = 0;
    seq.stopped = null;
    seq.kuota = null;
    if (!seq.total) return { described: 0, stopped: null, candidates: 0 };

    ensureLive(); // live region dibuat sebelum pengumuman pertama
    return new Promise((resolve) => {
      seq.onIdle = resolve;
      // "Hampir terlihat" = sampai satu layar di bawah/atas viewport.
      seq.observer = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting) seq.near.add(e.target);
          else seq.near.delete(e.target);
        }
        pump();
      }, { rootMargin: '100% 0px' });
      seq.candidates.forEach((it) => seq.observer.observe(it.el));
    });
  }

  // [PF-02] Baca berurutan — gambar tanpa alt yang difokus → dideskripsikan
  /** Fokus Tab jatuh ke <img> atau tautan/tombol yang isinya hanya gambar tanpa alt bermakna. */
  function onFocusIn(event) {
    const target = event.target;
    if (!(target instanceof Element) || target.closest(`#${HOST_ID}`)) return;
    let img = null;
    if (target.localName === 'img') img = target;
    else if (
      target.matches('a[href], button, [role="link"], [role="button"]') &&
      !target.textContent.trim() && !target.getAttribute('aria-label') && !target.getAttribute('title')
    ) img = target.querySelector('img');
    if (!img || img.hasAttribute('data-naravisi') || hasPasswordField()) return;
    const item = inspect(img);
    if (!item || isMeaningfulAlt(item.alt, item.src)) return;
    describeOnFocus(item);
  }

  async function describeOnFocus(item) {
    if (state.focusBusy) return;
    state.focusBusy = true;
    try {
      const result = await describeFor(item, 'focus');
      applyAlt(item, result.text);
      // Deskripsi baru dibacakan service worker (chrome.tts); dari cache dibacakan di sini.
      if (!result.fresh) speak(`${AUTO_PREFIX}${result.text}`);
    } catch {
      // alasan (kuota, pengecualian) sudah ditangani service worker
    } finally {
      state.focusBusy = false;
    }
  }

  // -------------------------------------------------------------------------
  // UC-GBR-07 Membacakan deskripsi (Web Speech API)
  // -------------------------------------------------------------------------
  let lastTtsSpeaking = false;
  function setTts(value) {
    if (state.host) state.host.dataset.tts = value;
    const speaking = value === 'speaking' || value === 'queued';
    if (speaking !== lastTtsSpeaking) {
      lastTtsSpeaking = speaking;
      chrome.runtime.sendMessage({ type: 'NV_TTS_STATE', speaking }).catch(() => {});
    }
  }

  async function getLatestTts() {
    try {
      if (chrome.storage?.local) {
        const { nvTts } = await chrome.storage.local.get('nvTts');
        if (nvTts) {
          state.tts = nvTts;
          state.lang = nvTts.bahasa_deskripsi || state.lang;
          return nvTts;
        }
      }
    } catch {
      // fallback ke message NV_GET_TTS di bawah
    }
    try {
      const res = await chrome.runtime.sendMessage({ type: 'NV_GET_TTS' });
      if (res?.ok && res.data) {
        state.tts = res.data;
        state.lang = res.data.bahasa_deskripsi || state.lang;
        state.loggedIn = res.loggedIn;
        return res.data;
      }
    } catch {
      // pakai state.tts terakhir
    }
    return state.tts ?? {};
  }

  function muatDaftarSuara(synth, timeoutMs = 800) {
    const existing = synth.getVoices();
    if (existing.length || !('onvoiceschanged' in synth)) return Promise.resolve(existing);
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        synth.removeEventListener?.('voiceschanged', finish);
        clearTimeout(timer);
        resolve(synth.getVoices());
      };
      const timer = setTimeout(finish, timeoutMs);
      synth.addEventListener?.('voiceschanged', finish);
    });
  }

  // [RF-19] Ubah kecepatan, nada & suara — memilih suara sesuai pengaturan (Premium) dan bahasa
  function cocokkanSuara(daftarSuara, pilihanList, langFallback) {
    const kandidat = pilihanList.map((p) => String(p || '').trim()).filter(Boolean);
    for (const pilihan of kandidat) {
      const exact = daftarSuara.find((v) => v.voiceURI === pilihan || v.name === pilihan);
      if (exact) return exact;

      const bersih = pilihan.replace(/\s*\([^)]+\)\s*$/, '').trim().toLowerCase();
      if (bersih) {
        const partial = daftarSuara.find((v) => {
          const nama = (v.name || '').toLowerCase();
          const uri = (v.voiceURI || '').toLowerCase();
          return nama === bersih || uri === bersih || nama.includes(bersih) || bersih.includes(nama);
        });
        if (partial) return partial;
      }
    }
    const base = langFallback.split('-')[0].toLowerCase();
    return (
      daftarSuara.find((v) => v.lang?.toLowerCase() === langFallback.toLowerCase()) ||
      daftarSuara.find((v) => v.lang?.toLowerCase().startsWith(base)) ||
      null
    );
  }

  // [RF-12] Membacakan deskripsi — membacakan dengan Web Speech API memakai kecepatan & nada pengaturan
  /** Mengembalikan Promise yang selesai saat kalimat selesai/dihentikan (dipakai antrean kilat PF-05). */
  async function speak(text) {
    const seq = (state.speechSeq = (state.speechSeq || 0) + 1);
    state.lastText = text;
    state.paused = false;
    if (state.host) {
      state.host.dataset.lastSpoken = text; // dipakai uji otomatis
      const log = [...JSON.parse(state.host.dataset.spokenLog || '[]'), text].slice(-6);
      state.host.dataset.spokenLog = JSON.stringify(log); // urutan bacaan, dipakai uji otomatis
    }
    if (!('speechSynthesis' in window)) {
      setTts('unsupported');
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();

    const [tts, voices] = await Promise.all([getLatestTts(), muatDaftarSuara(synth)]);
    if (state.speechSeq !== seq) return; // dibatalkan atau digantikan kalimat baru saat menunggu

    const utter = new SpeechSynthesisUtterance(text);
    const lang = tts?.bahasa_deskripsi || state.lang;
    const defaultLang = lang === 'en' ? 'en-US' : 'id-ID';
    const voice = cocokkanSuara(voices, [tts?.voiceURI, tts?.voiceName, tts?.jenis_suara], defaultLang);
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang || defaultLang;
    } else {
      utter.lang = defaultLang;
    }
    utter.rate = Number(tts?.kecepatan_suara) || 1;
    utter.pitch = Number(tts?.nada_suara) || 1;

    await new Promise((resolve) => {
      // Mesin suara tidak pernah mulai (mis. perangkat audio Windows error) → onstart/onend tak pernah datang.
      // Tanpa penjaga ini antrean (kilat PF-05 → deskripsi lengkap) tertahan sampai batas 10 detik.
      const stuck = setTimeout(() => {
        if (state.speechSeq === seq) setTts('error'); // kalimat yang lebih baru tidak ditimpa
        resolve();
      }, SPEECH_START_TIMEOUT_MS);
      utter.onstart = () => {
        clearTimeout(stuck);
        setTts('speaking');
      };
      utter.onend = () => {
        clearTimeout(stuck);
        setTts('idle');
        resolve();
      };
      utter.onerror = (e) => {
        clearTimeout(stuck);
        if (e.error !== 'interrupted' && e.error !== 'canceled') setTts('error');
        resolve();
      };
      setTts('queued');
      synth.speak(utter);
    });
  }

  // [RF-12] Membacakan deskripsi — tombol/tombol S: berhenti
  function stopSpeech() {
    state.speechSeq = (state.speechSeq || 0) + 1;
    state.suaraGen += 1; // kalimat yang masih mengantre (lapis lokal) tidak dibacakan lagi
    state.antrean = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    state.paused = false;
    setTts('idle');
  }

  // [RF-12] Membacakan deskripsi — tombol/tombol P: jeda atau lanjutkan
  function togglePause() {
    if (!('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    if (state.paused) {
      synth.resume();
      state.paused = false;
      setTts('speaking');
    } else if (synth.speaking) {
      synth.pause();
      state.paused = true;
      setTts('paused');
    } else if (state.lastText) {
      speak(state.lastText);
    }
  }

  // [RF-12] Membacakan deskripsi — putar deskripsi terakhir
  function play() {
    if (state.paused) togglePause();
    else if (state.lastText) speak(state.lastText);
  }

  // -------------------------------------------------------------------------
  // Interaksi keyboard & mouse (RNF-03)
  // -------------------------------------------------------------------------
  // [RF-20] Melaporkan deskripsi — membuka formulir laporan dari panel (tombol L)
  // UC-LAP-01 Menambahkan laporan deskripsi tidak akurat
  function openReport() {
    if (state.current?.lokal) {
      setStatus('Deskripsi sederhana tanpa AI tidak tersimpan di riwayat, jadi tidak dapat dilaporkan.', 'error');
      return;
    }
    if (!state.current?.riwayatId) {
      setStatus('Deskripsikan sebuah gambar terlebih dahulu sebelum melaporkan.', 'error');
      return;
    }
    const form = $('#nv-report');
    form.hidden = false;
    $('#nv-kategori').value = '';
    $('#nv-reason').value = '';
    $('#nv-kategori').focus();
  }

  function closeReport() {
    $('#nv-report').hidden = true;
    $('#nv-list').focus();
  }

  // [RF-20] Melaporkan deskripsi — mengirim alasan & catatan laporan
  async function onReportSubmit(event) {
    if (event.target.id !== 'nv-report') return;
    event.preventDefault();
    const kategori = $('#nv-kategori').value;
    const catatan = $('#nv-reason').value.trim();
    if (!kategori) {
      setStatus('Pilih alasan pelaporan terlebih dahulu.', 'error');
      $('#nv-kategori').focus();
      return;
    }
    if (kategori === 'lainnya' && catatan.length < 3) {
      setStatus('Untuk alasan "Lainnya", tuliskan apa yang salah di catatan.', 'error');
      $('#nv-reason').focus();
      return;
    }
    try {
      const res = await chrome.runtime.sendMessage({ type: 'NV_REPORT', riwayatId: state.current.riwayatId, kategori, catatan });
      if (!res?.ok) throw new Error(res?.message || 'Laporan gagal dikirim.');
      $('#nv-report').hidden = true;
      setStatus('Terima kasih. Laporan Anda sudah dikirim dan akan ditinjau Admin.');
      $('#nv-list').focus();
    } catch (err) {
      setStatus(friendlyError(err), 'error');
    }
  }

  function runAction(action) {
    switch (action) {
      case 'close': return closePanel();
      case 'play': return play();
      case 'pause': return togglePause();
      case 'repeat': return state.lastText && speak(state.lastText);
      case 'stop': return stopSpeech();
      case 'report': return openReport();
      case 'report-cancel': return closeReport();
      case 'qr-salin': return qrSalin();
      case 'qr-buka': return qrBuka();
      default: return undefined;
    }
  }

  function onClick(event) {
    const actionBtn = event.target.closest('#nv-action');
    if (actionBtn) {
      chrome.runtime.sendMessage({ type: 'NV_OPEN_PAGE', page: actionBtn.dataset.page });
      return;
    }
    const button = event.target.closest('button[data-act]');
    if (button) {
      runAction(button.dataset.act);
      return;
    }
    const option = event.target.closest('[role="option"]');
    if (option) {
      select(Number(option.dataset.index));
      describeCurrent();
    }
  }

  // [RF-08] Memilih gambar — panah atas/bawah, Home, End memilih gambar
  // [RNF-03] Navigasi keyboard — panel penuh keyboard: Enter, P, R, S, L, Esc
  function onKeyDown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const tag = event.target?.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeReport();
      }
      event.stopPropagation(); // jangan biarkan pintasan situs menangkap ketikan
      return;
    }
    const onButton = tag === 'BUTTON';
    let handled = true;

    switch (event.key) {
      case 'ArrowDown': select(state.index + 1); break;
      case 'ArrowUp': select(state.index - 1); break;
      case 'Home': select(0); break;
      case 'End': select(state.images.length - 1); break;
      case 'Enter':
        if (onButton) handled = false;
        else describeCurrent();
        break;
      case ' ':
        if (onButton) handled = false;
        else togglePause();
        break;
      case 'r': case 'R': runAction('repeat'); break;
      case 's': case 'S': runAction('stop'); break;
      case 'l': case 'L': runAction('report'); break;
      case 'Escape': closePanel(); break;
      default: handled = false;
    }

    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  // Sinkronkan pengaturan TTS terbaru jika pengguna mengubahnya di halaman Pengaturan.
  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area === 'local' && changes.nvTts?.newValue) {
      state.tts = changes.nvTts.newValue;
      state.lang = state.tts.bahasa_deskripsi || state.lang;
    }
  });

  // Muat daftar suara lebih awal (Chrome memuatnya secara asinkron).
  if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
})();
