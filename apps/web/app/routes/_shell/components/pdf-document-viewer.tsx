import { localEngine } from '@embedpdf/engine';
import {
  RenderLayer,
  renderPlugin,
  useRenderEvent,
} from '@embedpdf/react/render';
import { DocumentGate, Viewer } from '@embedpdf/react/runtime';
import type { OpenInput } from '@embedpdf/react/runtime';
import {
  Stage,
  stagePlugin,
  useStage,
  useStageState,
} from '@embedpdf/react/stage';
import { Button } from '@nutrilink/ui/components/button';
import { Maximize, Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

const engine = localEngine();
const plugins = [stagePlugin({ minZoom: 0.5, maxZoom: 4 }), renderPlugin()];

const PdfLockedFallback = () => (
  <PdfError message="Ce document PDF est verrouillé par mot de passe." />
);
const PdfOpenErrorFallback = () => (
  <PdfError message="Ce document PDF ne peut pas être affiché." />
);

export default function PdfDocumentViewer({
  documentId,
  blob,
  fileName,
  onReady,
}: {
  documentId: string;
  blob: Blob;
  fileName: string;
  onReady: () => void;
}) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;
    void blob
      .arrayBuffer()
      .then((buffer) => {
        if (active) setBytes(new Uint8Array(buffer));
      })
      .catch(() => {
        if (active) setHasError(true);
      });

    return () => {
      active = false;
    };
  }, [blob]);

  const initialDocuments = useMemo(() => {
    if (!bytes) return null;
    const source: OpenInput = {
      kind: 'bytes',
      id: documentId,
      bytes,
    };
    return [{ source, name: fileName }];
  }, [bytes, documentId, fileName]);

  if (hasError) {
    return <PdfError message="Le document PDF n’a pas pu être chargé." />;
  }
  if (!initialDocuments) return <PdfLoading />;

  return (
    <Viewer
      engine={engine}
      plugins={plugins}
      initialDocuments={initialDocuments}
    >
      <DocumentGate
        fallback={<PdfLoading />}
        locked={PdfLockedFallback}
        error={PdfOpenErrorFallback}
      >
        <PdfDocumentContent
          onReady={onReady}
          onError={() => setHasError(true)}
        />
      </DocumentGate>
    </Viewer>
  );
}

function PdfDocumentContent({
  onReady,
  onError,
}: {
  onReady: () => void;
  onError: () => void;
}) {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <PdfRenderStatus onReady={onReady} onError={onError} />
      <Stage className="min-h-0 flex-1 overflow-auto bg-muted/30">
        {() => <RenderLayer />}
      </Stage>
      <PdfZoomControls />
    </div>
  );
}

function PdfZoomControls() {
  const stage = useStage();
  const { zoomLevel } = useStageState();

  useEffect(() => {
    stage.zoomTo(1);
  }, [stage]);

  return (
    <div
      className="absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-1 rounded-full border bg-background/95 p-1 shadow-lg backdrop-blur"
      aria-label="Commandes de zoom du PDF"
      role="group"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11! rounded-full"
        aria-label="Réduire le zoom"
        onClick={() => stage.zoomOut()}
      >
        <ZoomOut className="size-4" aria-hidden />
      </Button>
      <output className="min-w-12 text-center text-xs font-medium text-muted-foreground tabular-nums">
        {Math.round(zoomLevel * 100)}%
      </output>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11! rounded-full"
        aria-label="Augmenter le zoom"
        onClick={() => stage.zoomIn()}
      >
        <ZoomIn className="size-4" aria-hidden />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11! rounded-full"
        aria-label="Ajuster à la page"
        onClick={() => stage.fitPage()}
      >
        <Maximize className="size-4" aria-hidden />
      </Button>
    </div>
  );
}

function PdfRenderStatus({
  onReady,
  onError,
}: {
  onReady: () => void;
  onError: () => void;
}) {
  useRenderEvent(
    (render) => render.onPictureStateChanged,
    ({ status }) => {
      if (status === 'ready') onReady();
      if (status === 'error') onError();
    },
  );
  return null;
}

function PdfLoading() {
  return (
    <div
      className="flex min-h-0 flex-1 items-center justify-center gap-2 p-6 text-sm text-muted-foreground"
      role="status"
    >
      <Loader2 className="size-4 animate-spin" aria-hidden />
      Ouverture du PDF…
    </div>
  );
}

function PdfError({ message }: { message: string }) {
  return (
    <div
      className="flex min-h-0 flex-1 items-center justify-center p-6 text-center text-sm text-destructive"
      role="alert"
    >
      {message}
    </div>
  );
}
