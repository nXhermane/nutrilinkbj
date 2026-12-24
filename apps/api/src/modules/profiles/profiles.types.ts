import {
  OnpbSection,
  PharmacyStatus,
  UserRole,
  UserStatus,
} from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { AuditContext } from '../audit/audit.types';

const beninPhonePattern = '^01(4\\d|5\\d|6\\d|7\\d|9\\d)\\d{6}$';
const minNameLength = 3;
const minCityLength = 3;
const minBioLength = 30;
const minFee = 1000;

export const PROFILE_IMAGE_MAX_SIZE_BYTES = 2 * 1024 * 1024;
export const PROFILE_IMAGE_VERSION_LENGTH = 16;
export const PROFILE_IMAGE_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export const PROFILE_IMAGE_EXTENSIONS = ['jpg', 'png', 'webp'] as const;
export const PROFILE_IMAGE_TOKEN_PATTERN = '^([0-9a-f]{16})\\.(jpg|png|webp)$';
const profileImageUserIdPattern = '[A-Za-z0-9_-]+';
export const PROFILE_IMAGE_USER_ID_PATTERN = `^${profileImageUserIdPattern}$`;
const profileImagePathPattern = `^${API_VERSION_PREFIX}/profiles/${profileImageUserIdPattern}/image/[0-9a-f]{16}\\.(jpg|png|webp)$`;

const nutritionistBase = {
  firstName: t.String({ minLength: minNameLength }),
  lastName: t.String({ minLength: minNameLength }),
  phoneNumber: t.String({
    pattern: beninPhonePattern,
    description:
      'Numéro de téléphone béninois valide à 10 chiffres commençant par 01',
  }),
  officeAddress: t.Optional(t.String({ minLength: minCityLength })),
  city: t.String({ minLength: minCityLength }),
  isAvailable: t.Optional(t.Boolean()),
  defaultFee: t.Optional(t.Integer({ minimum: minFee })),
  specialties: t.Optional(t.Array(t.String())),
  biography: t.Optional(t.String({ minLength: minBioLength })),
};

const pharmacyBase = {
  name: t.String({ minLength: minNameLength }),
  address: t.String({ minLength: minCityLength }),
  city: t.String({ minLength: minCityLength }),
  region: t.String({ minLength: minCityLength }),
  phoneNumber: t.String({
    pattern: beninPhonePattern,
    description:
      'Numéro de téléphone béninois valide à 10 chiffres commençant par 01',
  }),
  contactEmail: t.String({ format: 'email' }),
};

export const NutritionistProfileResponseSchema = t.Object({
  id: t.String(),
  userId: t.String(),
  professionalId: t.String(),
  firstName: t.String(),
  lastName: t.String(),
  phoneNumber: t.String(),
  officeAddress: t.Nullable(t.String()),
  city: t.String(),
  isVerified: t.Boolean(),
  verifiedAt: t.Nullable(t.String({ format: 'date-time' })),
  verifiedById: t.Nullable(t.String()),
  isAvailable: t.Boolean(),
  defaultFee: t.Integer(),
  specialties: t.Array(t.String()),
  biography: t.Nullable(t.String()),
  totalExecutedMissions: t.Integer(),
  user: t.Nullable(
    t.Object({
      email: t.String({ format: 'email' }),
      image: t.Nullable(t.String()),
      status: t.Enum(UserStatus),
    }),
  ),
  rating: t.Number(),
  createdAt: t.String({ format: 'date-time' }),
  updatedAt: t.String({ format: 'date-time' }),
});

export const PharmacyResponseSchema = t.Object({
  id: t.String(),
  name: t.String(),
  address: t.String(),
  city: t.String(),
  region: t.String(),
  phoneNumber: t.String(),
  contactEmail: t.Nullable(t.String()),
  status: t.Union([
    t.Literal(PharmacyStatus.ACTIVE),
    t.Literal(PharmacyStatus.PENDING),
    t.Literal(PharmacyStatus.REVOKED),
    t.Literal(PharmacyStatus.SUSPENDED),
  ]),
  approvedAt: t.Nullable(t.String({ format: 'date-time' })),
  approvedById: t.Nullable(t.String()),
  createdAt: t.String({ format: 'date-time' }),
  updatedAt: t.String({ format: 'date-time' }),
});

