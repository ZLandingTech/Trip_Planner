import type { TripPlan } from '../types';

export const MAX_PLAN_TITLE_LENGTH = 60;

export function defaultPlanTitle(plan: TripPlan): string {
  return plan.nights > 0
    ? `${plan.city} ${plan.days} 天 ${plan.nights} 晚`
    : `${plan.city} ${plan.days} 天`;
}

export function normalizePlanTitle(title: string): string {
  return title.trim();
}

export function validatePlanTitle(title: string): string | null {
  const normalized = normalizePlanTitle(title);
  if (!normalized) {
    return '方案标题不能为空';
  }
  if (normalized.length > MAX_PLAN_TITLE_LENGTH) {
    return `方案标题不能超过 ${MAX_PLAN_TITLE_LENGTH} 个字符`;
  }
  return null;
}

export function copyPlanTitle(title: string): string {
  const normalized = normalizePlanTitle(title);
  const suffix = ' 副本';
  if (normalized.length + suffix.length <= MAX_PLAN_TITLE_LENGTH) {
    return `${normalized}${suffix}`;
  }
  return `${normalized.slice(0, MAX_PLAN_TITLE_LENGTH - suffix.length)}${suffix}`;
}
