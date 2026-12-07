import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuthenticationRegistry, JwtBearerProvider } from '@nestjs/authentication';
import type { JwtClaims } from '@nestjs/authentication';
import { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity';
import type { AuthUser } from './auth-user';

/**
 * Accepts `Authorization: Bearer <token>` and loads the account the token names.
 * Every request re-reads the user, so a deactivated account, or a token issued before a password change, is refused at once.
 */
@Injectable()
export class UserJwtProvider extends JwtBearerProvider<AuthUser> {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected async validate(claims: JwtClaims): Promise<AuthUser | null> {
    if (!claims.sub) {
      return null;
    }

    const user = await this.users.findOneBy({ id: claims.sub });
    if (!user || !user.isActive) {
      return null;
    }

    // iat is in seconds. A token issued before the last password change is no longer valid.
    if (user.passwordChangedAt) {
      const changedAtSeconds = Math.floor(user.passwordChangedAt.getTime() / 1000);
      if (claims.iat === undefined || claims.iat < changedAtSeconds) {
        return null;
      }
    }

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      employeeId: user.employeeId,
    };
  }
}
