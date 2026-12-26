import { forestEffects } from './forest-effects.js';
import { forestEvents } from './forest-events.js';

const scene = document.querySelector('[data-bamboo-scene]');
const hero = scene.closest('.hero');
const heroCopy = hero.querySelector('.hero-copy');
const svg = scene.querySelector('svg');
const shadows = scene.querySelector('[data-bamboo-shadow]');
const overlaps = scene.querySelector('[data-bamboo-overlap]');
const sky = scene.querySelector('[data-bamboo-sky]');
const landscape = scene.querySelector('[data-bamboo-landscape]');
const sideStalkLayer = scene.querySelector('[data-side-stalk-layer]');
const sideStalkShapes = [...scene.querySelectorAll('[data-side-stalk]')];
const graph = scene.querySelector('[data-swarm-graph]');
const particleLayer = scene.querySelector('[data-swarm-particles]');
const gatherButton = scene.querySelector('[data-gather-swarm]');
const antButtons = [...scene.querySelectorAll('[data-ant-target]')];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const { width, height } = svg.viewBox.baseVal;
const pixel = 4;
const ground = 284;
const effects = forestEffects(scene, ground, motion);
const events = forestEvents(scene, motion, ground);
const rows = (height - ground) / pixel;
const snap = (n) => Math.round(n / pixel) * pixel;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
let shadowLeft = 0;
let shadowColumns = width / pixel;
let coverage = new Uint8Array(shadowColumns * rows);
const stalks = [...scene.querySelectorAll('[data-stalk]')].map((element) => ({
  element,
  x: Number(element.dataset.x),
  baseX: Number(element.dataset.x),
  y: Number(element.dataset.y),
  width: Number(element.dataset.width),
  height: Number(element.dataset.height),
  joints: element.querySelector('[data-bamboo-joint]'),
  branches: [...element.querySelectorAll('[data-stalk-branch]')].map((branch) => ({
    element: branch,
    transform: branch.getAttribute('transform'),
  })),
}));
const sideStalks = [];

const homes = [
  [36, 91], [45, 155], [49, 223], [80, 126], [86, 200],
  [123, 68], [130, 151], [127, 245], [164, 103], [179, 188],
  [190, 237], [218, 64], [224, 132], [229, 205], [245, 249],
  [267, 88], [273, 166], [279, 231], [314, 119], [326, 194],
  [363, 73], [366, 146], [371, 225], [401, 181],
  [24, -118], [63, -48], [110, -188], [152, -91],
  [211, -156], [274, -64], [314, -191], [372, -106],
  [51, -160], [176, -50], [295, -132], [397, -57],
];
const offsets = [[0, 0], [-24, -8], [-13, -23], [12, -20], [28, -4], [17, 16], [-3, 23], [-23, 15]];
const particles = homes.map(([x, y], index) => {
  const skyFraction = y < 0 ? -y / 220 : 0;
  return { x, y, startX: x, homeX: x, homeY: y, skyFraction, phase: index * 2.399, depth: index % 3 };
});
const moteLayers = [
  { size: .8, opacity: .47 },
  { size: .94, opacity: .58 },
  { size: 1.08, opacity: .69 },
  { size: 1.12, opacity: .96 },
].map(({ size, opacity }) => {
  const halo = document.createElementNS(svg.namespaceURI, 'path');
  const ink = document.createElementNS(svg.namespaceURI, 'path');
  halo.setAttribute('class', 'bamboo-mote-halo');
  ink.setAttribute('class', 'bamboo-mote-ink');
  halo.setAttribute('fill-opacity', opacity * .22);
  ink.setAttribute('fill-opacity', opacity);
  particleLayer.append(halo, ink);
  return { halo, ink, haloSquare: moteSquare(3, 7, size), inkSquare: moteSquare(1, 3, size), dirty: true };
});
const antMargin = 16;
const antFloorTop = ground + 36;
const antFloorBottom = height - 16;
const randomBetween = (min, max) => min + Math.random() * (max - min);
const antSpeeds = { block: 1, rows: .9, grid: .76, bit: 1.24 };
const ants = [...scene.querySelectorAll('[data-data-ant]')].map((element, index) => {
  const x = Number(element.dataset.x);
  const y = Number(element.dataset.y);
  const label = element.querySelector('.bamboo-ant-identity');
  const labelRadius = element.querySelector('.bamboo-ant-label').textContent.length * 5 + 7;
  const speed = antSpeeds[element.dataset.variant];
  const pace = randomBetween(26, 70) * speed;
  const direction = y < (antFloorTop + antFloorBottom) / 2 ? 1 : -1;
  element.toggleAttribute('data-left', direction < 0);

  return { element, button: antButtons[index], x, y, label, labelRadius, speed, pace,
    direction, turnIn: 0, distance: 0, drift: 0 };
});
// Uneven spacing and a staggered silhouette for the narrow grove.
const phoneStalks = [[16, .72], [55, .94], [91, .58], [142, .8], [204, 1], [258, .66], [296, .85], [348, .93], [402, .7]];
const canopyParticles = particles.filter((particle) => !particle.skyFraction);
const skyParticles = particles.filter((particle) => particle.skyFraction);
let activeParticles = [];
let activeAnts = [];
let stalkLayout;
let particleCounts;
let stalkScale = 1;
let swarmSize = offsets.length;
const rest = { x: 108, y: 74, reveal: 0 };
let bendX = rest.x;
const light = { ...rest };
let target = rest;
let frame;
let lastTime;
let pendingPointer;
let shadowKey;
let projectedX, projectedY;
let sideStalkRange;
let driftClock = 0;
let skyHeight = 0;
let sceneLeft = 0;
let sceneRight = width;
let scenePageX;
let scenePageY;
let sceneScale;
let antHitRadius = 22;
let sceneVisible = false;
let cluster;
let nextGather = 0;
let floorPointer;
let stillTimer;
let inspectedAnt;
let inspectionSource;
let sender;

