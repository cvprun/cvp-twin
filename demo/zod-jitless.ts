/**
 * zod 4 가 eval 을 써도 되는지 떠보지 않게 한다. CSP(`script-src` 에 'unsafe-eval' 없음)가 그 시도를 위반으로 적는다.
 *
 * zod 는 객체 스키마를 만들 때(모듈을 읽을 때) 떠본다. 그래서 `main.tsx` 의 본문에서 부르면 늦다. 본문보다 먼저 가져온
 * 모듈(앱 → 데모 host → `@cvprun/twin/core` 의 스키마)이 이미 스키마를 만들었다. 이 모듈을 `main.tsx` 가 앱보다 먼저
 * 가져온다(데모의 `package.json` 이 부수 효과를 남긴다).
 */
import {config} from 'zod';

config({jitless: true});
