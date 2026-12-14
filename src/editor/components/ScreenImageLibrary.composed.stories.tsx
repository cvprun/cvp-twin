import {useState} from 'react';

import ScreenImageLibrary from '@/editor/components/ScreenImageLibrary';
import {useScreenImageLibrary} from '@/editor/hooks/useScreenImageLibrary';
import {createFakeHost} from '@/host/fake-host';
import {withHost} from '@/host/story';
import type {TwinScreenImage} from '@/types/twin';

import type {Meta, StoryObj} from '@storybook/react-vite';

function image(
  id: string,
  name: string,
  width: number,
  height: number
): TwinScreenImage {
  return {
    id,
    project_id: 'project-1',
    name,
    content_type: 'image/png',
    byte_size: 20480,
    width,
    height,
    created_by: null,
    created_at: '2026-11-17T00:00:00.000Z',
  };
}

const IMAGES = [
  image('11111111-1111-4111-8111-111111111111', 'Line A 안내판', 1920, 1080),
  image('22222222-2222-4222-8222-222222222222', '안전 수칙', 1080, 1920),
];

/** 이름을 적은 SVG 를 주소로 주는 가짜 host. 올린 그림은 주소가 없어 대체 칸으로 그린다. */
function host() {
  const base = createFakeHost({screenImages: IMAGES});
  return createFakeHost(
    {screenImages: IMAGES},
    {
      screenImages: {
        ...base.screenImages!,
        imageUrl: imageId => {
          const item = IMAGES.find(entry => entry.id === imageId);
          if (!item) {
            return null;
          }
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${item.width}" height="${item.height}"><rect width="100%" height="100%" fill="#1e293b"/><text x="50%" y="50%" fill="#e2e8f0" font-size="${Math.round(item.height / 10)}" text-anchor="middle" dominant-baseline="middle">${item.name}</text></svg>`;
          return `data:image/svg+xml,${encodeURIComponent(svg)}`;
        },
      },
    }
  );
}

/** host 의 화면 그림을 훅(`useScreenImageLibrary`)으로 읽어 창에 넘긴다. 올리기 · 지우기가 가짜 host 에 닿는다. */
function ComposedScreenImageLibrary() {
  const library = useScreenImageLibrary();
  const [selectedId, setSelectedId] = useState<string | null>(IMAGES[0].id);
  if (!library) {
    return null;
  }
  return (
    <ScreenImageLibrary
      {...library}
      open
      canManage
      selectedId={selectedId}
      onPick={setSelectedId}
    />
  );
}

const meta = {
  title: 'editor/composed/ScreenImageLibrary',
  component: ComposedScreenImageLibrary,
  decorators: [withHost(host())],
} satisfies Meta<typeof ComposedScreenImageLibrary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
