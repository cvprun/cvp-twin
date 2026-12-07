# 데모 견본 라이선스

이 폴더는 데모 앱의 "견본으로 해 보기" 가 받는 파일이다(`demo/intake/samples.ts`). 저장소의 MIT 라이선스가 아니라
아래 조건을 따른다. 미리보기 그림(`thumb.png`)은 견본을 데모에서 열어 찍은 화면이고, 그 견본과 같은 조건이다.

## 작은 생산 라인 (`line/`)

- 라이선스: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 만든 곳: 이 저장소. `scripts/twin-samples.mjs` 가 만든다(파라메트릭 장비 열하나 · 값 채널 아홉 · 각본 하나)

## 평면도에서 시작 (`floorplan/`)

- 라이선스: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 만든 곳: 이 저장소. `floorplan.dxf` 는 `scripts/twin-samples.mjs` 가 그린 16 m × 10 m 작업장(벽 · 문 둘 · 창
  하나 · 기둥 넷)이다. `floorplan.twin.json` 은 그 도면을 데모의 빈 씬에 평면도 가져오기(기본 설정)로 들여 저장하고
  내보낸 뒤 씬 이름만 바꾼 것이다

## glTF Sample Assets (`models/`)

두 GLB 는 Khronos Group 의 [glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) 에서 받은
그대로다(바꾸지 않았다). 라이선스는 모델 폴더의 `LICENSE.md` · `metadata.json` 원문으로 확인했다. `models.twin.json`
(두 모델과 회전 테이블 · 바닥 구역을 놓은 씬)은 이 저장소가 만들었고 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
이다.

### Box Animated (`models/BoxAnimated.glb`)

- 라이선스: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode)
- 출처 표기: Box Animated © 2017 Cesium, CC BY 4.0
- 출처: <https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/BoxAnimated>
- 원본 파일: <https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/BoxAnimated/glTF-Binary/BoxAnimated.glb>
- SHA-256: `ad0d18d9a21df0d7c2bd3890e60ce69d60d39a55d9b82bacea7e77ac9e583839`

### Fox (`models/Fox.glb`)

- 라이선스: 모델은 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode), 리깅 · 애니메이션과
  glTF 변환은 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode)
- 출처 표기: Fox model by PixelMannen (CC0 1.0, 2014). Rigging and animation by tomkranis (CC BY 4.0, 2014).
  Conversion to glTF by @AsoboStudio and @scurest (CC BY 4.0, 2017)
- 출처: <https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox>
- 원본 파일: <https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Fox/glTF-Binary/Fox.glb>
- SHA-256: `d97044e701822bac5a62696459b27d7b375aada5de8574ed4362edbba94771f7`
- 씬에서는 센티미터로 만든 모델이라 노드 배율 0.01 로 놓았다(파일은 그대로다)
