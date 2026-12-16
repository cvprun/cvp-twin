import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, fakeScene, FakeHostError} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import {
  useAssets,
  useCreateRecording,
  useCreateScenario,
  useDeleteModel,
  useDeleteScenario,
  useDeleteScreenImage,
  useHostFeatures,
  useHostFunctions,
  useImportModel,
  useModels,
  useRecordings,
  useReplaceBindings,
  useSaveDocument,
  useScenarios,
  useScene,
  useScreenImages,
  useUpdateModel,
  useUpdateScenario,
  useUploadScreenImage,
  useValues,
  useWritable,
} from '@/host/hooks';
import {createTwinNode, EMPTY_TWIN_DOCUMENT} from '@/lib/twin/document';
import {builtinTwinAssets} from '@/lib/twin/parametric/catalog';

function hook<T>(host: TwinHost, run: () => T) {
  return renderHook(run, {
    wrapper: ({children}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
}

const BBOX = {w: 1, h: 2, d: 3, minY: 0};

describe('createFakeHost — 필수 항목', () => {
  it('씬을 읽고, 없는 씬은 null 이다(읽기 실패가 아니다)', async () => {
    const host = createFakeHost();
    const found = hook(host, () => useScene('scene-1'));
    const missing = hook(host, () => useScene('nope'));

    expect(found.result.current.data?.name).toBe('Line 1');
    expect(found.result.current.isError).toBe(false);
    expect(missing.result.current.data).toBeNull();
    expect(missing.result.current.isError).toBe(false);
    expect((await found.result.current.refetch()).data?.id).toBe('scene-1');
  });

  it('쓰기 권한은 씨앗을 따른다(기본은 쓸 수 있다)', () => {
    expect(hook(createFakeHost(), () => useWritable('scene-1')).result.current).toBe(
      true
    );
    expect(
      hook(createFakeHost({writable: false}), () => useWritable('scene-1')).result
        .current
    ).toBe(false);
  });

  it('값을 쓰면 답이 풀릴 때 읽기에 보이고, null 은 처음 값으로 되돌린다', async () => {
    const host = createFakeHost({values: {'belt.speed': {value: 1, at: null}}});
    const {result} = hook(host, () => ({
      values: useValues('scene-1', {enabled: true}),
      fns: useHostFunctions(),
    }));

    expect(result.current.values.data?.values['belt.speed'].value).toBe(1);
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.fns.writeValues('scene-1', {
        'belt.speed': 3,
        'lamp.on': true,
      });
    });
    expect(outcome).toEqual({rejected: []});
    expect(result.current.values.data?.values['belt.speed'].value).toBe(3);
    expect(result.current.values.data?.values['lamp.on'].value).toBe(true);

    await act(async () => {
      await result.current.fns.writeValues('scene-1', {'belt.speed': null});
    });
    expect(result.current.values.data?.values['belt.speed']).toBeUndefined();
  });

  it('값 읽기를 끄면 data 가 없고, 같은 값이면 같은 객체다', () => {
    const host = createFakeHost();
    const off = hook(host, () => useValues('scene-1', {enabled: false}));
    const on = hook(host, () => useValues('scene-1', {enabled: true}));

    expect(off.result.current.data).toBeUndefined();
    const before = on.result.current.data;
    on.rerender();
    expect(on.result.current.data).toBe(before);
  });

  it('바깥의 값 변경(setValues)이 읽기에 보인다', () => {
    const host = createFakeHost();
    const {result} = hook(host, () => useValues('scene-1', {enabled: true}));

    act(() =>
      host.setValues({'tank.level': {value: 40, at: '2026-01-01T00:00:00.000Z'}})
    );

    expect(result.current.data?.values['tank.level'].value).toBe(40);
  });

  it('카탈로그의 기본은 내장 카탈로그이고 주소는 모두 null 이다', () => {
    const host = createFakeHost();
    const {result} = hook(host, () => ({assets: useAssets(), fns: useHostFunctions()}));

    expect(result.current.assets.data).toEqual(builtinTwinAssets());
    expect(result.current.fns.assetModelUrl('conveyor-belt')).toBeNull();
    expect(result.current.fns.assetThumbnailUrl(builtinTwinAssets()[0])).toBeNull();
    expect(result.current.fns.modelContentUrl({modelId: 'm', key: 'k'})).toBeNull();
  });

  it('문서를 저장하면 버전이 오르고, 읽은 버전이 낡았으면 충돌이다', async () => {
    const host = createFakeHost();
    const {result} = hook(host, () => ({
      save: useSaveDocument(),
      scene: useScene('scene-1'),
      fns: useHostFunctions(),
    }));
    const document = {
      ...EMPTY_TWIN_DOCUMENT,
      nodes: [createTwinNode({kind: 'primitive', primitive: 'box', params: {}})],
    };

    let saved: unknown;
    await act(async () => {
      saved = await result.current.save.mutateAsync({
        sceneId: 'scene-1',
        expectedVersion: 1,
        document,
      });
    });
    expect(saved).toEqual({version: 2});
    expect(result.current.scene.data?.document).toBe(document);

    let failure: unknown;
    await act(async () => {
      failure = await result.current.save
        .mutateAsync({sceneId: 'scene-1', expectedVersion: 1, document})
        .catch((error: unknown) => error);
    });
    expect(result.current.fns.saveConflict(failure)).toEqual({version: 2});
    expect(result.current.fns.saveConflict(new Error('x'))).toBeNull();
  });

  it('바인딩을 통째로 바꾸고 id 를 매긴다', async () => {
    const host = createFakeHost();
    const {result} = hook(host, () => ({
      replace: useReplaceBindings(),
      scene: useScene('scene-1'),
    }));

    await act(async () => {
      await result.current.replace.mutateAsync({
        sceneId: 'scene-1',
        bindings: [
          {
            nodeId: 'n1',
            slot: 'color',
            kind: 'value',
            key: 'belt.speed',
            target: {initial: 0},
            rules: {},
          },
        ],
      });
    });

    expect(result.current.scene.data?.bindings).toHaveLength(1);
    expect(result.current.scene.data?.bindings[0].id).toMatch(/^binding-/);
  });

  it('시각 표시와 오류 문구', () => {
    const host = createFakeHost();
    const at = '2026-03-04T05:06:07.000Z';

    expect(host.useFormatDateTime().formatTime(at)).toBe('05:06:07');
    expect(host.useFormatDateTime().toISOString(null)).toBe('');
    expect(host.errorText(new Error('boom'))).toBe('boom');
  });
});

describe('createFakeHost — 선택 묶음', () => {
  it('썸네일을 씬마다 둔다', async () => {
    const host = createFakeHost();

    await host.thumbnail!.save('scene-1', 'data:image/png;base64,AA==');

    expect(host.state.thumbnails['scene-1']).toBe('data:image/png;base64,AA==');
  });

  it('모델: 가져오기 · 이름 바꾸기 · 놓인 모델의 삭제 거절과 force', async () => {
    const host = createFakeHost();
    const {result} = hook(host, () => ({
      models: useModels(),
      importModel: useImportModel(),
      updateModel: useUpdateModel(),
      deleteModel: useDeleteModel(),
      save: useSaveDocument(),
      fns: useHostFunctions(),
    }));
    const file = new File([new Uint8Array(8)], 'hall.glb');

    let modelId = '';
    await act(async () => {
      const model = await result.current.importModel.mutateAsync({
        file,
        name: 'Hall',
        triangleCount: 12,
        bbox: BBOX,
      });
      modelId = model.id;
    });
    expect(result.current.models.data).toMatchObject([
      {name: 'Hall', file_name: 'hall.glb', byte_size: 8, triangle_count: 12},
    ]);

    await act(async () => {
      await result.current.updateModel.mutateAsync({modelId, name: 'Hall B'});
    });
    expect(result.current.models.data?.[0].name).toBe('Hall B');

    // 씬에 놓으면 지우기가 거절된다.
    await act(async () => {
      await result.current.save.mutateAsync({
        sceneId: 'scene-1',
        expectedVersion: 1,
        document: {
          ...EMPTY_TWIN_DOCUMENT,
          nodes: [createTwinNode({kind: 'model', modelId, key: 'k'})],
        },
      });
    });
    let failure: unknown;
    await act(async () => {
      failure = await result.current.deleteModel
        .mutateAsync({modelId})
        .catch((error: unknown) => error);
    });
    expect(result.current.fns.modelInUse?.(failure)).toEqual({scenes: 1});
    expect(result.current.models.data).toHaveLength(1);

    await act(async () => {
      await result.current.deleteModel.mutateAsync({modelId, force: true});
    });
    expect(result.current.models.data).toHaveLength(0);
  });

  it('화면 그림: 올리기 · 주소 · 지우기', async () => {
    const host = createFakeHost();
    const {result} = hook(host, () => ({
      images: useScreenImages(),
      upload: useUploadScreenImage(),
      remove: useDeleteScreenImage(),
      fns: useHostFunctions(),
    }));
    const file = new Blob([new Uint8Array(4)], {type: 'image/webp'});

    let imageId = '';
    await act(async () => {
      imageId = (
        await result.current.upload.mutateAsync({
          file,
          name: 'Panel',
          width: 640,
          height: 360,
        })
      ).id;
    });
    expect(result.current.images.data).toMatchObject([
      {name: 'Panel', width: 640, height: 360},
    ]);
    expect(result.current.fns.screenImageUrl?.(imageId)).toContain(imageId);

    await act(async () => {
      await result.current.remove.mutateAsync(imageId);
    });
    expect(result.current.images.data).toHaveLength(0);
  });

  it('화면 그림: 읽기를 꺼 두면 목록이 없고 받는 중도 아니다', () => {
    const host = createFakeHost({
      screenImages: [
        {
          id: 'image-1',
          name: 'Panel',
          width: 640,
          height: 360,
        },
      ],
    });

    const off = hook(host, () => useScreenImages({enabled: false}));
    expect(off.result.current).toEqual({data: undefined, isLoading: false});

    const on = hook(host, () => useScreenImages({enabled: true}));
    expect(on.result.current.data).toHaveLength(1);
  });

  it('모델: 씨앗이 정한 때에만 주소가 목록과 무관하다고 알린다', () => {
    expect(createFakeHost().models).not.toHaveProperty('stableContentUrl');
    expect(createFakeHost({stableContentUrl: true}).models?.stableContentUrl).toBe(
      true
    );
  });

  it('씨앗의 각본 · 기록은 씬을 적지 않으면 씨앗의 씬의 것이다', () => {
    const scenario = {id: 's1', name: 'Night', description: '', spec: {}};
    const recording = {id: 'r1', name: 'Morning', ended_at: null, segment_count: 0};
    const host = createFakeHost({
      scene: fakeScene({id: 'line-a'}),
      scenarios: [scenario, {...scenario, id: 's2', scene_id: 'line-b'}],
      recordings: [recording],
    });

    const {result} = hook(host, () => ({
      mine: useScenarios('line-a'),
      other: useScenarios('line-b'),
      recordings: useRecordings('line-a'),
    }));

    expect(result.current.mine.data?.map(entry => entry.id)).toEqual(['s1']);
    expect(result.current.other.data?.map(entry => entry.id)).toEqual(['s2']);
    expect(result.current.recordings.data?.map(entry => entry.id)).toEqual(['r1']);
  });

  it('시나리오: 씬마다 만들기 · 고치기 · 지우기', async () => {
    const host = createFakeHost();
    const {result} = hook(host, () => ({
      list: useScenarios('scene-1'),
      other: useScenarios('scene-2'),
      create: useCreateScenario('scene-1'),
      update: useUpdateScenario('scene-1'),
      remove: useDeleteScenario('scene-1'),
    }));

    let scenarioId = '';
    await act(async () => {
      scenarioId = (
        await result.current.create.mutateAsync({
          name: 'Shift',
          spec: {version: 1, durationMs: 1000, seed: 1, initial: {}, events: []},
        })
      ).id;
    });
    expect(result.current.list.data).toMatchObject([{name: 'Shift', description: ''}]);
    expect(result.current.other.data).toEqual([]);

    await act(async () => {
      await result.current.update.mutateAsync({scenarioId, input: {name: 'Night'}});
    });
    expect(result.current.list.data?.[0].name).toBe('Night');

    await act(async () => {
      await result.current.remove.mutateAsync(scenarioId);
    });
    expect(result.current.list.data).toEqual([]);
  });

  it('녹화: 만들기 · 조각을 차례로 올리고 읽기 · 닫기', async () => {
    const host = createFakeHost();
    const {result} = hook(host, () => ({
      list: useRecordings('scene-1'),
      create: useCreateRecording('scene-1'),
    }));

    let recordingId = '';
    await act(async () => {
      recordingId = (await result.current.create.mutateAsync('Morning')).id;
    });
    const samples = [{t: 0, v: {'belt::speed': 1}}];
    await act(async () => {
      await host.recordings!.putSegment(recordingId, 0, samples);
    });

    expect(await host.recordings!.getSegment(recordingId, 0)).toEqual(samples);
    expect(await host.recordings!.getSegment(recordingId, 1)).toBeNull();
    await expect(host.recordings!.putSegment(recordingId, 5, samples)).rejects.toThrow(
      'segment_out_of_order'
    );
    expect(result.current.list.data?.[0]).toMatchObject({
      name: 'Morning',
      segment_count: 1,
      ended_at: null,
    });

    await act(async () => {
      await host.recordings!.finalize(recordingId);
    });
    expect(result.current.list.data?.[0].ended_at).not.toBeNull();
  });
});

describe('host 훅 — 선택 묶음이 없을 때', () => {
  const bare = createFakeHost(
    {scene: fakeScene()},
    {
      thumbnail: undefined,
      models: undefined,
      screenImages: undefined,
      scenarios: undefined,
      recordings: undefined,
    }
  );

  it('묶음의 있고 없음을 알린다', () => {
    expect(hook(bare, () => useHostFeatures()).result.current).toEqual({
      thumbnail: false,
      models: false,
      screenImages: false,
      scenarios: false,
      recordings: false,
    });
    expect(hook(createFakeHost(), () => useHostFeatures()).result.current).toEqual({
      thumbnail: true,
      models: true,
      screenImages: true,
      scenarios: true,
      recordings: true,
    });
  });

  it('목록은 비고 변경은 거절되며 함수는 없다', async () => {
    const {result} = hook(bare, () => ({
      models: useModels(),
      images: useScreenImages(),
      scenarios: useScenarios('scene-1'),
      recordings: useRecordings('scene-1'),
      importModel: useImportModel(),
      fns: useHostFunctions(),
    }));

    expect(result.current.models.data).toEqual([]);
    expect(result.current.images.data).toEqual([]);
    expect(result.current.scenarios.data).toEqual([]);
    expect(result.current.recordings.data).toEqual([]);
    await expect(
      result.current.importModel.mutateAsync({
        file: new File([], 'a.glb'),
        name: 'a',
        triangleCount: 0,
        bbox: BBOX,
      })
    ).rejects.toThrow();
    expect(result.current.fns.saveThumbnail).toBeUndefined();
    expect(result.current.fns.modelInUse).toBeUndefined();
    expect(result.current.fns.screenImageUrl).toBeUndefined();
    expect(result.current.fns.getSegment).toBeUndefined();
  });

  it('TwinHostProvider 밖에서 부르면 던진다', () => {
    // React 가 렌더 중 던진 오류를 콘솔에도 적는다. 이 시험이 바라는 오류라 지운다.
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useWritable('scene-1'))).toThrow('TwinHostProvider');
    quiet.mockRestore();
  });
});

describe('FakeHostError', () => {
  it('코드와 본문을 싣는다', () => {
    const error = new FakeHostError('scene_conflict', {version: 3});

    expect(error.message).toBe('scene_conflict');
    expect(error.body).toEqual({version: 3});
  });
});
