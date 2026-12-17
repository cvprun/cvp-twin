import {readFileSync} from 'node:fs';

import type {Locator, Page} from '@playwright/test';

import {dropFiles, fixture} from './files';
import {expect, test} from './fixtures';

/**
 * 데모의 보기 · 편집 · 파일 받기 · 내보내기(docs/guides/demo-app.md). 캔버스의 상태는 화면의 글자(오브젝트 수 ·
 * 채널 값 · 상태 덮개)와 캔버스 픽셀로 본다.
 */

interface TwinFile {
  name: string;
  document: {nodes: {source: {kind: string; builderId?: string}}[]};
  bindings: unknown[];
  scenarios: unknown[];
}

/** 씬 파일을 놓아 연다. */
async function openLine(page: Page) {
  await page.goto('/');
  await dropFiles(page, [fixture('line.twin.json')]);
  await expect(page.getByText('씬을 열었습니다: E2E line')).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
}

async function startEmpty(page: Page) {
  await page.goto('/');
  await page.getByRole('button', {name: '빈 씬으로 시작'}).click();
  await expect(page.getByText('오브젝트 (0)')).toBeVisible();
}

/** 편집기의 씬 트리 머리(`오브젝트 (n)`)가 세는 노드 수. */
async function objectCount(page: Page): Promise<number> {
  const text = await page.getByText(/^오브젝트 \(\d+\)$/).innerText();
  return Number(/\((\d+)\)/.exec(text)?.[1]);
}

/**
 * 캔버스가 무엇이든 그렸는가. 화면을 찍어 2D 캔버스에 다시 그리고 서로 다른 색의 수를 센다(WebGL 캔버스는 그린 뒤
 * 버퍼를 비우므로 직접 읽지 못한다).
 */
async function canvasColors(
  page: Page,
  canvas: Locator = page.locator('canvas').first()
) {
  const shot = (await canvas.screenshot()).toString('base64');
  return page.evaluate(async base64 => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const board = document.createElement('canvas');
    board.width = image.width;
    board.height = image.height;
    const context = board.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const {data} = context.getImageData(0, 0, image.width, image.height);
    const colors = new Set<number>();
    for (let index = 0; index < data.length; index += 16) {
      colors.add((data[index] << 16) | (data[index + 1] << 8) | data[index + 2]);
    }
    return colors.size;
  }, shot);
}

async function exportScene(page: Page): Promise<{file: TwinFile; path: string}> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name: '내보내기'}).click();
  const path = await (await download).path();
  return {file: JSON.parse(readFileSync(path, 'utf8')) as TwinFile, path};
}

async function openValues(page: Page) {
  await page.getByRole('button', {name: '채널 값'}).click();
  await expect(page.getByRole('slider').first()).toBeVisible();
}

test('1 shows the drop hint and the sample cards', async ({page}) => {
  await page.goto('/');
  await expect(page.getByText(/끌어다 놓으면/)).toBeVisible();
  const samples = page.getByRole('region', {name: '견본으로 해 보기'});
  await expect(samples.getByRole('listitem')).toHaveCount(3);
  await expect(
    samples.getByRole('button', {name: /Small production line/})
  ).toBeVisible();
});

test('2 opens a sample scene, draws it and lists its channels', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: /Small production line/}).click();
  await expect(page.getByText('씬을 열었습니다: Small production line')).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await expect.poll(() => canvasColors(page), {timeout: 15_000}).toBeGreaterThan(20);

  await openValues(page);
  await expect(page.getByText('infeed.speed', {exact: true})).toBeVisible();
  await expect(page.getByText('tank.level', {exact: true})).toBeVisible();
});

test('3 moves a value with its slider and raises the alarm', async ({page}) => {
  await openLine(page);
  await openValues(page);
  await page.getByRole('slider').first().focus();
  await page.keyboard.press('End');

  await expect(page.getByText('3.0 m/s')).toBeVisible();
  await expect(page.getByText('주의 (1)')).toBeVisible();
});

