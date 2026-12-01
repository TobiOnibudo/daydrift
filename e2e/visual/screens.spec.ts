import { expect, test } from '@playwright/test';

const id = '11111111-1111-4111-8111-111111111111';
const account = {
  id: 'visual-user',
  name: 'Review Tester',
  email: 'review@example.com',
  isAnonymous: false,
};
const trip = {
  id,
  userId: account.id,
  city: 'toronto',
  interests: ['art', 'books', 'coffee'],
  duration: 'full-day',
  travelMode: 'walking',
  stopCount: 4,
  locationPreference: '',
  title: 'Art, books and a little coffee in Toronto',
  legs: [
    ['Art Gallery of Ontario', 'gallery', 43.6536, -79.3925],
    ['Kensington Bookshop', 'bookstore', 43.6548, -79.4005],
    ['Pilot Coffee', 'cafe', 43.6498, -79.3718],
    ['Grange Park', 'park', 43.6526, -79.3925],
  ].map(([name, category, lat, lng], i) => ({
    placeId: `00000000-0000-4000-8000-00000000000${i + 1}`,
    name,
    category,
    lat,
    lng,
    order: i + 1,
    note: 'Take time to explore this stop.',
  })),
  routeGeojson: null,
  totalDistanceKm: 3.2,
  vibeTags: ['artsy', 'unhurried'],
  narrative:
    'A day of art, good books and coffee. Start at the gallery, browse the neighbourhood, then pause for a coffee before some time outdoors.',
  status: 'complete',
  shareToken: null,
  createdAt: '2026-11-29T12:00:00Z',
};

for (const width of [375, 1440])
  for (const theme of ['light', 'dark'])
    test(`${width}px ${theme}: all screens and trip states`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 1000 });
      let user: typeof account | null = account;
      let state = 'complete';
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(
        ({ theme }) => {
          localStorage.setItem('daydrift-theme', theme);
          class FixtureEventSource extends EventTarget {
            static CLOSED = 2;
            readyState = 1;
            constructor() {
              super();
              setTimeout(() => {
                const disconnected = location.search.includes('disconnected');
                this.dispatchEvent(
                  new MessageEvent(disconnected ? 'disconnected' : 'status', {
                    data: JSON.stringify(
                      disconnected
                        ? { message: 'We could not confirm the latest trip status.' }
                        : { step: 'generating', label: 'Updating your day' },
                    ),
                  }),
                );
              }, 100);
            }
            close() {
              this.readyState = 2;
            }
          }
          Object.assign(window, { EventSource: FixtureEventSource });
        },
        { theme },
      );
      await page.route('**/api/v1/**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        let body: unknown;
        if (path.endsWith('/auth/get-session'))
          body = user ? { user, session: { id: 'visual-session' } } : null;
        else if (path.endsWith('/places/cities'))
          body = { cities: [{ city: 'toronto', count: 200 }] };
        else if (path.endsWith('/trips')) body = { trips: state === 'empty' ? [] : [trip] };
        else if (path.endsWith('/suggestions')) body = { places: [] };
        else
          body = {
            trip: {
              ...trip,
              status: ['revision', 'disconnected', 'generation'].includes(state)
                ? 'processing'
                : state === 'failed'
                  ? 'failed'
                  : 'complete',
              legs: ['generation', 'failed'].includes(state) ? [] : trip.legs,
            },
          };
        await route.fulfill({ json: body });
      });
      const screens = [
        ['landing', '/', false, 'complete'],
        ['signin', '/auth', false, 'complete'],
        ['signup', '/auth', false, 'signup'],
        ['plan', '/plan', false, 'complete'],
        ['trips', '/trips', true, 'complete'],
        ['empty-trips', '/trips', true, 'empty'],
        ['trip', `/trips/${id}`, true, 'complete'],
        ['generation', `/trips/${id}`, true, 'generation'],
        ['revision', `/trips/${id}`, true, 'revision'],
        ['disconnected', `/trips/${id}?disconnected`, true, 'disconnected'],
        ['failed', `/trips/${id}`, true, 'failed'],
        ['shared', '/s/visual-review-token', false, 'complete'],
        ['not-found', '/not-a-page', false, 'complete'],
      ] as const;
      for (const [name, path, signedIn, variant] of screens) {
        state = variant;
        user = signedIn ? account : null;
        await page.goto(path);
        if (name === 'signup')
          await page.getByRole('button', { name: 'Create an account' }).click();
        await expect(page.getByRole('heading').first()).toBeVisible();
        if (['trip', 'revision', 'disconnected', 'shared'].includes(name))
          await expect(page.getByRole('region', { name: /Map of the route/ })).toBeVisible();
        if (name === 'revision')
          await expect(page.getByText('Revising your itinerary')).toBeVisible();
        if (name === 'disconnected')
          await expect(page.getByRole('button', { name: 'Check status' })).toBeVisible();
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
          .toBe(true);
        await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });
        await testInfo.attach(name, {
          path: testInfo.outputPath(`${name}.png`),
          contentType: 'image/png',
        });
      }
      expect(errors).toEqual([]);
    });
