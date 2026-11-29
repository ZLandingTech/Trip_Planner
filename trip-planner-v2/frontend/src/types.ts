export type Reservation = 'recommended' | 'not_required' | 'unknown';
export type JobStatus = 'queued' | 'searching' | 'planning' | 'done' | 'failed';
export type MealType = 'breakfast' | 'lunch' | 'dinner';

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

export interface DayPlan {
  date: string;
  day_index: number;
  attractions: Attraction[];
  meals: Meal[];
  budget: Budget;
}

export interface TripPlan {
  city: string;
  days: number;
  day_plans: DayPlan[];
  total_budget: Budget;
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
