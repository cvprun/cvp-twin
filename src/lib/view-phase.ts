/**
 * 화면의 데이터 상태 판정 — react-query 의 `isLoading` · `isError` · `data` 를 화면이 직접 조합하지
 * 않게 한다. 조합이 화면마다 다르면 실패가 빈 상태 · 찾을 수 없음 · 끝나지 않는 로딩으로 보인다.
 */

export type QueryViewPhase = 'loading' | 'failed' | 'ready';

export interface QueryViewInput {
  isLoading: boolean;
  isError: boolean;
  /** 받아 둔 데이터가 있는지(`data !== undefined`). 성공한 `null`(없음)도 있음이다. */
  hasData: boolean;
}

/**
 * 받아 둔 데이터가 있으면 `ready` — 다시 받기가 실패해도 내용을 덮지 않는다(위에 한 줄로 알린다).
 * 없으면 받는 중이면 `loading`, 실패면 `failed`.
 */
export function resolveQueryPhase({
  isLoading,
  isError,
  hasData,
}: QueryViewInput): QueryViewPhase {
  if (hasData) {
    return 'ready';
  }
  if (isError) {
    return 'failed';
  }
  if (isLoading) {
    return 'loading';
  }
  // 질의가 꺼져 있어(enabled: false) 아직 받지 않은 경우 — 받을 것이 생기면 loading 이 된다.
  return 'loading';
}

export type ListViewPhase = 'loading' | 'failed' | 'empty' | 'filtered' | 'ready';

export interface ListViewInput extends QueryViewInput {
  /** 조건 없이 센 전체 수 — 받은 목록의 길이 또는 서버 총수. */
  total: number;
  /** 조건에 맞는 수. 검색 · 필터가 걸렸을 때 0 이면 `filtered`. */
  matched?: number;
  /** 검색 · 필터가 걸려 있는지. */
  narrowed?: boolean;
}

/**
 * 목록 판정. `loading` · `failed` 는 위와 같고, 받았으면 전체가 0 이면 `empty`(첫 방문 —
 * `EmptyState`), 조건 결과가 0 이면 `filtered`(`ListNoResults`), 그 밖은 `ready`.
 */
export function resolveListPhase(input: ListViewInput): ListViewPhase {
  const base = resolveQueryPhase(input);
  if (base !== 'ready') {
    return base;
  }
  if (input.total === 0 && !input.narrowed) {
    return 'empty';
  }
  if ((input.matched ?? input.total) === 0) {
    return input.narrowed ? 'filtered' : 'empty';
  }
  return 'ready';
}

/** 카드 하나를 그리는 react-query 질의 — `UseQueryResult` 의 필요한 부분. */
export interface CardQuery {
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  data: unknown;
  refetch: () => unknown;
}

/** 카드 · 위젯이 받는 데이터 상태 props. */
export interface CardState {
  /** 받기 전 — 카드 본문에 골격. */
  isLoading: boolean;
  /** 받지 못함 — 작은 원인 패널. */
  failed: boolean;
  /** 받아 둔 내용 위의 실패 — 내용을 두고 한 줄. */
  stale: boolean;
  /** 받아 둔 내용이 있는데 실패해 다시 받는 중 — 카드 위 가장자리 진행 막대. */
  refreshing: boolean;
  onRetry: () => void;
}

/**
 * 카드 하나의 데이터 상태. 진행 막대는 받아 둔 내용이 있는데 실패해 다시 받는 중('다시 시도')일
 * 때만 단다 — 폴링 · 실시간 무효화로 다시 받는 것은 보이지 않게 둔다.
 */
export function resolveCardState(query: CardQuery): CardState {
  const phase = resolveQueryPhase({
    isLoading: query.isLoading,
    isError: query.isError,
    hasData: query.data !== undefined,
  });
  return {
    isLoading: phase === 'loading',
    failed: phase === 'failed',
    stale: phase === 'ready' && query.isError,
    refreshing: phase === 'ready' && query.isError && query.isFetching,
    onRetry: () => void query.refetch(),
  };
}

/** 여러 질의로 그리는 카드 — 하나라도 받지 못했으면 원인 패널, '다시 시도'는 실패한 것만 다시 받는다. */
export function mergeCardStates(states: readonly CardState[]): CardState {
  const failed = states.some(state => state.failed);
  return {
    isLoading: !failed && states.some(state => state.isLoading),
    failed,
    stale: states.some(state => state.stale),
    refreshing: states.some(state => state.refreshing),
    onRetry: () => {
      for (const state of states) {
        if (state.failed || state.stale) {
          state.onRetry();
        }
      }
    },
  };
}
