import {useId, useState} from 'react';

import {Plus, Trash2} from 'lucide-react';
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
import {STATUS_COLORS, defaultTarget, isTargetComplete} from '@/lib/twin/binding';
import {
  channelKeyProblems,
  defaultChannelKey,
  type ChannelKeyProblem,
} from '@/lib/twin/values';
import {twinNs} from '@/i18n/useTwinI18n';
import {
  TWIN_BINDING_KINDS,
  TWIN_CHANNEL_KEY_MAX,
  type TwinBindingInput,
  type TwinBindingKind,
  type TwinScreenImageTarget,
  type TwinValueTarget,
} from '@/types/twin';

import {
  ScreenImagePicker,
  ValueTargetEditor,
  type BindingScreenImages,
} from '@/editor/components/BindingTargets';

/** 자주 쓰는 채널 이름. 자유 입력이지만, 뷰어가 아는 이름을 먼저 권한다. */
const SLOT_SUGGESTIONS = [
  'state',
  'speed',
  'rpm',
  'stroke',
  'position',
  'view',
  'screen',
];

export interface BindingPanelProps {
  /** 지금 편집 중인 노드 id. 없으면 안내만 보인다. */
  nodeId?: string | null;
  /** 그 노드의 이름. 새 값 바인딩의 별칭 키를 짓는다(`defaultChannelKey`). */
  nodeName?: string;
  /** 씬 전체의 바인딩. 이 패널은 자기 노드 것만 걸러 보여 준다. */
  bindings?: readonly TwinBindingInput[];
  readOnly?: boolean;
  /**
   * 노드에 이미지를 걸 화면이 있는가. 없으면 종류에서 `screen_image` 를 숨긴다(이미 그 종류인 줄은 그대로 둔다).
   * `screenImages` 가 없어도 숨긴다.
   */
  hasScreen?: boolean;
  /**
   * 화면 이미지 바인딩이 고를 그림과 라이브러리 슬롯. 없으면(host 에 화면 그림 묶음이 없다) 화면 이미지 종류가
   * 없다.
   */
  screenImages?: BindingScreenImages;
  onChange?: (next: TwinBindingInput[]) => void;
  className?: string;
}

/**
 * 노드 하나의 데이터 바인딩 편집기. 오브젝트 행을 펼친 자리(`NodeDetails` 의 데이터
 * 연결 탭)에 들어간다 — 개수는 탭이 보이므로 여기에는 제목을 두지 않는다.
 *
 * 씬 전체 배열을 받아 자기 노드 것만 걸러 내고, 바뀐 결과를 다시 전체 배열로
 * 돌려준다. 노드별로 쪼개 들고 있지 않은 이유는 저장이 씬 단위 통째 교체
 * (`useReplaceBindings`)이기 때문이다 — 조각으로 들고 있으면 저장 직전에
 * 다시 합쳐야 하고, 그 합치는 코드가 노드 삭제를 놓치는 자리가 된다.
 */
