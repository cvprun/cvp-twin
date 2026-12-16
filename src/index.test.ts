import {describe, expect, it} from 'vitest';

/** 진입점 넷의 내보내기. 이름 전체를 보므로 모듈 객체로 읽는다. */
async function entries() {
  const [core, editor, viewer, root] = await Promise.all([
    import('@/core'),
    import('@/editor'),
    import('@/viewer'),
    import('@/index'),
  ]);
  return {core, editor, viewer, root: root as Record<string, unknown>};
}

describe('진입점', () => {
  it('루트가 core · editor · viewer 의 것을 모두 같은 값으로 다시 낸다', async () => {
    const {core, editor, viewer, root} = await entries();
    for (const entry of [core, editor, viewer]) {
      for (const [name, value] of Object.entries(entry)) {
        expect(root[name], name).toBe(value);
      }
    }
  });

  it('core · editor · viewer 는 이름이 겹치지 않는다', async () => {
    const {core, editor, viewer} = await entries();
    expect(Object.keys(editor).filter(name => name in viewer || name in core)).toEqual(
      []
    );
    expect(Object.keys(viewer).filter(name => name in core)).toEqual([]);
  });

  it('모듈 하나의 편집 스토어(useTwinEditorStore)를 내지 않는다', async () => {
    const {editor, root} = await entries();
    expect('useTwinEditorStore' in root).toBe(false);
    expect('useTwinEditorStore' in editor).toBe(false);
  });

  it('화면 · 세션 · 캔버스 · host 를 낸다', async () => {
    const {editor, viewer, root} = await entries();
    expect(editor.TwinSceneEditor).toBeTypeOf('function');
    expect(editor.useTwinEditor).toBeTypeOf('function');
    expect(viewer.TwinViewer).toBeTypeOf('function');
    expect(root.TwinCanvas).toBeTypeOf('function');
    expect(root.TwinHostProvider).toBeTypeOf('function');
    expect(root.useControllableState).toBeTypeOf('function');
  });

  it('화면 훅과 본문을 낸다(틀만 자기 것으로 그리는 화면이 조립을 베끼지 않는다)', async () => {
    const {editor, viewer} = await entries();
    expect(viewer.useTwinViewerScreen).toBeTypeOf('function');
    expect(viewer.TwinViewerBody).toBeTypeOf('function');
    expect(editor.useTwinSceneEditorScreen).toBeTypeOf('function');
    expect(editor.TwinSceneEditorBody).toBeTypeOf('function');
  });

  it('조립 도우미를 낸다(직접 짠 화면이 다 짠 화면과 같은 기본 동작을 쓴다)', async () => {
    const {editor, viewer, root} = await entries();
    expect(viewer.useViewerVrSettings).toBeTypeOf('function');
    expect(editor.useEditorSidebarWidth).toBeTypeOf('function');
    expect(editor.ManagedScreenImageLibrary).toBeTypeOf('function');
    // 저장소를 직접 다루는 낮은 함수는 내지 않는다. 훅이 그 일을 한다.
    for (const name of [
      'loadTwinVrSettings',
      'saveTwinVrSettings',
      'usePersistentState',
    ]) {
      expect(name in root, name).toBe(false);
    }
  });

  it('카탈로그 썸네일 세션은 루트에서만 낸다', async () => {
    const {core, editor, viewer, root} = await entries();
    expect(root.createThumbnailSession).toBeTypeOf('function');
    for (const entry of [core, editor, viewer]) {
      expect('createThumbnailSession' in entry).toBe(false);
    }
  });
});
