import {describe, expect, it} from 'vitest';

import {createTwinNode, type TwinNode} from '@/lib/twin/document';
import {deriveEnvironment} from '@/lib/twin/environment/derive';
import type {BuilderLookup} from '@/lib/twin/environment/node';
import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {
  EnvironmentSpec,
  ParametricBuilder,
  ParamValues,
} from '@/lib/twin/parametric/types';

/** 레지스트리 없이 동작하는 최소 빌더. `size` 하나로 명세를 교체한다. */
function stub(
  id: string,
  category: ParametricBuilder['category'],
  spec: (params: ParamValues) => EnvironmentSpec
): ParametricBuilder {
  return {
    id,
    nameKey: id.replace(/-(.)/g, (_, c: string) => c.toUpperCase()),
    category,
    tags: ['test'],
    params: {
      size: {kind: 'number', labelKey: 'size', default: 10, min: 1, max: 100, step: 1},
    },
    build: params =>
      new MeshBuilder()
        .box(0.2, 0.2, 0.2, {at: [0, 0.1, 0]})
        .environment(spec(params))
        .finish(),
  };
}

const SKY = stub('sky-dome', 'environment', params => ({
  gizmo: true,
  sky: {
    preset: 'clear',
    sunElevation: Number(params.size),
    sunAzimuth: 0,
    haze: 0.2,
    exposure: 1,
    shadows: true,
  },
}));
const GROUND = stub('ground-plane', 'environment', () => ({
  ground: {surface: 'epoxy', size: 400, tileSize: 6, walkways: true, tint: 'neutral'},
}));
const HALL = stub('factory-hall', 'infrastructure', params => ({
  interior: {
    ambient: Number(params.size) / 100,
    shafts: [{center: [0, 8, 0], width: 2, length: 6}],
  },
}));

const LOOKUP: BuilderLookup = id =>
  ({'sky-dome': SKY, 'ground-plane': GROUND, 'factory-hall': HALL})[id];

function node(builderId: string, overrides: Partial<TwinNode> = {}): TwinNode {
  return createTwinNode({kind: 'parametric', builderId, params: {size: 10}}, overrides);
}

describe('deriveEnvironment', () => {
  it('빈 문서는 아무것도 적용하지 않는다', () => {
    const env = deriveEnvironment([], LOOKUP);
    expect(env.sky).toBeNull();
    expect(env.ground).toBeNull();
    expect(env.signature).toBe('');
  });

  it('하늘·지면 노드를 각각 뽑는다', () => {
    const env = deriveEnvironment([node('sky-dome'), node('ground-plane')], LOOKUP);
    expect(env.sky?.preset).toBe('clear');
    expect(env.ground?.surface).toBe('epoxy');
    expect(env.signature).not.toBe('');
  });

  // 문서에 하늘이 둘이면(옛 문서·손으로 고친 문서) 고치지 않고 앞의 것을 고른다 —
  // 어느 쪽이 이길지 결정론적이어야 화면이 프레임마다 흔들리지 않는다.
  it('같은 종류가 둘이면 앞의 것만 이긴다', () => {
    const first = node('sky-dome');
    const second = createTwinNode({
      kind: 'parametric',
      builderId: 'sky-dome',
      params: {size: 70},
    });
    expect(deriveEnvironment([first, second], LOOKUP).sky?.sunElevation).toBe(10);
    expect(deriveEnvironment([second, first], LOOKUP).sky?.sunElevation).toBe(70);
  });

  it('숨긴 노드는 적용하지 않는다', () => {
    const env = deriveEnvironment([node('sky-dome', {visible: false})], LOOKUP);
    expect(env.sky).toBeNull();
  });

  it('모르는 빌더·파라메트릭이 아닌 노드를 건너뛴다', () => {
    const unknown = node('no-such-builder');
    const primitive = createTwinNode({
      kind: 'primitive',
      primitive: 'box',
      params: {width: 1, height: 1, depth: 1},
    });
    expect(deriveEnvironment([unknown, primitive], LOOKUP).signature).toBe('');
  });

  // 실내 셸은 `infrastructure` 지만 반구광 보정을 낸다 — 파생이 카테고리가 아니라
  // 명세 유무로 훑는다는 규약이 여기서 걸린다.
  it('실내 셸의 반구광 보정을 합산한다', () => {
    const env = deriveEnvironment([node('factory-hall'), node('factory-hall')], LOOKUP);
    expect(env.interiorAmbient).toBeCloseTo(0.2);
    expect(env.shafts).toHaveLength(2);
  });

  it('천창을 노드 변형이 반영된 월드 좌표로 옮긴다', () => {
    const placed = node('factory-hall', {position: [5, 0, -2], rotation: [0, 90, 0]});
    const [shaft] = deriveEnvironment([placed], LOOKUP).shafts;
    // 로컬 (0, 8, 0) 은 Y 회전에 불변이고, 위치만 더해진다.
    expect(shaft.center[0]).toBeCloseTo(5);
    expect(shaft.center[1]).toBeCloseTo(8);
    expect(shaft.center[2]).toBeCloseTo(-2);
  });

  it('내용이 같으면 지문도 같다', () => {
    const a = deriveEnvironment([node('sky-dome')], LOOKUP);
    const b = deriveEnvironment([node('sky-dome')], LOOKUP);
    expect(a.signature).toBe(b.signature);
  });

  it('파라미터가 바뀌면 지문이 달라진다', () => {
    const a = deriveEnvironment([node('sky-dome')], LOOKUP);
    const b = deriveEnvironment(
      [createTwinNode({kind: 'parametric', builderId: 'sky-dome', params: {size: 40}})],
      LOOKUP
    );
    expect(a.signature).not.toBe(b.signature);
  });

  // 문서에 남은 범위 밖 값이 그대로 하늘을 세우면, 인스펙터가 보여 주는 값
  // (clamp 된 값)과 화면이 어긋난다.
  it('범위를 벗어난 파라미터를 잘라 낸 뒤 굽는다', () => {
    const wild = createTwinNode({
      kind: 'parametric',
      builderId: 'sky-dome',
      params: {size: 9999},
    });
    expect(deriveEnvironment([wild], LOOKUP).sky?.sunElevation).toBe(100);
  });
});
