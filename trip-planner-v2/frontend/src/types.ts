export type Reservation = 'recommended' | 'not_required' | 'unknown';
export type JobStatus = 'queued' | 'searching' | 'planning' | 'done' | 'failed';
export type MealType = 'breakfast' | 'lunch' | 'dinner';
export type Transportation = '公共交通' | '自驾' | '步行' | '混合';

export interface CreateTripPayload {
  city: string;
  start_date: string;
  end_date: string;
  transportation: Transportation;
  preferences: string[];
  free_text_input: string;
}

export interface Attraction {
  poi_id: string;
  name: string;
  address: string;
  lng: number;
  lat: number;
  ticket_price: number | null;
  reservation: Reservation;
  duration_minutes: number;
  highlight: string | null;
  description: string | null;
  category: string | null;
  rating: number | null;
}

export interface Meal {
  type: MealType;
  name: string;
  cost: number;
}

export interface Budget {
  tickets: number;
  meals: number;
  transport: number;
  total: number;
}

export interface WeatherInfo {
  date: string;
  day_weather: string;
  night_weather: string;
  day_temp: number | null;
  night_temp: number | null;
  wind_direction: string;
  wind_power: string;
}

export interface DayPlan {
  date: string;
  day_index: number;
  description: string;
  transportation: string;
  attractions: Attraction[];
  meals: Meal[];
  budget: Budget;
}

export interface TripPlan {
  city: string;
  start_date: string;
  end_date: string;
  days: number;
  nights: number;
  day_plans: DayPlan[];
  total_budget: Budget;
  weather_info: WeatherInfo[];
  overall_suggestions: string;
}

export interface ErrorInfo {
  code: string;
  message: string;
}

export interface JobResponse {
  job_id: string;
  status: JobStatus;
  progress: number;
  candidates: Attraction[];
  plan: TripPlan | null;
  error: ErrorInfo | null;
}

export interface CreateTripResponse {
  job_id: string;
  status: JobStatus;
}
