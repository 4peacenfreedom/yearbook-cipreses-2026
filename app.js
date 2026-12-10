/* Anuario Generación 2026 · Escuela de Cipreses
 * Galería en espiral (semicírculo izquierdo) + presentación 16:9 a pantalla completa.
 * Los datos vienen de data/students.json.
 */

const DATA_URL = 'data/students.json';
const AUTO_SPEED = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 7; // grados por segundo
const VISIBLE_ARC = 100; // grados a cada lado del frente

const $ = (sel) => document.querySelector(sel);

let data = { generacion: '2026', estudiantes: [] };
let students = [];

/* ---------- Imágenes ---------- */

// Si la URL es de Cloudinary, se piden versiones optimizadas.
// 'thumb' recorta a la cara (miniaturas de la galería); 'full' respeta la imagen completa.
function cld(url, width, mode = 'full') {
  if (!url) return '';
  url = url.trim();
  if (!/res\.cloudinary\.com\/.+\/upload\//.test(url)) return url;
  const t = mode === 'thumb'
    ? `f_auto,q_auto,c_fill,g_face,ar_4:5,w_${width}`
    : `f_auto,q_auto,c_limit,w_${width}`;
  return url.replace('/upload/', `/upload/${t}/`);
}

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

// Imagen provisional mientras no hay foto real.
function placeholder(name, kind) {
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  const kid = kind === 'kid';
  const a = kid ? `hsl(${hue} 55% 78%)` : `hsl(${hue} 22% 28%)`;
  const b = kid ? `hsl(${(hue + 40) % 360} 50% 62%)` : `hsl(${(hue + 30) % 360} 26% 15%)`;
  const fg = kid ? '#22302a' : '#f2ead9';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="500" fill="url(#g)"/><text x="200" y="305" text-anchor="middle" font-family="Impact, Arial Narrow, sans-serif" font-size="170" fill="${fg}" fill-opacity=".8">${initials(name)}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function photo(student, kind, width, mode) {
  const url = kind === 'kid' ? student.foto_nino : student.foto_graduacion;
  return cld(url, width, mode) || placeholder(student.nombre, kind);
}

function setImg(img, student, kind, width, mode) {
  img.onerror = () => { img.onerror = null; img.src = placeholder(student.nombre, kind); };
  img.src = photo(student, kind, width, mode);
}

function preload(student) {
  const urls = [photo(student, 'grad', 1400), photo(student, 'kid', 1400)];
  return Promise.all(urls.map((src) => {
    const im = new Image();
    im.src = src;
    return im.decode().catch(() => {});
  }));
}

/* ---------- Galería en espiral ---------- */

const orbit = $('#orbit');
const ring = $('#ring');
const ringInner = $('#ringInner');
const focusName = $('#focusName');

let geo = null;
let slots = [];
let offset = 0;
let velocity = 0;
let hovering = false;
let drag = null;
let focusIdx = -1;
let paused = false;

function computeGeometry() {
  const vw = innerWidth;
  const vh = innerHeight;
  const mobile = vw <= 820;
  let g;
  if (mobile) {
    const R = Math.min(vw * 0.78, vh * 0.42);
    g = { R, cx: vw / 2, cy: vh + R * 0.22, base: -90, cardW: Math.max(84, R * 0.34) };
  } else {
    const R = Math.min(vh * 0.47, vw * 0.3);
    g = { R, cx: vw * 0.015, cy: vh / 2, base: 0, cardW: Math.max(100, R * 0.34) };
  }
  g.cardH = g.cardW * 1.25;
  g.step = ((g.cardW * 1.2) / g.R) * (180 / Math.PI);
  const b = (g.base * Math.PI) / 180;
  g.tx = -Math.sin(b); // tangente en el frente (para arrastrar)
  g.ty = Math.cos(b);
  return g;
}

function buildSlots() {
  // Repetimos la lista si hay pocos estudiantes, para llenar el arco sin huecos.
  const minSlots = Math.ceil((VISIBLE_ARC * 2 + geo.step * 2) / geo.step);
  const copies = Math.max(1, Math.ceil(minSlots / students.length));
  const count = copies * students.length;
  if (slots.length === count) return;

  slots.forEach((el) => el.remove());
  slots = [];
  for (let i = 0; i < count; i++) {
    const s = students[i % students.length];
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'card';
    el.dataset.index = String(i % students.length);
    el.setAttribute('aria-label', `Ver a ${s.nombre}`);
    if (i >= students.length) { el.tabIndex = -1; el.setAttribute('aria-hidden', 'true'); }
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    setImg(img, s, 'grad', 360, 'thumb');
    el.append(img);
    el._vis = true;
    orbit.append(el);
    slots.push(el);
  }
}

function layout() {
  geo = computeGeometry();
  orbit.style.setProperty('--card-w', `${geo.cardW}px`);
  orbit.style.setProperty('--card-h', `${geo.cardH}px`);
  const place = (el, r) => {
    el.style.width = el.style.height = `${r * 2}px`;
    el.style.transform = `translate(${geo.cx - r}px, ${geo.cy - r}px)`;
  };
  place(ring, geo.R);
  place(ringInner, geo.R - geo.cardW * 0.95);
  buildSlots();
  render();
}

function render() {
  const n = slots.length;
  const total = n * geo.step;
  let best = Infinity;
  let bestSlot = 0;

  for (let i = 0; i < n; i++) {
    const el = slots[i];
    let rel = (((i * geo.step - offset) % total) + total) % total;
    if (rel >= total / 2) rel -= total;

    if (Math.abs(rel) > VISIBLE_ARC) {
      if (el._vis) { el.style.visibility = 'hidden'; el._vis = false; }
      continue;
    }
    if (!el._vis) { el.style.visibility = 'visible'; el._vis = true; }

    const t = rel / 90;
    const ang = ((geo.base + rel) * Math.PI) / 180;
    const r = geo.R * (1 + 0.09 * t); // el radio crece hacia un extremo: efecto espiral
    const x = geo.cx + r * Math.cos(ang);
    const y = geo.cy + r * Math.sin(ang);
    const k = Math.cos((rel * Math.PI) / 180); // 1 al frente, 0 en los extremos
    const scale = 0.5 + 0.5 * k;

    el.style.transform =
      `translate3d(${(x - geo.cardW / 2).toFixed(1)}px, ${(y - geo.cardH / 2).toFixed(1)}px, 0) ` +
      `scale(${scale.toFixed(3)}) rotate(${(rel * 0.1).toFixed(2)}deg)`;
    el.style.opacity = Math.min(1, Math.max(0, k * 1.7)).toFixed(3);
    el.style.zIndex = String(Math.round(k * 100));

    if (Math.abs(rel) < best) { best = Math.abs(rel); bestSlot = i; }
  }

  const idx = bestSlot % students.length;
  if (idx !== focusIdx) {
    focusIdx = idx;
    slots.forEach((el, i) => el.classList.toggle('is-focus', i === bestSlot));
    focusName.textContent = students[idx].nombre;
  } else if (!slots[bestSlot].classList.contains('is-focus')) {
    slots.forEach((el, i) => el.classList.toggle('is-focus', i === bestSlot));
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused && !drag) {
    offset += ((hovering ? 0 : AUTO_SPEED) + velocity) * dt;
    velocity *= Math.pow(0.06, dt);
    if (Math.abs(velocity) < 0.05) velocity = 0;
    render();
  }
  requestAnimationFrame(frame);
}

function bindOrbit() {
  // Pausa solo con el mouse sobre una foto (la capa de la galería cubre toda la pantalla).
  orbit.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'mouse') hovering = !!e.target.closest('.card');
  });
  orbit.addEventListener('pointerleave', () => { hovering = false; });

  orbit.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY,
      start: offset, moved: false, card: e.target.closest('.card'),
      lastT: performance.now(), lastOffset: offset, v: 0,
    };
    velocity = 0;
  });

  orbit.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      orbit.setPointerCapture(e.pointerId);
      orbit.classList.add('is-dragging');
    }
    if (!drag.moved) return;
    const along = dx * geo.tx + dy * geo.ty;
    offset = drag.start - (along / geo.R) * (180 / Math.PI);
    const now = performance.now();
    const dtt = (now - drag.lastT) / 1000;
    if (dtt > 0) {
      drag.v = drag.v * 0.6 + ((offset - drag.lastOffset) / dtt) * 0.4;
      drag.lastT = now;
      drag.lastOffset = offset;
    }
    render();
  });

  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) {
      velocity = Math.max(-400, Math.min(400, drag.v)) - AUTO_SPEED;
    } else if (drag.card && e.type === 'pointerup') {
      open(Number(drag.card.dataset.index));
    }
    orbit.classList.remove('is-dragging');
    drag = null;
  };
  orbit.addEventListener('pointerup', end);
  orbit.addEventListener('pointercancel', end);

  // Teclado: Enter/Espacio sobre una tarjeta llega como click con detail 0.
  orbit.addEventListener('click', (e) => {
    const card = e.target.closest('.card');
    if (card && e.detail === 0) open(Number(card.dataset.index));
  });

  // Al enfocar con Tab, girar la galería para traer esa tarjeta al frente.
  orbit.addEventListener('focusin', (e) => {
    const card = e.target.closest('.card');
    if (!card || drag) return;
    const i = slots.indexOf(card);
    const total = slots.length * geo.step;
    let rel = (((i * geo.step - offset) % total) + total) % total;
    if (rel >= total / 2) rel -= total;
    offset += rel;
    velocity = 0;
    render();
  });

  addEventListener('wheel', (e) => {
    if (paused) return;
    e.preventDefault();
    const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    velocity = Math.max(-500, Math.min(500, velocity + d * 0.35));
  }, { passive: false });

  // La galería se detiene mientras el mouse (o el foco del teclado) está sobre el nombre "En foco",
  // así el clic abre exactamente a la persona que se está leyendo.
  let overName = false;
  const holdName = (on) => {
    overName = on;
    if (on) velocity = 0;
    hovering = on;
  };
  focusName.addEventListener('pointerenter', () => holdName(true));
  focusName.addEventListener('pointerleave', () => holdName(false));
  focusName.addEventListener('focus', () => holdName(true));
  focusName.addEventListener('blur', () => { if (overName) holdName(false); });
  focusName.addEventListener('click', () => { if (focusIdx >= 0) open(focusIdx); });
}

