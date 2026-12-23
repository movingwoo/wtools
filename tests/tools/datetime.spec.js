// 날짜 / 시간 도구 정밀 테스트.
// 로컬 시간 의존 결과가 결정적이 되도록 시간대를 서울로 고정한다.
import { test, expect, toolCases, openTool } from '../helpers.js';

test.use({ timezoneId: 'Asia/Seoul' });

const cases = [
  // Unix 타임스탬프
  { name: 'unix-time: 1970년 이전 음수 초', tool: 'unix-time', inputs: '-1', kv: { 'ISO 8601 (UTC)': '1969-12-31T23:59:59.000Z' } },
  {
    name: 'unix-time: 초 단위 타임스탬프', tool: 'unix-time', inputs: '1700000000',
    kv: {
      'Unix (초)': '1700000000', 'Unix (밀리초)': '1700000000000',
      'ISO 8601 (UTC)': '2023-11-14T22:13:20.000Z', '요일': '수요일', '연중 일수': '319일째',
    },
  },
  {
    name: 'unix-time: 밀리초 단위 타임스탬프', tool: 'unix-time', inputs: '1700000000000',
    kv: { 'ISO 8601 (UTC)': '2023-11-14T22:13:20.000Z', 'Unix (초)': '1700000000' },
  },
  {
    name: 'unix-time: 날짜 문자열 입력 (로컬 해석)', tool: 'unix-time', inputs: '2024-03-01 12:00',
    kv: { 'Unix (초)': '1709262000', 'ISO 8601 (UTC)': '2024-03-01T03:00:00.000Z' },
  },
  { name: 'unix-time: 인식 불가 입력은 에러', tool: 'unix-time', inputs: 'abc', htmlError: '인식할 수 없는 날짜/타임스탬프입니다.' },

  // 날짜-시간 형식 변환
  {
    name: 'datetime-format: 기본 패턴과 표준 형식', tool: 'datetime-format', inputs: '2024-01-15 14:30',
    kv: {
      '커스텀': '2024-01-15 14:30:00', 'ISO 8601': '2024-01-15T05:30:00.000Z',
      'Unix (초)': '1705296600', 'YYYYMMDD': '20240115',
    },
  },
  {
    name: 'datetime-format: 커스텀 패턴 토큰', tool: 'datetime-format',
    options: { '커스텀 패턴': 'YYYY년 M월 D일 dddd' }, inputs: '2024-01-15 14:30',
    kv: { '커스텀': '2024년 1월 15일 월요일' },
  },

  // Windows FILETIME
  { name: 'filetime: 원점', tool: 'filetime', inputs: '0', kv: { 'ISO 8601': '1601-01-01T00:00:00.000Z' } },
  { name: 'filetime: 대문자 Hex 접두사', tool: 'filetime', inputs: '0X2710', kv: { 'FILETIME (10진)': '10000', 'ISO 8601': '1601-01-01T00:00:00.001Z' } },
  {
    name: 'filetime: FILETIME → 날짜', tool: 'filetime', inputs: '133516656000000000',
    kv: { 'ISO 8601': '2024-02-06T04:00:00.000Z', 'Unix (초)': '1707192000' },
  },
  {
    name: 'filetime: 날짜 → FILETIME', tool: 'filetime', inputs: '2024-02-06T04:00:00Z',
    kv: { 'FILETIME (10진)': '133516656000000000' },
  },

  // UTC ↔ 시간대 변환
  { name: 'utc-local: 명시한 오프셋 우선', tool: 'utc-local', options: { '입력 해석': 'utc' }, inputs: '2024-07-02T18:10:20+09:00',
    kv: { 'UTC (UTC)': /9:10:20/, '뉴욕 (America\/New_York)': /5:10:20/ } },
  { name: 'utc-local: 날짜가 아닌 입력', tool: 'utc-local', inputs: 'abc', htmlError: '인식할 수 없는 날짜입니다.' },
  {
    name: 'utc-local: UTC 입력을 각 시간대로 표시', tool: 'utc-local',
    options: { '입력 해석': 'utc' }, inputs: '2024-01-15 12:00',
    kv: { 'UTC (UTC)': /12:00:00/, '서울 (Asia/Seoul)': /9:00:00/, '도쿄 (Asia/Tokyo)': /9:00:00/ },
  },

  // 날짜 계산기
  { name: 'date-calc: 없는 날짜를 다음 달로 넘기지 않는다', tool: 'date-calc', options: { '기준일': '2023-02-29' }, htmlError: /인식할 수 없는 날짜/ },
  { name: 'date-calc: 달 범위 오류', tool: 'date-calc', options: { '목표일 (차이 모드)': '2023-13-02' }, htmlError: /인식할 수 없는 날짜/ },
  {
    name: 'date-calc: 개월 더하기는 말일로 클램프 (윤년)', tool: 'date-calc',
    options: { '계산': 'add', '기준일': '2024-01-31', '더할 값 (± 가능)': 1, '단위': 'm' },
    kv: { '결과': '2024-02-29 (목)', 'ISO 8601': '2024-02-29' },
  },
  {
    name: 'date-calc: 년 더하기도 말일로 클램프', tool: 'date-calc',
    options: { '계산': 'add', '기준일': '2024-02-29', '더할 값 (± 가능)': 1, '단위': 'y' },
    kv: { '결과': '2025-02-28 (금)' },
  },
  {
    name: 'date-calc: 일 빼기', tool: 'date-calc',
    options: { '계산': 'add', '기준일': '2024-03-01', '더할 값 (± 가능)': -30, '단위': 'd' },
    kv: { '결과': '2024-01-31 (수)' },
  },
  {
    name: 'date-calc: 두 날짜 차이 / D-day / 영업일', tool: 'date-calc',
    options: { '계산': 'diff', '기준일': '2024-01-01', '목표일 (차이 모드)': '2024-12-31' },
    kv: {
      'D-day': 'D-365', '일수 차이': '365일', '주 단위': '52주 1일',
      '달력 기준': '0년 11개월 30일', '영업일 (주말 제외)': '261일',
    },
  },
];

