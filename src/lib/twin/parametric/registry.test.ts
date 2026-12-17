import {describe, expect, it, vi} from 'vitest';

import {
  PARAMETRIC_BUILDERS,
  buildParametric,
  defaultParams,
  getParametricBuilder,
  resolveParams,
} from '@/lib/twin/parametric';
import {MeshBuilder, meshBounds} from '@/lib/twin/parametric/mesh';
import type {
  MeshData,
  ParamValues,
  ParametricBuilder,
} from '@/lib/twin/parametric/types';

const CATEGORIES = new Set([
  'machine',
  'robot',
  'conveyor',
  'storage',
  'vehicle',
  'infrastructure',
  'sensor',
  'prop',
  'person',
  'environment',
]);

const MATERIALS = new Set([
  'frame',
  'belt',
  'metal',
  'accent',
  'floor',
  'warning',
  'glass',
  'rubber',
  'skin',
  'cloth',
  'screen',
  'lamp',
  'foliage',
  'paint',
  'steel',
  'chrome',
  'housing',
  'safety',
  'signal',
  'wood',
  'concrete',
  'led',
]);

/** 파라미터 정의의 극단값 조합. 상한·하한에서 지오메트리에 이상이 생기는지 본다. */
function extremeParams(builderIndex: number, side: 'min' | 'max'): ParamValues {
  const builder = PARAMETRIC_BUILDERS[builderIndex];
  const out: ParamValues = {};
  for (const [key, def] of Object.entries(builder.params)) {
    switch (def.kind) {
      case 'number':
      case 'integer':
        out[key] = side === 'min' ? def.min : def.max;
        break;
      case 'boolean':
        out[key] = side === 'max';
        break;
      case 'enum':
        out[key] =
          side === 'min' ? def.options[0] : def.options[def.options.length - 1];
        break;
    }
  }
  return out;
}

/** 순찰은 뷰어가 노드를 옮긴다(`animation.ts`). 메시는 그대로다. */
const PATROL_BUILDERS = [
  'agv-cart',
  'forklift',
  'box-truck',
  'gantry-crane',
  'worker',
  'supervisor',
  'technician',
  'visitor',
];

/**
 * 메시에 닿지 않는 것이 맞는 매개변수(`빌더.매개변수` → 까닭). 아래 건이 이 항목이 정말 닿지 않는지도 본다 —
 * 닿게 되면 목록에서 빼라고 실패한다.
 */
const PARAMS_WITHOUT_GEOMETRY: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    PATROL_BUILDERS.flatMap(id => [
      [`${id}.patrol`, '순찰은 뷰어가 노드를 옮긴다'],
      [`${id}.patrolDistance`, '순찰은 뷰어가 노드를 옮긴다'],
    ])
  ),
  'scene-camera.fov': '프러스텀 선은 캔버스가 그리고, View 메뉴가 뷰어 카메라에 옮긴다',
  'scene-camera.aspect':
    '프러스텀 선은 캔버스가 그리고, View 메뉴가 뷰어 카메라에 옮긴다',
  'scene-camera.range': '프러스텀 선은 캔버스가 그린다',
  'cobot-kinematic.model': '프리셋이 하나뿐이다. 프리셋이 늘면 이 줄을 뺀다',
};

/**
 * 다른 매개변수가 어떤 값일 때만 메시에 닿는 매개변수(`빌더.매개변수` → 그 값). 기본값으로는 닿지 않으므로 이 값을
 * 더해 본다.
 */
const PARAM_CONTEXT: Readonly<Record<string, ParamValues>> = {
  'interior-wall.openingOffset': {opening: 'door'},
  'interior-wall.openingWidth': {opening: 'door'},
  'interior-wall.openingHeight': {opening: 'door'},
  'interior-wall.sillHeight': {opening: 'window'},
  'display-panel.hangerLength': {mount: 'ceiling'},
};

