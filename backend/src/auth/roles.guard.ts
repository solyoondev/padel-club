import {
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '../users/role.enum.js';
import type { AuthenticatedRequest } from './auth.guard.js';
import { ROLES_KEY } from './decorators.js';

@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private readonly reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const required = this.reflector.getAllAndOverride<Role[] | undefined>(
            ROLES_KEY,
            [context.getHandler(), context.getClass()],
        );
        if (!required?.length) return true; // ruta sin restricción de rol

        const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
        if (!user || !required.includes(user.role)) {
            throw new ForbiddenException('No tenés permisos para esta acción');
        }
        return true;
    }
}