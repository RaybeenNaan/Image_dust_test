import { imageLine } from './camera.js';
import { createLineGuide } from './dust.js';
import { sampleArtwork, sampleImage } from './cloud.js';
import { createRenderer } from './renderer.js';

const get = id => document.getElementById(id);
const canvas = get('view');
const emitter = createLineGuide(get('dust'));
const lineEnabled = get('line');
const lineHeight = get('line-height');
const lineAngle = get('line-angle');
const fallSpeed = get('fall-speed');
const windDirection = get('wind-direction');
let imageWidth, imageHeight;
function syncLine() {
  if (!lineEnabled.checked) {
    emitter.clear();
    return;
  }
  const angle = Number(lineAngle.value) * Math.PI / 180;
  emitter.line = imageLine(imageWidth, imageHeight, angle, Number(lineHeight.value) / 100);
}

for (const control of [lineEnabled, lineHeight, lineAngle]) {
  control.addEventListener('input', syncLine);
}

const status = get('status');
const camera = { yaw: 0, pitch: 0, zoom: 2.45 };
let source = sampleArtwork();
let request = 0;
let frame;
let spinning = false;
let paused = false, playTime = 0;
let depthMap;
function resolution() {
  return Number(get('quality').value) || (canvas.clientWidth < 600 ? 280 : 420);
}
const hover = { x: 0, y: 0, active: false };
let lastFrame;
const exportButton = get('export');
let drag;
let renderer;
let worker;
let pendingDepth;
const estimate = get('estimate');

function cancelDepth() {
  if (!pendingDepth) return;
  clearTimeout(pendingDepth.timeout);
  pendingDepth = undefined;
  worker?.terminate();
  worker = undefined;
  estimate.disabled = false;
}

function finishDepth(message) {
  clearTimeout(pendingDepth?.timeout);
  pendingDepth = undefined;
  estimate.disabled = false;
  status.textContent = message;
}

function failDepth() {
  cancelDepth();
  status.textContent = 'Automatic depth unavailable. You can retry or import a depth map.';
}

estimate.onclick = () => {
  if (!renderer || pendingDepth) return;
  const id = ++request;
  const image = source;
  estimate.disabled = true;
  status.textContent = 'Estimating depth. The first run downloads the model.';
  pendingDepth = { id, timeout: setTimeout(failDepth, 120000) };
  try {
    worker ??= new Worker('./depth-worker.js', { type: 'module' });
    worker.onerror = failDepth;
    worker.onmessage = ({ data }) => {
      if (data.id !== request || data.id !== pendingDepth?.id) return;
      if (data.error) {
        console.warn(data.error);
        failDepth();
        return;
      }
      try {
        const map = document.createElement('canvas');
        map.width = data.width;
        map.height = data.height;
        map.getContext('2d').putImageData(new ImageData(data.rgba, data.width, data.height), 0, 0);
        loadImage(image, map);
        finishDepth('Depth source: Depth Anything V2');
      } catch {
        failDepth();
      }
    };
    // Serialize the same decoded orientation used by the preview.
    const input = document.createElement('canvas');
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    const scale = Math.min(1, 750 / Math.max(width, height));
    input.width = Math.max(1, Math.round(width * scale));
    input.height = Math.max(1, Math.round(height * scale));
    input.getContext('2d').drawImage(image, 0, 0, input.width, input.height);
    worker.postMessage({ id, input: input.toDataURL('image/png') });
  } catch {
    failDepth();
  }
};

function draw(time) {
  const depth = Number(get('depth').value) / 55;
  renderer.draw({
    ...camera,
    rate: Number(get('rate').value),
    hover,
    emitter,
    showGuide: get('guide').checked,
    quickFade: get('quick-fade').checked,
    fallSpeed: Number(fallSpeed.value),
    windAngle: Number(windDirection.value) * Math.PI / 180,
    depth,
    scatter: Number(get('scatter').value) / 45,
    size: Number(get('size').value),
  }, time / 1000);
  exportButton.disabled = false;
}

