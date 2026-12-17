import type {ReactNode} from 'react';

import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, type FakeTwinHost} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import {EMPTY_SCENARIO, parseScenario} from '@/lib/twin/simulation';
import {
  useTwinScenarioSet,
  type TwinScenarioSetOptions,
} from '@/viewer/hooks/useTwinScenarioSet';
import type {TwinBinding, TwinScenario} from '@/types/twin';

const BINDINGS = [
  {
    id: 'b1',
    nodeId: 'n1',
    slot: 'temp',
    kind: 'value',
    key: 'n1.temp',
    target: {initial: 80},
    rules: {},
  },
  {
    id: 'b2',
    nodeId: 'n1',
    slot: 'screen',
    kind: 'screen_image',
    target: {imageId: null},
    rules: {},
  },
] as unknown as TwinBinding[];

const SCENARIO: TwinScenario = {
  id: 's1',
  name: 'Shift',
  description: '',
  spec: {
    version: 1,
    durationMs: 60_000,
    seed: 1,
    initial: {'n1::temp': 50},
    events: [],
  } as TwinScenario['spec'],
};

function renderSet(
  host: TwinHost,
  options: TwinScenarioSetOptions = {bindings: BINDINGS, canAuthor: true}
) {
  return renderHook(() => useTwinScenarioSet('scene-1', options), {
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
}

describe('useTwinScenarioSet', () => {
  it('각본이 없으면 들어가기가 새 각본 대화상자를 열고, 저장하면 만든 각본으로 돈다', async () => {
    const host: FakeTwinHost = createFakeHost({});
    const {result} = renderSet(host);

    act(() => result.current.enter());
    // 각본이 건드릴 수 있는 것은 값을 읽는 채널뿐이다(화면 이미지는 값이 없다).
    expect(result.current.dialog).toMatchObject({
      open: true,
      scenario: null,
      valueKeys: ['n1::temp'],
    });
    await act(() =>
      result.current.dialog.onSubmit({name: 'Night', spec: EMPTY_SCENARIO})
    );

    expect(host.state.scenarios).toHaveLength(1);
    expect(result.current.selectedId).toBe(host.state.scenarios[0].id);
    expect(result.current.dialog.open).toBe(false);
    expect(result.current.simulation.mode).toBe('simulated');
    expect(result.current.bar).toMatchObject({
      recordings: [{id: host.state.scenarios[0].id, name: 'Night'}],
      durationMs: 60_000,
      deleteDisabled: false,
    });
  });

  it('각본이 있으면 들어가기가 첫 각본을 고르고, 고치기는 그 id 로 보낸다', async () => {
    const host = createFakeHost({scenarios: [SCENARIO]});
    const {result} = renderSet(host);

    act(() => result.current.enter());
    expect(result.current.selectedId).toBe('s1');
    act(() => result.current.edit());
    expect(result.current.dialog.scenario).toBe(SCENARIO);
    await act(() =>
      result.current.dialog.onSubmit({
        name: 'Night',
        spec: parseScenario(SCENARIO.spec),
      })
    );

    expect(host.state.scenarios).toEqual([{...SCENARIO, name: 'Night'}]);
    expect(result.current.selectedId).toBe('s1');
    expect(result.current.dialog.open).toBe(false);
  });

  it('고른 각본을 확인을 거쳐 지우면 실시간으로 돌아온다', async () => {
    const host = createFakeHost({scenarios: [SCENARIO]});
    const {result} = renderSet(host);
    act(() => result.current.enter());

    act(() => result.current.bar?.onDelete?.());
    expect(result.current.deletion.entry).toEqual({id: 's1', name: 'Shift'});
    expect(host.state.scenarios).toHaveLength(1);
    await act(() => result.current.deletion.onConfirm());

    expect(host.state.scenarios).toHaveLength(0);
    expect(result.current.selectedId).toBeNull();
    expect(result.current.bar).toBeNull();
    expect(result.current.deletion.entry).toBeNull();
  });

  it('지우지 못하면 이유를 남기고 확인을 연 채로 둔다', async () => {
    const base = createFakeHost({scenarios: [SCENARIO]});
    const {result} = renderSet(
      createFakeHost(
        {scenarios: [SCENARIO]},
        {
          scenarios: {
            ...base.scenarios!,
            useDeleteScenario: () => ({
              mutate: vi.fn(),
              mutateAsync: () => Promise.reject(new Error('forbidden')),
              isPending: false,
            }),
          },
        }
      )
    );
    act(() => result.current.enter());
    act(() => result.current.bar?.onDelete?.());

    await act(() => result.current.deletion.onConfirm());

    expect(result.current.deletion).toMatchObject({
      entry: {id: 's1'},
      error: 'forbidden',
    });
    expect(result.current.selectedId).toBe('s1');
    act(() => result.current.deletion.onCancel());
    expect(result.current.deletion.entry).toBeNull();
  });

  // 잡지 않으면 사용자는 왜 저장되지 않았는지 모르고, 거부가 처리되지 않은 채 남는다.
  it('저장하지 못하면 이유를 보이고 대화상자를 연 채로 두며, 다시 열면 이유를 지운다', async () => {
    const base = createFakeHost({});
    const create = vi.fn(() => Promise.reject(new Error('quota exceeded')));
    const {result} = renderSet(
      createFakeHost(
        {},
        {
          scenarios: {
            ...base.scenarios!,
            useCreateScenario: () => ({
              mutate: vi.fn(),
              mutateAsync: create,
              isPending: false,
            }),
          },
        }
      )
    );
    act(() => result.current.enter());

    await act(() =>
      result.current.dialog.onSubmit({name: 'Night', spec: EMPTY_SCENARIO})
    );

    expect(create).toHaveBeenCalledTimes(1);
    expect(result.current.dialog).toMatchObject({open: true, error: 'quota exceeded'});
    expect(result.current.selectedId).toBeNull();

    act(() => result.current.dialog.onOpenChange(false));
    act(() => result.current.enter());
    expect(result.current.dialog.open).toBe(true);
    expect(result.current.dialog.error).toBeUndefined();
  });

  it('What-if 를 열 수 없는 이유를 낸다', () => {
    expect(
      renderSet(createFakeHost({}), {bindings: [], canAuthor: true}).result.current
        .blocked
    ).toBe(
      '값을 읽는 바인딩이 없어 각본이 움직일 설비가 없습니다. 편집기에서 데이터를 연결하세요.'
    );
    expect(
      renderSet(createFakeHost({}), {bindings: BINDINGS, canAuthor: false}).result
        .current.blocked
    ).toBe('아직 각본이 없습니다. 각본은 editor 이상이 만듭니다.');
    expect(
      renderSet(createFakeHost({scenarios: [SCENARIO]}), {
        bindings: BINDINGS,
        canAuthor: false,
      }).result.current.blocked
    ).toBeUndefined();
  });

  it('쓸 수 없으면 지우기가 없고, 묶음이 없으면 꺼져 있다', () => {
    const readOnly = renderSet(createFakeHost({scenarios: [SCENARIO]}), {
      bindings: BINDINGS,
      canAuthor: false,
    }).result;
    act(() => readOnly.current.enter());
    expect(readOnly.current.bar?.onDelete).toBeUndefined();

    const absent = renderSet(createFakeHost({}, {scenarios: undefined})).result.current;
    expect(absent).toMatchObject({enabled: false, scenarios: []});
  });
});
