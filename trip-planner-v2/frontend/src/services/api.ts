import axios from 'axios';
import type { CreateTripPayload, CreateTripResponse, JobResponse } from '../types';
import type { MapSnapshotPayload } from '../export/types';

const USER_ID_KEY = 'trip_planner_user_id';

function getUserId(): string {
  const existing = localStorage.getItem(USER_ID_KEY);
  if (existing) {
    return existing;
  }
  const id = crypto.randomUUID();
  localStorage.setItem(USER_ID_KEY, id);
  return id;
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api',
  timeout: 10000,
});

export async function createTrip(payload: CreateTripPayload): Promise<CreateTripResponse> {
  const { data } = await api.post<CreateTripResponse>('/trips', payload, {
    headers: { 'X-User-Id': getUserId() },
  });
  return data;
}

export async function getTrip(jobId: string): Promise<JobResponse> {
  const { data } = await api.get<JobResponse>(`/trips/${jobId}`);
  return data;
}

export async function retryTrip(jobId: string): Promise<CreateTripResponse> {
  const { data } = await api.post<CreateTripResponse>(`/trips/${jobId}/retry`);
  return data;
}

export async function fetchMapSnapshot(payload: MapSnapshotPayload): Promise<Blob> {
  const { data } = await api.post<Blob>('/map-snapshot', payload, {
    responseType: 'blob',
    timeout: 20000,
  });
  return data;
}

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data as { message?: string } | undefined;
    return detail?.message || error.message;
  }
  return error instanceof Error ? error.message : '请求失败';
}
