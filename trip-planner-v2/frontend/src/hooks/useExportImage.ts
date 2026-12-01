import { useState } from 'react';
import type { PlanRecord } from '../types';

export type ExportStatus = 'idle' | 'generating' | 'error';

export function useExportImage() {
  const [status, setStatus] = useState<ExportStatus>('idle');
  const [error, setError] = useState('');

  const exportImage = async (record: PlanRecord): Promise<boolean> => {
    setStatus('generating');
    setError('');
    try {
      const { exportPlanImage } = await import('../export/planImage');
      await exportPlanImage(record);
      setStatus('idle');
      return true;
    } catch (exportError) {
      setStatus('error');
      setError(exportError instanceof Error ? exportError.message : '导出图片失败');
      return false;
    }
  };

  return { status, error, exportImage };
}
