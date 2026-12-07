/**
 * 디지털 트윈 입력 검사. Worker 의 경로가 요청 본문을 이것으로 좁히고, 바인딩 종류별 target 의 모양은 여기가 단일
 * 원천이다(app.cvp.run 의 SQL `assert_twin_binding_target` 을 대신한다). 화면도 같은 스키마로 미리 거른다.
 */
import {z} from 'zod';

import {
  TWIN_SCENE_PAGE_SIZE_DEFAULT,
  TWIN_SCENE_PAGE_SIZE_MAX,
  TWIN_SCENE_SORTS,
  TWIN_NODE_ID_MAX,
  TWIN_RULES_MAX,
  TWIN_SCENE_DESCRIPTION_MAX,
  TWIN_SCENE_NAME_MAX,
  TWIN_SCREEN_IMAGE_MAX_SIDE,
  TWIN_SLOT_MAX,
  TWIN_TARGET_MAX,
  TWIN_CHANNEL_KEY_MAX,
  TWIN_CHANNEL_KEY_PATTERN,
  TWIN_STALE_AFTER_MAX_SEC,
  TWIN_VALUE_TEXT_MAX,
  TWIN_BINDINGS_MAX,
} from '@/types/twin';

import {intQuery, nameSchema, slugInputSchema, uuidSchema} from '@/schemas/common';

import type {TwinDocument} from '@/types/twin';

/** JSON 으로 적었을 때의 글자 수. 표의 `length(target)` 과 같은 단위다. */
function jsonLength(value: unknown): number {
  return JSON.stringify(value).length;
}

// ── 씬 ────────────────────────────────────────────────

const sceneName = nameSchema(TWIN_SCENE_NAME_MAX);
const sceneDescription = z.string().trim().max(TWIN_SCENE_DESCRIPTION_MAX);

export const twinSceneCreateSchema = z.object({
  name: sceneName,
  description: sceneDescription.optional().default(''),
  slug: slugInputSchema.optional(),
  /** 처음 문서. 화면은 하늘 · 지면 노드를 넣어 보낸다(빈 씬의 첫인상이 편집기가 아니라 현장이 되게). */
  document: z.lazy(() => twinDocumentSchema).optional(),
});

export const twinSceneUpdateSchema = z.object({
  name: sceneName.optional(),
  description: sceneDescription.optional(),
  slug: slugInputSchema.optional(),
});

/** 빈 값은 기본값이다. 화면이 주소의 빈 값을 그대로 보내도 된다. */
function optionalEnum<T extends readonly [string, ...string[]]>(values: T) {
  return z
    .enum(['', ...values] as unknown as [string, ...string[]])
    .optional()
    .transform(value => (value ? (value as T[number]) : undefined));
}

/** 씬 목록 쿼리. 쪽은 0 부터다. 정렬 기본은 최근 수정, 방향 기본은 큰 · 최근 것부터(이름은 가나다순)다. */
export const twinSceneListQuerySchema = z.object({
  q: z.string().trim().max(200).optional().default(''),
  sort: optionalEnum(TWIN_SCENE_SORTS).transform(value => value ?? 'updated'),
  dir: optionalEnum(['asc', 'desc'] as const),
  page: intQuery(0, 1_000_000, 0),
  size: intQuery(1, TWIN_SCENE_PAGE_SIZE_MAX, TWIN_SCENE_PAGE_SIZE_DEFAULT),
});

/**
 * 씬 문서. 노드의 형식은 화면이 정의하므로 서버는 객체인지 · 버전이 있는지 · `nodes` 가 배열인지만 본다. 나머지
 * 키는 그대로 왕복한다. 크기(4 MiB)는 경로가 본문 길이로 따로 본다.
 */
export const twinDocumentSchema = z.looseObject({
  version: z.number().int().min(1),
  units: z.literal('meter').optional(),
  nodes: z.array(z.unknown()),
});

/** `PUT …/scenes/:id/document`. 읽은 버전을 돌려보내 그사이에 남이 저장했으면 409 로 막는다. */
export const twinDocumentSaveSchema = z.object({
  expectedVersion: z.number().int().min(1),
  document: twinDocumentSchema,
});

