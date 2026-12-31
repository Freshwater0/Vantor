if (document.getElementById('video')) home(document, []);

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
  const touch = !matchMedia('(hover: hover)').matches;
  if (!still) for (const v of clips) {
    const card = v.closest('.card');
    v.addEventListener('playing', () => { if (v.dataset.live) v.classList.add('on'); });
    if (touch) continue;
    v.loop = true;
    card.addEventListener('pointerenter', () => show(v));
    card.addEventListener('pointerleave', () => hide(v));
    card.addEventListener('focus', () => { if (card.matches(':focus-visible')) show(v); });
    card.addEventListener('blur', () => hide(v));
    v.preload = 'auto'; load(v);
  }
  // Phones have no hover, so the clips take turns while the pillars are on screen
  if (touch && !still && clips.length) {
    let turn = 0, wait, seen = false;
    const next = () => { clearTimeout(wait); if (seen) wait = setTimeout(() => show(clips[turn]), 700); };
    clips.forEach((v, i) => v.addEventListener('ended', () => { hide(v); turn = (i + 1) % clips.length; next(); }));
    watch(root.querySelector('#top'), 0.5, (on) => { seen = on; if (on) next(); else { clearTimeout(wait); clips.forEach(hide); } });
  }

  // Main video: the welcome cover holds for a moment, then the video takes over
  const box = root.querySelector('#video'), film = box.querySelector('video'), button = box.querySelector('#sound'), cover = box.querySelector('#cover');
  let started = false, begin;
  const label = () => { button.textContent = !started ? 'Play video' : film.muted ? 'Turn sound on' : 'Turn sound off'; };
  film.muted = true;
  film.addEventListener('playing', () => { started = true; cover.classList.add('gone'); label(); });
  button.addEventListener('click', () => { clearTimeout(begin); load(film); film.muted = started && !film.muted; play(film); label(); });
  watch(box, 0.5, (on) => {
    clearTimeout(begin);
    if (!on) stop(film);
    else if (started) play(film);
    else if (!still) { film.preload = 'auto'; load(film); begin = setTimeout(() => play(film), 2000); }
  });
  stops.push(() => clearTimeout(begin));
  label();
}
