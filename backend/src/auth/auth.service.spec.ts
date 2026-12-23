import { ConflictException, UnauthorizedException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '../users/role.enum.js';
import { AuthService } from './auth.service.js';

// evita cargar el modelo de Mongoose en un test unitario
vi.mock('../users/users.service.js', () => ({ UsersService: class { } }));

describe('AuthService', () => {
    const usersService = { create: vi.fn(), findByEmailWithPassword: vi.fn() };
    const jwtService = { signAsync: vi.fn() };
    let service: AuthService;

    beforeEach(() => {
        vi.resetAllMocks();
        jwtService.signAsync.mockResolvedValue('fake-token');
        service = new AuthService(usersService as never, jwtService as never);
    });

    it('register: guarda el hash (no la contraseña) y devuelve un token', async () => {
        usersService.create.mockImplementation(async (data) => ({
            id: 'u1',
            email: data.email,
            name: data.name,
            role: Role.PLAYER,
            passwordHash: data.passwordHash,
        }));

        const result = await service.register({
            email: 'sol@test.com',
            password: 'Password123',
            name: 'Sol',
        });

        const saved = usersService.create.mock.calls[0][0];
        expect(saved.passwordHash).not.toBe('Password123');
        expect(await bcrypt.compare('Password123', saved.passwordHash)).toBe(true);
        expect(result.accessToken).toBe('fake-token');
        expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('register: propaga el conflicto si el email ya existe', async () => {
        usersService.create.mockRejectedValue(new ConflictException('repetido'));
        await expect(
            service.register({ email: 'sol@test.com', password: 'Password123', name: 'Sol' }),
        ).rejects.toThrow(ConflictException);
    });

    it('login: devuelve token con id y rol cuando las credenciales son válidas', async () => {
        usersService.findByEmailWithPassword.mockResolvedValue({
            id: 'u1',
            email: 'sol@test.com',
            name: 'Sol',
            role: Role.PLAYER,
            passwordHash: await bcrypt.hash('Password123', 4),
        });

        const result = await service.login({ email: 'sol@test.com', password: 'Password123' });

        expect(jwtService.signAsync).toHaveBeenCalledWith({ sub: 'u1', role: Role.PLAYER });
        expect(result.accessToken).toBe('fake-token');
    });

    it('login: rechaza una contraseña incorrecta', async () => {
        usersService.findByEmailWithPassword.mockResolvedValue({
            id: 'u1',
            role: Role.PLAYER,
            passwordHash: await bcrypt.hash('Password123', 4),
        });
        await expect(
            service.login({ email: 'sol@test.com', password: 'otra-cosa' }),
        ).rejects.toThrow(UnauthorizedException);
    });

    it('login: rechaza un email que no existe', async () => {
        usersService.findByEmailWithPassword.mockResolvedValue(null);
        await expect(
            service.login({ email: 'nadie@test.com', password: 'Password123' }),
        ).rejects.toThrow(UnauthorizedException);
    });
});