import type {Ref} from 'react';

export interface UnderlayFileInputProps {
  /** 도구 막대의 단추가 이 입력을 대신 누른다(`ref.current.click()`). */
  ref?: Ref<HTMLInputElement>;
  /** 고른 그림. 같은 파일을 다시 골라도 알리도록 고른 뒤 입력을 비운다. */
  onFile: (file: File) => void;
}

/** 평면도 이미지를 고르는 숨은 파일 입력. 툴바 버튼이 대신 눌러 준다. */
export default function UnderlayFileInput({ref, onFile}: UnderlayFileInputProps) {
  return (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      className="hidden"
      onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) {
          return;
        }
        onFile(file);
      }}
    />
  );
}
