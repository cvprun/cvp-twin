import {readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

import {parseTwinDocument} from '@cvprun/twin/core';

import {modelIdOf} from '~/intake/model-id';
import {DEMO_SAMPLES} from '~/intake/samples';
import {parseTwinFile} from '~/intake/twin-file';

const SAMPLES_DIR = join(__dirname, '..', '..', 'public', 'samples');
const read = (path: string) => readFileSync(join(SAMPLES_DIR, path));

describe('demo samples', () => {
  it.each(DEMO_SAMPLES.map(set => [set.id, set] as const))(
    '%s lists files that exist with the stated size',
    (_id, set) => {
      const bytes = set.files.reduce(
        (sum, path) => sum + statSync(join(SAMPLES_DIR, path)).size,
        0
      );
      expect(bytes).toBe(set.bytes);
      expect(statSync(join(SAMPLES_DIR, set.thumb)).isFile()).toBe(true);
      for (const path of set.extras ?? []) {
        expect(statSync(join(SAMPLES_DIR, path)).isFile()).toBe(true);
      }
    }
  );

  it.each(DEMO_SAMPLES.map(set => [set.id, set] as const))(
    '%s opens one scene file that passes the schema and places only its own models',
    async (_id, set) => {
      const scenes = set.files.filter(path => path.endsWith('.twin.json'));
      expect(scenes).toHaveLength(1);
      const file = parseTwinFile(read(scenes[0]).toString('utf8'));
      expect(file.document.nodes.length).toBeGreaterThan(0);

      // 씬의 모델 노드가 가리키는 id 와 묶음의 GLB 의 id(내용의 SHA-256 앞 16 바이트)가 같다.
      const placed = new Set(
        parseTwinDocument(file.document).flatMap(node =>
          node.source.kind === 'model' ? [node.source.modelId] : []
        )
      );
      const shipped = new Set(
        await Promise.all(
          set.files
            .filter(path => path.endsWith('.glb'))
            .map(path => modelIdOf(new Blob([read(path)])))
        )
      );
      expect(placed).toEqual(shipped);
    }
  );

  it('has unique ids and stays under 5 MB in all', () => {
    const ids = DEMO_SAMPLES.map(set => set.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(DEMO_SAMPLES.reduce((sum, set) => sum + set.bytes, 0)).toBeLessThan(
      5_000_000
    );
  });
});
