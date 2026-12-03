const canvas = document.querySelector(".cursor-color");
const brush = canvas.getContext("2d");
const motion = window.matchMedia("(prefers-reduced-motion: no-preference) and (any-hover: hover)");
const tile = 11;
const radius = 73;
const lifetime = 640;
const glyphs = "0123456789ABCDEF+./:";
const palettes = {
  light: ["#bd6449", "#bb8548", "#8e6396", "#4b8397"],
  dark: ["#ee9677", "#ddaa69", "#b991c8", "#7eb9ca"],
};
let width, height;
let pointer;
let stamps = [];
let frame = 0;

function resizeBrush() {
  width = window.innerWidth;
  height = window.innerHeight;
  const density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  brush.setTransform(density, 0, 0, density, 0, 0);
  brush.font = "9px monospace";
  brush.textAlign = "center";
  brush.textBaseline = "middle";
}

function scheduleBrush() {
  if (!frame) frame = requestAnimationFrame(drawBrush);
}

function followPointer(event) {
  if (!brush || !motion.matches || event.pointerType === "touch") return;
  if (!width) resizeBrush();

  const x = event.clientX;
  const y = event.clientY;
  const now = performance.now();
  if (pointer) {
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    const distance = Math.hypot(dx, dy);
    const steps = distance < 320 ? Math.ceil(distance / 15) : 1;
    for (let i = 0; i < steps; i++) {
      stamps.push({ x: pointer.x + dx * i / steps, y: pointer.y + dy * i / steps, time: now });
    }
  }

  pointer = { x, y };
  stamps = stamps.slice(-36);
  scheduleBrush();
}

function dab(cells, x, y, strength) {
  const centerColumn = Math.floor(x / tile);
  const centerRow = Math.floor(y / tile);
  const reach = Math.ceil(radius / tile);

  for (let row = centerRow - reach; row <= centerRow + reach; row++) {
    for (let column = centerColumn - reach; column <= centerColumn + reach; column++) {
      const dx = (column + .5) * tile - x;
      const dy = (row + .5) * tile - y;
      const seed = ((Math.imul(column, 73856093) ^ Math.imul(row, 19349663)) >>> 0);
      const distance = Math.hypot(dx + dy * .26, dy * 1.22);
      const falloff = Math.max(0, 1 - distance / (radius + seed % 23 - 11));
      const coverage = strength * falloff ** 1.5;
      if (coverage < .045 + (seed % 17) / 120) continue;

      const key = column + ":" + row;
      if ((cells.get(key)?.coverage ?? 0) < coverage) {
        cells.set(key, { column, row, coverage, seed });
      }
    }
  }
}

function drawBrush(now) {
  frame = 0;
  brush.clearRect(0, 0, width, height);
  stamps = stamps.filter(stamp => now - stamp.time < lifetime);
  const cells = new Map();
  for (const stamp of stamps) {
    dab(cells, stamp.x, stamp.y, .7 * Math.max(0, 1 - (now - stamp.time) / lifetime));
  }
  if (pointer) dab(cells, pointer.x, pointer.y, 1);

  const palette = palettes[document.documentElement.dataset.theme] || palettes.light;
  const phase = Math.floor(now / 135);

  for (const { column, row, coverage, seed } of cells.values()) {
    const x = column * tile;
    const y = row * tile;
    brush.fillStyle = palette[Math.floor(seed / 17) % palette.length];
    brush.globalAlpha = coverage * (.16 + (seed % 9) * .026);
    brush.fillRect(x, y, tile - 1, tile - 1);

    if (seed % 5 > 1) {
      brush.globalAlpha = coverage * .84;
      const character = (seed + Math.floor((phase + seed % 4) / (2 + seed % 3))) % glyphs.length;
      brush.fillText(glyphs[character], x + tile / 2, y + tile / 2);
    }
  }

  if (pointer || stamps.length) scheduleBrush();
}

function releaseBrush() {
  if (pointer) stamps.push({ ...pointer, time: performance.now() });
  pointer = undefined;
}

window.addEventListener("pointermove", followPointer, { passive: true });
document.documentElement.addEventListener("pointerleave", releaseBrush);
window.addEventListener("blur", releaseBrush);
window.addEventListener("resize", () => {
  if (width) resizeBrush();
});
motion.addEventListener("change", () => {
  pointer = undefined;
  stamps = [];
  cancelAnimationFrame(frame);
  frame = 0;
  if (width) brush.clearRect(0, 0, width, height);
});
