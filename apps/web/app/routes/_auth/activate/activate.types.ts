import Type, { type Static } from 'typebox';

export const ActivationPasswordSchema = Type.Refine(
  Type.Object({
    password: Type.Intersect([
      Type.String({ minLength: 8 }),
      Type.String({ pattern: '[A-Z]' }),
      Type.String({ pattern: '[0-9]' }),
      Type.String({ pattern: '[^A-Za-z0-9]' }),
    ]),
    confirm: Type.String(),
  }),
  (input) => input.password === input.confirm,
  () => 'Les mots de passe ne correspondent pas',
);

export type ActivationPasswordInput = Static<typeof ActivationPasswordSchema>;
