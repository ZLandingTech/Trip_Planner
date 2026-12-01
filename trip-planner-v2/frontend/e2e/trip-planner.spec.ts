import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-user-id',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

const jsonHeaders = {
  ...corsHeaders,
  'content-type': 'application/json',
};

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3Q6wAAAABJRU5ErkJggg==',
  'base64',
);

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
  {
    poi_id: 'p4',
    name: '外滩',
    address: '中山东一路',
    lng: 121.46,
    lat: 31.22,
    ticket_price: 0,
    reservation: 'not_required',
    duration_minutes: 90,
    highlight: '江景',
    description: '外滩观景步道',
    category: '风景名胜',
    rating: 4.7,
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
        {
          type: 'breakfast',
          name: '早餐铺',
          cost: 20,
          address: '人民广场附近',
          description: '小笼包和豆浆',
        },
        { type: 'lunch', name: '午餐', cost: 50, address: '南京东路', description: '本帮菜' },
        { type: 'dinner', name: '晚餐', cost: 80 },
      ],
      budget: { tickets: 0, meals: 150, transport: 20, hotels: 520, total: 690 },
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
      budget: { tickets: 0, meals: 160, transport: 20, hotels: 0, total: 180 },
    },
  ],
  total_budget: { tickets: 0, meals: 310, transport: 40, hotels: 520, total: 870 },
  hotel: {
    poi_id: 'h1',
    name: '上海外滩舒适型酒店',
    address: '黄浦区中山东一路',
    lng: 121.52,
    lat: 31.28,
    price_range: '400-600',
    rating: 4.6,
    distance: '距上海博物馆约 1.2 km',
    hotel_type: '舒适型酒店',
    estimated_cost: 520,
  },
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
  mapSnapshotFail?: boolean;
}

