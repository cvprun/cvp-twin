import {useMemo, useState} from 'react';

import {useTranslation} from 'react-i18next';

import {
  useCreateScenario,
  useDeleteScenario,
  useHostFeatures,
  useHostFunctions,
  useScenarios,
  useUpdateScenario,
} from '@/host/hooks';
import {twinNs} from '@/i18n/useTwinI18n';
import {valueKey} from '@/lib/twin/provider';
import {isMediaBinding} from '@/lib/twin/screen-media';
import type {TwinScenarioSpec} from '@/lib/twin/simulation';
import type {TwinScenarioCreateInput} from '@/schemas/twin';
import {playbackProps, type TwinPlaybackBar} from '@/viewer/hooks/playback-bar';
import {
  useEntryDeletion,
  type TwinEntryDeletion,
} from '@/viewer/hooks/useEntryDeletion';
import {
  useTwinSimulation,
  type TwinSimulationControls,
} from '@/viewer/hooks/useTwinSimulation';
import type {TwinBinding, TwinScenario} from '@/types/twin';

export interface TwinScenarioSetOptions {
  bindings: readonly TwinBinding[];
  /** 쓸 수 있다. 아니면 각본을 만들거나 고치거나 지울 수 없다. */
  canAuthor: boolean;
}

/** 각본 대화상자(`ScenarioDialog`)에 펼쳐 넘길 값. */
export interface TwinScenarioDialogState {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 고치는 각본. 없으면 새로 만든다. */
  scenario: TwinScenario | null;
  /** 각본이 건드릴 수 있는 값 키. 씬이 실제로 읽는 채널뿐이다. */
  valueKeys: readonly string[];
  isSubmitting: boolean;
  /** 저장하지 못한 이유(host 의 `errorText`). 대화상자를 다시 열거나 다시 저장하면 지운다. */
  error: string | undefined;
  /** 저장이 실패해도 거부하지 않는다 — 이유를 `error` 에 두고 대화상자를 연 채로 둔다. */
  onSubmit: (values: {name: string; spec: TwinScenarioSpec}) => Promise<void>;
}

export interface TwinScenarioSet {
  /** host 에 시나리오 묶음이 있다. 없으면 What-if 가 없다. */
  enabled: boolean;
  scenarios: readonly TwinScenario[];
  /** 고른 각본. 있으면 화면이 What-if 다. */
  selectedId: string | null;
  select: (id: string | null) => void;
  /** 고른 각본의 시뮬레이션 제공자. */
  simulation: TwinSimulationControls;
  /** What-if 를 열 수 없는 이유(번역한 글). 없으면 열 수 있다. */
  blocked: string | undefined;
  /** What-if 로 들어간다. 각본이 있으면 첫 각본을 고르고, 없으면 새 각본 대화상자를 연다. */
  enter: () => void;
  /** 고른 각본을 고치는 대화상자를 연다. */
  edit: () => void;
  dialog: TwinScenarioDialogState;
  /** 고른 각본이 있을 때 되감기 막대에 넘길 값. */
  bar: TwinPlaybackBar | null;
  deletion: TwinEntryDeletion;
}

const NO_SCENARIOS: readonly TwinScenario[] = [];

/**
 * What-if — 각본 목록 · 고른 각본 · 시뮬레이션 · 만들기 · 고치기 · 지우기. 각본을 고르면 계산된 값이 라이브를
 * 대신한다(`useTwinTimeline`).
 */
export function useTwinScenarioSet(
  sceneId: string,
  {bindings, canAuthor}: TwinScenarioSetOptions
): TwinScenarioSet {
  const {t} = useTranslation(twinNs);
  const {errorText} = useHostFunctions();
  const enabled = useHostFeatures().scenarios;
  const scenarios = useScenarios(sceneId).data ?? NO_SCENARIOS;
  const createScenario = useCreateScenario(sceneId);
  const updateScenario = useUpdateScenario(sceneId);
  const deleteScenario = useDeleteScenario(sceneId);

  // 각본이 건드릴 수 있는 채널 — 값을 읽는 바인딩뿐이다(화면 이미지는 값이 없다).
  const valueKeys = useMemo(
    () =>
      bindings
        .filter(binding => !isMediaBinding(binding.kind))
        .map(binding => valueKey(binding.nodeId, binding.slot)),
    [bindings]
  );
  const [selectedId, select] = useState<string | null>(null);
  const selected = scenarios.find(scenario => scenario.id === selectedId) ?? null;
  const simulation = useTwinSimulation(selected);
  const [dialogMode, setDialogMode] = useState<'new' | 'edit' | null>(null);
  const [saveError, setSaveError] = useState<string | undefined>(undefined);
  const openDialog = (mode: 'new' | 'edit') => {
    setSaveError(undefined);
    setDialogMode(mode);
  };
  const {deletion, request} = useEntryDeletion(deleteScenario, () => select(null));

  const blocked =
    valueKeys.length === 0
      ? t('simulation.noBindings')
      : !canAuthor && scenarios.length === 0
        ? t('simulation.noScenarios')
        : undefined;

  const submit = async ({name, spec}: {name: string; spec: TwinScenarioSpec}) => {
    // 화면의 각본 형식(`TwinScenarioSpec`)은 입력 스키마(`twinScenarioCreateSchema`)와 같은 모양이다.
    const input = {name, spec: spec as TwinScenarioCreateInput['spec']};
    setSaveError(undefined);
    try {
      if (dialogMode === 'edit' && selected) {
        await updateScenario.mutateAsync({scenarioId: selected.id, input});
      } else {
        const created = await createScenario.mutateAsync(input);
        select(created.id);
      }
      setDialogMode(null);
    } catch (reason) {
      setSaveError(errorText(reason));
    }
  };

  return {
    enabled,
    scenarios,
    selectedId,
    select,
    simulation,
    blocked,
    enter: () => (scenarios.length > 0 ? select(scenarios[0].id) : openDialog('new')),
    edit: () => openDialog('edit'),
    dialog: {
      open: dialogMode !== null,
      onOpenChange: open => {
        if (!open) {
          setDialogMode(null);
        }
      },
      scenario: dialogMode === 'edit' ? selected : null,
      // 자유 입력이면 오타 하나가 "아무 설비도 반응하지 않는 각본" 이 되고, 실행해 보기 전까지 드러나지 않는다.
      valueKeys,
      isSubmitting: createScenario.isPending || updateScenario.isPending,
      error: saveError,
      onSubmit: submit,
    },
    bar: selectedId
      ? {
          recordings: scenarios.map(item => ({id: item.id, name: item.name})),
          recordingId: selectedId,
          durationMs: simulation.spec?.durationMs ?? 0,
          ...playbackProps(simulation),
          onPick: select,
          onDelete: canAuthor
            ? () => {
                if (selected) {
                  request(selected);
                }
              }
            : undefined,
          deleteLabel: t('scenario.delete'),
          deleteDisabled: false,
        }
      : null,
    deletion,
  };
}