test('4 runs a scenario over time and stops when paused', async ({page}) => {
  await openLine(page);
  await page.getByRole('button', {name: 'What-if'}).click();
  await expect(page.getByText('시뮬레이션', {exact: true})).toBeVisible();
  const clock = page.getByText(/^\d+:\d\d \/ 0:20$/);
  await page.getByRole('button', {name: '재생'}).click();
  await expect(clock).not.toHaveText('0:00 / 0:20');

  await page.getByRole('button', {name: '일시정지'}).click();
  const paused = await clock.innerText();
  await page.waitForTimeout(1500);
  await expect(clock).toHaveText(paused);

  await page.getByRole('button', {name: '실시간으로'}).click();
  await expect(page.getByText('실시간', {exact: true})).toBeVisible();
});

test('5 records values and replays the recording', async ({page}) => {
  await openLine(page);
  await page.getByRole('button', {name: '기록 시작'}).click();
  await openValues(page);
  await page.getByRole('slider').first().focus();
  for (let step = 0; step < 5; step++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(800);
  await page.getByRole('button', {name: /기록 중지/}).click();

  await page.getByRole('button', {name: '되감기'}).click();
  await expect(page.getByText('리플레이', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: '재생'}).click();
  await expect(page.getByRole('button', {name: '일시정지'})).toBeVisible();
});

test('6 adds equipment from the catalog with undo and redo', async ({page}) => {
  await startEmpty(page);
  await page.getByRole('textbox', {name: '에셋 검색'}).fill('벨트 컨베이어');
  await page
    .getByRole('button', {name: /벨트 컨베이어/})
    .first()
    .click();
  await expect.poll(() => objectCount(page)).toBe(1);
  await expect(page.getByText('저장하지 않은 변경')).toBeVisible();

  await page.getByRole('button', {name: '실행 취소'}).click();
  await expect.poll(() => objectCount(page)).toBe(0);
  await page.getByRole('button', {name: '다시 실행'}).click();
  await expect.poll(() => objectCount(page)).toBe(1);
});

test('7 edits the position and a builder parameter in the inspector', async ({
  page,
}) => {
  await startEmpty(page);
  await page.getByRole('textbox', {name: '에셋 검색'}).fill('벨트 컨베이어');
  await page
    .getByRole('button', {name: /벨트 컨베이어/})
    .first()
    .click();
  await expect.poll(() => objectCount(page)).toBe(1);

  const x = page.getByRole('spinbutton', {name: '위치 X'});
  await x.fill('2.5');
  await expect(x).toHaveValue('2.5');
  const length = page.getByLabel(/^길이/);
  await length.fill('8');
  await expect(length).toHaveValue('8');

  await page.getByRole('button', {name: '저장'}).click();
  await expect(page.getByText('저장하지 않은 변경')).toBeHidden();
  const {file} = await exportScene(page);
  expect(file.document.nodes[0]).toMatchObject({
    position: [2.5, expect.any(Number), expect.any(Number)],
    source: {builderId: 'conveyor-belt', params: expect.objectContaining({length: 8})},
  });
});

test('8 binds a channel to a slot and sees it in the viewer', async ({page}) => {
  await openLine(page);
  await page.getByRole('button', {name: '배치 편집'}).click();
  await page.getByRole('textbox', {name: '에셋 검색'}).fill('롤러 컨베이어');
  await page
    .getByRole('button', {name: /롤러 컨베이어/})
    .first()
    .click();
  await page.getByRole('tab', {name: /데이터 연결/}).click();
  await page.getByRole('button', {name: '추가'}).click();
  await page.getByRole('button', {name: '저장'}).click();
  await expect(page.getByText('저장하지 않은 변경')).toBeHidden();

  await page.getByRole('button', {name: '뷰어'}).click();
  await openValues(page);
  await expect(page.getByRole('slider')).toHaveCount(2);
  await expect(page.getByText('롤러 컨베이어', {exact: true})).toBeVisible();
  await page.getByRole('slider').first().focus();
  await page.keyboard.press('End');
  await expect(page.getByText('3.0 m/s')).toBeVisible();
});

test('9 imports a dropped GLB as a model node', async ({page}) => {
  await startEmpty(page);
  await dropFiles(page, [fixture('crate.glb')]);
  const dialog = page.getByRole('dialog', {name: 'GLB 모델 가져오기'});
  await expect(dialog.getByText('1 × 1 × 1 m')).toBeVisible();
  await dialog.getByRole('button', {name: '가져오기'}).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => objectCount(page)).toBe(1);
  await expect(page.getByText('crate', {exact: true}).first()).toBeVisible();
});

