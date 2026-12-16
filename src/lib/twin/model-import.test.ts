import {beforeEach, describe, expect, it, vi} from 'vitest';

import {TWIN_DEFAULT_LIMITS} from '@/lib/twin/limits';
import {
  defaultModelName,
  inspectGlb,
  MODEL_LIMITS,
  modelImportOf,
  sanitizeModelFileName,
  type GlbInspection,
} from '@/lib/twin/model-import';

const h = vi.hoisted(() => ({
  parseAsync: vi.fn(),
  setMeshoptDecoder: vi.fn(),
  boxIsEmpty: false,
  boxSize: {x: 12, y: 3, z: 8},
  boxMinY: 0,
}));

vi.mock('three', () => ({
  Box3: class {
    isEmpty() {
      return h.boxIsEmpty;
    }
    setFromObject() {
      return this;
    }
    getSize(target: {x: number; y: number; z: number}) {
      Object.assign(target, h.boxSize);
      return target;
    }
    get min() {
      return {y: h.boxMinY};
    }
  },
  Vector3: class {
    x = 0;
    y = 0;
    z = 0;
  },
}));

vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    parseAsync = h.parseAsync;
    setMeshoptDecoder = h.setMeshoptDecoder;
  },
}));

vi.mock('three/addons/libs/meshopt_decoder.module.js', () => ({
  MeshoptDecoder: {name: 'meshopt'},
}));

/** magic 'glTF' + version 2 + length, 이어서 JSON 청크 헤더와 본문. */
function glbFile(
  json: Record<string, unknown>,
  {name = 'hall.glb', size}: {name?: string; size?: number} = {}
): File {
  const body = new TextEncoder().encode(JSON.stringify(json));
  const buffer = new ArrayBuffer(20 + body.byteLength);
  const view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true);
  view.setUint32(8, buffer.byteLength, true);
  view.setUint32(12, body.byteLength, true);
  view.setUint32(16, 0x4e4f534a, true); // 'JSON'
  new Uint8Array(buffer).set(body, 20);

  const file = new File([buffer], name, {type: ''});
  if (size !== undefined) {
    Object.defineProperty(file, 'size', {value: size});
  }
  return file;
}

/** 삼각형 개수를 제어할 수 있는 가짜 씬. */
function sceneWith(triangleCount: number) {
  return {
    traverse(visit: (child: unknown) => void) {
      visit({
        isMesh: true,
        geometry: {index: {count: triangleCount * 3}, getAttribute: () => undefined},
      });
    },
  };
}

beforeEach(() => {
  h.parseAsync.mockReset();
  h.setMeshoptDecoder.mockReset();
  h.boxIsEmpty = false;
  h.boxSize = {x: 12, y: 3, z: 8};
  h.boxMinY = 0;

  h.parseAsync.mockResolvedValue({scene: sceneWith(100)});
});

describe('inspectGlb — 거부', () => {
  // .gltf 는 .bin 과 텍스처가 따로 오는 형식이라 파일 하나로 완결되지 않는다.
  it('.glb 가 아니면 거부한다', async () => {
    const result = await inspectGlb(glbFile({}, {name: 'hall.gltf'}));

    expect(result.ok).toBe(false);
    expect(result.reasons).toContain('notGlb');
  });

  it('200 MiB 를 넘으면 파일을 읽지도 않고 거부한다', async () => {
    expect(TWIN_DEFAULT_LIMITS.modelMaxBytes).toBe(200 * 1024 * 1024);
    const file = glbFile({}, {size: TWIN_DEFAULT_LIMITS.modelMaxBytes + 1});
    const result = await inspectGlb(file);

    expect(result.ok).toBe(false);
    expect(result.reasons).toContain('tooLarge');
    // 통째로 메모리에 올려 볼 이유가 없다.
    expect(h.parseAsync).not.toHaveBeenCalled();
  });

  it('한도를 주면 그 크기에서 거부하고, 한도까지는 받는다', async () => {
    const limits = {modelMaxBytes: 4096};

    const over = await inspectGlb(glbFile({}, {size: 4097}), limits);
    expect(over.reasons).toEqual(['tooLarge']);
    expect(h.parseAsync).not.toHaveBeenCalled();

    const within = await inspectGlb(glbFile({}, {size: 4096}), limits);
    expect(within.reasons).not.toContain('tooLarge');
  });

  it('한도를 올려 주면 200 MiB 를 넘는 파일도 크기로는 거부하지 않는다', async () => {
    const file = glbFile({}, {size: TWIN_DEFAULT_LIMITS.modelMaxBytes + 1});

    const result = await inspectGlb(file, {modelMaxBytes: 512 * 1024 * 1024});

    expect(result.reasons).not.toContain('tooLarge');
  });

  it('삼각형 수의 판정은 파일 크기의 한도와 무관하다', async () => {
    h.parseAsync.mockResolvedValue({scene: sceneWith(MODEL_LIMITS.maxTriangles + 1)});

    const result = await inspectGlb(glbFile({}), {modelMaxBytes: 1024 * 1024 * 1024});

    expect(result.reasons).toEqual(['tooManyTriangles']);
  });

  it('glTF 2 바이너리가 아니면 거부한다', async () => {
    const file = new File([new ArrayBuffer(64)], 'hall.glb');
    const result = await inspectGlb(file);

    expect(result.ok).toBe(false);
    expect(result.reasons).toContain('notBinaryGltf');
  });

  // 디코더 WASM 을 배포하지 않으므로 뷰어가 못 읽는다 — 올려 두면 "가져왔는데
  // 안 보이는 모델" 이 된다.
  it('Draco 가 필수면 거부한다', async () => {
    const result = await inspectGlb(
      glbFile({extensionsRequired: ['KHR_draco_mesh_compression']})
    );

    expect(result.ok).toBe(false);
    expect(result.reasons).toContain('draco');
  });

  it('KTX2 가 필수면 거부한다', async () => {
    const result = await inspectGlb(
      glbFile({extensionsRequired: ['KHR_texture_basisu']})
    );

    expect(result.ok).toBe(false);
    expect(result.reasons).toContain('ktx2');
  });

  // 폴백 버퍼가 함께 실려 있어 로더가 읽는다. 거부할 이유가 없다.
  it('Draco 가 used 에만 있으면 통과한다', async () => {
    const result = await inspectGlb(
      glbFile({extensionsUsed: ['KHR_draco_mesh_compression']})
    );

    expect(result.ok).toBe(true);
  });

  it('삼각형 상한을 넘으면 거부한다', async () => {
    h.parseAsync.mockResolvedValue({
      scene: sceneWith(MODEL_LIMITS.maxTriangles + 1),
    });

    const result = await inspectGlb(glbFile({}));

    expect(result.ok).toBe(false);
    expect(result.reasons).toContain('tooManyTriangles');
  });

  it('파싱이 실패하면 거부한다', async () => {
    h.parseAsync.mockRejectedValue(new Error('bad'));

    const result = await inspectGlb(glbFile({}));

    expect(result.ok).toBe(false);
    expect(result.reasons).toContain('parseFailed');
  });
});

