import {useTranslation} from 'react-i18next';

/**
 * 트윈 화면의 i18next 네임스페이스. host 가 `twinI18n` 으로 등록한다(docs/guides/api.md "문구"). 이름이 twin.cvp.run
 * 의 `twinNs` 와 같아 옮긴 화면의 `useTranslation(twinNs)` 를 그대로 쓴다.
 */
export const twinNs = 'cvpTwin';

/** 트윈 화면의 문구. 키는 twin.cvp.run 의 `twin.json` 과 같다. */
export function useTwinI18n() {
  const {t, i18n} = useTranslation(twinNs);
  return {t, i18n};
}
