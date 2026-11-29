import type { Reservation, TripPlan } from '../types';
import { dayColors } from '../theme';

interface Props {
  plan: TripPlan;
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

export default function Itinerary({ plan }: Props) {
  return (
    <div className="itinerary">
      {plan.day_plans.map((day) => (
        <section
          className="day-block"
          key={day.day_index}
          style={{ borderLeftColor: dayColors[day.day_index % dayColors.length] }}
        >
          <div className="day-head">
            <span>
              Day {day.day_index + 1} · {day.date}
            </span>
            <span>¥{day.budget.total}</span>
          </div>

          {day.attractions.map((item) => (
            <div className="attraction-row" key={item.poi_id}>
              <span className="attraction-name">
                {item.name}
                <span className={`tag ${reservationClass[item.reservation]}`}>
                  {reservationLabel[item.reservation]}
                </span>
              </span>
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
