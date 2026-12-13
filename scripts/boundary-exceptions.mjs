/**
 * 층 규칙(docs/plans/controlled-components-roadmap.md §4.2)을 아직 어기는 파일. `eslint.config.js` 는 이 파일을
 * 층 블록의 `ignores` 로 빼고, `src/boundary.test.ts` 는 층 검사에서 빼면서 목록의 파일이 아직 있고 아직
 * 어기는지 본다(고친 파일이 목록에 남으면 실패한다). 경로는 저장소 루트 기준이다.
 *
 * Phase 마다 목록을 줄이고 Phase 11 에서 비운다(D13). 새 위반을 여기에 더하지 않는다.
 *
 * @type {readonly {path: string; reason: string}[]}
 */
export const BOUNDARY_EXCEPTIONS = [
  {
    path: 'src/editor/components/AssetBrowser.tsx',
    reason:
      'host 의 에셋 목록 · 기능 · 썸네일 주소를 부른다. Phase 6 에서 useTwinAssetCatalog 로 뺀다',
  },
  {
    path: 'src/editor/components/BindingPanel.tsx',
    reason: 'host 의 기능 묶음을 부른다. Phase 6 에서 screenImages prop 으로 바꾼다',
  },
  {
    path: 'src/editor/components/BindingTargets.tsx',
    reason:
      'host 의 기능 묶음 · 화면 그림 목록을 부른다. Phase 6 에서 screenImages prop 으로 바꾼다',
  },
  {
    path: 'src/editor/components/ScreenImageLibrary.tsx',
    reason:
      'host 의 화면 그림 목록 · 올리기 · 지우기를 부른다. Phase 6 에서 useScreenImageLibrary 로 뺀다',
  },
  {
    path: 'src/editor/components/ModelImportDialog.tsx',
    reason: 'host 의 모델 가져오기를 부른다. Phase 6 에서 useModelImport 로 뺀다',
  },
];