test('10 imports a dropped DXF as walls', async ({page}) => {
  await startEmpty(page);
  await dropFiles(page, [fixture('plan.dxf')]);
  const dialog = page.getByRole('dialog', {name: '평면도 가져오기'});
  await expect(dialog.getByText(/벽 \d+ · 문 1/)).toBeVisible();
  await dialog.getByRole('button', {name: '가져오기'}).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => objectCount(page)).toBeGreaterThan(3);
  await expect(page.getByText('Wall 1', {exact: true})).toBeVisible();
});

test('11 hangs a dropped picture on a display panel', async ({page}) => {
  await openLine(page);
  await dropFiles(page, [fixture('board.png')]);
  await expect(page.getByText('화면 그림에 더했습니다: board.png')).toBeVisible();
  await page.getByRole('button', {name: '배치 편집'}).click();
  await page.getByText('Panel 1', {exact: true}).click();
  await page.getByRole('tab', {name: /데이터 연결/}).click();
  await page.getByRole('button', {name: '추가'}).click();
  await page.getByRole('combobox', {name: '출처'}).click();
  await page.getByRole('option', {name: '화면 이미지'}).click();
  await page.getByRole('combobox', {name: '이미지'}).click();
  await page.getByRole('option', {name: /board/}).click();
  await page.getByRole('button', {name: '저장'}).click();
  await expect(page.getByText('저장하지 않은 변경')).toBeHidden();

  const {file} = await exportScene(page);
  expect(file.bindings).toContainEqual(
    expect.objectContaining({nodeId: 'panel-1', kind: 'screen_image'})
  );
  await expect(page.getByText(/들어가지 않습니다.*board/)).toBeVisible();
});

test('12 changes the view preset and walks in first person', async ({page}) => {
  await openLine(page);
  await page.getByRole('button', {name: '뷰'}).click();
  await page.getByRole('menuitem', {name: '위'}).click();
  await expect.poll(() => canvasColors(page)).toBeGreaterThan(20);

  await page.getByRole('button', {name: '현장 들어가기'}).click();
  // 헤드리스 Chromium 은 VR 헤드셋을 쓸 수 없다. 항목은 숨지 않고 꺼진다.
  await expect(
    page.getByRole('menuitem', {name: 'VR 헤드셋으로 들어가기'})
  ).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('menuitem', {name: '1인칭으로 들어가기'}).click();
  await expect(page.getByTestId('twin-immersive-overlay')).toBeVisible();
  await page.getByRole('button', {name: '현장에서 나가기'}).click();
  await expect(page.getByTestId('twin-immersive-overlay')).toBeHidden();
  await expect(page.getByRole('button', {name: '현장 들어가기'})).toBeVisible();
});

