import type { Reservation, TripPlan } from '../types';
import { dayColors } from '../theme';

interface Props {
  plan: TripPlan;
  activeDay: number | null;
  onDayClick: (dayIndex: number) => void;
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

const mealLabel: Record<string, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
};

export default function Itinerary({ plan, activeDay, onDayClick }: Props) {
  return (
    <div className="itinerary">
      {plan.day_plans.map((day) => (
        <section
          className={`day-block${activeDay === day.day_index ? ' active' : ''}`}
          key={day.day_index}
          style={{ borderLeftColor: dayColors[day.day_index % dayColors.length] }}
          role="button"
          tabIndex={0}
          title="点击在地图上查看这一天的景点"
          onClick={() => onDayClick(day.day_index)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onDayClick(day.day_index);
            }
          }}
        >
          <div className="day-head">
            <span>
              Day {day.day_index + 1} · {day.date}
            </span>
            <span>¥{day.budget.total}</span>
          </div>
          <div className="day-desc">{day.description}</div>
          <div className="day-transport">交通：{day.transportation}</div>

          {day.attractions.map((item) => (
            <div className="attraction-row" key={item.poi_id}>
              <div className="attraction-main">
                <span className="attraction-name">
                  {item.name}
                  <span className={`tag ${reservationClass[item.reservation]}`}>
                    {reservationLabel[item.reservation]}
                  </span>
                </span>
                <div className="attraction-meta">
                  {item.category && <span>{item.category}</span>}
                  {item.rating != null && <span>参考评分 {item.rating}</span>}
                  {item.description && <span>{item.description}</span>}
                </div>
              </div>
              <span className="muted">
                ¥{item.ticket_price ?? '未知'} · {item.duration_minutes} 分钟
              </span>
            </div>
          ))}

          <div className="meal-lines">
            {day.meals.map((meal) => (
              <div className="meal-line" key={`${meal.type}-${meal.name}`}>
                {mealLabel[meal.type] ?? meal.type}：{meal.name} · ¥{meal.cost}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
