/**
 * 파라메트릭 에셋의 임시 썸네일.
 *
 * 카탈로그 썸네일은 host 가 구워 둔 것을 `<img>` 로 거는 것이 원칙이다(`asset-thumbnail.ts`). 그런데 구워 둔
 * 것이 없을 때가 있다 — 서버가 없는 host, 새 빌더를 시드만 하고 아직 굽지 않은 카탈로그. 파라메트릭 에셋은
 * 빌더가 코드에 있어 내려받을 것이 없으므로, 그때는 이 브라우저가 한 번 그려 메모리에 둔다. GLB 에셋은 파일을
 * 받아야 그릴 수 있어 여기서 다루지 않는다.
 *
 * "카드마다 3D 를 렌더링하지 않는다" 는 원칙은 그대로다. 카탈로그 전체(113장)를 굽는 데 내장 GPU 로 2초,
 * 소프트웨어 WebGL 로 11초가 든다. 첫 화면이 그 값을 내지 않게 넷을 지킨다:
 *
 * - **요청받은 것만 굽는다.** 카드가 화면에 들어올 때 줄에 서고, 차례가 오기 전에 나가면 빠진다
 * - **한 줄로 굽는다.** 렌더러(WebGL 컨텍스트) 하나를 돌려 쓰고 한 번에 한 장만 굽는다
 * - **한 번만 굽는다.** 기본 파라미터의 그림은 빌더마다 하나라 빌더 id 로 기억한다
 * - **GPU 가 있을 때만 굽는다.** 소프트웨어 WebGL 에서는 굽지 않고 도형으로 둔다(`hasFastWebGL`)
 *
 * **임시다.** 페이지가 살아 있는 동안만 들고(blob 주소) 어디에도 올리지 않는다. 빌더는 라이브러리 버전마다
 * 달라질 수 있어, 새로 고친 뒤에도 남는 저장소에 두면 낡은 그림을 걸게 된다. host 가 나중에 썸네일 주소를 주면
 * 화면은 그쪽을 쓴다 — 여기 것은 빈자리를 메울 뿐이다.
 */
import type {ThumbnailSession} from '@/lib/twin/asset-thumbnail';
import type {TwinAsset} from '@/types/twin';

/**
 * 줄이 빈 뒤 세션(WebGL 컨텍스트)을 쥐고 있는 시간. 목록을 굴리는 동안 줄은 비었다 차기를 되풀이하는데, 그때마다
 * 세션을 다시 열면 환경맵과 셰이더를 매번 새로 만든다(수백 ms).
 */
const SESSION_IDLE_MS = 5_000;

export interface LocalThumbnailOptions {
  /** 렌더 세션을 연다. 열지 못하면 던진다 — 그 뒤로는 굽지 않는다. */
  openSession?: () => Promise<ThumbnailSession>;
  sessionIdleMs?: number;
}

export interface LocalThumbnails {
  /** 구워 둔 그림의 주소. 아직 굽지 않았거나 그릴 수 없으면 null 이다. */
  get(asset: TwinAsset): string | null;
  /**
   * 굽기 줄에 세운다. 돌려주는 함수는 줄에서 뺀다(이미 굽기 시작했으면 그대로 굽는다). 이미 구웠거나 그릴 수 없는
   * 에셋이면 아무 일도 하지 않는다.
   */
  request(asset: TwinAsset): () => void;
  /** 그림이 생기거나 사라질 때 부른다. */
  subscribe(listener: () => void): () => void;
  /** 구운 그림을 모두 버리고 세션을 닫는다. */
  clear(): void;
}

/** 여기서 그릴 수 있는 에셋의 키(빌더 id). 파라메트릭이 아니면 null 이다. */
export function localThumbnailKey(asset: TwinAsset): string | null {
  return asset.is_parametric && asset.builder_id ? asset.builder_id : null;
}

/**
 * 굽기가 싼 브라우저인가.
 *
 * GPU 없이 CPU 로 그리는 WebGL(소프트웨어 렌더러)에서는 세션을 열고 첫 장을 굽는 데 1초가 넘게, 그 뒤로도 한 장에
 * 100ms 가까이 든다(GPU 가 있으면 20ms 다). 그동안 씬 캔버스도 같이 느려진다. 썸네일은 장식이라 그 값을 내지
 * 않는다 — 그런 브라우저에서는 도형으로 둔다. 브라우저에 "성능 손해가 크면 만들지 말라" 고 일러 컨텍스트를 만들어
 * 보는 것이 표준의 판정이다(`failIfMajorPerformanceCaveat`).
 */
function hasFastWebGL(): boolean {
  if (typeof WebGL2RenderingContext === 'undefined') {
    return false;
  }
  const gl = document
    .createElement('canvas')
    .getContext('webgl2', {failIfMajorPerformanceCaveat: true});
  if (!gl) {
    return false;
  }
  // 떠보려고 만든 컨텍스트는 바로 놓는다(브라우저의 컨텍스트 상한).
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return true;
}

