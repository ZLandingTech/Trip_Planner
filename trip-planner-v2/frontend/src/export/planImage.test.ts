import { describe, expect, it } from 'vitest';
import type { TripPlan } from '../types';
import { buildExportFileName } from './planImage';

const plan = {
  city: '上海',
  start_date: '2026-12-01',
} as TripPlan;

describe('plan export file name', () => {
  it('uses city and start date', () => {
    expect(buildExportFileName(plan)).toBe('trip-planner-上海-2026-12-01.png');
  });

  it('removes characters that are invalid in file names', () => {
    expect(buildExportFileName({ ...plan, city: '上海/苏州' })).toBe(
      'trip-planner-上海_苏州-2026-12-01.png',
    );
  });
});
