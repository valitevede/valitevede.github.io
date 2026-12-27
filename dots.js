/*
 * One swarm of dots for the whole page. Each [data-shape] element is a place on the page
 * where the swarm can settle; the one nearest the middle of the screen wins, and the dots
 * fly there and form its drawing. The pointer pushes them away, springs pull them back.
 * A place can name several drawings; the swarm then takes turns between them.
 *
 * Every shape is an ordinary canvas drawing that gets sampled: color becomes the color of
 * a dot, opacity becomes how many dots land there. Physics on the CPU, drawing in WebGL.
 */
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('dots');
const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
const slots = [...document.querySelectorAll('[data-shape]')];
const sections = [...document.querySelectorAll('[data-bg]')];
const COUNT = innerWidth < 760 ? 6000 : 16000;

// --- Drawings, in a 100 x 100 box -----------------------------------------------------

const CREAM = '#f6f1e7';
const YELLOW = '#ffe04a';
const PINK = '#ff9ccd';

const INK = '#7fb2ff';
const RED = '#ff5a45';
// The form and the app share these rows, so each line of handwriting becomes a list item.
const ROWS = [27, 40, 53, 66];

const draw = {
  paper(c) {
    c.translate(50, 50);
    c.rotate(-0.07);
    c.translate(-50, -50);
    c.beginPath();
    c.moveTo(14, 2);
    c.lineTo(73, 2);
    c.lineTo(86, 15);
    c.lineTo(86, 98);
    c.lineTo(14, 98);
    c.closePath();
    c.fillStyle = 'rgba(246,241,231,.13)';
    c.fill();
    c.strokeStyle = CREAM;
    c.lineWidth = 1.3;
    c.stroke();
    c.beginPath(); // the folded corner
    c.moveTo(73, 2);
    c.lineTo(73, 15);
    c.lineTo(86, 15);
    c.stroke();
    c.fillStyle = CREAM;
    c.fillRect(21, 10, 34, 5);
    ROWS.forEach((y, i) => {
      c.strokeStyle = CREAM;
      c.lineWidth = .7;
      c.strokeRect(21, y, 7, 7);
      c.beginPath();
      c.moveTo(33, y + 9);
      c.lineTo(79, y + 9);
      c.stroke();
      c.strokeStyle = INK; // handwriting
      c.lineWidth = 1.5;
      c.beginPath();
      const end = [70, 60, 74, 56][i];
      for (let x = 34; x <= end; x += .5) {
        c.lineTo(x, y + 4 + Math.sin(x * 1.25 + i) * 2.3 * (.6 + .4 * Math.sin(x * .43 + i * 2)));
      }
      c.stroke();
      if (i === 2) return;
      c.strokeStyle = RED;
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(21.5, y + 3);
      c.lineTo(24.5, y + 6.5);
      c.lineTo(31, y - 3);
      c.stroke();
    });
    c.strokeStyle = INK; // signature
    c.lineWidth = 1.5;
    c.beginPath();
    for (let t = 0; t <= 1; t += .01) {
      c.lineTo(50 + t * 27, 87 + Math.sin(t * 24) * 4 * (1 - t));
    }
    c.stroke();
  },

  phone(c) {
    c.translate(50, 50);
    c.rotate(0.05);
    c.translate(-50, -50);
    c.beginPath();
    c.roundRect(24, 1, 52, 98, 8);
    c.fillStyle = 'rgba(246,241,231,.07)';
    c.fill();
    c.strokeStyle = CREAM;
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = CREAM;
    c.fillRect(43, 5, 14, 2.2);
    c.fillRect(30, 13, 24, 5);
    ROWS.forEach((y, i) => {
      const color = ['#7ff0c0', YELLOW, PINK, INK][i];
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(30, y - 1, 9, 9, 2);
      c.fill();
      c.fillStyle = CREAM;
      c.fillRect(43, y, [21, 15, 24, 18][i], 2.6);
      c.fillStyle = 'rgba(246,241,231,.25)';
      c.fillRect(43, y + 5, 27, 2.6);
      c.fillStyle = color;
      c.fillRect(43, y + 5, [22, 14, 8, 18][i], 2.6);
    });
    c.fillStyle = YELLOW;
    c.beginPath();
    c.roundRect(30, 82, 40, 10, 3);
    c.fill();
  },

  receipt(c) {
    // A bill torn down the middle, half in each person's marker.
    const paper = () => {
      c.beginPath();
      c.moveTo(20, 2);
      c.lineTo(80, 2);
      c.lineTo(80, 94);
      for (let x = 80; x > 20; x -= 6) { c.lineTo(x - 3, 99); c.lineTo(x - 6, 94); }
      c.closePath();
    };
    for (const side of [-1, 1]) {
      c.save();
      c.translate(50 + side * 5, 50 - side * 2);
      c.rotate(side * 0.09);
      c.translate(-50, -50);
      c.beginPath();
      c.rect(side < 0 ? 0 : 50, -5, 50, 110);
      c.clip();
      paper();
      c.fillStyle = 'rgba(255,250,240,.2)';
      c.fill();
      c.strokeStyle = '#fffaf0';
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = '#fffaf0';
      c.fillRect(27, 10, 32, 4);
      const mine = side < 0 ? YELLOW : PINK;
      [[24, YELLOW], [37, mine], [50, PINK], [63, mine]].forEach(([y, color]) => {
        c.fillStyle = color;
        c.fillRect(24, y, 52, 8.5);
      });
      c.fillStyle = '#fffaf0';
      c.fillRect(27, 80, 16, 4);
      c.fillRect(58, 80, 15, 4);
      c.restore();
    }
  },

  bottles(c) {
    // Four bottles on a shelf, each with a different level left: a stock count.
    [[13, .8, '#f2a93b'], [38, .35, '#e4572e'], [63, .6, '#b9d86a'], [87, .14, '#f2a93b']].forEach(([x, level, color], i) => {
      const w = i % 2 ? 8.5 : 10;
      const top = i % 2 ? 12 : 4;
      const body = new Path2D();
      body.moveTo(x - 3, top);
      body.lineTo(x + 3, top);
      body.lineTo(x + 3, top + 20);
      body.bezierCurveTo(x + 3, top + 30, x + w, top + 28, x + w, top + 40);
      body.lineTo(x + w, 92);
      body.lineTo(x - w, 92);
      body.lineTo(x - w, top + 40);
      body.bezierCurveTo(x - w, top + 28, x - 3, top + 30, x - 3, top + 20);
      body.closePath();
      c.save();
      c.clip(body);
      c.fillStyle = color;
      const y = 92 - (92 - top - 26) * level;
      c.fillRect(0, y, 100, 100);
      c.restore();
      c.strokeStyle = CREAM;
      c.lineWidth = 1.1;
      c.stroke(body);
      c.fillStyle = CREAM;
      c.fillRect(x - 3.6, top - 3, 7.2, 3.4);
    });
    c.fillStyle = CREAM;
    c.fillRect(0, 94, 100, 2);
  },

  frame(c) {
    // A viewfinder.
    c.strokeStyle = CREAM;
    c.lineWidth = 4;
    for (const [x, y, dx, dy] of [[4, 14, 1, 1], [96, 14, -1, 1], [4, 86, 1, -1], [96, 86, -1, -1]]) {
      c.beginPath();
      c.moveTo(x + dx * 22, y);
      c.lineTo(x, y);
      c.lineTo(x, y + dy * 20);
      c.stroke();
    }
    c.fillStyle = CREAM;
    c.beginPath();
    c.moveTo(38, 31);
    c.lineTo(72, 50);
    c.lineTo(38, 69);
    c.closePath();
    c.fill();
    c.fillStyle = '#ff4b33';
    c.beginPath();
    c.arc(86, 24, 4.5, 0, 7);
    c.fill();
  },

  calendar(c) {
    // One free slot in a full month.
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.strokeRect(8, 14, 84, 80);
    c.fillStyle = '#fff';
    c.fillRect(8, 14, 84, 13);
    c.fillRect(26, 5, 4, 14);
    c.fillRect(70, 5, 4, 14);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        if (row > 0 && row < 3 && col > 1 && col < 4) continue;
        c.fillStyle = 'rgba(255,255,255,.4)';
        c.fillRect(15 + col * 14.6, 34 + row * 14.6, 10, 10);
      }
    }
    c.fillStyle = '#7ff0c0';
    c.fillRect(52.5, 48.6, 8, 24);
    c.fillRect(44.5, 56.6, 24, 8);
  },

  at(c) {
    glyphs(c, '@', '#17120f', 100, 100);
  },
};

