import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { User, UserResult, AppError } from './types/user.types';
import * as E from 'fp-ts/Either';
import * as O from 'fp-ts/Option';
import { pipe } from 'fp-ts/function';
import * as bcrypt from 'bcrypt';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateUserDto): Promise<UserResult<User>> {
    try {
      const hashedPassword = await bcrypt.hash(dto.password, 10);
      const user = await this.prisma.users.create({
        data: {
          email: dto.email,
          password: hashedPassword,
          firstname: dto.firstname,
          lastname: dto.lastname,
        },
      });
      const { password, ...result } = user;
      return E.right(result);
    } catch (error) {
      return E.left({
        type: 'DatabaseError',
        message: `Failed to create user: ${error}`,
      });
    }
  }

  async findAll(): Promise<UserResult<User[]>> {
    try {
      const users = await this.prisma.users.findMany();
      return E.right(users);
    } catch (error) {
      return E.left({
        type: 'DatabaseError',
        message: `Failed to fetch users: ${error}`,
      });
    }
  }

  async findOne(id: number): Promise<UserResult<User>> {
    const userOpt = await this.tryFindUser(id);
    return pipe(
      userOpt,
      E.fromOption(() => ({
        type: 'NotFoundError' as const,
        message: `User with ID ${id} not found`,
      }))
    );
  }

  async update(id: number, dto: Partial<CreateUserDto>): Promise<UserResult<User>> {
    const userOpt = await this.tryFindUser(id);
    const notFoundErr: AppError = {
      type: 'NotFoundError',
      message: `User with ID ${id} not found`,
    };

    if (O.isNone(userOpt)) {
      return E.left(notFoundErr);
    }

    try {
      const updated = await this.prisma.users.update({
        where: { id },
        data: {
          ...(dto.firstname && { firstname: dto.firstname }),
          ...(dto.lastname && { lastname: dto.lastname }),
        },
      });
      return E.right(updated);
    } catch (error) {
      return E.left({
        type: 'DatabaseError',
        message: `Failed to update user: ${error}`,
      });
    }
  }

  async remove(id: number): Promise<UserResult<User>> {
    const userOpt = await this.tryFindUser(id);
    const notFoundErr: AppError = {
      type: 'NotFoundError',
      message: `User with ID ${id} not found`,
    };

    if (O.isNone(userOpt)) {
      return E.left(notFoundErr);
    }

    try {
      const deleted = await this.prisma.users.delete({
        where: { id },
      });
      return E.right(deleted);
    } catch (error) {
      return E.left({
        type: 'DatabaseError',
        message: `Failed to delete user: ${error}`,
      });
    }
  }

  private async tryFindUser(id: number): Promise<O.Option<User>> {
    try {
      const user = await this.prisma.users.findUnique({
        where: { id },
      });
      return O.fromNullable(user);
    } catch {
      return O.none;
    }
  }

  handleEither<T>(result: UserResult<T>): T {
    return pipe(
      result,
      E.fold(
        (error) => {
          switch (error.type) {
            case 'NotFoundError':
              throw new NotFoundException(error.message);
            case 'ValidationError':
              throw new ConflictException(error.message);
            default:
              throw new ConflictException(error.message);
          }
        },
        (data) => data
      )
    );
  }
}
