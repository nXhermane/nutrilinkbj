import { Button } from '@nutrilink/ui/components/button';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';

import { BrandLogo } from './brand-logo';

export function NotFoundPage() {
  return (
    <main className="dot-grid relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-6 py-12 text-foreground">
      <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-primary" />
      <div className="relative mx-auto flex w-full max-w-xl flex-col items-center text-center">
        <div
          aria-hidden
          className="relative mb-8 flex size-36 items-center justify-center"
        >
          <span className="absolute inset-1 rounded-full border border-dashed border-primary/20" />
          <span className="absolute inset-5 rounded-full bg-primary/5" />
          <span className="relative flex size-20 items-center justify-center rounded-3xl border border-primary/15 bg-card text-primary shadow-sm">
            <BrandLogo className="size-9" />
          </span>
          <span className="absolute right-3 top-6 size-2 rounded-full bg-accent" />
        </div>

        <p className="mb-3 text-xs font-semibold tracking-[0.18em] text-primary uppercase">
          Erreur 404
        </p>
        <h1 className="font-display max-w-lg text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
          Cette page a pris un autre chemin.
        </h1>
        <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground">
          La page recherchée n’existe pas ou a été déplacée. Vérifiez l’adresse
          ou revenez à l’accueil.
        </p>
        <Button
          className="mt-8 min-h-11 px-5"
          size="lg"
          render={<Link to="/" />}
        >
          <ArrowLeft aria-hidden />
          Retour à l’accueil
        </Button>
        <p className="mt-14 text-xs tracking-wide text-muted-foreground">
          Du cabinet au comptoir
        </p>
      </div>
    </main>
  );
}
