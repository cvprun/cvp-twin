/** 되감기 막대(`ReplayBar`)의 항목. */
export interface TwinPlaybackItem {
  id: string;
  name: string;
  /** 이름 뒤에 붙는 짧은 상태(끝나지 않은 기록 등). */
  note?: string;
}

/**
 * 되감기 · What-if 의 막대(`ReplayBar`)에 펼쳐 넘길 값. 고른 기록 · 각본이 있을 때만 있다. 두 모드가 같은 막대를
 * 쓰는 이유는 둘 다 "시각 t 의 값" 을 내놓는 타임라인이기 때문이다.
 */
export interface TwinPlaybackBar {
  recordings: readonly TwinPlaybackItem[];
  recordingId: string | null;
  durationMs: number;
  positionMs: number;
  playing: boolean;
  speed: number;
  loop: boolean;
  onPick: (id: string | null) => void;
  onSeek: (positionMs: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onSpeedChange: (speed: number) => void;
  onLoopChange: (loop: boolean) => void;
  /** 고른 것을 지운다(확인을 묻는다). 쓸 수 없으면 없다. */
  onDelete?: () => void;
  deleteLabel: string;
  /** 지금 지울 수 없다(이 탭이 적는 중인 기록). */
  deleteDisabled: boolean;
}

/** 되감기 · 시뮬레이션 제공자가 함께 가진 재생 조작. */
export interface TwinPlaybackControls {
  positionMs: number;
  playing: boolean;
  speed: number;
  loop: boolean;
  seek: (positionMs: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setLoop: (loop: boolean) => void;
}

/** 제공자의 재생 조작을 막대의 prop 이름으로 옮긴다. */
export function playbackProps(controls: TwinPlaybackControls) {
  return {
    positionMs: controls.positionMs,
    playing: controls.playing,
    speed: controls.speed,
    loop: controls.loop,
    onSeek: controls.seek,
    onPlayingChange: controls.setPlaying,
    onSpeedChange: controls.setSpeed,
    onLoopChange: controls.setLoop,
  };
}
