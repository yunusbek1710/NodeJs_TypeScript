import { Either } from 'fp-ts/Either';

export type AppError =
  | { type: 'DatabaseError'; message: string }
  | { type: 'ValidationError'; message: string }
  | { type: 'NotFoundError'; message: string };

export interface User {
  id: number;
  firstname: string;
  lastname: string;
  createdAt: Date;
  updatedAt: Date;
}

export type UserResult<A> = Either<AppError, A>;
