import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';

import controlCabinet from '@/lib/twin/parametric/builders/control-cabinet';
import weldPowerSource from '@/lib/twin/parametric/builders/weld-power-source';
import wirePailPack from '@/lib/twin/parametric/builders/wire-pail-pack';

describe('control-cabinet', () => {
  const base = {doors: 2, height: 2, depth: 0.6, aircon: true, beacon: true};

  // 폭이 아니라 문 개수를 받는 것이 이 함체의 규약이다 — 실물이 800 mm 짝의
  // 배수로 조립된다. 문 수와 폭이 어긋나면 파라미터가 거짓말을 하는 셈이다.
  it('문 개수가 폭을 정한다', () => {
    const widths = [1, 2, 3, 4].map(
      doors => meshBounds(controlCabinet.build({...base, doors})).d
    );
    for (let i = 1; i < widths.length; i++) {
      expect(widths[i] - widths[i - 1]).toBeCloseTo(0.8, 5);
    }
  });

  it('에어컨과 경광등을 끄면 발자국과 높이가 줄어든다', () => {
    const full = meshBounds(controlCabinet.build(base));
    const bare = meshBounds(
      controlCabinet.build({...base, aircon: false, beacon: false})
    );
    expect(bare.d).toBeLessThan(full.d);
    expect(bare.h).toBeLessThan(full.h);
  });

  it('치수 극단에서도 바닥에 선다', () => {
    for (const doors of [1, 4]) {
      for (const height of [1.2, 2.6]) {
        for (const depth of [0.3, 1.2]) {
          const bounds = meshBounds(
            controlCabinet.build({...base, doors, height, depth})
          );
          expect(bounds.min[1], `${doors}/${height}/${depth}`).toBeGreaterThan(-0.05);
        }
      }
    }
  });
});

describe('weld-power-source', () => {
  const base = {
    depth: 0.9,
    width: 0.6,
    height: 0.9,
    feeder: true,
    cylinder: true,
    cart: true,
  };

  // 병은 규격품이라 함체 높이와 무관하게 제 높이를 가진다. 낮은 용접기에 병을
  // 세우면 전체 높이는 병이 정한다.
  it('가스 실린더가 전체 높이를 정한다', () => {
    const withBottle = meshBounds(weldPowerSource.build({...base, height: 0.6}));
    const without = meshBounds(
      weldPowerSource.build({...base, height: 0.6, cylinder: false})
    );
    expect(withBottle.h).toBeGreaterThan(without.h);
    expect(withBottle.min[1] + withBottle.h).toBeGreaterThan(1.4);
  });

  // 데크 밖에 세운 병은 허공에 뜬다. 병이 데크 X 구간 안에 있는지로 본다.
  it('병이 데크 위에 앉는다', () => {
    for (const cart of [false, true]) {
      const mesh = weldPowerSource.build({...base, cart});
      let deckMinX = Infinity;
      let bodyMinX = Infinity;
      for (let i = 0; i < mesh.positions.length; i += 3) {
        const [x, y] = [mesh.positions[i], mesh.positions[i + 1]];
        deckMinX = Math.min(deckMinX, x);
        if (y > 0.6) {
          bodyMinX = Math.min(bodyMinX, x);
        }
      }
      // 병(0.6 m 위에 있는 가장 뒤쪽 정점)은 데크 앞 끝보다 안쪽이어야 한다.
      expect(bodyMinX, `cart=${cart}`).toBeGreaterThanOrEqual(deckMinX);
    }
  });

  it('부속을 끄면 정점이 줄어든다', () => {
    const full = weldPowerSource.build(base).positions.length;
    for (const off of [{feeder: false}, {cylinder: false}, {cart: false}]) {
      expect(weldPowerSource.build({...base, ...off}).positions.length).toBeLessThan(
        full
      );
    }
  });

  it('치수 극단에서도 바닥에 선다', () => {
    for (const depth of [0.4, 1.6]) {
      for (const height of [0.5, 1.6]) {
        for (const cart of [false, true]) {
          const bounds = meshBounds(
            weldPowerSource.build({...base, depth, height, cart})
          );
          expect(bounds.min[1], `${depth}/${height}/${cart}`).toBeGreaterThan(-0.05);
        }
      }
    }
  });
});

describe('wire-pail-pack', () => {
  const base = {diameter: 0.6, height: 1.2, count: 2, hood: true, conduit: true};

  it('개수가 늘면 +X 로 나열된다', () => {
    const widths = [1, 2, 4, 6].map(
      count => meshBounds(wirePailPack.build({...base, count})).w
    );
    for (let i = 1; i < widths.length; i++) {
      expect(widths[i]).toBeGreaterThan(widths[i - 1]);
    }
    // 통 하나가 늘 때마다 지름 + 틈만큼 자란다.
    expect(widths[1] - widths[0]).toBeCloseTo(0.68, 5);
  });

  it('후드가 높이를 더한다', () => {
    const hooded = meshBounds(wirePailPack.build({...base, conduit: false}));
    const bare = meshBounds(wirePailPack.build({...base, hood: false, conduit: false}));
    expect(hooded.h).toBeGreaterThan(bare.h);
    expect(bare.h).toBeCloseTo(base.height, 1);
  });

  it('치수 극단에서도 바닥에 앉는다', () => {
    for (const diameter of [0.3, 1]) {
      for (const height of [0.5, 2]) {
        for (const count of [1, 6]) {
          const bounds = meshBounds(
            wirePailPack.build({...base, diameter, height, count})
          );
          expect(bounds.min[1], `${diameter}/${height}/${count}`).toBeGreaterThan(
            -0.05
          );
        }
      }
    }
  });
});
