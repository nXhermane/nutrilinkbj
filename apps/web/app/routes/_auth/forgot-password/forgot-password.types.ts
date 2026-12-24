import { Type, type Static } from 'typebox';

export const ForgotPasswordSchema = Type.Object({
  email: Type.Intersect([
    Type.String({
      minLength: 1,
      errorMessage: 'Adresse email requis',
    }),
    Type.String({
      format: 'email',
      errorMessage: 'Adresse email invalide',
    }),
  ]),
});

export type ForgotPasswordInput = Static<typeof ForgotPasswordSchema>;