/* ---------- Presentación ---------- */

const show = $('#slideshow');
const stage = $('#stage');
const gradImg = $('#gradImg');
const kidImg = $('#kidImg');
const slideName = $('#slideName');
const slideSub = $('#slideSub');
const counter = $('#counter');
let current = -1;
let wentFullscreen = false;
let lastFocus = null;
let idleTimer = 0;

function subtitle(s) {
  if (s.subtitulo) return s.subtitulo;
  const g = s.genero === 'f' ? 'Graduada' : 'Graduado';
  return `${g} · Generación ${data.generacion}`;
}

function fitName() {
  slideName.style.removeProperty('--name-size');
  const box = slideName.parentElement;
  if (getComputedStyle(slideName).whiteSpace !== 'nowrap') return;
  const avail = box.clientWidth;
  const need = slideName.scrollWidth;
  if (need > avail) {
    const size = parseFloat(getComputedStyle(slideName).fontSize) * (avail / need) * 0.98;
    slideName.style.setProperty('--name-size', `${size}px`);
  }
}

function fill(i) {
  const s = students[i];
  setImg(gradImg, s, 'grad', 1400);
  setImg(kidImg, s, 'kid', 1400);
  kidImg.addEventListener('load', () => {
    if (kidImg.naturalWidth) kidImg.parentElement.style.setProperty('--kid-ratio', `${kidImg.naturalWidth} / ${kidImg.naturalHeight}`);
  }, { once: true });
  gradImg.alt = `${s.nombre} con toga y birrete`;
  kidImg.alt = `Collage de fotos de ${s.nombre}, de la infancia a la graduación`;
  slideName.textContent = s.nombre;
  slideSub.textContent = subtitle(s);
  counter.textContent = `${String(i + 1).padStart(2, '0')} / ${String(students.length).padStart(2, '0')}`;
  fitName();
  preload(students[(i + 1) % students.length]);
  preload(students[(i - 1 + students.length) % students.length]);
}

