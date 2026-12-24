import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@nutrilink/ui/components/avatar';
import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import { useMutation } from '@tanstack/react-query';
import { Building2, Camera, Loader2, UserRound } from 'lucide-react';
import { useRef } from 'react';

import { api } from '~/lib/api';
import { useSession } from '~/lib/auth-client';
import { getErrorMessage, unwrap } from '~/lib/error';
import { initials } from '~/lib/format';
import { resolveAvatarSrc } from '~/lib/resolve-avatar-src';

const MAX_INPUT_BYTES = 2 * 1024 * 1024;
const ACCEPT = 'image/png,image/jpeg,image/webp';

export function useUploadProfileImage() {
  return useMutation({
    mutationFn: async (file: File) => {
      return unwrap(await api.profiles.image.post({ file }));
    },
  });
}

export function AvatarPicker({
  value,
  onChange,
  firstName,
  lastName,
  variant = 'avatar',
  size = 'xl',
  label = 'photo de profil',
  className,
}: {
  value: string | null;
  onChange: (imageUrl: string | null) => void;
  firstName?: string;
  lastName?: string;
  variant?: 'avatar' | 'establishment';
  size?: 'lg' | 'xl';
  label?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { refetch } = useSession();
  const upload = useUploadProfileImage();
  const busy = upload.isPending;
  const box = size === 'xl' ? 'size-24' : 'size-16';
  const imageSrc = value ? resolveAvatarSrc(value) : undefined;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!ACCEPT.includes(file.type)) {
      toast.add({
        type: 'error',
        title: 'Format non supporté',
        description: 'Utilisez PNG, JPEG ou WebP.',
      });
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      toast.add({
        type: 'error',
        title: 'Image trop volumineuse · 2 Mo maximum.',
      });
      return;
    }
    try {
      const { imageUrl } = await upload.mutateAsync(file);
      onChange(imageUrl);
      await refetch({ query: { disableCookieCache: true } });
    } catch (error) {
      toast.add({
        type: 'error',
        title: "Impossible d'enregistrer la photo",
        description: getErrorMessage(error, 'Réessayez plus tard.'),
      });
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className={cn('flex items-center gap-4', className)}>
      <div className={cn('relative shrink-0', box)}>
        {variant === 'avatar' ? (
          <Avatar className={cn(box, 'border border-border shadow-sm')}>
            {imageSrc && (
              <AvatarImage
                src={imageSrc}
                alt={`Photo de profil · ${firstName ?? ''} ${lastName ?? ''}`}
              />
            )}
            <AvatarFallback className="bg-emerald-100 font-semibold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
              {firstName || lastName ? (
                initials(firstName ?? '', lastName ?? '')
              ) : (
                <UserRound className="size-1/2" aria-hidden />
              )}
            </AvatarFallback>
          </Avatar>
        ) : (
          <div
            className={cn(
              'flex items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/50 shadow-sm',
              box,
            )}
          >
            {imageSrc ? (
              <img
                src={imageSrc}
                alt={`Photo de l'établissement`}
                className="size-full object-cover"
              />
            ) : (
              <Building2
                className="size-1/3 text-muted-foreground"
                aria-hidden
              />
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          aria-label={`Changer la ${label}`}
          className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full border bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Camera className="size-4" aria-hidden />
          )}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          onChange={(e) => void pick(e.target.files?.[0])}
          aria-hidden
          tabIndex={-1}
        />
      </div>
      <div className="flex flex-col items-start gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          <Camera className="size-4" aria-hidden />
          {value ? 'Changer la photo' : 'Ajouter une photo'}
        </Button>
        <p className="text-[11px] leading-tight text-muted-foreground">
          PNG, JPEG ou WebP · 2 Mo maximum
        </p>
      </div>
    </div>
  );
}