function castShadow(stalk, index, shadowX, shadowY) {
  const length = snap((.21 + .075 * shadowY / height) * stalk.height * stalk.scale);
  const distance = clamp(stalk.x - shadowX, -width, width);
  const drift = distance * .16 - 20 + (index % 3 - 1) * 11 - stalk.bend * 2;

  for (let row = 0; row < rows; row++) {
    const y = ground + row * pixel + pixel / 2;
    const progress = (y - stalk.y) / length;
    if (progress < 0 || progress > 1) continue;

    const center = snap(stalk.x + progress * drift);
    const shaft = Math.max(4, stalk.width * (.47 - progress * .2));
    const leftSpray = Math.max(0, 1 - Math.abs(progress - .57) / .18);
    const rightSpray = Math.max(0, 1 - Math.abs(progress - .78) / .20);
    const [left, right] = index % 2 ? [rightSpray, leftSpray] : [leftSpray, rightSpray];
    const first = clamp(Math.floor((center - shaft - left * 43 - shadowLeft) / pixel), 0, shadowColumns);
    const last = clamp(Math.ceil((center + shaft + right * 43 - shadowLeft) / pixel), 0, shadowColumns);

    for (let column = first; column < last; column++) {
      coverage[row * shadowColumns + column]++;
    }
  }
}

function runShape(row, first, last) {
  const x = shadowLeft + first * pixel;
  const y = ground + row * pixel;
  return `M${x} ${y}h${(last - first) * pixel}v${pixel}H${x}Z`;
}

function drawShadows() {
  let shadowPath = '';
  let overlapPath = '';

  for (let row = 0; row < rows; row++) {
    let first = -1;
    let shared = -1;

    for (let column = 0; column <= shadowColumns; column++) {
      const owners = column === shadowColumns ? 0 : coverage[row * shadowColumns + column];
      const overlap = owners > 1;

      if (owners && first === -1) first = column;
      if (!owners && first !== -1) {
        shadowPath += runShape(row, first, column);
        first = -1;
      }

      if (overlap) {
        if (shared === -1) shared = column;
      } else if (shared !== -1) {
        overlapPath += runShape(row, shared, column);
        shared = -1;
      }
    }
  }

  if (shadows.getAttribute('d') !== shadowPath) shadows.setAttribute('d', shadowPath);
  if (overlaps.getAttribute('d') !== overlapPath) overlaps.setAttribute('d', overlapPath);
}

function stalkBend(x, strength) {
  const distance = bendX - x;
  const proximity = Math.max(0, 1 - Math.abs(distance) / 60);
  let bend = motion.matches ? 0 : Math.tanh(distance / 16) * proximity * light.reveal * strength;
  if (!motion.matches && events.vortexX !== undefined) {
    const offset = (x - events.vortexX) / 52;
    bend += 19 * offset * Math.exp(-offset * offset);
  }
  return Math.round((bend - effects.windAt(x) * 2) * 2) / 2;
}

function paintShadows() {
  const funnel = events.vortexX === undefined ? '' : Math.round(events.vortexX);
  const key = `${Math.round(light.x)}:${Math.round(light.y)}:${Math.round(bendX)}:${light.reveal.toFixed(2)}:${effects.windKey}:${motion.matches}:${funnel}`;
  if (key === shadowKey) return;

  const shadowX = snap(light.x);
  const shadowY = snap(light.y);
  let changed = shadowKey === undefined || projectedX !== shadowX || projectedY !== shadowY;
  shadowKey = key;

  for (const stalk of stalks) {
    const bend = stalkBend(stalk.x, 4);
    if (bend === stalk.bend && stalk.scale === stalk.heightScale) continue;
    changed = true;
    stalk.bend = bend;
    stalk.scale = stalk.heightScale;
    stalk.element.setAttribute('transform', `skewX(${bend}) scale(1 ${stalk.scale})`);
  }

  for (const stalk of sideStalks) {
    const bend = stalkBend(stalk.x, 7);
    if (bend === stalk.bend && stalk.scale === stalkScale) continue;
    changed = true;
    stalk.bend = bend;
    stalk.scale = stalkScale;
    stalk.element.setAttribute('transform', `translate(${stalk.x} ${stalk.y}) skewX(${bend}) scale(1 ${stalkScale})`);
  }

  if (changed) {
    projectedX = shadowX;
    projectedY = shadowY;
    coverage.fill(0);
    for (const [index, stalk] of stalks.entries()) {
      castShadow(stalk, index, shadowX, shadowY);
    }
    for (const stalk of sideStalks) {
      castShadow(stalk, stalk.shadowIndex, shadowX, shadowY);
    }
    drawShadows();
  }
}

