/**
 * 디지털 트윈 입력값 길이 상한. 값의 원천은 `src/types/twin.ts` 이고 입력 스키마(`src/schemas/twin.ts`)와 같다 —
 * 어긋나면 힌트가 허용하는 길이를 host 가 거절한다.
 */
import {TWIN_SCENE_DESCRIPTION_MAX, TWIN_SCENE_NAME_MAX} from '@/types/twin';

export {TWIN_SCENE_DESCRIPTION_MAX, TWIN_SCENE_NAME_MAX};

export const TWIN_SCENARIO_NAME_MAX = TWIN_SCENE_NAME_MAX;
export const TWIN_SCENARIO_DESCRIPTION_MAX = TWIN_SCENE_DESCRIPTION_MAX;

export const TWIN_MODEL_NAME_MAX = TWIN_SCENE_NAME_MAX;
