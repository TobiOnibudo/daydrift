import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SessionUser } from '../lib/types';
import { makeQueryClient, renderWithProviders } from '../test/utils';

import { PlanPage } from './PlanPage';

afterEach(() => vi.unstubAllGlobals());

const guest: SessionUser = {
  id: 'guest-1',
  name: 'Guest',
  email: 'guest@example.com',
  isAnonymous: true,
};

function Destination() {
  const location = useLocation();
  return <output>{JSON.stringify({ path: location.pathname, state: location.state })}</output>;
}

function setup(session: SessionUser | null = null) {
  const client = makeQueryClient();
  client.setQueryData(['session'], session);
  client.setQueryData(
    ['cities'],
    [
      { key: 'toronto', name: 'Toronto', placeCount: 827 },
      { key: 'halifax', name: 'Halifax', placeCount: 464 },
    ],
  );
  renderWithProviders(
    <Routes>
      <Route path="/plan" element={<PlanPage />} />
      <Route path="/auth" element={<Destination />} />
      <Route path="/trips/:id" element={<Destination />} />
    </Routes>,
    { client, route: '/plan' },
  );
  return userEvent.setup();
}

function stubCreation(responses: { status: number; body: unknown }[]) {
  const fetchMock = vi.fn(async (url: string) => {
    if (String(url).endsWith('/auth/get-session')) {
      return { ok: true, status: 200, json: async () => ({ user: guest }) };
    }
    const { status, body } = responses.shift() ?? { status: 202, body: { tripId: 't1' } };
    return { ok: status < 400, status, json: async () => body };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const creationCalls = (fetchMock: ReturnType<typeof stubCreation>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/trips'));

describe('PlanPage guest planning', () => {
  it.each([null, guest])(
    'explains the guest allowance and links to sign up for %j',
    async (session) => {
      const user = setup(session);

      expect(screen.getByText(/Try one trip without an account/)).toHaveTextContent(
        'Try one trip without an account. Create an account to plan another and keep your trip.',
      );
      await user.click(screen.getByRole('link', { name: 'Create an account' }));

      expect(screen.getByRole('status')).toHaveTextContent(
        JSON.stringify({ path: '/auth', state: { mode: 'signup', from: '/plan' } }),
      );
    },
  );

  it('keeps the regular planning page for an account holder', () => {
    setup({ ...guest, isAnonymous: false });
    expect(screen.queryByText(/Try one trip without an account/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Plan my trip' })).toBeEnabled();
  });

  it('requires sign up after the guest limit and preserves the disabled form without another request', async () => {
    const fetchMock = stubCreation([
      { status: 403, body: { error: { code: 'GUEST_TRIP_LIMIT', message: 'Guest limit' } } },
    ]);
    const user = setup(guest);
    await user.selectOptions(screen.getByLabelText(/where are you headed/i), 'halifax');
    await user.click(screen.getByRole('button', { name: 'art' }));
    await user.type(screen.getByLabelText(/neighbourhood or landmark/i), 'Waterfront');
    await user.click(screen.getByRole('button', { name: 'Plan my trip' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Create an account to plan another trip',
    );
    expect(screen.getByLabelText(/where are you headed/i)).toHaveValue('halifax');
    expect(screen.getByLabelText(/neighbourhood or landmark/i)).toHaveValue('Waterfront');
    expect(screen.getByRole('button', { name: 'art' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Plan my trip' })).toBeDisabled();
    fireEvent.submit(screen.getByRole('button', { name: 'Plan my trip' }).closest('form')!);
    expect(creationCalls(fetchMock)).toHaveLength(1);

    await user.click(screen.getByRole('link', { name: 'Create account' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      JSON.stringify({ path: '/auth', state: { mode: 'signup', from: '/plan' } }),
    );
  });

  it('keeps a failed submission editable and retries only when submitted again', async () => {
    const fetchMock = stubCreation([
      { status: 503, body: { error: { code: 'UNAVAILABLE', message: 'Unavailable' } } },
      { status: 202, body: { tripId: 't1', status: 'pending' } },
    ]);
    const user = setup(guest);
    await user.type(screen.getByLabelText(/neighbourhood or landmark/i), 'Waterfront');
    await user.click(screen.getByRole('button', { name: 'Plan my trip' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This is temporarily unavailable.');
    expect(screen.getByLabelText(/neighbourhood or landmark/i)).toHaveValue('Waterfront');
    expect(screen.getByRole('button', { name: 'Plan my trip' })).toBeEnabled();
    expect(creationCalls(fetchMock)).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Plan my trip' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('/trips/t1'));
    expect(creationCalls(fetchMock)).toHaveLength(2);
  });

  it('returns an expired account session to sign in and remembers the planner', async () => {
    stubCreation([
      {
        status: 401,
        body: { error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
      },
    ]);
    const user = setup({ ...guest, isAnonymous: false });
    await user.click(screen.getByRole('button', { name: 'Plan my trip' }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        JSON.stringify({ path: '/auth', state: { from: '/plan' } }),
      ),
    );
  });
});
