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
const flag = scene.querySelector('[data-bamboo-flag]');
const flagFolds = [...flag.querySelectorAll('[data-flag-fold]')];
const flagStalk = flag.closest('[data-stalk]');
const flagX = Number(flagStalk.dataset.x);
const graph = scene.querySelector('[data-swarm-graph]');
const particleLayer = scene.querySelector('[data-swarm-particles]');
const gatherButton = scene.querySelector('[data-gather-swarm]');
const antButtons = [...scene.querySelectorAll('[data-ant-target]')];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const { width, height } = svg.viewBox.baseVal;
const pixel = 4;
const ground = 284;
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
  joints: [...element.querySelectorAll('[data-bamboo-joint]')],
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
  return { halo, ink, haloSquare: moteSquare(3, 7, size), inkSquare: moteSquare(1, 3, size) };
});
const antMargin = 10;
const antFloorTop = ground + 36;
const antFloorBottom = height - 16;
const randomBetween = (min, max) => min + Math.random() * (max - min);
const ants = [...scene.querySelectorAll('[data-data-ant]')].map((element, index) => {
  const x = Number(element.dataset.x);
  const y = Number(element.dataset.y);
  const label = element.querySelector('.bamboo-ant-identity');
  const labelRadius = element.querySelector('.bamboo-ant-label').textContent.length * 5 + 7;
  const pace = randomBetween(26, 70);
  return { element, button: antButtons[index], x, y, label, labelRadius, pace, turnIn: 0 };
});
const stalkOrder = [4, 0, 2, 6, 8, 1, 7, 3, 5];
// Uneven spacing and a staggered silhouette for the narrow grove.
const phoneStalks = [[16, .72], [55, .94], [91, .58], [142, .8], [204, 1], [258, .66], [296, .85], [348, .93], [402, .7]];
const antOrder = [0, 1, 2, 3, 6, 4, 5, 7, 8, 9];
const canopyParticles = particles.filter((particle) => !particle.skyFraction);
const skyParticles = particles.filter((particle) => particle.skyFraction);
let activeParticles = [];
let activeAnts = [];
let stalkLayout;
let particleCounts;
let stalkScale = 1;
let swarmSize = offsets.length;
const rest = { x: 108, y: 74, reveal: 0 };
const light = { ...rest };
let target = rest;
let frame;
let lastTime;
let lastPaint;
let lastAntPaint;
let pendingPointer;
let shadowKey;
let projectionKey;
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
let lastPointer;
let floorPointer;
let stillTimer;
let inspectedAnt;
let inspectionSource;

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

  shadows.setAttribute('d', shadowPath);
  overlaps.setAttribute('d', overlapPath);
}

function stalkBend(x, strength) {
  const distance = light.x - x;
  const proximity = Math.max(0, 1 - Math.abs(distance) / 110);
  const bend = motion.matches ? 0 : Math.tanh(distance / 30) * proximity * light.reveal * strength;
  return Math.round(bend * 2) / 2;
}

