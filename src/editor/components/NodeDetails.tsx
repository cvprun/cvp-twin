import type {ReactNode} from 'react';

import {Cable, SlidersHorizontal} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/ui/tabs';
import {cn} from '@/ui/cn';
import {twinNs} from '@/i18n/useTwinI18n';

export type NodeDetailsTab = 'properties' | 'bindings';

export interface NodeDetailsProps {
  tab?: NodeDetailsTab;
  onTabChange?: (tab: NodeDetailsTab) => void;
  /** 이 노드의 바인딩 수. 속성 탭에 있어도 연결 여부가 보이게 탭에 단다. */
  bindingCount?: number;
  /** 빈 칸이 남은 바인딩이 있다. 개수를 경고색으로 그린다. */
  bindingIncomplete?: boolean;
  /** 속성 탭 본문(`NodeInspector`). */
  properties?: ReactNode;
  /** 데이터 연결 탭 본문(`BindingPanel`). */
  bindings?: ReactNode;
  className?: string;
}

// 라벨링 에디터 사이드바의 서브탭과 같은 밑줄형이다. 위의 행 카드(테두리 상자)와
// 같은 모양이면 계층이 헷갈리므로, 배경 없는 줄에 활성 탭만 primary 밑줄을 긋는다.
const SUBTAB_LIST_CLASS =
  'grid h-8 w-full grid-cols-2 rounded-none border-b border-border bg-transparent p-0';
const SUBTAB_TRIGGER_CLASS =
  '-mb-px min-w-0 gap-1 rounded-none border-b-2 border-transparent px-1 text-[11px] ' +
  'data-[state=active]:border-primary data-[state=active]:bg-transparent ' +
  'data-[state=active]:shadow-none';

/**
 * 오브젝트 행을 펼쳤을 때 보이는 상세 — 속성과 데이터 연결을 서브탭으로 나눈다.
 *
 * 둘을 위아래로 이어 붙이면 펼친 행 하나가 목록 전체를 밀어낼 만큼 길어진다. 어느
 * 탭을 볼지는 페이지가 들고 있어, 다른 행을 펼쳐도 마지막에 보던 탭이 그대로 열린다
 * (여러 오브젝트를 차례로 데이터에 연결할 때 매번 탭을 다시 고르지 않는다).
 */
export default function NodeDetails({
  tab = 'properties',
  onTabChange,
  bindingCount = 0,
  bindingIncomplete = false,
  properties,
  bindings,
  className,
}: NodeDetailsProps) {
  const {t} = useTranslation(twinNs);

  return (
    <Tabs
      value={tab}
      onValueChange={value => onTabChange?.(value as NodeDetailsTab)}
      className={cn('flex flex-col', className)}
    >
      <TabsList className={SUBTAB_LIST_CLASS}>
        <TabsTrigger value="properties" className={SUBTAB_TRIGGER_CLASS}>
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 truncate">{t('editor.tabs.properties')}</span>
        </TabsTrigger>
        <TabsTrigger value="bindings" className={SUBTAB_TRIGGER_CLASS}>
          <Cable className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 truncate">{t('editor.tabs.bindings')}</span>
          {bindingCount > 0 && (
            <span
              className={cn(
                'shrink-0 rounded px-1 font-mono text-[10px]',
                bindingIncomplete
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-500'
                  : 'bg-muted text-muted-foreground'
              )}
              data-testid="node-details-binding-count"
            >
              {bindingCount}
            </span>
          )}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="properties" className="mt-0">
        {properties}
      </TabsContent>
      <TabsContent value="bindings" className="mt-0">
        {bindings}
      </TabsContent>
    </Tabs>
  );
}
