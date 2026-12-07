import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import {useTranslation} from 'react-i18next';
import {toast, Toaster} from 'sonner';

import ConfirmDialog from '~/chrome/ConfirmDialog';
import {downloadJson} from '~/chrome/download';
import DropOverlay from '~/chrome/DropOverlay';
import EmptyState from '~/chrome/EmptyState';
import SampleDialog from '~/chrome/SampleDialog';
import {useIsDark} from '~/chrome/theme';
import TopBar from '~/chrome/TopBar';
import {useFileDrop} from '~/chrome/useFileDrop';
import {useLeaveGuard} from '~/chrome/useLeaveGuard';
import {markExported, newScene, openTwinFile} from '~/host/actions';
import {demoStore} from '~/host/store';
import {fetchSampleSet, type DemoSampleSet} from '~/intake/demo-samples';
import {
  buildTwinFile,
  filesLeftOut,
  twinFileName,
  type TwinFile,
} from '~/intake/export';
import type {WorkspaceMode} from '~/Workspace';

// 트윈 화면(three · 라이브러리 문구)과 파일 받기(GLB 검사)는 처음 쓸 때 읽는다. 빈 화면은 가볍게 뜬다.
const Workspace = lazy(() => import('~/Workspace'));
const loadIngest = () => import('~/intake/ingest');

/** 파일 고르기 창이 보여 주는 형식. 놓기는 형식을 가리지 않고 받은 뒤 모르는 것을 알린다. */
const ACCEPT = '.json,.glb,.dxf,.png,.jpg,.jpeg,.webp';

const names = (files: readonly {name: string}[]) =>
  files.map(file => file.name).join(', ');

