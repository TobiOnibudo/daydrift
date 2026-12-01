import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useReducer, useRef } from 'react';

import { API_BASE } from '../lib/api';
import type { ApiTrip, TripStep } from '../lib/types';

import { tripKey } from './useTrips';

// Streaming generation uses the NATIVE EventSource, not TanStack Query (docs/05 §2, §4). The hook
// owns a reducer for phase / step / narrative / result and closes the connection on unmount.

export type StreamPhase = 'connecting' | 'streaming' | 'complete' | 'failed' | 'disconnected';

export interface TripStreamState {
  phase: StreamPhase;
  step: TripStep | null;
  narrative: string;
  trip: ApiTrip | null;
  error: string | null;
}

export type StreamAction =
  | { type: 'status'; step: TripStep }
  | { type: 'token'; text: string }
  | { type: 'complete'; trip: ApiTrip }
  | { type: 'failed'; message: string }
  | { type: 'disconnected'; message: string }
  | { type: 'reset' };

export const initialStreamState: TripStreamState = {
  phase: 'connecting',
  step: null,
  narrative: '',
  trip: null,
  error: null,
};

export function streamReducer(state: TripStreamState, action: StreamAction): TripStreamState {
  switch (action.type) {
    case 'status':
      return { ...state, phase: 'streaming', step: action.step };
    case 'token':
      return { ...state, phase: 'streaming', narrative: state.narrative + action.text };
    case 'complete':
      return { ...state, phase: 'complete', trip: action.trip, error: null };
    case 'failed':
      return { ...state, phase: 'failed', error: action.message };
    case 'disconnected':
      return { ...state, phase: 'disconnected', error: action.message };
    case 'reset':
      return initialStreamState;
  }
}

const CONNECTION_LOST =
  'We could not confirm the latest trip status. Reconnect to check on your guide.';
export const RECONNECT_TIMEOUT_MS = 30_000;

const parse = <T>(event: Event): T => JSON.parse((event as MessageEvent<string>).data) as T;

/**
 * Subscribe to a trip's SSE stream. The API replays the terminal event when a trip already
 * finished, so this is safe to open at any time. Pass `null` to stay idle.
 */
export function useTripStream(
  tripId: string | null,
  onFinished?: (outcome: { ok: true } | { ok: false; message: string }) => void,
): TripStreamState {
  const [state, dispatch] = useReducer(streamReducer, initialStreamState);
  const queryClient = useQueryClient();
  const finishedCallback = useRef(onFinished);
  useEffect(() => {
    finishedCallback.current = onFinished;
  }, [onFinished]);

  useEffect(() => {
    dispatch({ type: 'reset' });
    if (!tripId) return;

    const source = new EventSource(`${API_BASE}/trips/${tripId}/stream`, { withCredentials: true });
    let finished = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = () => {
      finished = true;
      clearTimeout(reconnectTimer);
      source.close();
    };

    const disconnect = () => {
      if (finished) return;
      finish();
      dispatch({ type: 'disconnected', message: CONNECTION_LOST });
    };
    const boundReconnect = () => {
      reconnectTimer ??= setTimeout(disconnect, RECONNECT_TIMEOUT_MS);
    };
    boundReconnect();
    source.onopen = () => {
      clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    };

    source.addEventListener('disconnected', disconnect);
    source.addEventListener('status', (event) => {
      dispatch({ type: 'status', step: parse<{ step: TripStep }>(event).step });
    });
    source.addEventListener('token', (event) => {
      dispatch({ type: 'token', text: parse<{ text: string }>(event).text });
    });
    source.addEventListener('complete', (event) => {
      if (finished) return;
      finish();
      const trip = parse<{ trip: ApiTrip }>(event).trip;
      // Updating the cache can immediately unmount the progress view. Report the
      // outcome before that update, while its completion callback still exists.
      finishedCallback.current?.({ ok: true });
      queryClient.setQueryData(tripKey(tripId), trip);
      dispatch({ type: 'complete', trip });
      void queryClient.invalidateQueries({ queryKey: tripKey(tripId) });
      void queryClient.invalidateQueries({ queryKey: ['trips'] });
    });
    source.addEventListener('failed', (event) => {
      if (finished) return;
      finish();
      const message = parse<{ message: string }>(event).message;
      finishedCallback.current?.({ ok: false, message });
      queryClient.setQueryData<ApiTrip>(tripKey(tripId), (old) =>
        old ? { ...old, status: old.legs.length ? 'complete' : 'failed' } : old,
      );
      dispatch({ type: 'failed', message });
      void queryClient.invalidateQueries({ queryKey: tripKey(tripId) });
    });

    // Native retries get a bounded window. Transport errors never claim the planning job failed.
    source.onerror = () => {
      if (finished) return;
      if (source.readyState === EventSource.CLOSED) disconnect();
      else boundReconnect();
    };

    return finish;
  }, [tripId, queryClient]);

  return state;
}
