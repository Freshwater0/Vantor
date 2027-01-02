// Sends lesson files in pieces, so a big video survives a shaky connection
const PIECE = 20 * 1024 * 1024;
const tell = async (url, options) => { const r = await fetch(url, options); if (!r.ok) throw new Error(`upload ${r.status}`); return r.json(); };
const step = (body) => tell('/admin/upload', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
async function send(file, progress) {
  const { path, id } = await step({ step: 'start', name: file.name }); const parts = [];
  try {
    for (let at = 0, n = 1; at < file.size; at += PIECE, n++) {
      for (let tries = 0; ; tries++) try { parts.push(await tell(`/admin/upload?${new URLSearchParams({ path, id, part: n })}`, { method: 'PUT', body: file.slice(at, at + PIECE) })); break; } catch (e) { if (tries >= 3) throw e; await new Promise((r) => setTimeout(r, 1500 * (tries + 1))); }
      progress(Math.min(100, Math.round(((at + PIECE) / file.size) * 100)));
    }
    await step({ step: 'finish', path, id, parts }); return path;
  } catch (e) { step({ step: 'stop', path, id }).catch(() => {}); throw e; }
}
for (const input of document.querySelectorAll('.upload input[type=file]')) input.addEventListener('change', async () => {
  const file = input.files[0]; if (!file) return;
  const box = input.closest('.upload'), say = box.querySelector('p'), form = input.form, save = form.querySelector('button:not(.quiet)');
  if (!/\.(mp4|mov|webm|vtt|pdf)$/i.test(file.name)) { say.textContent = "That type of file won't work here."; return; }
  if (!file.size || file.size > 250 * PIECE) { say.textContent = 'That file is empty or bigger than 5 GB.'; return; }
  form.dataset.busy = Number(form.dataset.busy ?? 0) + 1; save.disabled = true; say.textContent = 'Uploading. Keep this page open.';
  try { box.querySelector('input[type=hidden]').value = await send(file, (p) => { say.textContent = `Uploading: ${p}%. Keep this page open.`; }); say.textContent = 'Uploaded. Press Save to finish.'; } catch (e) { console.error(e); say.textContent = "That didn't upload. Check your connection and choose the file again."; input.value = ''; }
  form.dataset.busy -= 1; save.disabled = Number(form.dataset.busy) > 0;
});