function redraw() {
  if (!renderer || frame !== undefined || document.hidden) return;
  frame = requestAnimationFrame(time => {
    frame = undefined;
    if (!renderer) return;
    const active = hover.active || drag || spinning || lineEnabled.checked;
    const fps = !active ? 30 : 60;
    const interval = lastFrame === undefined ? Infinity : time - lastFrame;
    if (!paused && interval < 1000 / fps - 1) {
      redraw();
      return;
    }
    const dt = lastFrame === undefined ? 0 : Math.min(1000 / 15, interval);
    lastFrame = time;
    if (!paused) {
      const elapsed = dt * Number(get('rate').value);
      playTime += elapsed;
      if (spinning && !drag) camera.yaw += elapsed * .0006;
    }
    draw(playTime);
    if (!paused) redraw();
  });
}

document.addEventListener('visibilitychange', () => {
  if (frame !== undefined) cancelAnimationFrame(frame);
  frame = undefined;
  lastFrame = undefined;
  renderer?.suspend();
  if (!document.hidden) redraw();
});

get('spin').onclick = () => {
  spinning = !spinning;
  lastFrame = undefined;
  get('spin').setAttribute('aria-pressed', String(spinning));
  get('spin').textContent = spinning ? 'Stop orbit' : 'Auto orbit';
  redraw();
};

exportButton.onclick = () => {
  if (!renderer) return;
  renderer.present();
  const image = document.createElement('canvas');
  image.width = canvas.width;
  image.height = canvas.height;
  const context = image.getContext('2d');
  context.drawImage(canvas, 0, 0);
  context.drawImage(get('dust'), 0, 0);
  image.toBlob(blob => {
    if (!blob) {
      status.textContent = 'Could not export the preview.';
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'point-cloud.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
};

let currentCloud;
function loadImage(image, map) {
  updateCloud(sampleImage(image, map, resolution()), image);
  source = image;
  depthMap = map;
}
get('quality').onchange = () => loadImage(source, depthMap);
get('restart').onclick = () => { playTime = 0; updateCloud(currentCloud); };
get('play').onclick = () => {
  paused = !paused;
  hover.active = false;
  lastFrame = undefined;
  get('play').textContent = paused ? 'Play' : 'Pause';
  redraw();
};
get('panel').onclick = () => {
  const panel = get('settings');
  const stacked = matchMedia('(max-width:800px), (max-height:600px)').matches;
  if (stacked) {
    panel.hidden = false;
    panel.scrollIntoView({behavior:'smooth'});
    return;
  }
  panel.hidden = !panel.hidden;
  document.querySelector('main').classList.toggle('wide', panel.hidden);
  get('panel').setAttribute('aria-expanded', String(!panel.hidden));
  redraw();
};
get('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { status.textContent = 'Fullscreen unavailable in this browser.'; }
};
document.onfullscreenchange = () => {
  get('fullscreen').textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
};
new ResizeObserver(redraw).observe(canvas);
for (const slider of document.querySelectorAll('input[type=range]')) {
  const number = document.createElement('input');
  number.type = 'number';
  for (const key of ['min','max','step','value']) number[key] = slider[key];
  const label = slider.parentElement.firstChild.textContent.trim();
  slider.setAttribute('aria-label', label);
  number.setAttribute('aria-label', label + ' value');
  slider.after(number);
  const units = { 'line-angle': '°', 'wind-direction': '°', 'fall-speed': '×', 'line-height': '%' };
  if (units[slider.id]) number.after(units[slider.id]);
  number.onchange = () => {
    if (number.value) slider.value = number.value;
    slider.dispatchEvent(new Event('input', {bubbles:true}));
  };
  slider.addEventListener('input', () => { number.value = slider.value; });
}
function updateCloud(points, image = source) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const extent = Math.max(width, height);
  imageWidth = 2 * width / extent;
  imageHeight = 2 * height / extent;
  const count = renderer.setPoints({ points, imageWidth, imageHeight });
  syncLine();
  currentCloud = points;
  exportButton.disabled = true;
  get('count').textContent = count.toLocaleString() + ' STRANDS';
  redraw();
}

async function decode(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

for (const id of ['image', 'map']) {
  get(id).addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || !renderer) return;
    cancelDepth();
    const current = ++request;
    estimate.disabled = true;
    try {
      const image = await decode(file);
      if (current !== request) return;
      if (id === 'image') {
        loadImage(image);
        get('source').textContent = file.name;
        status.textContent = 'Depth source: image brightness';
      } else {
        loadImage(source, image);
        status.textContent = 'Depth source: ' + file.name + ' (white is nearer)';
      }
    } catch {
      if (current === request) status.textContent = 'Could not read ' + file.name + '. Try a PNG or JPEG.';
    } finally {
      if (current === request) estimate.disabled = false;
    }
  });
}

