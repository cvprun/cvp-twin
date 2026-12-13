import TwinSceneEditor from '@/editor/TwinSceneEditor';
import TwinHostProvider from '@/host/HostProvider';
import {sampleLineHost} from '@/host/story-scene';

import type {Meta, StoryObj} from '@storybook/react-vite';

const EDITABLE = sampleLineHost();
const READ_ONLY = sampleLineHost({writable: false});
const BARE = sampleLineHost(
  {},
  {thumbnail: undefined, models: undefined, screenImages: undefined}
);

function Frame({target}: {target: ReturnType<typeof sampleLineHost>}) {
  return (
    <TwinHostProvider host={target}>
      <div className="h-[44rem]">
        <TwinSceneEditor
          sceneId="scene-1"
          onExit={() => {}}
          onOpenViewer={() => {}}
          headerEnd={<span className="text-xs text-muted-foreground">host</span>}
        />
      </div>
    </TwinHostProvider>
  );
}

const meta = {
  title: 'editor/TwinSceneEditor',
  component: Frame,
  parameters: {layout: 'fullscreen'},
  args: {target: EDITABLE},
} satisfies Meta<typeof Frame>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 편집기. 카탈로그에서 장비를 놓고, 고른 것을 기즈모로 옮기고, 선택 도구 막대의 벽 그리기로 바닥을 찍어 벽을
 * 세우고, 목록에서 펼친 행의 데이터 연결 탭으로 바인딩을 고친다. 저장하면 가짜 host 의 메모리에 남는다.
 */
export const Editable: Story = {};

/** 쓸 수 없다 — 저장 · 도구 막대가 없고 보기만 한다. */
export const ReadOnly: Story = {args: {target: READ_ONLY}};

/** 썸네일 · 모델 · 화면 그림 묶음이 없는 host — 올린 모델 탭과 화면 바인딩이 없다. */
export const WithoutFeatures: Story = {args: {target: BARE}};
