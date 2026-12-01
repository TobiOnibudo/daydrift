import { Link, Navigate, useNavigate } from 'react-router-dom';

import { PlanForm } from '../components/PlanForm';
import { SectionTitle } from '../components/SectionTitle';
import { EmptyState, ErrorState } from '../components/states';
import { Button } from '../components/ui/button';
import { Skeleton } from '../components/ui/skeleton';
import { useSession } from '../hooks/useAuth';
import { useCities, useCreateTrip } from '../hooks/useTrips';
import { ApiError } from '../lib/api';
import { describeError } from '../lib/errors';

export function PlanPage() {
  const cities = useCities();
  const create = useCreateTrip();
  const { data: user } = useSession();
  const navigate = useNavigate();

  const guestTripLimit =
    create.error instanceof ApiError && create.error.code === 'GUEST_TRIP_LIMIT';
  const problem = create.error ? describeError(create.error) : null;
  // This page is public for new guests, so an expired existing session needs its
  // own redirect rather than relying on the protected-route guard.
  if (problem?.kind === 'session') {
    return <Navigate to="/auth" replace state={{ from: '/plan' }} />;
  }
  const showProblem = problem && !guestTripLimit;

  return (
    <div className="container max-w-5xl py-6 lg:py-4">
      <div className="mb-5 lg:mb-4">
        <SectionTitle title="Plan a trip">Tell us the vibe and we will build the day.</SectionTitle>
        {(!user || user.isAnonymous) && (
          <p className="text-muted-foreground mt-2 text-sm">
            Try one trip without an account.{' '}
            <Link
              to="/auth"
              state={{ mode: 'signup', from: '/plan' }}
              className="text-primary font-medium underline-offset-4 hover:underline"
            >
              Create an account
            </Link>{' '}
            to plan another and keep your trip.
          </p>
        )}
      </div>

      {cities.isPending ? (
        <div className="space-y-4" role="status" aria-label="Loading cities">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : cities.isError ? (
        <ErrorState
          title="We couldn't load the cities"
          description={describeError(cities.error).message}
          action={<Button onClick={() => void cities.refetch()}>Retry</Button>}
        />
      ) : cities.data.length === 0 ? (
        <EmptyState
          title="No cities are ready yet"
          description="Places are still being added. Please check back soon."
        />
      ) : (
        <>
          {guestTripLimit && (
            <ErrorState
              title="Create an account to plan another trip"
              description="You've used your guest trip. Create an account to keep your trip and plan another."
              className="mb-6"
              action={
                <Button asChild>
                  <Link to="/auth" state={{ mode: 'signup', from: '/plan' }}>
                    Create account
                  </Link>
                </Button>
              }
            />
          )}
          <fieldset disabled={guestTripLimit} className="min-w-0">
            <PlanForm
              cities={cities.data}
              submitting={create.isPending}
              error={showProblem ? problem.message : null}
              fieldErrors={showProblem ? problem.fieldErrors : {}}
              onSubmit={(payload) => {
                if (guestTripLimit || create.isPending) return;
                create.mutate(payload, { onSuccess: ({ tripId }) => navigate(`/trips/${tripId}`) });
              }}
            />
          </fieldset>
        </>
      )}
    </div>
  );
}