function open(i, { fullscreen = true } = {}) {
  if (current !== -1 && !show.hidden) return;
  current = i;
  paused = true;
  lastFocus = document.activeElement;
  fill(i);
  show.hidden = false;
  requestAnimationFrame(() => {
    show.classList.add('is-open');
    fitName();
  });
  history.replaceState(null, '', `#${students[i].id}`);
  if (fullscreen && document.documentElement.requestFullscreen && !document.fullscreenElement) {
    document.documentElement.requestFullscreen()
      .then(() => { wentFullscreen = true; })
      .catch(() => {});
  }
  $('#closeBtn').focus({ preventScroll: true });
  poke();
}

function close() {
  if (show.hidden) return;
  show.classList.remove('is-open');
  setTimeout(() => { show.hidden = true; }, 400);
  history.replaceState(null, '', location.pathname + location.search);
  if (document.fullscreenElement && wentFullscreen) document.exitFullscreen().catch(() => {});
  wentFullscreen = false;
  current = -1;
  paused = false;
  last = performance.now();
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
}

let changing = 0;
async function go(dir) {
  if (current === -1) return;
  const i = (current + dir + students.length) % students.length;
  current = i;
  const token = ++changing;
  stage.classList.add('is-leaving');
  await Promise.all([new Promise((r) => setTimeout(r, 230)), preload(students[i])]);
  if (token !== changing) return;
  fill(i);
  history.replaceState(null, '', `#${students[i].id}`);
  requestAnimationFrame(() => stage.classList.remove('is-leaving'));
}

