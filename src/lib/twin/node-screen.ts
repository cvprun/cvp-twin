/**
 * 노드의 화면 유무. 빌더 113개를 끌어오므로 `screen-media.ts`(뷰어 · 라이브 값이 쓰는 가벼운 모듈)와 나눴다 —
 * 편집기만 부른다.
 */
import type {TwinNode} from '@/lib/twin/document';
import {buildParametric} from '@/lib/twin/parametric';

/**
 * `source` 객체별 결과. 옮기기 · 돌리기는 `source` 를 바꾸지 않아 끌기 중에 메시를 다시 만들지 않는다. 값을 바꾸면
 * 새 `source` 라 다시 계산한다.
 */
const cache = new WeakMap<object, boolean>();

/**
 * 노드에 이미지를 걸 화면이 있는가. 화면은 빌더가 메시와 함께 내놓는 사각형(`MeshData.screens`)이라 빌더 id 만으로
 * 정하지 않고 지금 값으로 한 번 만들어 본다. 모델 · 기본 도형에는 화면이 없다.
 * 편집기가 화면 없는 노드의 바인딩 종류에서 `screen_image` 를 숨기는 데 쓴다.
 */
export function nodeHasScreen(node: Pick<TwinNode, 'source'>): boolean {
  const {source} = node;
  if (source.kind !== 'parametric') {
    return false;
  }
  const cached = cache.get(source);
  if (cached !== undefined) {
    return cached;
  }
  const result =
    (buildParametric(source.builderId, source.params)?.screens?.length ?? 0) > 0;
  cache.set(source, result);
  return result;
}