function moteSquare(inset, width, scale) {
  const offset = (inset * scale).toFixed(2);
  const side = (width * scale).toFixed(2);
  return `m-${offset} -${offset}h${side}v${side}h-${side}z`;
}

function paintMotes() {
  // Subpixel drift only changes a layer when a mote crosses a pixel boundary.
  for (const particle of activeParticles) {
    const layer = moteLayers[particle.selected ? 3 : particle.depth];
    const x = Math.round(particle.x);
    const y = Math.round(particle.y);
    if (particle.layer === layer && particle.drawnX === x && particle.drawnY === y) continue;

    if (particle.layer) particle.layer.dirty = true;
    layer.dirty = true;
    particle.layer = layer;
    particle.drawnX = x;
    particle.drawnY = y;
    particle.position = `M${x} ${y}`;
  }

  for (const layer of moteLayers) {
    if (!layer.dirty) continue;
    let ink = '';
    let halo = '';
    for (const particle of activeParticles) {
      if (particle.layer !== layer) continue;
      ink += particle.position + layer.inkSquare;
      halo += particle.position + layer.haloSquare;
    }
    layer.ink.setAttribute('d', ink);
    layer.halo.setAttribute('d', halo);
    layer.dirty = false;
  }
}

function paintAnt(ant) {
  const x = Math.round(ant.x * 4) / 4;
  const y = Math.round(ant.y * 4) / 4;
  const hidden = ant.x < sceneLeft || ant.x > sceneRight;
  if (ant.button.hidden !== hidden) ant.button.hidden = hidden;
  if (ant.drawnX === x && ant.drawnY === y) return;
  ant.drawnX = x;
  ant.drawnY = y;
  ant.element.setAttribute('transform', `translate(${x} ${y})`);
  const step = !motion.matches && !ant.flight && events.mode !== 'tide' && Boolean(Math.floor(ant.distance / 5) % 2);
  if (ant.step !== step) {
    ant.step = step;
    ant.element.toggleAttribute('data-step', step);
  }
  const labelX = clamp(x, sceneLeft + ant.labelRadius, sceneRight - ant.labelRadius);
  const labelOffset = labelX - x;
  if (ant.labelOffset !== labelOffset) {
    ant.labelOffset = labelOffset;
    ant.label.setAttribute('transform', `translate(${labelOffset} -20)`);
  }
  const hitX = clamp(x, sceneLeft + antHitRadius, sceneRight - antHitRadius);
  ant.button.style.transform = `translate(${hitX * sceneScale}px, ${y * sceneScale}px)`;
}

function sweepAnt(ant, seconds) {
  if (motion.matches || events.vortexX === undefined) return false;
  ant.recovery = Math.max(0, (ant.recovery ?? 0) - seconds);
  if (!ant.flight) {
    if (ant.recovery || Math.abs(ant.x - events.vortexX) > 48) return false;
    ant.flight = { age: 0, x: ant.x, y: ant.y, phase: randomBetween(0, Math.PI * 2) };
  }

  const flight = ant.flight;
  flight.age += seconds;
  const t = Math.min(1, flight.age / 1.65);
  const angle = flight.phase + t * Math.PI * 4;
  const lift = Math.sin(Math.PI * t);
  const pull = Math.min(1, t * 5);
  const orbit = events.vortexX + (16 + 40 * lift) * Math.cos(angle);
  ant.x = clamp(flight.x + (orbit - flight.x) * pull, sceneLeft + 8, sceneRight - 8);
  ant.y = flight.y + lift * (ground - 152 - flight.y + 12 * Math.sin(angle));
  if (t === 1) {
    ant.flight = undefined;
    ant.recovery = 3;
  }
  return true;
}

