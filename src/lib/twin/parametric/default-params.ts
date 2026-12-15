import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

/**
 * 빌더의 기본 파라미터. 새 노드를 놓을 때의 시작값이다.
 *
 * 레지스트리(`index.ts`)와 따로 둔다. 빌더 하나만 가져오는 쪽(`environment/defaults.ts`)이 빌더 전부를 끌어오지
 * 않게 하려는 것이다. 레지스트리가 다시 내므로 가져오는 자리는 어느 쪽이든 같은 함수다.
 */
export function defaultParams(builder: ParametricBuilder): ParamValues {
  const out: ParamValues = {};
  for (const [key, def] of Object.entries(builder.params)) {
    out[key] = def.default;
  }
  return out;
}
