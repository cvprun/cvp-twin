import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/ns';

// 화면의 `import {twinNs} from '@/i18n/useTwinI18n'` 을 그대로 둔다.
export {twinNs};

/** 트윈 화면의 문구. 키는 twin.cvp.run 의 `twin.json` 과 같다. */
export function useTwinI18n() {
  const {t, i18n} = useTranslation(twinNs);
  return {t, i18n};
}
