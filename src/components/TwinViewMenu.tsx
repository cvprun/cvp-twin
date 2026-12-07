import {Camera, Video, X} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import Hint from '@/ui/Hint';
import {Button} from '@/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import type {TwinNode} from '@/lib/twin/document';
import {sceneCameraNodes} from '@/lib/twin/view-camera';
import type {PresetAxis} from '@/lib/twin/view-presets';
import {cn} from '@/ui/cn';
import {twinNs} from '@/i18n/useTwinI18n';

export interface TwinViewMenuProps {
  nodes: readonly TwinNode[];
  /** 시점으로 쓰는 카메라 노드. 있으면 이름 배지와 닫기 버튼이 표시된다. */
  activeCameraId?: string | null;
  onActiveCameraChange?: (id: string | null) => void;
  onPreset?: (view: PresetAxis, opposite: boolean) => void;
  /** `selection` 이 true 면 선택 맞춤. */
  onFit?: (selection: boolean) => void;
  /** 선택 맞춤 항목을 켜는 조건. 뷰어는 선택이 없어 넘기지 않는다. */
  hasSelection?: boolean;
  /**
   * '시점을 카메라에 맞추기'. 에디터만 넘긴다. 넘기면 항목이 표시되고,
   * `alignCameraDisabled` 로 지금 고른 노드가 카메라가 아닐 때를 비활성화한다.
   */
  onAlignCameraToView?: () => void;
  alignCameraDisabled?: boolean;
  className?: string;
}

const AXIS_ITEMS: {
  key: string;
  view: PresetAxis;
  opposite: boolean;
  shortcut: string;
}[] = [
  {key: 'top', view: 'top', opposite: false, shortcut: 'Num 7'},
  {key: 'bottom', view: 'top', opposite: true, shortcut: '⇧ Num 7'},
  {key: 'front', view: 'front', opposite: false, shortcut: 'Num 1'},
  {key: 'back', view: 'front', opposite: true, shortcut: '⇧ Num 1'},
  {key: 'right', view: 'side', opposite: false, shortcut: 'Num 3'},
  {key: 'left', view: 'side', opposite: true, shortcut: '⇧ Num 3'},
];

/**
 * 캔버스 우상단 View 메뉴 — 카메라 목록 · 축 프리셋 · 맞춤.
 *
 * 카메라 목록이 첫 자리다. 축 프리셋은 어느 씬이나 같지만 카메라는 이 씬의 것이라,
 * 사용자가 메뉴를 여는 이유의 대부분이 그쪽이다. 활성 카메라는 메뉴 밖 배지로도
 * 보인다 — 카메라를 통해 보는 중인지 모르면 궤도를 돌리다 왜 화각이 좁은지 의아해진다.
 */
export default function TwinViewMenu({
  nodes,
  activeCameraId = null,
  onActiveCameraChange,
  onPreset,
  onFit,
  hasSelection = false,
  onAlignCameraToView,
  alignCameraDisabled = false,
  className,
}: TwinViewMenuProps) {
  const {t} = useTranslation(twinNs);
  const cameras = sceneCameraNodes(nodes);
  const active = cameras.find(node => node.id === activeCameraId) ?? null;
  const menuLabel = t('view.menu');
  const exitLabel = t('view.exitCamera');

  return (
    <div
      className={cn(
        'flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-sm backdrop-blur',
        className
      )}
    >
      {active && (
        <>
          <span
            className="flex items-center gap-1.5 pl-2 text-xs font-medium"
            data-testid="twin-view-active-camera"
          >
            <Video className="h-3.5 w-3.5 text-amber-500" />
            {t('view.lookingThrough', {name: active.name})}
          </span>
          <Hint label={exitLabel} side="bottom">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={exitLabel}
              onClick={() => onActiveCameraChange?.(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          </Hint>
          <span className="mx-1 h-5 w-px bg-border" />
        </>
      )}
      <DropdownMenu>
        <Hint label={menuLabel} side="bottom">
          <DropdownMenuTrigger asChild>
            <Button
              variant={active ? 'default' : 'ghost'}
              size="icon"
              className="h-8 w-8"
              aria-label={menuLabel}
            >
              <Camera className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>{t('view.cameras')}</DropdownMenuLabel>
          {cameras.length === 0 ? (
            <DropdownMenuItem disabled>{t('view.noCameras')}</DropdownMenuItem>
          ) : (
            cameras.map((camera, index) => (
              <DropdownMenuCheckboxItem
                key={camera.id}
                checked={camera.id === activeCameraId}
                onSelect={() =>
                  onActiveCameraChange?.(
                    camera.id === activeCameraId ? null : camera.id
                  )
                }
              >
                <span className="truncate">{camera.name}</span>
                {index === 0 && activeCameraId === null && (
                  <DropdownMenuShortcut>Num 0</DropdownMenuShortcut>
                )}
              </DropdownMenuCheckboxItem>
            ))
          )}
          {cameras.length > 1 && (
            <DropdownMenuItem
              onSelect={() => {
                const index = cameras.findIndex(node => node.id === activeCameraId);
                onActiveCameraChange?.(cameras[(index + 1) % cameras.length].id);
              }}
            >
              {t('view.nextCamera')}
              <DropdownMenuShortcut>Num 0</DropdownMenuShortcut>
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          {AXIS_ITEMS.map(item => (
            <DropdownMenuItem
              key={item.key}
              onSelect={() => onPreset?.(item.view, item.opposite)}
            >
              {t(`view.${item.key}` as never)}
              <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onFit?.(false)}>
            {t('view.fitAll')}
            <DropdownMenuShortcut>Num 5</DropdownMenuShortcut>
          </DropdownMenuItem>
          {hasSelection && (
            <DropdownMenuItem onSelect={() => onFit?.(true)}>
              {t('view.fitSelection')}
            </DropdownMenuItem>
          )}
          {onAlignCameraToView && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={alignCameraDisabled}
                onSelect={() => onAlignCameraToView()}
              >
                {t('view.alignCameraToView')}
                <DropdownMenuShortcut>Ctrl+Alt+Num 0</DropdownMenuShortcut>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