// ── 바인딩 target ─────────────────────────────────────

/** 채널 값과 각본 값 하나. 글자는 표시용이라 짧다. */
const scalarValue = z.union([
  z.number(),
  z.boolean(),
  z.string().max(TWIN_VALUE_TEXT_MAX),
]);

/** 값 채널의 별칭 키(D2). */
export const twinChannelKeySchema = z
  .string()
  .min(1)
  .max(TWIN_CHANNEL_KEY_MAX)
  .regex(TWIN_CHANNEL_KEY_PATTERN);

/** 값 채널을 뷰어 · 편집기에서 어떻게 조작하는가. 없으면 처음 값의 자료형으로 정한다. 서버는 쓰기를 이것으로 막지 않는다(D10). */
export const twinValueInputSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('number'),
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().positive().optional(),
  }),
  z.object({kind: z.literal('toggle')}),
  z.object({kind: z.literal('text')}),
  z.object({
    kind: z.literal('select'),
    options: z.array(z.string().trim().min(1).max(64)).min(1).max(32),
  }),
]);

/**
 * 값 채널. `initial` 은 아무도 쓰지 않았을 때의 값이고 채널의 자료형을 정한다. 처음 값이 입력 형태와 맞아야 한다 —
 * 토글에 숫자가, 고르기에 목록 밖의 글자가 들어 있으면 뷰어가 무엇을 그릴지 정할 수 없다. `staleAfterSec` 이 있으면
 * 그 시간 동안 값을 받지 못한 채널을 끊김으로 본다(D15).
 */
export const twinValueTargetSchema = z
  .object({
    initial: scalarValue,
    input: twinValueInputSchema.optional(),
    staleAfterSec: z.number().int().min(1).max(TWIN_STALE_AFTER_MAX_SEC).optional(),
  })
  .superRefine((target, ctx) => {
    const {initial, input} = target;
    if (!input) {
      return;
    }
    const expected =
      input.kind === 'number'
        ? 'number'
        : input.kind === 'toggle'
          ? 'boolean'
          : 'string';
    if (typeof initial !== expected) {
      ctx.addIssue({
        code: 'custom',
        path: ['initial'],
        message: `expected ${expected}`,
      });
      return;
    }
    if (input.kind === 'number') {
      const n = initial as number;
      if (input.min !== undefined && input.max !== undefined && input.min > input.max) {
        ctx.addIssue({code: 'custom', path: ['input', 'max'], message: 'max < min'});
      } else if (
        (input.min !== undefined && n < input.min) ||
        (input.max !== undefined && n > input.max)
      ) {
        ctx.addIssue({code: 'custom', path: ['initial'], message: 'out of range'});
      }
    }
    if (input.kind === 'select' && !input.options.includes(initial as string)) {
      ctx.addIssue({code: 'custom', path: ['initial'], message: 'not an option'});
    }
  });

/** 화면에 거는 이미지(`twin_screen_images`). 지워진 이미지를 가리키면 화면이 꺼진 채다. */
export const twinScreenImageTargetSchema = z.object({imageId: uuidSchema});

export type TwinValueTarget = z.output<typeof twinValueTargetSchema>;
export type TwinScreenImageTarget = z.output<typeof twinScreenImageTargetSchema>;

// ── 바인딩 ────────────────────────────────────────────

/** 표시 규칙. 형식은 화면이 해석하므로 객체인지와 크기만 본다. */
const rulesSchema = z
  .record(z.string(), z.unknown())
  .refine(rules => jsonLength(rules) <= TWIN_RULES_MAX, {message: 'rules too large'});

const bindingBase = {
  nodeId: z.string().trim().min(1).max(TWIN_NODE_ID_MAX),
  slot: z.string().trim().min(1).max(TWIN_SLOT_MAX),
  rules: rulesSchema.optional().default({}),
};

