import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import { PharmacyStatus, UserRole, UserStatus } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { auth } from '../../lib/auth';
import { db } from '../../lib/db';
import {
  errorPlugin,
  type ErrorResponseBody,
} from '../../plugins/error.plugin';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildNutritionistProfile,
  buildPharmacy,
  buildPharmacyMember,
} from '../../test/profiles-builders';
import { adminProfilesModule } from './profiles.admin.routes';
import type {
  ListNutritionistProfilesResponse,
  ListPharmaciesResponse,
} from './profiles.admin.types';
import { PROFILE_AUDIT_ACTIONS } from './profiles.audit';
import type {
  NutritionistProfileResponse,
  PharmacyResponse,
} from './profiles.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

let getSessionSpy: ReturnType<typeof spyOn> | null = null;

afterEach(() => {
  getSessionSpy?.mockRestore();
  getSessionSpy = null;
});

function sessionUtilisateur(
  id: string,
  role: UserRole,
  name: string = 'Administrateur de test',
): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
    user: {
      id,
      name,
      email: `route+${id}@nutrilink.test`,
      emailVerified: true,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    session: {
      id: 'sess-test',
      userId: id,
      token: 'session-test-factice',
      expiresAt: new Date(Date.now() + 3_600_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  } as never);
}

function construireApp() {
  return new Elysia({ prefix: API_VERSION_PREFIX })
    .use(errorPlugin)
    .use(adminProfilesModule);
}

function requisition(path: string): Promise<Response> {
  return construireApp().handle(
    new Request(`http://localhost${path}`, { method: 'POST' }),
  );
}

function cheminVerification(id: string): string {
  return `/api/v1/admin/profiles/nutritionists/${id}/verify`;
}

function cheminApprobation(id: string): string {
  return `/api/v1/admin/profiles/pharmacies/${id}/approve`;
}

function cheminStatut(
  id: string,
  action: 'activate' | 'suspend' | 'revoke',
): string {
  return `/api/v1/admin/profiles/pharmacies/${id}/${action}`;
}

const CHEMIN_LISTE_NUTRITIONNISTES = '/api/v1/admin/profiles/nutritionists';
const CHEMIN_LISTE_PHARMACIES = '/api/v1/admin/profiles/pharmacies';
const CLES_PROFILS = ['nextCursor', 'pagination', 'profiles'];
const CLES_PHARMACIES = ['nextCursor', 'pagination', 'pharmacies'];

const CHAMPS_PROFIL_NUTRITIONNISTE = [
  'biography',
  'city',
  'createdAt',
  'defaultFee',
  'firstName',
  'id',
  'isAvailable',
  'isVerified',
  'lastName',
  'officeAddress',
  'phoneNumber',
  'professionalId',
  'rating',
  'specialties',
  'totalExecutedMissions',
  'updatedAt',
  'user',
  'userId',
  'verifiedAt',
  'verifiedById',
].toSorted();

const CHAMPS_PHARMACIE = [
  'address',
  'approvedAt',
  'approvedById',
  'city',
  'contactEmail',
  'createdAt',
  'id',
  'name',
  'phoneNumber',
  'region',
  'status',
  'updatedAt',
].toSorted();

function requeteGet(path: string): Promise<Response> {
  return construireApp().handle(new Request(`http://localhost${path}`));
}

async function creerProfilNutritionniste(
  overrides: Parameters<typeof buildNutritionistProfile>[0] = {},
) {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  return buildNutritionistProfile({ userId: user.id, ...overrides });
}

