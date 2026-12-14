import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinNode} from '@/lib/twin/document';
import {
  avatarCandidates,
  hasTravelBinding,
  type TwinImmersiveState,
} from '@/lib/twin/immersive';
import {TWIN_VR_DEFAULTS, type TwinVrSettings} from '@/lib/twin/vr-settings';
import type {TwinPanelLabels} from '@/lib/twin/xr-panel';
import {isImmersiveVrSupported, requestImmersiveSession} from '@/lib/xr/session';
import {useControllableState} from '@/ui/useControllableState';
import type {TwinBinding} from '@/types/twin';

/** 열린 WebXR 세션(`TwinXrSession` 과 같은 꼴). */
export type TwinSiteXrSession = EventTarget & {end(): Promise<void>};

/** 캔버스가 `onImmersiveReady` 로 주는 몰입 통로(`TwinImmersiveApi` 와 같은 꼴). */
export interface TwinSiteImmersiveApi {
  requestPointerLock: () => void;
  leave: () => void;
}

export interface TwinSiteOptions {
  nodes: readonly TwinNode[];
  bindings: readonly TwinBinding[];
  /** 들어갈 때(세션을 청하기 전에) 부른다. 뷰어는 카메라 뷰를 놓는다. */
  onEnter?: () => void;
  /** 헤드셋의 이동 방식 설정(controlled). */
  vrSettings?: TwinVrSettings;
  /** 처음 설정(uncontrolled). 없으면 기본값이다. */
  defaultVrSettings?: TwinVrSettings;
  /** 손목 패널이 설정을 바꿨다. 바뀐 설정 전체를 받는다. */
  onVrSettingsChange?: (settings: TwinVrSettings) => void;
}

/** "현장 들어가기" 메뉴(`TwinEnterSiteMenu`)에 펼쳐 넘길 값. 노드 · 바인딩은 화면이 따로 넘긴다. */
export interface TwinSiteMenuState {
  /** 헤드셋으로 들어갈 수 있다. */
  xrSupported: boolean;
  active: TwinImmersiveState | null;
  /** 시작 위치. 아직 고르지 않았으면 첫 캐릭터, 고른 것이 사라졌으면 원점(`null`)이다. */
  spawnChoice: string | null;
  onSpawnChoice: (id: string | null) => void;
  follow: boolean;
  onFollowChange: (follow: boolean) => void;
  onEnter: (mode: TwinImmersiveState['mode']) => void;
  onExit: () => void;
}

/** 1인칭 안내 덮개(`TwinImmersiveOverlay`)에 펼쳐 넘길 값. */
export interface TwinSiteOverlayState {
  /** 한 번이라도 락이 잡혔으면 일시정지, 아니면 시작이다. */
  phase: 'start' | 'paused';
  onResume: () => void;
  onLeave: () => void;
}

/** 캔버스(`TwinCanvas`)의 몰입 prop 에 펼쳐 넘길 값. */
export interface TwinSiteCanvasState {
  immersive: TwinImmersiveState | null;
  xrSession: TwinSiteXrSession | null;
  vrSettings: TwinVrSettings;
  onVrSettingsChange: (patch: Partial<TwinVrSettings>) => void;
  onImmersiveFollowChange: (follow: boolean) => void;
  immersiveLabels: TwinPanelLabels;
  immersiveCanFollow: boolean;
  onImmersiveReady: (api: TwinSiteImmersiveApi | null) => void;
  onImmersiveExit: () => void;
  onImmersiveLockChange: (locked: boolean) => void;
}

export interface TwinSite {
  /** 지금 몰입 상태. `null` 이면 궤도 카메라다. */
  immersive: TwinImmersiveState | null;
  /**
   * 들어간다. VR 은 세션을 **이 호출 안에서 동기로** 청한다 — 브라우저는 사용자 활성화(메뉴 항목 누르기) 밖의 요청을
   * 거절한다. 세션이 열리면 몰입 상태가 된다. 열지 못하면 그대로 남는다.
   */
  enter: (mode: TwinImmersiveState['mode']) => void;
  /** 나간다. 캔버스의 리그가 있으면 리그가 나가고(`onImmersiveExit` 로 돌아온다), 없으면 곧바로 비운다. */
  leave: () => void;
  menu: TwinSiteMenuState;
  /** 데스크톱 1인칭에서 포인터 락이 없을 때만 있다. */
  overlay: TwinSiteOverlayState | null;
  canvas: TwinSiteCanvasState;
}

/**
 * 현장 몰입 — 데스크톱 1인칭과 VR 헤드셋. 상태는 페이지가 들고 캔버스는 따라간다(카메라 뷰와 같은 모양). 헤드셋의
 * 이동 방식 설정은 controllable 이다. 저장은 하지 않는다(뷰어 화면의 기본 동작이 기기에 남긴다, D9).
 */
