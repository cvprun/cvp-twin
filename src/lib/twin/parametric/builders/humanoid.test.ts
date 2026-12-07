import {describe, expect, it} from 'vitest';

import {MeshBuilder, meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshBounds} from '@/lib/twin/parametric/types';

import {
  PHYSIQUE_OPTIONS,
  POSE_OPTIONS,
  buildHumanoid,
  personEyeHeight,
} from '@/lib/twin/parametric/builders/humanoid';
import supervisor from '@/lib/twin/parametric/builders/supervisor';
import technician from '@/lib/twin/parametric/builders/technician';
import visitor from '@/lib/twin/parametric/builders/visitor';
import worker from '@/lib/twin/parametric/builders/worker';

const PEOPLE = [worker, supervisor, technician, visitor];

function boundsOf(
  builder: (typeof PEOPLE)[number],
  overrides: Record<string, number | boolean | string>
): MeshBounds {
  const params = Object.fromEntries(
    Object.entries(builder.params).map(([key, def]) => [key, def.default])
  );
  return meshBounds(builder.build({...params, ...overrides}));
}

describe('humanoid', () => {
  it('역할 빌더 넷이 person 카테고리와 travel 채널을 공유한다', () => {
    for (const builder of PEOPLE) {
      expect(builder.category).toBe('person');
      expect(builder.anim).toEqual([{name: 'position', kind: 'travel'}]);
      expect(Object.keys(builder.params)).toEqual([
        'stature',
        'physique',
        'pose',
        'helmet',
        'vest',
        // travel 채널을 가진 빌더의 공용 순찰 파라미터. 바인딩이 없을 때 스스로
        // 오가고, 값이 오면 물러난다.
        'patrol',
        'patrolDistance',
      ]);
    }
  });

  // 발바닥이 y = 0 이다. 자세를 바꾸면 다리가 엉덩이를 축으로 도는데, 축이 위에
  // 있으므로 발은 올라갈 뿐 내려가지 않아야 한다 — 어느 자세든 바닥을 뚫지 않는다.
  it('자세·체격 조합 전부에서 바닥 위에 선다', () => {
    for (const builder of PEOPLE) {
      for (const pose of POSE_OPTIONS) {
        for (const physique of PHYSIQUE_OPTIONS) {
          for (const stature of [1.4, 1.75, 2.1]) {
            const bounds = boundsOf(builder, {pose, physique, stature});
            expect(
              bounds.min[1],
              `${builder.id} ${pose} ${physique} ${stature}`
            ).toBeGreaterThan(-0.01);
          }
        }
      }
    }
  });

  it('서 있을 때 발바닥이 정확히 바닥에 닿는다', () => {
    const bounds = boundsOf(worker, {pose: 'standing'});
    expect(bounds.min[1]).toBeCloseTo(0, 3);
  });

  // 키 파라미터가 곧 신장이다. 안전모를 벗기면 정수리가 키와 같고, 쓰면 모자
  // 높이만큼만 더 높다.
  it('키 파라미터가 실제 높이를 정한다', () => {
    for (const stature of [1.5, 1.75, 2.0]) {
      const bare = boundsOf(worker, {stature, helmet: false, pose: 'standing'});
      expect(bare.h).toBeCloseTo(stature, 2);
      const capped = boundsOf(worker, {stature, helmet: true, pose: 'standing'});
      expect(capped.h).toBeGreaterThan(stature);
      expect(capped.h).toBeLessThan(stature * 1.08);
    }
  });

  it('체격이 어깨 너비(Z 폭)를 바꾼다', () => {
    const slim = boundsOf(worker, {physique: 'slim', pose: 'standing'});
    const broad = boundsOf(worker, {physique: 'broad', pose: 'standing'});
    expect(broad.d).toBeGreaterThan(slim.d);
  });

  // travel 채널은 노드를 로컬 +X 로 옮긴다. 정면이 +X 라야 걷는 방향과 얼굴이
  // 맞는다 — 지시 자세는 오른팔을 앞으로 뻗으므로 +X 쪽으로 길어져야 한다.
  it('정면이 +X 다', () => {
    const standing = boundsOf(supervisor, {pose: 'standing'});
    const pointing = boundsOf(supervisor, {pose: 'pointing'});
    const frontStanding = standing.min[0] + standing.w;
    const frontPointing = pointing.min[0] + pointing.w;
    expect(frontPointing).toBeGreaterThan(frontStanding + 0.2);
  });

  it('눈높이는 키의 0.93 배이고 머리 안에 있다', () => {
    const stature = 1.75;
    expect(personEyeHeight(stature)).toBeCloseTo(1.6275, 4);
    // 머리는 0.87H 부터 1.0H 까지다.
    expect(personEyeHeight(stature)).toBeGreaterThan(0.87 * stature);
    expect(personEyeHeight(stature)).toBeLessThan(stature);
  });

  it('복장 옵션이 정점을 더한다(조끼·공구 벨트·태블릿)', () => {
    const base = {
      helmet: 'metal',
      vest: 'warning',
      torso: 'cloth',
      sleeves: 'cloth',
      legs: 'cloth',
      toolBelt: false,
      handheld: 'none',
    } as const;
    const params = {stature: 1.75, physique: 'regular', pose: 'standing', helmet: true};
    const count = (vest: boolean, toolBelt: boolean, handheld: 'none' | 'tablet') => {
      const mesh = new MeshBuilder();
      buildHumanoid(mesh, {...params, vest}, {...base, toolBelt, handheld});
      return mesh.finish().positions.length;
    };
    const plain = count(false, false, 'none');
    expect(count(true, false, 'none')).toBeGreaterThan(plain);
    expect(count(false, true, 'none')).toBeGreaterThan(plain);
    expect(count(false, false, 'tablet')).toBeGreaterThan(plain);
  });
});
