import {
  PharmacyMemberRow,
  PharmacyRow,
  ReviewStatus,
  UserRole,
} from '@nutrilink/database';
import { OnpbSection } from '@nutrilink/database/enums';

import { db } from '../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  ExternalServiceError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors';
import { logger } from '../../lib/logger';
import type { FileStore } from '../../providers/storage/storage.interface';
import { buildAuditChanges } from '../../utils/build-audit-changes';
import { detectChanges } from '../../utils/detecte-changes';
import {
  NUTRITIONIST_AUDIT_POLICY,
  PHARMACY_AUDIT_POLICY,
  PROFILE_AUDIT_ACTIONS,
  PROFILE_RESOURCES_TYPE,
  logAudit,
} from './profiles.audit';
import {
  buildProfileImagePath,
  buildProfileImageStorageKey,
  computeProfileImageChecksum,
  detectProfileImageType,
  parseProfileImageToken,
  profileImageVersion,
} from './profiles.image';
import {
  ExtendedNutritionistProfileRow,
  toNutritionistProfileResponse,
  toPharmacyMemberResponse,
  toPharmacyResponse,
} from './profiles.mappers';
import { PROFILE_IMAGE_MAX_SIZE_BYTES } from './profiles.types';
import type {
  CompleteNutritionistProfileInput,
  CompletePharmacyProfileInput,
  NutritionistProfileResponse,
  PharmacyMemberResponse,
  PharmacyResponse,
  ProfileAuditContext,
  ProfileImageResponse,
  ProfileMeResponse,
  UpdateNutritionistProfileInput,
  UpdatePharmacyProfileInput,
} from './profiles.types';

type UserRoleValue = (typeof UserRole)[keyof typeof UserRole];

async function requireUserWithRole(
  userId: string,
  role: UserRoleValue,
  forbiddenMessage: string,
) {
  const user = await db.orm.public.User.where({ id: userId }).first();
  if (!user) {
    throw new NotFoundError('Compte');
  }
  if (user.role !== role) {
    throw new ForbiddenError(forbiddenMessage);
  }
  return user;
}

export async function getMyProfile(userId: string): Promise<ProfileMeResponse> {
  const user = await db.orm.public.User.where({ id: userId }).first();
  if (!user) {
    throw new NotFoundError('Compte');
  }

  if (user.role === UserRole.NUTRITIONIST) {
    const profile = await db.orm.public.NutritionistProfile.where({
      userId,
    })
      .include('user', (u) => u.select('email', 'image', 'status'))
      .include('receivedReviews', (r) =>
        r.where({ status: ReviewStatus.PUBLISHED }).avg('overallRating'),
      )
      .first();
    return {
      userId: user.id,
      role: user.role,
      complete: !!profile,
      nutritionistProfile: profile
        ? toNutritionistProfileResponse(
            profile as ExtendedNutritionistProfileRow,
          )
        : null,
      pharmacy: null,
      pharmacyMembership: null,
    };
  }

  if (user.role === UserRole.PHARMACY) {
    const membership = await db.orm.public.PharmacyMember.where({
      userId,
    }).first();

    if (!membership) {
      return {
        userId: user.id,
        role: user.role,
        complete: false,
        nutritionistProfile: null,
        pharmacy: null,
        pharmacyMembership: null,
      };
    }

    const pharmacy = await db.orm.public.Pharmacy.where({
      id: membership.pharmacyId,
    }).first();

    return {
      userId: user.id,
      role: user.role,
      complete: !!pharmacy && membership.isActive,
      nutritionistProfile: null,
      pharmacy: pharmacy ? toPharmacyResponse(pharmacy as PharmacyRow) : null,
      pharmacyMembership: toPharmacyMemberResponse(
        membership as PharmacyMemberRow,
      ),
    };
  }

  return {
    userId: user.id,
    role: user.role,
    complete: true,
    nutritionistProfile: null,
    pharmacy: null,
    pharmacyMembership: null,
  };
}

