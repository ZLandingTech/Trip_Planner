import type { Attraction, Reservation } from '../types';

interface Props {
  candidates: Attraction[];
  plannedIds: Set<string>;
}

const reservationLabel: Record<Reservation, string> = {
  recommended: '建议预约',
  not_required: '无需预约',
  unknown: '未知',
};

const reservationClass: Record<Reservation, string> = {
  recommended: 'warn',
  not_required: 'ok',
  unknown: 'neutral',
};

export default function CandidateList({ candidates, plannedIds }: Props) {
  if (candidates.length === 0) {
    return <p className="muted">正在搜索景点，候选结果会陆续出现。</p>;
  }

  return (
    <div className="candidate-list">
      {candidates.map((item) => (
        <div className="candidate-card" key={item.poi_id}>
          <div className="candidate-title">
            <span>{item.name}</span>
            <span>
              {plannedIds.has(item.poi_id) && <span className="tag ok">已加入</span>}
              <span className={`tag ${reservationClass[item.reservation]}`}>
                {reservationLabel[item.reservation]}
              </span>
            </span>
          </div>
          <div className="candidate-meta">
            {item.category && <span>{item.category}</span>}
            <span>参考门票 ¥{item.ticket_price ?? '未知'}</span>
            <span>建议游玩 {item.duration_minutes} 分钟</span>
            {item.highlight && <span>{item.highlight}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}
