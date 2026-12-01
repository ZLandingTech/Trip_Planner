import { useCallback, useEffect, useState } from 'react';
import type { PlanRecord } from '../types';
import {
  getPlanRecord,
  PlanIncompatibleError,
  PlanNotFoundError,
} from '../storage/plans';

export type PlanLoadError = 'not_found' | 'incompatible' | 'storage';

export function usePlan(planId: string | undefined) {
  const [record, setRecord] = useState<PlanRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlanLoadError | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const reload = useCallback(async () => {
    if (!planId) {
      setRecord(null);
      setError('not_found');
      setErrorMessage('缺少方案编号');
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      setRecord(await getPlanRecord(planId));
      setError(null);
      setErrorMessage('');
    } catch (loadError) {
      setRecord(null);
      if (loadError instanceof PlanNotFoundError) {
        setError('not_found');
      } else if (loadError instanceof PlanIncompatibleError) {
        setError('incompatible');
      } else {
        setError('storage');
      }
      setErrorMessage(loadError instanceof Error ? loadError.message : '无法读取本地方案');
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { record, loading, error, errorMessage, reload };
}
