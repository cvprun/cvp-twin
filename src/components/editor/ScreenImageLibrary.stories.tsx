import ScreenImageLibrary from '@/components/editor/ScreenImageLibrary';
import {createFakeHost} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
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
  image('33333333-3333-4333-8333-333333333333', '생산 현황판', 1280, 720),
];

/** 이미지 이름을 적은 SVG. 가로세로는 이미지의 것이다. */
function picture(item: TwinScreenImage): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${item.width}" height="${item.height}"><rect width="100%" height="100%" fill="#1e293b"/><text x="50%" y="50%" fill="#e2e8f0" font-size="${Math.round(item.height / 10)}" text-anchor="middle" dominant-baseline="middle">${item.name}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function host(images: TwinScreenImage[], overrides: Partial<TwinHost> = {}) {
  const base = createFakeHost({screenImages: images});
  return createFakeHost(
    {screenImages: images},
    {
      screenImages: {
        ...base.screenImages!,
        imageUrl: imageId => {
          const found = images.find(item => item.id === imageId);
          return found ? picture(found) : null;
        },
      },
      ...overrides,
    }
  );
}

const meta = {
  title: 'components/twin/editor/ScreenImageLibrary',
  component: ScreenImageLibrary,
  args: {open: true, selectedId: IMAGES[0].id, canManage: true},
  decorators: [withHost(host(IMAGES))],
} satisfies Meta<typeof ScreenImageLibrary>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 쓸 수 있다 — 고르기 · 올리기 · 지우기. */
export const Manage: Story = {};

/** 고르기만 한다. */
export const PickOnly: Story = {args: {canManage: false}};

/** 아직 올린 이미지가 없다. */
export const Empty: Story = {decorators: [withHost(host([]))]};

/** 목록을 받지 못했다. */
export const Failed: Story = {
  decorators: [
    withHost(
      (() => {
        const base = host([]);
        return createFakeHost(
          {},
          {
            screenImages: {
              ...base.screenImages!,
              useScreenImages: () => ({
                data: undefined,
                isLoading: false,
                isError: true,
                refetch: () => {},
              }),
            },
          }
        );
      })()
    ),
  ],
};
