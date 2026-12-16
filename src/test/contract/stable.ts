/**
 * 계약 시험의 스냅숏을 구현의 우연(객체의 키 순서 · 무작위 id)에 매이지 않게 만드는 도우미.
 */

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map(key => [key, sortKeys(record[key])])
    );
  }
  return value;
}

/** 키를 정렬한 JSON 한 줄. 키를 적은 순서가 달라도 값이 같으면 같은 글자다. */
export function stableJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

/**
 * 새로 만든 노드 id 를 순서 번호(`<새 id 1>`)로 바꾼다. `known` 에 있는 id 는 저장된 것이라 그대로 둔다.
 * 새 id 는 무작위라 스냅숏에 그대로 실을 수 없다.
 */
export function withStableIds<T extends {id: string}>(
  nodes: readonly T[],
  known: ReadonlySet<string> = new Set()
): T[] {
  let made = 0;
  return nodes.map(node => {
    if (known.has(node.id)) {
      return node;
    }
    made += 1;
    return {...node, id: `<새 id ${made}>`};
  });
}
