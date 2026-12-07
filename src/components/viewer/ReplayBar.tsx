import {Pause, Play, Repeat, Square, Trash2} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {Button} from '@/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {Slider} from '@/ui/slider';
import {twinNs} from '@/i18n/useTwinI18n';

/** 목록에 필요한 최소 — 기록과 각본이 같은 컨트롤을 쓴다. */
export interface ReplayItem {
  id: string;
  name: string;
  /** 이름 뒤에 붙는 짧은 상태(예: 끝나지 않은 기록). */
  note?: string;
}

const SPEEDS = [0.5, 1, 2, 5, 10];

export interface ReplayBarProps {
  recordings?: readonly ReplayItem[];
  recordingId?: string | null;
  durationMs?: number;
  positionMs?: number;
  playing?: boolean;
  speed?: number;
  loop?: boolean;
  onPick?: (recordingId: string | null) => void;
  onSeek?: (positionMs: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onSpeedChange?: (speed: number) => void;
  onLoopChange?: (loop: boolean) => void;
  /** 고른 항목을 지운다. 없으면(editor 아래) 단추가 없다. */
  onDelete?: () => void;
  /** 지우기 단추의 이름(기록 · 각본). */
  deleteLabel?: string;
  /** 지우기를 지금 할 수 없다(이 탭이 적는 중인 기록 등). */
  deleteDisabled?: boolean;
  className?: string;
}

/**
 * 되감기 컨트롤.
 *
 * 재생 위치를 밀리초로 들고 있으면서 화면에는 `분:초`로 보여 준다 — 현장에서
 * 되짚는 단위는 "그 사고 12분쯤"이지 밀리초가 아니다.
 */
export default function ReplayBar({
  recordings = [],
  recordingId = null,
  durationMs = 0,
  positionMs = 0,
  playing = false,
  speed = 1,
  loop = false,
  onPick,
  onSeek,
  onPlayingChange,
  onSpeedChange,
  onLoopChange,
  onDelete,
  deleteLabel,
  deleteDisabled = false,
  className,
}: ReplayBarProps) {
  const {t} = useTranslation(twinNs);

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-background/95 px-2.5 py-2 shadow-sm backdrop-blur">
        <Select
          value={recordingId ?? ''}
          onValueChange={value => onPick?.(value || null)}
        >
          <SelectTrigger className="h-8 w-52" aria-label={t('replay.pick')}>
            <SelectValue placeholder={t('replay.pick')} />
          </SelectTrigger>
          <SelectContent>
            {recordings.map(recording => (
              <SelectItem key={recording.id} value={recording.id}>
                {recording.note
                  ? `${recording.name} · ${recording.note}`
                  : recording.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={!recordingId}
          aria-label={playing ? t('replay.pause') : t('replay.play')}
          onClick={() => onPlayingChange?.(!playing)}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </Button>

        <Button
          variant={loop ? 'default' : 'ghost'}
          size="icon"
          className="h-8 w-8"
          disabled={!recordingId}
          aria-label={t('replay.loop')}
          aria-pressed={loop}
          onClick={() => onLoopChange?.(!loop)}
        >
          <Repeat className="h-4 w-4" />
        </Button>

        <Slider
          className="min-w-40 flex-1"
          aria-label={t('replay.position')}
          value={[Math.min(positionMs, durationMs)]}
          min={0}
          max={Math.max(durationMs, 1)}
          step={100}
          disabled={!recordingId || durationMs === 0}
          onValueChange={([next]) => onSeek?.(next)}
        />

        <span className="w-24 shrink-0 text-right font-mono text-xs text-muted-foreground">
          {formatClock(positionMs)} / {formatClock(durationMs)}
        </span>

        <Select
          value={String(speed)}
          onValueChange={value => onSpeedChange?.(Number(value))}
        >
          <SelectTrigger className="h-8 w-20" aria-label={t('replay.speed')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SPEEDS.map(option => (
              <SelectItem key={option} value={String(option)}>
                {option}×
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {onDelete && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive"
            disabled={!recordingId || deleteDisabled}
            aria-label={deleteLabel}
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={t('replay.exit')}
          onClick={() => onPick?.(null)}
        >
          <Square className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/** 밀리초 → `분:초`. 한 시간을 넘으면 시간까지. */
function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const seconds = total % 60;
  const minutes = Math.floor(total / 60) % 60;
  const hours = Math.floor(total / 3600);
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
}