export default function BindingPanel({
  nodeId,
  nodeName = '',
  bindings = [],
  readOnly = false,
  hasScreen: nodeHasScreen = false,
  screenImages,
  onChange,
  className,
}: BindingPanelProps) {
  const {t} = useTranslation(twinNs);
  const hasScreen = nodeHasScreen && screenImages !== undefined;

  if (!nodeId) {
    return (
      <div className={className}>
        <p className="p-6 text-center text-sm text-muted-foreground">
          {t('binding.selectNode')}
        </p>
      </div>
    );
  }

  const own = bindings.filter(binding => binding.nodeId === nodeId);
  // 키의 중복은 씬 전체에서 본다 — 다른 노드의 채널과 겹쳐도 서버가 거절한다.
  const problems = channelKeyProblems(bindings);
  const takenKeys = () =>
    new Set(
      bindings.flatMap(binding => (binding.kind === 'value' ? [binding.key] : []))
    );

  const replaceOwn = (nextOwn: TwinBindingInput[]) => {
    onChange?.([...bindings.filter(binding => binding.nodeId !== nodeId), ...nextOwn]);
  };

  const addBinding = () => {
    // 이미 쓰인 슬롯 이름을 그대로 주면 (nodeId, slot) 유일성에 걸려 저장이
    // 통째로 거절된다. 비어 있는 첫 이름을 골라 준다.
    const used = new Set(own.map(binding => binding.slot));
    const slot =
      SLOT_SUGGESTIONS.find(name => !used.has(name)) ?? `slot${own.length + 1}`;
    replaceOwn([
      ...own,
      {
        nodeId,
        slot,
        kind: 'value',
        key: defaultChannelKey(nodeName, nodeId, slot, takenKeys()),
        target: defaultTarget('value') as TwinValueTarget,
        rules: {},
      },
    ]);
  };

  return (
    <div className={className}>
      {own.length === 0 ? (
        <p className="px-3 pb-2 pt-4 text-center text-xs text-muted-foreground">
          {t('binding.empty')}
        </p>
      ) : (
        <ul className="space-y-2 p-2.5">
          {own.map((binding, index) => (
            <li key={`${binding.slot}-${index}`}>
              <BindingRow
                binding={binding}
                readOnly={readOnly}
                hasScreen={hasScreen}
                screenImages={screenImages}
                keyProblem={problems.get(binding)}
                newKey={slot => defaultChannelKey(nodeName, nodeId, slot, takenKeys())}
                onChange={next => {
                  const nextOwn = [...own];
                  nextOwn[index] = next;
                  replaceOwn(nextOwn);
                }}
                onRemove={() => replaceOwn(own.filter((_, i) => i !== index))}
              />
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="flex justify-end px-2.5 pb-2.5">
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={addBinding}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            {t('binding.add')}
          </Button>
        </div>
      )}
    </div>
  );
}

function BindingRow({
  binding,
  readOnly,
  hasScreen,
  screenImages,
  keyProblem,
  newKey,
  onChange,
  onRemove,
}: {
  binding: TwinBindingInput;
  readOnly: boolean;
  hasScreen: boolean;
  screenImages?: BindingScreenImages;
  keyProblem?: ChannelKeyProblem;
  /** 이 노드 · 슬롯의 새 별칭 키. 종류를 값 채널로 바꿀 때 짓는다. */
  newKey: (slot: string) => string;
  onChange: (next: TwinBindingInput) => void;
  onRemove: () => void;
}) {
  const {t} = useTranslation(twinNs);
  const keyId = useId();
  const [showRules, setShowRules] = useState(false);
  const complete = isTargetComplete(binding.kind, binding.target);
  // 종류와 target 은 짝이다. 편집 중에는 미완성 target 도 들고 있어 합집합 타입을 좁히지 않고 바꾼다.
  const setTarget = (target: unknown) =>
    onChange({...binding, target} as TwinBindingInput);

  return (
    <div className="space-y-2 rounded-lg border bg-background p-2.5">
      <div className="flex items-center gap-2">
        <Input
          value={binding.slot}
          disabled={readOnly}
          aria-label={t('binding.slot')}
          onChange={event => onChange({...binding, slot: event.target.value})}
          className="h-8 flex-1"
        />
        {!readOnly && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive"
            aria-label={t('binding.remove')}
            onClick={onRemove}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>

      <Select
        value={binding.kind}
        disabled={readOnly}
        onValueChange={value => {
          // 종류가 바뀌면 target 을 그 종류의 처음 것으로 바꾼다. 남겨 두면 이전 종류의 키가 섞여
          // 서버 검증에서 거절되는데, 화면에는 그 키가 보이지 않는다.
          // 값 채널만 별칭 키를 갖는다 — 화면 이미지에 키가 남으면 서버가 거절한다.
          const kind = value as TwinBindingKind;
          const {nodeId, slot, rules} = binding;
          onChange(
            (kind === 'value'
              ? {
                  nodeId,
                  slot,
                  rules,
                  kind,
                  key: newKey(slot),
                  target: defaultTarget(kind),
                }
              : {
                  nodeId,
                  slot,
                  rules,
                  kind,
                  target: defaultTarget(kind),
                }) as TwinBindingInput
          );
        }}
      >
        <SelectTrigger className="h-8" aria-label={t('binding.kind')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TWIN_BINDING_KINDS.filter(
            kind => kind !== 'screen_image' || hasScreen || binding.kind === kind
          ).map(kind => (
            <SelectItem key={kind} value={kind}>
              {t(`binding.kinds.${kind}` as never)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {binding.kind === 'value' && (
        <>
          <div className="space-y-1">
            <Label htmlFor={keyId} className="text-xs">
              {t('binding.value.key')}
            </Label>
            <Input
              id={keyId}
              className="h-8 font-mono"
              value={binding.key}
              disabled={readOnly}
              maxLength={TWIN_CHANNEL_KEY_MAX}
              spellCheck={false}
              autoCapitalize="off"
              aria-invalid={keyProblem ? true : undefined}
              aria-describedby={`${keyId}-hint`}
              onChange={event => onChange({...binding, key: event.target.value})}
            />
            <p
              id={`${keyId}-hint`}
              className={
                keyProblem
                  ? 'text-xs text-destructive'
                  : 'text-xs text-muted-foreground'
              }
            >
              {keyProblem === 'invalid'
                ? t('binding.value.keyInvalid')
                : keyProblem === 'duplicate'
                  ? t('binding.value.keyDuplicate')
                  : t('binding.value.keyHint')}
            </p>
          </div>
          <ValueTargetEditor
            target={binding.target as TwinValueTarget}
            readOnly={readOnly}
            onChange={setTarget}
          />
        </>
      )}
      {binding.kind === 'screen_image' && (
        <ScreenImagePicker
          target={binding.target as TwinScreenImageTarget}
          readOnly={readOnly}
          screenImages={screenImages}
          onChange={setTarget}
        />
      )}

      {!complete && (
        <p className="text-xs text-amber-600 dark:text-amber-500">
          {t('binding.incomplete')}
        </p>
      )}

      <button
        type="button"
        className="text-xs text-muted-foreground underline-offset-2 hover:underline"
        onClick={() => setShowRules(!showRules)}
      >
        {showRules ? t('binding.hideRules') : t('binding.showRules')}
      </button>

      {showRules && (
        <RulesEditor
          rules={binding.rules as Record<string, unknown>}
          readOnly={readOnly}
          onChange={rules => onChange({...binding, rules})}
        />
      )}
    </div>
  );
}

const NUMBER_RULES = [
  'warnAbove',
  'alarmAbove',
  'warnBelow',
  'alarmBelow',
  'min',
  'max',
] as const;

/**
 * 임계값·게이지·라벨 규칙 편집.
 *
 * 상한과 하한을 나란히 두는 이유는 현장 값의 절반이 "너무 낮으면 위험"이기
 * 때문이다(유량·재고). 한쪽만 두면 나머지를 부호를 뒤집어 적게 되고, 그러면
 * 화면의 숫자와 규칙의 숫자가 달라진다.
 */
function RulesEditor({
  rules,
  readOnly,
  onChange,
}: {
  rules: Record<string, unknown>;
  readOnly: boolean;
  onChange: (rules: Record<string, unknown>) => void;
}) {
  const {t} = useTranslation(twinNs);
  // 바인딩마다 규칙 편집기를 펼칠 수 있어 한 화면에 여럿이 함께 있다. 고정 id 를
  // 쓰면 라벨이 첫 편집기의 칸만 가리킨다.
  const idPrefix = useId();

  const patch = (key: string, value: unknown) => {
    const next = {...rules};
    if (value === undefined || value === '') {
      delete next[key];
    } else {
      next[key] = value;
    }
    onChange(next);
  };

  return (
    <div className="space-y-2 rounded-md bg-muted/40 p-2">
      <div className="grid grid-cols-2 gap-2">
        {NUMBER_RULES.map(key => (
          <div key={key} className="space-y-1">
            <Label
              htmlFor={`${idPrefix}-${key}`}
              className="flex items-center gap-1 text-xs"
            >
              {(key === 'warnAbove' || key === 'warnBelow') && (
                <span
                  className="h-2 w-2 rounded-full"
                  style={{backgroundColor: STATUS_COLORS.warn}}
                />
              )}
              {(key === 'alarmAbove' || key === 'alarmBelow') && (
                <span
                  className="h-2 w-2 rounded-full"
                  style={{backgroundColor: STATUS_COLORS.alarm}}
                />
              )}
              {t(`binding.rules.${key}` as never)}
            </Label>
            <NumberInput
              id={`${idPrefix}-${key}`}
              className="h-8"
              disabled={readOnly}
              value={typeof rules[key] === 'number' ? (rules[key] as number) : ''}
              onChange={event => {
                const parsed = Number(event.target.value);
                patch(
                  key,
                  event.target.value === '' || !Number.isFinite(parsed)
                    ? undefined
                    : parsed
                );
              }}
            />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-unit`} className="text-xs">
            {t('binding.rules.unit')}
          </Label>
          <Input
            id={`${idPrefix}-unit`}
            className="h-8"
            disabled={readOnly}
            value={typeof rules.unit === 'string' ? rules.unit : ''}
            onChange={event => patch('unit', event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-precision`} className="text-xs">
            {t('binding.rules.precision')}
          </Label>
          <NumberInput
            id={`${idPrefix}-precision`}
            min={0}
            max={6}
            className="h-8"
            disabled={readOnly}
            value={typeof rules.precision === 'number' ? rules.precision : ''}
            onChange={event => {
              const parsed = Number.parseInt(event.target.value, 10);
              patch('precision', Number.isFinite(parsed) ? parsed : undefined);
            }}
          />
        </div>
      </div>
    </div>
  );
}
