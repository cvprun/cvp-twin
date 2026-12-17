import {describe, expect, it} from 'vitest';

import * as core from '@/core';
import * as editor from '@/editor';
import * as index from '@/index';
import * as testing from '@/testing';
import * as viewer from '@/viewer';

/**
 * 계약 시험 — 진입점 다섯이 실행할 때 내는 이름(값).
 *
 * 이름을 빼거나 바꾸면 받아 쓰는 쪽이 깨진다. 진입점의 이름을 일부러 더하거나 뺄 때만
 * `./test run src/test/contract/exports.test.ts -u` 로 고치고, 바뀐 이름을 `CHANGELOG.md` 에 적는다. 타입만 내는
 * 이름은 실행할 때 없어 여기에 들지 않는다(타입은 `attw` · 스모크의 `tsc` 가 본다).
 */
const ENTRIES = {
  '@cvprun/twin': index,
  '@cvprun/twin/core': core,
  '@cvprun/twin/editor': editor,
  '@cvprun/twin/viewer': viewer,
  '@cvprun/twin/testing': testing,
};

describe('entry exports', () => {
  it.each(Object.entries(ENTRIES))('%s 가 내는 이름', (_name, entry) => {
    expect(Object.keys(entry).sort()).toMatchSnapshot();
  });
});
