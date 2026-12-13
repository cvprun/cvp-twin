import {useEffect} from 'react';

import TwinViewer from '@/viewer/TwinViewer';
import TwinHostProvider from '@/host/HostProvider';
import {sampleLineHost as host} from '@/host/story-scene';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** 컨베이어 속도가 1초마다 바뀐다(바깥의 값 변경). 스토리를 떠나면 멈춘다. */
function useWave(target: ReturnType<typeof host>) {
  useEffect(() => {
    const timer = setInterval(() => {
      const speed = 1.4 + Math.sin(Date.now() / 2000) * 0.6;
      target.setValues({
        'belt-1.speed': {
          value: Math.round(speed * 10) / 10,
          at: new Date().toISOString(),
        },
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [target]);
}

const LIVE = host();
const READ_ONLY = host({writable: false});
const BARE = host(
  {},
  {scenarios: undefined, recordings: undefined, screenImages: undefined}
);
const MISSING = host({scene: null});

function Frame({
  target,
  live = false,
}: {
  target: ReturnType<typeof host>;
  live?: boolean;
}) {
  return (
    <TwinHostProvider host={target}>
      {live ? <Wave target={target} /> : null}
      <div className="h-[40rem]">
        <TwinViewer
          sceneId="scene-1"
          onOpenEditor={() => {}}
          headerEnd={<span className="text-xs text-muted-foreground">host</span>}
        />
      </div>
    </TwinHostProvider>
  );
}

function Wave({target}: {target: ReturnType<typeof host>}) {
  useWave(target);
  return null;
}

const meta = {
  title: 'viewer/TwinViewer',
  component: Frame,
  parameters: {layout: 'fullscreen'},
  args: {target: LIVE},
} satisfies Meta<typeof Frame>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 값이 흐르는 뷰어. 컨베이어 속도가 1초마다 바뀐다. 값 패널에서 값을 쓰고, What-if 로 각본(야간 감속)을 돌리고,
 * 되감기로 기록(20초)을 다시 본다.
 */
export const Live: Story = {args: {target: LIVE, live: true}};

/** 쓸 수 없는 사람 — 값 패널은 보기만 하고 기록 · 편집 단추가 없다. */
export const ReadOnly: Story = {args: {target: READ_ONLY}};

/** 시나리오 · 녹화 · 화면 그림 묶음을 주지 않은 host — What-if · 기록 · 되감기 단추가 없다. */
export const WithoutFeatures: Story = {args: {target: BARE}};

/** 없는 씬. */
export const NotFound: Story = {args: {target: MISSING}};
