import {type ReactNode, useId} from 'react';

import {Lock, LockOpen, Trash2, Eye, EyeOff} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import Hint from '@/ui/Hint';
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
import type {Vec3} from '@/lib/modeler/types';
import type {TwinNode} from '@/lib/twin/document';
import {ENVIRONMENT_CATEGORY} from '@/lib/twin/environment';
import {getParametricBuilder, resolveParams} from '@/lib/twin/parametric';
import type {ParamDef, ParamValues} from '@/lib/twin/parametric/types';
import {cn} from '@/ui/cn';
import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinModel} from '@/types/twin';

export interface NodeInspectorProps {
  node?: TwinNode | null;
  /**
   * 프로젝트 모델 목록. `model` 노드의 이름·치수를 여기서 찾는다. 문서가 이름을
   * 들고 있지 않은 이유는, 라이브러리에서 이름을 바꿨을 때 배치된 노드 전부를
   * 고치러 다닐 수 없기 때문이다.
   */
  models?: readonly TwinModel[];
  onRename?: (name: string) => void;
  onTransform?: (patch: {position?: Vec3; rotation?: Vec3; scale?: Vec3}) => void;
  onParams?: (params: ParamValues) => void;
  /** 주지 않으면 표시 단추가 없다(오브젝트 행에 같은 단추가 있을 때). */
  onToggleVisible?: () => void;
  /** 주지 않으면 잠금 단추가 없다(오브젝트 행에 같은 단추가 있을 때). */
  onToggleLocked?: () => void;
  /** 주지 않으면 삭제 단추가 없다(읽기 전용). */
  onDelete?: () => void;
  className?: string;
}

const AXES = ['x', 'y', 'z'] as const;

/**
 * 노드 하나의 속성 편집기. 오브젝트 행을 펼친 자리(`NodeDetails` 의 속성 탭)에 들어간다.
 *
 * 행마다 따로 펼치므로 여러 개가 한 화면에 함께 있을 수 있다 — 입력 id 를 `useId` 로
 * 갈라 두지 않으면 라벨이 다른 행의 입력을 가리킨다.
 *
 * 파라메트릭 노드의 파라미터 폼은 빌더의 `params` 정의에서 생성한다. 손으로 폼을
 * 짜면 빌더를 추가할 때마다 폼도 따라 고쳐야 하고, 그 둘이 어긋나면 화면에 없는
 * 파라미터가 문서에만 남는다.
 */
