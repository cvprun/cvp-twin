import {useId} from 'react';

import {Loader2, RotateCcw} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import NumberInput from '@/ui/NumberInput';
import {Button} from '@/ui/button';
import {Input} from '@/ui/input';
import {Label} from '@/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {Slider} from '@/ui/slider';
import {Switch} from '@/ui/switch';
import {type DateTimeValue, isoDateTime} from '@/lib/datetime';
import {valueInputKind} from '@/lib/twin/binding';
import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinChannelValue, TwinValueReading, TwinValueTarget} from '@/types/twin';

/** 값 바인딩 한 줄 — 패널이 그리는 데 필요한 것만. */
export interface ValueEntry {
  /** 값 키(`nodeId::slot`). */
  key: string;
  /** 채널의 별칭 키. REST · CLI 가 쓰는 이름이고 쓰기도 이 키로 한다. */
  channel: string;
  nodeId: string;
  nodeName: string;
  slot: string;
  target: TwinValueTarget;
}

export interface ValuesPanelProps {
  entries?: readonly ValueEntry[];
  /** 서버의 채널 값(별칭 키 → 값 · 받은 시각). 없는 채널은 처음 값이다. */
  channels?: Readonly<Record<string, TwinValueReading>>;
  /** 끊긴 채널의 값 키. */
  staleKeys?: ReadonlySet<string>;
  /** editor 아래면 참이다. 값을 보이기만 한다. */
  readOnly?: boolean;
  onChange?: (channel: string, value: TwinChannelValue) => void;
  /** 받은 값이 있는 채널을 모두 처음 값으로 되돌린다. */
  onReset?: () => void;
  /** 보낼 쓰기가 남았거나 보내는 중이다. */
  pending?: boolean;
  /** 쓰기가 실패했거나 거절된 까닭(이미 번역한 글). */
  error?: string | null;
  onFocusNode?: (nodeId: string) => void;
  /** 받은 시각을 사용자의 시간대 · 형식으로 적는다(host 의 `useFormatDateTime().formatTime`, D8). */
  formatTime: (value: DateTimeValue) => string;
  /** `<time>` 의 `title` 에 넣을 ISO 문자열. 없으면 `isoDateTime`. */
  toISOString?: (value: DateTimeValue) => string;
  className?: string;
}

const NO_ENTRIES: readonly ValueEntry[] = [];
const NO_CHANNELS: Readonly<Record<string, TwinValueReading>> = {};
const NO_KEYS: ReadonlySet<string> = new Set();

/**
 * 값 패널. 값 바인딩을 입력 형태(숫자 범위 · 켜고 끄기 · 글자 · 고르기)대로 조작하고, 바꾼 값은 서버에 쓴다 — 같은
 * 씬을 보는 모든 화면과 REST · CLI 가 같은 값을 본다. 쓰기는 editor 이상이라 그 아래는 보기만 한다.
 */
