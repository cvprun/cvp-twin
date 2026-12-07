import {z} from 'zod';

/** 앞뒤 공백을 지운 뒤 비어 있지 않은 이름. app 의 assert_not_blank 와 같은 뜻이다. */
export function nameSchema(max: number) {
  return z.string().trim().min(1).max(max);
}

/** `#RRGGBB` 또는 `#RRGGBBAA`. app 의 assert_hex_color 와 같다. */
export const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const uuidSchema = z.string().regex(UUID_RE);

/**
 * 슬러그 입력. 소문자로 바꾸고 빈 문자열은 null(슬러그 없음)로 본다. 형식 · 예약어 · 중복은 Worker 가
 * `slugProblem` 과 UNIQUE 인덱스로 따로 판정해 오류 코드를 나눈다.
 */
export const slugInputSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(63)
  .transform(value => (value === '' ? null : value))
  .nullable();

/** 쿼리의 정수. 비었으면 기본값이다. */
export function intQuery(min: number, max: number, fallback: number) {
  return z
    .string()
    .optional()
    .transform(value =>
      value === undefined || value === '' ? fallback : Number(value)
    )
    .pipe(z.number().int().min(min).max(max));
}

/** 쿼리의 쉼표 목록. 빈 값은 빈 배열이다. */
export const csvQuery = z
  .string()
  .optional()
  .transform(value =>
    value
      ? value
          .split(',')
          .map(part => part.trim())
          .filter(Boolean)
      : []
  );
