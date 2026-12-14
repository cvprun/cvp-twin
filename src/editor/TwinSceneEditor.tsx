import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  ArrowDownToLine,
  Copy,
  Eye,
  ImageIcon,
  Loader2,
  LogOut,
  Magnet,
  Move3d,
  PenLine,
  Redo2,
  RotateCw,
  Ruler,
  Save,
  Scaling,
  Trash2,
  Undo2,
} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import SceneHeader from '@/scene/SceneHeader';
import TwinCanvas, {type TwinViewApi} from '@/canvas/TwinCanvas';
import TwinViewMenu from '@/canvas/TwinViewMenu';
import AssetBrowser from '@/editor/components/AssetBrowser';
import BindingPanel from '@/editor/components/BindingPanel';
import type {
  BindingScreenImages,
  ScreenImageLibrarySlotProps,
} from '@/editor/components/BindingTargets';
import FloorplanImportDialog from '@/editor/components/FloorplanImportDialog';
import ModelImportDialog from '@/editor/components/ModelImportDialog';
import NodeDetails, {type NodeDetailsTab} from '@/editor/components/NodeDetails';
import NodeInspector from '@/editor/components/NodeInspector';
import SceneTree from '@/editor/components/SceneTree';
import ScreenImageLibrary from '@/editor/components/ScreenImageLibrary';
import {usePersistentState} from '@/ui/usePersistentState';
import {parseSidebarWidth, useResizableSidebar} from '@/ui/useResizableSidebar';
import {
  useTwinEditor,
  useTwinEditorState,
  type TwinEditor,
} from '@/editor/hooks/useTwinEditor';
import {useTwinEditorHotkeys} from '@/editor/hooks/useTwinEditorHotkeys';
import {useFloorplanImport} from '@/editor/hooks/useFloorplanImport';
import {useModelImport} from '@/editor/hooks/useModelImport';
import {useScreenImageLibrary} from '@/editor/hooks/useScreenImageLibrary';
import {useTwinAssetCatalog} from '@/editor/hooks/useTwinAssetCatalog';
import {useTwinScreenMedia} from '@/canvas/useTwinScreenMedia';
import {useTwinViewHotkeys} from '@/canvas/useTwinViewHotkeys';
import {useWallDrawing} from '@/editor/hooks/useWallDrawing';
import {
  useDeleteModel,
  useHostFeatures,
  useHostFunctions,
  useModelContentUrl,
  useModels,
  useReplaceBindings,
  useSaveDocument,
  useScene,
  useUpdateModel,
  useWritable,
} from '@/host/hooks';
import {twinNs} from '@/i18n/useTwinI18n';
import type {NodeTransform, TransformMode, Vec3} from '@/lib/modeler/types';
import {
  parseTwinDocument,
  serializeTwinDocument,
  type TwinNode,
} from '@/lib/twin/document';
import {
  bindingSummaryOf,
  bindingsReadyToSave,
  liveBindings,
} from '@/lib/twin/editor-bindings';
import {placedEnvironmentBuilderIds} from '@/lib/twin/environment';
import {nodeHasScreen} from '@/lib/twin/node-screen';
import {assetNodeSource, modelNodePlacement} from '@/lib/twin/placement';
import {
  isSceneCameraNode,
  nextCameraId,
  nodeTransformFromCamera,
} from '@/lib/twin/view-camera';
import type {PresetAxis} from '@/lib/twin/view-presets';
import {resolveQueryPhase} from '@/lib/view-phase';
import type {TwinBindingInput} from '@/schemas/twin';
import type {TwinAsset, TwinModel, TwinSceneDetail} from '@/types/twin';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/ui/alert-dialog';
import BusyRegion from '@/ui/BusyRegion';
import {Button} from '@/ui/button';
import {cn} from '@/ui/cn';
import LinesSkeleton from '@/ui/LinesSkeleton';
import LoadErrorPanel from '@/ui/LoadErrorPanel';
import NumberInput from '@/ui/NumberInput';
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/ui/tooltip';

export interface TwinSceneEditorProps {
  /** 편집할 씬. host 의 `useScene` 이 읽는다. */
  sceneId: string;
  /** 편집기를 나갈 때. 저장하지 않은 변경이 있으면 편집기가 먼저 묻는다. 없으면 나가기 단추가 없다. */
  onExit?(): void;
  /** 뷰어로 갈 때. 나가기와 같이 먼저 묻는다. 없으면 단추가 없다. */
  onOpenViewer?(): void;
  /** 바뀜 상태가 바뀔 때(배치 · 데이터 연결). 떠나기 확인 등 host 의 일에 쓴다. */
  onDirtyChange?(dirty: boolean): void;
  /**
   * 편집기 바깥에서 받은 파일(놓은 GLB · DXF). 새 파일을 받으면 그 가져오기 대화상자(`.glb` 는 모델, `.dxf` 는
   * 평면도)를 그 파일로 연다. 쓸 수 없거나 모델 묶음이 없으면(GLB) 무시한다.
   */
  importFile?: File | null;
  /** 제목 줄의 앞(빵부스러기 · 뒤로 가기 등 host 의 것). */
  headerStart?: ReactNode;
  /** 제목 줄의 끝(설정 단추 등 host 의 것). */
  headerEnd?: ReactNode;
  className?: string;
  /**
   * 편집 세션(`useTwinEditor()` · `createTwinEditor()`). 주면 편집기가 그 세션을 쓰고, 없으면 마운트마다 자기
   * 세션을 만든다. 씬 id 가 바뀌면(또는 세션이 바뀌면) 받은 씬을 그 세션에 싣는다.
   */
  editor?: TwinEditor;
  /**
   * 단축키(삭제 · Esc · 보기)를 `window` 에 걸지 않으려면 `false`. 기본은 켠다. 한 페이지에 편집기를 여럿 그리면
   * 하나만 켠다 — 둘이 켜면 한 키가 두 편집기에 함께 적용된다.
   */
  hotkeys?: boolean;
}

