import {describe, expect, it} from 'vitest';

import en from '@/i18n/locales/en.json';
import ko from '@/i18n/locales/ko.json';
import {PARAMETRIC_BUILDERS} from '@/lib/twin/parametric';

type Dict = Record<string, unknown>;

function section(locale: Dict, key: string): Dict {
  const value = locale[key];
  return typeof value === 'object' && value !== null ? (value as Dict) : {};
}

/**
 * 빌더를 추가하면서 번역을 잊는 것이 이 계층의 기본 실패 모드다. 놓치면 에셋
 * 브라우저에 `parametric.gantryCrane` 같은 키가 그대로 표시되는데, 카탈로그가 수십
 * 개라 눈으로 훑어서는 빠진 하나를 못 찾는다.
 */
describe('파라메트릭 i18n', () => {
  const locales: [string, Dict][] = [
    ['en', en as Dict],
    ['ko', ko as Dict],
  ];

  it.each(locales)('%s 에 모든 빌더 이름이 있다', (_lang, locale) => {
    const names = section(locale, 'parametric');
    for (const builder of PARAMETRIC_BUILDERS) {
      expect(names, builder.id).toHaveProperty(builder.nameKey);
    }
  });

  it.each(locales)('%s 에 모든 파라미터 라벨이 있다', (_lang, locale) => {
    const labels = section(locale, 'param');
    for (const builder of PARAMETRIC_BUILDERS) {
      for (const def of Object.values(builder.params)) {
        expect(labels, `${builder.id}.${def.labelKey}`).toHaveProperty(def.labelKey);
      }
    }
  });

  it.each(locales)('%s 에 모든 enum 옵션 라벨이 있다', (_lang, locale) => {
    const options = section(locale, 'paramOption');
    for (const builder of PARAMETRIC_BUILDERS) {
      for (const def of Object.values(builder.params)) {
        if (def.kind !== 'enum') {
          continue;
        }
        for (const option of def.options) {
          expect(options, `${builder.id}.${option}`).toHaveProperty(option);
        }
      }
    }
  });

  it.each(locales)('%s 에 모든 분류 라벨이 있다', (_lang, locale) => {
    const categories = section(locale, 'category');
    for (const builder of PARAMETRIC_BUILDERS) {
      expect(categories, builder.category).toHaveProperty(builder.category);
    }
  });

  // 남는 키는 삭제된 빌더의 흔적이다. 쌓이면 번역 파일이 무엇을 위한 것인지
  // 아무도 모르게 된다.
  it('빌더 이름 번역에 남는 키가 없다', () => {
    const known = new Set(PARAMETRIC_BUILDERS.map(builder => builder.nameKey));
    for (const key of Object.keys(section(en as Dict, 'parametric'))) {
      expect(known, key).toContain(key);
    }
  });
});
