import { Check } from 'lucide-react';

import type { TripStep } from '../lib/types';
import { cn } from '../lib/utils';

export const STEPS: Array<{ step: TripStep; label: string }> = [
  { step: 'retrieving', label: 'Finding places' },
  { step: 'generating', label: 'Building your itinerary' },
  { step: 'routing', label: 'Mapping the route' },
];

const REVISION_STEPS: typeof STEPS = [
  { step: 'retrieving', label: 'Reviewing your preferences' },
  { step: 'generating', label: 'Revising your itinerary' },
  { step: 'routing', label: 'Updating the route' },
];

interface ProgressStepperProps {
  /** The step currently running, or null before the first status arrives. */
  step: TripStep | null;
  /** True once the whole pipeline finished. */
  done?: boolean;
  /** A compact progress row above an existing itinerary. */
  revising?: boolean;
}

export function ProgressStepper({ step, done = false, revising = false }: ProgressStepperProps) {
  const steps = revising ? REVISION_STEPS : STEPS;
  const activeIndex = done ? steps.length : step ? steps.findIndex((s) => s.step === step) : -1;

  return (
    <ol
      aria-label={revising ? 'Trip revision progress' : 'Trip planning progress'}
      className={revising ? 'flex flex-wrap gap-x-6 gap-y-3' : 'space-y-0'}
    >
      {steps.map((s, index) => {
        const complete = index < activeIndex;
        const active = index === activeIndex;
        return (
          <li
            key={s.step}
            aria-current={active ? 'step' : undefined}
            className={cn(
              'relative flex',
              revising ? 'items-center gap-2' : 'gap-4 pb-6 last:pb-0',
            )}
          >
            {!revising && index < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  'route-line-v absolute left-[13px] top-8 h-[calc(100%-2rem)]',
                  !complete && 'opacity-30',
                )}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                'waypoint relative z-10',
                complete && 'bg-primary text-primary-foreground',
                active && 'bg-accent animate-pulse motion-reduce:animate-none',
                !complete && !active && 'border-input text-muted-foreground',
              )}
            >
              {complete ? <Check className="h-4 w-4" /> : index + 1}
            </span>
            <span
              className={cn(
                'text-sm',
                !revising && 'pt-1',
                active ? 'font-semibold' : complete ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {s.label}
              <span className="sr-only">
                {complete ? ' (done)' : active ? ' (in progress)' : ' (waiting)'}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
