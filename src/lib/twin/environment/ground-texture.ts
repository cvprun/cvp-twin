/**
 * 바닥 무늬를 캔버스로 그린다.
 *
 * 이미지 파일을 쓰지 않는 이유는 라이선스와 번들이다 — 표면 여섯 가지를 사진으로
 * 채우면 수 MB 가 붙고 출처를 따라다녀야 한다. 색·줄눈·노이즈 세 가지 규칙이면
 * "에폭시 바닥" 과 "자갈밭" 은 충분히 갈린다. 발밑 스케일감을 주는 것은 무늬의
 * 사실성이 아니라 **한 칸이 몇 미터인가** 다.
 */
import type {GroundSurface, GroundTint} from '@/lib/twin/parametric/types';

type ThreeModule = typeof import('three');

/** 한 변 픽셀. 1024 면 6 m 타일이 반복돼도 이음매가 눈에 띄지 않는다. */
export const GROUND_TEXTURE_SIZE = 1024;

interface SurfaceSpec {
  /** 바탕. */
  base: string;
  /** 얼룩. 바탕과 너무 멀면 표면이 아니라 무늬로 읽힌다. */
  mottle: string;
  /** 얼룩 알갱이 수·크기(픽셀). */
  grainCount: number;
  grainSize: number;
  /** 줄눈(타일 경계). 없으면 null — 아스팔트·잔디는 이음매가 없다. */
  joint: string | null;
  jointWidth: number;
  /** 타일 안을 다시 나누는 잔 줄눈(바닥 타일). */
  subdivide: number;
}

const SURFACES: Record<GroundSurface, SurfaceSpec> = {
  // 공장 에폭시. 매끈하고 줄눈이 굵다 — 6 m 신축 줄눈이 실제 현장의 눈금이다.
  epoxy: {
    base: '#7c8896',
    mottle: '#8a95a2',
    grainCount: 900,
    grainSize: 9,
    joint: '#5d6874',
    jointWidth: 3,
    subdivide: 1,
  },
  concrete: {
    base: '#9aa1a8',
    mottle: '#8b939b',
    grainCount: 4200,
    grainSize: 5,
    joint: '#767d85',
    jointWidth: 2,
    subdivide: 1,
  },
  asphalt: {
    base: '#4a4d52',
    mottle: '#3c4045',
    grainCount: 9000,
    grainSize: 4,
    joint: null,
    jointWidth: 0,
    subdivide: 1,
  },
  gravel: {
    base: '#8a8378',
    mottle: '#6f6a61',
    grainCount: 14000,
    grainSize: 7,
    joint: null,
    jointWidth: 0,
    subdivide: 1,
  },
  grass: {
    base: '#5b7b46',
    mottle: '#4a6a38',
    grainCount: 16000,
    grainSize: 6,
    joint: null,
    jointWidth: 0,
    subdivide: 1,
  },
  // 실내 바닥 타일. 한 칸을 넷으로 다시 나눠 사람 걸음 단위(0.6 m 급)가 보인다.
  tile: {
    base: '#b9bec6',
    mottle: '#aeb4bc',
    grainCount: 600,
    grainSize: 8,
    joint: '#8d939b',
    jointWidth: 2,
    subdivide: 4,
  },
};

/** 색조 보정. 같은 콘크리트도 노을 아래에서는 따뜻하게 읽혀야 한다. */
const TINTS: Record<GroundTint, string | null> = {
  neutral: null,
  warm: 'rgba(255, 214, 170, 0.14)',
  cool: 'rgba(170, 200, 255, 0.14)',
};

/** 통로선. 노랑 두 줄이 현장에서 "여기로 걸어라" 의 표준이다. */
const WALKWAY_COLOR = '#f2c14a';

export interface GroundTextureSpec {
  surface: GroundSurface;
  tint: GroundTint;
  walkways: boolean;
  /** 무늬 한 칸(meter). 통로선 폭을 미터로 잡는 데 쓴다. */
  tileSize: number;
}

/**
 * 무늬를 그리는 데 실제로 부르는 함수들. 하나라도 없으면 단색으로 물러난다.
 */
const REQUIRED_OPS = [
  'fillRect',
  'strokeRect',
  'beginPath',
  'moveTo',
  'lineTo',
  'stroke',
] as const satisfies readonly (keyof CanvasRenderingContext2D)[];

