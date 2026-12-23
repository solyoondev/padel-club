import type { Role } from '../users/role.enum.js';

export interface JwtPayload {
    sub: string; // id del usuario
    role: Role;
}