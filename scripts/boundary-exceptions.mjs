/**
 * 층 규칙(docs/plans/controlled-components-roadmap.md §4.2)을 아직 어기는 파일. `eslint.config.js` 는 이 파일을
 * 층 블록의 `ignores` 로 빼고, `src/boundary.test.ts` 는 층 검사에서 빼면서 목록의 파일이 아직 있고 아직
 * 어기는지 본다(고친 파일이 목록에 남으면 실패한다). 경로는 저장소 루트 기준이다.
 *
 * Phase 마다 목록을 줄이고 Phase 11 에서 비운다(D13). 새 위반을 여기에 더하지 않는다.
 *
 * @type {readonly {path: string; reason: string}[]}
 */
export const BOUNDARY_EXCEPTIONS = [];
