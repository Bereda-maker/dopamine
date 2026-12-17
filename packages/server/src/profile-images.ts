import { ApiError } from './lib.js';

const MAX_BYTES = 5 * 1024 * 1024;
const allowed = new Map<string, { ext: string; signature: (bytes: Uint8Array) => boolean }>([
  ['image/jpeg', { ext: 'jpg', signature: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff }],
  ['image/png', { ext: 'png', signature: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 }],
  ['image/webp', { ext: 'webp', signature: (b) => new TextDecoder().decode(b.slice(0, 4)) === 'RIFF' && new TextDecoder().decode(b.slice(8, 12)) === 'WEBP' }],
]);

export interface ProfileImageConfig { url?: string; serviceKey?: string; bucket: string }

export function profileImageUrl(cfg: ProfileImageConfig, userId: string, ext: string) {
  return cfg.url ? `${cfg.url.replace(/\/$/, '')}/storage/v1/object/public/${encodeURIComponent(cfg.bucket)}/${userId}.${ext}` : null;
}

export async function uploadProfileImage(cfg: ProfileImageConfig, userId: string, file: File) {
  if (!cfg.url || !cfg.serviceKey) throw new ApiError(503, 'PROFILE_IMAGES_NOT_CONFIGURED', 'Profile photo uploads are not configured yet.');
  if (file.size === 0 || file.size > MAX_BYTES) throw new ApiError(422, 'IMAGE_TOO_LARGE', 'Profile photos must be between 1 byte and 5 MB.');
  const type = file.type.toLowerCase();
  const spec = allowed.get(type);
  if (!spec) throw new ApiError(422, 'IMAGE_TYPE_NOT_ALLOWED', 'Use a JPG, PNG, or WebP image.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!spec.signature(bytes)) throw new ApiError(422, 'INVALID_IMAGE', 'That file does not contain a valid image.');
  const path = `${userId}.${spec.ext}`;
  const response = await fetch(`${cfg.url.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.serviceKey}`, apikey: cfg.serviceKey, 'Content-Type': type, 'x-upsert': 'true', 'cache-control': '3600' },
    body: bytes,
  });
  if (!response.ok) {
    console.error('Supabase profile image upload failed:', response.status, await response.text().catch(() => ''));
    throw new ApiError(500, 'IMAGE_UPLOAD_FAILED', 'We could not save that profile photo. Please try again.');
  }
  return { url: profileImageUrl(cfg, userId, spec.ext)!, path };
}
