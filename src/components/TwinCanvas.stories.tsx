import {useCallback, useRef, useState} from 'react';

import TwinCanvas, {
  type TwinImmersiveApi,
  type TwinViewApi,
} from '@/components/TwinCanvas';
import TwinEnterSiteMenu from '@/components/TwinEnterSiteMenu';
import TwinImmersiveOverlay from '@/components/TwinImmersiveOverlay';
import TwinViewMenu from '@/components/TwinViewMenu';
import {createTwinNode, type TwinNode} from '@/lib/twin/document';
import type {TwinImmersiveState} from '@/lib/twin/immersive';
import {defaultParams, getParametricBuilder} from '@/lib/twin/parametric';

import type {Meta, StoryObj} from '@storybook/react-vite';

/**
 * 내장 카탈로그에서 고른 장비 몇 개와 시점 카메라 · 작업자 · 바닥. 편집기처럼 빌더의 기본 파라미터로 놓는다. 하늘(`sky-dome`)은
 * 넣지 않는다: three 0.183 의 `Sky` 가 노출 1 에서 하얗게 타고, 그 하늘로 구운 환경맵이 설비를 검게 만든다(twin.cvp.run
 * 과 같은 코드다. 디지털 트윈 라이브러리 추출 로드맵의 Phase 3 "구현 중 드러난 것").
 */
function sampleNodes(): TwinNode[] {
  const place = (
    builderId: string,
    name: string,
    position: [number, number, number],
    rotation: [number, number, number] = [0, 0, 0]
  ) => {
    const builder = getParametricBuilder(builderId);
    return builder
      ? [
          createTwinNode(
            {kind: 'parametric', builderId, params: defaultParams(builder)},
            {id: builderId, name, position, rotation}
          ),
        ]
      : [];
  };
  return [
    ...place('ground-plane', 'Ground', [0, 0, 0]),
    ...place('conveyor-belt', 'Conveyor', [0, 0, 0]),
    ...place('robot-arm', 'Robot arm', [0, 0, 2.5]),
    ...place('cnc-machine', 'CNC', [-6, 0, -3]),
    ...place('press-machine', 'Press', [6, 0, -3]),
    ...place('storage-tank', 'Tank', [9, 0, 4]),
    ...place('worker', 'Operator', [-3, 0, 3]),
    ...place('scene-camera', 'Dock camera', [12, 4, 12], [-15, 45, 0]),
  ];
}

/** 캔버스와 보기 메뉴 · 현장 들어가기(1인칭)를 뷰어처럼 잇는다. */
function CanvasDemo({nodes}: {nodes: TwinNode[]}) {
  const viewApi = useRef<TwinViewApi | null>(null);
  const immersiveApi = useRef<TwinImmersiveApi | null>(null);
  const [activeCameraId, setActiveCameraId] = useState<string | null>(null);
  const [immersive, setImmersive] = useState<TwinImmersiveState | null>(null);
  const [spawn, setSpawn] = useState<string | null>(null);
  const [follow, setFollow] = useState(false);
  const [locked, setLocked] = useState(false);
  const [lockedOnce, setLockedOnce] = useState(false);
  const onViewReady = useCallback((api: TwinViewApi | null) => {
    viewApi.current = api;
  }, []);
  const onImmersiveReady = useCallback((api: TwinImmersiveApi | null) => {
    immersiveApi.current = api;
  }, []);
  const leave = () => {
    immersiveApi.current?.leave();
    setImmersive(null);
    setLockedOnce(false);
  };

  return (
    <div className="relative h-[560px] w-full overflow-hidden rounded-md border">
      <TwinCanvas
        nodes={nodes}
        readOnly
        activeCameraId={activeCameraId}
        onActiveCameraChange={setActiveCameraId}
        onViewReady={onViewReady}
        immersive={immersive}
        onImmersiveReady={onImmersiveReady}
        onImmersiveExit={() => setImmersive(null)}
        onImmersiveLockChange={next => {
          setLocked(next);
          if (next) setLockedOnce(true);
        }}
      />
      {immersive?.mode === 'desktop' && !locked && (
        <TwinImmersiveOverlay
          phase={lockedOnce ? 'paused' : 'start'}
          onResume={() => immersiveApi.current?.requestPointerLock()}
          onLeave={leave}
        />
      )}
      <div className="absolute top-3 right-3 flex items-start gap-2">
        {immersive === null && (
          <TwinViewMenu
            nodes={nodes}
            activeCameraId={activeCameraId}
            onActiveCameraChange={setActiveCameraId}
            onPreset={(view, opposite) => viewApi.current?.preset(view, opposite)}
            onFit={() => viewApi.current?.fit()}
          />
        )}
        <TwinEnterSiteMenu
          nodes={nodes}
          active={immersive}
          spawnChoice={spawn}
          onSpawnChoice={setSpawn}
          follow={follow}
          onFollowChange={setFollow}
          onEnter={mode => setImmersive({mode, avatarId: spawn, follow})}
          onExit={leave}
        />
      </div>
    </div>
  );
}

const meta = {
  title: 'components/twin/TwinCanvas',
  component: CanvasDemo,
  parameters: {layout: 'fullscreen'},
} satisfies Meta<typeof CanvasDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const BuiltinCatalog: Story = {args: {nodes: sampleNodes()}};

export const Empty: Story = {args: {nodes: []}};
