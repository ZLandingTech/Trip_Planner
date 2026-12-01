import { useCallback, useEffect, useState } from 'react';
import type { PlanEntry } from '../types';
import { listPlanEntries } from '../storage/plans';

export function usePlans() {
  const [entries, setEntries] = useState<PlanEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setEntries(await listPlanEntries());
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : '无法读取本地方案');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { entries, loading, error, reload };
}
