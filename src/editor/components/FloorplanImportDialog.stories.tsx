import FloorplanImportDialog from '@/editor/components/FloorplanImportDialog';
import ROOM_DXF from '@/lib/dxf/__fixtures__/room.dxf?raw';
import {parseDxf} from '@/lib/dxf';
import {
  DEFAULT_FLOORPLAN_OPTIONS,
  guessLayerRoles,
  readFloorplan,
} from '@/lib/twin/floorplan';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** 시험의 고정 도면(12 m × 8 m 방, mm 단위)을 읽은 값. 훅(`useFloorplanImport`)이 내는 것과 같다. */
const DOCUMENT = parseDxf(ROOM_DXF);
const ROLES = guessLayerRoles(DOCUMENT.layers);
const UNIT_SCALE = DOCUMENT.unitScale ?? 0.001;
const PLAN = readFloorplan(DOCUMENT, {
  unitScale: UNIT_SCALE,
  roles: ROLES,
  defaultThickness: DEFAULT_FLOORPLAN_OPTIONS.defaultThickness,
  includeSlab: true,
  includeColumns: true,
});

const meta = {
  title: 'editor/components/FloorplanImportDialog',
  component: FloorplanImportDialog,
  args: {open: true},
} satisfies Meta<typeof FloorplanImportDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 열린 직후 — 도면을 고르기 전. */
export const Open: Story = {};

export const Closed: Story = {
  args: {open: false},
};

/** 도면을 읽었다 — 레이어 역할 · 미리보기 · 요약. */
export const Read: Story = {
  args: {document: DOCUMENT, roles: ROLES, unitScale: UNIT_SCALE, plan: PLAN},
};

/** 벽 레이어를 무시로 바꿨다 — 세울 것이 없어 가져오기가 잠긴다. */
export const NoWalls: Story = {
  args: {
    document: DOCUMENT,
    roles: {...ROLES, 'A-WALL': 'ignore'},
    unitScale: UNIT_SCALE,
    plan: readFloorplan(DOCUMENT, {
      unitScale: UNIT_SCALE,
      roles: {...ROLES, 'A-WALL': 'ignore'},
      defaultThickness: DEFAULT_FLOORPLAN_OPTIONS.defaultThickness,
      includeSlab: true,
      includeColumns: true,
    }),
  },
};

/** 읽지 못했다 — 이유를 보인다. */
export const Unreadable: Story = {
  args: {error: '바이너리 DXF 입니다. CAD 에서 ASCII DXF 로 내보내 주세요.'},
};