/** Stretches text to fill the box exactly, so it looks right even if fontStretch is ignored. */
function glyphs(c, text, color, w, h) {
  c.font = '900 100px Archivo, Arial, sans-serif';
  if ('fontStretch' in c) c.fontStretch = 'expanded';
  const m = c.measureText(text);
  const tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  c.save();
  c.scale(w / tw, h / th);
  c.fillStyle = color;
  c.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  c.restore();
}

function tape(c, w, h) {
  // The Turing machine from GitHub: a tape and its head.
  const cells = [...'1011010'];
  const s = Math.min(w / cells.length, h * .74);
  const x0 = (w - s * cells.length) / 2;
  cells.forEach((d, i) => {
    c.strokeStyle = CREAM;
    c.lineWidth = s * .035;
    c.strokeRect(x0 + i * s, h - s, s, s * .96);
    c.save();
    c.translate(x0 + (i + (d === '1' ? .36 : .27)) * s, h - s * .77);
    glyphs(c, d, i === 3 ? YELLOW : CREAM, s * (d === '1' ? .26 : .46), s * .5);
    c.restore();
  });
  c.fillStyle = YELLOW;
  c.beginPath();
  c.moveTo(x0 + 3.2 * s, h - s * 1.34);
  c.lineTo(x0 + 3.8 * s, h - s * 1.34);
  c.lineTo(x0 + 3.5 * s, h - s * 1.06);
  c.fill();
}

