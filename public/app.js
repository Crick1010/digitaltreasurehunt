const CLUES = [
  { id: 'arch', title: 'The Arch', img: 'img/arch.jpg',
    riddle: 'I always loved the Arch, the Arch was always the best. This time round the Arch is where you will go next.',
    mission: 'Photo of one of you with the Arch.' },
  { id: 'tin', title: 'The Tin of Evil', img: 'img/tin.jpg',
    riddle: 'Bring me a biscuit, from this tin. The incredulous tin of evil, glu-ten.',
    mission: 'Photo of one of you with the tin, and bring back one biscuit.' },
  { id: 'wool', title: 'A Woolly Tale', img: 'img/wool.jpg',
    riddle: 'What is this picture, who would know? A Wooly Tale gave you a blow by blow.',
    mission: 'Photo of one of you with the thing in the picture.' },
  { id: 'vending', title: 'The Vending Jerks',
    riddle: 'As the staff we have such perks. Give me a picture of the TWO expensive vending jerks.',
    mission: 'Two photos, one at each machine, with one of you in each.' },
  { id: 'jukebox', title: 'The Jukebox', img: 'img/jukebox.jpg',
    riddle: 'A jukebox is the oldest interactive that we know. Find it and consume its soul.',
    mission: 'Photo of one of you at the interactive.' },
  { id: 'view', title: 'The View', img: 'img/view.jpg',
    riddle: 'Look at this view, what a wonder to see. Enjoy it with a photo and bring it to me.',
    mission: 'Photo of one of you with the view behind you.' },
];

const KEY = 'nma-hunt-v1';
const $ = (s) => document.querySelector(s);
let state = load();
let photos = [];
const urls = new Map();

function load() {
  try { return { team: '', found: {}, ...JSON.parse(localStorage.getItem(KEY)) }; }
  catch { return { team: '', found: {} }; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
}

// Team photos live in IndexedDB so they survive a refresh without a server.
const db = new Promise((resolve, reject) => {
  const req = indexedDB.open('nma-hunt', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function store(mode, fn) {
  const tx = (await db).transaction('photos', mode);
  const req = fn(tx.objectStore('photos'));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
  });
}
const allPhotos = () => store('readonly', (s) => s.getAll());
const addPhoto = (p) => store('readwrite', (s) => s.add(p));
const deletePhoto = (id) => store('readwrite', (s) => s.delete(id));
const clearPhotos = () => store('readwrite', (s) => s.clear());

function urlFor(p) {
  if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.blob));
  return urls.get(p.id);
}

async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
}

function card(clue, i, just) {
  const found = state.found[clue.id];
  const mine = photos.filter((p) => p.clue === clue.id);
  const el = document.createElement('article');
  el.className = 'clue' + (found ? ' found' : '') + (clue.id === just ? ' just' : '');
  el.style.setProperty('--i', i);
  el.innerHTML = `
    <div class="tag"><span>Object No. ${String(i + 1).padStart(3, '0')}</span><span class="dot"></span></div>
    <h2>${clue.title}</h2>
    <blockquote>${clue.riddle}</blockquote>
    ${clue.img ? `<button class="mystery" data-img="${clue.img}" aria-label="Enlarge clue photo"><img src="${clue.img}" alt="Clue photo" loading="lazy"><span>Clue photo · tap to enlarge</span></button>` : ''}
    <p class="mission"><span aria-hidden="true">◉</span> ${clue.mission}</p>
    <div class="shots">
      ${mine.map((p) => `<div class="shot"><img src="${urlFor(p)}" alt="Team photo" data-photo="${p.id}"><button class="x" data-del="${p.id}" aria-label="Remove photo">×</button></div>`).join('')}
      <label class="add"><input type="file" accept="image/*" capture="environment" data-add="${clue.id}" hidden><span>+</span>Photo</label>
    </div>
    <button class="btn tick ${found ? 'on' : ''}" data-tick="${clue.id}">${found ? '✓ Found' : 'Mark as found'}</button>
    <div class="stamp" aria-hidden="true">Found</div>`;
  return el;
}

