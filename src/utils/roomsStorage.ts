import { RoomRecord } from '../types/models';

const ROOMS_STORAGE_KEY = 'froidops_rooms_v1';

export function loadRoomsFromStorage(): RoomRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ROOMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RoomRecord =>
        Boolean(item && typeof item.id === 'string' && typeof item.name === 'string')
    );
  } catch {
    return [];
  }
}

export function saveRoomsToStorage(rooms: RoomRecord[]): { ok: boolean; error?: string } {
  if (typeof localStorage === 'undefined') return { ok: true };
  try {
    localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(rooms));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Storage quota exceeded. Try reducing schema image size.',
    };
  }
}
