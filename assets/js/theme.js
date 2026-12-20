const themeRoot = document.documentElement;
const themeMeta = document.querySelector('meta[name="color-scheme"]');
const themeButton = document.querySelector('[data-theme-toggle]');
const themeLabel = themeButton?.querySelector('[data-theme-label]');
const themeFavicon = document.querySelector('[data-theme-favicon]');
const systemDarkFavicon = document.querySelector('[data-system-dark-favicon]');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const themeStorageKey = 'fellowship-theme';

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') {
    themeRoot.dataset.theme = theme;
    themeMeta.content = theme;
  } else {
    delete themeRoot.dataset.theme;
    themeMeta.content = 'light dark';
  }

  const rendered = themeRoot.dataset.theme || (systemTheme.matches ? 'dark' : 'light');

  if (themeFavicon) {
    const faviconHref = rendered === 'dark' ? themeFavicon.dataset.darkHref : themeFavicon.dataset.lightHref;

    if (themeFavicon.getAttribute('href') !== faviconHref) {
      themeFavicon.setAttribute('href', faviconHref);
    }

    systemDarkFavicon?.remove();
  }

  if (themeButton) {
    themeButton.dataset.renderedTheme = rendered;
    themeLabel.textContent = rendered === 'dark' ? 'Light mode' : 'Dark mode';
    themeButton.setAttribute('aria-label', rendered === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  }
}

applyTheme(themeRoot.dataset.theme);

if (themeButton) {
  themeButton.hidden = false;

  themeButton.addEventListener('click', () => {
    const target = themeButton.dataset.renderedTheme === 'dark' ? 'light' : 'dark';
    const preferred = systemTheme.matches ? 'dark' : 'light';
    const override = target === preferred ? null : target;

    applyTheme(override);

    try {
      if (override) localStorage.setItem(themeStorageKey, override);
      else localStorage.removeItem(themeStorageKey);
    } catch {}
  });
}

systemTheme.addEventListener('change', () => applyTheme(themeRoot.dataset.theme));
window.addEventListener('storage', (event) => {
  if (event.key === themeStorageKey || event.key === null) applyTheme(event.newValue);
});
