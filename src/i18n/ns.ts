/**
 * 트윈 화면의 i18next 네임스페이스. host 가 `twinI18n` 으로 등록한다(docs/guides/api.md "문구"). 이름이 twin.cvp.run
 * 의 `twinNs` 와 같아 옮긴 화면의 `useTranslation(twinNs)` 를 그대로 쓴다.
 *
 * 훅(`useTwinI18n.ts`)과 따로 둔다. 문구 묶음(`resources.ts`)만 가져오는 쪽이 react-i18next 를 끌어오지 않게
 * 하려는 것이다(`src/boundary.test.ts` 의 "bundle weight").
 */
export const twinNs = 'cvpTwin';
