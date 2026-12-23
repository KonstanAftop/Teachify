// ---------- Dark mode ----------
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('teachify-theme', theme);
  } catch {}
  const label = theme === 'dark' ? 'Light mode' : 'Dark mode';
  $('theme').querySelector('span').textContent = label;
}
setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
$('theme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