export function useTwinSite({
  nodes,
  bindings,
  onEnter,
  vrSettings: givenVrSettings,
  defaultVrSettings = TWIN_VR_DEFAULTS,
  onVrSettingsChange,
}: TwinSiteOptions): TwinSite {
  const {t} = useTranslation(twinNs);
  const [xrSupported, setXrSupported] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void isImmersiveVrSupported().then(supported => {
      if (!cancelled) {
        setXrSupported(supported);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [immersive, setImmersive] = useState<TwinImmersiveState | null>(null);
  const [xrSession, setXrSession] = useState<TwinSiteXrSession | null>(null);
  const [pointerLocked, setPointerLocked] = useState(false);
  /** 한 번이라도 락이 잡혔는가 — 덮개가 "시작" 과 "일시정지" 를 가르는 기준. */
  const [lockedOnce, setLockedOnce] = useState(false);
  const [spawnRequest, setSpawnRequest] = useState<string | null | undefined>(
    undefined
  );
  const [follow, setFollow] = useState(false);
  const [vrSettings, setVrSettings] = useControllableState({
    value: givenVrSettings,
    defaultValue: defaultVrSettings,
    onChange: onVrSettingsChange,
  });
  const handleVrSettingsChange = useCallback(
    (patch: Partial<TwinVrSettings>) =>
      setVrSettings(current => ({...current, ...patch})),
    [setVrSettings]
  );
  const handleFollowChange = useCallback((next: boolean) => {
    setFollow(next);
    setImmersive(current => (current ? {...current, follow: next} : current));
  }, []);
  const immersiveCanFollow =
    immersive?.avatarId !== null &&
    immersive?.avatarId !== undefined &&
    hasTravelBinding(bindings, immersive.avatarId);
  const immersiveLabels = useMemo<TwinPanelLabels>(
    () => ({
      title: t('immersive.panel.title'),
      modes: {
        live: t('viewer.modes.live'),
        recorded: t('viewer.modes.recorded'),
        simulated: t('viewer.modes.simulated'),
      },
      status: {
        idle: t('viewer.status.idle'),
        connecting: t('viewer.status.connecting'),
        ready: t('viewer.status.ready'),
        degraded: t('viewer.status.degraded'),
        error: t('viewer.status.error'),
      },
      alarms: count => t('immersive.panel.alarms', {count}),
      noAlarms: t('immersive.panel.noAlarms'),
      smooth: t('immersive.panel.smooth'),
      teleport: t('immersive.panel.teleport'),
      follow: t('immersive.panel.follow'),
      shadows: t('immersive.panel.shadows'),
      exit: t('immersive.panel.exit'),
      noReadings: t('immersive.label.noReadings'),
      eyeLift: t('immersive.panel.eyeLift'),
      eyeLiftValue: meters =>
        meters === 0
          ? t('immersive.panel.eyeLiftAuto')
          : `${meters > 0 ? '+' : '−'}${Math.abs(meters).toFixed(2)} m`,
    }),
    [t]
  );
  const avatars = useMemo(() => avatarCandidates(nodes), [nodes]);
  // 아직 고르지 않았으면 첫 캐릭터, 고른 것이 사라졌으면 원점.
  const spawnChoice =
    spawnRequest === undefined
      ? (avatars[0]?.id ?? null)
      : spawnRequest !== null && avatars.some(node => node.id === spawnRequest)
        ? spawnRequest
        : null;
  const immersiveApiRef = useRef<TwinSiteImmersiveApi | null>(null);
  const handleImmersiveReady = useCallback((api: TwinSiteImmersiveApi | null) => {
    immersiveApiRef.current = api;
  }, []);
  const handleImmersiveExit = useCallback(() => {
    setImmersive(null);
    setXrSession(null);
    setPointerLocked(false);
    setLockedOnce(false);
  }, []);
  const handleLockChange = useCallback((locked: boolean) => {
    setPointerLocked(locked);
    if (locked) {
      setLockedOnce(true);
    }
  }, []);
  const enter = useCallback(
    (mode: TwinImmersiveState['mode']) => {
      onEnter?.();
      const next: TwinImmersiveState = {mode, avatarId: spawnChoice, follow};
      if (mode === 'vr') {
        // 세션 요청은 사용자 활성화 안에서만 성공한다 — `await` 앞에서 부른다.
        const pending = requestImmersiveSession();
        void pending.then(session => {
          if (session) {
            setImmersive(next);
            setXrSession(session);
          }
        });
        return;
      }
      setImmersive(next);
    },
    [onEnter, spawnChoice, follow]
  );
  const leave = useCallback(() => {
    if (immersiveApiRef.current) {
      immersiveApiRef.current.leave();
    } else {
      handleImmersiveExit();
    }
  }, [handleImmersiveExit]);

  return {
    immersive,
    enter,
    leave,
    menu: {
      xrSupported,
      active: immersive,
      spawnChoice,
      onSpawnChoice: setSpawnRequest,
      follow,
      onFollowChange: setFollow,
      onEnter: enter,
      onExit: leave,
    },
    overlay:
      immersive?.mode === 'desktop' && !pointerLocked
        ? {
            phase: lockedOnce ? 'paused' : 'start',
            onResume: () => immersiveApiRef.current?.requestPointerLock(),
            onLeave: leave,
          }
        : null,
    canvas: {
      immersive,
      xrSession,
      vrSettings,
      onVrSettingsChange: handleVrSettingsChange,
      onImmersiveFollowChange: handleFollowChange,
      immersiveLabels,
      immersiveCanFollow,
      onImmersiveReady: handleImmersiveReady,
      onImmersiveExit: handleImmersiveExit,
      onImmersiveLockChange: handleLockChange,
    },
  };
}