describe('inspectGlb — 통과와 경고', () => {
  it('발자국과 삼각형 수를 잰다', async () => {
    const result = await inspectGlb(glbFile({}));

    expect(result.ok).toBe(true);
    expect(result.bbox).toEqual({w: 12, h: 3, d: 8, minY: 0});
    expect(result.triangles).toBe(100);
    expect(result.scene).toBeTruthy();
  });

  it('meshopt 압축이면 디코더를 붙인다', async () => {
    await inspectGlb(glbFile({extensionsUsed: ['EXT_meshopt_compression']}));

    expect(h.setMeshoptDecoder).toHaveBeenCalledTimes(1);
  });

  // 공장동 하나가 500 m 를 넘는 일은 드물다 — mm 로 저장된 파일일 가능성이 높다.
  it('치수가 수백 m 를 넘으면 단위를 의심한다', async () => {
    h.boxSize = {x: 12400, y: 3200, z: 8000};

    const result = await inspectGlb(glbFile({}));

    expect(result.ok).toBe(true);
    expect(result.warnings).toContain('unitSuspect');
  });

  it('삼각형이 많으면 경고하되 막지는 않는다', async () => {
    h.parseAsync.mockResolvedValue({
      scene: sceneWith(MODEL_LIMITS.warnTriangles + 1),
    });

    const result = await inspectGlb(glbFile({}));

    expect(result.ok).toBe(true);
    expect(result.warnings).toContain('heavy');
  });

  it('애니메이션이 있으면 무시된다고 알린다', async () => {
    const result = await inspectGlb(glbFile({animations: [{name: 'Take 01'}]}));

    expect(result.warnings).toContain('animationsIgnored');
  });
});

describe('sanitizeModelFileName', () => {
  it.each([
    // 경로 구분자를 먼저 밑줄로 바꾸고 남은 선행 점을 걷어낸다 — 결과에
    // `..` 도 `/` 도 남지 않아야 키 검증(워커·DB)을 통과한다.
    ['../secrets.glb', '_secrets.glb'],
    ['a/b/c.glb', 'a_b_c.glb'],
    ['.hidden.glb', 'hidden.glb'],
    ['', 'model.glb'],
    ['1층 평면.glb', '1층 평면.glb'],
  ])('%s → %s', (raw, expected) => {
    expect(sanitizeModelFileName(raw)).toBe(expected);
  });

  it('아주 긴 이름도 200자를 넘지 않는다', () => {
    const name = sanitizeModelFileName(`${'a'.repeat(400)}.glb`);

    expect(name.length).toBeLessThanOrEqual(200);
    expect(name.endsWith('.glb')).toBe(true);
  });
});

describe('defaultModelName', () => {
  it('확장자를 뗀다', () => {
    expect(defaultModelName('1층 평면.GLB')).toBe('1층 평면');
    expect(defaultModelName('.glb')).toBe('model');
  });
});

describe('modelImportOf', () => {
  const inspection: GlbInspection = {
    ok: true,
    reasons: [],
    warnings: [],
    bbox: {w: 12, h: 3, d: 8, minY: 0},
    triangles: 100,
    byteSize: 1024,
  };

  it('이름 · 삼각형 수 · 발자국을 싣는다', () => {
    const file = glbFile({}, {size: 1024});

    expect(modelImportOf(file, inspection, '  1층  ')).toEqual({
      file,
      name: '1층',
      triangleCount: 100,
      bbox: {w: 12, h: 3, d: 8, minY: 0},
    });
  });

  it('이름을 비우면 파일명을 쓴다', () => {
    expect(modelImportOf(glbFile({}), inspection).name).toBe('hall');
    expect(modelImportOf(glbFile({}), inspection, '   ').name).toBe('hall');
  });
});
