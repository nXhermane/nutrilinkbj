import { CompletePharmacyProfileSchema } from '@nutrilink/api/schemas';
import { type Static } from 'typebox';

export const PharmacyInfoSchema = CompletePharmacyProfileSchema;

export type PharmacyInfoInput = Static<typeof PharmacyInfoSchema>;
