import { createCameraFrame, imagePoint, projectGuidePoint, updateCamera } from './camera.js';
import { createClock, ParticleField } from './simulation.js';
import { createTrails } from './trails.js';

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
  if (!gl) throw new Error('This preview requires a browser with WebGL 2 enabled.');
  const trails = createTrails(gl);
  const clock = createClock();
  const frame = createCameraFrame();
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(.047, .051, .067, 1);
  let field, last, guide, ratio = 1;

  function present() {
    if (!last) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    trails.draw(field, frame, last.size, ratio);
    const line = last.emitter.line;
    guide = null;
    if (line && last.showGuide) {
      const x = line.halfLength * line.cosine, y = line.halfLength * line.sine;
      const cx = line.offset * line.sine, cy = line.offset * line.cosine;
      guide = [projectGuidePoint(frame, cx - x, cy + y), projectGuidePoint(frame, cx + x, cy - y)];
    }
    last.emitter.draw(canvas.width, canvas.height, ratio, guide);
  }

  return {
    setPoints(cloud) {
      field = new ParticleField(cloud);
      trails.reset(field);
      last = undefined;
      clock.suspend();
      return field.count;
    },
    suspend() { clock.suspend(); },
    capture(context, transparent) {
      if (!last) return;
      const width = canvas.width, height = canvas.height;
      const output = context.canvas;
      try {
        if (width !== output.width) canvas.width = output.width;
        if (height !== output.height) canvas.height = output.height;
        gl.viewport(0, 0, canvas.width, canvas.height);
        if (transparent) gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        trails.draw(field, frame, last.size, canvas.width / frame.width);
        context.clearRect(0,0,output.width,output.height);
        context.drawImage(canvas,0,0);
      } finally {
        gl.clearColor(.047, .051, .067, 1);
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        present();
      }
    },
    imagePoint(x,y) { return imagePoint(frame, x, y); },
    hit(x,y) {
      if (!guide) return;
      const [a,b] = guide;
      const dx = (b.x-a.x)*frame.width, dy = (b.y-a.y)*frame.height;
      const px = x-a.x*frame.width, py = y-a.y*frame.height;
      if (Math.hypot(px,py) < 13) return 'start';
      if (Math.hypot(px-dx,py-dy) < 13) return 'end';
      const t = (px*dx+py*dy)/(dx*dx+dy*dy);
      if (t >= 0 && t <= 1 && Math.hypot(px-t*dx,py-t*dy) < 9) return 'move';
    },
    draw(options, now) {
      ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
      const w = Math.round(width * ratio), h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      updateCamera(frame, options, width, height);
      const line = options.emitter.line;
      if (last?.depth !== options.depth || last?.scatter !== options.scatter || (field.line && !line)) {
        trails.history.clear();
      }
      field.setLine(line, options.scatter);
      if (!trails.history.size) {
        field.pose(options, frame);
        trails.capture(field);
      }
      const steps = clock.steps(now, options.rate);
      for (let s = 0; s < steps; s++) {
        field.advance(options, frame);
        const due = trails.history.due(field.tick);
        if (due || s === steps - 1) {
          // While repelling, the spring integrator already sampled this tick.
          if (!field.hoverSettling) field.pose(options, frame);
          if (due) trails.capture(field);
        }
      }
      last = options;
      present();
    },
  };
}
