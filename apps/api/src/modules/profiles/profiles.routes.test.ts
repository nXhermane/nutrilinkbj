import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  spyOn,
  test,
} from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { OnpbSection, UserRole, UserStatus } from '@nutrilink/database';
import { Elysia, type AnyElysia } from 'elysia';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { auth } from '../../lib/auth';
import { db } from '../../lib/db';
import {
  errorPlugin,
  type ErrorResponseBody,
} from '../../plugins/error.plugin';
import { providersPlugin } from '../../plugins/providers.plugin';
import { LocalFileStore } from '../../providers/storage/local.provider';
import type { FileStore } from '../../providers/storage/storage.interface';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildPharmacy,
  buildPharmacyMember,
} from '../../test/profiles-builders';
import { PROFILE_AUDIT_ACTIONS } from './profiles.audit';
import { profilesModule } from './profiles.routes';
import { uploadProfileImage } from './profiles.service';
import type { ProfileImageResponse, ProfileMeResponse } from './profiles.types';

const tempStorageDirs: string[] = [];

function createTestFileStore(): LocalFileStore {
  const dir = mkdtempSync(nodePath.join(tmpdir(), 'nutrilink-profile-routes-'));
  tempStorageDirs.push(dir);
  return new LocalFileStore(dir);
}

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

let getSessionSpy: ReturnType<typeof spyOn> | null = null;