test('13 exports, reopens the file and fills the model from a dropped GLB', async ({
  page,
}) => {
  await openLine(page);
  await page.getByRole('button', {name: '배치 편집'}).click();
  await dropFiles(page, [fixture('crate.glb')]);
  await page
    .getByRole('dialog', {name: 'GLB 모델 가져오기'})
    .getByRole('button', {name: '가져오기'})
    .click();
  await expect.poll(() => objectCount(page)).toBe(4);
  await page.getByRole('button', {name: '저장'}).click();
  await expect(page.getByText('저장하지 않은 변경')).toBeHidden();

  const {file, path} = await exportScene(page);
  await expect(page.getByText(/들어가지 않습니다.*crate\.glb/)).toBeVisible();

  await page.getByRole('button', {name: '새 씬'}).click();
  await expect(page.getByText('오브젝트 (0)')).toBeVisible();
  await dropFiles(page, [
    {name: 'E2E line.twin.json', content: readFileSync(path, 'utf8')},
  ]);
  // 처음 연 때의 알림이 아직 남아 있을 수 있다.
  await expect(page.getByText('씬을 열었습니다: E2E line').last()).toBeVisible();
  const reopened = await exportScene(page);
  expect(reopened.file.document.nodes).toHaveLength(file.document.nodes.length);
  expect(reopened.file.bindings).toHaveLength(file.bindings.length);
  expect(reopened.file.scenarios).toHaveLength(file.scenarios.length);

  await dropFiles(page, [fixture('crate.glb')]);
  await expect(
    page.getByText('자리 표시였던 모델을 채웠습니다: crate.glb')
  ).toBeVisible();
});

test('14 opens a sample set with its models', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: /glTF Sample Assets/}).click();
  await expect(page.getByText('씬을 열었습니다: Public glTF models')).toBeVisible();
  await expect(
    page.getByText('자리 표시였던 모델을 채웠습니다: BoxAnimated.glb, Fox.glb')
  ).toBeVisible();
  await expect.poll(() => canvasColors(page), {timeout: 15_000}).toBeGreaterThan(20);

  // 씬이 열린 뒤에는 위 막대에서 다른 견본을 고른다.
  await page.getByRole('button', {name: '견본'}).click();
  await page
    .getByRole('dialog', {name: '견본'})
    .getByRole('button', {name: /From a floor plan/})
    .click();
  await expect(
    page.getByText('씬을 열었습니다: Workshop from a floor plan')
  ).toBeVisible();
});

test('16 keeps the page clickable after a model menu dialog closes', async ({page}) => {
  await startEmpty(page);
  await dropFiles(page, [fixture('crate.glb')]);
  const imported = page.getByRole('dialog', {name: 'GLB 모델 가져오기'});
  await imported.getByRole('button', {name: '가져오기'}).click();
  await expect(imported).toBeHidden();
  await expect.poll(() => objectCount(page)).toBe(1);
  await page.getByRole('tab', {name: '올린 모델'}).click();

  // 메뉴 항목이 대화상자를 연다. 대화상자를 닫은 뒤 body 에 pointer-events: none 이 남으면 다음 클릭이 닿지
  // 않는다(src/dependencies.test.ts).
  await page.getByRole('button', {name: 'crate', exact: true}).click();
  await page.getByRole('menuitem', {name: '이름 변경'}).click();
  const rename = page.getByRole('dialog', {name: '모델 이름 변경'});
  await rename.getByRole('textbox', {name: '이름'}).fill('상자');
  await rename.getByRole('button', {name: '저장'}).click();
  await expect(rename).toBeHidden();
  await page.getByRole('button', {name: '씬에 놓기'}).click({timeout: 5_000});
  await expect.poll(() => objectCount(page)).toBe(2);

  await page.getByRole('button', {name: '상자', exact: true}).click();
  await page.getByRole('menuitem', {name: '삭제'}).click();
  const confirm = page.getByRole('alertdialog', {name: '모델을 삭제하시겠습니까?'});
  await confirm.getByRole('button', {name: '취소'}).click();
  await expect(confirm).toBeHidden();
  await page.getByRole('button', {name: '씬에 놓기'}).click({timeout: 5_000});
  await expect.poll(() => objectCount(page)).toBe(3);
});

