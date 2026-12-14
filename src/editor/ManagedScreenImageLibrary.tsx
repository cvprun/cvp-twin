import type {ScreenImageLibrarySlotProps} from '@/editor/components/BindingTargets';
import ScreenImageLibrary from '@/editor/components/ScreenImageLibrary';
import {useScreenImageLibrary} from '@/editor/hooks/useScreenImageLibrary';

/**
 * 바인딩의 '관리' 단추가 여는 화면 그림 라이브러리(`BindingPanel` 의 `screenImages.renderLibrary` 슬롯). 고르는
 * 칸마다 하나씩 그리므로 창마다 자기 알림 · 지우기 확인을 든다(전에 창이 host 를 직접 읽던 때와 같다).
 *
 * L2 훅(`useScreenImageLibrary`)과 L1 조각(`ScreenImageLibrary`)을 묶으므로 L1 폴더(`components/`)에 두지 않는다.
 * `TwinSceneEditor` 와 같은 조립 층이다. host 에 화면 그림 묶음이 없으면 아무것도 그리지 않는다.
 */
export default function ManagedScreenImageLibrary(props: ScreenImageLibrarySlotProps) {
  const library = useScreenImageLibrary();
  return library ? <ScreenImageLibrary {...props} {...library} canManage /> : null;
}
