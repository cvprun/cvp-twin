import {useState} from 'react';

import {Loader2, Plus, Trash2} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import CharCount from '@/ui/CharCount';
import NumberInput from '@/ui/NumberInput';
import {Button} from '@/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/ui/dialog';
import {Input} from '@/ui/input';
import {Label} from '@/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {TWIN_SCENARIO_NAME_MAX} from '@/constants/twin';
import {submitOnEnter} from '@/lib/submit-on-enter';
import {
  EMPTY_SCENARIO,
  parseScenario,
  type TwinScenarioEvent,
  type TwinScenarioSpec,
} from '@/lib/twin/simulation';
import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinScenario} from '@/types/twin';

const KINDS: TwinScenarioEvent['kind'][] = ['set', 'ramp', 'noise'];

export interface ScenarioDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 편집 대상. 없으면 새로 만든다. */
  scenario?: TwinScenario | null;
  /** 씬이 읽는 값 키들. 각본이 건드릴 수 있는 것의 전부다. */
  valueKeys?: readonly string[];
  isSubmitting?: boolean;
  error?: string;
  onSubmit?: (values: {name: string; spec: TwinScenarioSpec}) => void;
  className?: string;
}

/**
 * 각본 편집기.
 *
 * 값 키를 자유 입력이 아니라 씬의 바인딩에서 고르게 한다. 손으로 치면 오타 하나가
 * "아무 설비도 반응하지 않는 각본"이 되고, 그 사실이 실행해 보기 전까지 드러나지 않는다.
 */
