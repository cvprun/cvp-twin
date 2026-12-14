import {type ReactNode, useId, useState} from 'react';

import {Images} from 'lucide-react';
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
import {Switch} from '@/ui/switch';
import {defaultValueTarget, valueInputKind} from '@/lib/twin/binding';
import type {QueryViewPhase} from '@/lib/view-phase';
import {twinNs} from '@/i18n/useTwinI18n';
import {
  TWIN_STALE_AFTER_MAX_SEC,
  TWIN_VALUE_INPUTS,
  TWIN_VALUE_TEXT_MAX,
  type TwinScreenImage,
  type TwinScreenImageTarget,
  type TwinValueInputKind,
  type TwinValueTarget,
} from '@/types/twin';

/** 그림 라이브러리 창(`ScreenImageLibrary`)을 그리는 슬롯이 받는 값. 창의 열림은 고르는 칸이 든다. */
export interface ScreenImageLibrarySlotProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 지금 화면에 건 이미지. */
  selectedId: string | null;
  /** 라이브러리에서 고른 이미지. 고르는 칸이 바인딩에 싣는다. */
  onPick: (imageId: string) => void;
}

/**
 * 화면 이미지 바인딩이 고를 그림(host 의 화면 그림). 이 값이 없으면 화면 이미지 종류가 없다 — host 에 화면 그림 묶음이
 * 없다는 뜻이다(D7).
 */
export interface BindingScreenImages {
  /** 고를 수 있는 그림. 받기 전이면 `undefined` 다. */
  images?: readonly Pick<TwinScreenImage, 'id' | 'name'>[];
  /** 받는 중이면 고르는 칸이 "불러오는 중" 을 보인다. */
  phase?: QueryViewPhase;
  /**
   * 그림 라이브러리(고르기 · 올리기 · 지우기) 창을 그린다. 고르는 칸마다 하나씩 그리고 닫힌 채로 둔다. 없으면 '관리'
   * 단추가 없다.
   */
  renderLibrary?: (props: ScreenImageLibrarySlotProps) => ReactNode;
}

