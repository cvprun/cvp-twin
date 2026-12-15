import {z} from 'zod';

/** 앞뒤 공백을 지운 뒤 비어 있지 않은 이름. app 의 assert_not_blank 와 같은 뜻이다. */
export function nameSchema(max: number) {
  return z.string().trim().min(1).max(max);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const uuidSchema = z.string().regex(UUID_RE);
