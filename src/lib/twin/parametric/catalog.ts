/**
 * 내장 에셋 카탈로그 — 빌더를 실행하지 않는 정적 자료다.
 *
 * 행은 빌더 레지스트리에서 미리 만들어 둔 것(`catalog-rows.ts`, 생성 파일)이라 이 모듈은 빌더 · 메시 · three 에 닿지
 * 않는다. 그래서 화면이 없는 곳(서버 · CLI)이 카탈로그를 그대로 실을 수 있다. 서버가 있는 host 는 이 행을 자기
 * 표에 베끼지 않고, 자기만 아는 것(썸네일 · GLB 에셋)을 여기에 합쳐 답한다(docs/guides/host-port.md 의 `useAssets`).
 *
 * 생성 파일이 레지스트리와 같은지는 `catalog.test.ts` 가 본다. 빌더를 고치면 그 시험이 실패하고, 생성 파일을 다시 쓴다.
 */
import {
  BUILTIN_CATALOG_ROWS,
  type BuiltinCatalogRow,
} from '@/lib/twin/parametric/catalog-rows';
import type {TwinAsset} from '@/types/twin';

/** 파라메트릭 에셋의 출처. 남의 저작물이 아니므로 라이선스가 'generated' 다. */
export const BUILTIN_AUTHOR = 'CVP';

/** 빌더마다 다른 열에 모든 행이 같은 열을 채워 카탈로그 행으로 편다. */
export function builtinAssetOf(row: BuiltinCatalogRow): TwinAsset {
  return {
    slug: row.slug,
    name: row.name,
    category: row.category,
    tags: row.tags,
    author: BUILTIN_AUTHOR,
    license: 'generated',
    is_parametric: true,
    // 파라메트릭 행의 slug 는 빌더 id 다.
    builder_id: row.slug,
    params_schema: row.params_schema,
    bbox: row.bbox,
    anim_slots: row.anim_slots,
  };
}

let builtinLooks: ReadonlyMap<string, string> | null = null;

/**
 * 내장 에셋의 모습 표지. 빌더 · 재질 · 썸네일 설정이 바뀌어 구운 그림이 달라지면 값이 바뀐다. host 는 썸네일을 구울
 * 때 이 값을 그림과 함께 적어 두고, 나중에 지금의 값과 다르면 다시 굽는다(docs/guides/host-port.md 의 "카탈로그
 * 썸네일"). 내장 에셋이 아니면 `null` 이다. 적어 둔 값을 읽을 뿐 빌더를 실행하지 않는다.
 */
export function builtinAssetLook(slug: string): string | null {
  builtinLooks ??= new Map(BUILTIN_CATALOG_ROWS.map(row => [row.slug, row.look]));
  return builtinLooks.get(slug) ?? null;
}

let builtinAssets: readonly TwinAsset[] | null = null;

/**
 * 내장 카탈로그. 카탈로그 서버가 없는 host 의 `useAssets` 가 그대로 돌려주고, 서버가 있는 host 는 여기에 자기 것을
 * 합친다. 빌더를 실행하지 않으므로 화면이 없는 곳에서 불러도 된다. 부를 때마다 같은 배열이다.
 */
export function builtinTwinAssets(): readonly TwinAsset[] {
  builtinAssets ??= BUILTIN_CATALOG_ROWS.map(builtinAssetOf);
  return builtinAssets;
}
