/**
 * `@cvprun/twin/testing` — 받아 쓰는 쪽의 시험 · 스토리가 쓰는 대역.
 *
 * host 포트의 가짜 구현 · 포트의 적합성 건과 캔버스의 대역을 낸다. 시험 틀(vitest · Testing Library · Storybook)을 가져오지 않으므로 시험
 * 틀이 무엇이든 쓴다. 제품 코드에서는 가져오지 않는다(다른 진입점은 이 모듈들에 닿지 않는다).
 */
export {
  FakeHostError,
  createFakeHost,
  fakeScene,
  type FakeTwinHost,
  type FakeTwinHostSeed,
  type FakeTwinHostState,
} from '@/host/fake-host';
export {
  twinHostContract,
  type TwinHostContractCase,
  type TwinHostContractHarness,
  type TwinHostContractOptions,
  type TwinHostContractSubject,
} from '@/host/host-contract';
export {
  TWIN_CANVAS_DOUBLE_TEST_ID,
  createTwinCanvasDouble,
  type TwinCanvasDouble,
  type TwinCanvasDoubleOptions,
} from '@/canvas/canvas-double';
