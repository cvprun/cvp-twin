import {describe, expect, it} from 'vitest';

import {MeshBuilder, meshBounds} from '@/lib/twin/parametric/mesh';

/** 법선이 전부 단위 길이인지. 어긋나면 조명이 파트마다 다르게 붙는다. */
function normalsAreUnit(normals: Float32Array): boolean {
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (Math.abs(length - 1) > 1e-4) {
      return false;
    }
  }
  return true;
}

/** 삼각형이 바깥을 향하는지 — 감김 순서와 법선의 부호가 맞는지 본다. */
function windingMatchesNormals(mesh: {positions: Float32Array; normals: Float32Array}) {
  const {positions: p, normals: n} = mesh;
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3] - p[i];
    const ay = p[i + 4] - p[i + 1];
    const az = p[i + 5] - p[i + 2];
    const bx = p[i + 6] - p[i];
    const by = p[i + 7] - p[i + 1];
    const bz = p[i + 8] - p[i + 2];
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    const len = Math.hypot(cx, cy, cz);
    if (len < 1e-9) {
      continue; // 퇴화 삼각형(원기둥 중심 팬 등)은 판정하지 않는다
    }
    const dot = (cx * n[i] + cy * n[i + 1] + cz * n[i + 2]) / len;
    if (dot < 0.2) {
      return false;
    }
  }
  return true;
}

describe('MeshBuilder.box', () => {
  it('상자 하나는 12 삼각형이다', () => {
    const mesh = new MeshBuilder().box(2, 1, 3).finish();
    expect(mesh.positions.length / 3).toBe(36);
  });

  it('치수와 중심이 경계 상자로 그대로 나온다', () => {
    const mesh = new MeshBuilder().box(2, 1, 3, {at: [5, 0.5, -1]}).finish();
    const bounds = meshBounds(mesh);

    expect(bounds.w).toBeCloseTo(2);
    expect(bounds.h).toBeCloseTo(1);
    expect(bounds.d).toBeCloseTo(3);
    expect(bounds.min[1]).toBeCloseTo(0);
  });

  // 감김이 뒤집힌 면은 뒷면 컬링에서 사라진다. 설비 한 면이 통째로 비는 형태라
  // 눈으로도 늦게 발견된다.
  it('모든 면이 바깥을 향한다', () => {
    const mesh = new MeshBuilder().box(2, 1, 3).finish();
    expect(windingMatchesNormals(mesh)).toBe(true);
  });

  it('회전한 상자도 법선이 함께 돈다', () => {
    const mesh = new MeshBuilder().box(2, 1, 1, {rotation: {y: Math.PI / 2}}).finish();
    const bounds = meshBounds(mesh);

    // 90° 돌렸으니 X 폭과 Z 깊이가 뒤바뀐다.
    expect(bounds.w).toBeCloseTo(1);
    expect(bounds.d).toBeCloseTo(2);
    expect(windingMatchesNormals(mesh)).toBe(true);
    expect(normalsAreUnit(mesh.normals)).toBe(true);
  });
});

describe('MeshBuilder.cylinder', () => {
  it('반지름과 높이가 경계 상자와 맞는다', () => {
    const mesh = new MeshBuilder().cylinder(0.5, 0.5, 2, {segments: 32}).finish();
    const bounds = meshBounds(mesh);

    expect(bounds.w).toBeCloseTo(1, 1);
    expect(bounds.h).toBeCloseTo(2);
    expect(bounds.d).toBeCloseTo(1, 1);
  });

  it('옆면 법선이 단위 길이다', () => {
    const mesh = new MeshBuilder().cylinder(0.3, 0.3, 1).finish();
    expect(normalsAreUnit(mesh.normals)).toBe(true);
  });

  // 원뿔대의 옆면 법선이 수직이면 호퍼·사일로 뚜껑에서 빛이 어긋난다.
  it('원뿔대는 기울기가 법선에 반영된다', () => {
    const mesh = new MeshBuilder()
      .cylinder(0, 1, 1, {segments: 4, caps: false})
      .finish();

    // 45° 경사면이므로 Y 성분이 0 이 아니어야 한다.
    let sawTilt = false;
    for (let i = 0; i < mesh.normals.length; i += 3) {
      if (Math.abs(mesh.normals[i + 1]) > 0.3) {
        sawTilt = true;
      }
    }
    expect(sawTilt).toBe(true);
    expect(normalsAreUnit(mesh.normals)).toBe(true);
  });

  it('바깥을 향한다', () => {
    const mesh = new MeshBuilder().cylinder(0.4, 0.4, 1, {segments: 12}).finish();
    expect(windingMatchesNormals(mesh)).toBe(true);
  });
});