async function mockApi(page: Page, options: MockOptions = {}) {
  let getCount = 0;
  let failed = options.failFirst ?? false;
  const captured: { create?: unknown; mapSnapshot?: unknown } = {};

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());

    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }

    if (request.method() === 'POST' && url.pathname === '/api/map-snapshot') {
      captured.mapSnapshot = request.postDataJSON();
      if (options.mapSnapshotFail) {
        await route.fulfill({
          status: 502,
          headers: jsonHeaders,
          body: JSON.stringify({
            code: 'MAP_SNAPSHOT_FAILED',
            message: '高德静态地图失败',
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: { ...corsHeaders, 'content-type': 'image/png' },
        body: TINY_PNG,
      });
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
  await page.getByText('经济型', { exact: true }).click();
  await page.locator('.ant-select-item-option[title="舒适型"]').click();
  await page.getByText('经济', { exact: true }).click();
  await page.locator('.ant-select-item-option[title="舒适"]').click();
  await page.locator('textarea').fill('不想走太多路');
  await page.getByRole('button', { name: '生成行程' }).click();

  await expect(page).toHaveURL(/\/plans\/job-e2e/);
  await expect(
    page.getByRole('heading', { level: 4, name: '上海 2 天 1 晚' }),
  ).toBeVisible();
  await expect(page.locator('.day-block').first()).toBeVisible();
  await expect(page.locator('.budget-panel')).toBeVisible();
  await expect(page.getByText('¥870').first()).toBeVisible();
  await expect(page.getByText('总体建议')).toBeVisible();
  await expect(page.locator('.weather-box')).toBeVisible();
  await expect(page.locator('.hotel-card')).toContainText('上海外滩舒适型酒店');
  await expect(page.locator('.hotel-card')).toContainText('住宿预算 ¥520');
  await expect(page.locator('.budget-panel')).toContainText('住宿');
  await expect(page.locator('.budget-panel')).toContainText('¥520');
  await expect(page.locator('.day-block').first()).toContainText('地址：人民广场附近');
  await expect(page.locator('.day-block').first()).toContainText('小笼包和豆浆');

  await page.reload();
  await expect(
    page.getByRole('heading', { level: 4, name: '上海 2 天 1 晚' }),
  ).toBeVisible();
  await expect(page.locator('.hotel-card')).toContainText('上海外滩舒适型酒店');

  await page.getByRole('link', { name: '我的方案' }).click();
  await expect(page).toHaveURL(/\/plans$/);
  await expect(page.locator('.plan-item')).toHaveCount(1);
  await expect(page.getByText('上海 2 天 1 晚')).toBeVisible();

  const search = page.locator('input[placeholder="搜索方案标题"]');
  await search.fill('北京');
  await expect(page.getByText('没有匹配的方案。')).toBeVisible();
  await search.fill('上海');
  await expect(page.locator('.plan-item')).toHaveCount(1);

  await page.getByRole('button', { name: '展开方案' }).click();
  await expect(page.locator('.plan-body')).toContainText('上海外滩舒适型酒店');

  await page.getByRole('button', { name: '重命名' }).click();
  await page.locator('.ant-modal input').fill('上海周末');
  await page.locator('.ant-modal').getByRole('button', { name: /保\s*存/ }).click();
  await expect(page.getByText('上海周末')).toBeVisible();

  await page.reload();
  await expect(page.getByText('上海周末')).toBeVisible();

  await page.getByRole('button', { name: /复\s*制/ }).click();
  await expect(page.locator('.plan-item')).toHaveCount(2);
  await expect(page.getByText('上海周末 副本')).toBeVisible();

  const copyItem = page.locator('.plan-item').filter({ hasText: '上海周末 副本' });
  await copyItem.getByRole('button', { name: /删\s*除/ }).click();
  await page
    .locator('.ant-modal-confirm')
    .getByRole('button', { name: /删\s*除/ })
    .click();
  await expect(page.locator('.plan-item')).toHaveCount(1);
  await expect(page.getByText('上海周末 副本')).toHaveCount(0);

  await page.getByRole('button', { name: '打开方案' }).click();
  await expect(page).toHaveURL(/\/plans\/job-e2e$/);
  await expect(page.locator('.day-block').first()).toBeVisible();
  await page.locator('.day-block').first().click();
  await expect(page.locator('.day-block').first()).toHaveClass(/active/);

  const firstDay = page.locator('.day-block').first();
  await expect(firstDay.locator('.attraction-name').first()).toContainText('上海博物馆');
  await firstDay
    .locator('.attraction-row')
    .nth(1)
    .locator('.drag-handle')
    .dragTo(firstDay.locator('.attraction-row').nth(0));
  await expect(firstDay.locator('.attraction-name').first()).toContainText('上海人民广场');

  await page.reload();
  await expect(firstDay.locator('.attraction-name').first()).toContainText('上海人民广场');
  await expect(page.locator('.day-block').nth(1).locator('.remove-attraction')).toBeDisabled();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出图片' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('trip-planner-上海-2026-12-01.png');
  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();
  const image = await readFile(downloadPath as string);
  expect(image.subarray(1, 4).toString()).toBe('PNG');
  expect(image.length).toBeGreaterThan(1000);

  const snapshot = captured.mapSnapshot as {
    width: number;
    height: number;
    scale: number;
    markers: unknown[];
    paths: unknown[];
  };
  expect(snapshot.width).toBe(528);
  expect(snapshot.height).toBe(280);
  expect(snapshot.scale).toBe(2);
  expect(snapshot.markers).toHaveLength(4);
  expect(snapshot.paths).toHaveLength(1);

  expect(captured.create).toEqual({
    city: '上海',
    start_date: '2026-12-01',
    end_date: '2026-12-02',
    transportation: '公共交通',
    preferences: ['历史文化'],
    free_text_input: '不想走太多路',
    hotel_level: '舒适型',
    dining_level: '舒适',
  });
});

test('地图增删景点和每日联动', async ({ page }) => {
  test.setTimeout(60000);
  await mockApi(page);
  // 允许地图瓦片加载，确保 map complete 后 setFitView 生效。
  await page.goto('/trips/job-e2e');
  await expect(page).toHaveURL(/\/plans\/job-e2e/);
  await expect(page.locator('.map-marker.candidate')).toHaveCount(1, { timeout: 20000 });
  await expect(page.locator('.map-marker.planned')).toHaveCount(3);

  const clickMarkerDot = async (dots: Locator) => {
    const count = await dots.count();
    for (let index = 0; index < count; index += 1) {
      const dot = dots.nth(index);
      const box = await dot.boundingBox();
      if (!box) {
        continue;
      }
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const isTop = await page.evaluate(
        ({ pointX, pointY }) =>
          Boolean(document.elementFromPoint(pointX, pointY)?.classList.contains('map-marker')),
        { pointX: x, pointY: y },
      );
      if (isTop) {
        await page.mouse.click(x, y);
        return;
      }
    }
    throw new Error('没有可点击的地图标记');
  };

  await clickMarkerDot(page.locator('.map-marker.candidate'));
  await expect(page.locator('.selection-card')).toBeVisible();
  await page.getByRole('button', { name: '加入行程' }).click();
  await expect(page.locator('.map-marker.planned')).toHaveCount(4);
  await expect(page.locator('.map-marker.candidate')).toHaveCount(0);

  await clickMarkerDot(page.locator('.map-marker.planned'));
  await expect(page.locator('.selection-card')).toBeVisible();
  await page.getByRole('button', { name: '从行程移除' }).click();
  await expect(page.locator('.map-marker.planned')).toHaveCount(3);
  await expect(page.locator('.map-marker.candidate')).toHaveCount(1);

  const day2 = page.locator('.day-block').nth(1);
  await day2.click();
  await expect(day2).toHaveClass(/active/);
  await page.locator('.map-pane').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);

  const lastAttraction = page
    .locator('.amap-marker')
    .filter({ hasText: '南京路步行街' })
    .locator('.map-marker.planned');
  await expect(lastAttraction).toHaveCount(1);
  await clickMarkerDot(lastAttraction);
  await expect(page.locator('.selection-card')).toBeVisible();
  await page.getByRole('button', { name: '从行程移除' }).click();
  await expect(page.getByText('每天至少保留 1 个景点')).toBeVisible();
  await expect(page.locator('.map-marker.planned')).toHaveCount(3);
});

test('导出图片失败显示错误', async ({ page }) => {
  await mockApi(page, { mapSnapshotFail: true });
  await blockMap(page);

  await page.goto('/trips/job-e2e');
  await expect(page).toHaveURL(/\/plans\/job-e2e/);
  await expect(page.getByRole('button', { name: '导出图片' })).toBeVisible();

  await page.getByRole('button', { name: '导出图片' }).click();

  await expect(page.getByText('导出图片失败')).toBeVisible();
});

test('离开任务页后首页可继续查看', async ({ page }) => {
  await mockApi(page);
  await blockMap(page);

  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem(
      'trip_planner_active_job',
      JSON.stringify({
        jobId: 'job-e2e',
        city: '上海',
        startDate: '2026-12-01',
        endDate: '2026-12-02',
        createdAt: Date.now(),
      }),
    );
  });
  await page.reload();

  await expect(page.getByText('有一个行程任务未查看')).toBeVisible();
  await page.getByRole('button', { name: '继续查看' }).click();
  await expect(page).toHaveURL(/\/trips\/job-e2e/);
  await expect(page).toHaveURL(/\/plans\/job-e2e/);
  await expect(page.locator('.day-block').first()).toBeVisible();
});

test('规划失败显示错误和重新生成，重试后恢复', async ({ page }) => {
  await mockApi(page, { failFirst: true });
  await blockMap(page);

  await page.goto('/trips/job-e2e');

  await expect(page.getByText('行程生成失败')).toBeVisible();
  await expect(page.getByText('模型返回了无效 JSON')).toBeVisible();

  await page.getByRole('button', { name: '重新生成' }).click();

  await expect(page).toHaveURL(/\/plans\/job-e2e/);
  await expect(
    page.getByRole('heading', { level: 4, name: '上海 2 天 1 晚' }),
  ).toBeVisible();
  await expect(page.locator('.day-block').first()).toBeVisible();
});

test('目标城市必填', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: '生成行程' }).click();
  await expect(page.getByText('请输入目标城市')).toBeVisible();
});
