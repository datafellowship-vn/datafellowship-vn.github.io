const random = (min, max) => min + Math.random() * (max - min);
const point = (x, y) => `M${Math.round(x)} ${Math.round(y)}`;
const square = (x, y, size) => `${point(x - size / 2, y - size / 2)}h${size}v${size}h-${size}Z`;
export const digits = ['h5v8h-5Zm1.5 1.5v5h2v-5Z', 'h2v7h2v1h-6v-1h2v-5h-1v-1h1Z'];
const petals = ['h4v2h2v3h-4v-2h-2Z', 'h2v-2h3v4h-2v2h-3Z'];
const bolt = 'h8v9h-5v8h-5v7h12v6h-6v8h-6v9h-6v7h-5v-10h5v-9h4v-6h-11v-7h6v-8h5v-7h4Z';

function meteor(x, y) {
  let path = `${point(x, y)}h3v-4h2v4h4v2h-4v4h-2v-4h-3Z`;
  for (let i = 1; i <= 10; i++) path += square(x + 4 + i * 4, y - i * 3, i < 5 ? 3 : 2);
  return path;
}

function draw(path, value) {
  if (path.getAttribute('d') !== value) path.setAttribute('d', value);
}

// Stalk transforms pivot at the base. Keep the signal on the stem as it bends.
function stemX(stalk, y) {
  return stalk.x + (y - stalk.y) * Math.tan(stalk.bend * Math.PI / 180);
}