export default function ScenarioDialog({
  open = false,
  onOpenChange,
  scenario = null,
  valueKeys = [],
  isSubmitting = false,
  error,
  onSubmit,
  className,
}: ScenarioDialogProps) {
  const {t} = useTranslation(twinNs);

  const [name, setName] = useState(scenario?.name ?? '');
  const [spec, setSpec] = useState<TwinScenarioSpec>(
    scenario ? parseScenario(scenario.spec) : EMPTY_SCENARIO
  );

  // 다이얼로그가 다른 대상으로 다시 열릴 때 앞 각본이 남으면, 새로 만들려던
  // 사람이 남의 이벤트를 그대로 저장한다.
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  const key = open ? (scenario?.id ?? 'new') : null;
  if (key !== syncedFor) {
    setSyncedFor(key);
    if (open) {
      setName(scenario?.name ?? '');
      setSpec(scenario ? parseScenario(scenario.spec) : EMPTY_SCENARIO);
    }
  }

  const patchEvent = (index: number, patch: Partial<TwinScenarioEvent>) => {
    setSpec(current => {
      const events = [...current.events];
      events[index] = {...events[index], ...patch} as TwinScenarioEvent;
      return {...current, events};
    });
  };

  const addEvent = () => {
    setSpec(current => ({
      ...current,
      events: [
        ...current.events,
        {
          kind: 'set',
          t: current.events.length
            ? current.events[current.events.length - 1].t + 1000
            : 0,
          key: valueKeys[0] ?? '',
          value: 0,
        },
      ],
    }));
  };

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    onSubmit?.({name: trimmed, spec});
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`max-h-[85vh] overflow-y-auto sm:max-w-2xl ${className ?? ''}`}
      >
        <DialogHeader>
          <DialogTitle>{t('scenario.title')}</DialogTitle>
          <DialogDescription>{t('scenario.description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="scenario-name">{t('scenario.name')}</Label>
              <Input
                id="scenario-name"
                value={name}
                onChange={event => setName(event.target.value)}
                maxLength={TWIN_SCENARIO_NAME_MAX}
                aria-describedby="scenario-name-count"
                onKeyDown={event =>
                  submitOnEnter(event, submit, {
                    disabled: isSubmitting || !name.trim(),
                  })
                }
              />
              <CharCount
                id="scenario-name-count"
                value={name}
                max={TWIN_SCENARIO_NAME_MAX}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="scenario-duration">{t('scenario.duration')}</Label>
              <NumberInput
                id="scenario-duration"
                min={1}
                value={Math.round(spec.durationMs / 1000)}
                onChange={event => {
                  const seconds = Number(event.target.value);
                  if (Number.isFinite(seconds) && seconds > 0) {
                    setSpec(current => ({...current, durationMs: seconds * 1000}));
                  }
                }}
              />
            </div>
            <div className="space-y-1.5">
              {/* 시드를 노출하는 이유: 같은 시드면 같은 이야기라, 남에게 결과를
                  보여 줄 때 "이 시드로 실행해 보라"고 말할 수 있어야 한다. */}
              <Label htmlFor="scenario-seed">{t('scenario.seed')}</Label>
              <NumberInput
                id="scenario-seed"
                value={spec.seed}
                onChange={event => {
                  const seed = Number(event.target.value);
                  if (Number.isFinite(seed)) {
                    setSpec(current => ({...current, seed}));
                  }
                }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">
                {t('scenario.events', {count: spec.events.length})}
              </h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={addEvent}
                disabled={!valueKeys.length}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                {t('scenario.addEvent')}
              </Button>
            </div>

            {valueKeys.length === 0 ? (
              <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                {t('scenario.noKeys')}
              </p>
            ) : spec.events.length === 0 ? (
              <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                {t('scenario.noEvents')}
              </p>
            ) : (
              <ul className="space-y-2">
                {spec.events.map((event, index) => (
                  <li key={index} className="rounded-lg border p-2.5">
                    <div className="grid gap-2 sm:grid-cols-[5rem_1fr_7rem_auto]">
                      <NumberInput
                        min={0}
                        aria-label={t('scenario.at')}
                        value={Math.round(event.t / 1000)}
                        onChange={changeEvent => {
                          const seconds = Number(changeEvent.target.value);
                          if (Number.isFinite(seconds)) {
                            patchEvent(index, {t: Math.max(0, seconds) * 1000});
                          }
                        }}
                      />
                      <Select
                        value={event.key}
                        onValueChange={value => patchEvent(index, {key: value})}
                      >
                        <SelectTrigger aria-label={t('scenario.key')}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {valueKeys.map(option => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select
                        value={event.kind}
                        onValueChange={value =>
                          // 종류가 바뀌면 그 종류의 기본 모양으로 교체한다.
                          // 남은 필드를 그대로 두면 파서가 통째로 버린다.
                          setSpec(current => {
                            const events = [...current.events];
                            events[index] = defaultEvent(
                              value as TwinScenarioEvent['kind'],
                              events[index].t,
                              events[index].key
                            );
                            return {...current, events};
                          })
                        }
                      >
                        <SelectTrigger aria-label={t('scenario.kind')}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {KINDS.map(kind => (
                            <SelectItem key={kind} value={kind}>
                              {t(`scenario.kinds.${kind}` as never)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        aria-label={t('scenario.removeEvent')}
                        onClick={() =>
                          setSpec(current => ({
                            ...current,
                            events: current.events.filter((_, i) => i !== index),
                          }))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    <EventFields
                      event={event}
                      onPatch={patch => patchEvent(index, patch)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange?.(false)}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit} disabled={isSubmitting || !name.trim()}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function defaultEvent(
  kind: TwinScenarioEvent['kind'],
  t: number,
  key: string
): TwinScenarioEvent {
  switch (kind) {
    case 'set':
      return {kind, t, key, value: 0};
    case 'ramp':
      return {kind, t, key, from: 0, to: 100, durationMs: 5000};
    case 'noise':
      return {kind, t, key, center: 50, amplitude: 5, periodMs: 500};
  }
}

function EventFields({
  event,
  onPatch,
}: {
  event: TwinScenarioEvent;
  onPatch: (patch: Partial<TwinScenarioEvent>) => void;
}) {
  const {t} = useTranslation(twinNs);

  const numberField = (
    field: string,
    value: number,
    apply: (next: number) => Partial<TwinScenarioEvent>
  ) => (
    <div className="space-y-1" key={field}>
      <Label className="text-xs">{t(`scenario.fields.${field}` as never)}</Label>
      <NumberInput
        className="h-8"
        aria-label={t(`scenario.fields.${field}` as never)}
        value={value}
        onChange={changeEvent => {
          const next = Number(changeEvent.target.value);
          if (Number.isFinite(next)) {
            onPatch(apply(next));
          }
        }}
      />
    </div>
  );

  if (event.kind === 'set') {
    return (
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {numberField('value', Number(event.value) || 0, next => ({value: next}))}
      </div>
    );
  }

  if (event.kind === 'ramp') {
    return (
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {numberField('from', event.from, next => ({from: next}))}
        {numberField('to', event.to, next => ({to: next}))}
        {numberField('durationMs', event.durationMs, next => ({durationMs: next}))}
      </div>
    );
  }

  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-3">
      {numberField('center', event.center, next => ({center: next}))}
      {numberField('amplitude', event.amplitude, next => ({amplitude: next}))}
      {numberField('periodMs', event.periodMs, next => ({periodMs: next}))}
    </div>
  );
}
