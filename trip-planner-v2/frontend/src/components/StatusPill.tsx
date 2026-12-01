import type { JobStatus } from '../types';

interface Props {
  status: JobStatus;
  progress: number;
  candidateCount: number;
}

const steps = ['搜索景点', '规划行程', '完成'];

function activeStep(status: JobStatus): number {
  if (status === 'planning') return 1;
  if (status === 'done') return 2;
  return 0;
}

export default function StatusPill({ status, progress, candidateCount }: Props) {
  if (status === 'done') {
    return null;
  }

  const active = activeStep(status);
  const label = status === 'failed' ? '生成失败' : `进行中 · ${progress}%`;

  return (
    <div className="status-pill" role="status">
      <span className="status-summary">
        {label} · 已找到 {candidateCount} 个景点
      </span>
      <span className="status-steps">
        {steps.map((step, index) => (
          <span
            key={step}
            className={`status-step${index === active ? ' active' : ''}`}
          >
            {step}
          </span>
        ))}
      </span>
      {status === 'planning' && (
        <span className="status-hint">规划通常需要 2–5 分钟，请保持页面打开</span>
      )}
    </div>
  );
}
