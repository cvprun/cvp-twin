import type {ReactNode} from 'react';

import {X} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import {STATUS_COLORS} from '@/lib/twin/binding';
import type {TwinNode} from '@/lib/twin/document';
import type {TwinNodeReading} from '@/lib/twin/readings';
import {Button} from '@/ui/button';

export interface ValuesDrawerProps {
  /** 값 패널(`ValuesPanel`). 없으면 그 칸이 없다. */
  values?: ReactNode;
  /** 고른 노드. 있으면 값 패널 아래에 그 노드의 읽기 칸을 둔다. */
  node?: TwinNode | null;
  /** 씬의 읽기. 고른 노드의 것만 보인다. */
  readings?: readonly TwinNodeReading[];
  /** 고른 노드의 칸을 닫는다. */
  onCloseNode?: () => void;
}

const NO_READINGS: readonly TwinNodeReading[] = [];

/**
 * 캔버스 오른쪽의 칸 — 값 패널과 고른 노드의 읽기. 둘 다 없으면 아무것도 그리지 않는다(캔버스가 폭을 모두 쓴다).
 * 캔버스에 선택 강조를 넘기지 않는다. 고른 노드는 이 칸의 읽기로만 보인다.
 */
export default function ValuesDrawer({
  values,
  node = null,
  readings = NO_READINGS,
  onCloseNode,
}: ValuesDrawerProps) {
  const {t} = useTranslation(twinNs);
  if (!values && !node) {
    return null;
  }
  const nodeReadings = node
    ? readings.filter(reading => reading.nodeId === node.id)
    : [];
  return (
    <aside className="flex w-80 shrink-0 flex-col divide-y overflow-y-auto border-l">
      {values}
      {node && (
        <section aria-label={node.name}>
          <div className="flex items-center gap-2 border-b px-3 py-2">
            <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{node.name}</h2>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              aria-label={t('viewer.close')}
              onClick={() => onCloseNode?.()}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {nodeReadings.length === 0 ? (
            <p className="p-4 text-center text-xs text-muted-foreground">
              {t('viewer.noBindings')}
            </p>
          ) : (
            <ul className="divide-y">
              {nodeReadings.map(reading => (
                <li
                  key={reading.slot}
                  className="flex items-center gap-2 px-3 py-2 text-sm"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{backgroundColor: STATUS_COLORS[reading.status]}}
                  />
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {reading.slot}
                  </span>
                  <span className="shrink-0 font-medium">{reading.label}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </aside>
  );
}