// --- Sampling -------------------------------------------------------------------------

/** Turns a slot's drawing into COUNT points around the slot's center, in CSS pixels. */
function sample(slot, name) {
  const { width: w, height: h } = slot.getBoundingClientRect();
  const scale = Math.min(1, 700 / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const off = new OffscreenCanvas(cw, ch);
  const c = off.getContext('2d', { willReadFrequently: true });
  c.scale(scale, scale);
  if (name === 'tape') tape(c, w, h);
  else {
    const side = Math.min(w, h) * .96;
    c.translate((w - side) / 2, (h - side) / 2);
    c.scale(side / 100, side / 100);
    draw[name](c);
  }

  const px = c.getImageData(0, 0, cw, ch).data;
  const sum = new Float32Array(cw * ch);
  let total = 0;
  for (let i = 0; i < sum.length; i++) sum[i] = total += px[i * 4 + 3] / 255;

  // Dots grow with the gaps between them, so a huge word is as solid as a small icon.
  const gap = Math.sqrt(total / (scale * scale) / COUNT);
  const grow = Math.min(1.7, Math.max(.9, gap / 2.7));

  const depth = Math.min(w, h) * .16;
  const out = new Float32Array(COUNT * 6);
  for (let n = 0; n < COUNT; n++) {
    const pick = Math.random() * total;
    let lo = 0;
    let hi = sum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sum[mid] < pick) lo = mid + 1;
      else hi = mid;
    }
    const o = n * 6;
    out[o] = ((lo % cw) + Math.random()) / scale - w / 2;
    out[o + 1] = (Math.floor(lo / cw) + Math.random()) / scale - h / 2;
    out[o + 2] = (Math.random() - .5) * depth;
    out[o + 3] = px[lo * 4] / 255;
    out[o + 4] = px[lo * 4 + 1] / 255;
    out[o + 5] = px[lo * 4 + 2] / 255;
  }
  if (slot.dataset.shape.includes(' ')) {
    // Top to bottom in every drawing, so a dot keeps its height when the drawing changes.
    const rows = Array.from({ length: COUNT }, (_, n) => out.subarray(n * 6, n * 6 + 6));
    rows.sort((a, b) => a[1] - b[1]);
    return { points: Float32Array.from(rows.flatMap((r) => [...r])), grow };
  }
  return { points: out, grow };
}

