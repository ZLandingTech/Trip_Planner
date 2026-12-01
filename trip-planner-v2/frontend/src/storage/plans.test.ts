import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Attraction, PlanRecord, TripPlan } from '../types';
import {
  copyPlan,
  createPlanIfAbsent,
  deletePlan,
  getPlanRecord,
  listPlanEntries,
  PlanIncompatibleError,
  PlanNotFoundError,
  renamePlan,
  resetPlansDatabase,
  savePlan,
} from './plans';

const attraction: Attraction = {
  poi_id: 'a1',
  name: '故宫博物院',
  address: '北京',
  lng: 116.397,
  lat: 39.918,
  ticket_price: 60,
  reservation: 'recommended',
  duration_minutes: 180,
  highlight: '中轴线',
  description: '明清皇家宫殿',
  category: '历史文化',
  rating: 4.8,
};

const plan: TripPlan = {
  city: '北京',
  start_date: '2026-12-01',
  end_date: '2026-12-02',
  days: 2,
  nights: 1,
  day_plans: [
    {
      date: '2026-12-01',
      day_index: 0,
      description: '第一天',
      transportation: '公共交通',
      attractions: [attraction],
      meals: [],
      budget: { tickets: 60, meals: 0, transport: 20, hotels: 200, total: 280 },
    },
  ],
  total_budget: { tickets: 60, meals: 0, transport: 20, hotels: 200, total: 280 },
  hotel: null,
  weather_info: [],
  overall_suggestions: '',
};

function makeRecord(id: string, overrides: Partial<PlanRecord> = {}): PlanRecord {
  const now = Date.now();
  return {
    id,
    schema_version: 1,
    title: '北京 2 天 1 晚',
    created_at: now,
    updated_at: now,
    candidates: [attraction],
    plan,
    ...overrides,
  };
}

beforeEach(async () => {
  await resetPlansDatabase();
});

afterEach(async () => {
  await resetPlansDatabase();
});

describe('plan storage', () => {
  it('creates, lists and reads a plan', async () => {
    await createPlanIfAbsent(makeRecord('p1'));

    const entries = await listPlanEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0].status).toBe('ok');

    const record = await getPlanRecord('p1');
    expect(record.title).toBe('北京 2 天 1 晚');
    expect(record.plan.city).toBe('北京');
  });

  it('lists plans by updated time descending', async () => {
    await createPlanIfAbsent(makeRecord('p1', { updated_at: 100 }));
    await createPlanIfAbsent(makeRecord('p2', { updated_at: 200 }));

    const entries = await listPlanEntries();
    expect(entries.map((entry) => (entry.status === 'ok' ? entry.record.id : entry.id))).toEqual([
      'p2',
      'p1',
    ]);
  });

  it('does not overwrite an existing plan when creating by job id', async () => {
    await createPlanIfAbsent(makeRecord('p1', { title: '原标题' }));

    const existing = await createPlanIfAbsent(makeRecord('p1', { title: '新标题' }));

    expect(existing.title).toBe('原标题');
  });

  it('renames a plan and rejects invalid titles', async () => {
    await createPlanIfAbsent(makeRecord('p1'));

    const renamed = await renamePlan('p1', '  新标题  ');
    expect(renamed.title).toBe('新标题');
    expect(renamed.updated_at).toBeGreaterThanOrEqual(renamed.created_at);

    await expect(renamePlan('p1', '   ')).rejects.toThrow('方案标题不能为空');
    await expect(renamePlan('missing', '标题')).rejects.toBeInstanceOf(PlanNotFoundError);
  });

  it('copies a plan independently', async () => {
    const original = await createPlanIfAbsent(makeRecord('p1'));

    const copy = await copyPlan('p1');

    expect(copy.id).not.toBe(original.id);
    expect(copy.title).toBe('北京 2 天 1 晚 副本');
    expect(copy.plan).not.toBe(original.plan);
    expect(copy.candidates).not.toBe(original.candidates);

    copy.plan.city = '上海';
    await savePlan(copy);

    const originalAgain = await getPlanRecord('p1');
    expect(originalAgain.plan.city).toBe('北京');
  });

  it('deletes a plan', async () => {
    await createPlanIfAbsent(makeRecord('p1'));

    await deletePlan('p1');

    expect(await listPlanEntries()).toEqual([]);
    await expect(getPlanRecord('p1')).rejects.toBeInstanceOf(PlanNotFoundError);
  });

  it('marks unsupported records as incompatible', async () => {
    await createPlanIfAbsent(makeRecord('seed'));
    await deletePlan('seed');

    const db = await openDB('trip-planner', 1);
    try {
      await db.put('plans', {
        id: 'bad',
        schema_version: 2,
        title: '旧方案',
        created_at: 1,
        updated_at: 1,
        candidates: [],
        plan: { day_plans: [] },
      });
    } finally {
      db.close();
    }

    const entries = await listPlanEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0].status).toBe('incompatible');
    if (entries[0].status === 'incompatible') {
      expect(entries[0].reason).toContain('不支持的方案版本');
    }

    await expect(getPlanRecord('bad')).rejects.toBeInstanceOf(PlanIncompatibleError);
  });
});