function paintShadows() {
  const key = `${Math.round(light.x)}:${Math.round(light.y)}:${light.reveal.toFixed(2)}:${motion.matches}`;
  if (key === shadowKey) return;
  shadowKey = key;

  const shadowX = snap(light.x);
  const shadowY = snap(light.y);
  let projection = `${shadowX}:${shadowY}:${stalkScale}`;
  for (const stalk of stalks) {
    projection += ':';
    if (!stalk.visible) continue;
    const bend = stalkBend(stalk.x, 4);
    projection += `${stalk.x},${stalk.heightScale},${bend}`;
    if (bend === stalk.bend && stalk.scale === stalk.heightScale) continue;
    stalk.bend = bend;
    stalk.scale = stalk.heightScale;
    stalk.element.setAttribute('transform', `skewX(${bend}) scale(1 ${stalk.scale})`);
  }

  for (const stalk of sideStalks) {
    const bend = stalkBend(stalk.x, 7);
    projection += `:${bend}`;
    if (bend === stalk.bend && stalk.scale === stalkScale) continue;
    stalk.bend = bend;
    stalk.scale = stalkScale;
    stalk.element.setAttribute('transform', `translate(${stalk.x} ${stalk.y}) skewX(${bend}) scale(1 ${stalkScale})`);
  }

  const flagPull = clamp((light.x - flagX) / 110 + (light.y / height - .5) * .6, -1, 1) * light.reveal;
  for (const [index, fold] of flagFolds.entries()) {
    const offset = index + 1;
    const flutter = Math.round(flagPull * offset * 2);
    const transform = `translate(0 ${offset + flutter})`;
    if (fold.getAttribute('transform') !== transform) fold.setAttribute('transform', transform);
  }

  if (projection !== projectionKey) {
    projectionKey = projection;
    coverage.fill(0);
    for (const [index, stalk] of stalks.entries()) {
      if (stalk.visible) castShadow(stalk, index, shadowX, shadowY);
    }
    for (const [index, stalk] of sideStalks.entries()) {
      castShadow(stalk, index, shadowX, shadowY);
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
  const inkPaths = ['', '', '', ''];
  const haloPaths = ['', '', '', ''];

  // A single path per shade avoids updating dozens of SVG transforms.
  for (const particle of activeParticles) {
    const index = particle.selected ? 3 : particle.depth;
    const position = `M${Math.round(particle.x)} ${Math.round(particle.y)}`;
    inkPaths[index] += position + moteLayers[index].inkSquare;
    haloPaths[index] += position + moteLayers[index].haloSquare;
  }

  for (const [index, { ink, halo }] of moteLayers.entries()) {
    if (ink.getAttribute('d') !== inkPaths[index]) ink.setAttribute('d', inkPaths[index]);
    if (halo.getAttribute('d') !== haloPaths[index]) halo.setAttribute('d', haloPaths[index]);
  }
}

function paintAnt(ant) {
  const x = Math.round(ant.x);
  const y = Math.round(ant.y);
  const hidden = ant.x < sceneLeft || ant.x > sceneRight;
  if (ant.button.hidden !== hidden) ant.button.hidden = hidden;
  if (ant.drawnX === x && ant.drawnY === y) return;
  ant.drawnX = x;
  ant.drawnY = y;
  ant.element.setAttribute('transform', `translate(${x} ${y})`);
  const labelX = clamp(x, sceneLeft + ant.labelRadius, sceneRight - ant.labelRadius);
  const labelOffset = labelX - x;
  if (ant.labelOffset !== labelOffset) {
    ant.labelOffset = labelOffset;
    ant.label.setAttribute('transform', `translate(${labelOffset} -20)`);
  }
  const hitX = clamp(x, sceneLeft + antHitRadius, sceneRight - antHitRadius);
  ant.button.style.transform = `translate(${hitX * sceneScale}px, ${y * sceneScale}px)`;
}

function advanceAnts(elapsed) {
  const focused = document.activeElement;
  if (inspectionSource !== 'control' && !(antButtons.includes(focused) && focused.matches(':focus-visible'))) {
    const seconds = elapsed / 1000;
    const steer = 1 - Math.exp(-seconds * 4);
    const loopWidth = sceneRight - sceneLeft + antMargin * 2;

    for (const ant of activeAnts) {
      ant.turnIn -= seconds;
      if (ant.turnIn <= 0) {
        ant.turnIn = randomBetween(.55, 1.65);
        ant.targetPace = randomBetween(22, 76);
        ant.targetY = randomBetween(antFloorTop, antFloorBottom);
      }

      ant.pace += (ant.targetPace - ant.pace) * steer;
      ant.y += (ant.targetY - ant.y) * steer;
      ant.x += ant.pace * seconds;
      // Wrap only after clearing the visible hero, including the side scenery.
      if (ant.x >= sceneRight + antMargin) {
        ant.x -= loopWidth;
        ant.y = randomBetween(antFloorTop, antFloorBottom);
        ant.turnIn = 0;
      }

      paintAnt(ant);
    }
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
  if (cluster?.edges && now - cluster.linkedAt > 1100) disperse(now);
  if (cluster && !cluster.edges && now - cluster.started > 1450) disperse(now);

  const arrived = [];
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
      if (Math.hypot(particle.x - x, particle.y - y) < 12) arrived.push(particle);
    }

    const drift = 1 - Math.exp(-elapsed / (slot === -1 ? 295 : 110 + particle.depth * 25));
    particle.x += (x - particle.x) * drift;
    particle.y += (y - particle.y) * drift;
    particle.selected = slot !== -1;
  }

  paintMotes();

  if (!cluster) return;

  if (!cluster.edges && arrived.length >= swarmSize - 2) {
    cluster.edges = connect(arrived);
    cluster.linkedAt = now;
  }

  if (cluster.edges) {
    const age = now - cluster.linkedAt;
    paintGraph(cluster.edges, clamp(age / 160, 0, .8) * clamp((1100 - age) / 280, 0, 1));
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
  const range = `${firstTile}:${lastTile}`;
  if (range === sideStalkRange) return;

  sideStalkRange = range;
  sideStalks.length = 0;
  sideStalkLayer.replaceChildren();

  for (let tile = firstTile; tile <= lastTile; tile++) {
    if (tile === 0) continue;

    for (const shape of sideStalkShapes) {
      const x = tile * width + Number(shape.dataset.x);
      const y = Number(shape.dataset.y);
      const element = document.createElementNS(svg.namespaceURI, 'use');
      element.setAttribute('href', `#${shape.id}`);
      sideStalkLayer.append(element);
      sideStalks.push({ element, x, y, width: Number(shape.dataset.width), height: Number(shape.dataset.height) });
    }
  }

  shadowKey = undefined;
  projectionKey = undefined;
}

function fitStalks(count, scale, phoneHeight) {
  const layout = `${count}:${scale}:${phoneHeight}`;
  if (layout === stalkLayout) return;

  stalkLayout = layout;
  stalkScale = scale;
  shadowKey = undefined;
  for (const [index, stalk] of stalks.entries()) {
    const [x, relativeHeight] = phoneStalks[index];
    stalk.x = phoneHeight ? x : stalk.baseX;
    stalk.heightScale = phoneHeight ? Math.round(phoneHeight * relativeHeight) / stalk.height : scale;
    stalk.visible = stalkOrder.indexOf(index) < count;
    stalk.element.parentElement.setAttribute('display', stalk.visible ? 'inline' : 'none');
    stalk.element.parentElement.setAttribute('transform', `translate(${stalk.x} ${stalk.y})`);

    const visualHeight = stalk.height * stalk.heightScale;
    const nodes = phoneHeight ? clamp(Math.round(visualHeight / 54), 4, 7) : 5;
    placeJoints(stalk.joints, stalk.height, nodes);
    for (const joint of stalk.joints) joint.setAttribute('height', 3 / stalk.heightScale);

    for (const branch of stalk.branches) {
      branch.element.setAttribute('transform', `${branch.transform} scale(1 ${1 / stalk.heightScale})`);
      if (branch.element.hasAttribute('data-extra-branch')) {
        branch.element.setAttribute('display', phoneHeight && visualHeight > 320 ? 'inline' : 'none');
      }
    }

    if (stalk.element === flagStalk) {
      const anchor = stalk.height + 17 / stalk.heightScale;
      flag.setAttribute('transform', `translate(0 -${anchor}) scale(1 ${1 / stalk.heightScale})`);
    }
  }
}

function placeJoints(joints, stalkHeight, count) {
  joints.forEach((joint, index) => {
    joint.setAttribute('display', index < count ? 'inline' : 'none');
    joint.setAttribute('y', -Math.round(stalkHeight * (index + 1) / (count + 1)));
  });
}

function fitAnts(count, previousLeft, previousWidth, sceneWidth) {
  const redistribute = activeAnts.length !== count;
  if (redistribute) {
    const retained = ants.find((ant) => ant.button === document.activeElement) ?? inspectedAnt;
    const candidates = antOrder.map((index) => ants[index]);
    activeAnts = retained ? [retained, ...candidates.filter((ant) => ant !== retained)].slice(0, count) : candidates.slice(0, count);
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
    lastPointer = undefined;
  }
}

function fitScene() {
  const bounds = scene.getBoundingClientRect();
  const heroBounds = hero.getBoundingClientRect();
  const density = heroBounds.width < 520 ? 0 : heroBounds.width < 960 ? 1 : 2;
  const copyBottom = density === 0 ? heroCopy.getBoundingClientRect().bottom : 0;
  sceneScale = bounds.width / width;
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
    projectionKey = undefined;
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
    ? Math.round(clamp(Number(flagStalk.dataset.y) - 17 + (bounds.top - copyBottom - 28) / sceneScale, 250, 610))
    : 0;
  fitStalks([9, 8, 9][density], Math.round(heightScale * 100) / 100, phoneHeight);
  fitSideStalks();
  fitAnts([5, 7, 10][density], previousLeft, previousWidth, sceneWidth);
  fitParticles([13, 18, 24][density], [6, 8, 12][density], sceneWidth);
  paintShadows();
}

function tick(now) {
  const pointer = pendingPointer;
  pendingPointer = undefined;
  if (pointer) followPointer(pointer);

  const elapsed = Math.min(now - (lastTime ?? now - 16), 40);
  const follow = 1 - Math.exp(-elapsed / 95);

  for (const axis of ['x', 'y', 'reveal']) {
    light[axis] += (target[axis] - light[axis]) * follow;

    if (Math.abs(target[axis] - light[axis]) < (axis === 'reveal' ? .006 : .15)) {
      light[axis] = target[axis];
    }
  }

  const paintElapsed = now - (lastPaint ?? now - 33);
  // Keep input and graph motion at refresh rate; the idle pixel drift needs fewer paints.
  if (pointer || cluster || paintElapsed >= 32) {
    paintShadows();
    advanceSwarm(now, Math.min(paintElapsed, 48));
    lastPaint = now;
  }

  const antElapsed = now - (lastAntPaint ?? now - 33);
  if (antElapsed >= 32) {
    advanceAnts(Math.min(antElapsed, 48));
    lastAntPaint = now;
  }

  lastTime = now;
  frame = requestAnimationFrame(tick);
}

function syncAnimation() {
  if (motion.matches || !sceneVisible || document.hidden) {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    lastTime = undefined;
    lastPaint = undefined;
    lastAntPaint = undefined;
    pendingPointer = undefined;
  } else {
    frame ??= requestAnimationFrame(tick);
  }
}

function aim(next) {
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
  if (y >= ground + 13) {
    if (event.pointerType !== 'touch') {
      const radius = clamp(20 / sceneScale, 18, 33);
      floorPointer = { x, y, radius };
      inspectFloorPointer();
    }
    lastPointer = undefined;
  } else {
    floorPointer = undefined;
    if (!motion.matches && (!lastPointer || Math.hypot(x - lastPointer.x, y - lastPointer.y) >= 5)) {
      inspectAnt(undefined);
      gather(x, y, now);
      lastPointer = { x, y };
    } else if (inspectionSource === 'pointer') {
      inspectAnt(undefined);
    }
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
  pendingPointer = undefined;
  lastPointer = undefined;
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
  inspectAnt(undefined);
  if (motion.matches) resetSwarm();
  else disperse(performance.now());
  leave();
});

gatherButton.addEventListener('click', (event) => {
  const { x, y } = event.detail === 0 ? { x: width / 2, y: 145 } : scenePoint(event);
  inspectAnt(undefined);
  if (y >= ground + 13) return;

  if (motion.matches) {
    showStill();
    return;
  }

  gather(x, y, performance.now());
  aim({ x, y, reveal: 1 });
});

ants.forEach((ant) => {
  ant.button.addEventListener('click', (event) => {
    if (event.pointerType === 'mouse' && event.detail !== 0) return;

    inspectAnt(ant === inspectedAnt && inspectionSource === 'control' ? undefined : ant, 'control');
  });
  ant.button.addEventListener('blur', () => {
    if (ant !== inspectedAnt || inspectionSource !== 'control') return;
    inspectAnt(undefined);
  });
});

motion.addEventListener('change', () => {
  resetSwarm();
  lastPointer = undefined;
  aim(rest);
  syncAnimation();
});

gatherButton.hidden = false;
for (const shape of sideStalkShapes) {
  placeJoints([...shape.querySelectorAll('[data-bamboo-joint]')], Number(shape.dataset.height), 4);
}
fitScene();
scene.querySelector('[data-side-stalk-fallback]').setAttribute('display', 'none');
const sceneObserver = new ResizeObserver(fitScene);
sceneObserver.observe(hero);
sceneObserver.observe(scene);
new IntersectionObserver(([entry]) => {
  sceneVisible = entry.isIntersecting;
  syncAnimation();
}).observe(hero);
document.addEventListener('visibilitychange', syncAnimation);
