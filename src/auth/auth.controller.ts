import {
  Body,
  Controller,
  ForbiddenException,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CookieOptions, Request, Response } from 'express';
import { AppConfig } from '../config/configuration';
import { AUTH_COOKIE } from './auth.constants';
import { AuthService } from './auth.service';
import { AuthenticatedUser } from './auth.types';
import { CurrentUser } from './current-user.decorator';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { TotpDto } from './dto/totp.dto';
import { STORAGE_SESSION_COOKIE } from '../storage/session/storage-session.context';
import { clearStorageCookie } from '../storage/session/storage-session.cookie';
import { StorageSessionService } from '../storage/session/storage-session.service';
import { StorageResolver } from '../storage/storage-resolver.service';
import { parseDurationMs } from '../common/duration';
import { DataMigrationService } from '../users/data-migrations/data-migration.service';
import { PendingAuthGuard } from './guards';

const TEN_MINUTES_MS = 10 * 60 * 1000;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly storageSessions: StorageSessionService,
    private readonly storageResolver: StorageResolver,
    private readonly dataMigrations: DataMigrationService,
  ) {}

  private get app(): AppConfig {
    return this.config.get<AppConfig>('app');
  }

  private cookieOptions(maxAge: number): CookieOptions {
    return {
      httpOnly: true,
      secure: this.app.cookieSecure,
      sameSite: 'lax',
      path: '/',
      maxAge,
    };
  }

  private setPendingCookie(res: Response, token: string): void {
    res.cookie(AUTH_COOKIE, token, this.cookieOptions(TEN_MINUTES_MS));
  }

  private setAuthCookie(res: Response, token: string): void {
    res.cookie(
      AUTH_COOKIE,
      token,
      this.cookieOptions(parseDurationMs(this.app.jwtExpiresIn)),
    );
  }

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!this.app.allowRegistration) {
      throw new ForbiddenException('Registration is disabled.');
    }
    const { user, secret, otpauthUrl, qrDataUrl } = await this.auth.register(
      dto.username,
      dto.password,
      {
        kdfSalt: dto.kdfSalt,
        recoverySalt: dto.recoverySalt,
        wrappedVaultKey: dto.wrappedVaultKey,
        recoveryWrappedVaultKey: dto.recoveryWrappedVaultKey,
      },
    );
    const pending = this.auth.signToken(user, 'pending');
    this.setPendingCookie(res, pending);
    return { secret, otpauthUrl, qrDataUrl };
  }

  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.auth.validateCredentials(
      dto.username,
      dto.password,
    );
    const pending = this.auth.signToken(user, 'pending');
    this.setPendingCookie(res, pending);
    return { needTotp: true };
  }

  @Post('2fa')
  @UseGuards(PendingAuthGuard)
  async verify2fa(
    @Body() dto: TotpDto,
    @CurrentUser() current: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.auth.confirmTotp(current.id, dto.code);
    // Bring this user's stored data up to database_version.txt. A no-op for
    // users already at the current version.
    await this.dataMigrations.runForUser(user);
    const token = this.auth.signToken(user, 'auth');
    this.setAuthCookie(res, token);
    // Hand back the (server-opaque) wrapped vault key + KDF salt so the client
    // can derive its wrapping key from the password it still holds in memory
    // and unwrap the vault key locally. The server never sees the vault key.
    return {
      ok: true,
      kdfSalt: user.kdfSalt,
      wrappedVaultKey: user.wrappedVaultKey,
    };
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // End this login's storage session: the server forgets the credentials.
    const cookies = (req as Request & { cookies?: Record<string, string> })
      .cookies;
    const handle = cookies ? cookies[STORAGE_SESSION_COOKIE] : undefined;
    if (handle) {
      this.storageResolver.forgetSession(this.storageSessions.idOf(handle));
      await this.storageSessions.destroy(handle).catch(() => undefined);
    }
    res.clearCookie(AUTH_COOKIE, { path: '/' });
    clearStorageCookie(res);
    return { ok: true };
  }
}
