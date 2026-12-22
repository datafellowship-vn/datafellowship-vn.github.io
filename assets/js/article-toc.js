import { createTimer } from 'animejs/timer';

const contents = document.querySelector('[data-article-toc]');
const details = contents.querySelector('details');
const panel = contents.querySelector('.site-article-contents-scroll');
const body = contents.querySelector('.site-article-contents-body');
const guide = contents.querySelector('.site-article-contents-guide path');
const sidebar = matchMedia('(min-width: 72rem)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const entries = Array.from(contents.querySelectorAll('nav a[href^="#"]'), link => ({
  link,
  heading: document.getElementById(decodeURIComponent(link.hash.slice(1))),
})).filter(entry => entry.heading);

let current;
let frame;
let animation;
let destination;
let guideLength = 0;
let guideNeedsLayout = true;
const stroke = { start: 0, end: 0 };

function layoutGuide() {
  const origin = body.getBoundingClientRect();
  const commands = [];
  let previous;

  guideLength = 0;

  // Keep one path through every row. The active stroke travels along it.
  for (const entry of entries) {
    const bounds = entry.link.getBoundingClientRect();
    const point = {
      x: bounds.left - origin.left - 5,
      top: bounds.top - origin.top + 2,
      bottom: bounds.bottom - origin.top - 2,
    };

    if (previous) {
      const middle = (previous.bottom + point.top) / 2;
      commands.push(`V${middle}`, `H${point.x}`, `V${point.top}`);
      guideLength += point.top - previous.bottom + Math.abs(point.x - previous.x);
    } else {
      commands.push(`M${point.x} ${point.top}`);
    }

    entry.guideStart = guideLength;
    guideLength += point.bottom - point.top;
    entry.guideEnd = guideLength;
    commands.push(`V${point.bottom}`);
    previous = point;
  }

  guide.setAttribute('d', commands.join(' '));
}

function paintGuide() {
  guide.setAttribute('stroke-dasharray', `${stroke.end - stroke.start} ${guideLength + 1}`);
  guide.setAttribute('stroke-dashoffset', -stroke.start);
}

function moveGuide(active) {
  const layoutChanged = guideNeedsLayout;

  if (guideNeedsLayout) {
    layoutGuide();
    guideNeedsLayout = false;
  }

  const start = active[0].guideStart;
  const end = active[active.length - 1].guideEnd;

  if (!layoutChanged && start === destination?.start && end === destination.end) {
    return;
  }

  animation?.cancel();
  destination = { start, end };

  if (layoutChanged || reducedMotion.matches) {
    Object.assign(stroke, destination);
    paintGuide();
    animation = undefined;
    return;
  }

  const fromStart = stroke.start;
  const fromEnd = stroke.end;
  animation = createTimer({
    duration: 240,
    onUpdate(timer) {
      const progress = 1 - (1 - timer.progress) ** 3;
      stroke.start = fromStart + (start - fromStart) * progress;
      stroke.end = fromEnd + (end - fromEnd) * progress;
      paintGuide();
    },
    onComplete() {
      Object.assign(stroke, destination);
      paintGuide();
      animation = undefined;
    },
  });
}

function keepCurrentInView() {
  const bounds = current.link.getBoundingClientRect();
  const viewport = panel.getBoundingClientRect();

  if (bounds.top < viewport.top) {
    panel.scrollTop += bounds.top - viewport.top;
  } else if (bounds.bottom > viewport.bottom) {
    panel.scrollTop += bounds.bottom - viewport.bottom;
  }
}

function updateContents() {
  frame = undefined;

  const visible = [];
  let previous = entries[0];

  for (const entry of entries) {
    const bounds = entry.heading.getBoundingClientRect();

    if (bounds.top >= innerHeight) {
      break;
    }

    if (bounds.bottom > 0) {
      visible.push(entry);
    } else {
      previous = entry;
    }
  }

  const active = visible.length ? visible : [previous];
  const next = active[0];

  if (next !== current) {
    current?.link.removeAttribute('aria-current');
    next.link.setAttribute('aria-current', 'location');
    current = next;

    if (details.open && sidebar.matches) {
      keepCurrentInView();
    }
  }

  if (details.open) {
    moveGuide(active);
  }
}

function scheduleUpdate() {
  frame ??= requestAnimationFrame(updateContents);
}

function invalidateGuide() {
  guideNeedsLayout = true;

  if (!details.open) {
    animation?.cancel();
  }

  scheduleUpdate();
}

function syncLayout() {
  details.open = sidebar.matches;
  invalidateGuide();
}

if (entries.length) {
  sidebar.addEventListener('change', syncLayout);
  reducedMotion.addEventListener('change', invalidateGuide);
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  details.addEventListener('toggle', invalidateGuide);
  new ResizeObserver(invalidateGuide).observe(body);

  contents.addEventListener('click', event => {
    if (!sidebar.matches && event.target.closest('nav a') && event.button === 0 &&
        !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      details.open = false;
    }
  });

  syncLayout();
}