describe('profiles.admin.routes — contrôle d’accès (sans BDD)', () => {
  it('401 UNAUTHORIZED sans session sur la vérification nutritionniste', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisition(cheminVerification('id-cible'));

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 UNAUTHORIZED sans session sur l’approbation pharmacie', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisition(cheminApprobation('id-cible'));

    expect(res.status).toBe(401);
  });

  it('403 FORBIDDEN pour un nutritionniste sur la vérification', async () => {
    sessionUtilisateur('usr-route-nutri', UserRole.NUTRITIONIST);

    const res = await requisition(cheminVerification('id-cible'));

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('403 FORBIDDEN pour un compte pharmacie sur l’approbation', async () => {
    sessionUtilisateur('usr-route-pharma', UserRole.PHARMACY);

    const res = await requisition(cheminApprobation('id-cible'));

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('401 UNAUTHORIZED sans session sur la liste nutritionniste', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requeteGet(CHEMIN_LISTE_NUTRITIONNISTES);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 UNAUTHORIZED sans session sur la liste pharmacies', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requeteGet(CHEMIN_LISTE_PHARMACIES);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 FORBIDDEN pour un nutritionniste sur la liste nutritionniste', async () => {
    sessionUtilisateur('usr-route-liste-nutri', UserRole.NUTRITIONIST);

    const res = await requeteGet(CHEMIN_LISTE_NUTRITIONNISTES);

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('403 FORBIDDEN pour un compte pharmacie sur la liste pharmacies', async () => {
    sessionUtilisateur('usr-route-liste-pharma', UserRole.PHARMACY);

    const res = await requeteGet(CHEMIN_LISTE_PHARMACIES);

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });
});

describeDatabase('profiles.admin.routes — intégration BDD', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('POST verify : admin ⇒ 200, profil vérifié et audit émis', async () => {
    const admin = await buildUser({
      role: UserRole.ADMIN,
      name: 'Admin route test',
    });
    const cible = await buildUser({ role: UserRole.NUTRITIONIST });
    const profil = await buildNutritionistProfile({ userId: cible.id });
    sessionUtilisateur(admin.id, UserRole.ADMIN, admin.name ?? undefined);

    const res = await requisition(cheminVerification(profil.id));

    expect(res.status).toBe(200);
    const body = (await res.json()) as NutritionistProfileResponse;
    expect(body.id).toBe(profil.id);
    expect(body.isVerified).toBe(true);
    expect(body.verifiedById).toBe(admin.id);
    expect(body.user?.status).toBe(UserStatus.ACTIVE);

    const audit = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_VERIFIED,
      resourceId: profil.id,
    }).first();
    expect(audit?.userId).toBe(admin.id);
  });

  it('POST verify : id de profil inexistant ⇒ 404 NOT_FOUND', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requisition(cheminVerification('nprof_inexistant'));

    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('POST verify : profil déjà vérifié ⇒ 409 CONFLICT sans audit supplémentaire', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const cible = await buildUser({ role: UserRole.NUTRITIONIST });
    const profil = await buildNutritionistProfile({
      userId: cible.id,
      isVerified: true,
    });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requisition(cheminVerification(profil.id));

    expect(res.status).toBe(409);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('CONFLICT');
    const audits = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_VERIFIED,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('POST approve : admin ⇒ 200, officine ACTIVE et audit émis', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const cible = await buildUser({ role: UserRole.PHARMACY });
    const pharmacie = await buildPharmacy();
    await buildPharmacyMember({
      pharmacyId: pharmacie.id,
      userId: cible.id,
    });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requisition(cheminApprobation(pharmacie.id));

    expect(res.status).toBe(200);
    const body = (await res.json()) as PharmacyResponse;
    expect(body.id).toBe(pharmacie.id);
    expect(body.status).toBe(PharmacyStatus.ACTIVE);
    expect(body.approvedById).toBe(admin.id);

    const audit = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.PHARMACY_APPROVED,
      resourceId: pharmacie.id,
    }).first();
    expect(audit?.userId).toBe(admin.id);
  });

  it('POST approve : officine inexistante ⇒ 404 NOT_FOUND', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requisition(cheminApprobation('pharm_inexistante'));

    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('POST approve : officine sans membre actif ⇒ 422 BUSINESS_RULE_VIOLATION', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const pharmacie = await buildPharmacy();
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requisition(cheminApprobation(pharmacie.id));

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('BUSINESS_RULE_VIOLATION');
    expect(body.error.details).toMatchObject({
      rule: 'PHARMACY_ACTIVE_MEMBER_REQUIRED',
    });
  });

  it('POST approve : membre inactif seulement ⇒ 422 et officine inchangée', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const cible = await buildUser({ role: UserRole.PHARMACY });
    const pharmacie = await buildPharmacy();
    await buildPharmacyMember({
      pharmacyId: pharmacie.id,
      userId: cible.id,
      isActive: false,
    });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requisition(cheminApprobation(pharmacie.id));

    expect(res.status).toBe(422);
    const rangee = await db.orm.public.Pharmacy.where({
      id: pharmacie.id,
    }).first();
    expect(rangee?.status).toBe(PharmacyStatus.PENDING);
    expect(rangee?.approvedAt).toBeNull();
  });

  it('POST approve : officine déjà approuvée ⇒ 409 CONFLICT même sans membre actif', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const pharmacie = await buildPharmacy({ status: PharmacyStatus.ACTIVE });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requisition(cheminApprobation(pharmacie.id));

    expect(res.status).toBe(409);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('CONFLICT');
    const audits = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.PHARMACY_APPROVED,
    }).all();
    expect(audits).toHaveLength(0);
  });

  for (const [action, from, to, auditAction] of [
    [
      'activate',
      PharmacyStatus.SUSPENDED,
      PharmacyStatus.ACTIVE,
      PROFILE_AUDIT_ACTIONS.PHARMACY_ACTIVATED,
    ],
    [
      'suspend',
      PharmacyStatus.ACTIVE,
      PharmacyStatus.SUSPENDED,
      PROFILE_AUDIT_ACTIONS.PHARMACY_SUSPENDED,
    ],
    [
      'revoke',
      PharmacyStatus.ACTIVE,
      PharmacyStatus.REVOKED,
      PROFILE_AUDIT_ACTIONS.PHARMACY_REVOKED,
    ],
  ] as const) {
    it(`POST ${action} : admin ⇒ 200, officine ${to} et audit émis`, async () => {
      const admin = await buildUser({ role: UserRole.ADMIN });
      const pharmacie = await buildPharmacy({ status: from });
      sessionUtilisateur(admin.id, UserRole.ADMIN);

      const res = await requisition(cheminStatut(pharmacie.id, action));

      expect(res.status).toBe(200);
      const body = (await res.json()) as PharmacyResponse;
      expect(body.id).toBe(pharmacie.id);
      expect(body.status).toBe(to);
      const audit = await db.orm.public.AuditLog.where({
        action: auditAction,
        resourceId: pharmacie.id,
      }).first();
      expect(audit?.userId).toBe(admin.id);
    });
  }

  it('POST suspend : transition interdite ⇒ 409 CONFLICT et aucun audit', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const pharmacie = await buildPharmacy({ status: PharmacyStatus.REVOKED });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requisition(cheminStatut(pharmacie.id, 'suspend'));

    expect(res.status).toBe(409);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('CONFLICT');
    const audits = await db.orm.public.AuditLog.where({
      resourceId: pharmacie.id,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('POST activate : officine révoquée ⇒ 409 CONFLICT, révocation définitive', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const pharmacie = await buildPharmacy({ status: PharmacyStatus.REVOKED });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requisition(cheminStatut(pharmacie.id, 'activate'));

    expect(res.status).toBe(409);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('CONFLICT');
    const rangee = await db.orm.public.Pharmacy.where({
      id: pharmacie.id,
    }).first();
    expect(rangee?.status).toBe(PharmacyStatus.REVOKED);
  });
});

