import { CompleteNutritionistProfileSchema } from '@nutrilink/api/schemas';
import { Type, type Static } from 'typebox';

export const NutriIdentitySchema = Type.Pick(
  CompleteNutritionistProfileSchema,
  ['lastName', 'firstName'],
);
export const NutriProfessionalSchema = Type.Pick(
  CompleteNutritionistProfileSchema,
  [
    'professionalId',
    'city',
    'specialties',
    'officeAddress',
    'defaultFee',
    'phoneNumber',
  ],
);
export const NutriPresentationSchema = Type.Pick(
  CompleteNutritionistProfileSchema,
  ['biography', 'isAvailable'],
);

export type NutriIdentityInput = Static<typeof NutriIdentitySchema>;
export type NutriProfessionalInput = Static<typeof NutriProfessionalSchema>;
export type NutriPresentationInput = Static<typeof NutriPresentationSchema>;
