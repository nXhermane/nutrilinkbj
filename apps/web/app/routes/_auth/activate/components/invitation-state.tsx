import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@nutrilink/ui/components/alert';
import { Button } from '@nutrilink/ui/components/button';
import { useNavigate } from 'react-router';
type Props = {
  used: boolean;
};

export function InvitationState({ used }: Props) {
  const navigate = useNavigate();
  if (used) {
    return (
      <div className="space-y-6">
        <Alert
          variant="destructive"
          className="space-y-1.5 border-none bg-transparent"
        >
          <AlertTitle className="font-display text-xl font-semibold tracking-tight">
            Ce lien a déjà été utilisé.
          </AlertTitle>
          <AlertDescription className="text-sm text-muted-foreground">
            Votre compte est déjà activé : connectez-vous.
          </AlertDescription>
        </Alert>
        <Button
          onClick={() => navigate('/auth/sign-in')}
          className="h-11 w-full gap-2 text-base"
        >
          Aller à la connexion
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Alert
        variant="destructive"
        className="space-y-1.5 border-none bg-transparent"
      >
        <AlertTitle className="font-display text-xl font-semibold tracking-tight">
          Ce lien d’invitation est invalide.
        </AlertTitle>
        <AlertDescription className="text-sm text-muted-foreground">
          Contactez votre administrateur pour recevoir une nouvelle invitation.
        </AlertDescription>
      </Alert>
    </div>
  );
}