test('17 closes only the open list when Escape is pressed in a dialog', async ({
  page,
}) => {
  await startEmpty(page);
  await dropFiles(page, [fixture('crate.glb')]);
  const dialog = page.getByRole('dialog', {name: 'GLB 모델 가져오기'});
  await expect(dialog.getByText('1 × 1 × 1 m')).toBeVisible();

  // 대화상자 안에서 연 선택 목록은 대화상자 위의 층이다. Escape 는 맨 위 층만 닫는다
  // (src/dependencies.test.ts).
  await dialog.getByRole('combobox', {name: '단위 배율'}).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();
  await expect(dialog).toHaveAttribute('data-state', 'open');
  await dialog.getByRole('button', {name: '가져오기'}).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => objectCount(page)).toBe(1);
});

test('18 draws a scene with a sky and a shadow-casting sun', async ({page}) => {
  // 하늘 노드의 해가 그림자를 드리운다. 그림자 맵을 그리는 경로는 이 건만 지난다(다른 견본에는 하늘이 없다).
  // 콘솔 경고는 `fixtures.ts` 가 실패로 본다.
  await page.goto('/');
  await dropFiles(page, [fixture('sky.twin.json')]);
  await expect(page.getByText('씬을 열었습니다: E2E sky')).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await expect.poll(() => canvasColors(page), {timeout: 15_000}).toBeGreaterThan(20);
});

// 씬 도구는 고른 것에 묶이지 않는다. 빈 씬에서 고르지 않고 벽을 그려 첫 노드를 만든다.
test('19 draws walls on an empty scene without selecting anything', async ({page}) => {
  await startEmpty(page);
  const tools = page.getByRole('toolbar', {name: '씬 도구'});
  await expect(tools).toBeVisible();
  await expect(page.getByRole('toolbar', {name: '선택 도구'})).toHaveCount(0);

  await tools.getByRole('button', {name: '벽 그리기'}).click();
  await expect(page.getByRole('spinbutton', {name: '높이'})).toBeVisible();
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error('캔버스의 자리가 없다');
  }
  // 기본 시점은 바닥을 비스듬히 내려다본다. 가운데 줄의 두 점은 바닥에 닿는다.
  await canvas.click({position: {x: box.width * 0.35, y: box.height * 0.55}});
  await canvas.click({position: {x: box.width * 0.65, y: box.height * 0.55}});

  await expect.poll(() => objectCount(page)).toBe(1);
  await expect(page.getByText('저장하지 않은 변경')).toBeVisible();
  // 내보내기는 저장된 문서를 싣는다.
  await page.getByRole('button', {name: '저장'}).click();
  await expect(page.getByText('저장하지 않은 변경')).toBeHidden();
  const {file} = await exportScene(page);
  expect(file.document.nodes[0].source).toMatchObject({builderId: 'interior-wall'});
});

test('20 lays a floorplan picture under the walls and takes it up', async ({page}) => {
  await startEmpty(page);
  const tools = page.getByRole('toolbar', {name: '씬 도구'});
  const underlay = tools.getByRole('button', {name: '평면도 깔기'});
  await expect(underlay).toHaveAttribute('aria-pressed', 'false');

  const chooser = page.waitForEvent('filechooser');
  await underlay.click();
  await (await chooser).setFiles(fixture('board.png'));
  await expect(underlay).toHaveAttribute('aria-pressed', 'true');

  // 벽을 그릴 때 평면도의 폭을 맞춘다. 세로는 그림의 비율을 따른다.
  await tools.getByRole('button', {name: '벽 그리기'}).click();
  const width = page.getByRole('spinbutton', {name: '평면도 폭'});
  await expect(width).toHaveValue('20');
  await width.fill('30');
  await expect(width).toHaveValue('30');

  // 평면도는 문서에 남지 않는다 — 씬을 고치지 않는다.
  await expect(page.getByText('저장하지 않은 변경')).toBeHidden();
  await underlay.click();
  await expect(underlay).toHaveAttribute('aria-pressed', 'false');
  await expect(width).toBeHidden();
});

