import {
  CreateMessageSchema,
  MISSION_MESSAGE_MAX_LENGTH,
} from '@nutrilink/api/schemas';
import type {
  CreateMessageInput,
  MessageResponse,
  MissionResponse,
} from '@nutrilink/api/schemas';
import { Avatar, AvatarFallback } from '@nutrilink/ui/components/avatar';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@nutrilink/ui/components/sheet';
import { Textarea } from '@nutrilink/ui/components/textarea';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCheck,
  Loader2,
  MessageCircle,
  MessagesSquare,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { useSession } from '~/lib/auth-client';
import { env } from '~/lib/env';
import { getErrorMessage } from '~/lib/error';
import { createTypeboxResolver } from '~/lib/typebox-resolver';
import { EmptyState } from '~/routes/_shell/components/empty-state';

import { useMissionDetailActions } from '../hooks/use-mission-detail-actions';
import { missionsQueryOptions } from '../missions.queries';

export const MissionMessaging = ({
  mission,
  isPrescriber,
}: {
  mission: MissionResponse;
  isPrescriber: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const query = useInfiniteQuery(missionsQueryOptions.messages(mission.id));
  const queryClient = useQueryClient();
  const { markMessagesRead, sendMessage } = useMissionDetailActions();
  const { data: session } = useSession();
  const form = useForm<CreateMessageInput>({
    resolver: createTypeboxResolver<CreateMessageInput>(CreateMessageSchema),
    defaultValues: { content: '' },
  });
  const content = useWatch({ control: form.control, name: 'content' }) ?? '';
  const bottomRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const lastMarkedMessageIdRef = useRef<string | null>(null);
  const messages =
    query.data?.pages.flatMap((page) => page.messages).toReversed() ?? [];
  const messageCount =
    query.data?.pages[0]?.pagination.total ?? messages.length;
  const lastMessage = messages.at(-1);
  const latestMessageId = lastMessage?.id;
  const latestIncomingMessageId = messages.findLast(
    (message) => message.senderId !== session?.user.id,
  )?.id;
  const groups = groupMessagesByDay(messages);

  useEffect(() => {
    if (!open || !session?.user.id) return;

    const invalidateMessages = () =>
      void queryClient.invalidateQueries({
        queryKey: missionsQueryOptions.messages(mission.id).queryKey,
      });
    const eventSource = new EventSource(
      `${env.API_URL}/api/v1/missions/${encodeURIComponent(mission.id)}/messages/events`,
      { withCredentials: true },
    );

    invalidateMessages();
    eventSource.addEventListener('open', invalidateMessages);
    eventSource.addEventListener('message.created', invalidateMessages);
    eventSource.addEventListener('message.read', invalidateMessages);

    return () => eventSource.close();
  }, [mission.id, open, queryClient, session?.user.id]);

  useEffect(() => {
    if (!open) {
      lastMarkedMessageIdRef.current = null;
      return;
    }
    if (
      !query.isSuccess ||
      !latestIncomingMessageId ||
      lastMarkedMessageIdRef.current === latestIncomingMessageId
    ) {
      return;
    }

    lastMarkedMessageIdRef.current = latestIncomingMessageId;
    markMessagesRead.mutate(mission.id, {
      onError: (error) => {
        lastMarkedMessageIdRef.current = null;
        toast.add({
          type: 'error',
          title: 'Accusé de lecture impossible',
          description: getErrorMessage(
            error,
            'Impossible de confirmer la lecture des messages.',
          ),
        });
      },
    });
  }, [
    latestIncomingMessageId,
    lastMarkedMessageIdRef,
    markMessagesRead,
    mission.id,
    open,
    query.isSuccess,
  ]);

  useEffect(() => {
    if (!open) {
      isNearBottomRef.current = true;
      return;
    }
    if (!latestMessageId || !isNearBottomRef.current) return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [latestMessageId, open]);

  const submitMessage = form.handleSubmit(({ content: messageContent }) => {
    const trimmedContent = messageContent.trim();
    if (!trimmedContent) {
      form.setError('content', {
        type: 'validate',
        message: 'Le message ne peut pas être vide.',
      });
      return;
    }
    sendMessage.mutate(
      { missionId: mission.id, content: trimmedContent },
      {
        onSuccess: () => form.reset(),
        onError: (error) =>
          toast.add({
            type: 'error',
            title: 'Envoi impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé ce message.',
            ),
          }),
      },
    );
  });

  return (
    <>
      <Button
        type="button"
        size="lg"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={
          messageCount > 0
            ? `Ouvrir la messagerie, ${messageCount} message${messageCount > 1 ? 's' : ''}`
            : 'Ouvrir la messagerie'
        }
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 size-12 cursor-pointer rounded-full border border-emerald-500/30 bg-emerald-600 p-0 text-white shadow-lg shadow-emerald-950/15 transition-[background-color,box-shadow] hover:bg-emerald-700 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:right-6 sm:h-12 sm:w-auto sm:gap-2 sm:px-4"
      >
        <MessagesSquare className="size-5" aria-hidden />
        <span className="hidden sm:inline">Messagerie</span>
        {messageCount > 0 && (
          <Badge
            variant="secondary"
            className="absolute -right-1.5 -top-1.5 min-w-5 justify-center rounded-full border-2 border-background bg-emerald-50 px-1.5 font-mono text-[11px] text-emerald-800 shadow-sm dark:bg-emerald-950 dark:text-emerald-100 sm:static sm:border-0 sm:bg-secondary sm:text-secondary-foreground sm:shadow-none"
            aria-hidden
          >
            {messageCount > 99 ? '99+' : messageCount}
          </Badge>
        )}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          overlayClassName="max-md:bg-black/40 md:bg-transparent md:backdrop-blur-none"
          className={cn(
            'flex flex-col gap-0 overflow-hidden p-0',
            'inset-y-auto! right-4! bottom-4! h-[min(40rem,calc(100dvh-2rem))]! w-[25rem]! max-w-[calc(100dvw-2rem)]! rounded-2xl border shadow-2xl',
            'max-md:inset-x-0! max-md:bottom-0! max-md:top-auto! max-md:h-[85dvh]! max-md:w-full! max-md:max-w-none! max-md:rounded-b-none max-md:rounded-t-2xl',
          )}
        >
          <SheetHeader className="space-y-1.5 border-b bg-gradient-to-br from-emerald-50/80 to-transparent px-4 py-3.5 text-left dark:from-emerald-950/40">
            <div className="flex items-center gap-2 pr-8">
              <SheetTitle className="flex items-center gap-2 font-display text-base">
                <MessagesSquare
                  className="size-4 text-emerald-600"
                  aria-hidden
                />
                Messagerie de la mission
              </SheetTitle>
            </div>
            <SheetDescription className="flex items-start gap-1.5 text-xs leading-relaxed">
              <ShieldAlert
                className="mt-0.5 size-3.5 shrink-0 text-amber-500"
                aria-hidden
              />
              <span>
                N’incluez aucune information permettant d’identifier le patient
                · les échanges sont journalisés.
              </span>
            </SheetDescription>
          </SheetHeader>

          <div
            className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4"
            role="log"
            aria-label="Fil de discussion"
            aria-live="polite"
            onScroll={(event) => {
              const { scrollHeight, scrollTop, clientHeight } =
                event.currentTarget;
              isNearBottomRef.current =
                scrollHeight - scrollTop - clientHeight <= 80;
            }}
          >
            {query.isPending ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Chargement des messages…
              </div>
            ) : query.isError ? (
              <EmptyState
                icon={MessageCircle}
                title="Messagerie indisponible"
                description={getErrorMessage(
                  query.error,
                  'Impossible de charger les messages de cette mission.',
                )}
                action={
                  <Button
                    variant="outline"
                    onClick={() => void query.refetch()}
                  >
                    Réessayer
                  </Button>
                }
                compact
              />
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                  <MessagesSquare className="size-6" aria-hidden />
                </span>
                <p className="text-sm font-medium">Aucun message</p>
                <p className="max-w-56 text-xs text-muted-foreground">
                  Commencez la discussion pour clarifier le brief ou le plan.
                </p>
              </div>
            ) : (
              <>
                {query.hasNextPage && (
                  <div className="flex justify-center">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={query.isFetchingNextPage}
                      onClick={() => void query.fetchNextPage()}
                    >
                      {query.isFetchingNextPage
                        ? 'Chargement…'
                        : 'Charger les messages précédents'}
                    </Button>
                  </div>
                )}
                {groups.map((group) => (
                  <div key={group.day} className="space-y-3">
                    <div className="sticky top-0 z-10 flex justify-center">
                      <span className="rounded-full border bg-background/90 px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur">
                        {group.label}
                      </span>
                    </div>
                    {groupMessagesByMinute(group.messages).map((run) => (
                      <MessageBubble
                        key={run.messages[0].id}
                        messages={run.messages}
                        mine={run.senderId === session?.user.id}
                        otherPartyLabel={
                          isPrescriber ? 'Exécutant' : 'Prescripteur'
                        }
                      />
                    ))}
                  </div>
                ))}
              </>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={submitMessage}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 gap-y-1 border-t bg-card px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <div className="col-start-1 row-start-1 min-w-0">
              <label
                htmlFor={`mission-message-${mission.id}`}
                className="sr-only"
              >
                Nouveau message
              </label>
              <Textarea
                id={`mission-message-${mission.id}`}
                {...form.register('content')}
                maxLength={MISSION_MESSAGE_MAX_LENGTH}
                rows={1}
                placeholder="Écrivez votre message…"
                aria-label="Votre message"
                aria-describedby={`mission-message-hint-${mission.id}`}
                className="max-h-24 min-h-12 resize-none overflow-y-auto overscroll-contain rounded-xl bg-muted/40"
                disabled={sendMessage.isPending}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && event.ctrlKey) {
                    event.preventDefault();
                    if (!sendMessage.isPending) {
                      event.currentTarget.form?.requestSubmit();
                    }
                  }
                }}
              />
            </div>
            <div className="col-start-1 row-start-2 min-w-0">
              {form.formState.errors.content?.message && (
                <p className="mt-1 text-xs text-destructive" role="alert">
                  {form.formState.errors.content.message}
                </p>
              )}
              <p
                id={`mission-message-hint-${mission.id}`}
                className="mt-1 text-[11px] leading-4 text-muted-foreground"
              >
                Ctrl + Entrée : envoyer · Entrée : nouvelle ligne
              </p>
            </div>
            <Button
              type="submit"
              className="col-start-2 row-start-1 size-11 shrink-0 rounded-full p-0 sm:w-auto sm:gap-2 sm:px-4"
              disabled={sendMessage.isPending || !content.trim()}
              aria-label="Envoyer le message"
            >
              {sendMessage.isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Send className="size-4" aria-hidden />
              )}
              <span className="hidden sm:inline">Envoyer</span>
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
};

