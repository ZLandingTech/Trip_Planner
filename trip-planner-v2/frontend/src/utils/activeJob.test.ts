import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearActiveJob,
  getActiveJob,
  setActiveJob,
} from './activeJob';

const job = {
  jobId: 'job-1',
  city: '上海',
  startDate: '2026-12-01',
  endDate: '2026-12-03',
  createdAt: Date.now(),
};

describe('active job storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('stores and reads an active job', () => {
    setActiveJob(job);

    expect(getActiveJob()).toEqual(job);
  });

  it('clears an expired job', () => {
    setActiveJob({ ...job, createdAt: Date.now() - 31 * 60 * 1000 });

    expect(getActiveJob()).toBeNull();
    expect(localStorage.getItem('trip_planner_active_job')).toBeNull();
  });

  it('clears invalid data', () => {
    localStorage.setItem('trip_planner_active_job', 'not-json');

    expect(getActiveJob()).toBeNull();
  });

  it('clears the active job explicitly', () => {
    setActiveJob(job);
    clearActiveJob();

    expect(getActiveJob()).toBeNull();
  });
});