afterEach(() => {
  getSessionSpy?.mockRestore();
  getSessionSpy = null;
  while (tempStorageDirs.length > 0) {
    const dir = tempStorageDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

function sessionUtilisateur(id: string, role: UserRole): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
    user: {
      id,
      name: 'Compte de test NutriLink',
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

const appsParStockage = new WeakMap<FileStore, AnyElysia>();

function construireApp(storage?: FileStore) {
  if (storage) {
    const existante = appsParStockage.get(storage);
    if (existante) return existante;
  }

  const app = new Elysia({ prefix: API_VERSION_PREFIX });
  const preparee = app.use(errorPlugin).use(profilesModule);
  if (storage) {
    preparee.use(providersPlugin({ storage }));
  }
  if (storage) {
    appsParStockage.set(storage, preparee);
  }
  return preparee;
}

function requisition(
  path: string,
  init?: RequestInit,
  storage?: FileStore,
): Promise<Response> {
  return construireApp(storage).handle(
    new Request(`http://localhost${path}`, init),
  );
}

function requisitionJson(
  path: string,
  method: string,
  body: unknown,
): Promise<Response> {
  return requisition(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const CHEMIN_ME = '/api/v1/profiles/me';
const CHEMIN_NUTRI_COMPLETE = '/api/v1/profiles/nutritionist/complete';
const CHEMIN_PHARMACIE_COMPLETE = '/api/v1/profiles/pharmacy/complete';
const CHEMIN_NUTRI_PATCH = '/api/v1/profiles/nutritionist';
const CHEMIN_PHARMACIE_PATCH = '/api/v1/profiles/pharmacy';
const CHEMIN_IMAGE = '/api/v1/profiles/image';

const cheminImageUtilisateur = (userId: string, imageToken: string) =>
  `${API_VERSION_PREFIX}/profiles/${userId}/image/${imageToken}`;

const VALID_PNG_BYTES = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
    'base64',
  ),
);

function makePngFile(
  bytes: Uint8Array<ArrayBuffer> = VALID_PNG_BYTES,
  fileName = 'avatar.png',
): File {
  return new File([bytes], fileName, { type: 'image/png' });
}

function requisitionUpload(
  path: string,
  file: File,
  storage?: FileStore,
): Promise<Response> {
  const form = new FormData();
  form.append('file', file);
  return requisition(path, { method: 'POST', body: form }, storage);
}

function corpsNutritionniste(overrides: Record<string, unknown> = {}) {
  return {
    professionalId: `PROF_${crypto.randomUUID()}`,
    firstName: 'Aline',
    lastName: 'Dossou',
    phoneNumber: '0140000000',
    city: 'Cotonou',
    ...overrides,
  };
}

function corpsPharmacie(overrides: Record<string, unknown> = {}) {
  return {
    onpbRegistrationNumber: `ONPB_${crypto.randomUUID()}`,
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2015,
    name: 'Officine de test',
    address: '123 Rue de la Santé',
    city: 'Cotonou',
    region: 'Littoral',
    phoneNumber: '0140000000',
    contactEmail: 'contact@officine.test',
    ...overrides,
  };
}

describe('profiles.routes — contrôle d’accès et validation (sans BDD)', () => {
  it('401 UNAUTHORIZED sans session sur GET /api/v1/profiles/me', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisition(CHEMIN_ME);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 FORBIDDEN — session PHARMACY sur POST /nutritionist/complete', async () => {
    sessionUtilisateur('usr-routes-pharm1', UserRole.PHARMACY);

    const res = await requisitionJson(
      CHEMIN_NUTRI_COMPLETE,
      'POST',
      corpsNutritionniste(),
    );

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('403 FORBIDDEN — session NUTRITIONIST sur POST /pharmacy/complete', async () => {
    sessionUtilisateur('usr-routes-nutri1', UserRole.NUTRITIONIST);

    const res = await requisitionJson(
      CHEMIN_PHARMACIE_COMPLETE,
      'POST',
      corpsPharmacie(),
    );

    expect(res.status).toBe(403);
  });

  it('403 FORBIDDEN — session PHARMACY sur PATCH /nutritionist', async () => {
    sessionUtilisateur('usr-routes-pharm2', UserRole.PHARMACY);

    const res = await requisitionJson(CHEMIN_NUTRI_PATCH, 'PATCH', {
      city: 'Parakou',
    });

    expect(res.status).toBe(403);
  });

  it('403 FORBIDDEN — session NUTRITIONIST sur PATCH /pharmacy', async () => {
    sessionUtilisateur('usr-routes-nutri2', UserRole.NUTRITIONIST);

    const res = await requisitionJson(CHEMIN_PHARMACIE_PATCH, 'PATCH', {
      city: 'Parakou',
    });

    expect(res.status).toBe(403);
  });

  it('422 VALIDATION_ERROR — phoneNumber hors pattern béninois', async () => {
    sessionUtilisateur('usr-routes-nutri3', UserRole.NUTRITIONIST);

    const res = await requisitionJson(
      CHEMIN_NUTRI_COMPLETE,
      'POST',
      corpsNutritionniste({ phoneNumber: '1234' }),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 VALIDATION_ERROR — defaultFee sous le minimum (500 < 1000)', async () => {
    sessionUtilisateur('usr-routes-nutri4', UserRole.NUTRITIONIST);

    const res = await requisitionJson(
      CHEMIN_NUTRI_COMPLETE,
      'POST',
      corpsNutritionniste({ defaultFee: 500 }),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 VALIDATION_ERROR — biography trop courte (< 30 caractères)', async () => {
    sessionUtilisateur('usr-routes-nutri5', UserRole.NUTRITIONIST);

    const res = await requisitionJson(
      CHEMIN_NUTRI_COMPLETE,
      'POST',
      corpsNutritionniste({ biography: 'trop court' }),
    );

    expect(res.status).toBe(422);
  });

  it('422 VALIDATION_ERROR — contactEmail mal formé sur /pharmacy/complete', async () => {
    sessionUtilisateur('usr-routes-pharm3', UserRole.PHARMACY);

    const res = await requisitionJson(
      CHEMIN_PHARMACIE_COMPLETE,
      'POST',
      corpsPharmacie({ contactEmail: 'pas-un-email' }),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  describe('422 VALIDATION_ERROR — exige les trois informations ONPB', () => {
    beforeEach(() => {
      sessionUtilisateur('usr-routes-pharm-onpb-required', UserRole.PHARMACY);
    });

    test.concurrent.each([
      'onpbRegistrationNumber',
      'onpbSection',
      'onpbRegistrationYear',
    ])('retourne 422 si le champ %s est manquant', async (field) => {
      const body: Record<string, unknown> = corpsPharmacie();
      delete body[field];
      const res = await requisitionJson(
        CHEMIN_PHARMACIE_COMPLETE,
        'POST',
        body,
      );
      expect(res.status).toBe(422);
    });
  });

  it('422 VALIDATION_ERROR — numéro d’inscription ONPB vide', async () => {
    sessionUtilisateur('usr-routes-pharm-onpb-empty', UserRole.PHARMACY);

    const res = await requisitionJson(
      CHEMIN_PHARMACIE_COMPLETE,
      'POST',
      corpsPharmacie({ onpbRegistrationNumber: '' }),
    );

    expect(res.status).toBe(422);
  });

  it('422 VALIDATION_ERROR — numéro d’inscription ONPB blanc', async () => {
    sessionUtilisateur('usr-routes-pharm-onpb-blank', UserRole.PHARMACY);

    const res = await requisitionJson(
      CHEMIN_PHARMACIE_COMPLETE,
      'POST',
      corpsPharmacie({ onpbRegistrationNumber: '   ' }),
    );

    expect(res.status).toBe(422);
  });

  it('422 VALIDATION_ERROR — section ONPB hors enum', async () => {
    sessionUtilisateur('usr-routes-pharm-onpb-section', UserRole.PHARMACY);

    const res = await requisitionJson(
      CHEMIN_PHARMACIE_COMPLETE,
      'POST',
      corpsPharmacie({ onpbSection: 'D' }),
    );

    expect(res.status).toBe(422);
  });

  describe('422 VALIDATION_ERROR — année ONPB non entière ou future', () => {
    beforeEach(() => {
      sessionUtilisateur('usr-routes-pharm-onpb-year', UserRole.PHARMACY);
    });

    test.concurrent.each([
      [2015.5, 'non entière'],
      [new Date().getFullYear() + 1, 'future'],
    ])(
      'retourne 422 si l’année ONPB est %s (%d)',
      async (onpbRegistrationYear, _raison) => {
        const res = await requisitionJson(
          CHEMIN_PHARMACIE_COMPLETE,
          'POST',
          corpsPharmacie({ onpbRegistrationYear }),
        );

        expect(res.status).toBe(422);
      },
    );
  });
});

describe('profiles.routes — image de profil (contrôle sans BDD)', () => {
  it('401 sans session sur POST et GET image', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const upload = await requisitionUpload(CHEMIN_IMAGE, makePngFile());
    const read = await requisition(
      cheminImageUtilisateur('usr_test', 'abcdef0123456789.png'),
    );

    expect(upload.status).toBe(401);
    expect(read.status).toBe(401);
  });

  it('422 — champ file absent du multipart', async () => {
    sessionUtilisateur('usr-routes-img-sans-fichier', UserRole.NUTRITIONIST);

    const res = await requisition(CHEMIN_IMAGE, {
      method: 'POST',
      body: new FormData(),
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — fichier image au-delà de 2 Mo', async () => {
    sessionUtilisateur('usr-routes-img-taille', UserRole.NUTRITIONIST);
    const oversized = new Uint8Array(2 * 1024 * 1024 + 1);

    const res = await requisitionUpload(CHEMIN_IMAGE, makePngFile(oversized));

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — type réel non autorisé (SVG déguisé en PNG)', async () => {
    sessionUtilisateur('usr-routes-img-svg', UserRole.NUTRITIONIST);
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    );

    const res = await requisitionUpload(CHEMIN_IMAGE, makePngFile(svg));

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — jeton de version mal formé', async () => {
    sessionUtilisateur('usr-routes-img-jeton', UserRole.NUTRITIONIST);

    const res = await requisition(
      cheminImageUtilisateur('usr_test', '%2E%2E%2Fsecret.png'),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});

describeDatabase('profiles.routes — GET /me (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('200 — nutritionniste sans profil : complete:false et userId de la session', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

    const res = await requisition(CHEMIN_ME);

    expect(res.status).toBe(200);
    const body = (await res.json()) as ProfileMeResponse;
    expect(body.userId).toBe(user.id);
    expect(body.complete).toBe(false);
    expect(body.nutritionistProfile).toBeNull();
  });
});

describeDatabase(
  'profiles.routes — complétion et mises à jour (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('POST /nutritionist/complete : corps valide ⇒ succès, profil persisté et audit émis', async () => {
      const user = await buildUser({ role: UserRole.NUTRITIONIST });
      sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

      const res = await requisitionJson(
        CHEMIN_NUTRI_COMPLETE,
        'POST',
        corpsNutritionniste(),
      );

      expect(res.status).toBe(200);
      const profil = await db.orm.public.NutritionistProfile.where({
        userId: user.id,
      }).first();
      expect(profil).not.toBeNull();

      const audit = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_COMPLETED,
        resourceId: profil?.id,
      }).first();
      expect(audit?.userId).toBe(user.id);
    });

    it('cycle complet : POST /nutritionist/complete puis GET /me ⇒ complete:true', async () => {
      const user = await buildUser({ role: UserRole.NUTRITIONIST });
      sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

      await requisitionJson(
        CHEMIN_NUTRI_COMPLETE,
        'POST',
        corpsNutritionniste(),
      );
      const res = await requisition(CHEMIN_ME);

      expect(res.status).toBe(200);
      const body = (await res.json()) as ProfileMeResponse;
      expect(body.complete).toBe(true);
      expect(body.nutritionistProfile?.userId).toBe(user.id);
      expect(body.nutritionistProfile?.user?.status).toBe(UserStatus.ACTIVE);
    });

    it('POST /pharmacy/complete : succès ⇒ officine PENDING + membership active puis GET /me complete:true', async () => {
      const user = await buildUser({ role: UserRole.PHARMACY });
      sessionUtilisateur(user.id, UserRole.PHARMACY);
      const input = corpsPharmacie();

      const res = await requisitionJson(
        CHEMIN_PHARMACIE_COMPLETE,
        'POST',
        input,
      );

      expect(res.status).toBe(200);
      const membership = await db.orm.public.PharmacyMember.where({
        userId: user.id,
      }).first();
      expect(membership?.isActive).toBe(true);
      expect(membership?.onpbRegistrationNumber).toBe(
        input.onpbRegistrationNumber,
      );
      expect(membership?.onpbSection).toBe(input.onpbSection);
      expect(membership?.onpbRegistrationYear).toBe(input.onpbRegistrationYear);
      const pharmacie = await db.orm.public.Pharmacy.where({
        id: membership?.pharmacyId,
      }).first();
      expect(pharmacie).not.toBeNull();

      const me = await requisition(CHEMIN_ME);
      const body = (await me.json()) as ProfileMeResponse;
      expect(body.complete).toBe(true);
      expect(body.pharmacyMembership).toMatchObject({
        onpbRegistrationNumber: input.onpbRegistrationNumber,
        onpbSection: input.onpbSection,
        onpbRegistrationYear: input.onpbRegistrationYear,
      });
    });

    it('409 CONFLICT (enveloppe enrichie) sur double complete nutritionniste', async () => {
      const user = await buildUser({ role: UserRole.NUTRITIONIST });
      sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

      await requisitionJson(
        CHEMIN_NUTRI_COMPLETE,
        'POST',
        corpsNutritionniste(),
      );
      const res = await requisitionJson(
        CHEMIN_NUTRI_COMPLETE,
        'POST',
        corpsNutritionniste(),
      );

      expect(res.status).toBe(409);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('CONFLICT');
      expect(body.error.requestId).toEqual(expect.any(String));
    });

    it('404 — PATCH /nutritionist pour un NUTRITIONIST sans profil', async () => {
      const user = await buildUser({ role: UserRole.NUTRITIONIST });
      sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

      const res = await requisitionJson(CHEMIN_NUTRI_PATCH, 'PATCH', {
        city: 'Parakou',
      });

      expect(res.status).toBe(404);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('NOT_FOUND');
    });

    it('403 — PATCH /pharmacy pour PHARMACY sans membership actif', async () => {
      const user = await buildUser({ role: UserRole.PHARMACY });
      sessionUtilisateur(user.id, UserRole.PHARMACY);

      const res = await requisitionJson(CHEMIN_PHARMACIE_PATCH, 'PATCH', {
        city: 'Parakou',
      });

      expect(res.status).toBe(403);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('FORBIDDEN');
    });

    it('PATCH /pharmacy nominal : membre actif change city ⇒ 200, BDD modifiée, audit updated', async () => {
      const user = await buildUser({ role: UserRole.PHARMACY });
      const pharmacie = await buildPharmacy();
      await buildPharmacyMember({ pharmacyId: pharmacie.id, userId: user.id });
      sessionUtilisateur(user.id, UserRole.PHARMACY);

      const res = await requisition(CHEMIN_PHARMACIE_PATCH, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'NutriLink-Route-Test/1.0',
        },
        body: JSON.stringify({ city: 'Abomey-Calavi' }),
      });

      expect(res.status).toBe(200);
      const rangee = await db.orm.public.Pharmacy.where({
        id: pharmacie.id,
      }).first();
      expect(rangee?.city).toBe('Abomey-Calavi');

      const audit = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.PHARMACY_UPDATED,
        resourceId: pharmacie.id,
      }).first();
      expect(audit?.userAgent).toBe('NutriLink-Route-Test/1.0');
      expect(audit?.ipAddress).toEqual(expect.any(String));
    });
  },
);

describeDatabase('profiles.routes — image de profil (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('cycle upload → GET : chemin versionné, en-têtes de cache/CORP et octets rendus', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const storage = createTestFileStore();
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

    const upload = await requisitionUpload(
      CHEMIN_IMAGE,
      makePngFile(),
      storage,
    );
    expect(upload.status).toBe(200);
    const body = (await upload.json()) as ProfileImageResponse;
    expect(body.imageUrl).toMatch(
      /^\/api\/v1\/profiles\/[A-Za-z0-9_-]+\/image\/[0-9a-f]{16}\.png$/,
    );
    expect(body.imageUrl).toContain(`/profiles/${user.id}/image/`);

    const rangee = await db.orm.public.User.where({ id: user.id }).first();
    expect(rangee?.image).toBe(body.imageUrl);
    expect(body.imageUrl).not.toContain('users/');
    expect(body.imageUrl).not.toContain('http');

    const audit = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.IMAGE_UPDATED,
      resourceId: user.id,
    }).first();
    expect(audit).not.toBeNull();

    const read = await requisition(body.imageUrl, undefined, storage);
    expect(read.status).toBe(200);
    expect(read.headers.get('content-type')).toBe('image/png');
    expect(read.headers.get('cache-control')).toBe(
      'private, max-age=31536000, immutable',
    );
    expect(read.headers.get('cross-origin-resource-policy')).toBe(
      'cross-origin',
    );
    expect(read.headers.get('x-content-type-options')).toBe('nosniff');
    expect(read.headers.get('vary')).toBe('Cookie');
    expect(read.headers.get('etag')).toBeNull();
    expect(read.headers.get('last-modified')).toBeNull();
    expect(read.headers.get('content-length')).toBe(
      String(VALID_PNG_BYTES.byteLength),
    );

    const bytes = new Uint8Array(await read.arrayBuffer());
    expect(bytes).toEqual(VALID_PNG_BYTES);
  });

  it('un utilisateur connecté lit la photo d’un autre utilisateur', async () => {
    const proprietaire = await buildUser({ role: UserRole.NUTRITIONIST });
    const lecteur = await buildUser({ role: UserRole.PHARMACY });
    const storage = createTestFileStore();
    const uploaded = await uploadProfileImage(
      proprietaire.id,
      makePngFile(),
      {
        requestId: 'req-test',
        ipAddress: '203.0.113.20',
        userAgent: 'NutriLink-Route-Test/1.0',
      },
      { storage },
    );
    sessionUtilisateur(lecteur.id, UserRole.PHARMACY);

    const read = await requisition(uploaded.imageUrl, undefined, storage);

    expect(read.status).toBe(200);
    const bytes = new Uint8Array(await read.arrayBuffer());
    expect(bytes).toEqual(VALID_PNG_BYTES);
  });

  it('404 — version inconnue (aucun objet sous le préfixe)', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });
    const storage = createTestFileStore();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const res = await requisition(
      cheminImageUtilisateur(user.id, '0123456789abcdef.png'),
      undefined,
      storage,
    );

    expect(res.status).toBe(404);
  });
});
