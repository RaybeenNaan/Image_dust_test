import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeProject } from '../project.js';

const sample = {
  version: 1,
  camera: { yaw: 0, pitch: 0, zoom: 2.45 },
  settings: { depth: '55' },
  image: 'https://example.invalid/image.png',
};

test('unsupported projects fail before any image decoding', async () => {
  for (const change of [{ version: 2 }, { settings: [] }, { camera: null }]) {
    await assert.rejects(decodeProject(JSON.stringify({ ...sample, ...change })), /format/);
  }
});

test('camera values must match the editor limits', async () => {
  for (const change of [{ pitch: -2 }, { zoom: 7 }, { yaw: '0' }]) {
    const camera = { ...sample.camera, ...change };
    await assert.rejects(decodeProject(JSON.stringify({ ...sample, camera })), /camera/);
  }
});

test('project images must be embedded PNGs', async () => {
  await assert.rejects(decodeProject(JSON.stringify(sample)), /embedded PNG/);
});
