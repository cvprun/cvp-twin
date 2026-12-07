import {describe, expect, it} from 'vitest';

import {createNode} from '@/lib/modeler/primitives';
import {stringifyDocument} from '@/lib/modeler/serialize';
import {
  createTwinNode,
  parseTwinDocument,
  referencedAssetSlugs,
  serializeTwinDocument,
} from '@/lib/twin/document';

describe('parseTwinDocument', () => {
  it('세 종류의 노드를 모두 복원한다', () => {
    const nodes = parseTwinDocument({
      version: 2,
      units: 'meter',
      nodes: [
        {id: 'a', source: {kind: 'primitive', primitive: 'box'}},
        {id: 'b', source: {kind: 'asset', slug: 'kenney-press'}},
        {
          id: 'c',
          source: {kind: 'parametric', builderId: 'conveyor-belt', params: {length: 9}},
        },
        {
          id: 'd',
          source: {
            kind: 'model',
            modelId: '11111111-1111-1111-1111-111111111111',
            key: 'Twin/models/22222222-2222-2222-2222-222222222222/hall.glb',
          },
        },
      ],
    });

    expect(nodes.map(node => node.source.kind)).toEqual([
      'primitive',
      'asset',
      'parametric',
      'model',
    ]);
  });

  // 뷰어는 문서만으로 첫 프레임을 그린다 — 키가 없으면 무엇을 받아 올지 알 수
  // 없고, modelId 가 없으면 라이브러리에서 이름을 찾을 수 없다. 둘 중 하나라도
  // 비면 살려 둘 수 없다.
  it('model 노드는 modelId 와 key 가 모두 있어야 산다', () => {
    const nodes = parseTwinDocument({
      nodes: [
        {source: {kind: 'model', modelId: 'm1'}},
        {source: {kind: 'model', key: 'Twin/models/x/y.glb'}},
        {source: {kind: 'model', modelId: '', key: 'Twin/models/x/y.glb'}},
        {source: {kind: 'model', modelId: 'm2', key: ''}},
        {source: {kind: 'model', modelId: 'm3', key: 'Twin/models/x/z.glb'}},
      ],
    });

    expect(nodes).toHaveLength(1);
    expect(nodes[0].source).toMatchObject({kind: 'model', modelId: 'm3'});
  });

  it('model 노드의 기본 이름은 키의 파일명이다', () => {
    const nodes = parseTwinDocument({
      nodes: [
        {source: {kind: 'model', modelId: 'm', key: 'Twin/models/abc/1층 평면.glb'}},
      ],
    });

    expect(nodes[0].name).toBe('1층 평면');
  });

  // 모델러 앱이 저장한 문서를 트윈 에디터가 열 수 있어야 한다. 못 열면 사용자는
  // 같은 회사의 두 화면이 서로의 파일을 못 읽는 상태를 보게 된다.
  it('v1 모델러 문서를 그대로 읽는다', () => {
    const v1 = stringifyDocument([
      createNode('box', {id: 'n1', name: 'Wall'}),
      createNode('cylinder', {id: 'n2'}),
    ]);

    const nodes = parseTwinDocument(v1);

    expect(nodes).toHaveLength(2);
    expect(nodes[0]).toMatchObject({
      id: 'n1',
      name: 'Wall',
      source: {kind: 'primitive', primitive: 'box'},
    });
    expect(nodes[1].source).toMatchObject({kind: 'primitive', primitive: 'cylinder'});
  });

  it('v1 노드의 치수 파라미터가 유지된다', () => {
    const nodes = parseTwinDocument({
      nodes: [{kind: 'box', params: {width: 7}}],
    });

    expect(nodes[0].source).toMatchObject({
      kind: 'primitive',
      params: {width: 7, height: 1, depth: 1},
    });
  });

  // 손상된 노드 하나 때문에 씬 전체가 안 열리면 되돌릴 방법이 없다.
  it('알 수 없는 노드만 버리고 나머지는 살린다', () => {
    const nodes = parseTwinDocument({
      nodes: [
        {source: {kind: 'telepathy'}},
        {kind: 'not-a-primitive'},
        null,
        42,
        {source: {kind: 'asset', slug: 'ok'}},
      ],
    });

    expect(nodes).toHaveLength(1);
    expect(nodes[0].source).toMatchObject({kind: 'asset', slug: 'ok'});
  });

  it('빈 slug / builderId 는 노드를 살리지 않는다', () => {
    expect(
      parseTwinDocument({
        nodes: [
          {source: {kind: 'asset', slug: ''}},
          {source: {kind: 'parametric', builderId: ''}},
        ],
      })
    ).toHaveLength(0);
  });

  // 값의 정합성은 빌더의 resolveParams 가 본다. 여기서 거르면 파라미터 하나가
  // 낯설다는 이유로 배치된 설비가 통째로 사라진다.
  it('모르는 파라메트릭 파라미터를 그대로 통과시킨다', () => {
    const nodes = parseTwinDocument({
      nodes: [
        {
          source: {
            kind: 'parametric',
            builderId: 'conveyor-belt',
            params: {length: 3, futureKnob: 'x'},
          },
        },
      ],
    });

    expect(nodes[0].source).toMatchObject({params: {length: 3, futureKnob: 'x'}});
  });

  it('문서 모양이 아니면 빈 배열이다', () => {
    expect(parseTwinDocument('not json')).toEqual([]);
    expect(parseTwinDocument({})).toEqual([]);
    expect(parseTwinDocument(null)).toEqual([]);
  });

  it('id 가 없으면 새로 발급한다', () => {
    const nodes = parseTwinDocument({nodes: [{source: {kind: 'asset', slug: 's'}}]});
    expect(nodes[0].id).toBeTruthy();
  });
});

