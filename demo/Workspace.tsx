import {TwinHostProvider, TwinSceneEditor, TwinViewer, twinI18n} from '@cvprun/twin';

import {DEMO_HOST} from '~/host/host';
import {SCENE_ID} from '~/host/store';
import {i18n, SUPPORTED_LANGUAGES} from '~/i18n';

// 트윈 화면의 문구 묶음. 이 화면을 처음 그릴 때 읽으므로(빈 화면은 three 와 이 문구를 받지 않는다) 여기서 더한다.
for (const language of SUPPORTED_LANGUAGES) {
  i18n.addResourceBundle(
    language,
    twinI18n.ns,
    twinI18n.resources[language],
    true,
    false
  );
}

export type WorkspaceMode = 'view' | 'edit';

export interface WorkspaceProps {
  mode: WorkspaceMode;
  onModeChange: (mode: WorkspaceMode) => void;
  /** 편집기의 저장하지 않은 변경. */
  onDirtyChange: (dirty: boolean) => void;
  /** 편집기의 가져오기로 넘길 놓은 GLB · DXF. */
  importFile: File | null;
}

/** 씬 하나를 보는(`TwinViewer`) · 고치는(`TwinSceneEditor`) 화면. 앱이 씬을 새로 열면 `key` 로 다시 만든다. */
export default function Workspace({
  mode,
  onModeChange,
  onDirtyChange,
  importFile,
}: WorkspaceProps) {
  return (
    <TwinHostProvider host={DEMO_HOST}>
      {mode === 'view' ? (
        <TwinViewer sceneId={SCENE_ID} onOpenEditor={() => onModeChange('edit')} />
      ) : (
        <TwinSceneEditor
          sceneId={SCENE_ID}
          onOpenViewer={() => onModeChange('view')}
          onDirtyChange={onDirtyChange}
          importFile={importFile}
        />
      )}
    </TwinHostProvider>
  );
}
