import { expect, test, type Page } from '@playwright/test';

import { planTrip, signUp } from './helpers';

const marker = (page: Page, order: number) =>
  page.locator('.leaflet-marker-icon', { hasText: new RegExp(`^${order}$`) });
const popupFor = (page: Page, order: number) =>
  page.locator('.leaflet-popup-content', { hasText: new RegExp('^' + order + '[.]') });
const stop = (page: Page, order: number) =>
  page.getByRole('button', { name: new RegExp(`^Stop ${order}:`) });

test.describe('itinerary and map are linked', () => {
  test.beforeEach(async ({ page }) => {
    await signUp(page);
    await planTrip(page, ['art']);
    await expect(page.locator('.leaflet-marker-icon')).toHaveCount(3);
  });

  test('choosing a stop in the list highlights its marker and opens its popup', async ({
    page,
  }) => {
    await stop(page, 2).click();

    await expect(stop(page, 2)).toHaveAttribute('aria-pressed', 'true');
    await expect(marker(page, 2).locator('span.is-active')).toBeVisible();
    await expect(popupFor(page, 2)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show full route' })).toBeVisible();

    // Only one stop is selected at a time.
    await stop(page, 3).click();
    await expect(stop(page, 3)).toHaveAttribute('aria-pressed', 'true');
    await expect(stop(page, 2)).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.daydrift-marker span.is-active')).toHaveCount(1);
    await expect(marker(page, 3).locator('span.is-active')).toBeVisible();
    await expect(popupFor(page, 3)).toBeVisible();

    // Closing the previous popup while switching must not clear the current selection.
    await stop(page, 2).click();
    await expect(stop(page, 2)).toHaveAttribute('aria-pressed', 'true');
    await expect(marker(page, 2).locator('span.is-active')).toBeVisible();
    await expect(popupFor(page, 2)).toBeVisible();
  });

  test('closing the current popup clears the selected stop', async ({ page }) => {
    await stop(page, 2).click();
    await expect(popupFor(page, 2)).toBeVisible();
    await page.locator('.leaflet-popup-close-button').click();

    await expect(stop(page, 2)).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.daydrift-marker span.is-active')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Show full route' })).toHaveCount(0);
    await expect(page.locator('.leaflet-popup-content')).toHaveCount(0);
  });

  test('clicking a marker on the map selects the matching stop in the list', async ({ page }) => {
    await marker(page, 3).click();

    await expect(stop(page, 3)).toHaveAttribute('aria-pressed', 'true');
    await expect(stop(page, 1)).toHaveAttribute('aria-pressed', 'false');
    await expect(popupFor(page, 3)).toBeVisible();
  });

  test('hovering a stop highlights its marker, and vice versa', async ({ page }) => {
    await stop(page, 1).hover();
    await expect(marker(page, 1).locator('span.is-hover')).toBeVisible();
    await page.mouse.move(5, 5);
    await expect(page.locator('.daydrift-marker span.is-hover')).toHaveCount(0);

    await marker(page, 2).hover();
    await expect(stop(page, 2)).toHaveClass(/bg-accent/);
  });

  test('"Show full route" and pressing the stop again both clear the selection', async ({
    page,
  }) => {
    await stop(page, 1).click();
    await page.getByRole('button', { name: 'Show full route' }).click();
    await expect(page.locator('.daydrift-marker span.is-active')).toHaveCount(0);
    await expect(stop(page, 1)).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('button', { name: 'Show full route' })).toHaveCount(0);

    await stop(page, 1).click();
    await stop(page, 1).click();
    await expect(stop(page, 1)).toHaveAttribute('aria-pressed', 'false');
  });

  test('the whole interaction works from the keyboard', async ({ page }) => {
    await stop(page, 2).focus();
    await expect(marker(page, 2).locator('span.is-hover')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(marker(page, 2).locator('span.is-active')).toBeVisible();
    // The selected stop's directions come next in the tab order.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: /^Directions from your location/ })).toBeFocused();
    // Then its edit controls (move up and down, swap, remove), then the following stop.
    for (const name of [/^Move .* up$/, /^Move .* down$/, /^Swap /, /^Remove /]) {
      await page.keyboard.press('Tab');
      await expect(page.getByRole('button', { name })).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(stop(page, 3)).toBeFocused();
  });

  test('opens the route in Google Maps, and selected stops from the traveler’s current location', async ({
    page,
  }) => {
    // Only Google Maps is offered, and nothing else is linked until a stop is selected.
    await expect(page.getByRole('link', { name: /apple/i })).toHaveCount(0);
    const route = page.getByRole('link', { name: /^Open the route in Google Maps/ });
    await expect(route).toHaveAttribute('target', '_blank');
    await expect(route).toHaveAttribute('rel', /noopener/);
    const whole = new URL((await route.getAttribute('href')) as string);
    expect(whole.hostname).toBe('www.google.com');
    expect(whole.searchParams.get('travelmode')).toBe('walking');
    expect(whole.searchParams.get('origin')).toMatch(/^-?[0-9]+[.][0-9]+,-?[0-9]+[.][0-9]+$/);
    expect(whole.searchParams.get('waypoints')).toBeTruthy(); // three stops: one waypoint between

    const directions = page.getByRole('link', { name: /^Directions from your location/ });
    await expect(directions).toHaveCount(0);

    // Every individual stop starts from the traveler's device location.
    await stop(page, 1).click();
    const first = new URL((await directions.getAttribute('href')) as string);
    expect(first.searchParams.has('destination')).toBe(true);
    expect(first.searchParams.has('origin')).toBe(false);

    // Selecting a later stop changes the destination, while leaving origin to Google Maps.
    await stop(page, 3).click();
    await expect(directions).toHaveCount(1);
    const later = new URL((await directions.getAttribute('href')) as string);
    expect(later.searchParams.has('origin')).toBe(false);
    expect(later.searchParams.get('destination')).not.toBe(first.searchParams.get('destination'));
    expect(later.searchParams.get('travelmode')).toBe('walking');
  });
});
