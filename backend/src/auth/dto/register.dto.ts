import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CATEGORIES, type Category } from '../../users/categories.js';

export class RegisterDto {
    @IsEmail()
    email!: string;

    // bcrypt solo considera los primeros 72 bytes
    @IsString() @MinLength(8) @MaxLength(72)
    password!: string;

    @IsString() @MinLength(2) @MaxLength(80)
    name!: string;

    @IsOptional() @IsString() @MaxLength(30)
    phone?: string;

    @IsOptional() @IsIn(CATEGORIES)
    category?: Category;
}