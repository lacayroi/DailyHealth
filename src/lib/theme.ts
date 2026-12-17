export type Theme = 'system' | 'light' | 'dark';
const key = 'suckhoe:appearance';
const scheme = window.matchMedia('(prefers-color-scheme: dark)');
function read(): Theme {
  try {
    const value = localStorage.getItem(key);
    if (value === 'light' || value === 'dark') return value;
  } catch { /* Session preferences still work. */ }
  return 'system';
}
let preference = read();
export const currentTheme = () => preference;
function apply() {
  const dark = preference === 'dark' || (preference === 'system' && scheme.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#192721' : '#356c5d');
}
export function setTheme(value: Theme) {
  preference = value;
  try { localStorage.setItem(key, value); } catch { /* Keep the choice for this session. */ }
  apply();
}
export function initializeTheme() {
  apply();
  scheme.addEventListener('change', apply);
}
