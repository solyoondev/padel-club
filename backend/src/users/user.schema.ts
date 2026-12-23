import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { CATEGORIES, type Category } from './categories.js';
import { Role } from './role.enum.js';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true })
export class User {
    @Prop({ required: true, unique: true, lowercase: true, trim: true })
    email!: string;

    // select: false -> las consultas NO devuelven el hash salvo que se pida
    @Prop({ required: true, select: false })
    passwordHash!: string;

    @Prop({ required: true, trim: true })
    name!: string;

    @Prop({ type: String, trim: true })
    phone?: string;

    @Prop({ type: String, enum: Object.values(Role), default: Role.PLAYER })
    role!: Role;

    // Opcional: si no está, el jugador es "sin categoría definida"
    @Prop({ type: String, enum: [...CATEGORIES] })
    category?: Category;
}

export const UserSchema = SchemaFactory.createForClass(User);