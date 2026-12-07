import type {DxfLayer} from '@/lib/dxf';

import type {LayerRole, LayerRoles} from '@/lib/twin/floorplan/types';

/**
 * 이름으로 역할을 추정하는 표.
 *
 * 순서가 곧 우선순위다 — `A-GLAZ-WALL` 같은 이름은 창이 먼저 걸려야 한다.
 * 벽을 마지막에 두면 "WALL 이 들어간 모든 것" 이 벽이 되는 사고를 막는다.
 *
 * 한글 이름을 함께 보는 이유는 국내 도면이 그렇게 온다. AIA 규약(`A-WALL`)은
 * 영문 도면의 표준이고, 둘 다 없는 도면은 화면에서 사람이 고른다.
 */
const RULES: {role: LayerRole; pattern: RegExp}[] = [
  {role: 'window', pattern: /wind|glaz|glass|창(문|호)?/i},
  {role: 'door', pattern: /door|문(짝)?|출입/i},
  {role: 'column', pattern: /col(umn)?s?\b|pillar|기둥|a-cols/i},
  {role: 'outline', pattern: /outline|boundary|extent|slab|floor|바닥|외곽|경계/i},
  {role: 'wall', pattern: /wall|partition|벽|칸막이/i},
];

/**
 * 레이어마다 역할을 추정한다.
 *
 * frozen 레이어는 무조건 `ignore` 다 — 도면에서 숨겨 둔 것이라, 살려 내면 지운
 * 줄 알았던 옛 배치가 벽으로 선다.
 */
export function guessLayerRoles(layers: readonly DxfLayer[]): LayerRoles {
  const roles: LayerRoles = {};
  for (const layer of layers) {
    if (layer.frozen) {
      roles[layer.name] = 'ignore';
      continue;
    }
    roles[layer.name] =
      RULES.find(rule => rule.pattern.test(layer.name))?.role ?? 'ignore';
  }
  return roles;
}

/** 매핑에 없는 레이어는 무시한다 — 모르는 것을 벽으로 읽지 않는다. */
export function roleOf(roles: LayerRoles, layer: string): LayerRole {
  return roles[layer] ?? 'ignore';
}