// 오른쪽 사이드바(오브젝트 목록) 폭. 라벨링 에디터와 같은 범위로 끌어 바꾸고, 손을
// 떼면 기억한다 — 파라미터가 많은 빌더는 좁은 열에서 칸이 잘린다.
const SIDEBAR_MIN_WIDTH = 220;
const SIDEBAR_MAX_WIDTH = 640;
const SIDEBAR_DEFAULT_WIDTH = 288;
const SIDEBAR_WIDTH_STORAGE_KEY = 'cvp.twin.sidebarWidth';
/** 저장된 폭은 숫자 글이다(`'388'`). 범위를 벗어난 옛 값은 버리고 기본 폭으로 시작한다. */
const SIDEBAR_WIDTH_STORAGE = {
  parse: (raw: string) =>
    parseSidebarWidth(raw, {min: SIDEBAR_MIN_WIDTH, max: SIDEBAR_MAX_WIDTH}),
  serialize: String,
};

const TRANSFORM_MODES: {mode: TransformMode; icon: typeof Move3d; labelKey: string}[] =
  [
    {mode: 'translate', icon: Move3d, labelKey: 'editor.move'},
    {mode: 'rotate', icon: RotateCw, labelKey: 'editor.rotate'},
    {mode: 'scale', icon: Scaling, labelKey: 'editor.scaleTool'},
  ];

interface ToolButtonProps {
  label: string;
  icon: typeof Move3d;
  onClick: () => void;
  /** 눌린 상태를 보이는 토글이면 준다. 생략하면 누름 상태가 없는 실행 버튼이다. */
  pressed?: boolean;
  /** 툴팁이 붙는 쪽. 캔버스 위쪽 도구 막대는 아래로 펴야 화면 밖으로 나가지 않는다. */
  side?: 'top' | 'bottom';
  className?: string;
}

/**
 * 캔버스 위 도구 버튼 하나.
 *
 * 아이콘만 있는 버튼이라 이름을 툴팁과 aria-label 로만 말한다. 둘을 한 인자로 받는
 * 이유는, 갈라 두면 한쪽만 고쳐 **화면과 스크린 리더가 서로 다른 말을 하는** 상태가
 * 조용히 생기기 때문이다.
 */
