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
