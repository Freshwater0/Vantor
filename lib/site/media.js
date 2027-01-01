// Lessons live in private storage. Nobody gets a file without first passing the access check, and each link runs out.
import { get, del, issueSignedToken, presignUrl, getDownloadUrl } from '@vercel/blob';
import { handleUpload } from '@vercel/blob/client';
export const isPath = (p) => /^lessons\/[\w.-]{1,180}$/.test(p);
let media = {
  async link(pathname, seconds, download) {
    const validUntil = Date.now() + seconds * 1000;
    const token = await issueSignedToken({ pathname, operations: ['get'], validUntil });
    const { presignedUrl } = await presignUrl(token, { operation: 'get', pathname, access: 'private', validUntil });
    return download ? getDownloadUrl(presignedUrl) : presignedUrl;
  },
  async text(pathname) { const r = await get(pathname, { access: 'private' }); return r?.statusCode === 200 ? new Response(r.stream).text() : null; },
  remove: (pathname) => del(pathname),
  upload: (request, body) => handleUpload({ request, body, onBeforeGenerateToken: async (pathname) => {
    if (!isPath(pathname)) throw new Error('Bad file name');
    return { allowedContentTypes: ['video/mp4', 'video/quicktime', 'video/webm', 'text/vtt', 'application/pdf'], maximumSizeInBytes: 4 * 1024 ** 3, addRandomSuffix: true };
  } }),
};
export const useMedia = (m) => { media = m; };
export const files = () => media;
