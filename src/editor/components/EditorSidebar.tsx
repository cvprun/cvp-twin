import type {ReactNode} from 'react';

import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';

export interface EditorSidebarProps {
  /** 폭(px). */
  width: number;
  /** 구분선에서 포인터를 누른 자리(`clientX`). 끌기는 부르는 쪽이 한다(`useResizableSidebar`). */
  onResizeStart?: (clientX: number) => void;
  children?: ReactNode;
}

/**
 * 편집기의 오른쪽 사이드바. 라벨링 편집기와 같은 틀 — 끌어서 폭을 바꾸는 구분선 + 오브젝트 목록 하나. 속성·데이터
 * 연결은 따로 쌓지 않고 각 행 아래에 펼친다. 넓은 화면(xl)에서만 보인다.
 */
export default function EditorSidebar({
  width,
  onResizeStart,
  children,
}: EditorSidebarProps) {
  const {t} = useTranslation(twinNs);
  return (
    <>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t('editor.resizeSidebar')}
        className="hidden w-1 shrink-0 cursor-col-resize bg-border transition-colors hover:bg-primary/40 xl:block"
        onPointerDown={event => {
          event.preventDefault();
          onResizeStart?.(event.clientX);
        }}
      />
      <aside style={{width}} className="hidden shrink-0 flex-col bg-sidebar xl:flex">
        {children}
      </aside>
    </>
  );
}
