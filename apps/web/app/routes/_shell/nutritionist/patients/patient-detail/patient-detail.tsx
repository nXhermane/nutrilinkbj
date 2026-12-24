import {
  PATIENT_PSEUDONYM_MAX_LENGTH,
  PATIENT_PSEUDONYM_MIN_LENGTH,
} from '@nutrilink/api/schemas';
import { PatientStatus } from '@nutrilink/database/enums';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@nutrilink/ui/components/alert-dialog';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import { Input } from '@nutrilink/ui/components/input';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@nutrilink/ui/components/tabs';
import { toast } from '@nutrilink/ui/components/toast';
import {
  Archive,
  ArrowLeft,
  ClipboardPlus,
  FilePlus2,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { getErrorMessage } from '~/lib/error';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { PageHeader } from '~/routes/_shell/components/page-header';

import { PseudonymAvatar } from '../../components/pseudonym-avatar';
import { PatientStatusBadge } from '../components/patient-status-badge';
import { PatientHistory } from './components/patient-history';
import { PatientInformation } from './components/patient-information';
import { PatientPlans } from './components/patient-plans';
import { PatientReports } from './components/patient-reports';
import { usePatient } from './hooks/use-patient';
import { usePatientDetailActions } from './hooks/use-patient-detail-actions';

export default function PatientDetailScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { overview, isPending, isError, errorMessage } = usePatient(id ?? '');
  const { archive, update } = usePatientDetailActions();
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [editingPseudonym, setEditingPseudonym] = useState(false);
  const [pseudonymDraft, setPseudonymDraft] = useState('');
  const pseudonymInputRef = useRef<HTMLInputElement>(null);

  const backButton = (
    <Button
      variant="ghost"
      size="sm"
      className="gap-2"
      onClick={() => navigate('/nutritionist/patients')}
    >
      <ArrowLeft className="size-4" aria-hidden />
      <p className="text-box-trim">Retour aux patients</p>
    </Button>
  );

  if (isPending) {
    return (
      <div className="space-y-6">
        {backButton}
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          Chargement de la fiche patient…
        </div>
      </div>
    );
  }

  if (isError || !overview) {
    return (
      <div>
        <PageHeader title="Fiche patient" back={backButton} />
        <EmptyState
          icon={UserRound}
          title="Patient introuvable"
          description={
            errorMessage ?? "Cette fiche n'existe pas ou a été supprimée."
          }
          action={
            <Button
              className="h-11"
              onClick={() => navigate('/nutritionist/patients')}
            >
              <p className="text-box-trim">Voir mes patients</p>
            </Button>
          }
        />
      </div>
    );
  }

  const { patient, reports, plans } = overview;

  const startPseudonymEdit = () => {
    setPseudonymDraft(patient.pseudonym);
    setEditingPseudonym(true);
  };

  const cancelPseudonymEdit = () => {
    setEditingPseudonym(false);
    setPseudonymDraft('');
  };

  const commitPseudonymEdit = () => {
    const pseudonym = pseudonymDraft.trim();

    if (pseudonym === patient.pseudonym) {
      cancelPseudonymEdit();
      return;
    }

    if (update.isPending) return;

    if (
      pseudonym.length < PATIENT_PSEUDONYM_MIN_LENGTH ||
      pseudonym.length > PATIENT_PSEUDONYM_MAX_LENGTH
    ) {
      toast.add({
        type: 'error',
        title: 'Pseudonyme invalide',
        description: `Le pseudonyme doit contenir entre ${PATIENT_PSEUDONYM_MIN_LENGTH} et ${PATIENT_PSEUDONYM_MAX_LENGTH} caractères.`,
      });
      pseudonymInputRef.current?.focus();
      return;
    }

    update.mutate(
      { patientId: patient.id, data: { pseudonym } },
      {
        onSuccess: () => {
          cancelPseudonymEdit();
          toast.add({
            type: 'success',
            title: 'Pseudonyme mis à jour',
          });
        },
        onError: (error) => {
          toast.add({
            type: 'error',
            title: 'Mise à jour impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé la modification du pseudonyme.',
            ),
          });
        },
      },
    );
  };

  const handleArchive = () => {
    setArchiveOpen(false);
    archive.mutate(patient.id, {
      onSuccess: () => {
        toast.add({
          type: 'success',
          title: 'Patient archivé',
          description: `${patient.pseudonym} n’accepte plus de nouvelles missions.`,
        });
        navigate('/nutritionist/patients');
      },
      onError: (error) => {
        toast.add({
          type: 'error',
          title: 'Archivage impossible',
          description: getErrorMessage(
            error,
            'Le serveur a refusé l’archivage du patient.',
          ),
        });
      },
    });
  };

  return (
    <div>
      <PageHeader
        back={backButton}
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <PseudonymAvatar name={patient.pseudonym} size="lg" />
            {editingPseudonym ? (
              <Input
                ref={pseudonymInputRef}
                autoFocus
                aria-label="Nouveau pseudonyme"
                value={pseudonymDraft}
                maxLength={PATIENT_PSEUDONYM_MAX_LENGTH}
                disabled={update.isPending}
                className="h-9 w-48 font-semibold"
                onChange={(event) => setPseudonymDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    commitPseudonymEdit();
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    cancelPseudonymEdit();
                  }
                }}
              />
            ) : (
              <span
                role="button"
                tabIndex={0}
                title="Double-cliquer pour modifier le pseudonyme"
                className="-mx-1 cursor-text rounded-md px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onDoubleClick={startPseudonymEdit}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    startPseudonymEdit();
                  }
                }}
              >
                {patient.pseudonym}
              </span>
            )}
            <span className="font-mono text-sm font-normal text-muted-foreground">
              {patient.uniqueNumber}
            </span>
            <PatientStatusBadge status={patient.status} />
            {patient.consentGiven ? (
              <Badge className="gap-1 border-transparent bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-900/50 dark:text-emerald-300">
                <ShieldCheck className="size-3" aria-hidden />
                Consentement
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                Sans consentement
              </Badge>
            )}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {patient.status === PatientStatus.ACTIVE && (
              <>
                <Button
                  variant="outline"
                  className="h-11 gap-2"
                  onClick={() =>
                    navigate(
                      `/nutritionist/patients/${encodeURIComponent(patient.id)}/new-report`,
                    )
                  }
                >
                  <FilePlus2 className="size-4" aria-hidden />
                  <p className="text-box-trim">Nouveau compte rendu</p>
                </Button>
                <Button
                  variant="outline"
                  className="h-11 gap-2"
                  onClick={() =>
                    navigate(
                      `/nutritionist/missions/new?patientId=${encodeURIComponent(patient.id)}`,
                    )
                  }
                >
                  <ClipboardPlus className="size-4" aria-hidden />
                  <p className="text-box-trim">Nouvelle mission</p>
                </Button>
                <Button
                  variant="outline"
                  className="h-11 gap-2 border-amber-300 text-amber-800 hover:bg-amber-50 hover:text-amber-900 dark:border-amber-900/60 dark:text-amber-300 dark:hover:bg-amber-950/30"
                  onClick={() => setArchiveOpen(true)}
                >
                  <Archive className="size-4" aria-hidden />
                  <p className="text-box-trim">Archiver</p>
                </Button>
              </>
            )}
            {patient.status === PatientStatus.ARCHIVED && (
              <Badge variant="outline" className="text-muted-foreground">
                Dossier archivé · restauration non disponible
              </Badge>
            )}
          </div>
        }
      />

      <Tabs defaultValue="informations" className="gap-5">
        <TabsList className="h-11 w-full justify-start overflow-x-auto rounded-xl p-1 md:w-auto">
          <TabsTrigger value="informations" className="gap-1.5">
            Informations
          </TabsTrigger>
          <TabsTrigger value="reports" className="gap-1.5">
            Comptes rendus
            <span className="rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground">
              {reports.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="plans" className="gap-1.5">
            Plans
            <span className="rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground">
              {plans.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="history">Historique</TabsTrigger>
        </TabsList>

        <TabsContent value="informations" className="space-y-5">
          <PatientInformation overview={overview} />
        </TabsContent>
        <TabsContent value="reports" className="space-y-4">
          <PatientReports overview={overview} />
        </TabsContent>
        <TabsContent value="plans">
          <PatientPlans overview={overview} />
        </TabsContent>
        <TabsContent value="history">
          <PatientHistory overview={overview} />
        </TabsContent>
      </Tabs>

      <AlertDialog
        open={archiveOpen}
        onOpenChange={(open) => {
          if (!open) setArchiveOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archiver ce patient ?</AlertDialogTitle>
            <AlertDialogDescription>
              {patient.pseudonym} ({patient.uniqueNumber}) passera au statut «
              archivé ». Son historique reste consultable, mais aucune nouvelle
              mission ne pourra être créée.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archive.isPending}>
              Annuler
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-amber-600 text-white hover:bg-amber-700"
              disabled={archive.isPending}
              onClick={handleArchive}
            >
              Archiver
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
