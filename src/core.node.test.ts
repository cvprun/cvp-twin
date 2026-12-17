import {describe, expect, it} from 'vitest';

import {
  PARAMETRIC_BUILDERS,
  buildParametric,
  builtinTwinAssets,
  createTwinNode,
  defaultParams,
  defaultTwinNodes,
  evaluateBinding,
  parseScenario,
  parseTwinDocument,
  scenarioValuesAt,
  serializeTwinDocument,
  twinDocumentSchema,
  twinScenarioCreateSchema,
} from '@/core';

/**
 * `@cvprun/twin/core` 를 DOM 이 없는 곳(Node · Worker)에서 돌린다. 경계 시험(`boundary.test.ts`)은 소스의 글자를
 * 읽어 DOM 전역과 패키지를 보고, 이 시험은 실제로 가져와 돌려 본다. vitest 의 `core-node` 프로젝트(환경 node,
 * 준비 파일 없음)에서 돈다.
 */
describe('core in Node', () => {
  it('DOM 이 없다', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
    expect(typeof navigator === 'undefined' || !('userAgentData' in navigator)).toBe(
      true
    );
  });

  it('내장 카탈로그를 낸다', () => {
    const assets = builtinTwinAssets();
    expect(assets.length).toBe(PARAMETRIC_BUILDERS.length);
    expect(assets.every(asset => asset.is_parametric && asset.builder_id)).toBe(true);
  });

  it('문서를 읽고 쓰고, 스키마가 검사한다', () => {
    const nodes = [
      ...defaultTwinNodes(),
      createTwinNode({kind: 'parametric', builderId: 'conveyor-belt', params: {}}),
    ];
    const raw = serializeTwinDocument(nodes);

    expect(parseTwinDocument(raw)).toHaveLength(nodes.length);
    expect(twinDocumentSchema.safeParse(raw).success).toBe(true);
    expect(twinScenarioCreateSchema.safeParse({name: '', spec: {}}).success).toBe(
      false
    );
  });

  it.each(PARAMETRIC_BUILDERS.map(builder => [builder.id]))(
    '빌더 %s 의 기본 메시를 짓는다',
    id => {
      const builder = PARAMETRIC_BUILDERS.find(item => item.id === id)!;
      const mesh = buildParametric(id, defaultParams(builder));
      expect(mesh?.positions.length).toBeGreaterThan(0);
    }
  );

  it('시뮬레이션이 한 걸음 나아가고 바인딩을 평가한다', () => {
    const spec = parseScenario({
      version: 1,
      durationMs: 10_000,
      seed: 3,
      initial: {'n1::temp': 20},
      events: [
        {kind: 'ramp', t: 0, key: 'n1::temp', from: 20, to: 80, durationMs: 10_000},
      ],
    });

    const value = scenarioValuesAt(spec, 5_000)['n1::temp'];
    expect(value).toBeCloseTo(50);
    expect(evaluateBinding(value, {warnAbove: 40, alarmAbove: 70}).status).toBe('warn');
  });
});