/** 메시가 그리는 모든 것(정점 · 재질 구간 · 화면 · 기준점 · 환경)의 지문. 법선은 정점을 따른다. */
function meshPrint(mesh: MeshData): string {
  return JSON.stringify({
    positions: Array.from(mesh.positions, value => Math.round(value * 1e4)),
    groups: mesh.groups,
    anchors: mesh.anchors ?? null,
    screens: mesh.screens ?? null,
    environment: mesh.environment ?? null,
  });
}

/**
 * 매개변수 하나가 받을 수 있는 대표 값. 수치는 최소 · 기본 · 최대와 삼분점이다 — 한 바퀴를 도는 회전(0~360°,
 * ±180°)은 양 끝이 같은 자세이고 기본값이 한 끝과 같기도 하다.
 */
function sampleValues(def: ParametricBuilder['params'][string]): ParamValues[string][] {
  switch (def.kind) {
    case 'number':
    case 'integer':
      return [def.min, def.default, def.max, def.min + (def.max - def.min) / 3];
    case 'boolean':
      return [false, true];
    case 'enum':
      return [...def.options];
  }
}

/**
 * 극단의 정점 예산. 기본값의 예산(15,000)은 카탈로그와 보통의 씬을 위한 것이고, 모두 최대인 랙 · 배관대는 부품이
 * 그만큼 많아 넘는다(가장 큰 것은 pallet-rack 의 47,988). 이 예산은 반복 수가 폭주하는 결함을 잡는다.
 */
const EXTREME_VERTEX_BUDGET = 60_000;

/** 짝수 번째 매개변수는 한쪽 끝, 홀수 번째는 다른 끝. 극단이 섞인 조합에서 부품이 겹치거나 뒤집히는지 본다. */
function mixedExtremes(builder: ParametricBuilder, flip: boolean): ParamValues {
  const out: ParamValues = {};
  Object.entries(builder.params).forEach(([key, def], position) => {
    const low = (position % 2 === 0) !== flip;
    switch (def.kind) {
      case 'number':
      case 'integer':
        out[key] = low ? def.min : def.max;
        break;
      case 'boolean':
        out[key] = !low;
        break;
      case 'enum':
        out[key] = low ? def.options[0] : def.options[def.options.length - 1];
        break;
    }
  });
  return out;
}

function isFiniteArray(values: Float32Array): boolean {
  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i])) {
      return false;
    }
  }
  return true;
}

function normalsAreUnit(normals: Float32Array): boolean {
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (Math.abs(length - 1) > 1e-3) {
      return false;
    }
  }
  return true;
}

function groupsCoverEverything(mesh: MeshData): boolean {
  let cursor = 0;
  for (const group of mesh.groups) {
    if (group.start !== cursor) {
      return false;
    }
    cursor += group.count;
  }
  return cursor === mesh.positions.length / 3;
}

/** 보통 객체가 물려받는 키. 저장된 글자로 표를 찾을 때 이것이 자기 항목으로 잡히면 안 된다. */
const PROTOTYPE_KEYS = [
  'toString',
  'constructor',
  '__proto__',
  'valueOf',
  'hasOwnProperty',
];

