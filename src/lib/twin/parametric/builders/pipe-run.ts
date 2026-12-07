import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/** 스풀 한 본의 표준 길이(m). 실제 배관은 이 정도로 끊어 반입해 현장에서 잇는다. */
const SPOOL_LENGTH = 6;
const MAX_JOINTS = 5;

/** 서포트 간격(m)과, 길이 최대값(30m)에서 나오는 개수 상한. */
const SUPPORT_SPACING = 2.5;
const MAX_SUPPORTS = 13;

/**
 * 서포트 위에 얹힌 직관 배관 런과, 끝단의 선택적 90도 엘보.
 *
 * 길이 방향은 +X, 중심선 높이는 elevation, 바닥은 y = 0 이다. 배관은 한 본으로
 * 끝나는 법이 없어서 이음 플랜지 자리를 길이에서 계산해 둔다 — 같은 런을 여러 개
 * 이어 붙여도 스풀 경계가 일정한 간격으로 맞는다.
 */
const pipeRun: ParametricBuilder = {
  id: 'pipe-run',
  nameKey: 'pipeRun',
  category: 'infrastructure',
  tags: ['pipe', 'process', 'utility', 'plumbing'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 0.3,
      max: 30,
      step: 0.1,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.15,
      min: 0.02,
      max: 1,
      step: 0.01,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 2.2,
      min: 0,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    elbow: {kind: 'boolean', labelKey: 'elbow', default: false},
    supports: {kind: 'boolean', labelKey: 'supports', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 4);
    const diameter = num(params.diameter, 0.15);
    const elevation = num(params.elevation, 2.2);
    const elbow = bool(params.elbow, false);
    const supports = bool(params.supports, true);

    const mesh = new MeshBuilder();
    const radius = diameter / 2;
    const alongX = {z: Math.PI / 2};
    const endX = length / 2;

    // 바닥과의 간섭을 정하는 것은 관이 아니라 관보다 넓은 플랜지다. elevation 이
    // 0 이면 아래 절반이 바닥을 뚫으므로 플랜지 반경만큼 들어 올려, 받침목 위에
    // 뉘어 놓은 배관으로 읽히게 한다.
    const faceRadius = radius * 1.7 + 0.02;
    const axisY = Math.max(elevation, faceRadius + 0.02);

    mesh.material('metal').cylinder(radius, radius, length, {
      at: [0, axisY, 0],
      rotation: alongX,
      segments: 20,
    });

    // 플랜지 자리를 먼저 모아 둔다. 한 벌씩 그리면 accent(면)와 metal(볼트)을
    // 번갈아 오가느라 긴 런에서 드로우 그룹만 수십 개로 쪼개진다.
    const flanges: {x: number; y: number; upright: boolean}[] = [
      {x: -endX + 0.016, y: axisY, upright: false},
    ];
    if (!elbow) {
      flanges.push({x: endX - 0.016, y: axisY, upright: false});
    }
    const joints = Math.min(MAX_JOINTS, Math.floor(length / SPOOL_LENGTH));
    for (let i = 1; i <= joints; i++) {
      const x = -endX + i * SPOOL_LENGTH;
      // 끝단 플랜지와 겹칠 자리면 이음을 세우지 않는다.
      if (x > endX - 0.4) {
        break;
      }
      flanges.push(
        {x: x - 0.02, y: axisY, upright: false},
        {x: x + 0.02, y: axisY, upright: false}
      );
    }

    // 유체 식별 색 띠. 배관은 띠 하나로 무슨 유체인지 읽는 설비여서, 회색 관만
    // 놓으면 파이프가 아니라 봉으로 보인다.
    if (length > 1.2) {
      mesh.material('warning').cylinder(radius + 0.005, radius + 0.005, 0.12, {
        at: [-endX + 0.6, axisY, 0],
        rotation: alongX,
        segments: 20,
        caps: false,
      });
    }

    if (supports) {
      const count = Math.min(
        MAX_SUPPORTS,
        Math.max(2, Math.floor(length / SUPPORT_SPACING) + 1)
      );
      const inset = Math.min(0.14, length / 8);
      const cradle = Math.max(0.3, diameter + 0.18);
      const postTop = axisY - radius - 0.06;
      for (let i = 0; i < count; i++) {
        const shift = i === 0 ? inset : i === count - 1 ? -inset : 0;
        const x = -endX + (length * i) / (count - 1) + shift;
        if (postTop > 0.2) {
          mesh.material('frame');
          mesh.box(0.075, postTop, 0.075, {at: [x, postTop / 2, 0]});
          mesh.box(0.14, 0.05, cradle, {at: [x, postTop + 0.025, 0]});
          mesh.material('metal').box(0.24, 0.014, 0.24, {at: [x, 0.007, 0]});
        } else {
          // 낮게 깔린 배관은 기둥이 설 자리가 없어 받침목(슬리퍼) 위에 앉는다.
          const height = Math.max(0.03, axisY - radius);
          mesh.material('frame').box(0.16, height, cradle, {at: [x, height / 2, 0]});
        }
        // U 클램프. 관을 단순히 얹어 두면 무엇이 잡고 있는지 실루엣에 남지 않는다.
        mesh.material('accent');
        for (const zs of [1, -1]) {
          mesh.box(0.05, diameter * 0.85, 0.018, {
            at: [x, axisY, zs * (radius + 0.014)],
          });
        }
        mesh.box(0.05, 0.018, diameter + 0.06, {at: [x, axisY + radius + 0.013, 0]});
      }
    }

    if (elbow) {
      // arcBand 로도 호는 그려지지만 단면이 사각이라 원관 끝에 덕트가 붙은 것처럼
      // 읽힌다. 짧은 원기둥을 호를 따라 잇는 마이터 벤드는 단면이 원으로 남고
      // 실제 제작 방식과도 같아 이쪽을 골랐다.
      const bendRadius = Math.max(diameter * 1.5, radius + 0.06);
      const centreY = axisY + bendRadius;
      const steps = 5;
      // 마디를 호 길이보다 조금 길게 잡아야 바깥쪽 이음매에 틈이 보이지 않는다.
      const stepLength = ((bendRadius * Math.PI) / 2 / steps) * 1.15;
      mesh.material('metal');
      for (let i = 0; i < steps; i++) {
        const a = ((i + 0.5) / steps) * (Math.PI / 2);
        mesh.cylinder(radius, radius, stepLength, {
          at: [endX + Math.sin(a) * bendRadius, centreY - Math.cos(a) * bendRadius, 0],
          rotation: {z: a - Math.PI / 2},
          segments: 16,
          caps: false,
        });
      }
      const riserX = endX + bendRadius;
      const riserHeight = Math.max(0.4, diameter * 2);
      mesh.cylinder(radius, radius, riserHeight, {
        at: [riserX, centreY + riserHeight / 2, 0],
        segments: 16,
        caps: false,
      });
      // 열린 관 끝은 미시공으로 읽힌다. 블라인드 플랜지로 막아 둔다.
      flanges.push({x: riserX, y: centreY + riserHeight + 0.014, upright: true});
    }

    const boltRing = faceRadius * 0.72;
    const boltSize = Math.min(0.028, Math.max(0.012, radius * 0.34));
    mesh.material('accent');
    for (const f of flanges) {
      mesh.cylinder(faceRadius, faceRadius, 0.028, {
        at: [f.x, f.y, 0],
        rotation: f.upright ? undefined : alongX,
        segments: 16,
      });
    }
    // 볼트 육각 머리는 상자로 근사한다. 원기둥으로 두면 플랜지 한 벌이 파이프
    // 본체보다 무거워진다.
    mesh.material('metal');
    for (const f of flanges) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const u = Math.cos(a) * boltRing;
        const v = Math.sin(a) * boltRing;
        mesh.box(f.upright ? boltSize : 0.042, f.upright ? 0.042 : boltSize, boltSize, {
          at: f.upright ? [f.x + u, f.y, v] : [f.x, f.y + u, v],
        });
      }
    }

    return mesh.finish();
  },
};

export default pipeRun;
