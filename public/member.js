// Picks a lesson up where they left it
const v = document.querySelector('.player video');
if (v) {
  const from = Number(v.dataset.at); let last = 0;
  if (from) v.addEventListener('loadedmetadata', () => { if (from < v.duration - 5) v.currentTime = from; }, { once: true });
  const save = () => { if (v.dataset.save && v.currentTime > 5 && Math.abs(v.currentTime - last) > 4) { last = v.currentTime; fetch(v.dataset.save, { method: 'POST', body: new URLSearchParams({ seconds: Math.floor(last) }), keepalive: true }).catch(() => {}); } };
  v.addEventListener('timeupdate', () => { if (v.currentTime - last > 15) save(); }); v.addEventListener('pause', save); document.addEventListener('visibilitychange', save);
  // The private link runs out after a few hours. Get a fresh one and carry on
  let tries = 0; v.addEventListener('error', () => { if (tries++ < 2) { const t = v.currentTime; v.load(); v.addEventListener('loadedmetadata', () => { v.currentTime = t; }, { once: true }); } });
}
