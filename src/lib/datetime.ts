/** 시각으로 읽을 수 있는 값(host 의 `TwinDateTimeFormat` 이 받는 것과 같다). */
export type DateTimeValue = Date | string | number;

/**
 * `<time dateTime>` 속성용 ISO 문자열. 읽을 수 없으면 빈 문자열이다. host 의 `useFormatDateTime().toISOString` 을
 * 받지 않은 조각이 쓰는 기본값이다(데모 host · 가짜 host 와 같은 결과).
 */
export function isoDateTime(value: DateTimeValue | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}
