function serializeImage(image) {
  if (!image) return null;
  if (image instanceof HTMLCanvasElement) return image.toDataURL();
  const surface = document.createElement('canvas');
  surface.width = image.naturalWidth;
  surface.height = image.naturalHeight;
  surface.getContext('2d').drawImage(image, 0, 0);
  return surface.toDataURL();
}

async function projectImage(data) {
  if (typeof data !== 'string' || !data.startsWith('data:image/png;base64,')) {
    throw new Error('Expected an embedded PNG.');
  }
  const image = new Image();
  image.src = data;
  await image.decode();
  return image;
}

export function encodeProject(settings, camera, name, source, depthMap) {
  const image = serializeImage(source);
  const map = serializeImage(depthMap);
  if (!image?.startsWith('data:image/png;base64,') || (depthMap && !map?.startsWith('data:image/png;base64,'))) {
    throw new Error('Could not encode project images.');
  }
  return JSON.stringify({ version: 1, settings, camera, name, image, map });
}

export async function decodeProject(text) {
  const project = JSON.parse(text);
  if (project?.version !== 1 || !project.camera || !project.settings ||
      typeof project.settings !== 'object' || Array.isArray(project.settings)) {
    throw new Error('Invalid project format.');
  }
  const { yaw, pitch, zoom } = project.camera;
  if (![yaw, pitch, zoom].every(Number.isFinite) || zoom < 1.2 || zoom > 6 || Math.abs(pitch) > 1.5) {
    throw new Error('Invalid camera.');
  }
  const image = await projectImage(project.image);
  const map = project.map ? await projectImage(project.map) : null;
  return { settings: project.settings, camera: { yaw, pitch, zoom }, name: project.name, image, map };
}
