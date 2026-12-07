/**
 * 씬 파일 읽기(꼴은 같은 폴더의 export 모듈). zod 로 검사하고 문서는 `parseTwinDocument` 로 다시 고른다(모르는 필드를 버리고
 * 빠진 값을 채운다).
 */
import {z} from 'zod';

import {
  parseTwinDocument,
  serializeTwinDocument,
  TWIN_SCENE_DESCRIPTION_MAX,
  TWIN_SCENE_NAME_MAX,
  TWIN_VALUE_TEXT_MAX,
  twinBindingsReplaceSchema,
  twinChannelKeySchema,
  twinDocumentSchema,
  twinScenarioSpecSchema,
} from '@cvprun/twin/core';

import {TWIN_FILE_FORMAT, TWIN_FILE_VERSION, type TwinFile} from '~/intake/export';

/** 읽지 못한 까닭: JSON 이 아니다 · 이 형식이 아니다 · 모르는 버전이다 · 내용이 틀렸다. */
export type TwinFileProblem = 'json' | 'format' | 'version' | 'invalid';

export class TwinFileError extends Error {
  constructor(readonly problem: TwinFileProblem) {
    super(`twin file: ${problem}`);
  }
}

const name = z.string().trim().min(1).max(TWIN_SCENE_NAME_MAX);

const fileSchema = z.object({
  format: z.literal(TWIN_FILE_FORMAT),
  version: z.literal(TWIN_FILE_VERSION),
  name,
  document: twinDocumentSchema,
  bindings: twinBindingsReplaceSchema.shape.bindings,
  channels: z.record(
    twinChannelKeySchema,
    z.union([z.number(), z.boolean(), z.string().max(TWIN_VALUE_TEXT_MAX)])
  ),
  scenarios: z.array(
    z.object({
      name,
      description: z.string().max(TWIN_SCENE_DESCRIPTION_MAX).optional().default(''),
      spec: twinScenarioSpecSchema,
    })
  ),
});

/** 글을 씬 파일로 읽는다. 읽지 못하면 `TwinFileError` 를 던진다. */
export function parseTwinFile(text: string): TwinFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new TwinFileError('json');
  }
  if (
    !data ||
    typeof data !== 'object' ||
    (data as {format?: unknown}).format !== TWIN_FILE_FORMAT
  ) {
    throw new TwinFileError('format');
  }
  if ((data as {version?: unknown}).version !== TWIN_FILE_VERSION) {
    throw new TwinFileError('version');
  }
  const parsed = fileSchema.safeParse(data);
  if (!parsed.success) {
    throw new TwinFileError('invalid');
  }
  return {
    ...parsed.data,
    document: serializeTwinDocument(parseTwinDocument(parsed.data.document)),
  };
}
