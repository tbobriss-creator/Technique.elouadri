import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../firebase';

function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const base64 = match[2];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function getExtFromMime(mimeType: string): string {
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('webm')) return 'webm';
  if (mimeType.includes('mp4') || mimeType.includes('m4a')) return 'm4a';
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return 'mp3';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'jpg';
}

/**
 * Uploads a base64 dataUrl to Firebase Storage with a short timeout.
 * Falls back gracefully to the compressed dataUrl if offline, Storage rules
 * are not configured, or upload fails — so field saves never break.
 */
export async function uploadMediaWithFallback(
  storagePathPrefix: string,
  dataUrl: string,
  timeoutMs = 4500
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:')) {
    return dataUrl;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return dataUrl;
  }

  const blob = dataUrlToBlob(dataUrl);
  if (!blob) return dataUrl;

  const ext = getExtFromMime(blob.type);
  const fullPath = `${storagePathPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const storageRef = ref(storage, fullPath);

  try {
    const uploadTask = (async () => {
      await uploadBytes(storageRef, blob, { contentType: blob.type });
      return await getDownloadURL(storageRef);
    })();

    const timeoutPromise = new Promise<never>((_, reject) => {
      window.setTimeout(() => reject(new Error('Storage upload timeout')), timeoutMs);
    });

    return await Promise.race([uploadTask, timeoutPromise]);
  } catch (err) {
    console.warn('Firebase Storage unavailable, keeping compressed inline dataUrl fallback:', err);
    return dataUrl;
  }
}

export async function uploadInterventionPhotos(
  photos: string[],
  uid: string
): Promise<string[]> {
  if (!photos.length) return [];
  const results = await Promise.all(
    photos.slice(0, 3).map((item, idx) =>
      item.startsWith('data:')
        ? uploadMediaWithFallback(`interventions/${uid}/photo_${idx}`, item)
        : Promise.resolve(item)
    )
  );
  return results;
}

export async function uploadInterventionAudio(
  audioDataUrl: string,
  uid: string
): Promise<string> {
  if (!audioDataUrl || !audioDataUrl.startsWith('data:')) return audioDataUrl;
  return uploadMediaWithFallback(`interventions/${uid}/audio`, audioDataUrl);
}

export async function uploadRoomSchema(
  schemaImage: string,
  roomId: string
): Promise<string> {
  if (!schemaImage || !schemaImage.startsWith('data:')) return schemaImage;
  return uploadMediaWithFallback(`rooms/${roomId}/schema`, schemaImage);
}
