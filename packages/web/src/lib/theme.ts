export type ThemeChoice = 'DARK' | 'LIGHT' | 'SYSTEM';
const KEY = 'dp_theme';
/** Dark is the default. SYSTEM removes the attribute so the device preference applies. */
export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === 'SYSTEM') delete root.dataset.theme; else root.dataset.theme = choice === 'LIGHT' ? 'light' : 'dark';
  try { localStorage.setItem(KEY, choice); } catch { /* storage unavailable */ }
}
export function initTheme() {
  let c: ThemeChoice = 'DARK';
  try { const s = localStorage.getItem(KEY); if (s === 'LIGHT' || s === 'SYSTEM' || s === 'DARK') c = s; } catch { /* ignore */ }
  applyTheme(c);
}
