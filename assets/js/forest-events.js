import { digits } from './forest-effects.js';

const tau = Math.PI * 2;
const random = (a, b) => a + Math.random() * (b - a);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const xy = (x, y) => `${Math.round(x)} ${Math.round(y)}`;
const pixel = (x, y, size = 3) => `M${xy(x - size / 2, y - size / 2)}h${size}v${size}h-${size}Z`;
const colors = ['#e25d51', '#ec9450', '#f5ca55', '#75b771', '#42b7b1', '#668fce', '#b383cd'];

export function forestEvents(scene, motion, ground) {
  const group = scene.querySelector('[data-forest-event]');
  let fireflies;
  const control = scene.querySelector('[data-gather-swarm]');
  const originalLabel = control.getAttribute('aria-label');
  const layers = new Map();
  const paused = new Map();
  let items, bursts;
  let mode, left, right, top, stalks, center, span;
  let time, skyStart, next;
  let vortexX;
  let fireworkSky;
  let previousLayer;
  let fadeIn;
  let auroraPointer;
  const auroraBend = { x: 0, y: 0, strength: 0 };

  // One SVG path per paint, regardless of the number of pixels on screen.
  function add(color, path, opacity = 1) {
    const key = `${color}:${opacity}`;
    let layer = layers.get(key);
    if (!layer) {
      const el = document.createElementNS(group.namespaceURI, 'path');
      el.setAttribute('fill', color);
      el.setAttribute('opacity', opacity);
      group.append(el);
      layer = { el, path: '' };
      layers.set(key, layer);
    }
    layer.path += path;
  }

  function reset(start, end, sky, grove, belowCopy, launchArea, particles) {
    paused.clear();
    left = start;
    right = end;
    top = -sky;
    skyStart = belowCopy;
    fireworkSky = launchArea;
    stalks = grove;
    fireflies = particles;
    center = (left + right) / 2;
    span = right - left;
    mode = undefined;
    switchMode();
  }

  function switchMode() {
    if (renderers[mode]) {
      paused.set(mode, { time, next, items, bursts });
    }

    const changing = mode && mode !== scene.dataset.weather && !motion.matches;
    previousLayer?.remove();
    if (changing && group.childElementCount) {
      // Freeze the outgoing pixels while the next effect starts in the same frame.
      const outgoing = document.createElementNS(group.namespaceURI, 'g');
      const opacity = fadeIn?.effect.getComputedTiming().progress ?? 1;
      outgoing.setAttribute('pointer-events', 'none');
      outgoing.setAttribute('aria-hidden', 'true');
      outgoing.append(...group.children);
      group.before(outgoing);
      previousLayer = outgoing;
      outgoing.animate({ opacity: [opacity, 0] }, 220)
        .onfinish = () => outgoing.remove();
    }
    fadeIn?.cancel();
    fadeIn = undefined;
    mode = scene.dataset.weather;
    auroraPointer = undefined;
    auroraBend.strength = 0;
    vortexX = undefined;
    layers.clear();
    group.replaceChildren();
    if (labels[mode]) control.title = labels[mode];
    else control.removeAttribute('title');
    control.setAttribute('aria-label', labels[mode] || originalLabel);
    if (!renderers[mode]) return;
    if (changing) fadeIn = group.animate({ opacity: [0, 1] }, 240);

    const saved = paused.get(mode);
    if (saved) {
      ({ time, next, items, bursts } = saved);
      render(0);
      return;
    }

    time = next = 0;
    items = [];
    bursts = [];

    if (mode === 'birds') {
      for (const index of [0, 3, 5, 7]) {
        items.push({ index, start: -4, duration: 1, direction: index < 4 ? 1 : -1, bend: stalks[index].bend });
      }
    }
    if (mode === 'butterflies' || mode === 'clouds') {
      const count = mode === 'clouds' ? clamp(Math.round(span / 210), 3, 7) : clamp(Math.round(span / 70), 6, 16);
      for (let i = 0; i < count; i++) {
        items.push({ base: (i + .5) / count, phase: i * 2.4, start: -5 });
      }
    }
    if (mode === 'autumn') {
      for (const stalk of stalks) stalk.autumnBend = stalk.bend;
    }

    if (mode === 'snow') {
      for (const stalk of stalks) {
        stalk.shaken = -5;
        stalk.snowBend = stalk.bend;
        // Sample the stepped top edge of the spray in branch-local coordinates.
        const transforms = stalk.branches[0].element.transform.baseVal;
        const origin = transforms.getItem(0).matrix;
        const scale = transforms.getItem(1).matrix;
        stalk.snow = [[22,-14],[26,-20],[30,-20],[34,-26],[39,-26],[44,-28],[49,-28],[54,-28]]
          .map(([x, y]) => ({
            x: origin.e + x * scale.a,
            y: origin.f * stalk.scale + y * scale.d - 1,
          }));
      }

      for (let i = 0; i < Math.min(96, span / 8); i++) {
        items.push({
          x: random(left, right), y: random(top, ground + 40), speed: random(24, 58),
          phase: random(0, tau), floor: ground + random(40, 100),
        });
      }
    }
    if (mode === 'bugs' || mode === 'lanterns') {
      const count = clamp(Math.round(span / 110), 4, 10);
      for (let i = 0; i < count; i++) {
        items.push({ base: left + span * (i + .5) / count, phase: i * 2.4, hiddenUntil: 0 });
      }
    }
    if (mode === 'fireworks') launch(center - span * .24);
    render(0);
  }

  function aurora(dt) {
    while (items.length && time - items[0].start >= 1.4) items.shift();
    const x = center + span * .32 * Math.sin(time * .58);
    const y = 100 + 75 * Math.cos(time * .83);
    const paths = ['', '', ''];
    const step = Math.max(6, Math.ceil(span / 130));
    let touched = false;

    for (let u = left; u < right; u += step) {
      const pull = Math.exp(-((u - x) ** 2) / 11000);
      let ripple = 0;
      for (const pulse of items) {
        const age = time - pulse.start;
        const distance = Math.abs(u - pulse.x) - age * span * .55;
        ripple += Math.exp(-(distance ** 2) / 2900) * (1 - age / 1.4);
      }
      ripple = Math.min(1.25, ripple);
      const bend = auroraBend.strength > .001 ? auroraBend.strength * Math.exp(-((u - auroraBend.x) ** 2) / 2600) : 0;
      const baseline = skyStart + 11 * Math.sin(u / 22 - time) + pull * (y - 100) * .18 + ripple * 28;

      for (let i = 0; i < paths.length; i++) {
        const wave = Math.sin(u / 55 + time + i * .6);
        const base = baseline + 19 * wave;
        const size = Math.round(14 + 27 * (1 + wave) + pull * 22 + ripple * 46);
        const rest = base + i * 13;
        const offset = clamp(auroraBend.y - (rest - size * .3), -35, 35) * bend;
        const bottom = rest + offset;
        if (i === 0 && ripple > .12) add('#a5ffe3', pixel(u, bottom, Math.round(2 + ripple * 4)), .8);
        paths[i] += `M${xy(u, bottom)}h${step - 1}v-${size}h-${step - 1}Z`;
        if (auroraPointer && auroraPointer.x >= u && auroraPointer.x < u + step &&
            auroraPointer.y >= bottom - size && auroraPointer.y <= bottom) touched = true;
      }
    }

    // Ease only the nearby ribbons toward the pointer, leaving their wave phase intact.
    if (touched) {
      const follow = auroraBend.strength < .01 ? 1 : 1 - Math.exp(-dt * 15);
      auroraBend.x += (auroraPointer.x - auroraBend.x) * follow;
      auroraBend.y += (auroraPointer.y - auroraBend.y) * follow;
    }
    auroraBend.strength += ((touched ? 1 : 0) - auroraBend.strength) * (1 - Math.exp(-dt * (touched ? 10 : 5)));
    paths.forEach((path, i) => add(`url(#aurora-${i})`, path, .43));
  }

  function vortex() {
    const height = Math.min(350, ground - skyStart - 8);
    const base = center + span * .31 * Math.sin(time * .51);
    const lean = 30 * Math.cos(time * .51);
    const axis = t => base + 23 * Math.sin(t * 6 + time * 2) - t * lean;
    const radius = t => 10 + 18 * t + 86 * t ** 3;
    vortexX = axis(0);
    const floor = ground + 32;

    // A rotating cloud bank joins the broad end of the funnel.
    const crown = axis(1);
    let clouds = '';
    for (let i = 0; i < 18; i++) {
      const phase = i * tau / 18 + time * .9;
      const x = crown + 112 * Math.cos(phase);
      const y = floor - height + 7 * Math.sin(phase);
      const w = 24 + Math.round(9 * Math.cos(phase * 3));
      clouds += `M${xy(x-w,y)}v-8h8v-6h${2*w-16}v6h8v14h-${2*w}Z`;
    }
    add('color-mix(in srgb, #788d96 var(--day), #607987)', clouds, .72);

    // Stack shaded, stepped bands around a bending core.
    let core = '', highlights = '', shade = '';
    for (let row = 0; row < height; row += 5) {
      const t = row / height;
      const x = axis(t);
      const r = Math.round(radius(t) + 3 * Math.sin(row * .22 - time * 8));
      const y = floor - row;
      const stripe = Math.sin(row * .23 - time * 8);
      core += `M${xy(x - r,y)}h${2*r}v-5h-${2*r}Z`;
      const w = Math.round(r * (.8 + .5 * stripe));
      highlights += `M${xy(x - r + 2,y)}h${w}v-5h-${w}Z`;
      const edge = Math.ceil(w * .55);
      shade += `M${xy(x + r - w * .55,y)}h${edge}v-5h-${edge}Z`;
    }
    add('color-mix(in srgb, #405966 var(--day), #76929b)', core, .73);
    add('color-mix(in srgb, #b7cace var(--day), #c5dce0)', highlights, .54);
    add('#243842', shade, .43);

    for (let i = 0; i < 130; i++) {
      const t = (i / 130 + time * .37) % 1;
      const angle = i * 2.4 + time * (8 - 4 * t);
      const r = radius(t) + 7 + 25 * Math.sin(i * 13) ** 2;
      const u = axis(t) + r * Math.cos(angle);
      const v = floor - height * t + r * .13 * Math.sin(angle);
      if (i % 3 === 0) {
        add(i % 2 ? '#c3a24a' : 'var(--bamboo-leaf)', `M${xy(u,v)}h8v3h-4v2h-6v-2h2Z`);
      } else if (Math.sin(angle) > 0) {
        const w = Math.round(5 + r * .27);
        add('#e4f4f3', `M${xy(u - w / 2,v)}h${w}v2h-${w}Z`, .68);
      }
    }

    let dust = '';
    for (let i = 0; i < 42; i++) {
      const t = (time * 1.15 + i / 42) % 1;
      const x = vortexX + (14 + t * 60) * Math.cos(8 * time + i * 2.4);
      dust += pixel(x, floor + 4 - 24 * t, 9 - Math.floor(7 * t));
    }
    add('color-mix(in srgb, #887856 var(--day), #c3ad81)', dust, .65);
  }

  // The top branch is mirrored on alternate stalks.
  function perch(index) {
    const s = stalks[index];
    const side = index % 2 ? -1 : 1;
    const y = s.y - (s.height - (side > 0 ? 20 : 22)) * s.scale - 22;
    const x = s.x + (y - s.y) * Math.tan(s.bend * Math.PI / 180);
    return { x: clamp(x + side * 35, left + 12, right - 12), y };
  }

  function lightShafts() {
    const depth = ground - skyStart;
    const drift = 22 * Math.sin(time * .45);
    const count = Math.ceil(span / 125) + 2;
    for (let i = 0; i < count; i++) {
      const x = drift + left + i * 125;
      const width = 12 + i % 3 * 12;
      const end = x - depth * .46;
      const path = `M${xy(x,skyStart)}h${width}L${xy(end + width,ground)}h-${width}Z`;
      add('url(#forest-sunlight)', path, .72);
    }

    if (!items.length) return;
    const { x, y, index, start } = items[0];
    const age = time - start;
    if (age > 2) return;
    const opacity = motion.matches ? .7 : Math.sin(age * Math.PI / 2);
    for (const p of fireflies) {
      if (Math.hypot(p.x - x, p.y - y) < 115) add('#ffdc70', pixel(p.x, p.y, 5 + Math.round(opacity * 7)), .55);
    }
    const branch = perch(index);
    add('url(#forest-sunlight)', `M${xy(branch.x + 34,branch.y - 90)}h25l-102 210h-50Z`);
    for (let i = 0; i < 10; i++) {
      const angle = i * tau / 10;
      add('#fff2a5', pixel(branch.x + Math.cos(angle) * 24, branch.y + Math.sin(angle) * 12, Math.round(opacity * 5)));
    }
  }

  function butterflies() {
    for (const [i, b] of items.entries()) {
      const angle = time * 1.4 + b.phase;
      const t = clamp((time - b.start) / 2, 0, 1);
      const spread = Math.sin(Math.PI * t);
      b.homeX = left + span * b.base + 26 * Math.sin(angle);
      b.homeY = ground - 44 - (i * 57 % 163) + 18 * Math.sin(angle * 1.7);
      if (t < 1) {
        // Keep the current offset when a second click redirects a flight.
        b.x = b.homeX + b.dx * (1 - t) + spread * b.direction * 54;
        b.y = b.homeY + b.dy * (1 - t) - spread * 62;
      } else {
        b.x = b.homeX;
        b.y = b.homeY;
      }
      b.x = clamp(b.x, left + 9, right - 9);
      b.y = Math.max(skyStart + 12, b.y);
      const p = `M${xy(b.x,b.y)}`;
      const open = Math.sin(time * 12 + i) > -.3;
      add(colors[(i * 3 + 1) % colors.length], p + (open
        ? 'm-7-5h4v2h2v6h-4v-3h-2Zm8 2h2v-2h4v5h-2v3h-4Z'
        : 'm-3-5h2v8h-2Zm4 0h2v8h-2Z'));
      add('#483b35', p + 'm-1-2h2v6h-2Z');
    }
  }

  function clouds() {
    for (const [i, cloud] of items.entries()) {
      const range = span + 84;
      cloud.x = left - 42 + (range * cloud.base + time * (6 + i % 3 * 5)) % range;
      cloud.y = top + (skyStart - top) * (.32 + i % 3 * .20);
      const p = `M${xy(cloud.x,cloud.y)}`;
      add('color-mix(in srgb, #9cb2ac var(--day), #405367)', p + 'm-37-4h74v8h-74Z', .85);
      add('color-mix(in srgb, #fffdf2 var(--day), #607688)', p + 'm-39 0v-6h10v-5h13v-7h19v5h12v5h15v4h9v4Z', i % 2 ? .82 : .95);
      const age = time - cloud.start;
      if (age > 1.7 + (ground - cloud.y) / 230) continue;
      for (let j = 0; j < 35; j++) {
        const fall = (age * 230 + j * 43) % (ground - cloud.y);
        if (!motion.matches && (fall > age * 230 || fall < (age - 1.7) * 230)) continue;
        add('color-mix(in srgb, #40788d var(--day), #9fd6eb)', `M${xy(cloud.x + j * 17 % 66 - 33,cloud.y + fall + 6)}h2v5h-2Z`, .75);
      }
    }
  }

  function shed(index) {
    const pos = perch(index);
    for (let i = 0; i < 7 && items.length < 60; i++) {
      items.push({
        ...pos, phase: random(0, tau), speed: random(45, 86), start: time,
        color: i % 2 ? 'var(--bamboo-leaf-light)' : 'var(--bamboo-leaf)',
      });
    }
  }

  function autumn() {
    for (const [i, s] of stalks.entries()) {
      if (Math.abs(s.bend - s.autumnBend) >= 2) {
        s.autumnBend = s.bend;
        shed(i);
      }
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const leaf = items[i];
      const age = motion.matches ? 1 : time - leaf.start;
      const y = leaf.y + age * leaf.speed;
      if (y > ground + 35) items.splice(i, 1);
      else add(leaf.color, `M${xy(leaf.x + 29 * Math.sin(leaf.phase + age * 2),y)}h6v2h-3v2h-6v-2h3Z`);
    }
  }

  function startFlight(bird) {
    if (!motion.matches && time - bird.start < bird.duration + .55) return;

    // Reserve the destination at takeoff so a startled flock lands on separate trees.
    const free = stalks.map((_, i) => i).filter(i => {
      const { x } = perch(i);
      return x > left + 12 && x < right - 12 && !items.some(b => b.index === i);
    });
    if (!free.length) return;
    const distant = free.filter(i => Math.abs(perch(i).x - bird.x) > 65);
    const choices = distant.length ? distant : free;
    bird.index = choices[Math.floor(Math.random() * choices.length)];
    const dest = perch(bird.index);
    bird.fromX = bird.x;
    bird.fromY = bird.y;
    bird.duration = .95 + Math.abs(dest.x - bird.x) / 260;
    bird.direction = dest.x >= bird.x ? 1 : -1;
    bird.height = random(48, 89);
    bird.start = time;
    bird.bend = stalks[bird.index].bend;
  }

  function approach(x, y) {
    if (motion.matches) return;
    if (mode === 'aurora') auroraPointer = { x, y };
    if (mode !== 'birds') return;
    for (const bird of items) {
      if (Math.hypot(x - bird.x, y - bird.y) < 48) startFlight(bird);
    }
  }

  function birds() {
    for (const bird of items) {
      const bend = stalks[bird.index].bend;
      if (!motion.matches && Math.abs(bend - bird.bend) >= 1.5) startFlight(bird);
      if (time - bird.start < bird.duration + .55) bird.bend = stalks[bird.index].bend;
      const dest = perch(bird.index);
      const age = time - bird.start;
      const t = motion.matches ? 1 : Math.min(1, age / bird.duration);
      const glide = t > .34 && t < .68;
      const flap = Math.sin(age * 25);
      bird.x = dest.x;
      bird.y = dest.y - 5;
      if (t < 1) {
        const travel = t * t * (3 - 2 * t);
        const lift = 4 * t * (1 - t);
        bird.x = bird.fromX + (dest.x - bird.fromX) * travel;
        const baseline = bird.fromY + (dest.y - 5 - bird.fromY) * travel;
        const clearance = Math.max(0, baseline - skyStart - 10);
        bird.y = baseline - lift * Math.min(clearance, bird.height + (glide ? 0 : flap * 2));
      }

      const d = bird.direction;
      const p = `M${xy(bird.x,bird.y)}`;
      add('color-mix(in srgb, #364951 var(--day), #a4bcc9)', p + `m${-10*d}-2h${5*d}v2h${5*d}v-6h${7*d}v9h${-3*d}v2h${-9*d}v-3h${-5*d}Z`);
      add('#e4a752', p + `m${7*d}-4h${4*d}v2h${-4*d}Z`);
      add('#161d29', pixel(bird.x + 4*d, bird.y - 4, 2));
      const wing = t === 1 ? 'm-6-1h7v4h-7Z' : glide ? 'm-12-4h9v2h4v4h-7v-2h-6Z'
        : flap > .3 ? 'm-9-11h5v4h3v4h2v5h-7v-7h-3Z'
        : flap < -.3 ? 'm-6-1h7v6h-3v4h-5Z' : 'm-9-3h10v5h-10Z';
      add('#678f9c', p + (d === 1 ? wing : wing.replace(/([mh])(-?\d+)/g, (_, cmd, n) => cmd + -n)));
    }
  }

  function launch(px) {
    const { margin, titleY, scale, twoRows, headerX, headerY } = fireworkSky;
    const side = px < center ? -1 : 1;
    if (twoRows) {
      // On phones the space between the logo and controls sits above the navigation.
      burst(headerX + side * 24 / scale, headerY - 5 / scale);
      bursts.at(-1).radius = 26 / scale;
    } else {
      const radius = Math.min(62, margin * .41);
      const inset = clamp(Math.min(px - left, right - px), radius + 5, margin - radius - 5);
      burst(center + side * (span / 2 - inset), titleY + random(30, 55) / scale);
      bursts.at(-1).radius = radius;
    }
  }

  function burst(px, py) {
    if (bursts.length >= 4) bursts.shift();
    bursts.push({ x: px, y: py, start: time, color: Math.floor(random(0, colors.length)) });
  }

  function sparks() {
    const rocket = mode === 'fireworks';
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      const t = motion.matches ? .6 : time - b.start - (rocket ? .42 : 0);
      if (t > 1.25) {
        bursts.splice(i, 1);
        continue;
      }
      if (t < 0) {
        const v = b.y + (ground - b.y) * (t / .42) ** 2;
        add(colors[2], pixel(b.x, v, 5) + pixel(b.x, v + 8) + pixel(b.x, v + 14, 2));
        continue;
      }
      const radius = (1 - Math.exp(-t * 3)) * (b.radius ?? 31);
      const count = rocket ? 24 : 9;
      for (let j = 0; j < count; j++) {
        const a = j * tau / count;
        const length = rocket && j % 2 ? radius * .65 : radius;
        const dx = length * Math.cos(a);
        const dy = length * Math.sin(a);
        const u = b.x + dx;
        const v = b.y + dy + t * t * (rocket ? 16 : -20);
        const color = rocket ? colors[(b.color + j % 3) % 7] : mode === 'bugs' ? '#52c878' : '#ffd575';
        if (rocket && t < .92) {
          add(color, pixel(u - dx * .16, v - dy * .16, 2) + pixel(u - dx * .3, v - dy * .3, 2), .55);
          if (j % 4 === 0 && t > .2) add(color, `M${xy(u - 2,v - 4)}${digits[(j / 4) % 2]}`);
          else add(color, pixel(u, v, 3));
        } else add(color, pixel(u, v, t > 1 ? 2 : 4));
      }
    }
  }

  function fireworks() {
    if (time > next + 3) {
      launch(random(left + 60, right - 60));
      next = time;
    }
  }

  function visitors() {
    const bugs = mode === 'bugs';
    for (const item of items) {
      if (item.hiddenUntil > time) continue;
      const phase = item.phase + time;
      item.x = item.base + 18 * Math.sin(phase);
      item.y = bugs ? ground + 35 + 22 * Math.sin(phase * 1.7)
        : ground - ((item.phase * 73 + time * 26) % (ground - top));
      const p = `M${xy(item.x,item.y)}`;
      if (bugs) {
        add('#492d38', p + 'm-7-5h14v10h-14Zm-3 2h20v2h-20Zm0 5h20v2h-20Zm5-10h2v4h-2Zm8 0h2v4h-2Z');
        add('#ef504b', p + 'm-6-4h5v9h-5Zm7 0h5v9h-5Z');
        add('#fff5db', p + 'm-4-3h2v2h-2Zm6 0h2v2h-2Z');
      } else {
        add('#f6b94c', pixel(item.x,item.y,26), .17);
        add('#943631', p + 'm-5-12h10v3h3v18h-3v3h-10v-3h-3v-18h3Z');
        add('#ed6440', p + 'm-9-7h18v14h-18Z');
        add('#ffde81', p + 'm-4-8h8v16h-8Zm3 19h2v6h-2Z');
      }
    }
  }

  function branchSnow(stalk, release) {
    const skew = Math.tan(stalk.bend * Math.PI / 180);
    for (const [index, spot] of stalk.snow.entries()) {
      if (time - stalk.shaken < 1 + index * .45) break;
      const x = stalk.x + spot.x + spot.y * skew;
      const y = stalk.y + spot.y;
      if (!release) {
        add('#f6fcff', pixel(x, y, 4));
      } else if (!motion.matches) {
        items.push({
          x, y, loose: true, speed: random(15, 45), drift: random(-21, 21),
          phase: random(0, tau), floor: ground + random(16, 60),
        });
      }
    }
  }

  function shakeSnow(stalk) {
    branchSnow(stalk, true);
    stalk.shaken = time;
    stalk.snowBend = stalk.bend;
  }

  function snow(dt) {
    for (const stalk of stalks) {
      if (Math.abs(stalk.bend - stalk.snowBend) >= 1.5 && time - stalk.shaken > 2) {
        shakeSnow(stalk);
      }
      branchSnow(stalk, false);
    }

    for (let i = items.length - 1; i >= 0; i--) {
      const flake = items[i];
      if (flake.loose) flake.speed = Math.min(180, flake.speed + 145 * dt);
      flake.y += flake.speed * dt;
      flake.x += ((flake.drift ?? 0) + 10 * Math.sin(time * 1.6 + flake.phase)) * dt;
      if (flake.y >= flake.floor) {
        if (flake.loose) {
          items.splice(i, 1);
          continue;
        }
        flake.y = top;
        flake.x = random(left, right);
      }
      add('#f8fdff', pixel(flake.x, flake.y, flake.speed > 40 ? 3 : 2));
    }
  }

  function waterline(u) {
    return ground + 39 + 13 * Math.sin(time * .9) + 6 * Math.sin(u / 29 + time * 2) + 3 * Math.cos(u / 9 - time);
  }

  function tide() {
    let path = `M${xy(left - 2,390)}`;
    let foam = '';
    const step = Math.max(4, Math.ceil(span / 180));
    for (let u = left - 2; u <= right + 2; u += step) {
      const v = Math.round(waterline(u));
      path += `V${v}h${step}`;
      foam += `M${xy(u,v)}h${step}v2h-${step}Z`;
    }
    add('color-mix(in srgb, #70aab4 var(--day), #25485b)', path + 'V390Z');
    add('color-mix(in srgb, #c2f6ee var(--day), #81bfc2)', foam);
  }

  const renderers = {
    aurora, vortex, sunlight: lightShafts, butterflies, clouds, autumn, birds,
    fireworks, lanterns: visitors, snow, tide, bugs: visitors,
  };
  const labels = {
    fireworks: 'Bắn pháo hoa', lanterns: 'Thả đom đóm từ đèn lồng', bugs: 'Sửa lỗi',
    snow: 'Rung tre cho tuyết rơi',
    sunlight: 'Chiếu sáng lá tre và đom đóm', butterflies: 'Làm một chú bướm bay lên',
    clouds: 'Tạo mưa từ đám mây', autumn: 'Rung tre cho lá vàng rơi',
    birds: 'Làm chim bay sang cây tre khác', aurora: 'Tạo sóng cực quang',
  };

  function render(dt) {
    if (!renderers[mode]) return;
    time += dt;
    renderers[mode](dt);
    sparks();
    for (const layer of layers.values()) {
      if (layer.el.getAttribute('d') !== layer.path) layer.el.setAttribute('d', layer.path);
      layer.path = '';
    }
  }

  function activate(px, py, keyboard, radius) {
    if (!renderers[mode]) return false;
    if (mode === 'aurora') {
      if (motion.matches) items.length = 0;
      if (items.length >= 3) items.shift();
      items.push({ x: px, start: time });
    } else if (mode === 'sunlight' || mode === 'autumn') {
      const index = stalks.reduce((best, s, i) => Math.abs(s.x - px) < Math.abs(stalks[best].x - px) ? i : best, 0);
      if (mode === 'autumn') {
        if (motion.matches) items = [];
        shed(index);
      } else {
        items = [{ index, x: px, y: py, start: time }];
      }
    } else if (mode === 'butterflies') {
      let b = keyboard ? items[next++ % items.length] : undefined;
      let nearest = Math.max(radius, 16);
      if (!keyboard) {
        for (const candidate of items) {
          const distance = Math.hypot(candidate.x - px, candidate.y - py);
          if (distance > nearest) continue;
          nearest = distance;
          b = candidate;
        }
      }
      if (!b) return false;

      if (motion.matches) {
        b.base = b.x < center ? random(.55, .92) : random(.08, .45);
      } else {
        b.dx = b.x - b.homeX;
        b.dy = b.y - b.homeY;
        b.direction = b.x < left + 70 ? 1 : b.x > right - 70 ? -1 : b.x >= px ? 1 : -1;
        b.start = time;
      }
    } else if (mode === 'clouds' || mode === 'birds') {
      let item = keyboard ? items[next++ % items.length] : items.find(b =>
        Math.abs(b.x - px) <= Math.max(radius, mode === 'clouds' ? 40 : 14) &&
        Math.abs(b.y - py) <= Math.max(radius, 18));
      if (!item && mode === 'birds') {
        item = items.find(b => Math.abs(stalks[b.index].x - px) < radius);
      }
      if (!item) return false;
      if (mode === 'clouds') item.start = time;
      else startFlight(item);
    } else if (mode === 'fireworks') {
      launch(px);
      next = time;
    } else if (mode === 'bugs' || mode === 'lanterns') {
      const item = items.find(item => item.hiddenUntil <= time &&
        (keyboard || Math.hypot(item.x - px, item.y - py) < Math.max(15, radius)));
      if (!item) return false;
      item.hiddenUntil = time + 2.5;
      if (motion.matches) {
        item.hiddenUntil = 0;
        item.base = random(left + 24, right - 24);
      }
      burst(item.x, item.y);
    } else if (mode === 'snow') {
      const stalk = stalks.reduce((a,b) => Math.abs(a.x - px) < Math.abs(b.x - px) ? a : b);
      shakeSnow(stalk);
    } else return false;
    if (motion.matches) render(0);
    return true;
  }

  return {
    reset, switchMode, render, activate, approach,
    leave() { auroraPointer = undefined; },
    get mode() { return mode; },
    get vortexX() { return vortexX; },
    waterline,
  };
}