function advanceAnts(elapsed) {
  const focused = document.activeElement;
  const seconds = elapsed / 1000;
  const steer = 1 - Math.exp(-seconds * 4);
  const loopWidth = sceneRight - sceneLeft + antMargin * 2;
  const floating = events.mode === 'tide';
  const spacing = floating ? 31 : 21;
  const middle = (antFloorTop + antFloorBottom) / 2;

  for (const ant of activeAnts) {
    // Keep the keyboard target and packet endpoints steady while other ants walk.
    const paused = (ant.button === focused && focused.matches(':focus-visible')) ||
      ant === sender || effects.isTransferring(ant) || (ant === inspectedAnt && inspectionSource === 'control');
    if (paused) {
      if (floating) {
        ant.y = events.waterline(ant.x) - 6;
        paintAnt(ant);
      }
      continue;
    }

    if (sweepAnt(ant, seconds)) {
      paintAnt(ant);
      continue;
    }

    ant.turnIn -= seconds;
    if (ant.turnIn <= 0) {
      ant.turnIn = randomBetween(.8, 2.2);
      ant.targetPace = randomBetween(32, 68) * ant.speed;
      ant.targetY = middle - ant.direction * randomBetween(11, 23);
    }

    // Opposing trails share a single downstream current during high water.
    const direction = floating ? 1 : ant.direction;
    let clearance = loopWidth;
    let targetY = ant.targetY;
    for (const other of activeAnts) {
      if (other === ant || other.flight) continue;
      const gap = ((other.x - ant.x) * direction + loopWidth) % loopWidth;
      if (gap > 64) continue;

      const stopped = other.button === focused || other === sender || other === inspectedAnt || effects.isTransferring(other);
      if (!floating && stopped && other.direction === direction) {
        // Pass a stationary ant on the open side of its trail.
        const side = other.y < middle ? 1 : -1;
        targetY = clamp(other.y + side * 22, antFloorTop, antFloorBottom);
      }

      if (stopped || (!floating && (other.direction !== direction || Math.abs(other.y - ant.y) > 18))) continue;
      clearance = Math.min(clearance, gap - spacing);
    }

    const pace = Math.min(ant.targetPace, Math.max(0, clearance * 5));
    ant.pace += (pace - ant.pace) * steer;
    const stride = Math.max(0, Math.min(ant.pace * seconds, clearance));
    ant.x += direction * stride;
    if (!floating) {
      ant.distance += stride;
      // Settle back onto the trail promptly when a storm or tide ends.
      if (ant.y < antFloorTop || ant.y > antFloorBottom) {
        ant.y += (targetY - ant.y) * steer;
        ant.drift = 0;
      } else {
        const desired = clamp((targetY - ant.y) * 3, -34, 34);
        ant.drift += (desired - ant.drift) * (1 - Math.exp(-seconds * 10));
        ant.y += ant.drift * seconds;
      }
    }

    // Wrap only after clearing the visible hero, including the side scenery.
    if (ant.x >= sceneRight + antMargin || ant.x < sceneLeft - antMargin) {
      ant.x -= direction * loopWidth;
      ant.turnIn = 0;
    }

    if (floating) {
      ant.y = events.waterline(ant.x) - 6;
    }
    paintAnt(ant);
  }

  inspectFloorPointer();
}

function inspectFloorPointer() {
  if (!floorPointer || inspectionSource === 'control') return;

  const { x, y, radius } = floorPointer;
  if (inspectedAnt && !inspectedAnt.button.hidden) {
    const { y: antY, labelRadius } = inspectedAnt;
    const labelX = clamp(inspectedAnt.x, sceneLeft + labelRadius, sceneRight - labelRadius);
    if (Math.abs(x - labelX) < labelRadius && y >= antY - 30 && y <= antY - 8) return;
  }

  inspectAnt(nearbyAnt(x, y, radius), 'pointer');
}

function inspectAnt(ant, source, now = performance.now()) {
  if (ant === inspectedAnt && source === inspectionSource) return;

  if (inspectedAnt) {
    inspectedAnt.element.removeAttribute('data-inspected');
    inspectedAnt.button.setAttribute('aria-pressed', 'false');
  }

  inspectedAnt = ant;
  inspectionSource = ant ? source : undefined;
  if (!ant) return;

  ant.element.setAttribute('data-inspected', '');
  ant.button.setAttribute('aria-pressed', 'true');

  if (cluster?.edges) cluster.linkedAt = Math.min(cluster.linkedAt, now - 820);
  else if (cluster) disperse(now);
}

function selectSender(ant) {
  sender?.element.removeAttribute('data-sender');
  sender = ant;
  sender?.element.setAttribute('data-sender', '');
}

function nearbyAnt(x, y, radius) {
  let nearest;
  let distance = radius;

  for (const ant of activeAnts) {
    if (ant.button.hidden) continue;
    const gap = Math.hypot(ant.x - x, ant.y - y);
    if (gap >= distance) continue;
    nearest = ant;
    distance = gap;
  }

  return nearest;
}

function connect(points) {
  const connected = [points[0]];
  const remaining = points.slice(1);
  const edges = [];

  // Add each point by its shortest connection to the growing tree.
  while (remaining.length) {
    let distance = Infinity;
    let source;
    let destination = 0;

    for (const a of connected) {
      remaining.forEach((b, index) => {
        const length = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
        if (length >= distance) return;
        distance = length;
        source = a;
        destination = index;
      });
    }

    const [point] = remaining.splice(destination, 1);
    connected.push(point);
    edges.push([source, point]);
  }

  return edges;
}

