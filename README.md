# Point Cloud Studio

Turn an image into flowing 3D strands in a WebGL 2 browser. Images stay on your device.

## Getting started

Node.js 24+ → clone → start. No package install needed.

```sh
git clone https://github.com/RaybeenNaan/Image_dust_test.git
cd Image_dust_test
npm start
```

Open [localhost](http://127.0.0.1:8766/) → **Open image** → choose a preset → drag the line.

Optional → copy `.env.example` to `.env` → set `HOST` or `PORT` → restart.
Defaults → `127.0.0.1` and `8766`.

## Five updates

1. **Flow fixes** → rotate the line to 90° → use Position to move it sideways. Hover parts strands even at 3× speed.
2. **Motion** → adjust wind and speed. Local currents bend the strands while a drifting layer preserves the image.
3. **Performance** → Quality → Light, Standard or Fine. Auto samples at 280 or 420 pixels based on canvas width.
4. **Editing** → drag the line to move it → drag an endpoint to rotate → drag elsewhere to orbit. Pause to fine-tune values.
5. **Output** → Save project stores the image, depth map, camera and controls in JSON. Reopen to replay from the start. Export PNG or Record WebM → Stop & save. Exports omit the guide.

Depth → brightness by default → import a grayscale map or choose **Estimate depth**. The first estimate downloads Depth Anything V2 Small.

Quick fade → 30% of the image height past the line → fade over 100 ms. Both modes end within 10 screen pixels below the image.

## Code and tests

- `cloud.js` + `depth-worker.js` → sample colors and depth
- `simulation.js` → motion, collisions and recycling at 120 Hz
- `camera.js` + `dust.js` → project and position the guide
- `history.js` + `trails.js` + `renderer.js` → sort and draw WebGL ribbons
- `studio.js` + `project.js` → controls, export and project files

`npm test` → timing, hover, flow, projection, trail history and project validation.

## License

[MIT](LICENSE) for code. [IBM Plex Mono](fonts/ibm-plex-mono-LICENSE.txt) and [Instrument Serif](fonts/instrument-serif-LICENSE.txt) use SIL OFL 1.1.
