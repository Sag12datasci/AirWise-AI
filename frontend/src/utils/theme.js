export const ALLOWED_THEMES = ["light", "dark", "system"];

export function getSystemPrefersDark(win = typeof window !== "undefined" ? window : null) {
  if (!win || typeof win.matchMedia !== "function") {
    return false;
  }
  try {
    return Boolean(win.matchMedia("(prefers-color-scheme: dark)").matches);
  } catch {
    return false;
  }
}

export function getSystemPrefersReducedMotion(win = typeof window !== "undefined" ? window : null) {
  if (!win || typeof win.matchMedia !== "function") {
    return false;
  }
  try {
    return Boolean(win.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch {
    return false;
  }
}

export function resolveTheme(themePreference, systemPrefersDark = false) {
  if (themePreference === "dark") return "dark";
  if (themePreference === "system") {
    return systemPrefersDark ? "dark" : "light";
  }
  return "light";
}

export function applyThemeToDocument(
  themePreference,
  { systemPrefersDark = getSystemPrefersDark(), reducedMotion = false, doc = typeof document !== "undefined" ? document : null } = {}
) {
  const resolved = resolveTheme(themePreference, systemPrefersDark);
  if (doc && doc.documentElement) {
    doc.documentElement.dataset.theme = resolved;
    doc.documentElement.dataset.themePreference = ALLOWED_THEMES.includes(themePreference)
      ? themePreference
      : "light";
    doc.documentElement.dataset.reducedMotion = String(Boolean(reducedMotion));
    if (doc.documentElement.style) {
      doc.documentElement.style.colorScheme = resolved;
    }
  }
  return resolved;
}

export function subscribeToSystemTheme(onChange, win = typeof window !== "undefined" ? window : null) {
  if (!win || typeof win.matchMedia !== "function") {
    return () => {};
  }

  const media = win.matchMedia("(prefers-color-scheme: dark)");
  const handler = event => {
    onChange(Boolean(event.matches));
  };

  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }

  if (typeof media.addListener === "function") {
    media.addListener(handler);
    return () => media.removeListener(handler);
  }

  return () => {};
}

export function subscribeToReducedMotion(onChange, win = typeof window !== "undefined" ? window : null) {
  if (!win || typeof win.matchMedia !== "function") {
    return () => {};
  }

  const media = win.matchMedia("(prefers-reduced-motion: reduce)");
  const handler = event => {
    onChange(Boolean(event.matches));
  };

  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }

  if (typeof media.addListener === "function") {
    media.addListener(handler);
    return () => media.removeListener(handler);
  }

  return () => {};
}
