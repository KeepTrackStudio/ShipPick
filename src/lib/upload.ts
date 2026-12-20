import { supabase } from './supabase';
import { friendlyUploadError, getImageExtension, validateImageFile } from './utils';

export const SERVICE_MEDIA_BUCKET = 'service-media';

function randomId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fall through
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Uploads one image to the public `service-media` bucket under the owner's
 * folder (`${userId}/${uuid}.${ext}`) and returns its public URL.
 */
export async function uploadServiceImage(userId: string, file: File): Promise<string> {
  const check = validateImageFile(file);
  if (!check.ok) throw new Error(check.error ?? '이미지를 올릴 수 없어요.');

  const ext = getImageExtension(file.name, file.type);
  const path = `${userId}/${randomId()}.${ext}`;
  const { error } = await supabase.storage.from(SERVICE_MEDIA_BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw new Error(friendlyUploadError(error.message));

  const { data } = supabase.storage.from(SERVICE_MEDIA_BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('업로드는 됐지만 이미지 주소를 만들지 못했어요.');
  return data.publicUrl;
}