// --- WebGL ----------------------------------------------------------------------------

function program() {
  const p = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, `attribute vec3 a; attribute vec3 b; uniform vec3 view; varying vec3 col;
      void main(){ gl_Position = vec4(a.x/view.x*2.-1., 1.-a.y/view.y*2., 0., 1.); gl_PointSize = a.z*view.z; col = b; }`],
    [gl.FRAGMENT_SHADER, `precision mediump float; varying vec3 col;
      void main(){ float d = length(gl_PointCoord-.5); float k = 1.-smoothstep(.38,.5,d); gl_FragColor = vec4(col*k, k); }`],
  ]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
  for (const [name, at] of [['a', 0], ['b', 12]]) {
    const loc = gl.getAttribLocation(p, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 24, at);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return gl.getUniformLocation(p, 'view');
}

// --- The swarm ------------------------------------------------------------------------

const pos = new Float32Array(COUNT * 2); // relative to the center of the current slot
const vel = new Float32Array(COUNT * 2);
const traits = new Float32Array(COUNT * 3); // stiffness, size, phase
const vertices = new Float32Array(COUNT * 6); // x, y, size, r, g, b
const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, burst: 0 };
const shapes = new Map();
let active = null;
let since = 0; // when the swarm reached the current place
let view;
let ratio = 1;

for (let i = 0; i < COUNT; i++) {
  traits[i * 3] = .010 + Math.random() * .022;
  traits[i * 3 + 1] = 1.3 + Math.random() ** 3 * 2.6;
  traits[i * 3 + 2] = Math.random() * 6.28;
}

const center = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height };
};

const TURN_MS = 4500;

function shapeOf(slot, time) {
  const names = slot.dataset.shape.split(' ');
  // Without motion there is nothing to take turns: show the last drawing, the result.
  // A frame's timestamp can be slightly older than `since`, hence the max.
  const turn = Math.floor(Math.max(0, time - since) / TURN_MS);
  const name = still ? names.at(-1) : names[turn % names.length];
  const key = slot.dataset.shape + name;
  if (!shapes.has(key)) shapes.set(key, sample(slot, name));
  return shapes.get(key);
}

function choose(time) {
  const mid = innerHeight / 2;
  let best = slots[0];
  let least = Infinity;
  for (const s of slots) {
    const d = Math.abs(center(s).y - mid);
    if (d < least) { least = d; best = s; }
  }
  if (best === active) return;
  if (active) {
    // Same place on screen, new origin: the dots must not jump when the slot changes.
    const a = center(active);
    const b = center(best);
    for (let i = 0; i < COUNT; i++) {
      pos[i * 2] += a.x - b.x;
      pos[i * 2 + 1] += a.y - b.y;
    }
  }
  active = best;
  since = time;
}

function paintPage() {
  const mid = innerHeight * .55;
  const s = sections.find((el) => el.getBoundingClientRect().bottom > mid) ?? sections.at(-1);
  if (document.body.dataset.at === s.dataset.bg) return;
  document.body.dataset.at = s.dataset.bg;
  document.documentElement.style.setProperty('--bg', s.dataset.bg);
  document.documentElement.style.setProperty('--fg', s.dataset.fg);
  document.querySelector('meta[name=theme-color]').content = s.dataset.bg;
}