export function forestEffects(scene, ground, motion) {
  const button = document.querySelector('[data-weather-toggle]');
  const icons = [...button.querySelectorAll('[data-mode]')];
  const weatherKey = 'fellowship-weather';
  let mode;
  const rain = scene.querySelector('[data-rain]');
  const sky = scene.querySelector('[data-sky-effect]');
  const foliage = scene.querySelector('[data-leaves]');
  const trail = scene.querySelector('[data-signal-trail]');
  const signal = scene.querySelector('[data-signal]');
  const paused = new Map();
  const fading = new Map();
  let rainFade;
  let visibleIcon;
  let drops = [];
  const leaves = [];
  let grove = [];
  let left, right, top;
  let time = 0;
  let nextShower = 2;
  let nextDrop = 0;
  let skyStart = 0;
  let skyX, skyY;
  let launchArea;
  let nextLeaf = 1;
  let nextGustLeaf = 0;
  let wind = 0;
  let gust = 0;
  let gustX = 0;
  let previousMove;
  let pulses = [];
  let delivery;

  const theme = document.querySelector('[data-theme-toggle]');
  const aurora = icons.find(icon => icon.dataset.mode === 'aurora');
  const modes = icons.filter(icon => icon !== aurora);
  let selected = 0;

  function iconFor(index) {
    const icon = modes[index];
    return icon.dataset.mode === 'sunlight' && theme.dataset.renderedTheme === 'dark' ? aurora : icon;
  }

  function nextMode() {
    return (selected + 1) % modes.length;
  }

  function updateLabel() {
    button.title = `Thời tiết: ${iconFor(selected).dataset.label}. Chuyển sang: ${iconFor(nextMode()).dataset.label}`;
    button.setAttribute('aria-label', button.title);
  }

  function setWeather(index) {
    selected = index;
    const current = iconFor(index);
    if (mode && mode !== current.dataset.mode && !motion.matches) {
      paused.set(mode, { time, drops, nextDrop, nextShower, skyStart, skyX, skyY });
      const snapshots = [];
      for (const path of [rain, sky]) {
        const d = path.getAttribute('d');
        if (!d) continue;
        const { fill, fillRule, opacity } = getComputedStyle(path);
        snapshots.push({ path, d, fill, fillRule, opacity });
      }

      for (const { path, d, fill, fillRule, opacity } of snapshots) {
        fading.get(path)?.remove();
        const outgoing = document.createElementNS(path.namespaceURI, 'path');
        outgoing.setAttribute('d', d);
        outgoing.setAttribute('fill', fill);
        outgoing.setAttribute('fill-rule', fillRule);
        if (path.hasAttribute('transform')) outgoing.setAttribute('transform', path.getAttribute('transform'));
        path.before(outgoing);
        fading.set(path, outgoing);
        outgoing.animate({ opacity: [Number(opacity), 0] }, 220).onfinish = () => {
          outgoing.remove();
          if (fading.get(path) === outgoing) fading.delete(path);
        };
      }
    }

    rainFade?.cancel();
    mode = current.dataset.mode;
    scene.dataset.weather = mode;
    if (visibleIcon) visibleIcon.style.display = 'none';
    else icons.forEach(icon => { icon.style.display = 'none'; });
    current.style.display = '';
    visibleIcon = current;
    updateLabel();
    button.hidden = false;

    // Initial particles need the bounds supplied by the first resize.
    if (left === undefined) return;

    const saved = paused.get(mode);
    if (saved) {
      const elapsed = time - saved.time;
      drops = saved.drops;
      nextDrop = saved.nextDrop + elapsed;
      nextShower = saved.nextShower + elapsed;
      skyStart = saved.skyStart + elapsed;
      skyX = saved.skyX;
      skyY = saved.skyY;
      draw(sky, '');
      weather(0);
    } else {
      nextShower = time + 2;
      resetWeather();
    }
    if (!motion.matches && drops.length) {
      rainFade = rain.animate([{ opacity: 0, offset: 0 }], 240);
    }
    scene.dispatchEvent(new Event('weatherchange'));
  }

  button.addEventListener('click', () => {
    setWeather(nextMode());

    try {
      // Store the shared sunlight/aurora slot, independent of the current theme.
      localStorage.setItem(weatherKey, modes[selected].dataset.mode);
    } catch {}
  });

  new MutationObserver(() => {
    if (iconFor(selected).dataset.mode !== mode) setWeather(selected);
    else updateLabel();
  }).observe(theme, { attributeFilter: ['data-rendered-theme'] });

  function positionSky(first) {
    // Fit the entire meteor trail and lightning between the logo and controls.
    const { compact, headerX, headerY, headerGap, scale } = launchArea;
    if (compact) {
      const size = Math.min(.72 / scale, headerGap / 150);
      sky.setAttribute('transform', `translate(${headerX} ${headerY}) scale(${size})`);
      const spread = Math.max(0, headerGap / (2 * size) - 70);
      skyX = random(-spread, spread);
      skyY = mode === 'storm' ? -23 : 0;
      return;
    }

    sky.removeAttribute('transform');
    skyX = (left + right) / 2;
    skyY = top + (ground - top) * .27;
    if (!first) {
      skyX = random(left + 75, right - 50);
      skyY = top + (ground - top) * random(.16, .39);
    }
  }

  function resetWeather() {
    drops = [];
    nextDrop = skyStart = time;
    positionSky(true);
    draw(sky, '');
    sky.style.opacity = '';
    let water = '';
    let path = '';
    if (!motion.matches && (mode === 'spring' || mode === 'binary')) {
      for (let x = left; x < right; x += 36) {
        drops.push({
          x: x + random(0, 32), y: random(top, ground), speed: mode === 'spring' ? 60 : 195,
          floor: ground + 40, shape: dropShape(Math.round(Math.random())),
        });
      }
    } else if (motion.matches && ['rain', 'storm', 'binary', 'spring'].includes(mode)) {
      for (let x = left; x < right; x += 13) {
        water += point(x, random(top, ground)) + dropShape(Math.round(Math.random()));
      }
      if (mode === 'storm') draw(sky, point(skyX, skyY) + bolt);
    } else if (motion.matches && mode === 'meteors') {
      draw(sky, launchArea.compact ? meteor(0, 0) : meteor(skyX, skyY) + meteor(left + 55, skyY + 65));
    } else if (motion.matches && mode === 'wind') {
      for (const stalk of grove) path += `${point(stalk.x + 18, stalk.y - 85)}h6v2h-4v2h-5v-2h3Z`;
    }
    draw(rain, water);
    if (motion.matches) draw(foliage, path);
  }

  function dropShape(variant) {
    if (mode === 'binary') return digits[variant];
    if (mode === 'spring') return petals[variant];
    return mode === 'storm' ? 'h1v5h1v6h-1v-5h-1Z' : 'h1v7h-1Z';
  }

  function paintSky() {
    const age = time - skyStart;
    if (age < 0) return;
    const storm = mode === 'storm';
    const t = age / (storm ? .65 : 1.15);
    if (t >= 1) {
      draw(sky, '');
      skyStart = time + (storm ? random(3, 7) : random(.4, 1.5));
      positionSky(false);
      return;
    }
    // Keep lightning local to the bolt; never flash the whole screen.
    sky.style.opacity = Math.min(1, t * 6, (1 - t) * 2).toFixed(2);
    if (storm) draw(sky, point(skyX, skyY) + bolt);
    else if (launchArea.compact) draw(sky, meteor(skyX - t * 52, skyY + t * 39));
    else draw(sky, meteor(skyX - t * 125, skyY + t * 94));
  }

  function reset() {
    rainFade?.cancel();
    for (const path of fading.values()) path.remove();
    fading.clear();
    paused.clear();
    leaves.length = 0;
    wind = gust = 0;
    nextLeaf = time;
    draw(foliage, '');
    resetWeather();
    pulses.length = 0;
    delivery = previousMove = undefined;
    for (const path of [trail, signal]) draw(path, '');
  }

  function resize(stalks, start, end, skyHeight, area) {
    launchArea = area;
    left = start;
    right = end;
    top = -skyHeight;
    grove = stalks.filter(s => s.x >= left && s.x <= right).sort((a, b) => a.x - b.x);
    reset();
  }

  function shed(stalk) {
    if (!stalk || leaves.length >= 10) return;
    const y = stalk.y - stalk.height * stalk.scale + random(8, 35);
    leaves.push({ x: stemX(stalk, y), y, phase: random(0, 6), speed: random(38, 68) });
  }

  function breeze(x, now) {
    if (previousMove) {
      const dt = now - previousMove.now;
      const velocity = (x - previousMove.x) / Math.max(12, dt);
      if (dt < 150 && Math.abs(velocity) > .45) {
        gustX = x;
        gust = Math.max(-1, Math.min(1, velocity / 2));
        if (time >= nextGustLeaf) {
          shed(grove.find(s => Math.abs(s.x - x) < 48));
          nextGustLeaf = time + .18;
        }
      }
    }
    previousMove = { x, now };
  }

  function windAt(x) {
    if (!gust) return wind;
    return wind + gust * Math.max(0, 1 - Math.abs(x - gustX) / 60);
  }

  function weather(dt) {
    if (mode === 'storm' || mode === 'meteors') paintSky();
    const spring = mode === 'spring';
    const binary = mode === 'binary';
    // Showers build and taper over four seconds of visible animation time.
    const age = time - nextShower;
    if (mode === 'auto' && age > 4) nextShower = time + random(15, 26);
    let rate = 0;
    if (mode === 'auto') rate = Math.min(1, age, 4 - age);
    if (mode === 'rain' || mode === 'storm' || binary || spring) rate = 1;
    if (rate > 0 && time >= nextDrop) {
      const count = Math.min(5, Math.ceil((right - left) / 360 * rate));
      for (let i = 0; i < count; i++) {
        const speed = spring ? random(42, 78) : binary ? random(155, 260) : random(390, 550);
        drops.push({
          x: random(left, right), y: top, speed, floor: ground + random(20, 90),
          shape: dropShape(Math.round(Math.random())),
        });
      }
      nextDrop = time + (spring ? .32 : binary ? .12 : .035 + (1 - rate) * .08);
    }

    let water = '';
    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i];
      drop.y += drop.speed * dt;
      const age = (drop.y - drop.floor) / drop.speed;
      if (age < 0) {
        const drift = spring ? Math.sin(time * 2 + drop.speed) * 32 : -12;
        if (!binary) drop.x += (windAt(drop.x) * 80 + drift) * dt;
        water += point(drop.x, drop.y) + drop.shape;
      } else if (!spring && !binary && age < .22) {
        const t = age / .22;
        const y = drop.floor - 20 * t * (1 - t);
        water += square(drop.x - 6 * t, y, 2) + square(drop.x + 6 * t, y, 2);
      } else drops.splice(i, 1);
    }
    draw(rain, water);

    if (time >= nextLeaf) {
      shed(grove[Math.floor(Math.random() * grove.length)]);
      nextLeaf = time + (mode === 'wind' || mode === 'storm' ? random(.25, .55) : random(2, 4));
    }
    let path = '';
    for (let i = leaves.length - 1; i >= 0; i--) {
      const leaf = leaves[i];
      const sway = Math.sin(time * 3 + leaf.phase);
      leaf.x += (windAt(leaf.x) * 150 + sway * 48) * dt;
      leaf.y += leaf.speed * dt;
      if (leaf.y > ground + 30) leaves.splice(i, 1);
      else path += point(leaf.x, leaf.y) + (sway > 0 ? 'h5v2h-3v2h-5v-2h3Z' : 'h-5v2h3v2h5v-2h-3Z');
    }
    draw(foliage, path);
  }

  function pulse(x, y, tolerance) {
    let index = -1;
    let nearest = Infinity;
    for (const [i, stalk] of grove.entries()) {
      if (y > stalk.y || y < stalk.y - stalk.height * stalk.scale) continue;
      const gap = Math.abs(x - stemX(stalk, y));
      if (gap < nearest && gap <= Math.max(tolerance, stalk.width / 2)) {
        nearest = gap;
        index = i;
      }
    }
    if (index < 0) return false;

    pulses = grove.slice(Math.max(0, index - 1), index + 2).map(stalk => ({
      stalk, start: time + (stalk === grove[index] ? 0 : .48),
    }));
    return true;
  }

  function send(from, to) {
    delivery = { from, to, start: time };
  }

  function advance(dt, cluster) {
    time += dt;
    let breeze = 0;
    if (mode === 'wind') breeze = .55 + .4 * Math.sin(time * 2.4);
    if (mode === 'storm') breeze = .9 + .55 * Math.sin(time * 3);
    const decay = Math.exp(-dt * 3);
    wind += (breeze - wind) * (1 - decay);
    gust *= decay;
    if (Math.abs(gust) < .01) gust = 0;
    weather(dt);

    let lights = '';
    let tails = '';
    function packet(x, y, dx, dy) {
      lights += square(x, y, 5);
      tails += square(x - dx, y - dy, 3) + square(x - 2 * dx, y - 2 * dy, 2);
    }

    for (let i = pulses.length - 1; i >= 0; i--) {
      const { stalk, start } = pulses[i];
      const t = (time - start) / .85;
      if (t < 0) continue;
      if (t > 1) {
        pulses.splice(i, 1);
        continue;
      }
      const y = stalk.y - t * stalk.height * stalk.scale;
      const x = stemX(stalk, y);
      packet(x, y, 0, -7);
      const joint = t * (stalk.jointCount + 1);
      if (Math.abs(joint - Math.round(joint)) < .12) {
        tails += `${point(x - stalk.width / 2 - 2, y)}h${stalk.width + 4}v3h-${stalk.width + 4}Z`;
      }
    }

    if (delivery) {
      const { from, to, start } = delivery;
      const t = (time - start) / .75;
      if (t >= 1) delivery = undefined;
      else {
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t - 130 * t * (1 - t);
        packet(x, y, Math.sign(to.x - from.x) * 6, 6 * (2 * t - 1));
      }
    }

    if (cluster?.wave) {
      for (const { from, to, start } of cluster.wave) {
        const t = (time - start) / .18;
        if (t < 0 || t > 1) continue;
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        tails += `${point(from.x, from.y)}L${Math.round(x)} ${Math.round(y)}`;
        lights += square(x, y, 5);
      }
    }
    draw(trail, tails);
    draw(signal, lights);
  }

  // Walk the firefly tree outwards from the selected node, one hop at a time.
  function propagate(cluster, x, y, now) {
    const nodes = new Set(cluster.edges.flat());
    const distance = p => Math.hypot(p.x - x, p.y - y);
    const root = [...nodes].sort((a, b) => distance(a) - distance(b))[0];
    if (distance(root) > 32) return false;

    const starts = new Map([[root, time]]);
    cluster.wave = [];
    for (const [from, start] of starts) {
      for (const [a, b] of cluster.edges) {
        const to = a === from ? b : b === from ? a : null;
        if (!to || starts.has(to)) continue;
        starts.set(to, start + .18);
        cluster.wave.push({ from, to, start });
      }
    }
    cluster.linkedAt = now - 160;
    return true;
  }

  try {
    const saved = localStorage.getItem(weatherKey);
    selected = Math.max(0, modes.findIndex(icon => icon.dataset.mode === saved));
  } catch {}

  setWeather(selected);

  return {
    resize, reset, breeze, pulse, send, advance, propagate,
    windAt,
    get windKey() { return `${Math.round(wind * 20)}:${Math.round(gustX)}:${Math.round(gust * 20)}`; },
    isTransferring(ant) { return delivery?.from === ant || delivery?.to === ant; },
  };
}