interface MessageDayGroup {
  day: string;
  label: string;
  messages: MessageResponse[];
}

function groupMessagesByDay(messages: MessageResponse[]): MessageDayGroup[] {
  const groups: MessageDayGroup[] = [];
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  for (const message of messages) {
    const date = new Date(message.createdAt);
    const day = date.toDateString();
    const existing = groups.at(-1);
    if (existing?.day === day) {
      existing.messages.push(message);
      continue;
    }

    const label =
      day === today.toDateString()
        ? 'Aujourd’hui'
        : day === yesterday.toDateString()
          ? 'Hier'
          : date.toLocaleDateString('fr-FR', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            });
    groups.push({ day, label, messages: [message] });
  }

  return groups;
}

interface MessageRun {
  senderId: string;
  messages: [MessageResponse, ...MessageResponse[]];
}

function groupMessagesByMinute(messages: MessageResponse[]): MessageRun[] {
  const runs: MessageRun[] = [];

  for (const message of messages) {
    const run = runs.at(-1);
    const previousMessage = run?.messages.at(-1);
    const messageMinute = Math.floor(
      new Date(message.createdAt).getTime() / 60_000,
    );
    const previousMinute = previousMessage
      ? Math.floor(new Date(previousMessage.createdAt).getTime() / 60_000)
      : undefined;

    if (
      run &&
      previousMessage &&
      run.senderId === message.senderId &&
      previousMinute === messageMinute
    ) {
      run.messages.push(message);
      continue;
    }

    runs.push({ senderId: message.senderId, messages: [message] });
  }

  return runs;
}

