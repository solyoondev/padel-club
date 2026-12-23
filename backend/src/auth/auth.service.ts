import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service.js';
import { toPublicUser } from '../users/user.mapper.js';
import type { UserDocument } from '../users/user.schema.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { JwtPayload } from './jwt-payload.js';

@Injectable()
export class AuthService {
    constructor(
        private readonly usersService: UsersService,
        private readonly jwtService: JwtService,
    ) { }

    async register(dto: RegisterDto) {
        const passwordHash = await bcrypt.hash(dto.password, 10);
        const user = await this.usersService.create({
            email: dto.email,
            passwordHash,
            name: dto.name,
            phone: dto.phone,
            category: dto.category,
        });
        return this.buildAuthResponse(user);
    }

    async login(dto: LoginDto) {
        const user = await this.usersService.findByEmailWithPassword(dto.email);
        const passwordOk = user
            ? await bcrypt.compare(dto.password, user.passwordHash)
            : false;
        // mismo mensaje en ambos casos: no revelamos si el email existe
        if (!user || !passwordOk) {
            throw new UnauthorizedException('Credenciales inválidas');
        }
        return this.buildAuthResponse(user);
    }

    private async buildAuthResponse(user: UserDocument) {
        const payload: JwtPayload = { sub: user.id as string, role: user.role };
        return {
            accessToken: await this.jwtService.signAsync(payload),
            user: toPublicUser(user),
        };
    }
}