import type { MissionResponse } from '@nutrilink/api/schemas';
import { MissionStatus, MissionType } from '@nutrilink/database/enums';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@nutrilink/ui/components/card';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@nutrilink/ui/components/sheet';
import { CheckCircle2, Star } from 'lucide-react';
import { useState } from 'react';

import { formatDate } from '~/lib/format';

import { MissionRatingForm } from './mission-rating-form';

const RATABLE_STATUSES = new Set<MissionStatus>([
  MissionStatus.PLAN_VALIDATED,
  MissionStatus.AVAILABLE_IN_PHARMACY,
  MissionStatus.PICKED_UP,
]);

export const MissionFeedbackActions = ({
  mission,
  isPrescriber,
}: {
  mission: MissionResponse;
  isPrescriber: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const canRate =
    isPrescriber &&
    mission.type === MissionType.PUBLIC &&
    RATABLE_STATUSES.has(mission.status);

  if (!canRate) return null;

  if (mission.review) {
    return <MissionReviewSummary review={mission.review} />;
  }

  return (
    <Card className="border-amber-200/80 bg-amber-50/35 shadow-sm dark:border-amber-900/70 dark:bg-amber-950/15">
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <Star className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <CardTitle className="text-base sm:text-lg">
              Noter l’exécutant
            </CardTitle>
            <CardDescription className="leading-relaxed">
              Le plan est validé. Partagez maintenant votre retour sur la
              collaboration.
            </CardDescription>
          </div>
        </div>
        <Badge variant="secondary" className="w-fit font-normal">
          Étape suivante
        </Badge>
      </CardHeader>
      <CardContent>
        <Sheet open={open} onOpenChange={setOpen}>
          <Button
            type="button"
            className="min-h-11 w-full gap-2 sm:w-auto"
            onClick={() => setOpen(true)}
          >
            <Star className="size-4" aria-hidden />
            Noter l’exécutant
          </Button>
          <SheetContent
            side="bottom"
            className="max-h-[min(92vh,760px)] overflow-y-auto rounded-t-2xl"
          >
            <SheetHeader className="border-b px-4 pb-4 sm:px-6">
              <SheetTitle>Évaluer la collaboration</SheetTitle>
              <SheetDescription>
                Votre retour concerne l’exécutant de cette mission.
              </SheetDescription>
            </SheetHeader>
            <div className="px-4 py-5 sm:px-6">
              <MissionRatingForm
                embedded
                missionId={mission.id}
                onSubmitted={() => setOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>
      </CardContent>
    </Card>
  );
};

const MissionReviewSummary = ({
  review,
}: {
  review: NonNullable<MissionResponse['review']>;
}) => {
  return (
    <Card className="border-emerald-200/80 bg-emerald-50/35 shadow-sm dark:border-emerald-900/70 dark:bg-emerald-950/15">
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <CardTitle className="text-base sm:text-lg">
              Évaluation envoyée
            </CardTitle>
            <CardDescription>
              Votre retour sur la collaboration avec l’exécutant.
            </CardDescription>
          </div>
        </div>
        <Badge variant="secondary" className="w-fit font-normal">
          {formatDate(review.createdAt)}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex items-center gap-1"
            aria-label={`Note globale : ${review.overallRating} sur 5`}
          >
            {Array.from({ length: 5 }, (_, index) => (
              <Star
                key={index}
                className={
                  index < review.overallRating
                    ? 'size-5 fill-amber-400 text-amber-500'
                    : 'size-5 text-muted-foreground/30'
                }
                aria-hidden
              />
            ))}
          </div>
          <span className="font-semibold tabular-nums">
            {review.overallRating}/5
          </span>
        </div>
        {review.comment && (
          <blockquote className="border-l-2 border-emerald-300 pl-3 text-sm leading-relaxed text-muted-foreground dark:border-emerald-700">
            {review.comment}
          </blockquote>
        )}
      </CardContent>
    </Card>
  );
};
