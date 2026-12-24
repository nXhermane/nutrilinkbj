import Type, { type Static } from 'typebox';

export const LoginSchema = Type.Object({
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
  password: Type.Intersect([
    Type.String({
      minLength: 1,
      errorMessage: 'Mot de passe requis',
    }),
    Type.String({
      minLength: 8,
      errorMessage: '8 caractères minimum',
    }),
  ]),
});

export type LoginInput = Static<typeof LoginSchema>;
