import {type ReactNode, memo, useCallback, useEffect, useRef} from 'react';

import {Cable, ChevronRight, Eye, EyeOff, Lock, LockOpen, Sun} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import Hint from '@/ui/Hint';
import type {TwinNode} from '@/lib/twin/document';
import {isEnvironmentNode} from '@/lib/twin/environment';
import {cn} from '@/ui/cn';
import {twinNs} from '@/i18n/useTwinI18n';

/** 노드 하나의 데이터 연결 요약. 행 끝 배지가 쓴다. */
export interface NodeBindingSummary {
  count: number;
  /** 대상 칸을 다 채우지 않은 바인딩이 있다 — 그대로 저장하면 거절된다. */
  incomplete: boolean;
}

export interface SceneTreeProps {
  nodes?: readonly TwinNode[];
  selectedIds?: readonly string[];
  /** 상세(속성·데이터 연결)를 펼친 노드 id. 기본은 전부 접힘이다. */
  unfoldedIds?: readonly string[];
  /** 노드별 데이터 연결 요약. 바인딩이 있는 노드만 들어 있다. */
  bindingSummary?: ReadonlyMap<string, NodeBindingSummary>;
  onSelect?: (id: string, additive: boolean) => void;
  onToggleUnfold?: (id: string) => void;
  onToggleVisible?: (id: string) => void;
  onToggleLocked?: (id: string) => void;
  /** 펼친 행 아래에 그릴 상세. 없으면 접기 단추도 없다. */
  renderDetails?: (node: TwinNode) => ReactNode;
  className?: string;
}

const SOURCE_BADGE: Record<TwinNode['source']['kind'], string> = {
  primitive: 'P',
  asset: 'A',
  parametric: 'B',
  /** 프로젝트가 올린 GLB. 카탈로그 에셋(A)과 갈려야 어느 파일을 지우면 안 되는지 안다. */
  model: 'M',
};

const ROW_ICON_BUTTON_CLASS =
  'flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground';

/**
 * 씬 트리(오브젝트 목록).
 *
 * 캔버스에서 고르기 어려운 노드(다른 설비에 가렸거나 숨긴 것)를 위한 두 번째
 * 선택 경로다. 목록이 없으면 숨긴 노드는 다시 켤 방법이 사라진다.
 *
 * 속성과 데이터 연결은 따로 쌓인 패널이 아니라 **행 아래에 접었다 펼친다**(라벨링
 * 에디터의 오브젝트 목록과 같은 모양). 세 패널을 한 열에 나눠 쌓으면 어느 쪽도
 * 높이가 모자라 각자 스크롤하게 되고, 목록에서 고른 노드와 그 아래 폼이 서로 다른
 * 자리에 있어 무엇을 편집하는지 눈으로 이어 봐야 한다.
 */
