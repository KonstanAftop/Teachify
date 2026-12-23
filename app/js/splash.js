// Opening screen: once per tab, not on every refresh (startup.js closes it)
{
  const el = document.getElementById('splash');
  let seen = false;
  try {
    seen = sessionStorage.getItem('teachify-opened');
    sessionStorage.setItem('teachify-opened', '1');
  } catch {}
  if (seen) el.remove();
  window.closeSplash = () => {
    if (!el.isConnected || el.classList.contains('done')) return;
    el.classList.add('done');
    setTimeout(() => el.remove(), 500);
  };
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, closeSplash, { capture: true, once: true }); // never in the way
}
