import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/** 벤드를 이루는 마디 수. 더 늘려도 이 축척에서는 실루엣이 같다. */
const BEND_LINKS = 7;

/**
 * 케이블 베어(드래그 체인).
 *
 * 주행 방향은 +X, 고정단이 -X 끝이다. 하부 스트랜드가 벤드에서 되접혀 상부로
 * 돌아오고, 상부 끝이 이동단(캐리지)에 물린다.
 *
 * **벤드는 이동단의 절반 속도로 움직인다** — 체인 길이가 일정하므로
 * `(벤드−고정단) + (벤드−이동단) = 일정`, 즉 `bendX = (pMax + p) / 2` 다.
 * 이 식 하나가 이 설비의 전부고, 벤드를 이동단에 붙여 그리면 체인이 늘었다 줄었다
 * 하는 물건으로 보인다.
 *
 * 마디는 검은 수지 측판 두 장과 알루미늄 가로대 하나로 짠다. 가로대는 루프 바깥쪽에
 * 한 마디 걸러 하나씩 달려, 위에서 보면 하부 스트랜드 안으로 주황 · 회색 케이블이 보인다.
 * 마디 수는 이동단 위치와 무관하게 늘 같다(체인 길이가 일정하므로).
 */
const cableChain: ParametricBuilder = {
  id: 'cable-chain',
  nameKey: 'cableChain',
  category: 'infrastructure',
  tags: ['cable', 'chain', 'drag-chain', 'energy-chain', 'automation'],
  anim: [{name: 'carriage', kind: 'lift'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 0.6,
      max: 20,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.15,
      min: 0.04,
      max: 0.6,
      step: 0.01,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.09,
      min: 0.03,
      max: 0.3,
      step: 0.01,
      unit: 'm',
    },
    carriage: {
      kind: 'number',
      labelKey: 'carriage',
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
    },
    trough: {kind: 'boolean', labelKey: 'trough', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 4);
    const width = num(params.width, 0.15);
    const linkH = num(params.height, 0.09);
    const carriage = Math.min(1, Math.max(0, num(params.carriage, 0.5)));
    const trough = bool(params.trough, true);

    const mesh = new MeshBuilder();

    const floorT = trough ? 0.02 : 0;
    const lowerY = floorT + linkH / 2;
    // 두 스트랜드 사이 간격이 곧 벤드 지름이다. 마디 높이보다 넉넉해야 벤드에서
    // 마디끼리 파고들지 않는다.
    const gap = linkH + Math.max(0.03, linkH * 0.4);
    const upperY = lowerY + gap;
    const bendR = gap / 2;
    const bendY = (lowerY + upperY) / 2;

    const hx = length / 2;
    const fixedX = -hx + 0.08;
    // 이동단의 최대 위치에서 벤드 바깥면이 주행 구간을 넘지 않게 잡는다.
    const movingMax = hx - 0.08 - bendR;
    const movingX = fixedX + carriage * Math.max(0, movingMax - fixedX);
    const bendX = (movingMax + movingX) / 2;

    const lowerRun = Math.max(0, bendX - fixedX);
    const upperRun = Math.max(0, bendX - movingX);
    // 두 스트랜드의 합은 이동단 위치와 무관하다(movingMax − fixedX). 마디 수를 이 합에서
    // 정하고 스트랜드에 나눠 주어, 이동단이 어디에 있든 마디 수가 정확히 같게 한다.
    const totalRun = Math.max(0, movingMax - fixedX);
    const pitch = Math.max(linkH * 1.15, totalRun / 70);
    const total = Math.max(0, Math.round(totalRun / pitch));
    const lowerCount = Math.min(total, Math.round(lowerRun / pitch));
    const upperCount = total - lowerCount;

    // 마디 하나 = 측판 둘 + (루프 바깥쪽) 가로대. `outward` 는 가로대가 붙는 쪽의 국소 +Y 부호.
    const plateT = Math.min(0.012, width * 0.15);
    const plateZ = width / 2 - plateT / 2;
    const barT = Math.min(0.012, linkH * 0.15);
    type Link = {x: number; y: number; len: number; rot: number; outward: number};
    const links: Link[] = [];
    for (let i = 0; i < lowerCount; i++) {
      const step = lowerRun / lowerCount;
      links.push({
        x: fixedX + (i + 0.5) * step,
        y: lowerY,
        len: step * 0.8,
        rot: 0,
        outward: -1,
      });
    }
    // 벤드 — 아래(하부 스트랜드)에서 +X 를 돌아 위(상부)로 올라간다.
    const arcPitch = ((Math.PI * bendR) / BEND_LINKS) * 1.2;
    for (let i = 0; i < BEND_LINKS; i++) {
      const a = ((BEND_LINKS - i - 0.5) / BEND_LINKS) * Math.PI;
      links.push({
        x: bendX + Math.sin(a) * bendR,
        y: bendY + Math.cos(a) * bendR,
        len: arcPitch,
        rot: -a,
        outward: 1,
      });
    }
    for (let i = 0; i < upperCount; i++) {
      const step = upperRun / upperCount;
      links.push({
        x: bendX - (i + 0.5) * step,
        y: upperY,
        len: step * 0.8,
        rot: 0,
        outward: 1,
      });
    }

    // 측판 — 마디 사이의 틈이 체인으로 읽히게 하는 유일한 단서라, 마디를 붙여 그리면
    // 단순한 막대가 된다.
    mesh.material('rubber');
    for (const link of links) {
      for (const zs of [1, -1]) {
        mesh.box(link.len, linkH, plateT, {
          at: [link.x, link.y, zs * plateZ],
          rotation: {z: link.rot},
        });
      }
    }
    // 가로대 — 체인 전체를 따라 한 마디 걸러 하나. 번호를 체인 전체에서 세므로 이동단이
    // 움직여도 가로대 수가 변하지 않는다.
    mesh.material('metal');
    links.forEach((link, k) => {
      if (k % 2 !== 0) {
        return;
      }
      const off = link.outward * (linkH / 2 - barT / 2);
      // 국소 +Y 를 회전한 방향으로 가로대를 민다.
      const nx = -Math.sin(link.rot) * off;
      const ny = Math.cos(link.rot) * off;
      mesh.box(link.len * 0.7, barT, width - plateT * 2, {
        at: [link.x + nx, link.y + ny, 0],
        rotation: {z: link.rot},
      });
    });

    // 케이블 — 체인 안을 따라 하부 · 벤드 · 상부로 이어지는 두 가닥. 주황은 서보 동력선,
    // 회색은 신호선의 흔한 피복색이다.
    const inner = width - plateT * 2;
    const cableR = Math.max(0.004, Math.min(linkH * 0.22, inner / 5));
    for (const [z, key] of [
      [-inner / 4, 'safety'],
      [inner / 4, 'housing'],
    ] as const) {
      mesh.material(key);
      const lowY = lowerY - linkH / 2 + barT + cableR;
      const highY = upperY - linkH / 2 + cableR;
      // 양 끝은 브래킷 판 속으로 조금 들인다 — 케이블이 판에 물린 것처럼 보이고, 이동단이
      // 끝까지 가서 상부 스트랜드가 0 이 되어도 토막이 사라지지 않아 정점 수가 일정하다.
      mesh.cylinderBetween([fixedX - 0.012, lowY, z], [bendX, lowY, z], cableR, {
        segments: 8,
        caps: false,
      });
      mesh.cylinderBetween([movingX - 0.012, highY, z], [bendX, highY, z], cableR, {
        segments: 8,
        caps: false,
      });
      // 벤드에서는 +X 쪽 반원으로 돈다. 토러스는 XZ 평면에 누우므로 Z(π/2) 로 세우고
      // Y(π/2) 로 돌려 XY 평면의 +X 반쪽에 놓는다.
      const loopR = (highY - lowY) / 2;
      if (loopR > 1e-3) {
        mesh.torus(loopR, cableR, {
          at: [bendX, (highY + lowY) / 2, z],
          rotation: {y: Math.PI / 2, z: Math.PI / 2},
          arc: 180,
          segments: 8,
          tubeSegments: 6,
        });
      }
    }

    // 양 끝 브래킷. 고정단은 바닥에, 이동단은 캐리지 쪽으로 판이 선다.
    // 브래킷은 마디보다 높다. 중심을 마디에 맞추면 바닥(또는 트로프 밑)을 뚫으므로
    // 아랫면을 기준으로 앉힌다.
    mesh.material('steel');
    const bracketH = linkH * 1.7;
    mesh.box(0.014, bracketH, width + 0.06, {
      at: [fixedX - 0.007, floorT + bracketH / 2, 0],
    });
    mesh.box(0.07, 0.012, width + 0.06, {at: [fixedX - 0.035, floorT + 0.006, 0]});
    mesh.box(0.014, bracketH, width + 0.06, {at: [movingX - 0.007, upperY, 0]});
    // 이동단 캐리지 — 기계의 움직이는 쪽을 대신하는 블록. 브래킷 판을 잡는 팔과 함께 그린다.
    mesh.box(0.07, 0.012, width + 0.06, {
      at: [movingX - 0.035, upperY + bracketH / 2 - 0.006, 0],
    });
    mesh.material('accent');
    mesh.bevelBox(0.1, 0.1, width + 0.06, {
      at: [movingX - 0.05, upperY + linkH * 0.85 + 0.05, 0],
      bevel: 0.01,
    });
    // 브래킷 볼트 — 판마다 둘.
    mesh.material('chrome');
    for (const [x, y] of [
      [fixedX - 0.016, floorT + bracketH * 0.7],
      [movingX - 0.016, upperY],
    ] as const) {
      for (const zs of [1, -1]) {
        mesh.box(0.006, 0.014, 0.014, {at: [x, y, zs * (width / 2 + 0.015)]});
      }
    }

    // 트로프 — 체인이 눕는 홈통. 바닥판과 측벽, 측벽 윗단을 안으로 접은 립.
    if (trough) {
      mesh.material('metal');
      mesh.box(length, floorT, width + 0.3, {at: [0, floorT / 2, 0]});
      const wallH = upperY + linkH * 0.6;
      const wallZ = width / 2 + 0.13;
      for (const zs of [1, -1]) {
        mesh.box(length, wallH, 0.025, {at: [0, wallH / 2, zs * wallZ]});
        mesh.box(length, 0.008, 0.03, {at: [0, wallH - 0.004, zs * (wallZ - 0.0275)]});
      }
      // 트로프 이음 — 2 m 마다 측벽 바깥의 이음판. 긴 홈통이 한 장으로 뽑힌 것처럼
      // 보이지 않게 한다.
      mesh.material('frame');
      const joints = Math.floor(length / 2);
      for (let i = 1; i <= joints; i++) {
        const x = -hx + i * 2;
        if (x > hx - 0.3) {
          break;
        }
        for (const zs of [1, -1]) {
          mesh.box(0.08, wallH * 0.8, 0.004, {
            at: [x, wallH * 0.45, zs * (wallZ + 0.0145)],
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default cableChain;
