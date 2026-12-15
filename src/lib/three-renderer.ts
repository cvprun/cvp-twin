/**
 * `WebGLRenderer` 의 화질 설정.
 *
 * 컴포넌트(`components/vision/ThreeCanvas.tsx`) 밖에 둔 이유가 둘이다. jsdom 에는
 * WebGL 컨텍스트가 없어 컴포넌트를 렌더링해서는 이 설정을 확인할 길이 없고, 컴포넌트
 * 파일이 컴포넌트 외의 것을 내보내면 개발 서버의 fast refresh 가 그 파일을 통째로
 * 다시 읽는다.
 */
export type ThreeToneMapping = 'none' | 'aces';

/** 설정 대상. 렌더러 전체가 아니라 만지는 필드만 받아 테스트를 스텁으로 실행할 수 있다. */
export interface ConfigurableRenderer {
  shadowMap: {enabled: boolean; type: number};
  toneMapping: number;
  toneMappingExposure: number;
  outputColorSpace: string;
}

export interface RendererQuality {
  shadows?: boolean;
  toneMapping?: ThreeToneMapping;
}

export function configureRenderer(
  THREE: Pick<
    typeof import('three'),
    'PCFShadowMap' | 'ACESFilmicToneMapping' | 'SRGBColorSpace'
  >,
  renderer: ConfigurableRenderer,
  options: RendererQuality
): void {
  if (options.shadows) {
    renderer.shadowMap.enabled = true;
    // PCF. 산업 설비의 직선 그림자를 하드 섀도로 두면 계단이 그대로 보인다. three 0.183 은 소프트 맵
    // (`PCFSoftShadowMap`)을 받으면 경고를 남기고 이 맵으로 바꿔 그린다. 그림은 같다.
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  if (options.toneMapping === 'aces') {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
  }
  // three 의 기본값이지만 명시한다 — 톤매핑을 쓰는 순간 색 공간이 어디서 정해지는지가
  // 결과를 가른다.
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

/** `OrbitControls` 중 프레임 루프가 건드리는 부분. 테스트를 스텁으로 실행할 수 있다. */
export interface FrameDrivenControls {
  enabled: boolean;
  update: () => void;
}

/**
 * 프레임마다 궤도 컨트롤을 갱신한다 — **켜져 있을 때만**.
 *
 * three 의 `OrbitControls.update()` 에는 `enabled` 가드가 없다. `enabled` 는 입력
 * 핸들러만 막고, `update()` 는 언제 불리든 `object.position = target + offset` 과
 * `object.lookAt(target)` 을 실행한다. 그래서 컨트롤을 꺼 두어도 루프가 매 프레임
 * 카메라를 궤도 자리로 되돌린다.
 *
 * 1인칭·VR 리그가 이것에 걸린다. 리그는 카메라를 제 그룹 아래로 옮기고 눈높이에
 * 세우는데, 그 다음 프레임에 `update()` 가 통째로 지워 버려 화면이 진입 전과
 * 똑같이 남는다 — 포인터 락만 잡히고 아무 일도 일어나지 않는 것처럼 보인다.
 *
 * 감속(damping)은 `enabled` 일 때만 필요하므로 이 가드가 그쪽을 해치지 않는다.
 */
export function driveControls(controls: FrameDrivenControls | undefined): void {
  if (controls?.enabled) {
    controls.update();
  }
}