/** 숫자 칸 하나. 비우거나 숫자가 아니면 `undefined` 를 올린다 — 미완성으로 보여 저장을 막는다. */
export function NumberField({
  label,
  value,
  onChange,
  disabled,
  min,
  max,
  step,
  hint,
}: {
  label: string;
  value: number | undefined;
  onChange: (next: number | undefined) => void;
  disabled?: boolean;
  min?: number;
  max?: number;
  step?: number | 'any';
  /** 칸 아래 한 줄 안내. 입력란이 `aria-describedby` 로 가리킨다. */
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <NumberInput
        id={id}
        className="h-8"
        disabled={disabled}
        min={min}
        max={max}
        step={step ?? 'any'}
        value={value ?? ''}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={event => {
          const raw = event.target.value;
          const parsed = Number(raw);
          onChange(raw === '' || !Number.isFinite(parsed) ? undefined : parsed);
        }}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

function ChoiceField<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
  placeholder,
}: {
  label: string;
  value: T | undefined;
  options: readonly {value: T; label: string}[];
  disabled?: boolean;
  onChange: (next: T) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Select
        // 고르기 전에도 제어되는 값이다('' 는 자리 표시를 보인다). undefined 를 넘기면 고른 뒤 React 가 비제어 →
        // 제어로 바뀌었다고 경고한다.
        value={value ?? ''}
        disabled={disabled || options.length === 0}
        onValueChange={next => onChange(next as T)}
      >
        <SelectTrigger className="h-8" aria-label={label}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map(option => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// ── 값 채널 ──────────────────────────────────────────

/**
 * 값 채널 target. 입력 형태(숫자 범위 · 켜고 끄기 · 글자 · 고르기) · 처음 값 · 끊김 기준을 정한다. 뷰어의 값 패널이
 * 이 형태대로 조작 칸을 그린다. 처음 값은 아무도 값을 쓰지 않았을 때(또는 되돌렸을 때)의 값이고 채널의 자료형을
 * 정한다 — 장치가 다른 자료형을 쓰면 서버가 그 키를 거절한다.
 */
export function ValueTargetEditor({
  target,
  readOnly,
  onChange,
}: {
  target: TwinValueTarget;
  readOnly: boolean;
  onChange: (next: TwinValueTarget) => void;
}) {
  const {t} = useTranslation(twinNs);
  const kind = valueInputKind(target);
  const input = target.input;

  return (
    <div className="space-y-2">
      <ChoiceField
        label={t('binding.value.input')}
        value={kind}
        disabled={readOnly}
        options={TWIN_VALUE_INPUTS.map(value => ({
          value,
          label: t(`binding.value.inputs.${value}` as never),
        }))}
        onChange={next =>
          onChange(
            target.staleAfterSec === undefined
              ? defaultValueTarget(next)
              : {...defaultValueTarget(next), staleAfterSec: target.staleAfterSec}
          )
        }
      />

      {kind === 'number' && (
        <div className="grid grid-cols-3 gap-2">
          {(['min', 'max', 'step'] as const).map(key => (
            <NumberField
              key={key}
              label={t(`binding.value.${key}` as never)}
              disabled={readOnly}
              value={input?.kind === 'number' ? input[key] : undefined}
              onChange={next => {
                const current =
                  input?.kind === 'number' ? input : {kind: 'number' as const};
                const patched: Record<string, unknown> = {...current, [key]: next};
                if (next === undefined) {
                  delete patched[key];
                }
                onChange({...target, input: patched as TwinValueTarget['input']});
              }}
            />
          ))}
        </div>
      )}

      {kind === 'select' && (
        <div className="space-y-1">
          <Label className="text-xs">{t('binding.value.options')}</Label>
          <Input
            className="h-8"
            disabled={readOnly}
            aria-label={t('binding.value.options')}
            defaultValue={input?.kind === 'select' ? input.options.join(', ') : ''}
            onBlur={event => {
              const options = event.target.value
                .split(',')
                .map(option => option.trim())
                .filter(option => option.length > 0);
              const initial =
                typeof target.initial === 'string' && options.includes(target.initial)
                  ? target.initial
                  : (options[0] ?? '');
              onChange({...target, initial, input: {kind: 'select', options}});
            }}
          />
          <p className="text-xs text-muted-foreground">
            {t('binding.value.optionsHint')}
          </p>
        </div>
      )}

      <InitialValueField
        target={target}
        kind={kind}
        readOnly={readOnly}
        onChange={onChange}
      />

      <NumberField
        label={t('binding.value.staleAfter')}
        hint={t('binding.value.staleAfterHint')}
        disabled={readOnly}
        min={1}
        max={TWIN_STALE_AFTER_MAX_SEC}
        step={1}
        value={target.staleAfterSec}
        onChange={next => {
          const {staleAfterSec: _old, ...rest} = target;
          onChange(next === undefined ? rest : {...rest, staleAfterSec: next});
        }}
      />
    </div>
  );
}

function InitialValueField({
  target,
  kind,
  readOnly,
  onChange,
}: {
  target: TwinValueTarget;
  kind: TwinValueInputKind;
  readOnly: boolean;
  onChange: (next: TwinValueTarget) => void;
}) {
  const {t} = useTranslation(twinNs);
  const id = useId();
  const label = t('binding.value.initial');

  switch (kind) {
    case 'number': {
      const input = target.input?.kind === 'number' ? target.input : undefined;
      return (
        <NumberField
          label={label}
          disabled={readOnly}
          min={input?.min}
          max={input?.max}
          step={input?.step}
          value={typeof target.initial === 'number' ? target.initial : undefined}
          onChange={next => onChange({...target, initial: next as number})}
        />
      );
    }
    case 'toggle':
      return (
        <div className="flex items-center gap-2">
          <Switch
            id={id}
            disabled={readOnly}
            checked={target.initial === true}
            onCheckedChange={checked => onChange({...target, initial: checked})}
          />
          <Label htmlFor={id} className="text-xs">
            {label} ·{' '}
            {target.initial === true ? t('binding.value.on') : t('binding.value.off')}
          </Label>
        </div>
      );
    case 'text':
      return (
        <div className="space-y-1">
          <Label htmlFor={id} className="text-xs">
            {label}
          </Label>
          <Input
            id={id}
            className="h-8"
            maxLength={TWIN_VALUE_TEXT_MAX}
            disabled={readOnly}
            value={typeof target.initial === 'string' ? target.initial : ''}
            onChange={event => onChange({...target, initial: event.target.value})}
          />
        </div>
      );
    case 'select': {
      const options = target.input?.kind === 'select' ? target.input.options : [];
      return (
        <ChoiceField
          label={label}
          disabled={readOnly}
          value={typeof target.initial === 'string' ? target.initial : undefined}
          options={options.map(option => ({value: option, label: option}))}
          onChange={next => onChange({...target, initial: next})}
        />
      );
    }
  }
}

// ── 화면 이미지 ──────────────────────────────────────

/**
 * 화면에 걸 이미지를 host 의 화면 그림(`screenImages`)에서 고른다. 그림은 씬과 따로 산다(여러 씬이 함께 쓴다).
 * 라이브러리 단추가 그림으로 고르기 · 올리기 · 지우기를 연다. 라이브러리 슬롯(`renderLibrary`)이 없으면 단추가 없다.
 */
export function ScreenImagePicker({
  target,
  readOnly,
  screenImages,
  onChange,
}: {
  target: TwinScreenImageTarget;
  readOnly: boolean;
  /** 없으면 고를 그림이 없다. */
  screenImages?: BindingScreenImages;
  onChange: (next: TwinScreenImageTarget) => void;
}) {
  const {t} = useTranslation(twinNs);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const renderLibrary = screenImages?.renderLibrary;
  const options = (screenImages?.images ?? []).map(image => ({
    value: image.id,
    label: image.name,
  }));
  return (
    <div className="space-y-2">
      <ChoiceField
        label={t('binding.screen.image')}
        value={target.imageId}
        disabled={readOnly}
        options={options}
        placeholder={
          screenImages?.phase === 'loading'
            ? t('binding.screen.loading')
            : options.length === 0
              ? t('binding.screen.empty')
              : undefined
        }
        onChange={imageId => onChange({imageId})}
      />
      {renderLibrary && !readOnly && (
        <>
          <Button
            variant="outline"
            size="sm"
            className="h-7 w-full text-xs"
            onClick={() => setLibraryOpen(true)}
          >
            <Images className="mr-1 h-3.5 w-3.5" />
            {t('screenImage.manage')}
          </Button>
          {renderLibrary({
            open: libraryOpen,
            onOpenChange: setLibraryOpen,
            selectedId: target.imageId ?? null,
            onPick: imageId => onChange({imageId}),
          })}
        </>
      )}
    </div>
  );
}