/** 바인딩 한 줄. 종류가 target 의 모양을 정한다. 값 채널만 별칭 키를 갖는다. */
export const twinBindingInputSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({
      ...bindingBase,
      kind: z.literal('value'),
      key: twinChannelKeySchema,
      target: twinValueTargetSchema,
    }),
    z.strictObject({
      ...bindingBase,
      kind: z.literal('screen_image'),
      target: twinScreenImageTargetSchema,
    }),
  ])
  .refine(binding => jsonLength(binding.target) <= TWIN_TARGET_MAX, {
    message: 'target too large',
    path: ['target'],
  });

/** 저장되는 바인딩 한 줄(id 는 서버가 새로 매긴다). */
export type TwinBindingInput = z.output<typeof twinBindingInputSchema>;

/**
 * `PUT …/scenes/:id/bindings`. 씬의 바인딩을 통째로 바꾼다. 개수 상한(`TWIN_BINDINGS_MAX`)은 경로가 413 으로 따로
 * 알리므로 여기서는 보지 않는다. 같은 (노드, 채널)이 둘이면 뷰어가 어느 값을 그릴지, 같은 별칭 키가 둘이면 쓰기가
 * 어느 채널로 갈지 정할 수 없어 거절한다.
 */
export const twinBindingsReplaceSchema = z.object({
  bindings: z.array(twinBindingInputSchema).superRefine((bindings, ctx) => {
    const seen = new Set<string>();
    const keys = new Set<string>();
    bindings.forEach((binding, index) => {
      const slotKey = `${binding.nodeId}::${binding.slot}`;
      if (seen.has(slotKey)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'slot'],
          message: 'duplicate slot',
        });
      }
      seen.add(slotKey);
      if (binding.kind === 'value') {
        if (keys.has(binding.key)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'key'],
            message: 'duplicate key',
          });
        }
        keys.add(binding.key);
      }
    });
  }),
});

// ── 값 쓰기 ───────────────────────────────────────────

/** 채널 값이거나 `null`(처음 값으로 되돌림). zod 4 의 `z.number()` 는 `NaN` · 무한대를 거절한다. */
const writeValue = z.union([scalarValue, z.null()]);

/**
 * `PATCH …/scenes/:sceneRef/values`. 키 → 값이고 `null` 은 그 채널을 처음 값으로 되돌린다. 키가 채널인지 · 자료형이
 * 맞는지는 값 저장소가 키마다 판정한다(D9).
 */
export const twinValuesWriteSchema = z.object({
  values: z
    .record(twinChannelKeySchema, writeValue)
    .refine(values => Object.keys(values).length >= 1, {message: 'no values'})
    .refine(values => Object.keys(values).length <= TWIN_BINDINGS_MAX, {
      message: 'too many values',
    }),
});

// ── 각본 ──────────────────────────────────────────────

/** 값 키 `nodeId::slot`. */
const valueKey = z
  .string()
  .min(1)
  .max(TWIN_NODE_ID_MAX + 2 + TWIN_SLOT_MAX);
const eventTime = z.number().min(0);

/** 각본의 사건. app.cvp.run `lib/twin/simulation.ts` 의 `parseScenario` 와 같은 규칙이다. */
const scenarioEventSchema = z.discriminatedUnion('kind', [
  z.object({kind: z.literal('set'), t: eventTime, key: valueKey, value: scalarValue}),
  z.object({
    kind: z.literal('ramp'),
    t: eventTime,
    key: valueKey,
    from: z.number(),
    to: z.number(),
    // 길이 0 은 set 과 같은데 나눗셈에서 무한대를 만든다.
    durationMs: z.number().positive(),
  }),
  z.object({
    kind: z.literal('noise'),
    t: eventTime,
    key: valueKey,
    center: z.number(),
    // 화면의 parseScenario 처럼 음수는 크기로 본다.
    amplitude: z.number().transform(Math.abs),
    periodMs: z.number().positive(),
  }),
]);

/** 각본 본문. 크기(256 KiB)는 경로가 따로 본다. */
export const twinScenarioSpecSchema = z.object({
  version: z.literal(1),
  durationMs: z.number().min(0),
  seed: z.number(),
  initial: z.record(valueKey, z.union([scalarValue, z.null()])),
  events: z.array(scenarioEventSchema).max(10_000),
});