function paintGraph(edges, opacity) {
  const path = edges.map(([a, b]) =>
    `M${Math.round(a.x)} ${Math.round(a.y)}L${Math.round(b.x)} ${Math.round(b.y)}`).join('');
  graph.setAttribute('d', path);
  graph.setAttribute('opacity', opacity.toFixed(2));
}

function disperse(now) {
  cluster = undefined;
  nextGather = now + 260;
  paintGraph([], 0);
}

function advanceSwarm(now, elapsed) {
  driftClock += elapsed / 1000;
  const lifetime = cluster?.wave ? 1800 : 1100;
  if (cluster?.edges && now - cluster.linkedAt > lifetime) disperse(now);
  if (cluster && !cluster.edges && now - cluster.started > 1450) disperse(now);

  const arrived = cluster && !cluster.edges ? [] : undefined;
  const idleDrift = 1 - Math.exp(-elapsed / 295);
  if (cluster && !cluster.edges) {
    const lag = 1 - Math.exp(-elapsed / 145);
    cluster.x += (cluster.targetX - cluster.x) * lag;
    cluster.y += (cluster.targetY - cluster.y) * lag;
  }

  for (const particle of activeParticles) {
    const slot = cluster ? cluster.members.indexOf(particle) : -1;

    let x = particle.homeX + Math.sin(driftClock * .87 + particle.phase) * (5 + particle.depth * 2);
    let y = particle.homeY + Math.cos(driftClock * .93 + particle.phase) * (7 + particle.depth);

    if (slot !== -1) {
      const [offsetX, offsetY] = offsets[slot];
      x = cluster.x + offsetX;
      y = cluster.y + offsetY;
      if (arrived && Math.hypot(particle.x - x, particle.y - y) < 12) arrived.push(particle);
    }

    const drift = slot === -1 ? idleDrift : 1 - Math.exp(-elapsed / (110 + particle.depth * 25));
    particle.x += (x - particle.x) * drift;
    particle.y += (y - particle.y) * drift;
    particle.selected = slot !== -1;
  }

  paintMotes();

  if (!cluster) return;

  if (arrived && arrived.length >= swarmSize - 2) {
    cluster.edges = connect(arrived);
    cluster.linkedAt = now;
    if (cluster.pulse) effects.propagate(cluster, cluster.x, cluster.y, now);
  }

  if (cluster.edges) {
    const age = now - cluster.linkedAt;
    paintGraph(cluster.edges, clamp(age / 160, 0, .8) * clamp((lifetime - age) / 280, 0, 1));
  }
}

