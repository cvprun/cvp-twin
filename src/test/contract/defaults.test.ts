/**
 * 계약 시험 — 새 씬의 첫 노드와 그 문서의 글자.
 *
 * 이 폴더의 스냅숏은 저장된 형식과 빌더의 정의에 대한 약속이다. 받아 쓰는 쪽의 저장소에 들어 있는 씬 문서 · 바인딩 ·
 * 각본이 다음 버전에서도 같은 뜻으로 읽히는지를 본다. 시험이 실패하면 스냅숏을 고치기 전에 그 변경이 저장된 자료를
 * 어긋나게 하는지부터 본다. 형식이나 빌더의 정의를 일부러 바꿀 때만 `./test run src/test/contract -u` 로 고치고, 바뀐
 * 줄을 `CHANGELOG.md` 에 적는다(docs/guides/document-format.md 의 "계약 시험").
 *
 * 공개 진입점(`@/core`)에서만 가져온다. 받아 쓰는 쪽이 보는 이름으로 본다.
 */
import {describe, expect, it} from 'vitest';

import {defaultTwinNodes, serializeTwinDocument} from '@/core';
import {withStableIds} from '@/test/contract/stable';

describe('새 씬의 첫 노드', () => {
  it('하늘과 지면을 기본 매개변수로 둔다', () => {
    expect(withStableIds(defaultTwinNodes())).toMatchSnapshot();
  });

  // host 가 새 씬을 만들 때 이 문서를 저장한다.
  it('첫 문서의 글자', () => {
    expect(
      JSON.stringify(serializeTwinDocument(withStableIds(defaultTwinNodes())), null, 1)
    ).toMatchSnapshot();
  });

  it('부를 때마다 새 노드를 만든다', () => {
    const first = defaultTwinNodes();
    const second = defaultTwinNodes();

    expect(first.map(node => node.id)).not.toEqual(second.map(node => node.id));
    expect(first[0]).not.toBe(second[0]);
  });
});