function poke() {
  show.classList.remove('is-idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => show.classList.add('is-idle'), 2800);
}

function bindSlideshow() {
  $('#closeBtn').addEventListener('click', close);
  $('#prevBtn').addEventListener('click', () => go(-1));
  $('#nextBtn').addEventListener('click', () => go(1));

  addEventListener('keydown', (e) => {
    if (show.hidden) return;
    if (e.key === 'Escape') close();
    else if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(-1); }
    else if (e.key === 'Tab') { // mantener el foco dentro del diálogo
      const f = [...show.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
      const idx = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(idx + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
    poke();
  });

  show.addEventListener('pointermove', poke);

  // Deslizar en pantallas táctiles.
  let sx = null;
  let sy = null;
  stage.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
  stage.addEventListener('pointerup', (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
    else if (e.pointerType !== 'mouse' && Math.abs(dx) < 10 && Math.abs(dy) < 10) poke();
  });

  // Si el usuario sale de pantalla completa con Esc, cerramos también la presentación.
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && wentFullscreen) close();
  });

  addEventListener('resize', () => { if (!show.hidden) fitName(); });
}

/* ---------- Inicio ---------- */

async function init() {
  const res = await fetch(DATA_URL, { cache: 'no-cache' });
  data = await res.json();
  students = data.estudiantes.filter((s) => s && s.nombre);
  students.forEach((s, i) => { if (!s.id) s.id = `estudiante-${i + 1}`; });

  $('#year').textContent = data.generacion;
  stage.dataset.year = data.generacion;
  $('#count').textContent = `${students.length} graduados · arrastre o use la rueda para girar`;

  layout();
  bindOrbit();
  bindSlideshow();
  addEventListener('resize', layout);
  requestAnimationFrame(frame);

  // Enlace directo: /#valeria-mora abre la presentación de esa persona.
  const openFromHash = () => {
    const i = students.findIndex((s) => s.id === decodeURIComponent(location.hash.slice(1)));
    if (i === -1) return;
    if (show.hidden) open(i, { fullscreen: false });
    else if (i !== current) go(i - current);
  };
  openFromHash();
  addEventListener('hashchange', openFromHash);

  document.fonts?.ready.then(() => { if (!show.hidden) fitName(); });
}

init().catch((err) => {
  console.error(err);
  document.querySelector('.intro__lead').textContent =
    'No se pudo cargar la lista de graduados (data/students.json). Abra el sitio desde un servidor local.';
});
