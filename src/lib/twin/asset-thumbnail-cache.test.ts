import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import type {ThumbnailSession} from '@/lib/twin/asset-thumbnail';
import {
  createLocalThumbnails,
  localThumbnailKey,
} from '@/lib/twin/asset-thumbnail-cache';
import type {TwinAsset} from '@/types/twin';

function asset(builderId: string, overrides: Partial<TwinAsset> = {}): TwinAsset {
  return {
    slug: builderId,
    name: builderId,
    category: 'machine',
    tags: [],
    author: 'CVP',
    source_url: 'https://example.test',
    license: 'generated',
    is_parametric: true,
    builder_id: builderId,
    params_schema: {},
    has_model: false,
    thumbnail_version: null,
    bbox: {w: 1, h: 1, d: 1},
    anim_slots: [],
    updated_at: '2026-08-07T00:00:00Z',
    ...overrides,
  };
}

interface Bake {
  asset: TwinAsset;
  /** 몇 번째로 연 세션이 굽는가. */
  session: number;
  finish(blob: Blob | null): void;
  fail(): void;
}

/** 굽기를 시험이 손으로 끝내는 세션 대역. 한 번에 몇 장을 굽는지 · 세션을 몇 번 여는지를 본다. */
function stage() {
  const bakes: Bake[] = [];
  const disposed: boolean[] = [];
  const openSession = vi.fn(async (): Promise<ThumbnailSession> => {
    const session = disposed.push(false) - 1;
    return {
      render: target =>
        new Promise<Blob | null>((resolve, reject) => {
          bakes.push({
            asset: target,
            session,
            finish: resolve,
            fail: () => reject(new Error('context lost')),
          });
        }),
      dispose: () => {
        disposed[session] = true;
      },
    };
  });
  return {bakes, disposed, openSession};
}

const image = () => new Blob(['webp'], {type: 'image/webp'});

/** 밀린 마이크로태스크를 비운다(가짜 시계는 움직이지 않는다). */
const settle = () => vi.advanceTimersByTimeAsync(0);

