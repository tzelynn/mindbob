// Registers the service worker (no-op on http: file previews without SW support).
export function registerSW() {
  if (!("serviceWorker" in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      /* offline support is a progressive enhancement; ignore failures */
    });
  };
  // This module is dynamically imported after first render, so `load` may
  // already have fired — and a listener added afterwards never runs. Register
  // right away when the document is already done loading.
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
