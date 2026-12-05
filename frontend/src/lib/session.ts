import { useSyncExternalStore } from "react";

/*
 * Demo sign-in. Stores the display name and optional profile photo locally in
 * this browser only. It is NOT access control: the API stays open (DESIGN.md §23).
 */

export interface Session {
  name: string;
  since: number;
  avatar?: string;
}

const KEY = "vg.session";
const EVENT = "vg-session";

function raw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(v: string | null): Session | null {
  if (!v) return null;
  try {
    const s = JSON.parse(v) as Partial<Session>;
    if (typeof s.name !== "string" || !s.name.trim() || typeof s.since !== "number") return null;
    const avatar = typeof s.avatar === "string" && s.avatar.startsWith("data:image/") ? s.avatar : undefined;
    return { name: s.name, since: s.since, ...(avatar ? { avatar } : {}) };
  } catch {
    return null;
  }
}

let lastRaw = raw();
let last = parse(lastRaw);

function snapshot(): Session | null {
  const r = raw();
  if (r !== lastRaw) {
    lastRaw = r;
    last = parse(r);
  }
  return last;
}

function subscribe(cb: () => void): () => void {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, snapshot);
}

export function signIn(name: string, avatar?: string): void {
  try {
    const payload: Session = { name: name.trim().slice(0, 40), since: Date.now() };
    if (avatar && avatar.startsWith("data:image/")) payload.avatar = avatar;
    window.localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    /* storage unavailable: the session lasts until reload */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function setAvatar(avatar: string | null): void {
  const cur = snapshot();
  if (!cur) return;
  try {
    const next: Session = { name: cur.name, since: cur.since };
    if (avatar && avatar.startsWith("data:image/")) next.avatar = avatar;
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or unavailable */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function signOut(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?").slice(0, 2);
}

/** Center-crop an uploaded image file to a compact square data URL for localStorage. */
export function cropAvatarFile(file: File, size = 128): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Select an image file (PNG, JPG, WebP, or SVG)."));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        const side = Math.min(img.naturalWidth || size, img.naturalHeight || size);
        const sx = ((img.naturalWidth || size) - side) / 2;
        const sy = ((img.naturalHeight || size) - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      } catch (e) {
        reject(e instanceof Error ? e : new Error("Could not process image"));
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read this image file."));
    };
    img.src = url;
  });
}
