import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { Category } from './categories.js';
import type { Role } from './role.enum.js';
import { User, type UserDocument } from './user.schema.js';

export interface CreateUserData {
    email: string;
    passwordHash: string;
    name: string;
    phone?: string;
    role?: Role;
    category?: Category;
}

@Injectable()
export class UsersService {
    constructor(@InjectModel(User.name) private readonly userModel: Model<User>) { }

    async create(data: CreateUserData): Promise<UserDocument> {
        try {
            return await this.userModel.create(data);
        } catch (error: unknown) {
            // 11000 = violación del índice único (email repetido)
            if ((error as { code?: number }).code === 11000) {
                throw new ConflictException('El email ya está registrado');
            }
            throw error;
        }
    }

    findByEmailWithPassword(email: string) {
        return this.userModel
            .findOne({ email: email.toLowerCase() })
            .select('+passwordHash')
            .exec();
    }

    findById(id: string) {
        return this.userModel.findById(id).exec();
    }

    updateProfile(
        id: string,
        data: { name?: string; phone?: string; category?: Category },
    ) {
        return this.userModel
            .findByIdAndUpdate(id, data, { new: true, runValidators: true })
            .exec();
    }
}