test('21 edits a scenario and deletes it', async ({page}) => {
  await openLine(page);
  await page.getByRole('button', {name: 'What-if'}).click();
  const picker = page.getByRole('combobox', {name: '기록 선택'});
  await expect(picker).toHaveText('Speed up');

  await page.getByRole('button', {name: '각본 편집'}).click();
  const editor = page.getByRole('dialog', {name: 'What-if 각본'});
  await expect(editor.getByLabel('이름')).toHaveValue('Speed up');
  await editor.getByLabel('이름').fill('Speed up twice');
  await editor.getByRole('button', {name: '저장'}).click();
  await expect(editor).toBeHidden();
  await expect(picker).toHaveText('Speed up twice');
  expect((await exportScene(page)).file.scenarios).toContainEqual(
    expect.objectContaining({name: 'Speed up twice'})
  );

  await page.getByRole('button', {name: '이 각본 삭제'}).click();
  const confirm = page.getByRole('dialog', {name: '각본 삭제'});
  await confirm.getByRole('button', {name: '삭제'}).click();
  await expect(confirm).toBeHidden();
  await expect(page.getByText('실시간', {exact: true})).toBeVisible();
  expect((await exportScene(page)).file.scenarios).toEqual([]);
});

test('22 deletes a recording and leaves the replay', async ({page}) => {
  await openLine(page);
  await page.getByRole('button', {name: '기록 시작'}).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', {name: /기록 중지/}).click();

  await page.getByRole('button', {name: '되감기'}).click();
  await expect(page.getByText('리플레이', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: '이 기록 삭제'}).click();
  const confirm = page.getByRole('dialog', {name: '기록 삭제'});
  await confirm.getByRole('button', {name: '삭제'}).click();
  await expect(confirm).toBeHidden();

  await expect(page.getByText('실시간', {exact: true})).toBeVisible();
  // 기록이 없으면 되감기 단추가 없다.
  await expect(page.getByRole('button', {name: '되감기'})).toHaveCount(0);
});

test.describe('catalog thumbnails', () => {
  // 썸네일은 GPU 가 있는 브라우저에서만 굽는다. 이 시험만 그런 브라우저로 둔다(fixtures 의 `fastWebGL`).
  test.use({fastWebGL: true});

  test('15 draws catalog thumbnails for the cards in view', async ({page}) => {
    await startEmpty(page);
    // 데모에는 구워 둔 썸네일이 없다. 파라메트릭 에셋은 이 브라우저가 그려 건다(blob 주소 · CSP `img-src blob:`).
    const cards = page
      .locator('aside')
      .filter({has: page.getByRole('textbox', {name: '에셋 검색'})})
      .locator('section button');
    const first = cards.first().locator('img');
    await expect(first).toHaveAttribute('src', /^blob:/, {timeout: 15_000});
    await expect
      .poll(() => first.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(256);
    await expect.poll(() => canvasColors(page, first)).toBeGreaterThan(20);

    // 화면에 들어온 카드만 굽는다. 맨 끝 카드로 건너뛰면 그 카드는 굽고, 한 번도 보이지 않은 가운데 카드는 굽지
    // 않는다(굽기는 선착순이라, 가운데 카드가 줄에 섰다면 끝 카드보다 먼저 구워졌다).
    const count = await cards.count();
    expect(count).toBeGreaterThan(100);
    await cards.last().scrollIntoViewIfNeeded();
    await expect(cards.last().locator('img')).toHaveAttribute('src', /^blob:/, {
      timeout: 15_000,
    });
    await expect(cards.nth(Math.floor(count / 2)).locator('img')).toHaveCount(0);
  });
});