function gather(x, y, now) {
  const targetY = clamp(y, Math.min(0, 24 - skyHeight), ground - 27);
  const targetX = clamp(x, sceneLeft + 32, sceneRight - 33);

  if (cluster) {
    if (!cluster.edges) Object.assign(cluster, { targetX, targetY });
    return;
  }

  if (now < nextGather) return;

  const nearby = activeParticles.filter((particle) => Boolean(particle.skyFraction) === (targetY < 0)).map((particle) => ({
    particle,
    distance: Math.hypot(particle.x - targetX, particle.y - targetY),
  }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, swarmSize)
    .map(({ particle }) => particle);

  if (nearby.length < swarmSize) return;
  cluster = { x: targetX, y: targetY, targetX, targetY, members: nearby, started: now };
}

function showStill() {
  clearTimeout(stillTimer);
  const centerX = width / 2;
  const centerY = 145;
  const members = activeParticles.filter((particle) => !particle.skyFraction)
    .sort((a, b) => Math.hypot(a.homeX - centerX, a.homeY - centerY) - Math.hypot(b.homeX - centerX, b.homeY - centerY))
    .slice(0, swarmSize);
  members.forEach((particle, index) => {
    particle.x = centerX + offsets[index][0];
    particle.y = centerY + offsets[index][1];
    particle.selected = true;
  });
  paintMotes();
  paintGraph(connect(members), .8);
  stillTimer = window.setTimeout(resetSwarm, 1250);
}

function resetSwarm() {
  clearTimeout(stillTimer);
  cluster = undefined;
  activeParticles.forEach((particle) => {
    particle.x = particle.homeX;
    particle.y = particle.homeY;
    particle.selected = false;
  });
  paintMotes();
  paintGraph([], 0);
}

function fitSideStalks() {
  const firstTile = Math.floor(Math.round(sceneLeft) / width);
  const lastTile = Math.ceil(Math.round(sceneRight) / width) - 1;
  // Keep enough overhang for a bent branch and its longest projected shadow.
  const start = Math.floor(sceneLeft / 32) * 32 - 128;
  const end = Math.ceil(sceneRight / 32) * 32 + 128;
  const range = `${firstTile}:${lastTile}:${start}:${end}`;
  if (range === sideStalkRange) return;

  sideStalkRange = range;
  sideStalks.length = 0;
  sideStalkLayer.replaceChildren();

  let shadowIndex = 0;
  for (let tile = firstTile; tile <= lastTile; tile++) {
    if (tile === 0) continue;

    for (const shape of sideStalkShapes) {
      const x = tile * width + Number(shape.dataset.x);
      const index = shadowIndex++;
      if (x < start || x > end) continue;

      const y = Number(shape.dataset.y);
      const element = document.createElementNS(svg.namespaceURI, 'use');
      element.setAttribute('href', `#${shape.id}`);
      sideStalkLayer.append(element);
      sideStalks.push({ element, x, y, shadowIndex: index, width: Number(shape.dataset.width), height: Number(shape.dataset.height), jointCount: 4 });
    }
  }

  shadowKey = undefined;
}

function fitStalks(scale, phoneHeight) {
  const layout = `${scale}:${phoneHeight}`;
  if (layout === stalkLayout) return;

  stalkLayout = layout;
  stalkScale = scale;
  shadowKey = undefined;
  for (const [index, stalk] of stalks.entries()) {
    const [x, relativeHeight] = phoneStalks[index];
    stalk.x = phoneHeight ? x : stalk.baseX;
    stalk.heightScale = phoneHeight ? Math.round(phoneHeight * relativeHeight) / stalk.height : scale;
    stalk.element.parentElement.setAttribute('transform', `translate(${stalk.x} ${stalk.y})`);

    const visualHeight = stalk.height * stalk.heightScale;
    const nodes = phoneHeight ? clamp(Math.round(visualHeight / 54), 4, 7) : 5;
    stalk.jointCount = nodes;
    const half = stalk.width / 2 + 1;
    let joints = '';
    for (let i = 1; i <= nodes; i++) {
      const y = -Math.round(stalk.height * i / (nodes + 1));
      joints += `M-${half} ${y}h${half * 2}v${3 / stalk.heightScale}H-${half}Z`;
    }
    stalk.joints.setAttribute('d', joints);

    for (const branch of stalk.branches) {
      branch.element.setAttribute('transform', `${branch.transform} scale(1 ${1 / stalk.heightScale})`);
      if (branch.element.hasAttribute('data-extra-branch')) {
        branch.element.setAttribute('display', phoneHeight && visualHeight > 320 ? 'inline' : 'none');
      }
    }
  }
}

function fitAnts(count, previousLeft, previousWidth, sceneWidth) {
  const redistribute = activeAnts.length !== count;
  if (redistribute) {
    const retained = ants.find((ant) => ant.button === document.activeElement) ?? inspectedAnt;
    const candidates = retained ? [retained, ...ants.filter(ant => ant !== retained)] : ants;
    activeAnts = candidates.slice(0, count);
    if (inspectedAnt && !activeAnts.includes(inspectedAnt)) inspectAnt(undefined);

    for (const ant of ants) {
      const visible = activeAnts.includes(ant);
      ant.element.setAttribute('display', visible ? 'inline' : 'none');
      if (!visible) ant.button.hidden = true;
    }
  }

  activeAnts.forEach((ant, index) => {
    const progress = redistribute
      ? (index + .5) / count
      : (ant.x - previousLeft + antMargin) / (previousWidth + antMargin * 2);
    ant.x = sceneLeft - antMargin + (sceneWidth + antMargin * 2) * progress;
    ant.drawnX = undefined;
    paintAnt(ant);
  });
}

function fitParticles(canopyCount, skyCount, sceneWidth) {
  const counts = `${canopyCount}:${skyCount}`;
  const changed = counts !== particleCounts;
  if (changed) {
    particleCounts = counts;
    for (const layer of moteLayers) layer.dirty = true;
    // Sample across each layer so a smaller swarm still covers the scene.
    activeParticles = [[canopyParticles, canopyCount], [skyParticles, skyCount]].flatMap(([pool, count]) =>
      Array.from({ length: count }, (_, index) => pool[Math.floor(index * pool.length / count)]));
  }

  for (const particle of activeParticles) {
    particle.homeX = sceneLeft + sceneWidth * particle.startX / width;
    if (particle.skyFraction) particle.homeY = -skyHeight * particle.skyFraction;
  }

  if (changed || motion.matches) {
    resetSwarm();
    nextGather = 0;
  }
}

function restoreAnts(smooth = false) {
  for (const ant of activeAnts) {
    const origin = ant.flight ?? ant.bank;
    if (!origin) continue;

    // A selected ant cannot walk back to the ground while its position is locked.
    if (!smooth || ant === inspectedAnt || ant === sender || effects.isTransferring(ant) ||
        ant.button === document.activeElement) {
      ant.y = origin.y;
      paintAnt(ant);
    }
    ant.flight = ant.bank = undefined;
  }
}

let skyStart;
let fireworkSky;

function resetEvents(switching = false) {
  if (switching) events.switchMode();
  else events.reset(sceneLeft, sceneRight, skyHeight, stalks, skyStart, fireworkSky, activeParticles);

  if (events.mode === 'tide') {
    for (const ant of activeAnts) ant.bank = { y: ant.y };
    advanceAnts(0);
  }
}

scene.addEventListener('weatherchange', () => {
  restoreAnts(!motion.matches);
  resetEvents(true);
});

function fitScene() {
  const bounds = scene.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;

  restoreAnts();
  const heroBounds = hero.getBoundingClientRect();
  const density = heroBounds.width < 520 ? 0 : heroBounds.width < 960 ? 1 : 2;
  const copy = heroCopy.getBoundingClientRect();
  const copyBottom = copy.bottom;
  sceneScale = bounds.width / width;
  skyStart = Math.ceil((copyBottom + 12 - bounds.top) / sceneScale);

  const title = document.createRange();
  title.selectNodeContents(heroCopy.querySelector('.hero-title'));
  const logo = document.querySelector('.site-logo').getBoundingClientRect();
  const controls = document.querySelector('.site-controls').getBoundingClientRect();
  const nav = document.querySelector('.site-nav').getBoundingClientRect();
  const compact = !document.querySelector('.nav-toggle').hidden;
  const gapEnd = compact ? nav.left : controls.left;
  fireworkSky = {
    margin: (heroBounds.width - title.getBoundingClientRect().width) / (2 * sceneScale),
    titleY: (copy.top - bounds.top) / sceneScale,
    headerX: ((logo.right + gapEnd) / 2 - bounds.left) / sceneScale,
    headerY: ((controls.top + controls.bottom) / 2 - bounds.top) / sceneScale,
    headerGap: (gapEnd - logo.right) / sceneScale,
    compact: compact || nav.top >= controls.bottom,
    scale: sceneScale,
  };
  scenePageX = bounds.left + window.scrollX;
  scenePageY = bounds.top + window.scrollY;
  const previousLeft = sceneLeft;
  const previousWidth = sceneRight - sceneLeft;
  skyHeight = (bounds.top - heroBounds.top) * height / bounds.height;
  sceneLeft = (heroBounds.left - bounds.left) * width / bounds.width;
  sceneRight = (heroBounds.right - bounds.left) * width / bounds.width;
  const sceneWidth = sceneRight - sceneLeft;
  antHitRadius = 22 * width / bounds.width;

  const left = Math.floor(sceneLeft / pixel) * pixel;
  const columns = Math.ceil((sceneRight - left) / pixel);
  if (left !== shadowLeft || columns !== shadowColumns) {
    shadowLeft = left;
    shadowColumns = columns;
    coverage = new Uint8Array(columns * rows);
    shadowKey = undefined;
  }

  const backdropLeft = Math.floor(sceneLeft);
  const backdropWidth = Math.ceil(sceneRight) - backdropLeft;
  for (const backdrop of [sky, landscape]) {
    backdrop.setAttribute('x', backdropLeft);
    backdrop.setAttribute('width', backdropWidth);
  }
  sky.setAttribute('y', -Math.ceil(skyHeight));
  sky.setAttribute('height', Math.ceil(skyHeight));

  swarmSize = [5, 6, 8][density];

  const heightScale = clamp(.64 + bounds.height / 1650 + density * .035, .82, 1.06);
  const phoneHeight = density === 0
    ? Math.round(clamp(ground + (bounds.top - copyBottom - 28) / sceneScale, 250, 610))
    : 0;
  fitStalks(Math.round(heightScale * 100) / 100, phoneHeight);
  fitSideStalks();
  fitAnts([8, 12, 16][density], previousLeft, previousWidth, sceneWidth);
  fitParticles([13, 18, 24][density], [6, 8, 12][density], sceneWidth);
  effects.resize([...stalks, ...sideStalks], sceneLeft, sceneRight, skyHeight, fireworkSky);
  if (sender?.button.hidden) selectSender();
  paintShadows();
  resetEvents();
}

function tick(now) {
  frame = requestAnimationFrame(tick);

  // Follow the display refresh rate without speeding up on high-refresh screens.
  const elapsed = lastTime === undefined ? 0 : Math.min(now - lastTime, 48);
  lastTime = now;

  const pointer = pendingPointer;
  pendingPointer = undefined;
  if (pointer) followPointer(pointer);

  const follow = 1 - Math.exp(-elapsed / 95);

  // Let the shadows return home without bending every stalk along the way.
  if (target.reveal) bendX += (target.x - bendX) * follow;

  for (const axis of ['x', 'y', 'reveal']) {
    light[axis] += (target[axis] - light[axis]) * follow;

    if (Math.abs(target[axis] - light[axis]) < (axis === 'reveal' ? .006 : .15)) {
      light[axis] = target[axis];
    }
  }

  const seconds = elapsed / 1000;
  events.render(seconds);
  paintShadows();
  advanceSwarm(now, elapsed);
  effects.advance(seconds, cluster);
  advanceAnts(elapsed);
}

function syncAnimation() {
  if (motion.matches || !sceneVisible || document.hidden) {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    lastTime = undefined;
    pendingPointer = undefined;
  } else {
    frame ??= requestAnimationFrame(tick);
  }
}

function aim(next) {
  if (next.reveal && (!target.reveal || Math.abs(next.x - bendX) > 60)) bendX = next.x;
  target = next;

  if (motion.matches) {
    Object.assign(light, target);
    paintShadows();
  }
}

function scenePoint(event) {
  return {
    x: (event.pageX - scenePageX) / sceneScale,
    y: Math.min((event.pageY - scenePageY) / sceneScale, height),
  };
}

function followPointer(event) {
  const { x, y } = scenePoint(event);
  const now = performance.now();
  if (!motion.matches) {
    effects.breeze(x, now);
    events.approach(x, y);
  }
  if (y >= ground + 13) {
    if (event.pointerType !== 'touch') {
      const radius = clamp(20 / sceneScale, 18, 33);
      floorPointer = { x, y, radius };
      inspectFloorPointer();
    }
  } else {
    floorPointer = undefined;
    if (inspectionSource === 'pointer') inspectAnt(undefined);
  }

  if (!motion.matches) {
    aim({ x: clamp(x, sceneLeft, sceneRight), y: clamp(y, 0, height), reveal: 1 });
  }
}

hero.addEventListener('pointermove', (event) => {
  if (!event.isPrimary) return;

  if (motion.matches) followPointer(event);
  else pendingPointer = event;
}, { passive: true });

function leave() {
  events.leave();
  pendingPointer = undefined;
  floorPointer = undefined;
  if (inspectionSource === 'pointer') inspectAnt(undefined);
  aim(rest);
}

hero.addEventListener('pointerleave', leave);
hero.addEventListener('pointercancel', leave);
scene.addEventListener('pointerup', (event) => {
  if (event.pointerType !== 'mouse') leave();
});
scene.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  selectSender();
  effects.reset();
  inspectAnt(undefined);
  if (motion.matches) resetSwarm();
  else disperse(performance.now());
  leave();
});

