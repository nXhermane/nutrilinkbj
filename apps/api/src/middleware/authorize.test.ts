import { afterEach, describe, expect, it, spyOn } from 'bun:test';

import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { auth } from '../lib/auth';
import { errorPlugin, type ErrorResponseBody } from '../plugins/error.plugin';
import { authorize } from './authorize';

describe('Authorize Middleware', () => {
  const testApp = new Elysia()
    .use(errorPlugin)
    .use(authorize)
    .get('/admin-only', { role: UserRole.ADMIN }, ({ user }) => ({
      message: 'Accès administrateur accordé',
      role: user.role,
    }))
    .get(
      '/multi-role',
      { role: [UserRole.ADMIN, UserRole.NUTRITIONIST] },
      ({ user }) => ({
        message: 'Accès autorisé',
        role: user.role,
      }),
    );

  let getSessionSpy: ReturnType<typeof spyOn> | null = null;

  afterEach(() => {
    getSessionSpy?.mockRestore();
    getSessionSpy = null;
  });

  it('active auth: true et lève 401 si aucun utilisateur n’est connecté', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await testApp.handle(
      new Request('http://localhost/admin-only'),
    );
    expect(res.status).toBe(401);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Session invalide ou expirée',
        requestId: expect.any(String),
      },
    });
  });

  it('lève 403 FORBIDDEN si le rôle est insuffisant (rôle unique)', async () => {
    const mockUser = {
      id: 'usr-1',
      name: 'Nutritionniste Dupont',
      email: 'dupont@example.com',
      emailVerified: true,
      role: UserRole.NUTRITIONIST,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const mockSession = {
      id: 'sess-1',
      userId: 'usr-1',
      token: 'tok-1',
      expiresAt: new Date(Date.now() + 3600000),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
      user: mockUser,
      session: mockSession,
    } as never);

    const res = await testApp.handle(
      new Request('http://localhost/admin-only'),
    );
    expect(res.status).toBe(403);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'Permissions insuffisantes pour cette action',
        requestId: expect.any(String),
      },
    });
  });

  it('autorise l’accès avec 200 OK si le rôle correspond', async () => {
    const mockAdmin = {
      id: 'usr-admin',
      name: 'Super Admin',
      email: 'admin@example.com',
      emailVerified: true,
      role: UserRole.ADMIN,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const mockSession = {
      id: 'sess-admin',
      userId: 'usr-admin',
      token: 'tok-admin',
      expiresAt: new Date(Date.now() + 3600000),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
      user: mockAdmin,
      session: mockSession,
    } as never);

    const res = await testApp.handle(
      new Request('http://localhost/admin-only'),
    );
    expect(res.status).toBe(200);

    const body = (await res.json()) as { message: string; role: string };
    expect(body.message).toBe('Accès administrateur accordé');
    expect(body.role).toBe(UserRole.ADMIN);
  });

  it('autorise l’accès lorsque le rôle est présent dans la liste des rôles autorisés', async () => {
    const mockNutri = {
      id: 'usr-nutri',
      name: 'Dr. Nutri',
      email: 'nutri@example.com',
      emailVerified: true,
      role: UserRole.NUTRITIONIST,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const mockSession = {
      id: 'sess-nutri',
      userId: 'usr-nutri',
      token: 'tok-nutri',
      expiresAt: new Date(Date.now() + 3600000),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
      user: mockNutri,
      session: mockSession,
    } as never);

    const res = await testApp.handle(
      new Request('http://localhost/multi-role'),
    );
    expect(res.status).toBe(200);

    const body = (await res.json()) as { message: string; role: string };
    expect(body.message).toBe('Accès autorisé');
    expect(body.role).toBe(UserRole.NUTRITIONIST);
  });

  it('lève 403 si le rôle n’est pas dans la liste des rôles autorisés', async () => {
    const mockPharmacy = {
      id: 'usr-pharmacy',
      name: 'Pharmacie Centrale',
      email: 'pharmacy@example.com',
      emailVerified: true,
      role: UserRole.PHARMACY,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const mockSession = {
      id: 'sess-pharmacy',
      userId: 'usr-pharmacy',
      token: 'tok-pharmacy',
      expiresAt: new Date(Date.now() + 3600000),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
      user: mockPharmacy,
      session: mockSession,
    } as never);

    const res = await testApp.handle(
      new Request('http://localhost/multi-role'),
    );
    expect(res.status).toBe(403);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'Permissions insuffisantes pour cette action',
        requestId: expect.any(String),
      },
    });
  });
});
