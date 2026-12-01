import { expect, test } from '@playwright/test';

import { PASSWORD, planTrip, uniqueEmail } from './helpers';

test('one guest trip survives signup and the account can plan another', async ({
  page,
  browser,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Try a guest trip' }).click();
  await expect(page).toHaveURL(/\/plan$/);
  await planTrip(page, ['art']);
  await expect(page.getByRole('list', { name: 'Itinerary stops' })).toBeVisible();
  const tripId = page.url().split('/').pop()!;
  const guestCookies = await page.context().cookies();
  const before = await (await page.request.get(`/api/v1/trips/${tripId}`)).json();

  await page.goto('/plan');
  await page.getByRole('button', { name: 'Plan my trip' }).click();
  await expect(page.getByRole('alert')).toContainText('Create an account to plan another trip');
  await expect(page.getByRole('button', { name: 'Plan my trip' })).toBeDisabled();
  await page.getByRole('link', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  await expect(
    page.getByText('Create an account to keep your guest trip and plan another.'),
  ).toBeVisible();
  await page.getByLabel('Name').fill('Former Guest');
  await page.getByLabel('Email').fill(uniqueEmail());
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page).toHaveURL(/\/plan$/);

  const afterResponse = await page.request.get(`/api/v1/trips/${tripId}`);
  expect(afterResponse.status()).toBe(200);
  const after = await afterResponse.json();
  expect(after.trip.userId).not.toBe(before.trip.userId);
  expect(after.trip.legs).toEqual(before.trip.legs);
  const oldGuest = await browser.newContext();
  try {
    await oldGuest.addCookies(guestCookies);
    expect((await oldGuest.request.get(`/api/v1/trips/${tripId}`)).status()).toBe(401);
  } finally {
    await oldGuest.close();
  }
  await planTrip(page, ['art']);
  expect(page.url().split('/').pop()).not.toBe(tripId);
  const history = await (await page.request.get('/api/v1/trips')).json();
  expect(history.trips.map((t: { id: string }) => t.id)).toContain(tripId);
  expect(history.trips).toHaveLength(2);
});
