import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tripKey } from '../hooks/useTrips';
import type { ApiTrip } from '../lib/types';
import { MockEventSource } from '../test/mock-event-source';
import { makeQueryClient, mockFetch, renderWithProviders } from '../test/utils';

import { TripPage } from './TripPage';

// Leaflet needs a browser layout engine. Retain a real DOM node here to prove the map stays mounted.
vi.mock('../components/TripMap', () => ({ TripMap: () => <div data-testid="trip-map" /> }));
vi.mock('../components/Celebrate', () => ({ Celebrate: () => <div data-testid="celebration" /> }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));

const trip: ApiTrip = {
  id: 't1',
  userId: 'u1',
  city: 'toronto',
  interests: ['art', 'parks'],
  duration: '2h',
  travelMode: 'walking',
  stopCount: 2,
  locationPreference: '',
  title: 'Art and a stroll',
  legs: [
    { placeId: 'a', name: 'Royal Ontario Museum', order: 1, lat: 43.66, lng: -79.39 },
    { placeId: 'b', name: 'High Park', order: 2, lat: 43.64, lng: -79.46 },
  ],
  routeGeojson: null,
  totalDistanceKm: 2,
  vibeTags: [],
  status: 'complete',
  shareToken: null,
  createdAt: '2026-01-01T00:00:00Z',
};

function openTrip(saved: ApiTrip = trip) {
  const client = makeQueryClient();
  client.setQueryDefaults(tripKey(saved.id), { staleTime: Infinity });
  client.setQueryData(tripKey(saved.id), saved);
  return renderWithProviders(
    <Routes>
      <Route path="/trips/:tripId" element={<TripPage />} />
    </Routes>,
    { client, route: `/trips/${saved.id}` },
  );
}

beforeEach(() => {
  MockEventSource.install();
  vi.clearAllMocks();
});