let created = 0;
let revoke: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  created = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:test/${++created}`);
  revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('localThumbnailKey', () => {
  // 그림은 빌더와 기본 파라미터로 정해진다. GLB 에셋은 파일을 받아야 해서 여기서 그리지 않는다.
  it('파라메트릭 에셋만 빌더 id 를 키로 준다', () => {
    expect(localThumbnailKey(asset('conveyor-belt'))).toBe('conveyor-belt');
    expect(
      localThumbnailKey(asset('crate', {is_parametric: false, builder_id: null}))
    ).toBeNull();
    expect(localThumbnailKey(asset('orphan', {builder_id: null}))).toBeNull();
  });
});

describe('createLocalThumbnails', () => {
  // 카드마다 동시에 그리면 첫 화면이 멈춘다. 렌더러 하나로 한 장씩 굽는 것이 요점이다.
  it('줄에 선 순서대로 한 번에 한 장씩, 세션 하나로 굽는다', async () => {
    const {bakes, openSession} = stage();
    const store = createLocalThumbnails({openSession});
    const a = asset('a');
    const b = asset('b');

    store.request(a);
    store.request(b);
    await settle();
    expect(bakes.map(bake => bake.asset.slug)).toEqual(['a']);
    expect(store.get(a)).toBeNull();

    bakes[0].finish(image());
    await settle();
    expect(store.get(a)).toBe('blob:test/1');
    expect(bakes.map(bake => bake.asset.slug)).toEqual(['a', 'b']);

    bakes[1].finish(image());
    await settle();
    expect(store.get(b)).toBe('blob:test/2');
    expect(openSession).toHaveBeenCalledTimes(1);
  });

  it('그림이 생기면 구독자에게 알린다', async () => {
    const {bakes, openSession} = stage();
    const store = createLocalThumbnails({openSession});
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.request(asset('a'));
    await settle();
    expect(listener).not.toHaveBeenCalled();
    bakes[0].finish(image());
    await settle();
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    store.request(asset('b'));
    await settle();
    bakes[1].finish(image());
    await settle();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('이미 구운 것은 다시 굽지 않는다', async () => {
    const {bakes, openSession} = stage();
    const store = createLocalThumbnails({openSession});

    store.request(asset('a'));
    await settle();
    bakes[0].finish(image());
    await settle();

    store.request(asset('a'));
    await settle();
    expect(bakes).toHaveLength(1);
  });

  // 굴려 지나간 카드까지 구우면 카탈로그 전체를 굽게 된다.
  it('차례가 오기 전에 줄에서 빠지면 굽지 않는다', async () => {
    const {bakes, openSession} = stage();
    const store = createLocalThumbnails({openSession});

    store.request(asset('a'));
    const leave = store.request(asset('b'));
    await settle();
    leave();
    bakes[0].finish(image());
    await settle();

    expect(bakes.map(bake => bake.asset.slug)).toEqual(['a']);
  });

  it('같은 빌더를 기다리는 카드가 남아 있으면 하나가 빠져도 굽는다', async () => {
    const {bakes, openSession} = stage();
    const store = createLocalThumbnails({openSession});

    store.request(asset('a'));
    const leave = store.request(asset('b'));
    store.request(asset('b'));
    await settle();
    leave();
    // 같은 카드가 두 번 빠져도 남은 카드의 몫은 줄지 않는다.
    leave();
    bakes[0].finish(image());
    await settle();

    expect(bakes.map(bake => bake.asset.slug)).toEqual(['a', 'b']);
  });

  // 빌더가 없는 행은 몇 번을 구워도 그림이 없다. 카드가 화면에 들어올 때마다 세션을 열지 않는다.
  it('그릴 것이 없는 에셋은 다시 줄에 세우지 않는다', async () => {
    const {bakes, openSession} = stage();
    const store = createLocalThumbnails({openSession});
    const ghost = asset('ghost');

    store.request(ghost);
    await settle();
    bakes[0].finish(null);
    await settle();
    expect(store.get(ghost)).toBeNull();

    store.request(ghost);
    await settle();
    expect(bakes).toHaveLength(1);
  });

  it('GLB 에셋은 받지 않는다', async () => {
    const {openSession} = stage();
    const store = createLocalThumbnails({openSession});

    store.request(asset('crate', {is_parametric: false, builder_id: null}));
    await settle();

    expect(openSession).not.toHaveBeenCalled();
  });

  // WebGL 이 없는 브라우저다. 카드마다 다시 열어 보지 않는다.
  it('세션을 열지 못하면 그 뒤로는 굽지 않는다', async () => {
    const openSession = vi.fn(async (): Promise<ThumbnailSession> => {
      throw new Error('no webgl');
    });
    const store = createLocalThumbnails({openSession});

    store.request(asset('a'));
    store.request(asset('b'));
    await settle();
    store.request(asset('c'));
    await settle();

    expect(openSession).toHaveBeenCalledTimes(1);
    expect(store.get(asset('a'))).toBeNull();
  });

  // 컨텍스트를 잃은 세션은 그 뒤로 빈 그림만 낸다.
  it('굽다 실패하면 그 세션을 버리고 다음 장은 새 세션으로 굽는다', async () => {
    const {bakes, disposed, openSession} = stage();
    const store = createLocalThumbnails({openSession});
    const a = asset('a');
    const b = asset('b');

    store.request(a);
    store.request(b);
    await settle();
    bakes[0].fail();
    await settle();

    expect(disposed).toEqual([true, false]);
    expect(bakes[1]).toMatchObject({session: 1});
    bakes[1].finish(image());
    await settle();
    expect(store.get(a)).toBeNull();
    expect(store.get(b)).toBe('blob:test/1');
  });

  // 목록을 굴리는 동안 줄은 비었다 차기를 되풀이한다. 그때마다 세션을 여닫지 않는다. 다 굽고 나면 컨텍스트를 놓는다.
  it('줄이 비면 잠시 뒤 세션을 닫고, 그 안에 온 요청은 같은 세션으로 굽는다', async () => {
    const {bakes, disposed, openSession} = stage();
    const store = createLocalThumbnails({openSession, sessionIdleMs: 1000});

    store.request(asset('a'));
    await settle();
    bakes[0].finish(image());
    await vi.advanceTimersByTimeAsync(600);
    expect(disposed).toEqual([false]);

    store.request(asset('b'));
    await settle();
    expect(bakes[1]).toMatchObject({session: 0});
    // 굽는 동안에는 닫지 않는다.
    await vi.advanceTimersByTimeAsync(2000);
    expect(disposed).toEqual([false]);

    bakes[1].finish(image());
    await vi.advanceTimersByTimeAsync(999);
    expect(disposed).toEqual([false]);
    await vi.advanceTimersByTimeAsync(1);
    expect(disposed).toEqual([true]);

    store.request(asset('c'));
    await settle();
    expect(openSession).toHaveBeenCalledTimes(2);
    expect(bakes[2]).toMatchObject({session: 1});
  });

  it('clear 는 그림을 버리고 주소를 거두고 세션을 닫는다', async () => {
    const {bakes, disposed, openSession} = stage();
    const store = createLocalThumbnails({openSession});
    const a = asset('a');
    const b = asset('b');
    const listener = vi.fn();

    store.request(a);
    store.request(b);
    await settle();
    bakes[0].finish(image());
    await settle();
    store.subscribe(listener);

    store.clear();
    expect(store.get(a)).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:test/1');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(disposed).toEqual([true]);

    // 버리기 전에 굽던 것의 결과는 받지 않는다.
    bakes[1].finish(image());
    await settle();
    expect(store.get(b)).toBeNull();

    // 그 뒤의 요청은 처음부터 다시 굽는다.
    store.request(b);
    await settle();
    expect(bakes[2]).toMatchObject({session: 1});
    bakes[2].finish(image());
    await settle();
    expect(store.get(b)).toBe('blob:test/2');
  });
});
