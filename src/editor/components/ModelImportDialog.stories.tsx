import ModelImportDialog from '@/editor/components/ModelImportDialog';
import {TWIN_DEFAULT_LIMITS} from '@/lib/twin/limits';
import type {GlbInspection} from '@/lib/twin/model-import';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** 검사에 통과한 GLB. 미리보기 장면(`scene`)은 실제 파싱이 있어야 생겨 스토리에는 없다. */
const PASSED: GlbInspection = {
  ok: true,
  reasons: [],
  warnings: [],
  bbox: {w: 62.4, h: 9.8, d: 38.1, minY: 0},
  triangles: 148_320,
  byteSize: 18_400_000,
};

const meta = {
  title: 'editor/components/ModelImportDialog',
  component: ModelImportDialog,
  args: {open: true, maxBytes: TWIN_DEFAULT_LIMITS.modelMaxBytes},
} satisfies Meta<typeof ModelImportDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 열린 직후 — 파일을 고르기 전. */
export const Open: Story = {};

export const Closed: Story = {
  args: {open: false},
};

/** 검사하는 중이다. */
export const Inspecting: Story = {
  args: {inspecting: true},
};

/** 검사를 통과했다 — 치수 · 삼각형 수 · 용량과 이름 · 단위. */
export const Inspected: Story = {
  args: {inspection: PASSED, name: '1층 공장동'},
};

/** 단위가 의심스럽다 — 경고는 보이되 가져오기를 막지 않는다. */
export const UnitSuspect: Story = {
  args: {
    inspection: {
      ...PASSED,
      warnings: ['unitSuspect'],
      bbox: {w: 62400, h: 9800, d: 38100},
    },
    name: 'hall',
  },
};

/** 거부됐다 — 사유를 보이고 가져오기를 잠근다. */
export const Rejected: Story = {
  args: {
    inspection: {...PASSED, ok: false, reasons: ['draco']},
    name: 'hall',
  },
};

/** 올리는 중 — 진행률. 입력 · 취소 · 닫기가 잠긴다. */
export const Uploading: Story = {
  args: {inspection: PASSED, name: '1층 공장동', percent: 42},
};

/** 올리기가 실패했다. */
export const Failed: Story = {
  args: {inspection: PASSED, name: '1층 공장동', error: '저장 공간이 부족합니다.'},
};