/** 데모 앱: 씬 하나를 브라우저 메모리에 두고 보고 고친다(docs/guides/demo-app.md). */
export default function App() {
  const {t} = useTranslation();
  const state = useSyncExternalStore(demoStore.subscribe, demoStore.getState);
  const dark = useIsDark();
  const [mode, setMode] = useState<WorkspaceMode>('view');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [asking, setAsking] = useState<((ok: boolean) => void) | null>(null);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // 편집기의 저장하지 않은 변경. 씬을 닫기 전에 묻는 데 쓴다(편집기를 떠날 때는 편집기가 묻는다).
  const [editorDirty, setEditorDirty] = useState(false);
  const editorDirtyRef = useRef(false);
  useEffect(() => {
    editorDirtyRef.current = editorDirty;
  }, [editorDirty]);

  useLeaveGuard(state.dirtySinceExport);

  const switchMode = useCallback((next: WorkspaceMode) => {
    setMode(next);
    // 편집기를 떠나면 넘길 파일 · 바뀜 표시를 거둔다(다시 열린 편집기가 같은 파일을 또 받지 않게).
    setImportFile(null);
    setEditorDirty(false);
  }, []);

  /** 지금 씬을 닫아도 되는가. 내보내지 않은 변경 · 편집기에서 저장하지 않은 변경이 있으면 묻는다. */
  const confirmClose = useCallback((): Promise<boolean> => {
    const current = demoStore.getState();
    if (!current.scene || (!current.dirtySinceExport && !editorDirtyRef.current)) {
      return Promise.resolve(true);
    }
    return new Promise(resolve => setAsking(() => resolve));
  }, []);

  const openScene = useCallback(
    (file: TwinFile) => {
      openTwinFile(demoStore, file);
      switchMode('view');
    },
    [switchMode]
  );

  const startNewScene = useCallback(async () => {
    if (!(await confirmClose())) return;
    newScene(demoStore, t('scene.untitled'));
    switchMode('edit');
  }, [confirmClose, switchMode, t]);

  const ingest = useCallback(
    async (files: File[]) => {
      const {planDrop, readSceneFile, addImages, sortModels} = await loadIngest();
      const plan = planDrop(files);

      if (plan.scene) {
        let parsed: TwinFile | null = null;
        try {
          parsed = await readSceneFile(plan.scene);
        } catch (error) {
          // 읽기 모듈(`TwinFileError`)은 처음 받을 때 읽으므로 까닭만 본다.
          const problem = (error as {problem?: string}).problem ?? 'json';
          toast.error(t(`intake.sceneError.${problem}`, {file: plan.scene.name}));
        }
        if (parsed) {
          if (!(await confirmClose())) return;
          openScene(parsed);
          toast.success(t('intake.opened', {name: parsed.name}));
        }
      }

      const others = [...plan.models, ...plan.floorplans, ...plan.images];
      if (others.length > 0 && !demoStore.getState().scene) {
        // 씬 없이 모델 · 도면 · 그림을 놓았다. 빈 씬을 열고 거기에 받는다.
        newScene(demoStore, t('scene.untitled'));
        switchMode('edit');
      }

      if (plan.images.length > 0) {
        const images = await addImages(demoStore, plan.images);
        if (images.added.length > 0) {
          toast.success(t('intake.images', {files: images.added.join(', ')}));
        }
        if (images.rejected.length > 0) {
          toast.error(t('intake.imagesRejected', {files: images.rejected.join(', ')}));
        }
      }

      const models = await sortModels(demoStore, plan.models);
      if (models.restored.length > 0) {
        toast.success(t('intake.restored', {files: models.restored.join(', ')}));
      }
      if (models.rejected.length > 0) {
        toast.error(t('intake.modelsRejected', {files: models.rejected.join(', ')}));
      }

      // 새 모델 · 도면은 편집기의 가져오기 대화상자로 넘긴다. 한 번에 하나다.
      const [first, ...later] = [...models.fresh, ...plan.floorplans];
      if (first) {
        setMode('edit');
        setImportFile(first);
      }
      if (later.length > 0) {
        toast.warning(t('intake.oneAtATime', {files: names(later)}));
      }
      if (plan.skipped.length > 0) {
        toast.error(t('intake.skipped', {files: names(plan.skipped)}));
      }
    },
    [confirmClose, openScene, switchMode, t]
  );
  const onFiles = useCallback((files: File[]) => void ingest(files), [ingest]);
  const {dragging} = useFileDrop(onFiles);

  /** 견본 묶음을 받아 놓은 파일처럼 넣는다. */
  const pickSample = useCallback(
    async (set: DemoSampleSet) => {
      let files: File[];
      try {
        files = await fetchSampleSet(set);
      } catch {
        toast.error(t('demoSamples.failed', {name: set.name}));
        return;
      }
      await ingest(files);
    },
    [ingest, t]
  );

  const exportScene = () => {
    const current = demoStore.getState();
    const file = buildTwinFile(current);
    if (!file) return;
    const fileName = twinFileName(file.name);
    downloadJson(fileName, file);
    markExported(demoStore);
    toast.success(t('export.done', {file: fileName}));
    const leftOut = filesLeftOut(current);
    if (leftOut.length > 0) {
      toast.warning(t('export.leftOut', {files: leftOut.join(', ')}));
    }
    if (editorDirtyRef.current) {
      toast.warning(t('export.unsaved'));
    }
  };

  const addFiles = () => fileInput.current?.click();

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <TopBar
        hasScene={state.scene !== null}
        onAddFiles={addFiles}
        onExport={exportScene}
        onNewScene={() => void startNewScene()}
        onSamples={() => setSamplesOpen(true)}
      />
      <main className="flex min-h-0 flex-1 flex-col">
        {state.scene ? (
          <Suspense fallback={null}>
            <Workspace
              key={state.revision}
              mode={mode}
              onModeChange={switchMode}
              onDirtyChange={setEditorDirty}
              importFile={importFile}
            />
          </Suspense>
        ) : (
          <EmptyState
            onAddFiles={addFiles}
            onNewScene={() => void startNewScene()}
            onPickSample={pickSample}
          />
        )}
      </main>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        data-testid="file-input"
        accept={ACCEPT}
        onChange={event => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
      {dragging && <DropOverlay />}
      <SampleDialog
        open={samplesOpen}
        onOpenChange={setSamplesOpen}
        onPick={pickSample}
      />
      <ConfirmDialog
        open={asking !== null}
        onAnswer={ok => {
          asking?.(ok);
          setAsking(null);
        }}
      />
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" richColors />
    </div>
  );
}
