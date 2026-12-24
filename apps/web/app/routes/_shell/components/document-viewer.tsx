import { useValue } from '@legendapp/state/react';
import { Button } from '@nutrilink/ui/components/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@nutrilink/ui/components/sheet';
import {
  Check,
  ImageOff,
  Loader2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';

import { appStore$ } from '~/lib/store';

const PdfDocumentViewer = lazy(() => import('./pdf-document-viewer'));

export type ViewableDocumentMimeType =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp';

export type OpenDocumentInput = {
  blob: Blob;
  fileName: string;
  mimeType: string;
  onConsult?: () => void;
  onReady?: () => void;
};

type ActiveDocument = OpenDocumentInput & {
  id: number;
  mimeType: ViewableDocumentMimeType;
};

type DocumentViewerContextValue = {
  openDocument: (document: OpenDocumentInput) => void;
};

const DocumentViewerContext = createContext<DocumentViewerContextValue | null>(
  null,
);

let documentSequence = 0;

export function DocumentViewerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activeDocument, setActiveDocument] = useState<ActiveDocument | null>(
    null,
  );

  const openDocument = useCallback((document: OpenDocumentInput) => {
    const mimeType = getViewableDocumentMimeType(document.mimeType);
    if (!mimeType) {
      throw new Error('Ce format de document ne peut pas être visualisé.');
    }

    documentSequence += 1;
    setActiveDocument({ ...document, id: documentSequence, mimeType });
  }, []);

  const closeDocument = useCallback(() => setActiveDocument(null), []);
  const contextValue = useMemo(() => ({ openDocument }), [openDocument]);

  return (
    <DocumentViewerContext.Provider value={contextValue}>
      {children}
      <DocumentViewerDialog
        key={activeDocument?.id ?? 'closed'}
        document={activeDocument}
        onClose={closeDocument}
      />
    </DocumentViewerContext.Provider>
  );
}

export function useDocumentViewer() {
  const context = useContext(DocumentViewerContext);
  if (!context) {
    throw new Error(
      'Le visualiseur de documents doit être utilisé dans le shell authentifié.',
    );
  }
  return context;
}

export function getViewableDocumentMimeType(
  mimeType: string,
): ViewableDocumentMimeType | null {
  const normalizedMimeType = mimeType.split(';', 1)[0]?.trim().toLowerCase();
  if (
    normalizedMimeType === 'application/pdf' ||
    normalizedMimeType === 'image/jpeg' ||
    normalizedMimeType === 'image/png' ||
    normalizedMimeType === 'image/webp'
  ) {
    return normalizedMimeType;
  }
  return null;
}