for (const id of ['depth', 'scatter', 'size']) get(id).addEventListener('input', redraw);
get('reset').addEventListener('click', () => {
  Object.assign(camera, { yaw: 0, pitch: 0, zoom: 2.45 });
  redraw();
});

function orbit(x, y) {
  camera.yaw += x;
  camera.pitch = Math.max(-1.5, Math.min(1.5, camera.pitch + y));
  redraw();
}

canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  hover.active = false;
  redraw();
  canvas.setPointerCapture(event.pointerId);
  const mode = renderer?.hit(event.offsetX,event.offsetY);
  const anchor = renderer?.imagePoint(event.offsetX,event.offsetY);
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, mode, anchor, line: emitter.line };
});
canvas.addEventListener('pointermove', event => {
  if (!drag && event.pointerType === 'mouse' && event.buttons === 0) {
    const hit = renderer?.hit(event.offsetX,event.offsetY);
    canvas.style.cursor = hit ? (hit === 'move' ? 'move' : 'crosshair') : 'grab';
    const bounds = canvas.getBoundingClientRect();
    hover.x = 2 * (event.clientX - bounds.left) / bounds.width - 1;
    hover.y = 1 - 2 * (event.clientY - bounds.top) / bounds.height;
    hover.active = !paused && !hit;
    redraw();
    return;
  }
  if (event.pointerId !== drag?.id) return;
  if (drag.mode && drag.anchor) {
    const point = renderer?.imagePoint(event.offsetX,event.offsetY);
    if (!point) return;
    const {sine, cosine, offset} = drag.line;
    if (drag.mode === 'move') {
      const delta = sine*(point.x-drag.anchor.x) + cosine*(point.y-drag.anchor.y);
      const span = Math.abs(sine)*imageWidth + Math.abs(cosine)*imageHeight;
      lineHeight.value = 100 * (.5 - (offset+delta)/span);
      lineHeight.dispatchEvent(new Event('input',{bubbles:true}));
    } else {
      const sign = drag.mode === 'start' ? -1 : 1;
      const angle = Math.atan2(sign*(offset*cosine-point.y), sign*(point.x-offset*sine));
      lineAngle.value = 180*angle/Math.PI;
      lineAngle.dispatchEvent(new Event('input',{bubbles:true}));
    }
    return;
  }
  orbit((event.clientX - drag.x) * .008, (event.clientY - drag.y) * .008);
  drag.x = event.clientX;
  drag.y = event.clientY;
});
canvas.addEventListener('pointerleave', () => {
  hover.active = false;
  redraw();
});
canvas.addEventListener('lostpointercapture', event => {
  if (event.pointerId === drag?.id) {
    drag = undefined;
  }
});
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  camera.zoom = Math.max(1.2, Math.min(6, camera.zoom * Math.exp(event.deltaY * .001)));
  redraw();
}, { passive: false });
canvas.addEventListener('keydown', event => {
  const delta = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[event.key];
  if (!delta) return;
  event.preventDefault();
  orbit(...delta);
});
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  cancelDepth();
  ++request;
  estimate.disabled = true;
  lastFrame = undefined;
  status.textContent = 'Graphics paused. Waiting for the browser to restore the preview.';
  renderer = undefined;
  exportButton.disabled = true;
});

function startPreview() {
  try {
    renderer = createRenderer(canvas);
    updateCloud(currentCloud ?? sampleImage(source, depthMap, resolution()));
    estimate.disabled = false;
  } catch (error) {
    console.error(error);
    status.textContent = error.message;
    renderer = undefined;
    exportButton.disabled = estimate.disabled = true;
  }
}

canvas.addEventListener('webglcontextrestored', () => {
  status.textContent = 'Graphics restored.';
  startPreview();
});
startPreview();

document.addEventListener('input', redraw);
document.addEventListener('change', redraw);