/** 결정론 난수. 같은 표면이면 새로 고쳐도 같은 얼룩이 나온다. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 캔버스에 무늬를 그린다. 컨텍스트를 못 얻으면 `false` — 호출자가 단색으로 물러난다.
 *
 * jsdom 의 `getContext('2d')` 는 환경에 따라 null 이 아니라 **그리기 함수가 빠진
 * 스텁**을 준다(발표 모드·패널 메시에서 겪은 것과 같다). 게다가 빠지는 함수가 제각각이라
 * 대표 하나(`fillRect`)만 보면 그 다음 줄에서 예외가 발생한다 — 쓰는 함수 전부가 있는지 본다.
 */
export function paintGround(
  canvas: HTMLCanvasElement,
  spec: GroundTextureSpec
): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx || !REQUIRED_OPS.every(op => typeof ctx[op] === 'function')) {
    return false;
  }
  const size = canvas.width;
  const surface = SURFACES[spec.surface];
  const random = mulberry32(spec.surface.length * 7919 + spec.tileSize * 13);

  ctx.fillStyle = surface.base;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = surface.mottle;
  for (let i = 0; i < surface.grainCount; i += 1) {
    const x = random() * size;
    const y = random() * size;
    const r = surface.grainSize * (0.4 + random() * 0.6);
    ctx.globalAlpha = 0.12 + random() * 0.35;
    ctx.fillRect(x, y, r, r);
  }
  ctx.globalAlpha = 1;

  if (surface.joint) {
    ctx.strokeStyle = surface.joint;
    ctx.lineWidth = surface.jointWidth;
    // 타일 경계는 텍스처 가장자리다 — 반복될 때 옆 칸의 반쪽과 만나 한 줄이 된다.
    ctx.strokeRect(0, 0, size, size);
    if (surface.subdivide > 1) {
      ctx.lineWidth = Math.max(1, surface.jointWidth - 1);
      for (let i = 1; i < surface.subdivide; i += 1) {
        const at = (size / surface.subdivide) * i;
        ctx.beginPath();
        ctx.moveTo(at, 0);
        ctx.lineTo(at, size);
        ctx.moveTo(0, at);
        ctx.lineTo(size, at);
        ctx.stroke();
      }
    }
  }

  if (spec.walkways) {
    // 통로 폭 1.2 m 를 타일 크기로 환산한다. 타일이 크면 선이 가늘어지는 것이 맞다 —
    // 선은 미터 단위 물건이고 타일만 늘어난 것이다.
    const meterToPx = size / Math.max(spec.tileSize, 0.1);
    const stripe = Math.max(2, Math.round(0.12 * meterToPx));
    const gap = Math.max(stripe * 2, Math.round(1.2 * meterToPx));
    ctx.fillStyle = WALKWAY_COLOR;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, 0, stripe, size);
    ctx.fillRect(gap, 0, stripe, size);
    ctx.globalAlpha = 1;
  }

  const tint = TINTS[spec.tint];
  if (tint) {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, size, size);
  }
  return true;
}

/** 표면이 캔버스를 못 쓸 때의 단색. 무늬만 없고 색은 맞는다. */
export function groundFallbackColor(surface: GroundSurface): string {
  return SURFACES[surface].base;
}

export interface GroundTextureOptions extends GroundTextureSpec {
  /** 바닥 한 변(meter). `size / tileSize` 가 반복 횟수다. */
  size: number;
  /** 비스듬히 볼 때 무늬가 뭉개지지 않게. 렌더러 상한을 넘기지 않는다. */
  anisotropy?: number;
}

/**
 * three 텍스처를 만든다. 캔버스를 못 쓰는 환경에서는 1×1 단색 텍스처로 물러난다 —
 * 무늬 없는 바닥이 검은 무(無)보다 낫다.
 */
export function groundTexture(
  three: ThreeModule,
  options: GroundTextureOptions
): InstanceType<ThreeModule['Texture']> {
  const canvas = document.createElement('canvas');
  canvas.width = GROUND_TEXTURE_SIZE;
  canvas.height = GROUND_TEXTURE_SIZE;

  let texture: InstanceType<ThreeModule['Texture']>;
  if (paintGround(canvas, options)) {
    texture = new three.CanvasTexture(canvas);
  } else {
    const rgb = groundFallbackColor(options.surface);
    const color = new three.Color(rgb);
    const data = new Uint8Array([
      Math.round(color.r * 255),
      Math.round(color.g * 255),
      Math.round(color.b * 255),
      255,
    ]);
    texture = new three.DataTexture(data, 1, 1);
    texture.needsUpdate = true;
  }

  texture.wrapS = three.RepeatWrapping;
  texture.wrapT = three.RepeatWrapping;
  const repeat = Math.max(
    1,
    Math.round(options.size / Math.max(options.tileSize, 0.1))
  );
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = three.SRGBColorSpace;
  texture.anisotropy = Math.max(1, options.anisotropy ?? 1);
  return texture;
}
