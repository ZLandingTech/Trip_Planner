const ACTIVE_JOB_KEY = 'trip_planner_active_job';
const ACTIVE_JOB_TTL_MS = 30 * 60 * 1000;

export interface ActiveJob {
  jobId: string;
  city: string;
  startDate: string;
  endDate: string;
  createdAt: number;
}

export function setActiveJob(job: ActiveJob): void {
  localStorage.setItem(ACTIVE_JOB_KEY, JSON.stringify(job));
}

export function getActiveJob(): ActiveJob | null {
  const raw = localStorage.getItem(ACTIVE_JOB_KEY);
  if (!raw) {
    return null;
  }
  try {
    const job = JSON.parse(raw) as Partial<ActiveJob>;
    if (
      typeof job.jobId !== 'string' ||
      typeof job.city !== 'string' ||
      typeof job.startDate !== 'string' ||
      typeof job.endDate !== 'string' ||
      typeof job.createdAt !== 'number'
    ) {
      clearActiveJob();
      return null;
    }
    if (Date.now() - job.createdAt > ACTIVE_JOB_TTL_MS) {
      clearActiveJob();
      return null;
    }
    return job as ActiveJob;
  } catch {
    clearActiveJob();
    return null;
  }
}

export function clearActiveJob(): void {
  localStorage.removeItem(ACTIVE_JOB_KEY);
}
