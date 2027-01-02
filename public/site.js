// Visitor counts. Nothing typed into a form is ever sent here
const count = (what, page) => { try { navigator.sendBeacon('/api/count', JSON.stringify({ what, page, source: source().utm_source ?? came })); } catch { /* counting is never worth an error */ } };

// Remember which post or ad someone came from, until they close the tab
const tags = {};
for (const [k, v] of new URLSearchParams(location.search)) if (/^utm_(source|medium|campaign|content|term)$/.test(k)) tags[k] = v.slice(0, 80);
try { if (Object.keys(tags).length) sessionStorage.setItem('from', JSON.stringify(tags)); } catch { /* private browsing */ }
let came = ''; try { const h = new URL(document.referrer).hostname; if (h !== location.hostname) came = h; } catch { /* typed the address in */ }
const source = () => { try { return JSON.parse(sessionStorage.getItem('from')) ?? tags; } catch { return tags; } };

if (!document.querySelector('[data-lost]')) count('view', location.pathname.replace(/\.html$|\/$/, '') || '/');
for (const a of document.querySelectorAll('[data-course]')) a.addEventListener('click', () => count('course click', `/${a.dataset.course}`));
if (document.getElementById('video')) home(document, []);
for (const f of document.querySelectorAll('form[data-send]')) form(f);

// Prices and what's on sale come from Anton's settings. If that can't load, the page keeps the waitlist version
if (document.querySelector('[data-price],[data-buy]')) fetch('/offers').then((r) => (r.ok ? r.json() : null)).then((o) => {
  if (!o?.prices) return;
  for (const e of document.querySelectorAll('[data-price]')) e.textContent = o.prices[e.dataset.price];
  for (const k of ['strength', 'wealth', 'mastery']) if (o.on[k]) {
    for (const e of document.querySelectorAll(`[data-buy=${k}]`)) { e.href = k === 'mastery' ? '/apply' : `/buy/${k}`; e.textContent = `${k === 'mastery' ? 'Join' : 'Get'} ${k[0].toUpperCase()}${k.slice(1)}`; e.removeAttribute('aria-label'); }
    for (const e of document.querySelectorAll(`[data-note=${k}]`)) e.textContent = k === 'mastery' ? 'Fill in a short form, then pay for your first month. Cancel any time from your account.' : 'Pay once and keep it for life. Your account opens as soon as you have paid.';
  }
  // Wording that changes at launch. "courses" means Strength and Wealth are both on sale
  const live = { courses: o.on.strength && o.on.wealth, mastery: o.on.mastery };
  for (const e of document.querySelectorAll('[data-before]')) e.hidden = Boolean(live[e.dataset.before]);
  for (const e of document.querySelectorAll('[data-after]')) e.hidden = !live[e.dataset.after];
  const pay = document.querySelector('[data-pay]'); if (pay && live.mastery && !pay.disabled) pay.textContent = pay.dataset.pay;
  for (const s of o.samples) { const note = document.querySelector(`[data-note=${s.product}]`); if (note) { const a = document.createElement('a'); a.href = `/sample/${s.id}`; a.textContent = `Watch a free lesson: ${s.title}`; note.before(a); a.className = 'sample'; } }
  const nav = document.querySelector('footer nav'); const add = (h, t) => { const a = document.createElement('a'); a.href = h; a.textContent = t; nav.append(a); };
  if (o.policies) { add('/terms', 'Terms'); add('/refunds', 'Refunds'); } if (o.accounts) add('/login', 'Log in');
}).catch(() => {});

// Old waitlist links go to the course once it's on sale
if (document.querySelector('form[data-send="/api/waitlist"]')) fetch('/offers').then((r) => (r.ok ? r.json() : null)).then((o) => {
  const k = new URLSearchParams(location.search).get('course');
  if (['strength', 'wealth'].includes(k) && o?.on?.[k]) location.replace(`/${k}`);
  else if (o?.on?.strength && o.on.wealth) location.replace('/#courses');
}).catch(() => {});

// Course pages on phones: keep the button in reach once the first one has scrolled away
const bar = document.querySelector('.sticky');
if (bar && window.IntersectionObserver) {
  const near = new Map(); const spots = [...document.querySelectorAll('.what .btn, .band, footer')];
  const o = new IntersectionObserver((es) => { for (const e of es) near.set(e.target, e.isIntersecting); bar.classList.toggle('show', near.size === spots.length && ![...near.values()].some(Boolean) && scrollY > 200); });
  spots.forEach((s) => o.observe(s));
}

function form(f) {
  const began = Date.now(), button = f.querySelector('button'), status = f.querySelector('.status');
  const course = new URLSearchParams(location.search).get('course');
  const pick = [...f.querySelectorAll('[name=course]')].find((r) => r.value === course); if (pick) pick.checked = true;
  const adult = f.querySelector('#adult-row');
  const age = () => { if (adult?.dataset.when) adult.hidden = !['wealth', 'both'].includes(f.querySelector('[name=course]:checked')?.value); };
  f.addEventListener('change', age); age();
  const clear = () => { f.querySelectorAll('.wrong:not(.status)').forEach((w) => w.remove()); f.querySelectorAll('[aria-invalid]').forEach((i) => { i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); }); status.textContent = ''; };
  const wrong = (name, message) => {
    const box = f.querySelector(`[name="${name}"]`); if (!box) { status.textContent = message; return; }
    const p = document.createElement('p'); p.className = 'wrong'; p.id = `${name}-wrong`; p.textContent = message;
    box.closest('.field').append(p); box.setAttribute('aria-invalid', 'true'); box.setAttribute('aria-describedby', p.id); box.focus();
  };
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); if (button.disabled) return; clear();
    const data = { took: Date.now() - began, source: source() };
    for (const i of f.elements) if (i.name) { if (i.type === 'checkbox') data[i.name] = i.checked && !i.closest('[hidden]'); else if (i.type !== 'radio' || i.checked) data[i.name] = i.value; }
    const words = button.textContent; button.disabled = true; button.textContent = 'Sending';
    let r, out = {};
    try { r = await fetch(f.dataset.send, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); out = await r.json(); } catch { r = null; }
    button.disabled = false; button.textContent = words;
    if (!r || !r.ok) { const m = out.error ?? "That didn't send. Check your connection and try again. Your answers are still here."; if (out.field) wrong(out.field, m); else status.textContent = m; return; }
    if (out.pay?.startsWith('/mastery/join?')) { location.assign(out.pay); return; }
    const done = f.parentElement.querySelector('.done'); f.hidden = true; done.hidden = false; done.focus();
    done.scrollIntoView({ block: 'center' });
  });
}

