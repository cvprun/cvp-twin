import {AlertTriangle, CircleAlert, Radio, Unplug} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {type DateTimeValue, isoDateTime} from '@/lib/datetime';
import {STATUS_COLORS, type TwinStatus} from '@/lib/twin/binding';
import type {TwinProviderMode, TwinProviderStatus} from '@/lib/twin/provider';
import {twinNs} from '@/i18n/useTwinI18n';

/** 한 노드의 현재 읽기 — 오버레이가 목록을 그리는 데 필요한 최소. */
export interface TwinNodeReading {
  nodeId: string;
  nodeName: string;
  slot: string;
  status: TwinStatus;
  label: string;
  /** 값이 끊겼다. 마지막 값을 그리되 상태는 `unknown` 이다(D16). */
  stale?: boolean;
}

export interface TwinStatusOverlayProps {
  mode?: TwinProviderMode;
  status?: TwinProviderStatus;
  readings?: readonly TwinNodeReading[];
  updatedAt?: number | null;
  issues?: readonly string[];
  onFocusNode?: (nodeId: string) => void;
  /** 갱신 시각을 사용자의 시간대 · 형식으로 적는다(host 의 `useFormatDateTime().formatTime`, D8). */
  formatTime: (value: DateTimeValue) => string;
  /** `<time>` 의 `dateTime` · `title` 에 넣을 ISO 문자열. 없으면 `isoDateTime`. */
  toISOString?: (value: DateTimeValue) => string;
  className?: string;
}

/**
 * 뷰어 위에 얹는 상태 오버레이.
 *
 * 알람 목록을 접어 두지 않고 항상 펼쳐 두는 이유: 현장 화면은 사람이 들여다보는
 * 시간보다 지나치며 흘깃 보는 시간이 길다. 한 번 더 눌러야 보이는 알람은
 * 없는 것과 같다. 끊긴 채널도 같은 까닭으로 펼쳐 둔다 — 멈춘 장치를 정상으로 읽으면 안 된다.
 */
export default function TwinStatusOverlay({
  mode = 'live',
  status = 'idle',
  readings = [],
  updatedAt = null,
  issues = [],
  onFocusNode,
  formatTime,
  toISOString = isoDateTime,
  className,
}: TwinStatusOverlayProps) {
  const {t} = useTranslation(twinNs);

  const stale = readings.filter(reading => reading.stale);
  const alarms = readings.filter(reading => reading.status === 'alarm');
  const warnings = readings.filter(reading => reading.status === 'warn');

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-background/95 px-2.5 py-1.5 text-xs shadow-sm backdrop-blur">
        <span className="flex items-center gap-1.5 font-medium">
          {status === 'error' ? (
            <CircleAlert className="h-3.5 w-3.5 text-destructive" />
          ) : (
            <Radio
              className={`h-3.5 w-3.5 ${
                status === 'ready' ? 'text-emerald-500' : 'text-muted-foreground'
              }`}
            />
          )}
          {t(`viewer.modes.${mode}` as never)}
        </span>
        <span className="text-muted-foreground">
          {t(`viewer.status.${status}` as never)}
        </span>
        {updatedAt !== null && (
          <time
            dateTime={toISOString(updatedAt)}
            title={toISOString(updatedAt)}
            className="text-muted-foreground"
          >
            {formatTime(updatedAt)}
          </time>
        )}
        {issues.map(issue => (
          <span key={issue} className="text-amber-600 dark:text-amber-500">
            {t(`viewer.issues.${issue}` as never)}
          </span>
        ))}
      </div>

      {(alarms.length > 0 || warnings.length > 0) && (
        <div className="mt-2 max-h-64 w-72 overflow-y-auto rounded-lg border bg-background/95 shadow-sm backdrop-blur">
          <h3 className="flex items-center gap-1.5 border-b px-2.5 py-1.5 text-xs font-medium">
            <AlertTriangle
              className="h-3.5 w-3.5"
              style={{color: STATUS_COLORS[alarms.length > 0 ? 'alarm' : 'warn']}}
            />
            {t('viewer.alarms', {count: alarms.length + warnings.length})}
          </h3>
          <ul>
            {[...alarms, ...warnings].map(reading => (
              <li key={`${reading.nodeId}:${reading.slot}`}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-accent"
                  onClick={() => onFocusNode?.(reading.nodeId)}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{backgroundColor: STATUS_COLORS[reading.status]}}
                  />
                  <span className="min-w-0 flex-1 truncate">{reading.nodeName}</span>
                  <span className="shrink-0 text-muted-foreground">{reading.slot}</span>
                  <span className="shrink-0 font-medium">{reading.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {stale.length > 0 && (
        <div className="mt-2 max-h-48 w-72 overflow-y-auto rounded-lg border bg-background/95 shadow-sm backdrop-blur">
          <h3 className="flex items-center gap-1.5 border-b px-2.5 py-1.5 text-xs font-medium">
            <Unplug className="h-3.5 w-3.5 text-muted-foreground" />
            {t('viewer.staleList', {count: stale.length})}
          </h3>
          <ul>
            {stale.map(reading => (
              <li key={`${reading.nodeId}:${reading.slot}`}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-muted-foreground hover:bg-accent"
                  onClick={() => onFocusNode?.(reading.nodeId)}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{backgroundColor: STATUS_COLORS.unknown}}
                  />
                  <span className="min-w-0 flex-1 truncate">{reading.nodeName}</span>
                  <span className="shrink-0">{reading.slot}</span>
                  <span className="shrink-0 font-medium">{reading.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
