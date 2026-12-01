import { describe, expect, it } from 'vitest';
import {
  copyPlanTitle,
  defaultPlanTitle,
  normalizePlanTitle,
  validatePlanTitle,
} from './planTitle';
import type { TripPlan } from '../types';

const plan = {
  city: '上海',
  days: 3,
  nights: 2,
} as TripPlan;

const dayTrip = {
  city: '北京',
  days: 1,
  nights: 0,
} as TripPlan;

describe('plan title utils', () => {
  it('builds a default title with days and nights', () => {
    expect(defaultPlanTitle(plan)).toBe('上海 3 天 2 晚');
  });

  it('omits nights for a day trip', () => {
    expect(defaultPlanTitle(dayTrip)).toBe('北京 1 天');
  });

  it('trims titles and rejects empty or too long titles', () => {
    expect(normalizePlanTitle('  上海 3 天 2 晚  ')).toBe('上海 3 天 2 晚');
    expect(validatePlanTitle('   ')).toBe('方案标题不能为空');
    expect(validatePlanTitle('a'.repeat(61))).toBe('方案标题不能超过 60 个字符');
  });

  it('adds a copy suffix', () => {
    expect(copyPlanTitle('上海 3 天 2 晚')).toBe('上海 3 天 2 晚 副本');
  });

  it('truncates long titles when copying', () => {
    const copied = copyPlanTitle('a'.repeat(60));
    expect(copied).toHaveLength(60);
    expect(copied.endsWith(' 副本')).toBe(true);
  });
});