function ToolButton({
  label,
  icon: Icon,
  onClick,
  pressed,
  side = 'top',
  className,
}: ToolButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant={pressed ? 'default' : 'ghost'}
          size="icon"
          className={cn('h-8 w-8', className)}
          aria-label={label}
          aria-pressed={pressed}
          onClick={onClick}
        >
          <Icon className="h-4 w-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}

/**
 * 바인딩의 '관리' 단추가 여는 화면 그림 라이브러리. 고르는 칸마다 하나씩 그리므로 창마다 자기 알림 · 지우기 확인을
 * 든다(전에 창이 host 를 직접 읽던 때와 같다).
 */
function ManagedScreenImageLibrary(props: ScreenImageLibrarySlotProps) {
  const library = useScreenImageLibrary();
  return library ? <ScreenImageLibrary {...props} {...library} canManage /> : null;
}

const renderScreenImageLibrary = (props: ScreenImageLibrarySlotProps) => (
  <ManagedScreenImageLibrary {...props} />
);

/**
 * 트윈 씬 에디터.
 *
 * 저작과 런타임을 갈라 둔 쪽의 "저작" 절반이다. 뷰어(`TwinViewer`)는 이 화면을
 * 재사용하지 않고 훨씬 가벼운 컴포넌트를 따로 쓴다 — 현장에서 화면을 켜 두는
 * 쪽이 편집 도구 전체를 내려받을 이유가 없다.
 *
 * 데이터는 host 포트(`TwinHostProvider`)로 받는다. 편집 상태는 편집 세션(`TwinEditor`)이다. `editor` 를 주지
 * 않으면 마운트마다 자기 세션을 만들고, 언마운트하면 세션도 함께 사라진다. 그래서 한 페이지에 편집기를 여럿
 * 그릴 수 있다(단축키는 하나만 켠다).
 */
export default function TwinSceneEditor({
  sceneId,
  onExit,
  onOpenViewer,
  onDirtyChange,
  importFile = null,
  headerStart,
  headerEnd,
  className,
  editor: givenEditor,
  hotkeys = true,
}: TwinSceneEditorProps) {
  const {t} = useTranslation(twinNs);
  const features = useHostFeatures();
  const modelContentUrl = useModelContentUrl();
  const {assetModelUrl, errorText, saveConflict, saveThumbnail, modelInUse} =
    useHostFunctions();

  // 씬은 팀이 함께 보는 현장 배치도라 저작은 쓸 수 있을 때만이다.
  const canAuthor = useWritable(sceneId);

  const sceneQuery = useScene(sceneId);
  const {data: scene} = sceneQuery;
  // 받기 전 · 실패는 "없는 씬"이 아니다.
  const scenePhase = resolveQueryPhase({
    isLoading: sceneQuery.isLoading,
    isError: sceneQuery.isError,
    hasData: scene !== undefined,
  });
  const saveDocument = useSaveDocument();
  const replaceBindings = useReplaceBindings();

  // 세션을 받지 않으면 자기 것을 쓴다. 훅은 조건 없이 불러야 하므로 받은 경우에도 하나를 만들어 둔다.
  const ownEditor = useTwinEditor();
  const editor = givenEditor ?? ownEditor;
  const {actions} = editor;
  const {nodes, selectedIds, transformMode, snap, dirty, bindings, bindingsDirty} =
    useTwinEditorState(editor, state => ({
      nodes: state.nodes,
      selectedIds: state.selectedIds,
      transformMode: state.transformMode,
      snap: state.snap,
      dirty: state.dirty,
      bindings: state.bindings,
      bindingsDirty: state.bindingsDirty,
    }));

  const captureRef = useRef<(() => string | null) | null>(null);
  const underlayInputRef = useRef<HTMLInputElement | null>(null);
  /** 평면도 이미지의 가로/세로 비. 폭만 받고 세로는 이 값으로 따라간다. */
  const underlayRatioRef = useRef(1);
  const [saveError, setSaveError] = useState<string | null>(null);
  /**
   * 저장이 충돌로 거절됐다(host 의 `saveConflict`) — 그사이에 다른 탭 · 사람이 저장했다. 지금 서버의 버전을 들고
   * "다시 불러오기(내 변경을 버린다) / 덮어쓰기(그 저장을 버린다)" 를 묻는다.
   */
  const [conflict, setConflict] = useState<{version: number} | null>(null);

  // host 가 올린 GLB(`models` 묶음). 씬 문서는 이름을 들고 있지 않으므로(라이브러리에서
  // 이름을 바꾸면 배치된 노드 전부가 함께 바뀌어야 한다) 목록을 곁에 둔다.
  const {data: models} = useModels();
  const updateModel = useUpdateModel();
  const deleteModel = useDeleteModel();
  const [importOpen, setImportOpen] = useState(false);
  const [floorplanOpen, setFloorplanOpen] = useState(false);
  // 바깥에서 받은 파일. 새 파일이면 맞는 가져오기 대화상자를 그 파일로 연다(렌더 중에 한 번).
  const [modelSeed, setModelSeed] = useState<File | null>(null);
  const [floorplanSeed, setFloorplanSeed] = useState<File | null>(null);
  const [takenFile, setTakenFile] = useState<File | null>(null);
  if (importFile !== takenFile) {
    setTakenFile(importFile);
    if (importFile && canAuthor) {
      if (/\.glb$/i.test(importFile.name) && features.models) {
        setModelSeed(importFile);
        setImportOpen(true);
      } else if (/\.dxf$/i.test(importFile.name)) {
        setFloorplanSeed(importFile);
        setFloorplanOpen(true);
      }
    }
  }

  // --- 벽 그리기 ---
  const [drawing, setDrawing] = useState(false);
  const [drawHeight, setDrawHeight] = useState(3);
  const [drawThickness, setDrawThickness] = useState(0.15);
  /** 커서가 지금 가리키는 바닥 점. 고스트 벽의 끝이다. */
  const [drawCursor, setDrawCursor] = useState<Vec3 | null>(null);
  /** 바닥에 깐 평면도 이미지. object URL 이라 세션이 끝나면 사라진다. */
  const [underlay, setUnderlay] = useState<{
    url: string;
    width: number;
    depth: number;
    opacity: number;
  } | null>(null);

  // 고른 영상을 그 자리에서 화면에 표시한다 — 어느 패널에 무엇을 걸었는지 보여야 한다.
  const screenMedia = useTwinScreenMedia(bindings);

  // 에셋 카탈로그 · 화면 그림 · 가져오기는 L2 훅이 host 를 잇고, 조각은 그 값을 props 로 받는다.
  const assetCatalog = useTwinAssetCatalog();
  const screenImageLibrary = useScreenImageLibrary();
  const screenImageImages = screenImageLibrary?.images;
  const screenImagePhase = screenImageLibrary?.phase;
  // host 에 화면 그림 묶음이 없으면 바인딩에 화면 이미지 종류가 없다.
  const screenImages = useMemo<BindingScreenImages | undefined>(
    () =>
      screenImagePhase === undefined
        ? undefined
        : {
            images: screenImageImages,
            phase: screenImagePhase,
            renderLibrary: renderScreenImageLibrary,
          },
    [screenImageImages, screenImagePhase]
  );

  // --- 오른쪽 사이드바: 오브젝트 행 아래에 속성·데이터 연결을 접었다 펼친다 ---
  // 저장은 손을 뗄 때 한 번 한다(`onWidthCommit`). 끄는 동안의 폭은 사이드바 훅이 든다.
  const [storedSidebarWidth, storeSidebarWidth] = usePersistentState(
    SIDEBAR_WIDTH_STORAGE_KEY,
    SIDEBAR_DEFAULT_WIDTH,
    SIDEBAR_WIDTH_STORAGE
  );
  const sidebar = useResizableSidebar({
    defaultWidth: storedSidebarWidth,
    onWidthCommit: storeSidebarWidth,
    min: SIDEBAR_MIN_WIDTH,
    max: SIDEBAR_MAX_WIDTH,
  });
  const [unfoldedIds, setUnfoldedIds] = useState<string[]>([]);
  // 펼친 행이 여는 서브탭. 행마다 두지 않는다 — 여러 오브젝트를 차례로 데이터에
  // 연결할 때 행을 바꿀 때마다 탭을 다시 고르게 된다.
  const [detailsTab, setDetailsTab] = useState<NodeDetailsTab>('properties');

  // 로드한 씬 id 를 들고 있다가, 다른 씬으로 바뀔 때만 문서를 밀어 넣는다.
  // 매 렌더에 넣으면 편집 중인 배치가 서버 응답으로 되돌아간다.
  const [loadedSceneId, setLoadedSceneId] = useState<string | null>(null);
  if (scene && scene.id !== loadedSceneId) {
    setLoadedSceneId(scene.id);
  }
  /** 받은 씬으로 편집 상태(노드 · 바인딩)를 모두 덮는다. */
  const loadFromServer = useCallback(
    (detail: TwinSceneDetail) => {
      actions.loadScene({
        nodes: parseTwinDocument(detail.document),
        bindings: detail.bindings.map(
          ({id: _id, ...binding}) => binding as TwinBindingInput
        ),
      });
    },
    [actions]
  );
  // 세션은 바깥 스토어(zustand)라 렌더 중에 고치면 구독한 화면이 렌더 도중 바뀐다(React 경고). 씬이 바뀐 직후 그리기
  // 전에 한 번 싣는다 — 저장 뒤 캐시가 갱신돼도 다시 싣지 않아 되돌리기 기록이 남는다.
  const sceneRef = useRef(scene);
  useLayoutEffect(() => {
    sceneRef.current = scene;
  });
  useLayoutEffect(() => {
    const current = sceneRef.current;
    if (current && current.id === loadedSceneId) {
      loadFromServer(current);
    }
  }, [loadedSceneId, loadFromServer]);

  // 선택이 노드 하나로 바뀌면 그 행만 펼친다. 캔버스에서 고른 설비의 속성이 곧바로
  // 보여야 한다 — 목록에서 그 행을 찾아 펼치게 하면, 배치하고 치수를 고치는 가장 흔한
  // 흐름에 단계가 하나 더 붙는다. 다중 선택은 펼침을 건드리지 않는다.
  const soleSelectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const [followedId, setFollowedId] = useState<string | null>(null);
  if (soleSelectedId !== followedId) {
    setFollowedId(soleSelectedId);
    if (soleSelectedId) {
      setUnfoldedIds([soleSelectedId]);
    }
  }

  // 목록 행은 memo 다 — 끄는 동안 바뀌지 않는 행이 다시 그려지지 않도록 처리기를
  // 고정해 둔다(노드는 스토어에서 그때그때 읽는다).
  const toggleUnfold = useCallback((id: string) => {
    setUnfoldedIds(current =>
      current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    );
  }, []);
  const toggleNodeVisible = useCallback(
    (id: string) => {
      const node = editor.store.getState().nodes.find(item => item.id === id);
      if (node) {
        editor.actions.setNodeVisible(id, !node.visible);
      }
    },
    [editor]
  );
  const toggleNodeLocked = useCallback(
    (id: string) => {
      const node = editor.store.getState().nodes.find(item => item.id === id);
      if (node) {
        editor.actions.setNodeLocked(id, !node.locked);
      }
    },
    [editor]
  );

  // 행 배지와 서브탭이 쓰는 노드별 데이터 연결 요약.
  const bindingSummary = useMemo(() => bindingSummaryOf(bindings), [bindings]);

  // 바뀜 상태를 host 에 알린다(떠나기 확인 등).
  const anyDirty = dirty || bindingsDirty;
  const onDirtyChangeRef = useRef(onDirtyChange);
  useLayoutEffect(() => {
    onDirtyChangeRef.current = onDirtyChange;
  });
  useEffect(() => {
    onDirtyChangeRef.current?.(anyDirty);
  }, [anyDirty]);

  /** 나가기 · 뷰어로 가기. 저장하지 않은 변경이 있으면 먼저 묻는다. */
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const leave = (go: () => void) => {
    if (anyDirty) {
      setLeaving(() => go);
      return;
    }
    go();
  };

  // 저장하지 않은 배치를 들고 탭을 닫는 것은 되돌릴 수 없다.
  useEffect(() => {
    if (!dirty && !bindingsDirty) {
      return;
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty, bindingsDirty]);

  const wallDrawing = useWallDrawing({
    height: drawHeight,
    thickness: drawThickness,
    snap,
    onWall: node => actions.addNodes([node]),
  });

  /** 그리기를 끝낸다 — 모드를 끄고 줄기와 고스트를 함께 지운다. */
  const stopDrawing = useCallback(() => {
    setDrawing(false);
    setDrawCursor(null);
    wallDrawing.cancel();
  }, [wallDrawing]);

  // 캔버스에서 고르든 씬 트리에서 고르든 Delete 로 지운다. Esc 는 그리는 중일
  // 때만 소비한다 — 아니면 다이얼로그가 함께 닫혀 한 번의 Esc 로 둘을 잃는다.
  useTwinEditorHotkeys(editor, canAuthor && hotkeys, {
    onEscape: () => {
      if (!drawing) {
        return false;
      }
      stopDrawing();
      return true;
    },
  });

  // 세션의 액션은 세션마다 한 번 만든 것이라 렌더가 거듭되어도 같다. 캔버스 · 목록에 그대로 넘긴다.
  const handleSelect = useCallback(
    (id: string | null, additive: boolean) => actions.selectNode(id, additive),
    [actions]
  );

  const handleTransformStart = useCallback(() => actions.beginTransform(), [actions]);

  const handleTransformChange = useCallback(
    (id: string, transform: NodeTransform) => actions.setNodeTransform(id, transform),
    [actions]
  );

  const handleTransformEnd = useCallback(
    (id: string, transform: NodeTransform) => actions.commitTransform(id, transform),
    [actions]
  );

  const handleCaptureReady = useCallback((capture: (() => string | null) | null) => {
    captureRef.current = capture;
  }, []);

  // View. 활성 카메라는 스토어 밖(페이지 상태)이다 — 언두 히스토리와 얽히지 않는다.
  const [requestedCameraId, setActiveCameraId] = useState<string | null>(null);
  // 활성 카메라를 지우면(또는 언두로 사라지면) 그 시점도 놓는다 — 파생값이라 효과 없이 즉시 null 이다.
  const activeCameraId =
    requestedCameraId && nodes.some(node => node.id === requestedCameraId)
      ? requestedCameraId
      : null;
  const viewApiRef = useRef<TwinViewApi | null>(null);
  const handleViewReady = useCallback((api: TwinViewApi | null) => {
    viewApiRef.current = api;
  }, []);
  const handlePreset = useCallback((view: PresetAxis, opposite: boolean) => {
    viewApiRef.current?.preset(view, opposite);
  }, []);
  const handleFit = useCallback(
    (selection: boolean) => {
      const ids = selection ? editor.store.getState().selectedIds : undefined;
      viewApiRef.current?.fit(ids);
    },
    [editor]
  );

  // 현재 시점을 선택한 카메라에 맞추기(Blender Ctrl+Alt+Numpad 0). 변형은 드래그와 같은
  // begin/commit 한 스텝이고, fov 는 파라미터라 한 스텝 더 든다.
  const alignCameraToView = useCallback(() => {
    const api = viewApiRef.current;
    const state = editor.store.getState();
    const anchorId = state.selectedIds[state.selectedIds.length - 1];
    const node = state.nodes.find(item => item.id === anchorId);
    if (!api || !node || !isSceneCameraNode(node) || node.locked) {
      return;
    }
    const view = api.currentView();
    editor.actions.beginTransform();
    editor.actions.commitTransform(
      node.id,
      nodeTransformFromCamera(view.position, view.quaternion, node)
    );
    editor.actions.setNodeParams(node.id, {fov: Math.round(view.fov)});
  }, [editor]);
  const canAlignCamera =
    canAuthor &&
    selectedIds.length > 0 &&
    (() => {
      const node = nodes.find(item => item.id === selectedIds[selectedIds.length - 1]);
      return Boolean(node && isSceneCameraNode(node) && !node.locked);
    })();
  useTwinViewHotkeys(hotkeys, {
    preset: handlePreset,
    fit: () => handleFit(false),
    nextCamera: () => setActiveCameraId(current => nextCameraId(nodes, current)),
    exitCamera: () => setActiveCameraId(null),
    alignCameraToView: canAlignCamera ? alignCameraToView : undefined,
  });

  // 이미 선 환경(하늘·지면·원경)은 카탈로그에서 막는다 — 둘째 하늘은 조용히
  // 무시되므로, 놓을 수 있는 것처럼 보이지 않는 편이 정직하다.
  const placedEnvironment = useMemo(() => placedEnvironmentBuilderIds(nodes), [nodes]);

  /** 모델을 씬에 놓는다. 단위 배율 · 바닥 높이는 `modelNodePlacement` 가 정한다. */
  const placeModel = useCallback(
    (model: TwinModel, scale = 1) => {
      const {source, overrides} = modelNodePlacement(model, scale);
      actions.addNode(source, overrides);
    },
    [actions]
  );

  /** 가져오기 대화상자를 열고 닫는다. 닫으면 바깥에서 받은 파일도 놓는다(다시 열면 고르기부터다). */
  const setModelImportOpen = (open: boolean) => {
    setImportOpen(open);
    if (!open) {
      setModelSeed(null);
    }
  };
  const setFloorplanImportOpen = (open: boolean) => {
    setFloorplanOpen(open);
    if (!open) {
      setFloorplanSeed(null);
    }
  };
  const modelImport = useModelImport({
    open: importOpen,
    file: modelSeed,
    // 가져온 직후 바로 놓는다. 라이브러리를 다시 찾아 누르게 하면 "가져왔는데 아무 일도 안 일어났다" 로 읽힌다.
    onImported: (model, scale) => {
      placeModel(model, scale);
      setModelImportOpen(false);
    },
  });
  const floorplanImport = useFloorplanImport({
    open: floorplanOpen,
    file: floorplanSeed,
    // 한 번에 넣어야 되돌리기 한 칸으로 임포트 전체가 사라진다.
    onImport: imported => {
      actions.addNodes(imported);
      setFloorplanImportOpen(false);
    },
  });

  /** 서버가 "씬이 쓰고 있다"고 거절한 결과. 라이브러리가 개수를 들고 다시 묻는다. */
  const [blockedDelete, setBlockedDelete] = useState<{
    model: TwinModel;
    count: number;
  } | null>(null);

  /**
   * 모델을 지운다. 씬에 놓여 있으면 host 가 씬 수와 함께 거절하고(`models.modelInUse`), 라이브러리가 그 수를 들고
   * 다시 묻는다(그다음은 `force`). 세고 나서 지우는 사이에 남이 배치할 수 있어 거절이 최종 판정이다.
   */
  const removeModel = useCallback(
    async (model: TwinModel, force: boolean) => {
      try {
        await deleteModel.mutateAsync({modelId: model.id, force});
      } catch (error) {
        const inUse = force ? null : modelInUse?.(error);
        if (inUse) {
          setBlockedDelete({model, count: inUse.scenes});
          return;
        }
        setSaveError(errorText(error));
      }
    },
    [deleteModel, errorText, modelInUse]
  );

  const placeAsset = useCallback(
    (asset: TwinAsset) => {
      const source = assetNodeSource(asset);
      // 파라메트릭 에셋의 `name` 은 빌더의 문구 키다(카탈로그가 언어마다 따로 두지 않는다). 노드에는 지금 언어의
      // 이름을 적는다.
      const name = asset.is_parametric
        ? t(`parametric.${asset.name}` as never)
        : asset.name;
      actions.addNode(source, {name});
    },
    [actions, t]
  );

  /**
   * 저장. 문서는 읽은 버전(`expectedVersion`)을 들고 가고, 그사이에 남이 저장했으면 거절된다 — 그때는
   * 충돌 안내를 띄운다. `overVersion` 은 "덮어쓰기" 가 지금 서버 버전을 기대값으로 다시 보내는 것이다.
   */
  const handleSave = async (overVersion?: number) => {
    if (!scene) {
      return;
    }
    setSaveError(null);
    setConflict(null);
    // 처리기 안이라 렌더 때의 값이 아니라 세션의 지금 값을 읽는다.
    const editing = editor.store.getState();
    // host 가 바인딩을 통째로 거절할 것이면 문서만 저장되고 연결이 빠지지 않게 먼저 막는다.
    if (!bindingsReadyToSave(editing.nodes, editing.bindings)) {
      setSaveError(t('editor.bindingsIncomplete'));
      return;
    }
    try {
      try {
        await saveDocument.mutateAsync({
          sceneId,
          expectedVersion: overVersion ?? scene.version,
          document: serializeTwinDocument(editing.nodes),
        });
      } catch (error) {
        const conflicted = saveConflict(error);
        if (conflicted) {
          setConflict(conflicted);
          return;
        }
        throw error;
      }

      // 썸네일 실패가 저장을 막지 않는다. 배치는 사용자가 방금 한 일이고, 미리보기 이미지는 다음 저장에 다시
      // 찍히면 충분하다. 문서 뒤에 올린다 — 문서가 거절되면 그림만 바뀐 씬이 남지 않게.
      // 썸네일 묶음이 없는 host 는 찍지 않는다.
      const dataUrl = saveThumbnail ? captureRef.current?.() : null;
      if (saveThumbnail && dataUrl) {
        await saveThumbnail(sceneId, dataUrl).catch(() => null);
      }

      // 씬에 더 이상 없는 노드의 바인딩은 여기서 떨군다(저장이 그 정리를 겸하는 유일한 지점이다).
      const live = liveBindings(editing.nodes, editing.bindings);
      if (editing.bindingsDirty || live.length !== editing.bindings.length) {
        await replaceBindings.mutateAsync({sceneId, bindings: live});
        actions.markSaved({bindings: live});
      } else {
        actions.markSaved();
      }
    } catch (error) {
      setSaveError(errorText(error));
    }
  };

  /** 충돌 뒤 "다시 불러오기" — 내 변경을 버리고 서버의 지금 씬으로 바꾼다. */
  const reloadAfterConflict = async () => {
    setConflict(null);
    const {data} = await sceneQuery.refetch();
    if (data) {
      loadFromServer(data);
    }
  };

  /** 펼친 오브젝트 행의 본문. 편집은 고른 노드가 아니라 그 행의 노드에 건다. */
  const renderNodeDetails = useCallback(
    (node: TwinNode) => {
      const summary = bindingSummary.get(node.id);
      return (
        <NodeDetails
          tab={detailsTab}
          onTabChange={setDetailsTab}
          bindingCount={summary?.count ?? 0}
          bindingIncomplete={summary?.incomplete ?? false}
          properties={
            <NodeInspector
              node={node}
              models={models}
              onRename={name => actions.renameNode(node.id, name)}
              onTransform={patch => {
                actions.commitTransform(node.id, {
                  position: (patch.position ?? node.position) as Vec3,
                  rotation: (patch.rotation ?? node.rotation) as Vec3,
                  scale: (patch.scale ?? node.scale) as Vec3,
                });
              }}
              onParams={params => actions.setNodeParams(node.id, params)}
              onDelete={
                canAuthor
                  ? () => {
                      // 그 행의 노드만 지운다. 선택은 이력 밖이라 되돌리기 한 칸에
                      // 삭제만 남는다.
                      actions.selectNode(node.id);
                      actions.removeSelected();
                    }
                  : undefined
              }
            />
          }
          bindings={
            <BindingPanel
              nodeId={node.id}
              nodeName={node.name}
              bindings={bindings}
              readOnly={!canAuthor}
              hasScreen={nodeHasScreen(node)}
              screenImages={screenImages}
              onChange={actions.setBindings}
            />
          }
        />
      );
    },
    [actions, bindingSummary, bindings, canAuthor, detailsTab, models, screenImages]
  );

  const frame = cn('flex h-full min-h-0 flex-col bg-background', className);

  if (scenePhase === 'loading') {
    return (
      <div className={frame}>
        <SceneHeader start={headerStart} end={headerEnd} />
        {/* 편집기의 틀만 골격으로 — 에셋 목록 · 캔버스 · 오브젝트 목록 자리. 씬이 오면
            같은 자리에 실제 편집기가 들어간다. */}
        <div className="relative min-h-0 flex-1">
          <BusyRegion label={t('common.loading')} className="absolute inset-0 flex">
            <div className="hidden w-64 shrink-0 border-r p-3 lg:block">
              <LinesSkeleton lines={8} lineClassName="h-4" className="space-y-3" />
            </div>
            <div
              data-testid="twin-editor-skeleton"
              className="skeleton-shimmer-faint min-w-0 flex-1"
            />
            <div
              style={{width: sidebar.width}}
              className="hidden shrink-0 border-l bg-sidebar p-3 xl:block"
            >
              <LinesSkeleton lines={6} lineClassName="h-4" className="space-y-3" />
            </div>
          </BusyRegion>
        </div>
      </div>
    );
  }

  if (scenePhase === 'failed') {
    return (
      <div className={frame}>
        <SceneHeader start={headerStart} title="" end={headerEnd} />
        <div className="p-6">
          <LoadErrorPanel onRetry={() => void sceneQuery.refetch()} />
        </div>
      </div>
    );
  }

  if (!scene) {
    // 조회는 끝났는데 씬이 없다 — 지워졌거나 볼 수 없다.
    return (
      <div className={frame}>
        <SceneHeader start={headerStart} title="" end={headerEnd} />
        <div className="p-10 text-center text-sm text-muted-foreground">
          {t('editor.notFound')}
        </div>
      </div>
    );
  }

  return (
    // 받은 영역을 채운다. 부모가 높이를 준다.
    <div className={frame}>
      <SceneHeader
        start={headerStart}
        title={scene.name}
        end={headerEnd}
        actions={
          <div className="flex items-center gap-2">
            {anyDirty && (
              <span className="text-xs text-muted-foreground">
                {t('editor.unsaved')}
              </span>
            )}
            {onOpenViewer && (
              <Button variant="outline" onClick={() => leave(onOpenViewer)}>
                <Eye className="mr-2 h-4 w-4" />
                {t('editor.openViewer')}
              </Button>
            )}
            {onExit && (
              <Button variant="outline" onClick={() => leave(onExit)}>
                <LogOut className="mr-2 h-4 w-4" />
                {t('editor.exit')}
              </Button>
            )}
            {canAuthor && (
              <Button
                onClick={() => void handleSave()}
                disabled={saveDocument.isPending}
              >
                {saveDocument.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                {t('common.save')}
              </Button>
            )}
          </div>
        }
      />

      {saveError && (
        <p className="border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {saveError}
        </p>
      )}

      {conflict && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400"
        >
          <span className="min-w-0 flex-1">{t('editor.conflict')}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void reloadAfterConflict()}
          >
            {t('editor.conflictReload')}
          </Button>
          <Button size="sm" onClick={() => void handleSave(conflict.version)}>
            {t('editor.conflictOverwrite')}
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <AssetBrowser
          {...assetCatalog}
          className="hidden w-64 shrink-0 border-r lg:block"
          onPlace={canAuthor ? placeAsset : undefined}
          placedBuilderIds={placedEnvironment}
          // 모델 묶음이 없는 host 는 올린 GLB 가 없다 — 목록을 넘기지 않아 탭이 없다. 받는 중이면 빈 목록이다.
          models={features.models ? (models ?? []) : undefined}
          canAuthor={canAuthor}
          onPlaceModel={model => placeModel(model)}
          onImportModel={() => setImportOpen(true)}
          onRenameModel={(model, name) => updateModel.mutate({modelId: model.id, name})}
          onDeleteModel={(model, force) => void removeModel(model, force)}
          blockedDelete={blockedDelete}
          onDismissBlockedDelete={() => setBlockedDelete(null)}
        />

        <div className="relative min-w-0 flex-1">
          <TwinCanvas
            className={cn('h-full w-full', drawing && 'cursor-crosshair')}
            nodes={nodes}
            assetModelUrl={assetModelUrl}
            modelContentUrl={modelContentUrl}
            drawMode={drawing}
            onDrawPick={(point, modifiers) => {
              wallDrawing.pick(point, modifiers);
              setDrawCursor(point);
            }}
            drawPreview={
              drawing && wallDrawing.last && drawCursor
                ? {
                    from: wallDrawing.last,
                    to: drawCursor,
                    thickness: drawThickness,
                  }
                : null
            }
            underlay={underlay}
            selectedIds={selectedIds}
            transformMode={transformMode}
            snap={snap}
            readOnly={!canAuthor}
            onSelect={handleSelect}
            onTransformStart={handleTransformStart}
            onTransformChange={handleTransformChange}
            onTransformEnd={handleTransformEnd}
            onCaptureReady={handleCaptureReady}
            screenMedia={screenMedia}
            activeCameraId={activeCameraId}
            onActiveCameraChange={setActiveCameraId}
            showCameraHelpers
            onViewReady={handleViewReady}
          />

          <TwinViewMenu
            className="absolute right-3 top-3"
            nodes={nodes}
            activeCameraId={activeCameraId}
            onActiveCameraChange={setActiveCameraId}
            onPreset={handlePreset}
            onFit={handleFit}
            hasSelection={selectedIds.length > 0}
            onAlignCameraToView={canAuthor ? alignCameraToView : undefined}
            alignCameraDisabled={!canAlignCamera}
          />

          {/* 도구 막대 둘이 한 Provider 를 쓴다. Provider 는 DOM 을 만들지 않아
              절대 배치가 그대로 유지된다. */}
          <TooltipProvider delayDuration={300}>
            {canAuthor && (
              <div className="absolute left-3 top-3 flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-sm backdrop-blur">
                {TRANSFORM_MODES.map(({mode, icon, labelKey}) => (
                  <ToolButton
                    key={mode}
                    label={t(labelKey as never)}
                    icon={icon}
                    side="bottom"
                    pressed={transformMode === mode}
                    onClick={() => actions.setTransformMode(mode)}
                  />
                ))}
                <span className="mx-1 h-5 w-px bg-border" />
                <ToolButton
                  label={t('editor.snap')}
                  icon={Magnet}
                  side="bottom"
                  pressed={snap}
                  onClick={() => actions.toggleSnap()}
                />
                <span className="mx-1 h-5 w-px bg-border" />
                <ToolButton
                  label={t('editor.undo')}
                  icon={Undo2}
                  side="bottom"
                  onClick={() => editor.history.undo()}
                />
                <ToolButton
                  label={t('editor.redo')}
                  icon={Redo2}
                  side="bottom"
                  onClick={() => editor.history.redo()}
                />
              </div>
            )}

            {canAuthor && selectedIds.length > 0 && (
              <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-sm backdrop-blur">
                <ToolButton
                  label={t('editor.duplicate')}
                  icon={Copy}
                  onClick={() => actions.duplicateSelected()}
                />
                <ToolButton
                  label={t('editor.dropToFloor')}
                  icon={ArrowDownToLine}
                  onClick={() => actions.dropSelectedToFloor()}
                />
                <ToolButton
                  label={t('editor.alignX')}
                  icon={AlignVerticalJustifyCenter}
                  onClick={() => actions.alignSelected(0)}
                />
                <ToolButton
                  label={t('editor.alignZ')}
                  icon={AlignHorizontalJustifyCenter}
                  onClick={() => actions.alignSelected(2)}
                />
                <ToolButton
                  label={t('editor.delete')}
                  icon={Trash2}
                  className="text-destructive"
                  onClick={() => actions.removeSelected()}
                />
                <span className="mx-1 h-5 w-px bg-border" />
                {/* 도면 가져오기는 에셋 브라우저(< lg 에서 숨는다)가 아니라
                    툴바에 둔다 — 도면 한 장이 씬 전체를 세우는 일이라, 배치
                    도구와 같은 자리에 있는 편이 찾기 쉽다. */}
                <ToolButton
                  label={t('editor.importDxf')}
                  icon={Ruler}
                  onClick={() => setFloorplanOpen(true)}
                />
                <ToolButton
                  label={t('editor.drawWall')}
                  icon={PenLine}
                  pressed={drawing}
                  onClick={() => (drawing ? stopDrawing() : setDrawing(true))}
                />
                <ToolButton
                  label={t('editor.underlay')}
                  icon={ImageIcon}
                  pressed={underlay !== null}
                  onClick={() => {
                    if (underlay) {
                      URL.revokeObjectURL(underlay.url);
                      setUnderlay(null);
                      return;
                    }
                    underlayInputRef.current?.click();
                  }}
                />
              </div>
            )}

            {/* 그리는 중에만 나오는 설정. 항상 두면 툴바가 늘 붐빈다. */}
            {canAuthor && drawing && (
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg border bg-background/95 px-3 py-1.5 text-xs shadow-sm backdrop-blur">
                <label className="flex items-center gap-1.5">
                  {t('editor.wallHeight')}
                  <NumberInput
                    spinnerSize="sm"
                    className="w-20"
                    step={0.1}
                    value={drawHeight}
                    aria-label={t('editor.wallHeight')}
                    onChange={event => {
                      const next = Number(event.target.value);
                      if (Number.isFinite(next) && next > 0) {
                        setDrawHeight(next);
                      }
                    }}
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  {t('editor.wallThickness')}
                  <NumberInput
                    spinnerSize="sm"
                    className="w-20"
                    step={0.01}
                    value={drawThickness}
                    aria-label={t('editor.wallThickness')}
                    onChange={event => {
                      const next = Number(event.target.value);
                      if (Number.isFinite(next) && next > 0) {
                        setDrawThickness(next);
                      }
                    }}
                  />
                </label>
                {underlay && (
                  <label className="flex items-center gap-1.5">
                    {t('editor.underlayWidth')}
                    <NumberInput
                      spinnerSize="sm"
                      className="w-20"
                      step={0.5}
                      value={underlay.width}
                      aria-label={t('editor.underlayWidth')}
                      onChange={event => {
                        const next = Number(event.target.value);
                        if (Number.isFinite(next) && next > 0) {
                          // 폭만 받고 세로는 비율로 따라간다 — 두 칸을 따로
                          // 맞추게 하면 평면도가 늘어난 채로 남는다.
                          setUnderlay({
                            ...underlay,
                            width: next,
                            depth: next / underlayRatioRef.current,
                          });
                        }
                      }}
                    />
                  </label>
                )}
              </div>
            )}
          </TooltipProvider>
        </div>

        {/* 라벨링 에디터와 같은 틀 — 끌어서 폭을 바꾸는 구분선 + 오브젝트 목록 하나.
            속성·데이터 연결은 따로 쌓지 않고 각 행 아래에 펼친다. */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t('editor.resizeSidebar')}
          className="hidden w-1 shrink-0 cursor-col-resize bg-border transition-colors hover:bg-primary/40 xl:block"
          onPointerDown={event => {
            event.preventDefault();
            sidebar.startResize(event.clientX);
          }}
        />
        <aside
          style={{width: sidebar.width}}
          className="hidden shrink-0 flex-col bg-sidebar xl:flex"
        >
          <SceneTree
            className="min-h-0 flex-1"
            nodes={nodes}
            selectedIds={selectedIds}
            unfoldedIds={unfoldedIds}
            bindingSummary={bindingSummary}
            onSelect={handleSelect}
            onToggleUnfold={toggleUnfold}
            onToggleVisible={toggleNodeVisible}
            onToggleLocked={toggleNodeLocked}
            renderDetails={renderNodeDetails}
          />
        </aside>
      </div>

      {/* 평면도 이미지 선택. 툴바 버튼이 대신 눌러 준다. */}
      <input
        ref={underlayInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) {
            return;
          }
          const url = URL.createObjectURL(file);
          const image = new Image();
          image.onload = () => {
            underlayRatioRef.current = image.width / Math.max(1, image.height);
            setUnderlay({
              url,
              width: 20,
              depth: 20 / underlayRatioRef.current,
              opacity: 0.6,
            });
          };
          image.onerror = () => URL.revokeObjectURL(url);
          image.src = url;
        }}
      />

      <FloorplanImportDialog
        {...floorplanImport}
        open={floorplanOpen}
        onOpenChange={setFloorplanImportOpen}
      />

      {features.models && (
        <ModelImportDialog
          {...modelImport}
          open={importOpen}
          onOpenChange={setModelImportOpen}
        />
      )}

      <AlertDialog
        open={leaving !== null}
        onOpenChange={open => {
          if (!open) {
            setLeaving(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('editor.leaveTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('editor.leaveDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const go = leaving;
                setLeaving(null);
                go?.();
              }}
            >
              {t('editor.leaveConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
