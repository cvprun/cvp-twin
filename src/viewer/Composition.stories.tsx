import {sampleLineHost} from '@/host/story-scene';
import {
  ScenePhaseFrame,
  TwinCanvas,
  TwinHostProvider,
  useTwinModelUrls,
  useTwinScreenMedia,
} from '@/index';
import {
  TwinStatusOverlay,
  ValuesPanel,
  ViewerSkeleton,
  useTwinReadings,
  useTwinValueControls,
  useTwinViewerScene,
} from '@/viewer';

import type {Meta, StoryObj} from '@storybook/react-vite';

/**
 * 직접 조립. 공개 진입점(`@cvprun/twin/viewer` · 루트의 캔버스 · 틀 · host)만으로 실시간 값만 보는 뷰어를 짠다.
 * 데이터 훅이 host 를 잇고, 캔버스 · 상태 덮개 · 값 패널은 그 값을 props 로 받는다. 각본 · 녹화 · 현장 몰입이
 * 없다. host 는 스토리의 가짜 host 다.
 */
function ComposedViewer({sceneId}: {sceneId: string}) {
  const scene = useTwinViewerScene(sceneId);
  const values = useTwinValueControls(sceneId, {
    nodes: scene.nodes,
    bindings: scene.bindings,
  });
  const {live} = values;
  const {readings, statusEmissive, animation} = useTwinReadings(
    scene.nodes,
    scene.bindings,
    {values: live.values, staleKeys: live.staleKeys}
  );
  const modelUrls = useTwinModelUrls();
  const screenMedia = useTwinScreenMedia(scene.bindings);

  if (scene.phase !== 'ready' || !scene.scene) {
    return (
      <ScenePhaseFrame
        phase={scene.phase}
        skeleton={<ViewerSkeleton />}
        onRetry={scene.retry}
      />
    );
  }
  return (
    <div className="flex h-full">
      <div className="relative min-w-0 flex-1">
        <TwinCanvas
          {...modelUrls}
          className="h-full w-full"
          nodes={scene.nodes}
          readOnly
          statusEmissive={statusEmissive}
          animation={animation}
          screenMedia={screenMedia}
        />
        <TwinStatusOverlay
          className="absolute left-2 top-2"
          mode={live.mode}
          status={live.status}
          readings={readings}
          updatedAt={live.updatedAt}
          issues={live.issues}
          formatTime={scene.formatTime}
          toISOString={scene.toISOString}
        />
      </div>
      <aside className="w-80 border-l">
        <ValuesPanel
          {...values.panel}
          readOnly={!scene.canAuthor}
          formatTime={scene.formatTime}
          toISOString={scene.toISOString}
        />
      </aside>
    </div>
  );
}

const HOST = sampleLineHost();

const meta = {
  title: 'viewer/Composition',
  component: ComposedViewer,
  args: {sceneId: 'scene-1'},
  decorators: [
    Story => (
      <TwinHostProvider host={HOST}>
        <div className="h-[40rem] border">
          <Story />
        </div>
      </TwinHostProvider>
    ),
  ],
} satisfies Meta<typeof ComposedViewer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
