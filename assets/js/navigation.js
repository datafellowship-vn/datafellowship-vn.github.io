const toggle = document.querySelector('.nav-toggle');
const links = document.querySelector('#site-links');

if (toggle && links && 'showPopover' in links) {
  const mobile = matchMedia('(max-width: 35rem)');
  const nav = toggle.closest('nav');
  const header = nav.closest('header');
  const logo = header.querySelector('.site-logo');
  const controls = header.querySelector('.site-controls');
  let lastLink;

  function needsMenu() {
    if (mobile.matches) return true;

    // Measure the same links in one row, even while the popover is closed.
    links.classList.add('measuring');
    const width = links.getBoundingClientRect().width;
    links.classList.remove('measuring');

    const gap = parseFloat(getComputedStyle(header).columnGap);
    const side = Math.max(logo.offsetWidth, controls.offsetWidth);
    const available = controls.getBoundingClientRect().right - logo.getBoundingClientRect().left;
    return width + 2 * (side + gap) > available;
  }

  function positionMenu() {
    const button = toggle.getBoundingClientRect();
    links.style.top = `${button.bottom + 10}px`;
    links.style.maxHeight = `${Math.max(44, window.innerHeight - button.bottom - 24)}px`;
  }

  function syncMenu() {
    const compact = needsMenu();
    if (compact === links.hasAttribute('popover')) {
      if (links.matches(':popover-open')) positionMenu();
      return;
    }

    const focused = document.activeElement;
    if (compact) {
      toggle.hidden = false;
      if (links.contains(focused)) {
        lastLink = focused;
        toggle.focus({ preventScroll: true });
      }
      links.setAttribute('popover', 'auto');
      return;
    }

    if (links.matches(':popover-open')) links.hidePopover();
    links.removeAttribute('popover');
    links.style.removeProperty('top');
    links.style.removeProperty('max-height');

    if (focused === toggle || links.contains(focused)) {
      const link = focused === toggle ? lastLink || links.querySelector('[aria-current]') || links.querySelector('a') : focused;
      link.focus({ preventScroll: true });
    }
    toggle.hidden = true;
  }

  links.addEventListener('beforetoggle', event => {
    if (event.newState === 'open') positionMenu();
  });
  nav.addEventListener('focusout', event => {
    if (event.relatedTarget && !nav.contains(event.relatedTarget) && links.matches(':popover-open')) {
      links.hidePopover();
    }
  });

  window.addEventListener('scroll', () => {
    if (links.matches(':popover-open')) links.hidePopover();
  }, { passive: true });

  const observer = new ResizeObserver(syncMenu);
  for (const element of [header, controls, logo, links]) observer.observe(element);
  window.addEventListener('resize', syncMenu);
  document.fonts.ready.then(syncMenu);
  syncMenu();
}