export default function SceneTree({
  nodes = [],
  selectedIds = [],
  unfoldedIds = [],
  bindingSummary,
  onSelect,
  onToggleUnfold,
  onToggleVisible,
  onToggleLocked,
  renderDetails,
  className,
}: SceneTreeProps) {
  const {t} = useTranslation(twinNs);
  const selected = new Set(selectedIds);
  const unfolded = new Set(unfoldedIds);
  const viewportRef = useRef<HTMLDivElement>(null);
  /** 행 머리줄(펼친 본문 제외). 고른 노드로 목록을 옮길 때 쓴다. */
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const registerRow = useCallback((id: string, element: HTMLDivElement | null) => {
    if (element) {
      rowRefs.current.set(id, element);
    } else {
      rowRefs.current.delete(id);
    }
  }, []);

  // 캔버스에서 고른 노드가 목록 밖에 있으면 그 행으로 옮겨 간다. 도면 하나를
  // 가져오면 벽만 수백 개라, 고른 노드를 목록에서 찾아 내려가게 할 수는 없다.
  // 머리줄이 이미 보이면 옮기지 않는다 — 펼친 본문까지 보이게 하려고 들면 목록이
  // 본문 높이만큼 튀어 위쪽 행이 가려진다. 옮길 때는 머리줄을 위에 맞춰 그 아래로
  // 펼쳐진 속성이 보이게 한다.
  const anchorId = selectedIds[selectedIds.length - 1] ?? null;
  useEffect(() => {
    const header = anchorId ? rowRefs.current.get(anchorId) : undefined;
    const viewport = viewportRef.current;
    if (!header || !viewport) {
      return;
    }
    const view = viewport.getBoundingClientRect();
    const head = header.getBoundingClientRect();
    if (head.top >= view.top && head.bottom <= view.bottom) {
      return;
    }
    header.scrollIntoView({block: 'start'});
  }, [anchorId]);

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <h3 className="shrink-0 border-b px-3 py-2 text-xs font-medium text-muted-foreground">
        {t('editor.sceneTree', {count: nodes.length})}
      </h3>
      <div
        ref={viewportRef}
        className="min-h-0 flex-1 overflow-y-auto"
        data-testid="scene-tree-viewport"
      >
        {nodes.length === 0 ? (
          <p className="p-4 text-center text-xs text-muted-foreground">
            {t('editor.emptyScene')}
          </p>
        ) : (
          <ul className="space-y-1 p-2">
            {nodes.map(node => (
              <SceneTreeRow
                key={node.id}
                node={node}
                selected={selected.has(node.id)}
                unfolded={Boolean(renderDetails) && unfolded.has(node.id)}
                summary={bindingSummary?.get(node.id)}
                registerRow={registerRow}
                onSelect={onSelect}
                onToggleUnfold={onToggleUnfold}
                onToggleVisible={onToggleVisible}
                onToggleLocked={onToggleLocked}
                renderDetails={renderDetails}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

interface SceneTreeRowProps {
  node: TwinNode;
  selected: boolean;
  unfolded: boolean;
  summary?: NodeBindingSummary;
  registerRow: (id: string, element: HTMLDivElement | null) => void;
  onSelect?: (id: string, additive: boolean) => void;
  onToggleUnfold?: (id: string) => void;
  onToggleVisible?: (id: string) => void;
  onToggleLocked?: (id: string) => void;
  renderDetails?: (node: TwinNode) => ReactNode;
}

/**
 * 목록 한 행(과 펼친 본문).
 *
 * `memo` 로 감싼다. 짐벌로 끄는 동안 노드 배열이 프레임마다 바뀌는데, 바뀌는 것은
 * 끄는 노드 하나뿐이다 — 행 전체를 다시 그리면 도면을 가져온 씬(벽 수백 개)에서
 * 행마다 붙은 툴팁까지 매 프레임 다시 만든다.
 */
const SceneTreeRow = memo(function SceneTreeRow({
  node,
  selected,
  unfolded,
  summary,
  registerRow,
  onSelect,
  onToggleUnfold,
  onToggleVisible,
  onToggleLocked,
  renderDetails,
}: SceneTreeRowProps) {
  const {t} = useTranslation(twinNs);
  const foldLabel = unfolded ? t('editor.hideDetails') : t('editor.showDetails');
  const visibleLabel = node.visible ? t('editor.hide') : t('editor.show');
  const lockLabel = node.locked ? t('editor.unlock') : t('editor.lock');

  return (
    <li>
      <div
        ref={element => registerRow(node.id, element)}
        className={cn(
          'flex items-center gap-1 rounded border px-1 py-1 text-xs hover:bg-accent/50',
          selected && 'border-primary bg-accent',
          unfolded && 'rounded-b-none border-b-transparent'
        )}
        // 더블클릭은 그 노드만 고르고 상세를 펼친다 — 숫자를 고치러 가는 가장 빠른
        // 길이다(접기는 화살표로만 한다).
        onDoubleClick={() => {
          onSelect?.(node.id, false);
          if (renderDetails && !unfolded) {
            onToggleUnfold?.(node.id);
          }
        }}
      >
        {renderDetails && (
          <Hint label={foldLabel}>
            <button
              type="button"
              className={cn(ROW_ICON_BUTTON_CLASS, 'h-5 w-5')}
              aria-label={foldLabel}
              aria-expanded={unfolded}
              onClick={() => onToggleUnfold?.(node.id)}
              onDoubleClick={event => event.stopPropagation()}
            >
              <ChevronRight
                className={cn(
                  'h-3.5 w-3.5 transition-transform duration-150',
                  unfolded && 'rotate-90'
                )}
              />
            </button>
          </Hint>
        )}
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left"
          aria-pressed={selected}
          onClick={event =>
            onSelect?.(node.id, event.shiftKey || event.ctrlKey || event.metaKey)
          }
        >
          {/* 환경은 설비가 아니라 배경이다. 목록에서 한눈에 갈려야
              "무엇을 지우면 원래 화면으로 돌아가는가" 가 보인다. */}
          {isEnvironmentNode(node) ? (
            <Sun
              className="h-3 w-3 shrink-0 text-muted-foreground"
              aria-label={t('category.environment')}
            />
          ) : (
            <span className="shrink-0 rounded bg-muted px-1 text-[10px] text-muted-foreground">
              {SOURCE_BADGE[node.source.kind]}
            </span>
          )}
          <span
            className={cn(
              'truncate',
              !node.visible && 'text-muted-foreground line-through'
            )}
          >
            {node.name}
          </span>
        </button>
        {summary && summary.count > 0 && <BindingBadge summary={summary} />}
        <Hint label={visibleLabel}>
          <button
            type="button"
            className={ROW_ICON_BUTTON_CLASS}
            aria-label={visibleLabel}
            onClick={() => onToggleVisible?.(node.id)}
            onDoubleClick={event => event.stopPropagation()}
          >
            {node.visible ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
          </button>
        </Hint>
        {onToggleLocked && (
          <Hint label={lockLabel}>
            <button
              type="button"
              className={ROW_ICON_BUTTON_CLASS}
              aria-label={lockLabel}
              aria-pressed={node.locked}
              onClick={() => onToggleLocked(node.id)}
              onDoubleClick={event => event.stopPropagation()}
            >
              {node.locked ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <LockOpen className="h-3.5 w-3.5" />
              )}
            </button>
          </Hint>
        )}
      </div>
      {unfolded && renderDetails && (
        <div
          className={cn(
            // 펼친 본문은 행 카드의 연장이다. 고른 행의 테두리가 본문을 따라 이어지지
            // 않으면 행이 끝나는 자리에서 외곽선이 끊겨 보인다.
            'rounded-b border border-t-0 bg-muted/30',
            selected && 'border-primary'
          )}
        >
          {renderDetails(node)}
        </div>
      )}
    </li>
  );
});

/** 행 끝의 데이터 연결 개수. 빈 칸이 남은 바인딩이 있으면 경고색으로 그린다. */
function BindingBadge({summary}: {summary: NodeBindingSummary}) {
  const {t} = useTranslation(twinNs);
  const label = summary.incomplete
    ? t('editor.bindingBadgeIncomplete', {count: summary.count})
    : t('editor.bindingBadge', {count: summary.count});
  return (
    <Hint label={label}>
      <span
        role="img"
        aria-label={label}
        className={cn(
          'flex shrink-0 items-center gap-0.5 rounded px-1 font-mono text-[10px]',
          summary.incomplete
            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-500'
            : 'bg-muted text-muted-foreground'
        )}
      >
        <Cable className="h-3 w-3" aria-hidden />
        {summary.count}
      </span>
    </Hint>
  );
}