async function openThumbnailSession(): Promise<ThumbnailSession> {
  // 렌더러를 만들기 전에 물러난다 — WebGL 이 없으면 three 가 콘솔에 오류를 남긴다.
  if (!hasFastWebGL()) {
    throw new Error('thumbnail: no hardware-accelerated WebGL2');
  }
  // 렌더러는 굽기 시작할 때 받는다. 에셋 브라우저의 첫 화면이 3D 코드를 기다리지 않는다.
  const {createThumbnailSession} = await import('@/lib/twin/asset-thumbnail');
  return createThumbnailSession();
}

function noop(): void {}

interface Waiting {
  asset: TwinAsset;
  /** 이 에셋을 기다리는 카드 수. 0 이 되면 줄에서 뺀다. */
  count: number;
}

export function createLocalThumbnails(
  options: LocalThumbnailOptions = {}
): LocalThumbnails {
  const open = options.openSession ?? openThumbnailSession;
  const idleMs = options.sessionIdleMs ?? SESSION_IDLE_MS;

  const urls = new Map<string, string>();
  /** 그리지 못한 것. 다시 줄에 세우지 않는다 — 카드가 화면에 들어올 때마다 실패를 되풀이한다. */
  const failed = new Set<string>();
  /** 굽기 줄. Map 은 넣은 순서를 지키므로 그대로 선착순이다. */
  const waiting = new Map<string, Waiting>();
  const listeners = new Set<() => void>();

  let session: ThumbnailSession | null = null;
  let baking: string | null = null;
  let running = false;
  /** 세션을 열 수 없는 환경이다(WebGL 이 없거나 소프트웨어 렌더러다). */
  let unavailable = false;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;
  /** `clear()` 마다 오른다. 그 전에 굽던 것의 결과를 버린다. */
  let generation = 0;

  function emit(): void {
    listeners.forEach(listener => listener());
  }

  function closeSession(): void {
    if (closeTimer !== null) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    session?.dispose();
    session = null;
  }

  async function pump(): Promise<void> {
    const mine = generation;
    if (closeTimer !== null) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    while (waiting.size > 0 && mine === generation) {
      if (!session) {
        let opened: ThumbnailSession;
        try {
          opened = await open();
        } catch {
          unavailable = true;
          waiting.clear();
          break;
        }
        if (mine !== generation) {
          opened.dispose();
          break;
        }
        session = opened;
        // 여는 사이에 줄이 바뀌었을 수 있다. 처음부터 다시 본다.
        continue;
      }

      const [key, entry] = waiting.entries().next().value as [string, Waiting];
      waiting.delete(key);
      baking = key;
      let blob: Blob | null = null;
      let broken = false;
      try {
        blob = await session.render(entry.asset);
      } catch {
        broken = true;
      }
      baking = null;
      if (mine !== generation) {
        break;
      }
      if (broken) {
        // 세션이 손상됐을 수 있다(컨텍스트를 잃었다). 다음 장은 새 세션으로 굽는다.
        closeSession();
      }
      if (blob) {
        urls.set(key, URL.createObjectURL(blob));
        emit();
      } else {
        failed.add(key);
      }
    }
    if (mine !== generation) {
      return;
    }
    running = false;
    if (session) {
      closeTimer = setTimeout(closeSession, idleMs);
    }
  }

  return {
    get(asset) {
      const key = localThumbnailKey(asset);
      return key ? (urls.get(key) ?? null) : null;
    },
    request(asset) {
      const key = localThumbnailKey(asset);
      if (!key || unavailable || urls.has(key) || failed.has(key) || baking === key) {
        return noop;
      }
      let entry = waiting.get(key);
      if (!entry) {
        entry = {asset, count: 0};
        waiting.set(key, entry);
      }
      entry.count += 1;
      if (!running) {
        running = true;
        void pump();
      }

      const mine = entry;
      let released = false;
      return () => {
        if (released) {
          return;
        }
        released = true;
        mine.count -= 1;
        if (mine.count <= 0 && waiting.get(key) === mine) {
          waiting.delete(key);
        }
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    clear() {
      generation += 1;
      running = false;
      baking = null;
      waiting.clear();
      failed.clear();
      unavailable = false;
      closeSession();
      const had = urls.size > 0;
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
      if (had) {
        emit();
      }
    },
  };
}

let shared: LocalThumbnails | null = null;

/** 페이지에 하나뿐인 임시 썸네일 저장소. 처음 부를 때 만든다. */
export function localThumbnails(): LocalThumbnails {
  shared ??= createLocalThumbnails();
  return shared;
}
