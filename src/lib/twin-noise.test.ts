import {describe, expect, it} from 'vitest';

import {hashedRandom, keyHash, noiseAt} from '@/lib/twin-noise';

const KEY = 'n1::speed';

describe('noiseAt', () => {
  it('app.cvp.run 시뮬레이션의 noise 사건과 같은 값이다', () => {
    // app.cvp.run `lib/twin/simulation.ts` 의 scenarioValuesAt 로 계산한 값이다
    // (seed 7, noise {t: 0, center: 10, amplitude: 2, periodMs: 1000}, 키 'n1::speed').
    const expected: Array<[number, number]> = [
      [0, 8.880962580442429],
      [250, 9.573713212041184],
      [1000, 11.651965106837451],
      [1500, 10.584658766165376],
      [123456, 11.120965844467282],
    ];
    for (const [t, value] of expected) {
      expect(noiseAt(7, KEY, t, 1000, 10, 2)).toBeCloseTo(value, 12);
    }
  });

  it('진폭 안에 머물고 칸 경계에서 이어진다', () => {
    const now = 1_763_000_000_000;
    for (let t = now; t < now + 5000; t += 37) {
      const value = noiseAt(3, KEY, t, 200, 5, 1);
      expect(value).toBeGreaterThanOrEqual(4);
      expect(value).toBeLessThanOrEqual(6);
    }
    const edge = now - (now % 200) + 200;
    expect(noiseAt(3, KEY, edge - 0.001, 200, 5, 1)).toBeCloseTo(
      noiseAt(3, KEY, edge, 200, 5, 1),
      4
    );
  });

  it('시드나 키가 다르면 모양이 다르다', () => {
    const a = noiseAt(keyHash('scene-a'), KEY, 4321, 1000, 0, 1);
    expect(noiseAt(keyHash('scene-a'), KEY, 4321, 1000, 0, 1)).toBe(a);
    expect(noiseAt(keyHash('scene-a'), 'n2::speed', 4321, 1000, 0, 1)).not.toBe(a);
    expect(noiseAt(keyHash('scene-b'), KEY, 4321, 1000, 0, 1)).not.toBe(a);
  });
});

describe('hashedRandom · keyHash', () => {
  it('같은 입력은 같은 값이고 0 이상 1 미만이다', () => {
    expect(hashedRandom(1, 2, 3)).toBe(hashedRandom(1, 2, 3));
    expect(keyHash('a::b')).toBe(keyHash('a::b'));
    for (let i = 0; i < 100; i++) {
      const value = hashedRandom(i, keyHash(`k${i}`), i * 7);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
