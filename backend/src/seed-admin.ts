import { NestFactory } from '@nestjs/core';
import bcrypt from 'bcryptjs';
import { AppModule } from './app.module.js';
import { Role } from './users/role.enum.js';
import { UsersService } from './users/users.service.js';

async function seedAdmin() {
    const app = await NestFactory.createApplicationContext(AppModule, {
        logger: ['error', 'warn'],
    });
    try {
        const email = process.env.ADMIN_EMAIL;
        const password = process.env.ADMIN_PASSWORD;
        if (!email || !password) {
            throw new Error('Definí ADMIN_EMAIL y ADMIN_PASSWORD en el .env');
        }

        const users = app.get(UsersService);
        if (await users.findByEmailWithPassword(email)) {
            console.log(`El usuario ${email} ya existe, no se hace nada`);
            return;
        }

        await users.create({
            email,
            passwordHash: await bcrypt.hash(password, 10),
            name: 'Administrador',
            role: Role.ADMIN,
        });
        console.log(`Admin creado: ${email}`);
    } finally {
        await app.close();
    }
}

seedAdmin().catch((error) => {
    console.error(error);
    process.exit(1);
});