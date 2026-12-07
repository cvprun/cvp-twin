/**
 * 트윈 환경(하늘·지면·원경·먼지) 도메인.
 *
 * 환경은 **씬 설정이 아니라 노드**다. 카탈로그에서 골라 넣고 씬 트리에서 빼면
 * 사라진다 — 저장·언두·복제·가시성이 전부 기존 노드 경로를 탄다. 카테고리에 붙는
 * 규약은 `node.ts`, 문서 → 효과 파생은 `derive.ts`, three 적용은 `stage.ts` 가 맡는다.
 */
export {
  builderOf,
  ENVIRONMENT_CATEGORY,
  isEnvironmentNode,
  placedEnvironmentBuilderIds,
} from '@/lib/twin/environment/node';
export type {BuilderLookup} from '@/lib/twin/environment/node';
export {defaultTwinNodes} from '@/lib/twin/environment/defaults';
export {deriveEnvironment, EMPTY_ENVIRONMENT} from '@/lib/twin/environment/derive';
export type {DerivedEnvironment} from '@/lib/twin/environment/derive';
