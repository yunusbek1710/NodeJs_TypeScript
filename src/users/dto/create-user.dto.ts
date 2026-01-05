import { z } from 'zod';

export const createUserSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  firstname: z.string().min(2, 'Firstname must be at least 2 characters'),
  lastname: z.string().min(2, 'Lastname must be at least 2 characters'),
});

export const updateUserSchema = createUserSchema
  .pick({ firstname: true, lastname: true })
  .partial();

export type CreateUserDto = z.infer<typeof createUserSchema>;
export type UpdateUserDto = z.infer<typeof updateUserSchema>;
