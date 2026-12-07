import {expect, test as base, type Page} from '@playwright/test';

/** 페이지의 콘솔 오류 · 경고 · 미처리 예외 · CSP 위반을 모은다. 시험 끝에 비어 있어야 한다. */
export interface PageProblems {
  errors: string[];
}

/**
 * 헤드리스 Chromium 의 소프트웨어 WebGL(SwiftShader)이 GPU 선택(`readPixels`)마다 남기는 드라이버 성능 알림. 앱의
 * 오류가 아니고 GPU 가 있는 브라우저에는 없다. 이 한 줄만 거른다.
 */
const SWIFTSHADER_STALL =
  /^\[\.WebGL-[^\]]+\]GL Driver Message \(OpenGL, Performance, .*GPU stall due to ReadPixels( \(this message will no longer repeat\))?$/;

/**
 * 헤드리스 Chromium 은 소프트웨어 WebGL(SwiftShader)로 그리면서도 `failIfMajorPerformanceCaveat` 를 건 컨텍스트
 * 요청을 들어준다. 창이 있는 Chromium 은 같은 렌더러에서 그 요청을 거절한다 — GPU 가 없는 사용자의 브라우저가
 * 그렇다. 시험의 브라우저도 그렇게 답하게 한다. 라이브러리는 이 답으로 카탈로그 썸네일을 구울지 정한다
 * (docs/guides/host-port.md 의 "카탈로그 썸네일"): 들어주면 편집기를 여는 시험마다 렌더러를 하나 더 돌려 전체가
 * 두 배로 느려진다.
 */
function refuseSlowWebGL() {
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (
    this: HTMLCanvasElement,
    type: string,
    attributes?: {failIfMajorPerformanceCaveat?: boolean}
  ) {
    if (attributes?.failIfMajorPerformanceCaveat) return null;
    return getContext.call(this, type, attributes);
  } as typeof getContext;
}

async function watchProblems(page: Page): Promise<PageProblems> {
  const problems: PageProblems = {errors: []};
  page.on('console', message => {
    if (message.type() === 'warning' && SWIFTSHADER_STALL.test(message.text())) return;
    // 경고도 오류와 같이 본다.
    if (message.type() === 'error' || message.type() === 'warning') {
      problems.errors.push(`console ${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', error => problems.errors.push(`pageerror: ${error.message}`));
  await page.exposeFunction('__reportCspViolation', (detail: string) => {
    problems.errors.push(`csp: ${detail}`);
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', event => {
      const report = (window as unknown as {__reportCspViolation: (d: string) => void})
        .__reportCspViolation;
      report(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  return problems;
}

/** 시험마다 콘솔 오류 · 미처리 예외 · CSP 위반을 모으고, 끝나면 비어 있는지 본다. 언어는 한국어로 고정한다. */
export const test = base.extend<{
  problems: PageProblems;
  fastWebGL: boolean;
  slowWebGL: void;
}>({
  locale: 'ko-KR',
  /** 참이면 GPU 가 있는 브라우저처럼 둔다(헤드리스의 원래 답). `test.use({fastWebGL: true})` 로 켠다. */
  fastWebGL: [false, {option: true}],
  slowWebGL: [
    async ({page, fastWebGL}, use) => {
      if (!fastWebGL) await page.addInitScript(refuseSlowWebGL);
      await use();
    },
    {auto: true},
  ],
  // 모든 시험에 건다(시험이 `problems` 를 받지 않아도 끝에 본다).
  problems: [
    async ({page}, use) => {
      const problems = await watchProblems(page);
      await use(problems);
      expect(problems.errors).toEqual([]);
    },
    {auto: true},
  ],
});

export {expect};
