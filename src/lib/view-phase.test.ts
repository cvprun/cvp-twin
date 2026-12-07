import {describe, expect, it, vi} from 'vitest';

import {
  type CardQuery,
  mergeCardStates,
  resolveCardState,
  resolveListPhase,
  resolveQueryPhase,
  type ListViewInput,
  type ListViewPhase,
  type QueryViewInput,
  type QueryViewPhase,
} from '@/lib/view-phase';

const IDLE: QueryViewInput = {isLoading: false, isError: false, hasData: false};

describe('resolveQueryPhase', () => {
  it.each<[string, Partial<QueryViewInput>, QueryViewPhase]>([
    ['data on hand', {hasData: true}, 'ready'],
    ['data on hand and the refetch failed', {hasData: true, isError: true}, 'ready'],
    ['data on hand while refetching', {hasData: true, isLoading: true}, 'ready'],
    ['nothing yet and failed', {isError: true}, 'failed'],
    ['nothing yet and loading', {isLoading: true}, 'loading'],
    ['a disabled query that has not run', {}, 'loading'],
  ])('%s', (_name, patch, expected) => {
    expect(resolveQueryPhase({...IDLE, ...patch})).toBe(expected);
  });

  it('prefers failed over a stale loading flag', () => {
    expect(resolveQueryPhase({isLoading: true, isError: true, hasData: false})).toBe(
      'failed'
    );
  });
});

describe('resolveListPhase', () => {
  const READY: ListViewInput = {...IDLE, hasData: true, total: 3};

  it.each<[string, Partial<ListViewInput>, ListViewPhase]>([
    ['loading', {hasData: false, isLoading: true, total: 0}, 'loading'],
    [
      'failed — not the empty state',
      {hasData: false, isError: true, total: 0},
      'failed',
    ],
    ['nothing at all', {total: 0}, 'empty'],
    ['nothing matches the search', {matched: 0, narrowed: true}, 'filtered'],
    ['rows to show', {matched: 2, narrowed: true}, 'ready'],
    ['rows to show without a filter', {}, 'ready'],
  ])('%s', (_name, patch, expected) => {
    expect(resolveListPhase({...READY, ...patch})).toBe(expected);
  });

  it('shows no-results when a filter empties a list that has rows', () => {
    expect(resolveListPhase({...READY, total: 0, narrowed: true})).toBe('filtered');
  });

  it('keeps the rows when a refetch of a loaded list fails', () => {
    expect(resolveListPhase({...READY, isError: true})).toBe('ready');
  });
});

function query(overrides: Partial<CardQuery> = {}): CardQuery {
  return {
    isLoading: false,
    isError: false,
    isFetching: false,
    data: undefined,
    refetch: vi.fn(),
    ...overrides,
  };
}

describe('resolveCardState', () => {
  it('draws a skeleton before anything arrives', () => {
    expect(resolveCardState(query({isLoading: true}))).toMatchObject({
      isLoading: true,
      failed: false,
      stale: false,
      refreshing: false,
    });
  });

  it('fails only when nothing arrived', () => {
    expect(resolveCardState(query({isError: true}))).toMatchObject({
      isLoading: false,
      failed: true,
      stale: false,
    });
  });

  it('keeps data on a failed refetch and shows the edge only while retrying', () => {
    expect(resolveCardState(query({isError: true, data: []}))).toMatchObject({
      failed: false,
      stale: true,
      refreshing: false,
    });
    expect(
      resolveCardState(query({isError: true, isFetching: true, data: []}))
    ).toMatchObject({stale: true, refreshing: true});
  });

  it('leaves a background refetch without an error invisible', () => {
    expect(resolveCardState(query({isFetching: true, data: []}))).toMatchObject({
      stale: false,
      refreshing: false,
    });
  });

  it('retries with the query refetch', () => {
    const refetch = vi.fn();
    resolveCardState(query({refetch})).onRetry();
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe('mergeCardStates', () => {
  it('fails when any part failed and retries only what failed or went stale', () => {
    const ok = query({data: []});
    const failed = query({isError: true});
    const stale = query({isError: true, data: []});
    const merged = mergeCardStates([ok, failed, stale].map(resolveCardState));

    expect(merged).toMatchObject({isLoading: false, failed: true, stale: true});
    merged.onRetry();
    expect(ok.refetch).not.toHaveBeenCalled();
    expect(failed.refetch).toHaveBeenCalledTimes(1);
    expect(stale.refetch).toHaveBeenCalledTimes(1);
  });

  it('waits while a part is still loading and none failed', () => {
    expect(
      mergeCardStates(
        [query({data: []}), query({isLoading: true})].map(resolveCardState)
      )
    ).toMatchObject({isLoading: true, failed: false});
  });
});
