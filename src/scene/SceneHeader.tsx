import type {ReactNode} from 'react';

import {Box} from 'lucide-react';

import ShimmerBlock from '@/ui/ShimmerBlock';

export interface SceneHeaderProps {
  /** 앞(host 의 빵부스러기 · 뒤로 가기). */
  start?: ReactNode;
  /** 씬 이름. 없으면(불러오는 중) 골격을 둔다. */
  title?: string;
  /** 화면의 단추. */
  actions?: ReactNode;
  /** 끝(host 의 설정 등). */
  end?: ReactNode;
}

/** 뷰어 · 편집기의 제목 줄. 앞 · 씬 이름 · 화면의 단추 · 끝의 순서다. 이름이 없으면(불러오는 중) 골격을 둔다. */
export default function SceneHeader({start, title, actions, end}: SceneHeaderProps) {
  return (
    <header className="flex min-h-12 items-center gap-3 border-b px-4 py-2">
      {start}
      <h1 className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
        <Box className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        {title === undefined ? (
          <ShimmerBlock className="h-4 w-40 rounded" />
        ) : (
          <span className="truncate">{title}</span>
        )}
      </h1>
      {actions}
      {end}
    </header>
  );
}