function DocumentViewerDialog({
  document,
  onClose,
}: {
  document: ActiveDocument | null;
  onClose: () => void;
}) {
  const [isReady, setIsReady] = useState(false);
  const sidebarCollapsed = useValue(appStore$.ui.sidebar.collapsed);

  const markReady = useCallback(() => {
    setIsReady(true);
    document?.onReady?.();
  }, [document]);

  const confirmConsultation = () => {
    if (!document?.onConsult || !isReady) return;
    document.onConsult();
    onClose();
  };

  return (
    <Sheet
      open={Boolean(document)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={false}
        style={
          {
            '--viewer-left': sidebarCollapsed ? '4rem' : '15rem',
          } as CSSProperties
        }
        className="flex flex-col gap-0 overflow-hidden p-0 max-md:inset-x-0! max-md:bottom-0! max-md:top-auto! max-md:h-[94dvh]! max-md:w-screen! max-md:max-w-none! max-md:rounded-b-none max-md:rounded-t-2xl max-md:border-l-0! max-md:border-t md:left-[var(--viewer-left)] md:w-auto! md:max-w-none! md:rounded-none md:transition-[left] md:duration-300"
      >
        {document && (
          <>
            <SheetHeader className="relative flex min-h-14 shrink-0 flex-row items-center gap-2 border-b bg-muted/30 px-3 py-1.5 pr-[4.5rem] text-left sm:px-5 sm:pr-20">
              <div className="min-w-0 flex-1">
                <SheetTitle
                  className="truncate font-display text-sm sm:text-base"
                  title={document.fileName}
                >
                  {document.fileName}
                </SheetTitle>
              </div>
              {document.onConsult && (
                <Button
                  type="button"
                  className="h-11 shrink-0 gap-1.5 px-2.5 text-xs sm:px-3 sm:text-sm"
                  disabled={!isReady}
                  onClick={confirmConsultation}
                >
                  <Check className="size-4" aria-hidden />
                  J’ai consulté
                </Button>
              )}
            </SheetHeader>

            <div
              className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-stone-100 dark:bg-stone-900"
              role="region"
              aria-label={`Aperçu de ${document.fileName}`}
            >
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                {document.mimeType === 'application/pdf' ? (
                  <Suspense fallback={<DocumentLoading />}>
                    <PdfDocumentViewer
                      key={document.id}
                      documentId={`nutrilink-document-${document.id}`}
                      blob={document.blob}
                      fileName={document.fileName}
                      onReady={markReady}
                    />
                  </Suspense>
                ) : (
                  <ImageDocumentViewer
                    key={document.id}
                    blob={document.blob}
                    fileName={document.fileName}
                    onReady={markReady}
                  />
                )}
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-3 top-1.5 size-[44px]!"
              aria-label="Fermer la visionneuse"
              onClick={onClose}
            >
              <X className="size-4" aria-hidden />
            </Button>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ImageDocumentViewer({
  blob,
  fileName,
  onReady,
}: {
  blob: Blob;
  fileName: string;
  onReady: () => void;
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(blob);
    // The URL must be recreated when StrictMode replays this effect.
    // oxlint-disable-next-line react/set-state-in-effect
    setImageUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);

  if (hasError) {
    return <DocumentError message="Cette image n’a pas pu être affichée." />;
  }

  if (!imageUrl) return <DocumentLoading />;

  return (
    <TransformWrapper initialScale={1} minScale={0.5} maxScale={5} centerOnInit>
      {({ zoomIn, zoomOut, resetTransform, state }) => (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-hidden">
            <TransformComponent
              wrapperStyle={{ height: '100%', width: '100%' }}
              contentStyle={{ height: '100%', width: '100%' }}
            >
              <img
                src={imageUrl}
                alt={fileName}
                draggable={false}
                className="max-h-full max-w-full select-none object-contain"
                onLoad={onReady}
                onError={() => setHasError(true)}
              />
            </TransformComponent>
          </div>
          <div
            className="absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-1 rounded-full border bg-background/95 p-1 shadow-lg backdrop-blur"
            aria-label="Commandes de zoom de l’image"
            role="group"
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11! rounded-full"
              aria-label="Réduire le zoom"
              onClick={() => void zoomOut()}
            >
              <ZoomOut className="size-4" aria-hidden />
            </Button>
            <output className="min-w-12 text-center text-xs font-medium text-muted-foreground tabular-nums">
              {Math.round(state.scale * 100)}%
            </output>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11! rounded-full"
              aria-label="Augmenter le zoom"
              onClick={() => void zoomIn()}
            >
              <ZoomIn className="size-4" aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11! rounded-full"
              aria-label="Réinitialiser le zoom"
              onClick={() => void resetTransform()}
            >
              <RotateCcw className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      )}
    </TransformWrapper>
  );
}

function DocumentLoading() {
  return (
    <div
      className="flex min-h-0 flex-1 items-center justify-center gap-2 p-6 text-sm text-muted-foreground"
      role="status"
    >
      <Loader2 className="size-4 animate-spin" aria-hidden />
      Chargement du document…
    </div>
  );
}

function DocumentError({ message }: { message: string }) {
  return (
    <div
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-destructive"
      role="alert"
    >
      <ImageOff className="size-6" aria-hidden />
      {message}
    </div>
  );
}