export default function NodeInspector({
  node,
  models,
  onRename,
  onTransform,
  onParams,
  onToggleVisible,
  onToggleLocked,
  onDelete,
  className,
}: NodeInspectorProps) {
  const {t} = useTranslation(twinNs);
  const idPrefix = useId();

  if (!node) {
    return (
      <div className={className}>
        <p className="p-6 text-center text-sm text-muted-foreground">
          {t('editor.nothingSelected')}
        </p>
      </div>
    );
  }

  const builder =
    node.source.kind === 'parametric'
      ? getParametricBuilder(node.source.builderId)
      : undefined;
  const values =
    builder && node.source.kind === 'parametric'
      ? resolveParams(builder, node.source.params)
      : {};
  // 환경 노드(하늘·지면·원경)는 씬 전체에 거는 것이라 놓일 자리가 없다. 변형 폼을
  // 남겨 두면 하늘을 옮길 수 있는 것처럼 보이는데, 실제로는 아무 일도 일어나지 않는다.
  const environmental = builder?.category === ENVIRONMENT_CATEGORY;
  const model =
    node.source.kind === 'model'
      ? models?.find(item => item.id === (node.source as {modelId: string}).modelId)
      : undefined;

  const nameId = `${idPrefix}-name`;
  const visibleLabel = node.visible ? t('editor.hide') : t('editor.show');
  const lockLabel = node.locked ? t('editor.unlock') : t('editor.lock');

  return (
    <div className={className}>
      <div className="space-y-3 p-2.5">
        <div className="space-y-1">
          <Label htmlFor={nameId} className="text-xs text-muted-foreground">
            {t('editor.name')}
          </Label>
          <div className="flex items-center gap-1">
            <Input
              id={nameId}
              className="h-8 flex-1 text-xs"
              value={node.name}
              onChange={event => onRename?.(event.target.value)}
            />
            {onToggleVisible && (
              <InspectorIconButton label={visibleLabel} onClick={onToggleVisible}>
                {node.visible ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <EyeOff className="h-4 w-4" />
                )}
              </InspectorIconButton>
            )}
            {onToggleLocked && (
              <InspectorIconButton label={lockLabel} onClick={onToggleLocked}>
                {node.locked ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <LockOpen className="h-4 w-4" />
                )}
              </InspectorIconButton>
            )}
            {onDelete && (
              <InspectorIconButton
                label={t('editor.delete')}
                className="text-destructive"
                onClick={onDelete}
              >
                <Trash2 className="h-4 w-4" />
              </InspectorIconButton>
            )}
          </div>
        </div>

        {environmental ? (
          <p
            className="rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground"
            data-testid="twin-environment-note"
          >
            {t('editor.environmentNote')}
          </p>
        ) : (
          <>
            <TransformRow
              label={t('editor.position')}
              value={node.position}
              step={0.25}
              onChange={position => onTransform?.({position})}
            />
            <TransformRow
              label={t('editor.rotation')}
              value={node.rotation}
              step={15}
              onChange={rotation => onTransform?.({rotation})}
            />
            <TransformRow
              label={t('editor.scale')}
              value={node.scale}
              step={0.1}
              onChange={scale => onTransform?.({scale})}
            />
          </>
        )}

        {node.source.kind === 'asset' && (
          <p className="text-xs text-muted-foreground">
            {t('editor.catalogAsset', {slug: node.source.slug})}
          </p>
        )}

        {node.source.kind === 'model' && (
          <div className="space-y-1 border-t pt-3 text-xs text-muted-foreground">
            {/* 라이브러리 행이 없어도 노드는 살아 있다(파일이 지워졌거나 다른
                프로젝트에서 복제된 문서다). 그 사실을 감추면 사용자는 왜 자리
                표시 상자만 보이는지 알 수 없다. */}
            <p>
              {model
                ? t('editor.projectModel', {name: model.name})
                : t('editor.modelMissing')}
            </p>
            {model && (
              <p>
                {t('editor.modelSize', {
                  w: round(model.bbox.w ?? 0),
                  d: round(model.bbox.d ?? 0),
                  h: round(model.bbox.h ?? 0),
                })}
              </p>
            )}
            <p className="break-all">{node.source.key}</p>
          </div>
        )}

        {builder && (
          <div className="space-y-2.5 border-t pt-3">
            <h3 className="text-xs font-medium text-muted-foreground">
              {t('editor.parameters')}
            </h3>
            {Object.entries(builder.params).map(([key, def]) => (
              <ParamField
                key={key}
                id={`${idPrefix}-param-${key}`}
                def={def}
                value={values[key]}
                onChange={next => onParams?.({[key]: next})}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** 이름 칸 옆의 아이콘 단추. 툴팁과 접근 가능한 이름을 한 값에서 낸다. */
function InspectorIconButton({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Hint label={label}>
      <Button
        variant="ghost"
        size="icon"
        className={cn('h-8 w-8 shrink-0', className)}
        aria-label={label}
        onClick={onClick}
      >
        {children}
      </Button>
    </Hint>
  );
}

function TransformRow({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: Vec3;
  step: number;
  onChange: (next: Vec3) => void;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="grid grid-cols-3 gap-1">
        {AXES.map((axis, index) => (
          <NumberInput
            key={axis}
            spinnerSize="sm"
            className="h-7 text-xs"
            step={step}
            aria-label={`${label} ${axis.toUpperCase()}`}
            value={round(value[index])}
            onChange={event => {
              const next = [...value] as [number, number, number];
              const parsed = Number(event.target.value);
              // 빈 칸이나 지우는 중인 입력은 NaN 이 된다. 그대로 반영하면 노드가
              // 씬에서 사라지고, 사용자는 숫자를 지웠을 뿐인데 되돌릴 수가 없다.
              next[index] = Number.isFinite(parsed) ? parsed : value[index];
              onChange(next as Vec3);
            }}
          />
        ))}
      </div>
    </div>
  );
}

function ParamField({
  id,
  def,
  value,
  onChange,
}: {
  id: string;
  def: ParamDef;
  value: number | boolean | string | undefined;
  onChange: (next: number | boolean | string) => void;
}) {
  const {t} = useTranslation(twinNs);
  const label = t(`param.${def.labelKey}` as never);

  if (def.kind === 'boolean') {
    return (
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs">
          {label}
        </Label>
        <Switch
          id={id}
          checked={Boolean(value)}
          onCheckedChange={checked => onChange(checked)}
        />
      </div>
    );
  }

  if (def.kind === 'enum') {
    return (
      <div className="space-y-1">
        <Label htmlFor={id} className="text-xs text-muted-foreground">
          {label}
        </Label>
        <Select value={String(value)} onValueChange={onChange}>
          <SelectTrigger id={id} className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {def.options.map(option => (
              <SelectItem key={option} value={option}>
                {t(`paramOption.${option}` as never)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }

  const unit = def.kind === 'number' && def.unit ? ` (${def.unit})` : '';
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
        {unit}
      </Label>
      <NumberInput
        id={id}
        spinnerSize="sm"
        className="h-7 text-xs"
        min={def.min}
        max={def.max}
        step={def.kind === 'integer' ? 1 : def.step}
        value={typeof value === 'number' ? round(value) : def.default}
        onChange={event => {
          const parsed = Number(event.target.value);
          if (Number.isFinite(parsed)) {
            onChange(parsed);
          }
        }}
      />
    </div>
  );
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