function step(time, dt) {
  choose(time);
  const home = center(active);
  const { points: shape, grow } = shapeOf(active, time);
  const mx = pointer.x - home.x;
  const my = pointer.y - home.y;
  const seen = pointer.x > -9000;
  // The figure leans a little towards the pointer.
  const yaw = still ? 0 : Math.sin(time * .0005) * .12 + (seen ? (pointer.x / innerWidth - .5) * .35 : 0);
  const pitch = still ? 0 : Math.cos(time * .0004) * .06 + (seen ? (pointer.y / innerHeight - .5) * -.2 : 0);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
  const reach = Math.min(130, innerWidth * .16) + pointer.burst * 200;
  const push = 1.5 + pointer.burst * 16;
  const damp = Math.pow(.87, dt);

  for (let i = 0; i < COUNT; i++) {
    const s = i * 6, p = i * 2, t = i * 3;
    const x0 = shape[s], y0 = shape[s + 1], z0 = shape[s + 2];
    const x1 = x0 * cy + z0 * sy;
    const z1 = z0 * cy - x0 * sy;
    const y1 = y0 * cx - z1 * sx;
    const z2 = z1 * cx + y0 * sx;
    const zoom = 1400 / (1400 + z2);
    let tx = x1 * zoom, ty = y1 * zoom;
    const size = traits[t + 1] * zoom * zoom;

    if (still) {
      pos[p] = tx;
      pos[p + 1] = ty;
    } else {
      tx += Math.sin(time * .0011 + traits[t + 2]) * 1.6;
      ty += Math.cos(time * .0013 + traits[t + 2]) * 1.6;
      let ax = (tx - pos[p]) * traits[t];
      let ay = (ty - pos[p + 1]) * traits[t];
      const dx = pos[p] - mx, dy = pos[p + 1] - my;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < reach) {
        const f = (1 - d / reach) ** 2;
        ax += (dx / (d + .01)) * f * push * 2.4 + pointer.vx * f * .09;
        ay += (dy / (d + .01)) * f * push * 2.4 + pointer.vy * f * .09;
      }
      vel[p] = (vel[p] + ax * dt) * damp;
      vel[p + 1] = (vel[p + 1] + ay * dt) * damp;
      pos[p] += vel[p] * dt;
      pos[p + 1] += vel[p + 1] * dt;
    }

    vertices[s] = home.x + pos[p];
    vertices[s + 1] = home.y + pos[p + 1];
    const mix = still ? 1 : Math.min(1, .07 * dt);
    vertices[s + 2] += (size * grow - vertices[s + 2]) * mix;
    for (let k = 3; k < 6; k++) vertices[s + k] += (shape[s + k] - vertices[s + k]) * mix;
  }
  pointer.vx *= .8;
  pointer.vy *= .8;
  pointer.burst *= Math.pow(.8, dt);

  gl.uniform3f(view, innerWidth, innerHeight, ratio);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
  gl.drawArrays(gl.POINTS, 0, COUNT);
}

function resize() {
  ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * ratio;
  canvas.height = innerHeight * ratio;
  gl.viewport(0, 0, canvas.width, canvas.height);
}

function listen() {
  let width = innerWidth;
  addEventListener('resize', () => {
    resize();
    // Phones fire resize when the address bar hides; only a new width changes the drawings.
    if (innerWidth !== width) { width = innerWidth; shapes.clear(); }
    if (still) step(0, 1);
  });
  const move = (e) => {
    if (pointer.x > -9000) {
      pointer.vx = e.clientX - pointer.x;
      pointer.vy = e.clientY - pointer.y;
    }
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  };
  const leave = () => { pointer.x = pointer.y = -9999; };
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerdown', (e) => { move(e); pointer.burst = 1; }, { passive: true });
  addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); });
  addEventListener('pointercancel', leave);
  document.documentElement.addEventListener('pointerleave', leave);
}

paintPage();
addEventListener('scroll', paintPage, { passive: true });

if (gl) {
  await document.fonts.load('900 100px Archivo').catch(() => {});
  view = program();
  resize();
  listen();
  choose(performance.now());
  for (let i = 0; i < COUNT; i++) {
    // They arrive from everywhere.
    pos[i * 2] = (Math.random() - .5) * innerWidth * 1.4;
    pos[i * 2 + 1] = (Math.random() - .5) * innerHeight * 1.8;
    vertices.set([0, 0, 0, .96, .95, .9], i * 6);
  }
  if (still) {
    step(0, 1);
    addEventListener('scroll', () => step(0, 1), { passive: true });
  } else {
    let last = performance.now();
    const loop = (now) => {
      step(now, Math.min((now - last) / 16.67, 2.5));
      last = now;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
