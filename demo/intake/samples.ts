import type {DemoSampleSet} from '~/intake/demo-samples';

/** 이 데모의 견본(`public/samples/`). 씬 · 도면은 `scripts/twin-samples.mjs` 가 만들었다. */
export const DEMO_SAMPLES: readonly DemoSampleSet[] = [
  {
    id: 'line',
    name: 'Small production line',
    files: ['line/line.twin.json'],
    bytes: 11_364,
    thumb: 'line/thumb.png',
    license: 'CC0 1.0',
    source: 'https://github.com/cvprun/cvp-twin/blob/main/public/samples/LICENSES.md',
  },
  {
    id: 'floorplan',
    name: 'From a floor plan',
    files: ['floorplan/floorplan.twin.json'],
    extras: ['floorplan/floorplan.dxf'],
    bytes: 8_670,
    thumb: 'floorplan/thumb.png',
    license: 'CC0 1.0',
    source: 'https://github.com/cvprun/cvp-twin/blob/main/public/samples/LICENSES.md',
  },
  {
    id: 'models',
    name: 'glTF Sample Assets',
    files: ['models/models.twin.json', 'models/BoxAnimated.glb', 'models/Fox.glb'],
    bytes: 177_768,
    thumb: 'models/thumb.png',
    license: 'CC BY 4.0 · CC0 1.0',
    source: 'https://github.com/KhronosGroup/glTF-Sample-Assets',
  },
];
