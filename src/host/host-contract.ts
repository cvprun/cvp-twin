import type {TwinHost} from '@/host/host';
import {
  createTwinNode,
  parseTwinDocument,
  serializeTwinDocument,
} from '@/lib/twin/document';
import type {TwinBindingInput} from '@/schemas/twin';

/**
 * host 포트의 적합성 건(docs/guides/host-port.md 의 "host 가 갖출 것"). 포트를 구현한 host 가 화면이 기대는 약속을
 * 지키는지 실행해 본다. 건마다 `create()` 로 새 host 를 받아 훅을 그리고, 어긋나면 무엇이 어긋났는지 적은 `Error` 를
 * 던진다.
 *
 * 시험 틀을 가져오지 않는다. 훅을 그리는 도구(`renderHook` · `act`)를 인자로 받고, 건의 목록을 돌려준다. 받은 쪽이
 * `for (const c of twinHostContract(…)) it(c.name, c.run)` 처럼 자기 시험 틀에 얹는다.
 */

export interface TwinHostContractHarness {
  /**
   * 훅을 그린다. Testing Library 의 `renderHook` 과 같은 꼴이다. host 가 Provider(React Query 등)를 필요로 하면 그것으로
   * 감싼 것을 준다.
   */
  renderHook<T>(read: () => T): {result: {current: T}; rerender(): void};
  /** React 의 `act`. 약속을 주는 함수를 받아, 그 약속과 뒤따르는 그리기가 끝나면 풀린다. */
  act(run: () => Promise<void>): Promise<unknown>;
}

export interface TwinHostContractSubject {
  host: TwinHost;
  /** 쓸 수 있는 씬. 건이 이 씬의 문서 · 바인딩 · 값을 고친다. */
  sceneId: string;
  /** 없는 씬의 id. host 의 id 가 정해진 꼴(UUID 등)이면 그 꼴로 준다. 기본은 `twin-host-contract-missing` 이다. */
  missingSceneId?: string;
}

export interface TwinHostContractOptions {
  /** 건마다 부른다. 앞 건이 고친 것이 남지 않게 새 host(또는 새 씬)를 준다. */
  create(): TwinHostContractSubject | Promise<TwinHostContractSubject>;
  harness: TwinHostContractHarness;
}

export interface TwinHostContractCase {
  name: string;
  /** 어긋나면 던진다. */
  run(): Promise<void>;
}

const NODE_ID = 'twin-host-contract-node';
const CHANNEL_KEY = 'twin-host-contract.speed';

/** 건이 거는 값 바인딩 하나. 저장 형식의 스키마를 통과하는 가장 작은 꼴이다. */
const BINDING: TwinBindingInput = {
  nodeId: NODE_ID,
  slot: 'speed',
  kind: 'value',
  key: CHANNEL_KEY,
  target: {initial: 0},
  rules: {},
};

function fail(message: string): never {
  throw new Error(`twinHostContract: ${message}`);
}

