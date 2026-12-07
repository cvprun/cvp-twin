import {describe, expect, it} from 'vitest';

import {MeshBuilder, meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData} from '@/lib/twin/parametric/types';

import {
  TOOL_OPTIONS,
  appendEndEffector,
  toolParam,
  toolSpan,
  type EffectorFrame,
  type ToolKind,
} from '@/lib/twin/parametric/builders/end-effector';

/** 아래(-Y)를 향해 매달린 도구. SCARA·델타·팔레타이저의 기본 자세다. */
function downwardFrame(scale = 1): EffectorFrame {
  return {
    at: [0, 1, 0],
    forward: [0, -1, 0],
    lateral: [1, 0, 0],
    rotation: {x: Math.PI},
    scale,
  };
}

function buildTool(tool: ToolKind, frame: EffectorFrame): MeshData {
  const mesh = new MeshBuilder();
  appendEndEffector(mesh, tool, frame);
  return mesh.finish();
}

function isFiniteArray(values: Float32Array): boolean {
  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i])) {
      return false;
    }
  }
  return true;
}

function normalsAreUnit(normals: Float32Array): boolean {
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (Math.abs(length - 1) > 1e-3) {
      return false;
    }
  }
  return true;
}

describe('toolParam', () => {
  it('전체 옵션을 담은 enum 정의를 만든다', () => {
    const def = toolParam('gripper');
    expect(def.kind).toBe('enum');
    if (def.kind === 'enum') {
      expect(def.options).toEqual(TOOL_OPTIONS);
      expect(def.options).toContain(def.default);
      expect(def.labelKey).toBe('tool');
    }
  });
});

describe('toolSpan', () => {
  it('모든 도구가 양수 길이를 갖고 배율에 비례한다', () => {
    for (const tool of TOOL_OPTIONS) {
      expect(toolSpan(tool, 1)).toBeGreaterThan(0);
      expect(toolSpan(tool, 2)).toBeCloseTo(toolSpan(tool, 1) * 2, 10);
    }
  });

  // 바닥 리밋이 이 값으로 관절각을 접는다. 실제 메시가 이보다 길면 팔을 끝까지
  // 숙였을 때 도구가 바닥을 뚫는다.
  it('실제 메시가 선언한 길이를 넘지 않는다', () => {
    for (const tool of TOOL_OPTIONS) {
      if (tool === 'none') {
        continue;
      }
      const bounds = meshBounds(buildTool(tool, downwardFrame()));
      // 도구 뿌리가 y=1 에서 -Y 로 뻗으므로 최저점은 1 - span 위여야 한다.
      expect(bounds.min[1], tool).toBeGreaterThanOrEqual(1 - toolSpan(tool, 1) - 1e-6);
    }
  });
});

describe('appendEndEffector', () => {
  it('none 은 아무것도 그리지 않는다', () => {
    const mesh = buildTool('none', downwardFrame());
    expect(mesh.positions.length).toBe(0);
    expect(mesh.groups.length).toBe(0);
  });

  it.each(TOOL_OPTIONS.filter(tool => tool !== 'none'))(
    '%s 가 유한한 지오메트리를 만든다',
    tool => {
      const mesh = buildTool(tool, downwardFrame());
      expect(mesh.positions.length).toBeGreaterThan(0);
      expect(mesh.positions.length % 9).toBe(0);
      expect(mesh.normals.length).toBe(mesh.positions.length);
      expect(isFiniteArray(mesh.positions)).toBe(true);
      expect(normalsAreUnit(mesh.normals)).toBe(true);
    }
  );

  it.each(TOOL_OPTIONS.filter(tool => tool !== 'none'))(
    '%s 의 재질 그룹이 정점 전부를 덮는다',
    tool => {
      const mesh = buildTool(tool, downwardFrame());
      let cursor = 0;
      for (const group of mesh.groups) {
        expect(group.start).toBe(cursor);
        cursor += group.count;
      }
      expect(cursor).toBe(mesh.positions.length / 3);
    }
  );

  // 회전 계약 검증: 로컬 +Y 를 forward 로 보내는 회전이면 도구가 그 방향으로
  // 자란다. 수평(+X) 프레임에서 X 범위가 span 만큼, Y 는 도구 폭 수준이어야 한다.
  it('프레임 방향을 따라 도구가 자란다', () => {
    const frame: EffectorFrame = {
      at: [0, 0, 0],
      forward: [1, 0, 0],
      lateral: [0, 0, 1],
      rotation: {z: -Math.PI / 2},
      scale: 1,
    };
    const bounds = meshBounds(buildTool('welder', frame));
    const maxX = bounds.min[0] + bounds.w;
    expect(maxX).toBeGreaterThan(0.2);
    expect(maxX).toBeLessThanOrEqual(toolSpan('welder', 1) + 1e-6);
    expect(bounds.h).toBeLessThan(0.2);
  });

  it('배율이 도구 크기를 그대로 키운다', () => {
    const small = meshBounds(buildTool('gripper', downwardFrame(1)));
    const large = meshBounds(buildTool('gripper', downwardFrame(2)));
    expect(large.w).toBeCloseTo(small.w * 2, 6);
    expect(large.d).toBeCloseTo(small.d * 2, 6);
  });
});
