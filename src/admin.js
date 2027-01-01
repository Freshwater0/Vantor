// Sends lesson files straight from the browser to private storage, so big videos don't pass through the website
import { upload } from '@vercel/blob/client';
for (const input of document.querySelectorAll('.upload input[type=file]')) input.addEventListener('change', async () => {
  const file = input.files[0]; if (!file) return;
  const box = input.closest('.upload'), say = box.querySelector('p'), form = input.form, save = form.querySelector('button:not(.quiet)');
  const ext = (file.name.match(/\.(mp4|mov|webm|vtt|pdf)$/i)?.[1] ?? '').toLowerCase(); if (!ext) { say.textContent = 'That type of file won\'t work here.'; return; }
  form.dataset.busy = Number(form.dataset.busy ?? 0) + 1; save.disabled = true; say.textContent = 'Uploading. Keep this page open.';
  try {
    const type = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', vtt: 'text/vtt', pdf: 'application/pdf' }[ext];
    const done = await upload(`lessons/${input.dataset.for}.${ext}`, file, { access: 'private', handleUploadUrl: '/admin/upload', contentType: type, multipart: file.size > 50e6, onUploadProgress: ({ percentage }) => { say.textContent = `Uploading: ${Math.round(percentage)}%. Keep this page open.`; } });
    box.querySelector('input[type=hidden]').value = done.pathname; say.textContent = 'Uploaded. Press Save to finish.';
  } catch (e) { console.error(e); say.textContent = 'That didn\'t upload. Check your connection and choose the file again.'; input.value = ''; }
  form.dataset.busy -= 1; save.disabled = Number(form.dataset.busy) > 0;
});
