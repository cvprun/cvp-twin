import en from '@/i18n/locales/en.json';
import ko from '@/i18n/locales/ko.json';
import {twinNs} from '@/i18n/useTwinI18n';

/** host 가 i18next 에 등록할 트윈 화면의 문구 묶음(docs/guides/api.md "문구"). */
export const twinI18n = {ns: twinNs, resources: {ko, en}} as const;
