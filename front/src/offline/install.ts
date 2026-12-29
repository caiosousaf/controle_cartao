/** Convite do navegador para instalar o app (só existe no Android e no desktop). */
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

let saved: InstallPrompt | null = null;
const listeners = new Set<() => void>();

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  saved = event as InstallPrompt;
  listeners.forEach((l) => l());
});
window.addEventListener('appinstalled', () => {
  saved = null;
  listeners.forEach((l) => l());
});

export const getInstallPrompt = () => saved;
export const onInstallPrompt = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
