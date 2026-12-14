import {useTwinEditorState, type TwinEditor} from '@/editor/hooks/useTwinEditor';

/** 세션에 저장하지 않은 변경(배치 또는 데이터 연결)이 있는가. 둘 중 하나만 바뀌어도 참이다. */
export function useTwinEditorDirty(editor: TwinEditor): boolean {
  return useTwinEditorState(editor, state => state.dirty || state.bindingsDirty);
}
