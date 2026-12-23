import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { Role } from '../users/role.enum.js';
import { RolesGuard } from './roles.guard.js';

function contextWithUser(user?: { sub: string; role: Role }) {
    return {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;
}

function guardRequiring(roles?: Role[]) {
    const reflector = { getAllAndOverride: () => roles } as unknown as Reflector;
    return new RolesGuard(reflector);
}

describe('RolesGuard', () => {
    it('deja pasar si la ruta no exige ningún rol', () => {
        expect(guardRequiring(undefined).canActivate(contextWithUser())).toBe(true);
    });

    it('deja pasar si el usuario tiene el rol requerido', () => {
        const guard = guardRequiring([Role.ADMIN]);
        expect(guard.canActivate(contextWithUser({ sub: 'u1', role: Role.ADMIN }))).toBe(true);
    });

    it('rechaza si el usuario no tiene el rol requerido', () => {
        const guard = guardRequiring([Role.ADMIN]);
        expect(() =>
            guard.canActivate(contextWithUser({ sub: 'u1', role: Role.PLAYER })),
        ).toThrow(ForbiddenException);
    });
});