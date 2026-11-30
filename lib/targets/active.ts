/** The active target is a plain cookie so server components (the header badge) can read it. */
export const ACTIVE_TARGET_COOKIE = "ps-target"

export function setActiveTargetCookie(id: string) {
  document.cookie = `${ACTIVE_TARGET_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; SameSite=Lax`
}