export const twinScenarioCreateSchema = z.object({
  name: sceneName,
  description: sceneDescription.optional().default(''),
  spec: twinScenarioSpecSchema,
});

export const twinScenarioUpdateSchema = z.object({
  name: sceneName.optional(),
  description: sceneDescription.optional(),
  spec: twinScenarioSpecSchema.optional(),
});

// ── 기록 ──────────────────────────────────────────────

export const twinRecordingCreateSchema = z.object({name: sceneName});

// ── 모델 · 화면 이미지 ────────────────────────────────

export const twinModelBBoxSchema = z.object({
  w: z.number().min(0).optional(),
  h: z.number().min(0).optional(),
  d: z.number().min(0).optional(),
  minY: z.number().optional(),
});

/** 모델 올리기의 시작. 크기 · 삼각형 수 · 발자국은 브라우저가 가져올 때 잰 값이다. */
export const twinModelUploadSchema = z.object({
  name: sceneName,
  // 상한(200 MiB)은 경로가 413 `model_too_large` 로 따로 알린다.
  byteSize: z.number().int().min(1),
  triangleCount: z.number().int().min(0),
  bbox: twinModelBBoxSchema,
});

export const twinModelUpdateSchema = z.object({name: sceneName});

/**
 * 모델 멀티파트 업로드. 화면의 `lib/storage-multipart.ts`(labeling 과 같은 코어)가 create → sign-part →
 * upload-part(Worker 를 거쳐 R2) → complete · abort 순서로 부른다. create 의 본문은 `twinModelUploadSchema` 다.
 */
const multipartKeyFields = {
  key: z.string().min(1).max(1024),
  uploadId: z.string().min(1).max(1024),
};

export const twinMultipartSignSchema = z.object({
  ...multipartKeyFields,
  partNumber: z.number().int().min(1).max(10000),
});

export const twinMultipartAbortSchema = z.object(multipartKeyFields);

/** 업로드 완료. 행의 메타(이름 · 삼각형 수 · 발자국)를 함께 받는다. 크기는 R2 가 잰 값을 쓴다. */
export const twinModelCompleteSchema = z.object({
  ...multipartKeyFields,
  parts: z
    .array(
      z.object({
        partNumber: z.number().int().min(1).max(10000),
        etag: z.string().min(1),
      })
    )
    .min(1)
    .max(10000),
  name: sceneName,
  triangleCount: z.number().int().min(0),
  bbox: twinModelBBoxSchema,
});

/** 쿼리의 양의 정수(필수). */
const sideQuery = z
  .string()
  .regex(/^\d{1,5}$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(TWIN_SCREEN_IMAGE_MAX_SIDE));

/** 화면 이미지 올리기의 쿼리. 본문이 이미지라 메타를 쿼리로 받는다. 크기는 브라우저가 읽은 값이다. */
export const twinScreenImageQuerySchema = z.object({
  name: sceneName,
  width: sideQuery,
  height: sideQuery,
});

export type TwinSceneListQuery = z.output<typeof twinSceneListQuerySchema>;
/** 화면의 문서 타입(`lib/twin/document.ts`)을 그대로 넘길 수 있게 문서 칸은 구조만 본다. */
export type TwinSceneCreateInput = Omit<
  z.input<typeof twinSceneCreateSchema>,
  'document'
> & {
  document?: TwinDocument;
};
export type TwinSceneUpdateInput = z.input<typeof twinSceneUpdateSchema>;
export type TwinDocumentSaveInput = z.input<typeof twinDocumentSaveSchema>;
export type TwinScenarioSpec = z.output<typeof twinScenarioSpecSchema>;
export type TwinScenarioCreateInput = z.input<typeof twinScenarioCreateSchema>;
export type TwinScenarioUpdateInput = z.input<typeof twinScenarioUpdateSchema>;
export type TwinModelUploadInput = z.input<typeof twinModelUploadSchema>;
