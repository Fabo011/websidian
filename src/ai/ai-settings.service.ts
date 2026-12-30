import { Injectable, UnauthorizedException } from '@nestjs/common';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';

export interface AiSettingsView {
  enabled: boolean;
  /** VK-encrypted blob, or null when nothing is stored yet. */
  config: string | null;
  lastBriefingDay: string | null;
}

/**
 * Persists the per-user AI Mode state. The provider configuration (endpoints,
 * models, API keys) arrives already encrypted with the vault key, so this
 * service only ever stores and returns an opaque blob.
 */
@Injectable()
export class AiSettingsService {
  constructor(private readonly users: UsersService) {}

  private async load(userId: number): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException('Account no longer exists.');
    return user;
  }

  private view(user: User): AiSettingsView {
    return {
      enabled: Boolean(user.aiEnabled),
      config: user.aiConfig || null,
      lastBriefingDay: user.aiLastBriefingDay || null,
    };
  }

  async get(userId: number): Promise<AiSettingsView> {
    return this.view(await this.load(userId));
  }

  async update(
    userId: number,
    patch: { enabled?: boolean; config?: string },
  ): Promise<AiSettingsView> {
    const user = await this.load(userId);
    if (patch.enabled !== undefined) user.aiEnabled = patch.enabled;
    if (patch.config !== undefined) user.aiConfig = patch.config || null;
    return this.view(await this.users.save(user));
  }

  /**
   * Reserve today's briefing for the calling device. Returns false when another
   * device (or an earlier visit) already generated it for `day`, so a user with
   * several open tabs gets exactly one briefing note per day.
   */
  async claimBriefing(userId: number, day: string): Promise<boolean> {
    const user = await this.load(userId);
    if (user.aiLastBriefingDay && user.aiLastBriefingDay >= day) return false;
    user.aiLastBriefingDay = day;
    await this.users.save(user);
    return true;
  }

  /**
   * Give back a claim whose briefing could not be generated (model offline,
   * user aborted), so the next visit today can try again.
   */
  async releaseBriefing(userId: number, day: string): Promise<void> {
    const user = await this.load(userId);
    if (user.aiLastBriefingDay !== day) return;
    user.aiLastBriefingDay = null;
    await this.users.save(user);
  }
}