hero.addEventListener('click', (event) => {
  const { x, y } = event.detail === 0 ? { x: width / 2, y: 145 } : scenePoint(event);
  if (event.target.closest('[data-ant-target]')) return;
  selectSender();
  inspectAnt(undefined);

  if (events.activate(x, y, event.detail === 0, 22 / sceneScale)) return;

  if (motion.matches) {
    showStill();
    return;
  }

  const now = performance.now();
  if (cluster?.edges && effects.propagate(cluster, x, y, now)) return;
  if (event.detail !== 0 && effects.pulse(x, y, 12 / sceneScale)) return;
  if (y >= ground + 13) return;
  if (cluster?.edges) disperse(now);
  nextGather = 0;
  gather(x, y, now);
  if (cluster) cluster.pulse = true;
  aim({ x, y, reveal: 1 });
});

ants.forEach((ant) => {
  ant.button.addEventListener('click', (event) => {
    const { x, y } = scenePoint(event);
    if (events.mode === 'bugs' && event.detail) {
      if (events.activate(x, y, false, 10)) return;
    }

    // Touch targets can overlap; prefer the nearest visible sprite for pointer taps.
    const chosen = event.detail ? nearbyAnt(x, y, antHitRadius) ?? ant : ant;
    if (sender && sender !== chosen && !motion.matches) effects.send(sender, chosen);
    const deselect = sender === chosen;
    selectSender(sender ? undefined : chosen);
    inspectAnt(deselect ? undefined : chosen, 'control');
  });
  ant.button.addEventListener('blur', () => {
    if (ant !== inspectedAnt || inspectionSource !== 'control') return;
    inspectAnt(undefined);
  });
});

scene.addEventListener('focusout', (event) => {
  if (!scene.contains(event.relatedTarget)) selectSender();
});

motion.addEventListener('change', () => {
  restoreAnts();
  effects.reset();
  resetSwarm();
  aim(rest);
  resetEvents();
  syncAnimation();
});

gatherButton.hidden = false;
fitScene();
scene.querySelector('[data-side-stalk-fallback]').remove();
scene.querySelector('#bamboo-side-grove').remove();
const sceneObserver = new ResizeObserver(fitScene);
sceneObserver.observe(hero);
sceneObserver.observe(scene);
sceneObserver.observe(document.querySelector('.site-top'));
new IntersectionObserver(([entry]) => {
  sceneVisible = entry.isIntersecting;
  syncAnimation();
}).observe(hero);
document.addEventListener('visibilitychange', syncAnimation);