toolCases('datetime', cases);

test.describe('미국 동부 시간대', () => {
  test.use({ timezoneId: 'America/New_York' });
  toolCases('datetime', [
    { name: 'unix-time: 서머타임 중 자정의 연중 일수', tool: 'unix-time', inputs: '2024-07-01T00:00:00-04:00', kv: { '연중 일수': '183일째' } },
  ]);
});

test('stopwatch: 카운트다운 일시정지·재개·리셋', async ({ page }) => {
  await page.clock.install();
  await openTool(page, 'stopwatch');
  const body = page.locator('.tool-body');
  const actions = body.locator('.btn-row').last();
  const display = body.locator('.big-time').last();
  await body.getByLabel('분', { exact: true }).fill('1');
  await body.getByLabel('초', { exact: true }).fill('5');
  await actions.getByText('리셋').click();
  await expect(display).toHaveText('01:05');
  await actions.getByText('시작').click();
  await page.clock.fastForward(3000);
  await actions.getByText('일시정지').click();
  const paused = await display.innerText();
  expect(paused).toMatch(/^01:0[12]$/);
  await page.clock.fastForward(3000);
  await expect(display).toHaveText(paused);
  await actions.getByText('재개').click();
  await page.clock.fastForward(5000);
  await expect(display).toHaveText(/^00:5[56]$/);
  await actions.getByText('리셋').click();
  await expect(display).toHaveText('01:05');
});

test('stopwatch: 시작·정지·랩·리셋과 라우트 이탈 정리', async ({ page }) => {
  await page.addInitScript(() => {
    const nativeSetInterval = window.setInterval;
    const nativeClearInterval = window.clearInterval;
    const active = new Set();
    window.__wtoolsTestIntervals = active;
    window.setInterval = (handler, timeout, ...args) => {
      const id = nativeSetInterval(handler, timeout, ...args);
      active.add(id);
      return id;
    };
    window.clearInterval = (id) => {
      active.delete(id);
      nativeClearInterval(id);
    };
  });
  await openTool(page, 'stopwatch');

  const body = page.locator('#content .tool-body');
  const display = body.locator('.big-time').first();
  const actions = body.locator('.btn-row').first();

  await actions.getByRole('button', { name: '시작', exact: true }).click();
  await expect(actions.getByRole('button', { name: '정지', exact: true })).toBeVisible();
  await expect.poll(() => display.textContent()).not.toBe('00:00:00.00');
  expect(await page.evaluate(() => window.__wtoolsTestIntervals.size)).toBe(1);

  await actions.getByRole('button', { name: '정지', exact: true }).click();
  const paused = await display.textContent();
  await page.waitForTimeout(100);
  await expect(display).toHaveText(paused);

  await actions.getByRole('button', { name: '랩', exact: true }).click();
  await expect(body.locator('.mono')).toHaveText(`랩 1: ${paused}`);
  await actions.getByRole('button', { name: '리셋', exact: true }).click();
  await expect(display).toHaveText('00:00:00.00');
  await expect(body.locator('.mono')).toHaveCount(0);

  await actions.getByRole('button', { name: '시작', exact: true }).click();
  expect(await page.evaluate(() => window.__wtoolsTestIntervals.size)).toBe(1);
  await openTool(page, 'base64');
  await expect.poll(() => page.evaluate(() => window.__wtoolsTestIntervals.size)).toBe(0);
});