function show(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

export function twinHostContract({
  create,
  harness,
}: TwinHostContractOptions): TwinHostContractCase[] {
  /** `read` 가 값을 낼 때까지 기다린다. 메모리 host 는 곧바로 내고, 서버를 읽는 host 는 몇 차례 뒤에 낸다. */
  async function settled<T>(read: () => T | undefined, what: string): Promise<T> {
    for (let turn = 0; turn < 100; turn += 1) {
      const value = read();
      if (value !== undefined) {
        return value;
      }
      await harness.act(() => new Promise<void>(resolve => setTimeout(resolve, 10)));
    }
    return fail(`${what} did not arrive within a second`);
  }

  /** 씬을 읽고 저장 훅을 든다. 씬은 받은 뒤의 것이다. */
  async function openScene(subject: TwinHostContractSubject) {
    const {host, sceneId} = subject;
    const view = harness.renderHook(() => ({
      scene: host.useScene(sceneId),
      save: host.useSaveDocument(),
      replace: host.useReplaceBindings(),
      values: host.useValues(sceneId, {enabled: true}),
    }));
    const scene = await settled(
      () => view.result.current.scene.data,
      `useScene('${sceneId}').data`
    );
    if (scene === null) {
      fail(
        `create() must give a scene that exists, but useScene('${sceneId}') is null`
      );
    }
    return {view, scene};
  }

  /** 편집기가 보내는 꼴로 문서를 만든다(읽은 문서에 노드 하나를 더한다). */
  function documentWithNode(document: Parameters<typeof parseTwinDocument>[0]) {
    const nodes = parseTwinDocument(document).filter(node => node.id !== NODE_ID);
    return serializeTwinDocument([
      ...nodes,
      createTwinNode(
        {kind: 'primitive', primitive: 'box', params: {}},
        {id: NODE_ID, name: 'Contract'}
      ),
    ]);
  }

  async function during<T>(run: () => Promise<T>): Promise<T> {
    let result: T | undefined;
    let failure: {error: unknown} | null = null;
    await harness.act(async () => {
      try {
        result = await run();
      } catch (error) {
        failure = {error};
      }
    });
    if (failure) {
      throw (failure as {error: unknown}).error;
    }
    return result as T;
  }

  async function rejection(run: () => Promise<unknown>): Promise<unknown> {
    let caught: {error: unknown} | null = null;
    await harness.act(async () => {
      try {
        await run();
      } catch (error) {
        caught = {error};
      }
    });
    if (!caught) {
      return fail('the mutation resolved, but it must reject');
    }
    return (caught as {error: unknown}).error;
  }

  return [
    {
      name: 'useScene gives the scene, keeps the same object across renders, and gives null for a missing id',
      async run() {
        const subject = await create();
        const {host, sceneId} = subject;
        const view = harness.renderHook(() => host.useScene(sceneId));
        const scene = await settled(
          () => view.result.current.data,
          `useScene('${sceneId}').data`
        );
        if (scene?.id !== sceneId) {
          fail(`useScene('${sceneId}').data.id is ${show(scene?.id)}`);
        }
        view.rerender();
        if (view.result.current.data !== scene) {
          fail('useScene().data is a new object after a re-render with no change');
        }

        const missingId = subject.missingSceneId ?? 'twin-host-contract-missing';
        const missing = harness.renderHook(() => host.useScene(missingId));
        const absent = await settled(
          () =>
            missing.result.current.isError ? 'error' : missing.result.current.data,
          `useScene('${missingId}').data`
        );
        if (absent !== null) {
          fail(
            `a missing scene must read as data: null without isError, but got ${show(absent)}`
          );
        }
      },
    },
    {
      name: 'useSaveDocument answers a greater version, and that version saves again',
      async run() {
        const {view, scene} = await openScene(await create());
        const document = documentWithNode(scene.document);
        const first = await during(() =>
          view.result.current.save.mutateAsync({
            sceneId: scene.id,
            expectedVersion: scene.version,
            document,
          })
        );
        if (!(first.version > scene.version)) {
          fail(
            `saving at version ${scene.version} answered version ${show(first.version)}`
          );
        }
        // 화면은 답의 버전을 다음 저장의 기대 버전으로 보낸다.
        const second = await during(() =>
          view.result.current.save.mutateAsync({
            sceneId: scene.id,
            expectedVersion: first.version,
            document,
          })
        );
        if (!(second.version > first.version)) {
          fail(
            `saving again at version ${first.version} answered version ${show(second.version)}`
          );
        }
      },
    },
    {
      name: 'a stale save rejects, and saveConflict reads the current version from it',
      async run() {
        const subject = await create();
        const {view, scene} = await openScene(subject);
        const document = documentWithNode(scene.document);
        const saved = await during(() =>
          view.result.current.save.mutateAsync({
            sceneId: scene.id,
            expectedVersion: scene.version,
            document,
          })
        );
        const error = await rejection(() =>
          view.result.current.save.mutateAsync({
            sceneId: scene.id,
            expectedVersion: scene.version,
            document,
          })
        );
        const conflict = subject.host.saveConflict(error);
        if (conflict?.version !== saved.version) {
          fail(
            `saveConflict(stale save error) is ${show(conflict)}, expected {version: ${saved.version}}`
          );
        }
        if (subject.host.saveConflict(new Error('unrelated')) !== null) {
          fail('saveConflict must give null for an error that is not a conflict');
        }
      },
    },
    {
      name: 'useReplaceBindings answers bindings with ids, and useScene shows them',
      async run() {
        const {view, scene} = await openScene(await create());
        await during(() =>
          view.result.current.save.mutateAsync({
            sceneId: scene.id,
            expectedVersion: scene.version,
            document: documentWithNode(scene.document),
          })
        );
        const bindings = await during(() =>
          view.result.current.replace.mutateAsync({
            sceneId: scene.id,
            bindings: [BINDING],
          })
        );
        if (
          bindings.length !== 1 ||
          typeof bindings[0].id !== 'string' ||
          bindings[0].id === ''
        ) {
          fail(`useReplaceBindings answered ${show(bindings)}`);
        }
        await settled(
          () =>
            view.result.current.scene.data?.bindings.some(
              binding => binding.id === bindings[0].id
            ) || undefined,
          'the replaced binding in useScene().data.bindings'
        );
      },
    },
    {
      name: 'writeValues answers {rejected}, and useValues shows the written value',
      async run() {
        const subject = await create();
        const {view, scene} = await openScene(subject);
        await during(() =>
          view.result.current.save.mutateAsync({
            sceneId: scene.id,
            expectedVersion: scene.version,
            document: documentWithNode(scene.document),
          })
        );
        await during(() =>
          view.result.current.replace.mutateAsync({
            sceneId: scene.id,
            bindings: [BINDING],
          })
        );
        const outcome = await during(() =>
          subject.host.writeValues(scene.id, {[CHANNEL_KEY]: 3})
        );
        if (!Array.isArray(outcome?.rejected)) {
          fail(`writeValues answered ${show(outcome)}, expected {rejected: [...]}`);
        }
        if (outcome.rejected.some(entry => entry.key === CHANNEL_KEY)) {
          fail(`writeValues rejected the key of a value binding: ${show(outcome)}`);
        }
        await settled(
          () =>
            view.result.current.values.data?.values[CHANNEL_KEY]?.value === 3 ||
            undefined,
          `useValues().data.values['${CHANNEL_KEY}'].value === 3`
        );
      },
    },
    {
      name: 'useAssets keeps the same list across renders',
      async run() {
        const {host} = await create();
        const view = harness.renderHook(() => host.useAssets());
        const assets = await settled(
          () => view.result.current.data,
          'useAssets().data'
        );
        view.rerender();
        if (view.result.current.data !== assets) {
          fail('useAssets().data is a new array after a re-render with no change');
        }
      },
    },
  ];
}