function render(just) {
  const n = CLUES.filter((c) => state.found[c.id]).length;
  $('#clues').replaceChildren(...CLUES.map((c, i) => card(c, i, just)));
  $('#foundCount').textContent = n;
  $('#totalCount').textContent = CLUES.length;
  $('#teamLabel').textContent = state.team;
  const r = 2 * Math.PI * 52;
  $('#ring').style.strokeDasharray = r;
  $('#ring').style.strokeDashoffset = r * (1 - n / CLUES.length);
  $('#needle').style.transform = `rotate(${(n / CLUES.length) * 360}deg)`;
  $('#start').hidden = !!state.team;
  return n;
}

$('#startForm').addEventListener('submit', (e) => {
  e.preventDefault();
  state.team = $('#teamInput').value.trim();
  save();
  render();
});

$('#clues').addEventListener('click', async (e) => {
  const t = e.target.closest('[data-tick],[data-del],[data-img],[data-photo]');
  if (!t) return;
  if (t.dataset.tick) {
    const id = t.dataset.tick;
    if (state.found[id]) delete state.found[id];
    else state.found[id] = Date.now();
    save();
    const n = render(id);
    if (state.found[id] && n === CLUES.length) celebrate();
    else if (state.found[id]) buzz();
  } else if (t.dataset.del) {
    if (!confirm('Remove this photo?')) return;
    await deletePhoto(Number(t.dataset.del));
    await refresh();
  } else if (t.dataset.img) {
    view(t.dataset.img, CLUES.find((c) => c.img === t.dataset.img).title);
  } else if (t.dataset.photo) {
    view(t.src, 'Team photo');
  }
});

$('#clues').addEventListener('change', async (e) => {
  const clue = e.target.dataset.add;
  if (!clue || !e.target.files.length) return;
  for (const f of e.target.files) await addPhoto({ clue, blob: await shrink(f), at: Date.now() });
  await refresh();
});

function view(src, caption) {
  const d = $('#viewer');
  d.querySelector('img').src = src;
  d.querySelector('p').textContent = caption;
  d.showModal();
}
$('#viewer').addEventListener('click', () => $('#viewer').close());

function showAndTell() {
  $('#done').hidden = true;
  $('#galleryTitle').textContent = state.team || 'Show & tell';
  $('#galleryBody').innerHTML = CLUES.map((c, i) => {
    const mine = photos.filter((p) => p.clue === c.id);
    return `<section class="exhibit ${state.found[c.id] ? 'found' : ''}">
      <h3><span>${String(i + 1).padStart(3, '0')}</span> ${c.title} ${state.found[c.id] ? '<b>✓</b>' : ''}</h3>
      <div class="wall">${mine.length ? mine.map((p) => `<img src="${urlFor(p)}" alt="${c.title} team photo">`).join('') : '<p class="empty">No photo yet</p>'}</div>
    </section>`;
  }).join('');
  $('#gallery').showModal();
}
$('#showBtn').addEventListener('click', showAndTell);
$('#doneShow').addEventListener('click', showAndTell);
$('#galleryClose').addEventListener('click', () => $('#gallery').close());
$('#doneClose').addEventListener('click', () => ($('#done').hidden = true));

$('#resetBtn').addEventListener('click', async () => {
  if (!confirm('Wipe this team\'s progress and photos from this phone?')) return;
  state = { team: '', found: {} };
  save();
  await clearPhotos();
  await refresh();
});

async function refresh() {
  photos = await allPhotos();
  render();
}

function buzz() { navigator.vibrate?.(40); }

function celebrate() {
  navigator.vibrate?.([60, 40, 120]);
  $('#done').hidden = false;
  const cv = $('#confetti');
  const ctx = cv.getContext('2d');
  cv.width = innerWidth * devicePixelRatio;
  cv.height = innerHeight * devicePixelRatio;
  const colours = ['#e8b04a', '#c8372d', '#f3e9d8', '#6fb3a8'];
  const bits = Array.from({ length: 160 }, () => ({
    x: Math.random() * cv.width, y: -Math.random() * cv.height * 0.5,
    vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 5,
    r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
    s: (6 + Math.random() * 8) * devicePixelRatio, c: colours[Math.floor(Math.random() * colours.length)],
  }));
  const end = performance.now() + 4500;
  (function frame(t) {
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const b of bits) {
      b.x += b.vx; b.y += b.vy * devicePixelRatio; b.r += b.vr;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r);
      ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
      ctx.restore();
    }
    if (t < end) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, cv.width, cv.height);
  })(performance.now());
}

$('#clues').classList.add('intro');
refresh().then(() => setTimeout(() => $('#clues').classList.remove('intro'), 1200));
