import dayjs from 'dayjs';
import type { TripPlan } from '../types';

interface Props {
  plan: TripPlan;
}

export default function WeatherPanel({ plan }: Props) {
  const byDate = new Map(plan.weather_info.map((item) => [item.date, item]));
  const dates: string[] = [];
  let cursor = dayjs(plan.start_date);
  const end = dayjs(plan.end_date);
  while (!cursor.isAfter(end, 'day')) {
    dates.push(cursor.format('YYYY-MM-DD'));
    cursor = cursor.add(1, 'day');
  }

  if (dates.length === 0) {
    return null;
  }

  return (
    <div className="info-box weather-box">
      <h3>天气</h3>
      {dates.map((date) => {
        const item = byDate.get(date);
        if (!item) {
          return (
            <div className="weather-row weather-missing" key={date}>
              <span>{date.slice(5)}</span>
              <span>暂无预报（超出高德预报范围）</span>
            </div>
          );
        }
        return (
          <div className="weather-row" key={date}>
            <span>{date.slice(5)}</span>
            <span>
              {item.day_weather} / {item.night_weather} · {item.day_temp ?? '?'}~
              {item.night_temp ?? '?'}°C · {item.wind_direction}
              {item.wind_power}
            </span>
          </div>
        );
      })}
      <p className="muted" style={{ margin: '6px 0 0' }}>
        只展示高德覆盖到的日期，不伪造天气。
      </p>
    </div>
  );
}