describe('파라메트릭 레지스트리', () => {
  it('빌더 id 가 중복되지 않는다', () => {
    const ids = PARAMETRIC_BUILDERS.map(builder => builder.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // id 는 씬 문서가 노드를 가리키는 이름이자 카탈로그의 slug 다. slug CHECK 를
  // 어기면 시드가 통째로 거절당한다.
  it('빌더 id 가 카탈로그 slug 규칙을 지킨다', () => {
    for (const builder of PARAMETRIC_BUILDERS) {
      expect(builder.id).toMatch(/^[a-z0-9][a-z0-9-]{1,79}$/);
    }
  });

  it('모르는 id 는 null 을 돌려준다', () => {
    expect(getParametricBuilder('nope')).toBeUndefined();
    expect(buildParametric('nope', {})).toBeNull();
  });

  // 빌더 id 는 저장된 문서의 글자다. 객체의 프로토타입 키로 찾으면 함수가 빌더로 나와 그리기가 던진다.
  it.each(PROTOTYPE_KEYS)('프로토타입 키 %s 는 모르는 id 다', key => {
    expect(getParametricBuilder(key)).toBeUndefined();
    expect(buildParametric(key, {})).toBeNull();
  });

  it('한 벌 이상의 설비를 담고 있다', () => {
    expect(PARAMETRIC_BUILDERS.length).toBeGreaterThanOrEqual(20);
  });
});

describe.each(
  PARAMETRIC_BUILDERS.map((builder, index) => [builder.id, index] as const)
)('빌더 %s', (id, index) => {
  const builder = PARAMETRIC_BUILDERS[index];

  it('메타데이터가 규약을 지킨다', () => {
    expect(CATEGORIES.has(builder.category)).toBe(true);
    expect(builder.tags.length).toBeGreaterThan(0);
    expect(builder.nameKey).toMatch(/^[a-z][A-Za-z0-9]*$/);
    expect(Object.keys(builder.params).length).toBeGreaterThan(0);
  });

  it('파라미터 기본값이 자기 범위 안에 있다', () => {
    for (const [key, def] of Object.entries(builder.params)) {
      if (def.kind === 'number' || def.kind === 'integer') {
        expect(def.min, `${id}.${key} min<=max`).toBeLessThanOrEqual(def.max);
        expect(def.default, `${id}.${key} default>=min`).toBeGreaterThanOrEqual(
          def.min
        );
        expect(def.default, `${id}.${key} default<=max`).toBeLessThanOrEqual(def.max);
      }
      if (def.kind === 'enum') {
        expect(def.options).toContain(def.default);
      }
    }
  });

  it('기본값으로 유한한 지오메트리를 만든다', () => {
    const mesh = builder.build(defaultParams(builder));

    expect(mesh.positions.length).toBeGreaterThan(0);
    expect(mesh.positions.length % 9).toBe(0);
    expect(mesh.normals.length).toBe(mesh.positions.length);
    expect(isFiniteArray(mesh.positions)).toBe(true);
    expect(normalsAreUnit(mesh.normals)).toBe(true);
  });

  it('재질 그룹이 정점 전부를 덮는다', () => {
    const mesh = builder.build(defaultParams(builder));

    expect(groupsCoverEverything(mesh)).toBe(true);
    for (const group of mesh.groups) {
      expect(MATERIALS.has(group.material)).toBe(true);
    }
  });

  // 설비는 바닥에 선다. 원점이 발밑이 아니면 에디터가 바닥 정렬을 할 때마다
  // 설비가 반쯤 파묻히거나 떠 있다.
  it('바닥(y=0) 위에 선다', () => {
    const bounds = meshBounds(builder.build(defaultParams(builder)));
    expect(bounds.min[1]).toBeGreaterThan(-0.05);
  });

  it('파라미터 극단에서도 손상되지 않는다', () => {
    for (const side of ['min', 'max'] as const) {
      const mesh = builder.build(resolveParams(builder, extremeParams(index, side)));
      expect(isFiniteArray(mesh.positions), `${id} @${side} positions`).toBe(true);
      expect(isFiniteArray(mesh.normals), `${id} @${side} normals`).toBe(true);
      expect(groupsCoverEverything(mesh), `${id} @${side} groups`).toBe(true);
      expect(meshBounds(mesh).min[1], `${id} @${side} floor`).toBeGreaterThan(-0.05);
      expect(mesh.positions.length / 3, `${id} @${side} vertices`).toBeLessThan(
        EXTREME_VERTEX_BUDGET
      );
    }
  });

  // 문서는 손으로 편집되거나 옛 버전에서 넘어온다. NaN 이 정점에 닿으면 설비
  // 하나가 아니라 드로우콜 전체가 사라진다 — 경계 상자 계산이 무너지기 때문이다.
  it('쓰레기 파라미터를 받아도 기본값으로 되돌아간다', () => {
    const junk: ParamValues = {};
    for (const key of Object.keys(builder.params)) {
      junk[key] = Number.NaN;
    }
    const mesh = builder.build(resolveParams(builder, junk));
    expect(isFiniteArray(mesh.positions)).toBe(true);
  });

  // 선택지 매개변수의 값으로 표를 찾는 빌더가 있다(프리셋 · 마감 · 비율). 프로토타입 키는 선택지가 아니다.
  it('선택지 매개변수에 프로토타입 키가 와도 기본값으로 되돌아간다', () => {
    for (const key of PROTOTYPE_KEYS) {
      const junk: ParamValues = {};
      for (const [name, def] of Object.entries(builder.params)) {
        if (def.kind === 'enum') {
          junk[name] = key;
        }
      }
      const resolved = resolveParams(builder, junk);
      for (const [name, def] of Object.entries(builder.params)) {
        if (def.kind === 'enum') {
          expect(resolved[name]).toBe(def.default);
        }
      }
      expect(isFiniteArray(builder.build(resolved).positions)).toBe(true);
    }
  });

  /** 이 매개변수만 대표 값으로 바꿔 지은 메시의 지문들(겹친 것은 하나로). */
  function printsOf(key: string): Set<string> {
    const base = {...defaultParams(builder), ...PARAM_CONTEXT[`${id}.${key}`]};
    return new Set(
      sampleValues(builder.params[key]).map(value =>
        meshPrint(builder.build(resolveParams(builder, {...base, [key]: value})))
      )
    );
  }

  // 폼에 칸이 있는데 메시가 바뀌지 않으면, 사용자는 값이 안 들어간 것인지 빌더가 무시하는 것인지 알 수 없다.
  it('수치 매개변수마다 최소 · 기본 · 최대 가운데 메시가 다른 것이 있다', () => {
    for (const [key, def] of Object.entries(builder.params)) {
      if (
        (def.kind !== 'number' && def.kind !== 'integer') ||
        `${id}.${key}` in PARAMS_WITHOUT_GEOMETRY
      ) {
        continue;
      }
      expect(printsOf(key).size, `${id}.${key} 이 메시에 닿지 않는다`).toBeGreaterThan(
        1
      );
    }
  });

  it('선택 · 켬끔 매개변수는 값마다 다른 메시를 낸다', () => {
    for (const [key, def] of Object.entries(builder.params)) {
      if (
        (def.kind !== 'enum' && def.kind !== 'boolean') ||
        `${id}.${key}` in PARAMS_WITHOUT_GEOMETRY
      ) {
        continue;
      }
      expect(
        printsOf(key).size,
        `${id}.${key} 의 값 가운데 메시가 같은 것이 있다`
      ).toBe(sampleValues(def).length);
    }
  });

  it('예외 목록의 매개변수는 정말 메시에 닿지 않는다', () => {
    for (const key of Object.keys(builder.params)) {
      if (!(`${id}.${key}` in PARAMS_WITHOUT_GEOMETRY)) {
        continue;
      }
      expect(
        printsOf(key).size,
        `${id}.${key} 가 메시에 닿는다. PARAMS_WITHOUT_GEOMETRY 에서 뺀다`
      ).toBe(1);
    }
  });

  it('극단이 섞여도 유한하고 바닥 위에 서며 정점 예산 안이다', () => {
    for (const flip of [false, true]) {
      const mesh = builder.build(resolveParams(builder, mixedExtremes(builder, flip)));
      const label = `${id} @mixed${flip ? '-flipped' : ''}`;
      expect(isFiniteArray(mesh.positions), `${label} positions`).toBe(true);
      expect(isFiniteArray(mesh.normals), `${label} normals`).toBe(true);
      expect(groupsCoverEverything(mesh), `${label} groups`).toBe(true);
      expect(meshBounds(mesh).min[1], `${label} floor`).toBeGreaterThan(-0.05);
      expect(mesh.positions.length / 3, `${label} vertices`).toBeLessThan(
        EXTREME_VERTEX_BUDGET
      );
    }
  });

  it('기본 파라미터의 정점 수가 예산 안이다', () => {
    const mesh = builder.build(defaultParams(builder));
    expect(mesh.positions.length / 3).toBeLessThan(15000);
  });

  it('애니메이션 채널을 선언했다면 이름이 비어 있지 않다', () => {
    for (const channel of builder.anim ?? []) {
      expect(channel.name.length).toBeGreaterThan(0);
      expect(['beltScroll', 'spin', 'travel', 'lift', 'joint']).toContain(channel.kind);
    }
  });

  /**
   * `joint`·`lift` 는 **같은 이름의 number 파라미터**를 덮어써서 움직인다
   * (`animation.ts` 의 `paramOverrides`). 이름이 어긋나면 바인딩을 걸어도 아무
   * 일이 일어나지 않고, 화면만 봐서는 값이 안 오는 것인지 채널이 동작하지 않는 것인지
   * 구별되지 않는다 — 실제로 gantry-crane 과 press-machine 이 그 상태였다.
   *
   * `beltScroll`·`travel` 은 지오메트리가 아니라 표시자·노드 위치를 움직이므로
   * 파라미터가 없어도 된다.
   */
  it('joint·lift 채널이 같은 이름의 수치 파라미터에 물려 있다', () => {
    for (const channel of builder.anim ?? []) {
      if (channel.kind !== 'joint' && channel.kind !== 'lift') {
        continue;
      }
      const def = builder.params[channel.name];
      expect(def, `${id}.${channel.name} 파라미터 없음`).toBeDefined();
      expect(def.kind, `${id}.${channel.name}`).toMatch(/^(number|integer)$/);
    }
  });
});

describe('resolveParams', () => {
  it('범위를 벗어난 값을 잘라 낸다', () => {
    const builder = PARAMETRIC_BUILDERS[0];
    const [key, def] = Object.entries(builder.params).find(
      ([, d]) => d.kind === 'number'
    ) as [string, Extract<(typeof builder.params)[string], {kind: 'number'}>];

    const resolved = resolveParams(builder, {[key]: def.max * 1000});
    expect(resolved[key]).toBe(def.max);
  });

  it('정의에 없는 키는 버린다', () => {
    const builder = PARAMETRIC_BUILDERS[0];
    const resolved = resolveParams(builder, {somethingElse: 1});
    expect(resolved).not.toHaveProperty('somethingElse');
  });
});

describe('migrateParams', () => {
  /** 파라미터를 개명한 빌더의 최소 모형. `legacy` → `size` 로 옮긴다. */
  function migratingBuilder(): ParametricBuilder {
    return {
      id: 'test-migrate',
      nameKey: 'testMigrate',
      category: 'machine',
      tags: ['test'],
      params: {
        size: {kind: 'number', labelKey: 'size', default: 1, min: 0, max: 2, step: 0.1},
      },
      migrateParams: raw => {
        const out: ParamValues = {...raw};
        if (typeof raw.legacy === 'number') {
          out.size = raw.legacy;
        }
        return out;
      },
      build: () => new MeshBuilder().finish(),
    };
  }

  // 순서가 계약이다: 이관 → clamp → 미정의 키 제거. 이관된 값도 범위 검사를
  // 그대로 통과해야 하고, 옛 키는 결과에 남지 않아야 한다.
  it('이관이 clamp 와 미정의 키 제거보다 먼저 실행된다', () => {
    const resolved = resolveParams(migratingBuilder(), {legacy: 5});
    expect(resolved).toEqual({size: 2});
  });

  it('이관 대상이 없으면 값이 그대로 흐른다', () => {
    const resolved = resolveParams(migratingBuilder(), {size: 1.5});
    expect(resolved).toEqual({size: 1.5});
  });

  // 새 노드(값 없음)는 이관할 것도 없다 — 훅이 실행되면 빌더마다 빈 맵 방어를
  // 다시 적어야 한다.
  it('값이 없으면 훅을 부르지 않는다', () => {
    const builder = migratingBuilder();
    const spy = vi.fn(builder.migrateParams!);
    builder.migrateParams = spy;
    resolveParams(builder, undefined);
    expect(spy).not.toHaveBeenCalled();
  });
});