function MessageBubble({
  messages,
  mine,
  otherPartyLabel,
}: {
  messages: [MessageResponse, ...MessageResponse[]];
  mine: boolean;
  otherPartyLabel: string;
}) {
  const firstMessage = messages[0];
  const lastMessage = messages.at(-1) ?? firstMessage;
  const senderLabel = mine ? 'Vous' : otherPartyLabel;

  return (
    <div
      className={cn(
        'flex min-w-0 items-end gap-2',
        mine ? 'justify-end' : 'justify-start',
      )}
    >
      {!mine && (
        <Avatar className="size-7 shrink-0 border" aria-hidden>
          <AvatarFallback className="bg-emerald-100 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
            {otherPartyLabel === 'Exécutant' ? 'E' : 'P'}
          </AvatarFallback>
        </Avatar>
      )}
      <div className="flex min-w-0 max-w-[78%] flex-1 flex-col space-y-0.5">
        <p
          className={cn(
            'flex items-center gap-1.5 text-xs text-muted-foreground',
            mine && 'justify-end',
          )}
        >
          {senderLabel}
          <span aria-hidden>·</span>
          {new Date(firstMessage.createdAt).toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
        <div
          className={cn('flex min-w-0 flex-col gap-0.5', mine && 'items-end')}
        >
          {messages.map((message, index) => {
            const position =
              messages.length === 1
                ? 'single'
                : index === 0
                  ? 'first'
                  : index === messages.length - 1
                    ? 'last'
                    : 'middle';

            return (
              <p
                key={message.id}
                className={cn(
                  'w-fit max-w-full whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-xl px-3 py-2 text-sm leading-relaxed',
                  mine
                    ? 'ml-auto bg-emerald-600 text-white'
                    : 'border bg-card text-foreground',
                  position === 'single' && (mine ? 'rounded-br' : 'rounded-bl'),
                  position === 'first' && (mine ? 'rounded-br' : 'rounded-bl'),
                  position === 'middle' && (mine ? 'rounded-r' : 'rounded-l'),
                  position === 'last' && [
                    mine ? 'rounded-tr rounded-br' : 'rounded-tl rounded-bl',
                  ],
                )}
              >
                {message.content}
              </p>
            );
          })}
        </div>
        {mine && lastMessage.isRead && (
          <p className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
            <CheckCheck className="size-3" aria-hidden /> Lu
          </p>
        )}
      </div>
    </div>
  );
}
