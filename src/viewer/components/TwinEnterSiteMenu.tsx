import {PersonStanding, X} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import Hint from '@/ui/Hint';
import {Button} from '@/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import type {TwinNode} from '@/lib/twin/document';
import {
  avatarCandidates,
  hasTravelBinding,
  type TwinImmersiveState,
} from '@/lib/twin/immersive';
import {cn} from '@/ui/cn';
import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinBinding} from '@/types/twin';

export interface TwinEnterSiteMenuProps {
  nodes: readonly TwinNode[];
  bindings?: readonly TwinBinding[];
  /** 헤드셋으로 들어갈 수 있는가(`isImmersiveVrSupported`). 아니면 VR 항목이 비활성이다. */
  xrSupported?: boolean;
  /** 지금 몰입 중이면 배지와 나가기만 보인다. */
  active?: TwinImmersiveState | null;
  /** 시작 위치로 고른 캐릭터. `null` 은 씬 원점. */
  spawnChoice: string | null;
  onSpawnChoice: (id: string | null) => void;
  follow: boolean;
  onFollowChange: (follow: boolean) => void;
  onEnter: (mode: TwinImmersiveState['mode']) => void;
  onExit: () => void;
  className?: string;
}

/** 라디오 값. 노드 id 와 겹치지 않는 원점 표식. */
const ORIGIN_VALUE = '__origin__';

/**
 * 캔버스 우상단 "현장 들어가기" 메뉴 — 시작 위치(캐릭터·원점) · 따라가기 · 진입 방식.
 *
 * 시작 위치와 따라가기는 고르는 즉시 메뉴가 닫히지 않는다(`preventDefault`) — 셋을
 * 고르고 마지막에 진입 방식을 누르는 흐름이라, 항목마다 메뉴를 다시 열게 하면 세 번
 * 열어야 한다. 진입 항목만 메뉴를 닫는다.
 */
export default function TwinEnterSiteMenu({
  nodes,
  bindings = [],
  xrSupported = false,
  active = null,
  spawnChoice,
  onSpawnChoice,
  follow,
  onFollowChange,
  onEnter,
  onExit,
  className,
}: TwinEnterSiteMenuProps) {
  const {t} = useTranslation(twinNs);
  const avatars = avatarCandidates(nodes);
  const chosen = avatars.find(node => node.id === spawnChoice) ?? null;
  const canFollow = chosen !== null && hasTravelBinding(bindings, chosen.id);
  const menuLabel = t('immersive.menu');
  const exitLabel = t('immersive.exit');
  const activeNode = active?.avatarId
    ? (nodes.find(node => node.id === active.avatarId) ?? null)
    : null;

  return (
    <div
      className={cn(
        'flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-sm backdrop-blur',
        className
      )}
    >
      {active ? (
        <>
          <span
            className="flex items-center gap-1.5 pl-2 text-xs font-medium"
            data-testid="twin-immersive-badge"
          >
            <PersonStanding className="h-3.5 w-3.5 text-sky-500" />
            {activeNode
              ? t('immersive.badge', {name: activeNode.name})
              : t('immersive.originBadge')}
          </span>
          <Hint label={exitLabel} side="bottom">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={exitLabel}
              onClick={onExit}
            >
              <X className="h-4 w-4" />
            </Button>
          </Hint>
        </>
      ) : (
        <DropdownMenu>
          <Hint label={menuLabel} side="bottom">
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={menuLabel}
              >
                <PersonStanding className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>{t('immersive.spawn')}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={chosen ? chosen.id : ORIGIN_VALUE}
              onValueChange={value =>
                onSpawnChoice(value === ORIGIN_VALUE ? null : value)
              }
            >
              {avatars.map(avatar => (
                <DropdownMenuRadioItem
                  key={avatar.id}
                  value={avatar.id}
                  onSelect={event => event.preventDefault()}
                >
                  <span className="truncate">{avatar.name}</span>
                </DropdownMenuRadioItem>
              ))}
              <DropdownMenuRadioItem
                value={ORIGIN_VALUE}
                onSelect={event => event.preventDefault()}
              >
                {t('immersive.origin')}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuCheckboxItem
              checked={follow && canFollow}
              disabled={!canFollow}
              onCheckedChange={onFollowChange}
              onSelect={event => event.preventDefault()}
            >
              {t('immersive.follow')}
            </DropdownMenuCheckboxItem>
            {chosen && !canFollow && (
              <DropdownMenuLabel className="pt-0 text-xs font-normal text-muted-foreground">
                {t('immersive.followUnavailable')}
              </DropdownMenuLabel>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onEnter('desktop')}>
              {t('immersive.enterDesktop')}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!xrSupported} onSelect={() => onEnter('vr')}>
              {t('immersive.enterVr')}
            </DropdownMenuItem>
            {!xrSupported && (
              <DropdownMenuLabel className="pt-0 text-xs font-normal text-muted-foreground">
                {t('immersive.vrUnsupported')}
              </DropdownMenuLabel>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
