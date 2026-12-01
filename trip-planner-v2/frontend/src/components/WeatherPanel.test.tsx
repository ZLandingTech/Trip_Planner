import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import WeatherPanel from './WeatherPanel';
import type { TripPlan } from '../types';

const plan: TripPlan = {
  city: '上海',
  start_date: '2026-12-01',
  end_date: '2026-12-03',
  days: 3,
  nights: 2,
  day_plans: [],
  total_budget: { tickets: 0, meals: 0, transport: 0, hotels: 0, total: 0 },
  hotel: null,
  weather_info: [
    {
      date: '2026-12-01',
      day_weather: '晴',
      night_weather: '多云',
      day_temp: 12,
      night_temp: 3,
      wind_direction: '北风',
      wind_power: '1-3级',
    },
  ],
  overall_suggestions: '',
};

describe('WeatherPanel', () => {
  it('shows covered weather and missing forecast dates', () => {
    const { container } = render(<WeatherPanel plan={plan} />);

    expect(container.textContent).toContain('晴');
    expect(container.textContent).toContain('12~3°C');
    expect(container.textContent).toContain('暂无预报');
    expect(container.textContent).toContain('不伪造天气');
  });
});
