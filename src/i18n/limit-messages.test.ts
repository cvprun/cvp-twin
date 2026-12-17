import {createInstance} from 'i18next';
import {describe, expect, it} from 'vitest';

import en from '@/i18n/locales/en.json';
import ko from '@/i18n/locales/ko.json';
import {twinNs} from '@/i18n/ns';
import {TWIN_DEFAULT_LIMITS, byteLimitText, countLimitText} from '@/lib/twin/limits';
import {MODEL_LIMITS} from '@/lib/twin/model-import';

/**
 * 올리기 한도를 적는 문구 넷. 수를 글자로 적지 않고 보간으로 받는다(한도는 host 가 준다). 기본 한도로 그리면 한도가
 * 글자로 적혀 있던 때와 같은 글자여야 한다.
 */
const SIZE_KEYS = [
  'model.reject.tooLarge',
  'screenImage.limits',
  'screenImage.rejected.tooLarge',
] as const;
const SIDE_KEY = 'screenImage.rejected.tooWide';
/** 삼각형 수의 상한은 라이브러리가 든다(`MODEL_LIMITS`). 문구는 그 값을 `{{max}}` 로 받는다. */
const TRIANGLES_KEY = 'model.reject.tooManyTriangles';

function read(bundle: unknown, key: string): string {
  const value = key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], bundle);
  if (typeof value !== 'string') {
    throw new Error(`문구가 없다: ${key}`);
  }
  return value;
}

async function translator(lng: 'ko' | 'en') {
  const i18n = createInstance();
  await i18n.init({
    resources: {ko: {[twinNs]: ko}, en: {[twinNs]: en}},
    ns: [twinNs],
    defaultNS: twinNs,
    lng,
    fallbackLng: false,
    interpolation: {escapeValue: false},
  });
  return (key: string, params: Record<string, unknown>) =>
    i18n.t(key, params) as string;
}

describe('올리기 한도의 문구', () => {
  it.each([
    ['ko', ko],
    ['en', en],
  ])('%s: 크기 문구 셋은 {{size}} 를, 변 문구는 {{side}} 를 받는다', (_lng, bundle) => {
    // 한도의 수가 글자로 남아 있지 않다.
    const written = /\d+\s*[KM]iB|\d{4,}/;
    for (const key of SIZE_KEYS) {
      expect(read(bundle, key), key).toContain('{{size}}');
      expect(read(bundle, key), key).not.toMatch(written);
    }
    expect(read(bundle, SIDE_KEY)).toContain('{{side}}');
    expect(read(bundle, SIDE_KEY)).not.toMatch(written);
  });

  it.each([
    ['ko', ko],
    ['en', en],
  ])('%s: 삼각형 문구는 상한을 {{max}} 로 받는다', (_lng, bundle) => {
    expect(read(bundle, TRIANGLES_KEY)).toContain('{{max}}');
    // 상한의 수가 글자로 남아 있지 않다("3D" 의 숫자는 상한이 아니다).
    expect(read(bundle, TRIANGLES_KEY)).not.toMatch(/\d{3,}|\d+\s*만|million/);
  });

  it.each([
    ['ko', '삼각형이 너무 많습니다(300만 초과). 3D 도구에서 단순화한 뒤 올려 주세요.'],
    ['en', 'Too many triangles (over 3 million). Simplify it in your 3D tool first.'],
  ] as const)(
    '%s: 라이브러리의 상한으로 그리면 상한을 글자로 적던 때의 문구와 같다',
    async (lng, text) => {
      const t = await translator(lng);

      expect(
        t(TRIANGLES_KEY, {max: countLimitText(MODEL_LIMITS.maxTriangles, lng)})
      ).toBe(text);
    }
  );

  it('기본 한도로 그리면 한도를 글자로 적던 때의 문구와 같다(ko)', async () => {
    const t = await translator('ko');
    const model = {size: byteLimitText(TWIN_DEFAULT_LIMITS.modelMaxBytes)};
    const image = {size: byteLimitText(TWIN_DEFAULT_LIMITS.screenImageMaxBytes)};

    expect(t('model.reject.tooLarge', model)).toBe(
      '200 MiB 를 넘습니다. 3D 도구나 gltf-transform 으로 줄여서 올려 주세요.'
    );
    expect(t('screenImage.limits', image)).toBe('PNG · JPEG · WebP, 10 MiB 까지');
    expect(t('screenImage.rejected.tooLarge', image)).toBe(
      '이미지가 10 MiB 를 넘습니다.'
    );
    expect(t(SIDE_KEY, {side: TWIN_DEFAULT_LIMITS.screenImageMaxSide})).toBe(
      '가로 · 세로가 16384 픽셀을 넘습니다.'
    );
  });

  it('기본 한도로 그리면 한도를 글자로 적던 때의 문구와 같다(en)', async () => {
    const t = await translator('en');
    const model = {size: byteLimitText(TWIN_DEFAULT_LIMITS.modelMaxBytes)};
    const image = {size: byteLimitText(TWIN_DEFAULT_LIMITS.screenImageMaxBytes)};

    expect(t('model.reject.tooLarge', model)).toBe(
      'Larger than 200 MiB. Shrink it in your 3D tool or with gltf-transform first.'
    );
    expect(t('screenImage.limits', image)).toBe('PNG, JPEG or WebP up to 10 MiB');
    expect(t('screenImage.rejected.tooLarge', image)).toBe(
      'The image is larger than 10 MiB.'
    );
    expect(t(SIDE_KEY, {side: TWIN_DEFAULT_LIMITS.screenImageMaxSide})).toBe(
      'Width or height exceeds 16384 pixels.'
    );
  });
});
