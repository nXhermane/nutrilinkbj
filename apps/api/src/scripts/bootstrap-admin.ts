import { randomBytes, randomUUID } from 'node:crypto';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline';

import { UserRole, UserStatus } from '@nutrilink/database';
import { hashPassword, verifyPassword } from 'better-auth/crypto';

import { db } from '../lib/db';

export type BootstrapResult = {
  userId: string;
  email: string;
  password: string;
};

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function generateAdminPassword(): string {
  return randomBytes(24).toString('base64url');
}

export async function buildAdminInDatabase(
  email: string,
  name: string | null,
  password: string,
): Promise<BootstrapResult> {
  const existingAdmin = await db.orm.public.User.where({
    role: UserRole.ADMIN,
    status: UserStatus.ACTIVE,
  }).first();
  if (existingAdmin) {
    throw new Error(
      'Un administrateur actif existe déjà (id: ' +
        existingAdmin.id +
        '). ' +
        'Réinitialisez le compte si nécessaire avant de relancer le script.',
    );
  }

  const userId = randomUUID();
  const passwordHash = await hashPassword(password);
  const nowMs = Date.now();
  const createdAtInstant = Temporal.Instant.fromEpochMilliseconds(nowMs);

  return await db.transaction(async (tx) => {
    const userCreated = await tx.orm.public.User.create({
      id: userId,
      name: name || null,
      email: email.trim(),
      emailVerified: true,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      createdAt: createdAtInstant,
    });

    await tx.orm.public.Account.create({
      id: randomUUID(),
      accountId: userId,
      providerId: 'credential',
      userId: userId,
      password: passwordHash,
      createdAt: createdAtInstant,
    });

    return { userId: userCreated.id, email: userCreated.email, password };
  });
}

export async function resetAdminPassword(
  email: string,
  password?: string,
): Promise<BootstrapResult> {
  const trimmedEmail = email.trim();
  const user = await db.orm.public.User.where({ email: trimmedEmail }).first();
  if (!user) {
    throw new Error('Utilisateur introuvable.');
  }

  if (user.role !== UserRole.ADMIN) {
    throw new Error(
      'Seul un compte ADMIN peut faire l’objet d’une réinitialisation via ce script.',
    );
  }

  const newPassword = password ?? generateAdminPassword();
  const passwordHash = await hashPassword(newPassword);

  const account = await db.orm.public.Account.where({
    userId: user.id,
    providerId: 'credential',
  }).first();

  if (!account) {
    throw new Error('Aucun compte de credential trouvé pour cet utilisateur.');
  }

  await db.orm.public.Account.where({ id: account.id }).update({
    password: passwordHash,
  });

  return { userId: user.id, email: user.email, password: newPassword };
}

async function prompt(question: string): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer: string) => {
      rl.close();
      resolve(answer);
    });
  });
}

export async function main(): Promise<number> {
  try {
    const args = process.argv.slice(2);
    const resetMode = args.includes('--reset-password');

    if (resetMode) {
      return await runResetPasswordMode(args);
    }

    return await runBootstrapMode();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Erreur lors de l'amorçage : " + message);
    return 1;
  }
}

async function runBootstrapMode(): Promise<number> {
  console.log('=== Amorçage du premier administrateur NutriLink ===');
  console.log('Ce script crée le premier compte ADMIN (ACTIVE) directement');
  console.log('en base, sans passer par Better Auth.\n');

  const emailRaw = await prompt('Email du compte administrateur : ');
  const email = emailRaw.trim();
  if (!email || !isValidEmail(email)) {
    console.error(
      'Erreur : adresse email invalide ou vide. Opération annulée.',
    );
    return 1;
  }

  const nameRaw = await prompt('Nom (optionnel) : ');
  const name = nameRaw.trim() || null;

  const passwordRaw = await prompt(
    'Mot de passe (laissé vide = génération automatique) : ',
  );
  const password = passwordRaw.trim() || generateAdminPassword();

  console.log(
    '\nGénération du compte administrateur (id: en cours, rôle: ADMIN)...',
  );

  const result = await buildAdminInDatabase(email, name, password);

  console.log('\n--- Compte administrateur créé ---');
  console.log('ID utilisateur : ' + result.userId);
  console.log('Email          : ' + result.email);
  console.log('Mot de passe   : ' + result.password);
  console.log('---');
  console.log(
    'ATTENTION : ce mot de passe est affiché UNE SEULE FOIS. ' +
      'Notez-le et changez-le dès la première connexion.',
  );

  const verified = await verifyPassword({
    hash:
      (await db.orm.public.Account.where({ userId: result.userId }).first())
        ?.password ?? '',
    password: result.password,
  }).catch(() => false);
  if (!verified) {
    console.error(
      'Avertissement : la vérification du hash a échoué — ' +
        'le mot de passe pourrait ne pas fonctionner avec Better Auth.',
    );
  }

  return 0;
}

async function runResetPasswordMode(args: string[]): Promise<number> {
  const emailIndex = args.indexOf('--reset-password');
  const emailRaw = args[emailIndex + 1];

  if (!emailRaw) {
    console.error(
      'Erreur : email requis. Usage : bun run src/scripts/bootstrap-admin.ts --reset-password <email> [mot-de-passe]',
    );
    return 1;
  }

  const email = emailRaw.trim();
  if (!isValidEmail(email)) {
    console.error('Erreur : adresse email invalide. Opération annulée.');
    return 1;
  }

  const next = args[emailIndex + 2];
  const password = next && !next.startsWith('--') ? next : undefined;

  console.log(
    '=== Réinitialisation du mot de passe administrateur NutriLink ===',
  );

  const result = await resetAdminPassword(email, password);

  console.log('\n--- Mot de passe réinitialisé ---');
  console.log('ID utilisateur : ' + result.userId);
  console.log('Email          : ' + result.email);
  console.log('Mot de passe   : ' + result.password);
  console.log('---');
  console.log(
    'ATTENTION : ce mot de passe est affiché UNE SEULE FOIS. ' +
      "Notez-le et transmettez-le à l'administrateur concerné.",
  );

  return 0;
}

if (import.meta.main) {
  main().then((code) => {
    process.exit(code);
  });
}
