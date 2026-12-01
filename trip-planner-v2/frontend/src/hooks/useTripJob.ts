import { useMutation, useQuery } from '@tanstack/react-query';
import { createTrip, getTrip, retryTrip } from '../services/api';
import type { CreateTripPayload } from '../types';

export function useTripJob(jobId: string | undefined, timedOut: boolean) {
  return useQuery({
    queryKey: ['trip', jobId],
    queryFn: () => getTrip(jobId as string),
    enabled: Boolean(jobId),
    retry: 0,
    refetchIntervalInBackground: true,
    refetchInterval: (query) => {
      if (timedOut) {
        return false;
      }
      const status = query.state.data?.status;
      return status === 'done' || status === 'failed' ? false : 1000;
    },
  });
}

export function useCreateTrip() {
  return useMutation({
    mutationFn: (payload: CreateTripPayload) => createTrip(payload),
  });
}

export function useRetryTrip() {
  return useMutation({
    mutationFn: (jobId: string) => retryTrip(jobId),
  });
}
