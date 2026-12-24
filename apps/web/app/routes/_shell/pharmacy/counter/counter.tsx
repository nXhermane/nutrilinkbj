import {
  PaymentMethod,
  type PaymentMethod as PaymentMethodType,
} from '@nutrilink/database/enums';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { ApiError, getErrorMessage } from '~/lib/error';
import { formatFcfa } from '~/lib/format';

import { PageHeader } from '../../components/page-header';
import { CounterCodeForm } from './components/counter-code-form';
import { CounterCompletion } from './components/counter-completion';
import { CounterWorkflow } from './components/counter-workflow';
import {
  confirmPickup,
  fetchPrintDocument,
  payWithdrawal,
  printWithdrawal,
  reprintWithdrawal,
  searchWithdrawal,
} from './counter.mutations';
import type {
  CounterError,
  PaymentRecord,
  PrintRecord,
  WorkflowContext,
} from './counter.type';

function errorMessage(error: unknown, fallback: string) {
  return getErrorMessage(error, fallback);
}

export default function PharmacyCounterScreen() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [workflow, setWorkflow] = useState<WorkflowContext | null>(null);
  const [error, setError] = useState<CounterError | null>(null);
  const [step, setStep] = useState(2);
  // À la demande de l’équipe, le comptoir prend en charge uniquement l’encaissement en espèces.
  const paymentMethod: PaymentMethodType = PaymentMethod.CASH;
  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [printRecord, setPrintRecord] = useState<PrintRecord | null>(null);
  const [documentOpened, setDocumentOpened] = useState(false);
  const [documentOpening, setDocumentOpening] = useState(false);
  const [done, setDone] = useState(false);

  const searchMutation = useMutation({ mutationFn: searchWithdrawal });
  const paymentMutation = useMutation({
    mutationFn: ({
      missionId,
      method,
    }: {
      missionId: string;
      method: PaymentMethodType;
    }) => payWithdrawal(missionId, method),
  });
  const reprintMutation = useMutation({
    mutationFn: ({
      missionId,
      method,
    }: {
      missionId: string;
      method: PaymentMethodType;
    }) => reprintWithdrawal(missionId, method),
  });
  const printMutation = useMutation({ mutationFn: printWithdrawal });
  const pickupMutation = useMutation({ mutationFn: confirmPickup });
  const workflowBusy =
    searchMutation.isPending ||
    paymentMutation.isPending ||
    reprintMutation.isPending ||
    printMutation.isPending ||
    pickupMutation.isPending ||
    documentOpening;

  const reset = () => {
    setCode('');
    setWorkflow(null);
    setError(null);
    setStep(2);
    setPayment(null);
    setPrintRecord(null);
    setDocumentOpened(false);
    setDocumentOpening(false);
    setDone(false);
    searchMutation.reset();
    paymentMutation.reset();
    reprintMutation.reset();
    printMutation.reset();
    pickupMutation.reset();
  };

  const handleSearch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedCode = code.trim().toUpperCase();
    if (normalizedCode.length !== 10) return;

    setError(null);
    setWorkflow(null);
    setPayment(null);
    setPrintRecord(null);
    setDocumentOpened(false);
    setDone(false);

    try {
      const result = await searchMutation.mutateAsync(normalizedCode);
      if (!result.isAvailable) {
        setError(
          result.isExpired
            ? {
                title: 'Ordonnancier expiré',
                message: 'La période autorisée pour le retrait est dépassée.',
              }
            : {
                title: 'Plan indisponible',
                message: 'Ce plan n’est pas encore disponible en officine.',
              },
        );
        return;
      }

      const isPickupResume =
        result.hasActivePayment &&
        result.latestPrint !== null &&
        !result.latestPrint.deliveredToPatient;
      const isReprint = result.latestPrint?.deliveredToPatient === true;
      setWorkflow({
        ...result,
        code: normalizedCode,
        isReprint,
        isPickupResume,
      });
      setPayment(
        !isReprint && result.hasActivePayment ? result.lastPayment : null,
      );
      setPrintRecord(
        isPickupResume && result.latestPrint ? result.latestPrint : null,
      );
      setStep(
        isPickupResume || (!isReprint && result.hasActivePayment) ? 3 : 2,
      );
    } catch (caught) {
      const notFound =
        caught instanceof ApiError && caught.code === 'NOT_FOUND';
      if (notFound) setCode('');
      setError({
        title: notFound ? 'Code introuvable' : 'Vérification impossible',
        message: notFound
          ? 'Aucun retrait ne correspond à ce code. Vérifiez les caractères sur l’ordonnancier puis saisissez-le à nouveau.'
          : errorMessage(
              caught,
              'Une erreur est survenue. Vérifiez votre connexion puis réessayez.',
            ),
        refocusCode: notFound,
      });
    }
  };

  const handlePayment = async () => {
    if (!workflow) return;
    try {
      if (workflow.isReprint) {
        const printed = await reprintMutation.mutateAsync({
          missionId: workflow.missionId,
          method: paymentMethod,
        });
        setPrintRecord(printed);
        setStep(3);

        try {
          const refreshed = await searchWithdrawal(workflow.code);
          setPayment(refreshed.lastPayment);
        } catch {
          setPayment(null);
        }

        toast.add({
          type: 'success',
          title: 'Duplicata enregistré',
          description: `Nouveau paiement · ${formatFcfa(workflow.amounts.totalAmount)}`,
        });
        return;
      }

      const paid = await paymentMutation.mutateAsync({
        missionId: workflow.missionId,
        method: paymentMethod,
      });
      setPayment(paid);
      setStep(3);
      toast.add({
        type: 'success',
        title: 'Paiement enregistré',
        description: formatFcfa(paid.totalAmount),
      });
    } catch (caught) {
      toast.add({
        type: 'error',
        title: workflow.isReprint
          ? 'Réimpression impossible'
          : 'Encaissement impossible',
        description: errorMessage(caught, 'Réessayez dans quelques instants.'),
      });
    }
  };

  const handlePrint = async () => {
    if (!workflow) return;

    const popup = window.open('about:blank', '_blank');
    if (!popup) {
      toast.add({
        type: 'error',
        title: 'Nouvel onglet bloqué',
        description: 'Autorisez les fenêtres contextuelles pour ouvrir le PDF.',
      });
      return;
    }
    popup.opener = null;
    setDocumentOpening(true);

    try {
      const record =
        printRecord ?? (await printMutation.mutateAsync(workflow.missionId));
      setPrintRecord(record);
      const document = await fetchPrintDocument(record.documentUrl);
      const objectUrl = URL.createObjectURL(document);
      popup.location.replace(objectUrl);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 120_000);
      setDocumentOpened(true);
      toast.add({
        type: 'success',
        title: 'Document prêt',
        description: 'Le PDF protégé est ouvert dans un nouvel onglet.',
      });
    } catch (caught) {
      popup.close();
      toast.add({
        type: 'error',
        title: 'Ouverture du PDF impossible',
        description: errorMessage(
          caught,
          'Vérifiez votre connexion puis réessayez.',
        ),
      });
    } finally {
      setDocumentOpening(false);
    }
  };

  const handlePickup = async () => {
    if (!workflow) return;
    try {
      await pickupMutation.mutateAsync(workflow.missionId);
      setDone(true);
      toast.add({
        type: 'success',
        title: 'Remise confirmée',
        description: 'La mission a été clôturée.',
      });
    } catch (caught) {
      toast.add({
        type: 'error',
        title: 'Confirmation impossible',
        description: errorMessage(caught, 'Réessayez dans quelques instants.'),
      });
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        back={
          <Button
            variant="ghost"
            className="min-h-11 gap-2"
            onClick={() => navigate('/pharmacy')}
          >
            <ArrowLeft className="size-4" aria-hidden />
            Vue d’ensemble officine
          </Button>
        }
        title="Retrait de plan"
        description="Saisissez le code à 10 caractères communiqué par le patient pour vérifier le retrait."
        actions={
          workflow && !done ? (
            <>
              {workflow.isPickupResume ? (
                <Badge className="border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300">
                  Remise en attente
                </Badge>
              ) : workflow.isReprint ? (
                <Badge className="border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300">
                  Duplicata
                </Badge>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 gap-2"
                onClick={reset}
                disabled={workflowBusy}
              >
                <RotateCcw className="size-4" aria-hidden />
                Rechercher un autre code
              </Button>
            </>
          ) : undefined
        }
      />

      <CounterCodeForm
        code={code}
        error={error}
        isBusy={workflowBusy}
        isSearching={searchMutation.isPending}
        onCodeChange={(value) => {
          setCode(value);
          setError(null);
        }}
        onSubmit={handleSearch}
      />

      {workflow && !done && (
        <CounterWorkflow
          workflow={workflow}
          step={step}
          paymentMethod={paymentMethod}
          payment={payment}
          printRecord={printRecord}
          documentOpened={documentOpened}
          documentOpening={documentOpening}
          paymentPending={paymentMutation.isPending}
          reprintPending={reprintMutation.isPending}
          printPending={printMutation.isPending}
          pickupPending={pickupMutation.isPending}
          onStepChange={setStep}
          onPayment={handlePayment}
          onPrint={handlePrint}
          onPickup={handlePickup}
        />
      )}

      {done && workflow && (
        <CounterCompletion
          workflow={workflow}
          payment={payment}
          paymentMethod={paymentMethod}
          printRecord={printRecord}
          onReset={reset}
          onReturn={() => navigate('/pharmacy')}
        />
      )}
    </div>
  );
}
