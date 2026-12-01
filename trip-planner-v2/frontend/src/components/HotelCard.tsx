import type { TripPlan } from '../types';

interface Props {
  plan: TripPlan;
}

export default function HotelCard({ plan }: Props) {
  const hotel = plan.hotel;
  if (!hotel) {
    return null;
  }

  const total = hotel.estimated_cost * plan.nights;

  return (
    <div className="hotel-card">
      <div className="hotel-head">
        <strong>{hotel.name}</strong>
        {hotel.rating != null && <span className="muted">参考评分 {hotel.rating}</span>}
      </div>
      <div className="hotel-meta">
        {hotel.address && <span>地址：{hotel.address}</span>}
        {hotel.distance && <span>{hotel.distance}</span>}
        {hotel.hotel_type && <span>类型：{hotel.hotel_type}</span>}
      </div>
      <div className="hotel-price">
        参考价格 ¥{hotel.estimated_cost}/晚 · {plan.nights} 晚 · 住宿预算 ¥{total}
        {hotel.price_range && <span className="muted">（{hotel.price_range}）</span>}
      </div>
    </div>
  );
}
