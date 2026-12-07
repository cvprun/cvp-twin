import {DxfParseError} from '@/lib/dxf/types';

/**
 * DXF 는 두 줄이 한 쌍이다 — 홀수 줄이 그룹 코드(정수), 짝수 줄이 값.
 * 그래서 파싱의 첫 단계는 그 쌍을 만드는 일뿐이고, 의미는 다음 단계가 붙인다.
 */
export interface DxfToken {
  code: number;
  value: string;
}

/** 바이너리 DXF 의 서명. 우리는 ASCII 만 읽는다. */
const BINARY_SENTINEL = 'AutoCAD Binary DXF';

export function tokenize(text: string): DxfToken[] {
  if (text.startsWith(BINARY_SENTINEL)) {
    // 바이너리는 형식이 완전히 달라 같은 파서로 읽을 수 없다. 조용히 빈 결과를
    // 주면 "벽이 하나도 안 나온다" 로 보이므로, 이유를 들고 실패한다.
    throw new DxfParseError('binary');
  }

  // 줄 끝은 CRLF·LF 가 섞여 온다(도면은 여러 세대의 도구를 거친다).
  const lines = text.split(/\r\n|\r|\n/);
  // 마지막 줄이 개행으로 끝나 빈 문자열이 남는 것은 정상이다.
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
    lines.pop();
  }
  if (lines.length === 0) {
    throw new DxfParseError('empty');
  }
  if (lines.length % 2 !== 0) {
    throw new DxfParseError('malformed');
  }

  const tokens: DxfToken[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    const code = Number(lines[i].trim());
    if (!Number.isInteger(code)) {
      throw new DxfParseError('malformed');
    }
    // 값은 trim 하지 않고 양끝 공백만 떨군다 — 레이어 이름에 의미 있는 공백이
    // 들어가는 일은 없지만, 앞뒤 들여쓰기는 형식의 일부다.
    tokens.push({code, value: lines[i + 1].trim()});
  }
  return tokens;
}