export async function completeNutritionistProfile(
  userId: string,
  input: CompleteNutritionistProfileInput,
  auditContext: ProfileAuditContext,
): Promise<NutritionistProfileResponse> {
  const user = await requireUserWithRole(
    userId,
    UserRole.NUTRITIONIST,
    'Rôle insuffisant pour compléter ce profil',
  );

  const profile = await db.transaction(async (tx) => {
    const [inserted] = await tx.orm.public.NutritionistProfile.createAll(
      [
        {
          userId: user.id,
          professionalId: input.professionalId,
          firstName: input.firstName,
          lastName: input.lastName,
          phoneNumber: input.phoneNumber,
          officeAddress: input.officeAddress ?? null,
          city: input.city,
          isAvailable: input.isAvailable ?? true,
          defaultFee: input.defaultFee ?? 0,
          specialties: input.specialties ?? [],
          biography: input.biography ?? null,
        },
      ],
      { onConflict: 'skip' },
    );

    if (!inserted) {
      const mine = await tx.orm.public.NutritionistProfile.where({
        userId: user.id,
      }).first();
      throw new ConflictError(
        mine
          ? 'Profil nutritionniste déjà existant'
          : 'Ce numéro professionnel est déjà utilisé',
      );
    }
    await tx.orm.public.User.where({
      id: user.id,
    }).update({
      name: `${inserted.firstName} ${inserted.lastName}`,
    });
    await logAudit(
      {
        action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_COMPLETED,
        resource: {
          type: PROFILE_RESOURCES_TYPE.NUTRITIONIST,
          id: inserted.id,
        },
        metadata: {
          professionalId: input.professionalId,
          city: input.city,
        },
      },
      {
        userId: user.id,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return inserted;
  });

  return toNutritionistProfileResponse({
    ...profile,
    user: { email: user.email, image: user.image },
    receivedReviews: null,
  } as ExtendedNutritionistProfileRow);
}

export async function completePharmacyProfile(
  userId: string,
  input: CompletePharmacyProfileInput,
  auditContext: ProfileAuditContext,
): Promise<{ pharmacy: PharmacyResponse; membership: PharmacyMemberResponse }> {
  const user = await requireUserWithRole(
    userId,
    UserRole.PHARMACY,
    'Rôle insuffisant pour compléter ce profil',
  );

  if (input.onpbSection !== OnpbSection.A) {
    throw new BusinessRuleViolation(
      'NutriLink prend actuellement en charge uniquement les pharmaciens d’officine (section A)',
      { rule: 'PHARMACIST_SECTION_NOT_SUPPORTED' },
    );
  }

  const result = await db.transaction(async (tx) => {
    const [pharmacy] = await tx.orm.public.Pharmacy.createAll([
      {
        name: input.name,
        address: input.address,
        city: input.city,
        region: input.region,
        phoneNumber: input.phoneNumber,
        contactEmail: input.contactEmail,
      },
    ]);
    if (!pharmacy) {
      throw new ConflictError("L'officine n'a pas pu être créée");
    }

    const [membership] = await tx.orm.public.PharmacyMember.createAll(
      [
        {
          pharmacyId: pharmacy.id,
          userId: user.id,
          onpbRegistrationNumber: input.onpbRegistrationNumber,
          onpbSection: input.onpbSection,
          onpbRegistrationYear: input.onpbRegistrationYear,
          isActive: true,
        },
      ],
      { onConflict: 'skip', conflictOn: ['userId'] },
    );
    if (!membership) {
      throw new ConflictError('Déjà rattaché à une officine');
    }

    await logAudit(
      {
        action: PROFILE_AUDIT_ACTIONS.PHARMACY_COMPLETED,
        resource: {
          type: PROFILE_RESOURCES_TYPE.PHARMACY,
          id: pharmacy.id,
        },
        metadata: {
          membershipId: membership.id,
          city: input.city,
          region: input.region,
        },
      },
      {
        userId: user.id,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return { pharmacy, membership };
  });

  return {
    pharmacy: toPharmacyResponse(result.pharmacy as PharmacyRow),
    membership: toPharmacyMemberResponse(
      result.membership as PharmacyMemberRow,
    ),
  };
}

export async function updateNutritionistProfile(
  userId: string,
  input: UpdateNutritionistProfileInput,
  auditContext: ProfileAuditContext,
): Promise<NutritionistProfileResponse> {
  await requireUserWithRole(userId, UserRole.NUTRITIONIST, 'Rôle insuffisant');

  const profile = await db.orm.public.NutritionistProfile.where({
    userId,
  })
    .include('user', (u) => u.select('email', 'image', 'status'))
    .include('receivedReviews', (r) =>
      r.where({ status: ReviewStatus.PUBLISHED }).avg('overallRating'),
    )
    .first();
  if (!profile) {
    throw new NotFoundError('Profil nutritionniste');
  }

  const changes = detectChanges(profile, input);
  if (Object.keys(changes).length === 0) {
    return toNutritionistProfileResponse(
      profile as ExtendedNutritionistProfileRow,
    );
  }

  const updated = await db.transaction(async (tx) => {
    const row = await tx.orm.public.NutritionistProfile.where({
      id: profile.id,
    })

      .update(input);
    if (!row) {
      throw new NotFoundError('Profil nutritionniste');
    }
    await tx.orm.public.User.where({
      id: row.userId,
    }).update({
      name: `${row.firstName} ${row.lastName}`,
    });
    const auditChanges = buildAuditChanges(changes, NUTRITIONIST_AUDIT_POLICY);
    if (auditChanges) {
      await logAudit(
        {
          action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_UPDATED,
          resource: {
            type: PROFILE_RESOURCES_TYPE.NUTRITIONIST,
            id: profile.id,
          },
          metadata: auditChanges,
        },
        {
          userId,
          ipAddress: auditContext.ipAddress,
          userAgent: auditContext.userAgent ?? null,
        },
        tx,
      );
    }

    return row;
  });

  return toNutritionistProfileResponse({
    ...updated,
    user: profile.user,
    receivedReviews: profile.receivedReviews,
  } as ExtendedNutritionistProfileRow);
}

export async function updatePharmacyProfile(
  userId: string,
  input: UpdatePharmacyProfileInput,
  auditContext: ProfileAuditContext,
): Promise<PharmacyResponse> {
  await requireUserWithRole(userId, UserRole.PHARMACY, 'Rôle insuffisant');

  const membership = await db.orm.public.PharmacyMember.where({
    userId,
  }).first();
  if (!membership || !membership.isActive) {
    throw new ForbiddenError('Non rattaché à une officine active');
  }

  const pharmacy = await db.orm.public.Pharmacy.where({
    id: membership.pharmacyId,
  }).first();
  if (!pharmacy) {
    throw new NotFoundError('Officine');
  }

  const changes = detectChanges(pharmacy, input);
  if (Object.keys(changes).length === 0) {
    return toPharmacyResponse(pharmacy as PharmacyRow);
  }

  const updated = await db.transaction(async (tx) => {
    const row = await tx.orm.public.Pharmacy.where({
      id: pharmacy.id,
    }).update(input);
    if (!row) {
      throw new NotFoundError('Officine');
    }

    const auditChanges = buildAuditChanges(changes, PHARMACY_AUDIT_POLICY);
    if (auditChanges) {
      await logAudit(
        {
          action: PROFILE_AUDIT_ACTIONS.PHARMACY_UPDATED,
          resource: { type: PROFILE_RESOURCES_TYPE.PHARMACY, id: pharmacy.id },
          metadata: auditChanges,
        },
        {
          userId,
          ipAddress: auditContext.ipAddress,
          userAgent: auditContext.userAgent ?? null,
        },
        tx,
      );
    }

    return row;
  });

  return toPharmacyResponse(updated as PharmacyRow);
}

export type ProfileImageStream = {
  stream: ReadableStream<Uint8Array>;
  contentType: string;
  sizeBytes: number;
};

export async function uploadProfileImage(
  userId: string,
  file: File,
  auditContext: ProfileAuditContext,
  deps: { storage: FileStore },
): Promise<ProfileImageResponse> {
  if (file.size === 0) {
    throw new ValidationError('Le fichier téléversé est vide', {
      file: 'empty_file',
    });
  }

  if (file.size > PROFILE_IMAGE_MAX_SIZE_BYTES) {
    throw new ValidationError(
      `Le fichier dépasse la taille maximale autorisée de ${PROFILE_IMAGE_MAX_SIZE_BYTES / (1024 * 1024)} Mo`,
      { file: 'file_too_large' },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = await detectProfileImageType(bytes);
  if (!detected) {
    throw new ValidationError(
      'Format de fichier non autorisé (JPEG, PNG ou WebP requis)',
      { file: 'invalid_file_type' },
    );
  }

  const checksum = computeProfileImageChecksum(bytes);
  const version = profileImageVersion(checksum);
  const key = buildProfileImageStorageKey(userId, detected.ext, version);
  const imageUrl = buildProfileImagePath(userId, version, detected.ext);

  try {
    await db.transaction(async (tx) => {
      try {
        await deps.storage.putFile({
          key,
          body: bytes,
          contentType: detected.mimeType,
          checksumSha256Hex: checksum,
        });
      } catch (error) {
        logger.error('Storage error during profile image upload', {
          requestId: auditContext.requestId,
          userId,
          error: error instanceof Error ? error.message : String(error),
        });
        throw new ExternalServiceError(
          'Storage',
          'Échec du stockage de la photo de profil',
        );
      }

      const updated = await tx.orm.public.User.where({ id: userId }).update({
        image: imageUrl,
      });
      if (!updated) {
        throw new NotFoundError('Compte');
      }

      await logAudit(
        {
          action: PROFILE_AUDIT_ACTIONS.IMAGE_UPDATED,
          resource: { type: PROFILE_RESOURCES_TYPE.USER, id: userId },
          metadata: {
            version,
            ext: detected.ext,
            mimeType: detected.mimeType,
            sizeBytes: bytes.byteLength,
          },
        },
        {
          userId,
          ipAddress: auditContext.ipAddress,
          userAgent: auditContext.userAgent ?? null,
        },
        tx,
      );
    });
  } catch (error) {
    await deps.storage.deleteFile(key).catch(() => {
      logger.error('Storage error during profile image deletion', {
        requestId: auditContext.requestId,
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
    });

    throw error;
  }

  return { imageUrl };
}

export async function getProfileImage(
  userId: string,
  imageToken: string,
  deps: { storage: FileStore },
): Promise<ProfileImageStream> {
  const parsed = parseProfileImageToken(imageToken);
  if (!parsed) {
    throw new NotFoundError('Photo de profil');
  }

  const key = buildProfileImageStorageKey(userId, parsed.ext, parsed.version);
  let result;
  try {
    result = await deps.storage.getFileStream(key);
  } catch (error) {
    logger.error('Storage error during profile image download', {
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw new ExternalServiceError(
      'Storage',
      'Échec de récupération de la photo de profil',
    );
  }

  if (!result) {
    throw new NotFoundError('Photo de profil');
  }

  return {
    stream: result.stream,
    contentType: result.contentType,
    sizeBytes: result.sizeBytes,
  };
}
