export type Reservation = 'recommended' | 'not_required' | 'unknown';
export type JobStatus = 'queued' | 'searching' | 'planning' | 'done' | 'failed';
export type MealType = 'breakfast' | 'lunch' | 'dinner';
export type Transportation = '公共交通' | '自驾' | '步行' | '混合';
export type HotelLevel = '经济型' | '舒适型' | '豪华' | '民宿';
export type DiningLevel = '经济' | '舒适' | '高档';

export interface CreateTripPayload {
  city: string;
  start_date: string;
  end_date: string;
  transportation: Transportation;
  preferences: string[];
  free_text_input: string;
  hotel_level: HotelLevel;
  dining_level: DiningLevel;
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

export interface Hotel {
  poi_id: string;
  name: string;
  address: string;
  lng: number | null;
  lat: number | null;
  price_range: string;
  rating: number | null;
  distance: string;
  hotel_type: string;
  estimated_cost: number;
}

export interface Meal {
  type: MealType;
  name: string;
  cost: number;
  address?: string | null;
  description?: string | null;
  lng?: number | null;
  lat?: number | null;
}

export interface Budget {
  tickets: number;
  meals: number;
  transport: number;
  hotels: number;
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
  hotel: Hotel | null;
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

export interface PlanRecord {
  id: string;
  schema_version: 1;
  title: string;
  created_at: number;
  updated_at: number;
  candidates: Attraction[];
  plan: TripPlan;
}

export type PlanEntry =
  | { status: 'ok'; record: PlanRecord }
  | { status: 'incompatible'; id: string; title: string; reason: string };
