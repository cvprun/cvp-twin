import {useState} from 'react';

import {
  loadTwinVrSettings,
  saveTwinVrSettings,
  TWIN_VR_DEFAULTS,
  type TwinVrSettings,
} from '@/lib/twin/vr-settings';

export interface ViewerVrSettingsOptions {
  /** controlled 설정. 주면 기기에 남긴 설정을 읽거나 쓰지 않는다. */
  vrSettings?: TwinVrSettings;
  onVrSettingsChange?: (settings: TwinVrSettings) => void;
}

/** `useTwinSite` 에 넘길 설정 셋. */
export interface ViewerVrSettings {
  vrSettings: TwinVrSettings | undefined;
  defaultVrSettings: TwinVrSettings;
  onVrSettingsChange: (settings: TwinVrSettings) => void;
}

/**
 * `TwinViewer` 의 헤드셋 이동 방식 설정. 설정을 받지 않으면(`vrSettings` 가 없다) 기기에 남긴 설정으로 시작하고
 * 바뀔 때마다 남긴다(`localStorage` 의 `cvp.twin.vr`, 기본값과 다른 키만, D9). 이동 방식은 사람의 멀미 취향이지
 * 씬의 속성이 아니라서다. 저장소는 조립 화면의 기본 동작이라 L2 훅 폴더가 아니라 화면 곁에 둔다.
 */
export function useViewerVrSettings({
  vrSettings,
  onVrSettingsChange,
}: ViewerVrSettingsOptions): ViewerVrSettings {
  const remember = vrSettings === undefined;
  const [stored] = useState(() => (remember ? loadTwinVrSettings() : TWIN_VR_DEFAULTS));
  return {
    vrSettings,
    defaultVrSettings: stored,
    onVrSettingsChange: settings => {
      if (remember) {
        saveTwinVrSettings(settings);
      }
      onVrSettingsChange?.(settings);
    },
  };
}