describe('TripPage revisions', () => {
  it('keeps the selected stop and map mounted when a revision starts and disables competing edits', async () => {
    mockFetch({ tripId: 't1', status: 'pending' });
    openTrip();
    const map = screen.getByTestId('trip-map');
    await userEvent.click(screen.getByRole('button', { name: /Stop 1/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Ask your guide' }));
    await userEvent.type(screen.getByRole('textbox'), 'More outdoors');
    await userEvent.click(screen.getByRole('button', { name: 'Update my day' }));

    expect(await screen.findByRole('list', { name: 'Trip revision progress' })).toBeInTheDocument();
    expect(screen.getByTestId('trip-map')).toBe(map);
    expect(screen.getByRole('heading', { name: 'Art and a stroll' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Stop 1/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Regenerate' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Move Royal Ontario Museum down/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Swap Royal Ontario Museum/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Remove Royal Ontario Museum/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Add a stop/ })).toBeDisabled();
    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Asking your guide…' })).toBeDisabled();
    expect(screen.queryByLabelText('Preparing your itinerary')).not.toBeInTheDocument();
  });

  it('keeps a reloaded itinerary visible when revision status cannot be confirmed and checks status without regenerating', async () => {
    const fetch = mockFetch({ trip: { ...trip, status: 'processing' } });
    openTrip({ ...trip, status: 'processing' });
    const map = screen.getByTestId('trip-map');
    act(() => MockEventSource.last.fail(MockEventSource.CLOSED));

    expect(screen.getByText('Revision status unconfirmed')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Art and a stroll' })).toBeInTheDocument();
    expect(screen.queryByText(/unchanged/i)).not.toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Check status' }));

    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(fetch.mock.calls[0]?.[0]).toContain('/trips/t1');
    expect(fetch.mock.calls[0]?.[1]?.method ?? 'GET').toBe('GET');
    expect(MockEventSource.instances).toHaveLength(2);
    expect(screen.getByTestId('trip-map')).toBe(map);
    expect(screen.getByRole('button', { name: 'Regenerate' })).toBeDisabled();
  });

  it('preserves the saved itinerary after a failed status refresh', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('Network unavailable'));
    vi.stubGlobal('fetch', fetch);
    openTrip({ ...trip, status: 'processing' });
    const map = screen.getByTestId('trip-map');
    act(() => MockEventSource.last.fail(MockEventSource.CLOSED));
    await userEvent.click(screen.getByRole('button', { name: 'Check status' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "We couldn't refresh the latest trip status",
    );
    expect(screen.getByTestId('trip-map')).toBe(map);
    expect(screen.getByRole('heading', { name: 'Art and a stroll' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Regenerate' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Add a stop/ })).toBeDisabled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    {
      outcome: 'successful',
      event: 'complete',
      payload: { trip: { ...trip, title: 'A greener day' } },
      title: 'A greener day',
    },
    {
      outcome: 'failed',
      event: 'failed',
      payload: { message: 'The change could not be made. Your trip is unchanged.' },
      title: 'Art and a stroll',
    },
  ])(
    'keeps a confirmed $outcome revision editable when the background GET fails',
    async ({ event, payload, title }) => {
      const fetch = vi.fn().mockRejectedValue(new TypeError('Network unavailable'));
      vi.stubGlobal('fetch', fetch);
      openTrip({ ...trip, status: 'processing' });
      const map = screen.getByTestId('trip-map');
      await userEvent.click(screen.getByRole('button', { name: /Stop 1/ }));
      await userEvent.click(screen.getByRole('button', { name: /Not going as planned/ }));
      act(() => MockEventSource.last.emit(event, payload));

      const refreshMessage = await screen.findByText(
        "We couldn't refresh the latest trip status. Your saved itinerary remains visible.",
      );
      expect(refreshMessage.closest('[role="alert"]')).toBeInTheDocument();
      expect(fetch).toHaveBeenCalledOnce();
      expect(screen.getByTestId('trip-map')).toBe(map);
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
      expect(
        screen.queryByRole('list', { name: 'Trip revision progress' }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Regenerate' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Ask your guide' })).toBeEnabled();
      expect(screen.getByRole('button', { name: /Move Royal Ontario Museum down/ })).toBeEnabled();
      expect(screen.getByRole('button', { name: /Swap Royal Ontario Museum/ })).toBeEnabled();
      expect(screen.getByRole('button', { name: /Add a stop/ })).toBeEnabled();
      expect(screen.getByRole('textbox')).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Update my day' })).toBeEnabled();
      expect(screen.queryByTestId('celebration')).not.toBeInTheDocument();
    },
  );

  it('shows the revised result without the initial-generation celebration', async () => {
    const revised = { ...trip, title: 'A greener day' };
    mockFetch({ trip: revised });
    openTrip({ ...trip, status: 'processing' });
    const map = screen.getByTestId('trip-map');
    act(() => MockEventSource.last.emit('complete', { trip: revised }));

    expect(await screen.findByRole('heading', { name: 'A greener day' })).toBeInTheDocument();
    expect(screen.getByTestId('trip-map')).toBe(map);
    expect(screen.queryByTestId('celebration')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Regenerate' })).toBeEnabled();
    expect(toast.success).toHaveBeenCalledWith('Your guide updated the trip');
  });

  it('recovers editable original stops when the backend confirms an actual revision failure', async () => {
    mockFetch({ trip });
    openTrip({ ...trip, status: 'processing' });
    const map = screen.getByTestId('trip-map');
    act(() =>
      MockEventSource.last.emit('failed', {
        message: 'The change could not be made. Your trip is unchanged.',
      }),
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate' })).toBeEnabled());
    expect(screen.getByTestId('trip-map')).toBe(map);
    expect(screen.getByRole('heading', { name: 'Art and a stroll' })).toBeInTheDocument();
    expect(screen.queryByTestId('celebration')).not.toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith(
      'The change could not be made. Your trip is unchanged.',
    );
  });
});
