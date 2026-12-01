import { useState } from 'react';
import type { Attraction, Reservation, TripPlan } from '../types';
import { dayColors } from '../theme';

interface Props {
  plan: TripPlan;
  activeDay: number | null;
  onDayClick: (dayIndex: number) => void;
  onRemove?: (attraction: Attraction, dayIndex: number) => void;
  onReorder?: (dayIndex: number, fromIndex: number, toIndex: number) => void;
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

export default function Itinerary({ plan, activeDay, onDayClick, onRemove, onReorder }: Props) {
  const [dragSource, setDragSource] = useState<{ dayIndex: number; index: number } | null>(
    null,
  );
  const [dragTarget, setDragTarget] = useState<{ dayIndex: number; index: number } | null>(
    null,
  );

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

          {day.attractions.map((item, index) => {
            const isDragOver =
              dragSource?.dayIndex === day.day_index &&
              dragTarget?.dayIndex === day.day_index &&
              dragTarget.index === index &&
              dragSource.index !== index;

            return (
              <div
                className={`attraction-row${isDragOver ? ' drag-over' : ''}`}
                key={item.poi_id}
                onDragOver={
                  onReorder
                    ? (event) => {
                        if (dragSource?.dayIndex === day.day_index) {
                          event.preventDefault();
                          setDragTarget({ dayIndex: day.day_index, index });
                        }
                      }
                    : undefined
                }
                onDrop={
                  onReorder
                    ? (event) => {
                        event.preventDefault();
                        if (
                          dragSource &&
                          dragSource.dayIndex === day.day_index &&
                          dragSource.index !== index
                        ) {
                          onReorder(day.day_index, dragSource.index, index);
                        }
                        setDragSource(null);
                        setDragTarget(null);
                      }
                    : undefined
                }
              >
                {onReorder && (
                  <span
                    className="drag-handle"
                    draggable
                    role="button"
                    tabIndex={0}
                    aria-label="拖动调整顺序"
                    title="拖动调整当天顺序"
                    onClick={(event) => event.stopPropagation()}
                    onDragStart={(event) => {
                      event.stopPropagation();
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', item.poi_id);
                      setDragSource({ dayIndex: day.day_index, index });
                    }}
                    onDragEnd={() => {
                      setDragSource(null);
                      setDragTarget(null);
                    }}
                  />
                )}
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
                {onRemove && (
                  <button
                    type="button"
                    className="remove-attraction"
                    disabled={day.attractions.length <= 1}
                    title={
                      day.attractions.length <= 1
                        ? '每天至少保留 1 个景点'
                        : '从行程移除'
                    }
                    onClick={(event) => {
                      event.stopPropagation();
                      onRemove(item, day.day_index);
                    }}
                  >
                    移除
                  </button>
                )}
              </div>
            );
          })}

          <div className="meal-lines">
            {day.meals.map((meal) => (
              <div className="meal-line" key={`${meal.type}-${meal.name}`}>
                <div className="meal-title">
                  <span>
                    {mealLabel[meal.type] ?? meal.type}：{meal.name}
                  </span>
                  <span>¥{meal.cost}</span>
                </div>
                {(meal.address || meal.description) && (
                  <div className="meal-meta">
                    {meal.address && <span>地址：{meal.address}</span>}
                    {meal.description && <span>{meal.description}</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