function home(root, stops) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const watch = (el, at, fn) => { const o = new IntersectionObserver((e) => fn(e.at(-1).isIntersecting), { threshold: at }); o.observe(el); stops.push(() => o.disconnect()); };
  const wanted = new Set(); // clips that should be playing right now
  const play = (v) => { load(v); wanted.add(v); return v.play().then(() => { if (!wanted.has(v)) v.pause(); }, () => {}); };
  const stop = (v) => { wanted.delete(v); v.pause(); };
  const load = (v) => {
    if (v.dataset.loading) return;
    const url = v.clientWidth / v.clientHeight < (v.closest('.card') ? 0.42 : 0.8) ? v.dataset.tall : v.dataset.wide;
    // iPhones only autoplay a clip that is marked silent on the element itself
    v.muted = v.defaultMuted = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    // Simple hosting can't stream to iPhones, so fetch the whole (small) clip first
    v.dataset.loading = '1';
    fetch(url).then((f) => f.blob()).then((b) => { v.src = URL.createObjectURL(b); if (wanted.has(v)) play(v); }).catch(() => { delete v.dataset.loading; });
  };
  // Some phones block autoplay to save power, and all pause it when you switch apps. Start again at the first touch or on return
  const again = () => { if (!document.hidden) wanted.forEach((v) => { if (v.paused && !v.ended) play(v); }); };
  for (const [on, name] of [[document, 'visibilitychange'], [window, 'pageshow'], [window, 'touchend'], [window, 'click'], [window, 'keydown']]) { on.addEventListener(name, again, { passive: true }); stops.push(() => on.removeEventListener(name, again)); }

  // Pillars: the clip plays over the photo. The photo stays if the browser won't play it
  const clips = [...root.querySelectorAll('.card video')];
  const show = (v) => { v.dataset.live = '1'; if (v.readyState) v.currentTime = 0; play(v); };
  const hide = (v) => { delete v.dataset.live; v.classList.remove('on'); wanted.delete(v); setTimeout(() => { if (!v.dataset.live) v.pause(); }, 500); };
  const touch = !matchMedia('(hover: hover)').matches, light = navigator.connection?.saveData;
  if (!still) for (const v of clips) {
    const card = v.closest('.card');
    v.addEventListener('playing', () => { if (v.dataset.live) v.classList.add('on'); });
    if (touch) continue;
    v.loop = true;
    card.addEventListener('pointerenter', () => show(v));
    card.addEventListener('pointerleave', () => hide(v));
    card.addEventListener('focus', () => { if (card.matches(':focus-visible')) show(v); });
    card.addEventListener('blur', () => hide(v));
  }
  // Computers fetch the clips one by one, and only after the page itself has finished loading
  if (!touch && !still && !light) window.addEventListener('load', () => clips.forEach((v, i) => setTimeout(() => load(v), 800 + i * 900)));
  // Phones have no hover, so the clips take turns while the pillars are on screen. Each one is only fetched when its turn comes
  const rest = root.querySelector('#clips');
  if (touch && !still && !light && clips.length) {
    let turn = 0, wait, seen = false, off = false;
    const next = () => { clearTimeout(wait); if (seen && !off) wait = setTimeout(() => show(clips[turn]), 700); };
    clips.forEach((v, i) => v.addEventListener('ended', () => { hide(v); turn = (i + 1) % clips.length; next(); }));
    const halt = () => { clearTimeout(wait); clips.forEach(hide); };
    watch(root.querySelector('.cards'), 0.5, (on) => { seen = on; if (on) next(); else halt(); });
    rest.hidden = false;
    rest.addEventListener('click', () => { off = !off; rest.textContent = off ? 'Play clips' : 'Pause clips'; if (off) halt(); else next(); });
  }

  // Main video: the welcome cover holds for a moment, then the video takes over
  const box = root.querySelector('#video'), film = box.querySelector('video'), go = box.querySelector('#play'), sound = box.querySelector('#sound'), cover = box.querySelector('#cover');
  let started = false, paused = false, begin;
  const label = () => { const on = started && !film.paused; go.textContent = on ? 'Pause' : 'Play video'; sound.hidden = !started; sound.textContent = film.muted ? 'Turn sound on' : 'Turn sound off'; };
  film.muted = true;
  film.addEventListener('playing', () => { started = true; cover.classList.add('gone'); label(); });
  film.addEventListener('pause', label);
  go.addEventListener('click', () => { clearTimeout(begin); paused = started && !film.paused; if (paused) stop(film); else play(film); label(); });
  sound.addEventListener('click', () => { film.muted = !film.muted; if (film.paused) { paused = false; play(film); } label(); });
  watch(box, 0.5, (on) => {
    clearTimeout(begin);
    if (!on) stop(film);
    else if (started) { if (!paused) play(film); }
    else if (!still && !light) { load(film); begin = setTimeout(() => play(film), 2000); }
  });
  label();
}