export default function ValuesPanel({
  entries = NO_ENTRIES,
  channels = NO_CHANNELS,
  staleKeys = NO_KEYS,
  readOnly = false,
  onChange,
  onReset,
  pending = false,
  error = null,
  onFocusNode,
  formatTime,
  toISOString = isoDateTime,
  className,
}: ValuesPanelProps) {
  const {t} = useTranslation(twinNs);
  const written = entries.some(entry => channels[entry.channel]?.at);

  return (
    <section className={className} aria-label={t('values.title')} aria-busy={pending}>
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium">
          {t('values.title')}
        </h2>
        {pending && (
          <Loader2
            className="h-3.5 w-3.5 animate-spin text-muted-foreground"
            aria-label={t('values.saving')}
          />
        )}
        {!readOnly && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={!written}
            onClick={onReset}
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" />
            {t('values.reset')}
          </Button>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="border-b bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </p>
      )}
      {readOnly && entries.length > 0 && (
        <p className="border-b px-3 py-2 text-xs text-muted-foreground">
          {t('values.readOnly')}
        </p>
      )}

      {entries.length === 0 ? (
        <p className="p-4 text-center text-xs text-muted-foreground">
          {t('values.empty')}
        </p>
      ) : (
        <ul className="divide-y">
          {entries.map(entry => {
            const reading = channels[entry.channel];
            const stale = staleKeys.has(entry.key);
            return (
              <li key={entry.key} className="space-y-1.5 px-3 py-2">
                <div className="flex items-baseline gap-2 text-xs">
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
                    onClick={() => onFocusNode?.(entry.nodeId)}
                  >
                    {entry.nodeName}
                  </button>
                  <span className="shrink-0 text-muted-foreground">{entry.slot}</span>
                  {stale && (
                    <span className="shrink-0 text-amber-600 dark:text-amber-500">
                      {t('values.stale')}
                    </span>
                  )}
                </div>
                <ValueControl
                  entry={entry}
                  disabled={readOnly}
                  value={reading?.value ?? entry.target.initial}
                  onChange={value => onChange?.(entry.channel, value)}
                />
                <div className="flex items-baseline gap-2 text-[11px] text-muted-foreground">
                  <code className="min-w-0 flex-1 truncate">{entry.channel}</code>
                  {reading?.at ? (
                    <time dateTime={reading.at} title={toISOString(reading.at)}>
                      {t('values.updated', {time: formatTime(reading.at)})}
                    </time>
                  ) : (
                    <span>{t('values.initial')}</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** 입력 형태대로 조작 칸 하나. 숫자는 최소 · 최대가 다 있으면 끌기, 아니면 숫자 칸이다. */
function ValueControl({
  entry,
  value,
  disabled,
  onChange,
}: {
  entry: ValueEntry;
  value: TwinChannelValue;
  disabled: boolean;
  onChange: (value: TwinChannelValue) => void;
}) {
  const {t} = useTranslation(twinNs);
  const id = useId();
  const label = `${entry.nodeName} · ${entry.slot}`;
  const input = entry.target.input;

  switch (valueInputKind(entry.target)) {
    case 'number': {
      const range = input?.kind === 'number' ? input : undefined;
      const current = typeof value === 'number' ? value : 0;
      if (range?.min !== undefined && range.max !== undefined) {
        return (
          <div className="flex items-center gap-3">
            <Slider
              aria-label={label}
              disabled={disabled}
              min={range.min}
              max={range.max}
              step={range.step ?? (range.max - range.min) / 100}
              value={[current]}
              onValueChange={([next]) => onChange(next)}
              className="flex-1"
            />
            <output className="w-14 shrink-0 text-right text-xs tabular-nums">
              {Number(current.toPrecision(6))}
            </output>
          </div>
        );
      }
      return (
        <NumberInput
          id={id}
          aria-label={label}
          disabled={disabled}
          className="h-8"
          min={range?.min}
          max={range?.max}
          step={range?.step ?? 'any'}
          value={current}
          onChange={event => {
            const parsed = Number(event.target.value);
            if (event.target.value !== '' && Number.isFinite(parsed)) {
              onChange(parsed);
            }
          }}
        />
      );
    }
    case 'toggle':
      return (
        <div className="flex items-center gap-2">
          <Switch
            id={id}
            aria-label={label}
            disabled={disabled}
            checked={value === true}
            onCheckedChange={checked => onChange(checked)}
          />
          <Label htmlFor={id} className="text-xs text-muted-foreground">
            {value === true ? t('binding.value.on') : t('binding.value.off')}
          </Label>
        </div>
      );
    case 'text':
      return (
        <Input
          aria-label={label}
          disabled={disabled}
          className="h-8"
          maxLength={256}
          value={typeof value === 'string' ? value : ''}
          onChange={event => onChange(event.target.value)}
        />
      );
    case 'select': {
      const options = input?.kind === 'select' ? input.options : [];
      return (
        <Select
          disabled={disabled}
          value={typeof value === 'string' ? value : ''}
          onValueChange={next => onChange(next)}
        >
          <SelectTrigger className="h-8" aria-label={label}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map(option => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
  }
}
