(function () {
  try {
    var raw = localStorage.getItem("airwise_settings_v1");
    var parsed = raw ? JSON.parse(raw) : null;
    var pref = parsed && parsed.appearance && parsed.appearance.theme;
    var valid =
      pref === "light" || pref === "dark" || pref === "system" ? pref : "light";
    var prefersDark =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    var prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var resolved =
      valid === "system" ? (prefersDark ? "dark" : "light") : valid;
    var reduced = Boolean(
      (parsed && parsed.appearance && parsed.appearance.reducedMotion) ||
        prefersReducedMotion
    );
    var root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.themePreference = valid;
    root.dataset.reducedMotion = String(reduced);
    root.style.colorScheme = resolved;
  } catch {
    document.documentElement.dataset.theme = "light";
  }
})();
