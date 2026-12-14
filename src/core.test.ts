import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

import {VERSION} from '@/core';

const PKG = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')) as {
  version: string;
};

describe('VERSION', () => {
  it('package.json 의 version 과 같다', () => {
    expect(VERSION).toBe(PKG.version);
  });
});