describe('MeshBuilder.arcBand', () => {
  it('90° 호는 사분면 하나를 채운다', () => {
    const mesh = new MeshBuilder().arcBand(1, 2, 0.2, 90, {segments: 16}).finish();
    const bounds = meshBounds(mesh);

    // 0°→90° 는 +X 에서 +Z 로 도는 구간이라 폭·깊이 모두 바깥 반지름까지 간다.
    expect(bounds.w).toBeCloseTo(2, 1);
    expect(bounds.d).toBeCloseTo(2, 1);
    expect(bounds.h).toBeCloseTo(0.2);
  });

  it('법선이 단위 길이고 바깥을 향한다', () => {
    const mesh = new MeshBuilder().arcBand(1, 1.6, 0.15, 90, {segments: 8}).finish();
    expect(normalsAreUnit(mesh.normals)).toBe(true);
    expect(windingMatchesNormals(mesh)).toBe(true);
  });
});

describe('MeshBuilder.extrude', () => {
  it('사각 단면 압출은 상자와 같은 크기가 된다', () => {
    const mesh = new MeshBuilder()
      .extrude(
        [
          [0, 0],
          [2, 0],
          [2, 1],
          [0, 1],
        ],
        3
      )
      .finish();
    const bounds = meshBounds(mesh);

    expect(bounds.w).toBeCloseTo(2);
    expect(bounds.h).toBeCloseTo(1);
    expect(bounds.d).toBeCloseTo(3);
    expect(windingMatchesNormals(mesh)).toBe(true);
  });

  it('점이 셋 미만이면 아무것도 만들지 않는다', () => {
    const mesh = new MeshBuilder()
      .extrude(
        [
          [0, 0],
          [1, 0],
        ],
        1
      )
      .finish();
    expect(mesh.positions.length).toBe(0);
  });
});

describe('재질 그룹', () => {
  it('연속된 같은 재질은 한 그룹으로 묶인다', () => {
    const mesh = new MeshBuilder()
      .box(1, 1, 1, {material: 'frame'})
      .box(1, 1, 1, {at: [2, 0, 0], material: 'frame'})
      .box(1, 1, 1, {at: [4, 0, 0], material: 'belt'})
      .finish();

    expect(mesh.groups.map(g => g.material)).toEqual(['frame', 'belt']);
    expect(mesh.groups[0].count).toBe(72);
    expect(mesh.groups[1].count).toBe(36);
  });

  // 그룹이 정점 전부를 덮지 않으면 덮이지 않은 삼각형이 아무 재질도 못 받는다.
  it('그룹이 전체 정점을 빈틈없이 덮는다', () => {
    const mesh = new MeshBuilder()
      .box(1, 1, 1, {material: 'metal'})
      .cylinder(0.2, 0.2, 1, {material: 'accent', segments: 6})
      .box(1, 1, 1, {material: 'metal'})
      .finish();

    const total = mesh.positions.length / 3;
    let cursor = 0;
    for (const group of mesh.groups) {
      expect(group.start).toBe(cursor);
      cursor += group.count;
    }
    expect(cursor).toBe(total);
  });
});

describe('meshBounds', () => {
  it('빈 메시는 0 크기다', () => {
    expect(meshBounds(new MeshBuilder().finish())).toEqual({
      w: 0,
      h: 0,
      d: 0,
      min: [0, 0, 0],
    });
  });
});

describe('MeshBuilder.screen', () => {
  it('screen 재질 상자와 앞면 사각형을 함께 기록한다', () => {
    const mesh = new MeshBuilder().screen(1.6, 0.9, {at: [0, 2, 0.5]}).finish();
    expect(mesh.groups).toEqual([{start: 0, count: 36, material: 'screen'}]);
    expect(mesh.screens).toHaveLength(1);
    const [rect] = mesh.screens!;
    expect(rect.width).toBe(1.6);
    expect(rect.height).toBe(0.9);
    expect(rect.right).toEqual([1, 0, 0]);
    expect(rect.up).toEqual([0, 1, 0]);
    // 앞면은 상자 표면(z = 0.5 + 0.01)보다 2 mm 앞 — 같은 평면이면 z-fight 로 깜빡인다.
    expect(rect.center[0]).toBeCloseTo(0, 6);
    expect(rect.center[1]).toBeCloseTo(2, 6);
    expect(rect.center[2]).toBeCloseTo(0.512, 6);
  });

  it('회전을 주면 기저 벡터가 함께 돈다', () => {
    const mesh = new MeshBuilder()
      .screen(1, 1, {at: [0, 1, 0], rotation: {y: Math.PI / 2}})
      .finish();
    const [rect] = mesh.screens!;
    // +Y 로 90° 돌리면 앞면이 +X 를 본다.
    expect(rect.center[0]).toBeCloseTo(0.012, 6);
    expect(rect.right[2]).toBeCloseTo(-1, 6);
    expect(rect.up).toEqual([0, 1, 0]);
  });

  it('화면이 없는 메시는 screens 를 싣지 않는다', () => {
    const mesh = new MeshBuilder().box(1, 1, 1).finish();
    expect(mesh.screens).toBeUndefined();
  });
});

