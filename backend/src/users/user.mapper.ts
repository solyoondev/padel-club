import type { UserDocument } from './user.schema.js';

export function toPublicUser(user: UserDocument) {
    return {
        id: user.id as string,
        email: user.email,
        name: user.name,
        phone: user.phone,
        role: user.role,
        category: user.category,
    };
}