export const PharmacyMemberResponseSchema = t.Object({
  id: t.String(),
  pharmacyId: t.String(),
  userId: t.String(),
  onpbRegistrationNumber: t.String(),
  onpbSection: t.Enum(OnpbSection),
  onpbRegistrationYear: t.Integer(),
  isActive: t.Boolean(),
  createdAt: t.String({ format: 'date-time' }),
});

export const CompleteNutritionistProfileSchema = t.Object({
  professionalId: t.String({ minLength: 1 }),
  ...nutritionistBase,
});

export const UpdateNutritionistProfileSchema = t.Object({
  firstName: t.Optional(nutritionistBase.firstName),
  lastName: t.Optional(nutritionistBase.lastName),
  phoneNumber: t.Optional(nutritionistBase.phoneNumber),
  officeAddress: t.Optional(nutritionistBase.officeAddress),
  city: t.Optional(nutritionistBase.city),
  isAvailable: nutritionistBase.isAvailable,
  defaultFee: nutritionistBase.defaultFee,
  specialties: nutritionistBase.specialties,
  biography: nutritionistBase.biography,
});

export const CompletePharmacyProfileSchema = t.Object({
  onpbRegistrationNumber: t.String({ minLength: 1, pattern: '\\S' }),
  onpbSection: t.Enum(OnpbSection),
  onpbRegistrationYear: t.Integer({
    minimum: 1,
    maximum: new Date().getFullYear(),
  }),
  ...pharmacyBase,
});

export const UpdatePharmacyProfileSchema = t.Object({
  name: t.Optional(pharmacyBase.name),
  address: t.Optional(pharmacyBase.address),
  city: t.Optional(pharmacyBase.city),
  region: t.Optional(pharmacyBase.region),
  phoneNumber: t.Optional(pharmacyBase.phoneNumber),
  contactEmail: t.Optional(pharmacyBase.contactEmail),
});

export const UploadProfileImageSchema = t.Object({
  file: t.File({
    maxSize: PROFILE_IMAGE_MAX_SIZE_BYTES,
    error: 'Un fichier image valide (2 Mo max) est requis',
  }),
});

export const ProfileImageParamsSchema = t.Object({
  userId: t.String({ pattern: PROFILE_IMAGE_USER_ID_PATTERN }),
  imageToken: t.String({ pattern: PROFILE_IMAGE_TOKEN_PATTERN }),
});

export const ProfileImageResponseSchema = t.Object({
  imageUrl: t.String({ pattern: profileImagePathPattern }),
});

export const ProfileMeResponseSchema = t.Object({
  userId: t.String(),
  role: t.Union([
    t.Literal(UserRole.NUTRITIONIST),
    t.Literal(UserRole.PHARMACY),
    t.Literal(UserRole.ADMIN),
  ]),
  complete: t.Boolean(),
  nutritionistProfile: t.Nullable(NutritionistProfileResponseSchema),
  pharmacy: t.Nullable(PharmacyResponseSchema),
  pharmacyMembership: t.Nullable(PharmacyMemberResponseSchema),
});

export interface ProfileAuditContext extends AuditContext {
  requestId: string;
}

export type CompleteNutritionistProfileInput = UnwrapSchema<
  typeof CompleteNutritionistProfileSchema
>;
export type UpdateNutritionistProfileInput = UnwrapSchema<
  typeof UpdateNutritionistProfileSchema
>;
export type CompletePharmacyProfileInput = UnwrapSchema<
  typeof CompletePharmacyProfileSchema
>;
export type UpdatePharmacyProfileInput = UnwrapSchema<
  typeof UpdatePharmacyProfileSchema
>;
export type ProfileMeResponse = UnwrapSchema<typeof ProfileMeResponseSchema>;
export type NutritionistProfileResponse = UnwrapSchema<
  typeof NutritionistProfileResponseSchema
>;
export type PharmacyResponse = UnwrapSchema<typeof PharmacyResponseSchema>;
export type PharmacyMemberResponse = UnwrapSchema<
  typeof PharmacyMemberResponseSchema
>;
export type UploadProfileImageInput = UnwrapSchema<
  typeof UploadProfileImageSchema
>;
export type ProfileImageParams = UnwrapSchema<typeof ProfileImageParamsSchema>;
export type ProfileImageResponse = UnwrapSchema<
  typeof ProfileImageResponseSchema
>;
export type ProfileImageExtension = (typeof PROFILE_IMAGE_EXTENSIONS)[number];
export type ProfileImageMimeType =
  (typeof PROFILE_IMAGE_ALLOWED_MIME_TYPES)[number];
