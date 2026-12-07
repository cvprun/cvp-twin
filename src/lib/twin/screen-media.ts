/**
 * 바인딩 → 화면 노드에 거는 이미지의 사상(app.cvp.run 의 같은 모듈 — 그쪽은 동영상이었다).
 *
 * `screen_image` 바인딩은 다른 종류와 달리 **값이 없다** — 스냅샷에 실릴 숫자가 아니라 걸 이미지 하나를 가리킨다.
 * 그래서 값 해석기(`binding.ts`)와 애니메이션은 이 종류를 모르고, 뷰어 · 편집기는 여기서 노드별 이미지 id 만 뽑아
 * 캔버스에 넘긴다. 노드 하나에 화면이 여럿이어도(양면 키오스크 · 비디오 월) 이미지는 하나다.
 */
import type {TwinBindingKind} from '@/types/twin';

/** 값이 아니라 이미지를 무는 종류. 읽기 · 상태 집계 · 각본 키에서 빼야 '—' 가 알람 목록에 남지 않는다. */
export function isMediaBinding(kind: TwinBindingKind): boolean {
  return kind === 'screen_image';
}

/**
 * 노드 id → 이미지 id. 한 노드에 `screen_image` 가 여럿이면 슬롯 이름 순으로 첫 것 — 배열 순서는 저장 경로에
 * 따라 바뀔 수 있어 결정적인 기준이 필요하다.
 */
export function screenMediaPlan(
  bindings: readonly {
    nodeId: string;
    slot: string;
    kind: TwinBindingKind;
    target: unknown;
  }[]
): Record<string, string> {
  const chosen = new Map<string, {slot: string; imageId: string}>();
  for (const binding of bindings) {
    if (binding.kind !== 'screen_image') {
      continue;
    }
    const imageId = (binding.target as Partial<{imageId: unknown}> | null)?.imageId;
    if (typeof imageId !== 'string' || imageId.length === 0) {
      continue;
    }
    const current = chosen.get(binding.nodeId);
    if (!current || binding.slot.localeCompare(current.slot) < 0) {
      chosen.set(binding.nodeId, {slot: binding.slot, imageId});
    }
  }
  const out: Record<string, string> = {};
  for (const [nodeId, {imageId}] of chosen) {
    out[nodeId] = imageId;
  }
  return out;
}

/**
 * 화면 노드 하나에 거는 이미지. 주소는 host 가 정한다(twin.cvp.run 은 프로젝트의 `…/screen-images/:id/content`
 * 였고 `projectId` 를 함께 실었다). three 없는 모듈에 두어 공개 선언이 three 의 타입을 끌어오지 않게 한다.
 */
export interface TwinScreenMedia {
  imageId: string;
  url: string;
}