describeDatabase(
  'profiles.admin.routes — GET listes admin (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('GET nutritionnistes : 200, enveloppe fermée et défauts limit=20', async () => {
      const admin = await buildUser({ role: UserRole.ADMIN });
      await creerProfilNutritionniste({
        firstName: 'Route',
        lastName: 'Fictive',
        isVerified: true,
        createdAt: Temporal.Instant.from('2026-11-20T10:00:00Z'),
      });
      await creerProfilNutritionniste({
        createdAt: Temporal.Instant.from('2026-11-19T10:00:00Z'),
      });
      sessionUtilisateur(admin.id, UserRole.ADMIN);
      const res = await requeteGet(CHEMIN_LISTE_NUTRITIONNISTES);
      expect(res.status).toBe(200);
      const body = (await res.json()) as ListNutritionistProfilesResponse;
      expect(Object.keys(body).toSorted()).toStrictEqual(CLES_PROFILS);
      expect(body.pagination).toStrictEqual({ limit: 20, total: 2 });
      expect(body.nextCursor).toBeNull();
      expect(body.profiles).toHaveLength(2);
      for (const profil of body.profiles) {
        expect(Object.keys(profil).toSorted()).toStrictEqual(
          CHAMPS_PROFIL_NUTRITIONNISTE,
        );
        expect(profil.user?.status).toBe(UserStatus.ACTIVE);
      }
      expect(JSON.stringify(body)).not.toMatch(/password|secret|token|hash/i);
    });

    it('GET pharmacies : 200, enveloppe fermée et défauts limit=20', async () => {
      const admin = await buildUser({ role: UserRole.ADMIN });
      await buildPharmacy({
        name: 'Officine Route Fictive',
        createdAt: Temporal.Instant.from('2026-11-20T10:00:00Z'),
      });
      await buildPharmacy({
        createdAt: Temporal.Instant.from('2026-11-19T10:00:00Z'),
      });
      sessionUtilisateur(admin.id, UserRole.ADMIN);
      const res = await requeteGet(CHEMIN_LISTE_PHARMACIES);
      expect(res.status).toBe(200);
      const body = (await res.json()) as ListPharmaciesResponse;
      expect(Object.keys(body).toSorted()).toStrictEqual(CLES_PHARMACIES);
      expect(body.pagination).toStrictEqual({ limit: 20, total: 2 });
      expect(body.nextCursor).toBeNull();
      expect(body.pharmacies).toHaveLength(2);
      for (const officine of body.pharmacies) {
        expect(Object.keys(officine).toSorted()).toStrictEqual(
          CHAMPS_PHARMACIE,
        );
      }
    });

    it('GET nutritionnistes : limit puis nextCursor — fenêtres disjointes', async () => {
      const admin = await buildUser({ role: UserRole.ADMIN });
      const base = Date.parse('2026-11-20T10:00:00Z');
      await Promise.all(
        [0, 1].map((index) =>
          creerProfilNutritionniste({
            createdAt: Temporal.Instant.fromEpochMilliseconds(
              base + index * 1000,
            ),
          }),
        ),
      );
      sessionUtilisateur(admin.id, UserRole.ADMIN);
      const premier = await requeteGet(
        `${CHEMIN_LISTE_NUTRITIONNISTES}?limit=1`,
      );
      expect(premier.status).toBe(200);
      const corpsPremier =
        (await premier.json()) as ListNutritionistProfilesResponse;
      expect(corpsPremier.profiles).toHaveLength(1);
      expect(corpsPremier.pagination).toStrictEqual({ limit: 1, total: 2 });
      expect(typeof corpsPremier.nextCursor).toBe('string');
      const second = await requeteGet(
        `${CHEMIN_LISTE_NUTRITIONNISTES}?limit=1&cursor=${corpsPremier.nextCursor}`,
      );
      expect(second.status).toBe(200);
      const corpsSecond =
        (await second.json()) as ListNutritionistProfilesResponse;
      expect(corpsSecond.profiles).toHaveLength(1);
      expect(corpsSecond.nextCursor).toBeNull();
      expect(corpsSecond.profiles[0].id).not.toBe(corpsPremier.profiles[0].id);
    });

    it('GET pharmacies : search insensible à la casse et total cohérent', async () => {
      const admin = await buildUser({ role: UserRole.ADMIN });
      const cible = await buildPharmacy({
        name: 'Officine Route Unique',
        city: 'Porto-Novo',
      });
      await buildPharmacy({ name: 'Autre officine', city: 'Cotonou' });
      sessionUtilisateur(admin.id, UserRole.ADMIN);
      const res = await requeteGet(
        `${CHEMIN_LISTE_PHARMACIES}?search=ROUTE%20UNIQUE`,
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as ListPharmaciesResponse;
      expect(body.pharmacies.map((p) => p.id)).toStrictEqual([cible.id]);
      expect(body.pagination).toStrictEqual({ limit: 20, total: 1 });
      expect(body.nextCursor).toBeNull();
    });

    it('GET listes : 422 VALIDATION_ERROR sur curseur malformé et limit hors bornes', async () => {
      const admin = await buildUser({ role: UserRole.ADMIN });
      sessionUtilisateur(admin.id, UserRole.ADMIN);

      const curseurNutri = await requeteGet(
        `${CHEMIN_LISTE_NUTRITIONNISTES}?cursor=%21%21%21`,
      );
      expect(curseurNutri.status).toBe(422);
      expect(
        ((await curseurNutri.json()) as ErrorResponseBody).error.code,
      ).toBe('VALIDATION_ERROR');

      const cursPharma = await requeteGet(
        `${CHEMIN_LISTE_PHARMACIES}?cursor=%21%21%21`,
      );
      expect(cursPharma.status).toBe(422);
      expect(((await cursPharma.json()) as ErrorResponseBody).error.code).toBe(
        'VALIDATION_ERROR',
      );

      const limiteNutri = await requeteGet(
        `${CHEMIN_LISTE_NUTRITIONNISTES}?limit=0`,
      );
      expect(limiteNutri.status).toBe(422);

      const limitePharma = await requeteGet(
        `${CHEMIN_LISTE_PHARMACIES}?limit=51`,
      );
      expect(limitePharma.status).toBe(422);
    });

    it('GET pharmacies : filtre status via query (validation Elysia)', async () => {
      const admin = await buildUser({ role: UserRole.ADMIN });
      const approuvee = await buildPharmacy({
        status: PharmacyStatus.ACTIVE,
        approvedById: admin.id,
        approvedAt: Temporal.Instant.from('2026-11-20T10:00:00Z'),
      });
      await buildPharmacy();
      sessionUtilisateur(admin.id, UserRole.ADMIN);

      const actives = await requeteGet(
        `${CHEMIN_LISTE_PHARMACIES}?status=ACTIVE`,
      );
      expect(actives.status).toBe(200);
      const corpsActives = (await actives.json()) as ListPharmaciesResponse;
      expect(corpsActives.pharmacies.map((p) => p.id)).toStrictEqual([
        approuvee.id,
      ]);
      expect(corpsActives.pagination.total).toBe(1);

      const enAttente = await requeteGet(
        `${CHEMIN_LISTE_PHARMACIES}?status=PENDING`,
      );
      expect(enAttente.status).toBe(200);
      const corpsEnAttente = (await enAttente.json()) as ListPharmaciesResponse;
      expect(corpsEnAttente.pagination.total).toBe(1);
      expect(corpsEnAttente.pharmacies[0].id).not.toBe(approuvee.id);

      const invalide = await requeteGet(
        `${CHEMIN_LISTE_PHARMACIES}?status=INCONNU`,
      );
      expect(invalide.status).toBe(422);
    });
  },
);
