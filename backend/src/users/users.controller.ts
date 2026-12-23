import { Body, Controller, Get, NotFoundException, Patch } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators.js';
import type { JwtPayload } from '../auth/jwt-payload.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { toPublicUser } from './user.mapper.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
    constructor(private readonly usersService: UsersService) { }

    @Get('me')
    async me(@CurrentUser() current: JwtPayload) {
        const user = await this.usersService.findById(current.sub);
        if (!user) throw new NotFoundException('Usuario no encontrado');
        return toPublicUser(user);
    }

    @Patch('me')
    async updateMe(
        @CurrentUser() current: JwtPayload,
        @Body() dto: UpdateProfileDto,
    ) {
        const user = await this.usersService.updateProfile(current.sub, dto);
        if (!user) throw new NotFoundException('Usuario no encontrado');
        return toPublicUser(user);
    }
}