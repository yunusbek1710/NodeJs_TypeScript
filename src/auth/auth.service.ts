import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RefreshTokenDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private config: ConfigService,
  ) {}

  async validateUser(email: string, password: string) {
    const user = await this.prisma.users.findUnique({ where: { email } });
    if (!user) return null;
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) return null;
    const { password: _, ...result } = user;
    return result;
  }

  private generateRefreshToken(): string {
    return Buffer.from(`${Date.now()}-${Math.random()}`).toString('base64');
  }

  private getRefreshTokenExpiry(): Date {
    const expiresIn = this.config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d');
    const expiryDate = new Date();
    const match = expiresIn.match(/(\d+)([dhm])/);
    if (match) {
      const value = parseInt(match[1]);
      const unit = match[2];
      switch (unit) {
        case 'd':
          expiryDate.setDate(expiryDate.getDate() + value);
          break;
        case 'h':
          expiryDate.setHours(expiryDate.getHours() + value);
          break;
        case 'm':
          expiryDate.setMinutes(expiryDate.getMinutes() + value);
          break;
      }
    }
    return expiryDate;
  }

  async login(dto: LoginDto) {
    const user = await this.validateUser(dto.email, dto.password);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Token limit: 5 ta bo'lsa, eng eskisini o'chirish
    const MAX_TOKENS = 5;
    const userTokenCount = await this.prisma.refreshToken.count({
      where: { userId: user.id },
    });

    if (userTokenCount >= MAX_TOKENS) {
      const oldestToken = await this.prisma.refreshToken.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: 'asc' },
      });
      if (oldestToken) {
        await this.prisma.refreshToken.delete({
          where: { id: oldestToken.id },
        });
      }
    }

    const payload = { email: user.email, sub: user.id };
    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.generateRefreshToken();
    const refreshTokenExpiry = this.getRefreshTokenExpiry();

    await this.prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: refreshTokenExpiry,
      },
    });

    return {
      accessToken,
      refreshToken,
      user,
    };
  }

  async refreshTokens(dto: RefreshTokenDto) {
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { token: dto.refreshToken },
      include: { user: true },
    });

    if (!storedToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (storedToken.expiresAt < new Date()) {
      await this.prisma.refreshToken.delete({
        where: { token: dto.refreshToken },
      });
      throw new UnauthorizedException('Refresh token expired');
    }

    const user = storedToken.user;
    const payload = { email: user.email, sub: user.id };
    const accessToken = this.jwtService.sign(payload);

    // Token rotation: eski tokenni o'chirish, yangisini yaratish
    await this.prisma.refreshToken.delete({
      where: { token: dto.refreshToken },
    });

    const newRefreshToken = this.generateRefreshToken();
    const newRefreshTokenExpiry = this.getRefreshTokenExpiry();

    await this.prisma.refreshToken.create({
      data: {
        token: newRefreshToken,
        userId: user.id,
        expiresAt: newRefreshTokenExpiry,
      },
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      user,
    };
  }

  async logout(userId: number) {
    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });
    return { message: 'Logged out successfully from all devices' };
  }
}
