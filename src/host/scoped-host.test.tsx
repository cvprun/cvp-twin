import {useEffect, useMemo} from 'react';

import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {useTwinModelUrls} from '@/canvas/useTwinModelUrls';
import {createFakeHost, fakeScene} from '@/host/fake-host';
import TwinHostProvider from '@/host/HostProvider';
import {useHostFunctions} from '@/host/hooks';
import {useScenePhase} from '@/scene/useScenePhase';

/**
 * 범위(프로젝트)마다 만든 host(docs/guides/host-port.md 의 "host 의 수명과 범위"). host 는 마운트되어 있는 동안 같은
 * 객체이고, 범위가 바뀌면 `key` 로 다시 마운트한다.
 */

const MODEL = {modelId: 'm1', key: 'k'};

/** 범위를 클로저로 드는 host. 보통 함수가 `this` 없이 불려도 범위를 안다. */
function scopedHost(scope: string) {
  return createFakeHost(
    {scene: fakeScene({name: `Scene of ${scope}`})},
    {
      modelContentUrl: ({modelId}) => `${scope}/models/${modelId}`,
      errorText: () => `${scope}: failed`,
    }
  );
}

interface ProbeProps {
  onUrlFunction?: (fn: unknown) => void;
  onMount?: () => void;
}

/** 씬 이름 · 모델 주소 · 떼어 낸 보통 함수의 결과를 그린다. */
function Probe({onUrlFunction, onMount}: ProbeProps) {
  const {scene} = useScenePhase('scene-1');
  const {modelContentUrl} = useTwinModelUrls();
  const {modelContentUrl: rawUrl, errorText} = useHostFunctions();
  onUrlFunction?.(modelContentUrl);
  useEffect(() => {
    onMount?.();
  }, [onMount]);
  return (
    <ul>
      <li>{scene?.name}</li>
      <li>{modelContentUrl(MODEL)}</li>
      <li>{rawUrl(MODEL)}</li>
      <li>{errorText(new Error('x'))}</li>
    </ul>
  );
}

/** 앱의 페이지처럼 범위마다 host 를 `useMemo` 로 들고 `key` 로 다시 마운트한다. */
function ScopedPage({
  scope,
  tick,
  ...probe
}: ProbeProps & {scope: string; tick?: number}) {
  const host = useMemo(() => scopedHost(scope), [scope]);
  return (
    <TwinHostProvider key={scope} host={host}>
      <span hidden>{tick}</span>
      <Probe {...probe} />
    </TwinHostProvider>
  );
}

describe('범위가 있는 host', () => {
  it('useMemo 로 든 host 는 부모가 다시 그려도 같은 객체이고 주소 함수가 바뀌지 않는다', async () => {
    const seen: unknown[] = [];
    const onUrlFunction = (fn: unknown) => seen.push(fn);
    const {rerender} = render(
      <ScopedPage scope="a" tick={0} onUrlFunction={onUrlFunction} />
    );
    await screen.findByText('Scene of a');

    rerender(<ScopedPage scope="a" tick={1} onUrlFunction={onUrlFunction} />);

    expect(seen.length).toBeGreaterThan(1);
    expect(new Set(seen).size).toBe(1);
  });

  it('범위가 바뀌어 key 로 다시 마운트하면 새 범위의 씬과 주소를 쓴다', async () => {
    const onMount = vi.fn();
    const {rerender} = render(<ScopedPage scope="a" onMount={onMount} />);
    await screen.findByText('Scene of a');
    expect(screen.getAllByText('a/models/m1')).toHaveLength(2);
    expect(onMount).toHaveBeenCalledTimes(1);

    rerender(<ScopedPage scope="b" onMount={onMount} />);

    await screen.findByText('Scene of b');
    expect(screen.queryByText('Scene of a')).toBeNull();
    expect(screen.getAllByText('b/models/m1')).toHaveLength(2);
    expect(onMount).toHaveBeenCalledTimes(2);
  });

  it('보통 함수는 this 없이 불려도 범위의 값을 낸다', async () => {
    render(<ScopedPage scope="c" />);

    await screen.findByText('Scene of c');
    expect(screen.getAllByText('c/models/m1')).toHaveLength(2);
    expect(screen.getByText('c: failed')).toBeTruthy();
  });
});
