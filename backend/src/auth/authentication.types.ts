import type { AuthUser } from './auth-user';

// Tells @nestjs/authentication the shape of the signed-in user, so @CurrentUser() is typed.
// refreshTokens: false means sign-in issues one access token and no refresh token (users sign in again after JWT_TTL).
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    refreshTokens: false;
  }
}
