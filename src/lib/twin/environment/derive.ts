/**
 * 씬 노드 → 씬에 적용할 환경.
 *
 * 순수 함수다 — three 도, 렌더러도 모른다. 덕분에 "이 문서면 하늘이 어떻게 서는가"
 * 를 렌더러 없이 테스트한다. 실제 적용은 `stage.ts` 가 한다.
 */
import type {TwinNode} from '@/lib/twin/document';
import {builderOf, type BuilderLookup} from '@/lib/twin/environment/node';
import {resolveParams} from '@/lib/twin/parametric';
import type {EnvironmentSpec, LightShaft} from '@/lib/twin/parametric/types';

export interface DerivedEnvironment {
  sky: NonNullable<EnvironmentSpec['sky']> | null;
  ground: NonNullable<EnvironmentSpec['ground']> | null;
  backdrop: NonNullable<EnvironmentSpec['backdrop']> | null;
  particles: NonNullable<EnvironmentSpec['particles']> | null;
  /** 실내 셸들의 반구광 보정 합. 지붕이 여럿이면 더해진다. */
  interiorAmbient: number;
  /** 천창 빛줄기. 여러 셸의 것이 이어 붙는다. 노드 변형이 이미 곱해져 있다. */
  shafts: readonly LightShaft[];
  /**
   * 적용 여부 판정용 지문. 같으면 `stage.apply` 가 아무 일도 하지 않는다 —
   * 노드 배열은 프레임마다 새 객체지만 내용은 대개 그대로다.
   */
  signature: string;
}

export const EMPTY_ENVIRONMENT: DerivedEnvironment = {
  sky: null,
  ground: null,
  backdrop: null,
  particles: null,
  interiorAmbient: 0,
  shafts: [],
  signature: '',
};

/** 노드 로컬 좌표 → 월드. 회전은 도 단위(문서 규약), 순서는 three 의 XYZ 와 맞춘다. */
function toWorld(node: TwinNode, p: readonly [number, number, number]) {
  const [rx, ry, rz] = node.rotation.map(deg => (deg * Math.PI) / 180);
  const [sx, sy, sz] = node.scale;
  let [x, y, z] = [p[0] * sx, p[1] * sy, p[2] * sz];
  // Rx
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  // Ry
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  // Rz
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  return [x + node.position[0], y + node.position[1], z + node.position[2]] as const;
}

/**
 * 문서에서 환경을 뽑는다.
 *
 * - 훑는 기준은 **카테고리가 아니라 `EnvironmentSpec` 유무**다. 실내 셸
 *   (`factory-hall`)은 `infrastructure` 지만 반구광 보정을 낸다.
 * - `sky`·`ground`·`backdrop`·`particles` 는 **보이는 첫 노드**만 이긴다. 문서에 둘이
 *   있어도(옛 문서·손으로 고친 문서) 결정론적으로 그려야 하기 때문에 문서를 고치지
 *   않고 앞의 것을 고른다.
 * - `interior` 는 합산이다. 공장동 두 채가 나란히 서면 둘 다 실내다.
 */
export function deriveEnvironment(
  nodes: readonly TwinNode[],
  lookup?: BuilderLookup
): DerivedEnvironment {
  const out: DerivedEnvironment = {...EMPTY_ENVIRONMENT, shafts: []};
  const shafts: LightShaft[] = [];
  const parts: string[] = [];

  for (const node of nodes) {
    if (!node.visible || node.source.kind !== 'parametric') {
      continue;
    }
    const builder = builderOf(node, lookup);
    if (!builder) {
      continue;
    }
    // 파라미터를 정규화해서 굽는다 — 문서에 남은 옛 키·범위 밖 값이 그대로 하늘을
    // 세우면, 인스펙터가 보여 주는 값과 화면이 어긋난다.
    const spec: EnvironmentSpec | undefined = builder.build(
      resolveParams(builder, node.source.params)
    ).environment;
    if (!spec) {
      continue;
    }
    if (spec.sky && !out.sky) {
      out.sky = spec.sky;
      parts.push(`sky:${JSON.stringify(spec.sky)}`);
    }
    if (spec.ground && !out.ground) {
      out.ground = spec.ground;
      parts.push(`ground:${JSON.stringify(spec.ground)}`);
    }
    if (spec.backdrop && !out.backdrop) {
      out.backdrop = spec.backdrop;
      parts.push(`backdrop:${JSON.stringify(spec.backdrop)}`);
    }
    if (spec.particles && !out.particles) {
      out.particles = spec.particles;
      parts.push(`particles:${JSON.stringify(spec.particles)}`);
    }
    if (spec.interior) {
      out.interiorAmbient += spec.interior.ambient;
      for (const shaft of spec.interior.shafts ?? []) {
        // 셸이 옮겨지고 돌아가면 천창도 따라간다 — 빛줄기는 월드에 서야 한다.
        shafts.push({...shaft, center: toWorld(node, shaft.center)});
      }
      parts.push(
        `interior:${node.id}:${spec.interior.ambient}:${(spec.interior.shafts ?? []).length}`
      );
    }
  }

  out.shafts = shafts;
  out.signature = parts.join('|');
  return out;
}