describe('serializeTwinDocument', () => {
  it('왕복해도 노드가 같다', () => {
    const nodes = [
      createTwinNode({kind: 'asset', slug: 'kenney-press'}, {id: 'a'}),
      createTwinNode(
        {kind: 'parametric', builderId: 'pallet-rack', params: {bays: 5}},
        {id: 'b', position: [1, 0, 2]}
      ),
      createTwinNode(
        {kind: 'model', modelId: 'm1', key: 'Twin/models/abc/hall.glb'},
        {id: 'c', scale: [0.001, 0.001, 0.001]}
      ),
    ];

    const roundTripped = parseTwinDocument(
      JSON.stringify(serializeTwinDocument(nodes))
    );

    expect(roundTripped).toEqual(nodes);
  });

  it('버전과 단위를 명시한다', () => {
    const document = serializeTwinDocument([]);
    expect(document).toEqual({version: 2, units: 'meter', nodes: []});
  });
});

describe('referencedAssetSlugs', () => {
  it('중복 없이 에셋 slug 만 모은다', () => {
    const nodes = [
      createTwinNode({kind: 'asset', slug: 'a'}),
      createTwinNode({kind: 'asset', slug: 'a'}),
      createTwinNode({kind: 'asset', slug: 'b'}),
      createTwinNode({kind: 'parametric', builderId: 'pallet', params: {}}),
    ];

    expect(referencedAssetSlugs(nodes).sort()).toEqual(['a', 'b']);
  });

  // 프로젝트 모델은 전역 카탈로그가 아니다 — 여기에 섞이면 뷰어가 존재하지 않는
  // slug 로 카탈로그를 조회한다.
  it('프로젝트 모델 노드는 세지 않는다', () => {
    const nodes = [
      createTwinNode({kind: 'asset', slug: 'a'}),
      createTwinNode({kind: 'model', modelId: 'm', key: 'Twin/models/x/y.glb'}),
    ];

    expect(referencedAssetSlugs(nodes)).toEqual(['a']);
  });
});
