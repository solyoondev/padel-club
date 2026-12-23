import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CATEGORIES, type Category } from '../categories.js';

export class UpdateProfileDto {
    @IsOptional() @IsString() @MinLength(2) @MaxLength(80)
    name?: string;

    @IsOptional() @IsString() @MaxLength(30)
    phone?: string;

    @IsOptional() @IsIn(CATEGORIES)
    category?: Category;
}