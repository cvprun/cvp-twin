/**
 * 데모의 모델 id: 파일 내용의 SHA-256 앞 16 바이트(16진 32 글자). 같은 GLB 는 같은 id 라, 내보낸 씬을 다시 연 뒤
 * 같은 파일을 놓으면 자리 표시였던 노드가 채워진다(docs/guides/document-format.md 의 "내보내기 파일").
 */
export async function modelIdOf(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest).subarray(0, 16)]
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}
