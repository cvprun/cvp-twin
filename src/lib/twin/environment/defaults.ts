/**
 * 새 씬의 기본 환경.
 *
 * 빈 씬을 열면 검은 배경에 격자만 있어, 첫인상이 현장이 아니라 3D 편집기다. 하늘과
 * 지면을 미리 넣어 두면 설비를 하나 놓기 전부터 "여기가 어디인가" 가 선다.
 *
 * 둘 다 카탈로그에서 온 **보통 노드**라, 마음에 들지 않으면 씬 트리에서 지우면
 * 그만이고 지운 뒤에는 정확히 예전의 빈 씬으로 돌아간다.
 *
 * `document.ts` 가 아니라 여기에 둔 이유는 무게다 — 문서 파싱은 앱 곳곳에서 쓰이는데,
 * 그 모듈이 빌더 레지스트리 100여 개를 정적으로 끌어오면 안 되는 화면까지 따라온다.
 */
import {createTwinNode, type TwinNode} from '@/lib/twin/document';
import {defaultParams, getParametricBuilder} from '@/lib/twin/parametric';
import {GROUND_PLANE_ID} from '@/lib/twin/parametric/builders/ground-plane';
import {SKY_DOME_ID} from '@/lib/twin/parametric/builders/sky-dome';

/** 새 씬이 들고 시작하는 노드 — 하늘과 지면. */
export function defaultTwinNodes(): TwinNode[] {
  return [SKY_DOME_ID, GROUND_PLANE_ID].flatMap(builderId => {
    const builder = getParametricBuilder(builderId);
    // 빌더가 없으면(레지스트리에서 빠졌다면) 그 노드를 빼고 씬을 연다 — 새 씬을
    // 만들지 못하게 막을 일은 아니다.
    return builder
      ? [
          createTwinNode({
            kind: 'parametric',
            builderId,
            params: defaultParams(builder),
          }),
        ]
      : [];
  });
}
