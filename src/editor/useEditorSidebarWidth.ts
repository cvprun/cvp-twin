import {usePersistentState} from '@/ui/usePersistentState';
import {
  parseSidebarWidth,
  useResizableSidebar,
  type ResizableSidebar,
} from '@/ui/useResizableSidebar';

export interface EditorSidebarWidthOptions {
  /** controlled 폭. */
  sidebarWidth?: number;
  /** 처음 폭(uncontrolled). */
  defaultSidebarWidth?: number;
  onSidebarWidthChange?: (width: number) => void;
  onSidebarWidthCommit?: (width: number) => void;
}

// 오른쪽 사이드바(오브젝트 목록) 폭. 라벨링 편집기와 같은 범위로 끌어 바꾸고, 손을 떼면 기억한다 — 파라미터가 많은
// 빌더는 좁은 열에서 칸이 잘린다.
const MIN_WIDTH = 220;
const MAX_WIDTH = 640;
const DEFAULT_WIDTH = 288;
const STORAGE_KEY = 'cvp.twin.sidebarWidth';
/** 저장된 폭은 숫자 글이다(`'388'`). 범위를 벗어난 옛 값은 버리고 기본 폭으로 시작한다. */
const STORAGE = {
  parse: (raw: string) => parseSidebarWidth(raw, {min: MIN_WIDTH, max: MAX_WIDTH}),
  serialize: String,
};

/**
 * `TwinSceneEditor` 의 사이드바 폭. 폭을 받지 않으면(`sidebarWidth` · `defaultSidebarWidth` 가 모두 없다) 손을 뗄
 * 때 브라우저에 기억하고 다음에 그 폭으로 시작한다(`localStorage` 의 `cvp.twin.sidebarWidth`, D9). 저장소는 조립
 * 화면의 기본 동작이라 L2 훅 폴더가 아니라 화면 곁에 둔다.
 */
export function useEditorSidebarWidth({
  sidebarWidth,
  defaultSidebarWidth,
  onSidebarWidthChange,
  onSidebarWidthCommit,
}: EditorSidebarWidthOptions): ResizableSidebar {
  const remember = sidebarWidth === undefined && defaultSidebarWidth === undefined;
  const [storedWidth, storeWidth] = usePersistentState(
    STORAGE_KEY,
    DEFAULT_WIDTH,
    STORAGE
  );
  return useResizableSidebar({
    width: sidebarWidth,
    defaultWidth: defaultSidebarWidth ?? storedWidth,
    onWidthChange: onSidebarWidthChange,
    // 저장은 손을 뗄 때 한 번 한다. 끄는 동안의 폭은 사이드바 훅이 든다.
    onWidthCommit: width => {
      if (remember) {
        storeWidth(width);
      }
      onSidebarWidthCommit?.(width);
    },
    min: MIN_WIDTH,
    max: MAX_WIDTH,
  });
}
