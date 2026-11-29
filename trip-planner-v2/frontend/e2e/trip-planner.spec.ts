import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-user-id',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

const jsonHeaders = {
  ...corsHeaders,
  'content-type': 'application/json',
};

const candidates = [
  {
    poi_id: 'p1',
    name: '上海博物馆',
    address: '人民大道201号',
    lng: 121.475,
    lat: 31.229,
    ticket_price: 0,
    reservation: 'recommended',
    duration_minutes: 120,
    highlight: '古代艺术',
    description: '上海博物馆古代艺术馆藏',
    category: '历史文化',
    rating: 4.8,
  },
  {
    poi_id: 'p2',
    name: '上海人民广场',
    address: '人民大道',
    lng: 121.473,
    lat: 31.231,
    ticket_price: 0,
    reservation: 'not_required',
    duration_minutes: 60,
    highlight: null,
    description: '城市核心公共空间',
    category: '城市地标',
    rating: 4.5,
  },
  {
    poi_id: 'p3',
    name: '南京路步行街',
    address: '南京东路',
    lng: 121.481,
    lat: 31.235,
    ticket_price: 0,
    reservation: 'not_required',
    duration_minutes: 120,
    highlight: '商业街',
    description: '上海经典商业街',
    category: '购物',
    rating: 4.4,
  },
];

const plan = {
  city: '上海',
  start_date: '2026-12-01',
  end_date: '2026-12-02',
  days: 2,
  nights: 1,
  day_plans: [
    {
      date: '2026-12-01',
      day_index: 0,
      description: '人民广场周边城市文化',
      transportation: '公共交通',
      attractions: [candidates[0], candidates[1]],
      meals: [
        { type: 'breakfast', name: '早餐', cost: 20 },
        { type: 'lunch', name: '午餐', cost: 50 },
        { type: 'dinner', name: '晚餐', cost: 80 },
      ],
      budget: { tickets: 0, meals: 150, transport: 20, total: 170 },
    },
    {
      date: '2026-12-02',
      day_index: 1,
      description: '南京路购物与美食',
      transportation: '公共交通',
      attractions: [candidates[2]],
      meals: [
        { type: 'breakfast', name: '早餐', cost: 20 },
        { type: 'lunch', name: '午餐', cost: 60 },
        { type: 'dinner', name: '晚餐', cost: 80 },
      ],
      budget: { tickets: 0, meals: 160, transport: 20, total: 180 },
    },
  ],
  total_budget: { tickets: 0, meals: 310, transport: 40, total: 350 },
  weather_info: [
    {
      date: '2026-12-01',
      day_weather: '晴',
      night_weather: '多云',
      day_temp: 12,
      night_temp: 3,
      wind_direction: '北风',
      wind_power: '1-3级',
    },
  ],
  overall_suggestions: '12 月初早晚温差较大，12-02 缺少天气数据，请随时关注天气。',
};

interface MockOptions {
  failFirst?: boolean;
}

async function mockApi(page: Page, options: MockOptions = {}) {
  let getCount = 0;
  let failed = options.failFirst ?? false;
  const captured: { create?: unknown } = {};

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());

    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }

    if (request.method() === 'POST' && url.pathname === '/api/trips') {
      captured.create = request.postDataJSON();
      await route.fulfill({
        status: 202,
        headers: jsonHeaders,
        body: JSON.stringify({ job_id: 'job-e2e', status: 'queued' }),
      });
      return;
    }

    if (request.method() === 'POST' && url.pathname === '/api/trips/job-e2e/retry') {
      failed = false;
      getCount = 0;
      await route.fulfill({
        status: 202,
        headers: jsonHeaders,
        body: JSON.stringify({ job_id: 'job-e2e', status: 'planning' }),
      });
      return;
    }

    if (request.method() === 'GET' && url.pathname === '/api/trips/job-e2e') {
      if (failed) {
        await route.fulfill({
          status: 200,
          headers: jsonHeaders,
          body: JSON.stringify({
            job_id: 'job-e2e',
            status: 'failed',
            progress: 70,
            candidates,
            plan: null,
            error: { code: 'PLAN_FAILED', message: '模型返回了无效 JSON' },
          }),
        });
        return;
      }

      getCount += 1;
      if (getCount === 1) {
        await route.fulfill({
          status: 200,
          headers: jsonHeaders,
          body: JSON.stringify({
            job_id: 'job-e2e',
            status: 'searching',
            progress: 30,
            candidates,
            plan: null,
            error: null,
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        headers: jsonHeaders,
        body: JSON.stringify({
          job_id: 'job-e2e',
          status: 'done',
          progress: 100,
          candidates,
          plan,
          error: null,
        }),
      });
      return;
    }

    await route.fulfill({
      status: 404,
      headers: jsonHeaders,
      body: JSON.stringify({ code: 'JOB_NOT_FOUND', message: '任务不存在' }),
    });
  });

  return captured;
}

async function blockMap(page: Page) {
  await page.route('**/webapi.amap.com/**', (route) => route.abort());
  await page.route('**/*.is.autonavi.com/**', (route) => route.abort());
}

test('生成行程：候选、结果页和每日联动', async ({ page }) => {
  const captured = await mockApi(page);
  await blockMap(page);

  await page.goto('/');
  await page.locator('#city').fill('上海');
  const dateInputs = page.locator('.ant-picker-input input');
  await dateInputs.nth(0).fill('2026-12-01');
  await dateInputs.nth(0).press('Tab');
  await dateInputs.nth(1).fill('2026-12-02');
  await dateInputs.nth(1).press('Tab');
  await page.locator('label.ant-checkbox-wrapper').filter({ hasText: '历史文化' }).click();
  await page.locator('textarea').fill('不想走太多路');
  await page.getByRole('button', { name: '生成行程' }).click();

  await expect(page).toHaveURL(/\/trips\/job-e2e/);
  await expect(page.getByText('上海 · 2 天 1 晚')).toBeVisible();
  await expect(page.locator('.day-block').first()).toBeVisible();
  await expect(page.locator('.budget-panel')).toBeVisible();
  await expect(page.getByText('¥350').first()).toBeVisible();
  await expect(page.getByText('总体建议')).toBeVisible();
  await expect(page.locator('.weather-box')).toBeVisible();

  await page.locator('.day-block').first().click();
  await expect(page.locator('.day-block').first()).toHaveClass(/active/);

  expect(captured.create).toEqual({
    city: '上海',
    start_date: '2026-12-01',
    end_date: '2026-12-02',
    transportation: '公共交通',
    preferences: ['历史文化'],
    free_text_input: '不想走太多路',
  });
});

test('规划失败显示错误和重新生成，重试后恢复', async ({ page }) => {
  await mockApi(page, { failFirst: true });
  await blockMap(page);

  await page.goto('/trips/job-e2e');

  await expect(page.getByText('行程生成失败')).toBeVisible();
  await expect(page.getByText('模型返回了无效 JSON')).toBeVisible();

  await page.getByRole('button', { name: '重新生成' }).click();

  await expect(page.locator('.day-block').first()).toBeVisible();
  await expect(page.getByText('上海 · 2 天 1 晚')).toBeVisible();
});

test('目标城市必填', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: '生成行程' }).click();
  await expect(page.getByText('请输入目标城市')).toBeVisible();
});