describe('MeshBuilder.environment', () => {
  it('선언하지 않으면 산출물에 필드가 없다', () => {
    const mesh = new MeshBuilder().box(1, 1, 1).finish();
    expect(mesh.environment).toBeUndefined();
  });

  it('선언한 명세를 그대로 싣는다', () => {
    const mesh = new MeshBuilder()
      .box(1, 1, 1)
      .environment({gizmo: true, backdrop: {radius: 300}})
      .finish();
    expect(mesh.environment).toEqual({gizmo: true, backdrop: {radius: 300}});
  });

  // 두 번째 호출이 첫 번째를 조용히 덮으면, 파라미터 분기를 잘못 짠 빌더가
  // 테스트를 통과해 버린다.
  it('두 번 부르면 던진다', () => {
    const builder = new MeshBuilder().environment({gizmo: true});
    expect(() => builder.environment({gizmo: false})).toThrow();
  });
});

describe('MeshBuilder 의 둥근 파트', () => {
  const cases = {
    bevelBox: () =>
      new MeshBuilder().bevelBox(2, 1, 3, {bevel: 0.1, rotation: {y: 0.4}}),
    lathe: () =>
      new MeshBuilder().lathe(
        [
          [0, 0],
          [0.5, 0],
          [0.5, 1],
          [0.6, 1],
          [0.6, 1.1],
          [0, 1.4],
        ],
        {rotation: {x: 0.3}}
      ),
    sphere: () => new MeshBuilder().sphere(0.5, {at: [1, 2, 3]}),
    torus: () => new MeshBuilder().torus(1, 0.2, {rotation: {z: Math.PI / 2}}),
    cylinderBetween: () =>
      new MeshBuilder().cylinderBetween([0, 0, 0], [1, 2, -1], 0.1),
    beam: () => new MeshBuilder().beam([0, 0, 0], [-1, 1, 2], 0.1),
  };

  for (const [name, make] of Object.entries(cases)) {
    it(`${name}: 법선이 단위이고 면이 바깥을 향한다`, () => {
      const mesh = make().finish();
      expect(mesh.positions.length).toBeGreaterThan(0);
      expect(normalsAreUnit(mesh.normals)).toBe(true);
      expect(windingMatchesNormals(mesh)).toBe(true);
    });
  }

  it('bevelBox 는 상자와 같은 경계를 갖는다', () => {
    const bounds = meshBounds(
      new MeshBuilder().bevelBox(2, 1, 3, {at: [0, 0.5, 0]}).finish()
    );
    expect(bounds.w).toBeCloseTo(2);
    expect(bounds.h).toBeCloseTo(1);
    expect(bounds.d).toBeCloseTo(3);
    expect(bounds.min[1]).toBeCloseTo(0);
  });

  it('bevel 이 0 이면 상자 하나다', () => {
    const mesh = new MeshBuilder().bevelBox(1, 1, 1, {bevel: 0}).finish();
    expect(mesh.positions.length / 3).toBe(36);
  });

  it('cylinderBetween 은 두 점 사이에 놓인다', () => {
    const bounds = meshBounds(
      new MeshBuilder().cylinderBetween([0, 1, 0], [0, 1, 4], 0.1).finish()
    );
    expect(bounds.d).toBeCloseTo(4);
    expect(bounds.min[2]).toBeCloseTo(0);
    expect(bounds.min[1]).toBeCloseTo(0.9);
  });

  it('beam 은 두 점이 같으면 아무것도 그리지 않는다', () => {
    const mesh = new MeshBuilder().beam([1, 1, 1], [1, 1, 1], 0.1).finish();
    expect(mesh.positions.length).toBe(0);
  });

  it('sphere 는 지름만큼의 경계를 갖는다', () => {
    const bounds = meshBounds(
      new MeshBuilder().sphere(0.5, {at: [0, 0.5, 0]}).finish()
    );
    expect(bounds.h).toBeCloseTo(1);
    expect(bounds.min[1]).toBeCloseTo(0);
  });
});
