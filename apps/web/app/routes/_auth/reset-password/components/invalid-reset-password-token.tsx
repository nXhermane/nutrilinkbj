import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@nutrilink/ui/components/alert';
import { buttonVariants } from '@nutrilink/ui/components/button';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';

interface InvalidResetPasswordTokenProps {
  expired?: boolean;
}

export function InvalidResetPasswordToken({
  expired = false,
}: InvalidResetPasswordTokenProps) {
  return (
    <div className="space-y-6">
      <Alert
        variant="destructive"
        className="space-y-1.5 border-none bg-transparent p-0"
      >
        <AlertTitle className="font-display text-xl font-semibold tracking-tight">
          {expired
            ? 'Ce lien de réinitialisation a expiré.'
            : 'Ce lien de réinitialisation est invalide.'}
        </AlertTitle>
        <AlertDescription className="text-sm text-muted-foreground">
          {expired
            ? 'Par mesure de sécurité, les liens de réinitialisation ont une durée de validité limitée. Veuillez en demander un nouveau.'
            : 'Ce lien est incorrect, incomplet ou a déjà été utilisé. Veuillez faire une nouvelle demande de réinitialisation.'}
        </AlertDescription>
      </Alert>

      <Link
        to="/auth/forgot-password"
        className={buttonVariants({ className: 'h-11 w-full gap-2 text-base' })}
      >
        Demander un nouveau lien
        <ArrowRight className="size-4" aria-hidden />
      </Link>

      <p className="text-center text-sm text-muted-foreground">
        <Link
          to="/auth/sign-in"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Retour à la connexion
        </Link>
      </p>
    </div>
  );
}
