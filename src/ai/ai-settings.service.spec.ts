import { UnauthorizedException } from '@nestjs/common';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { AiSettingsService } from './ai-settings.service';

describe('AiSettingsService', () => {
  let user: Partial<User>;
  let users: { findById: jest.Mock; save: jest.Mock };
  let service: AiSettingsService;

  beforeEach(() => {
    user = { id: 1, aiEnabled: false, aiConfig: null, aiLastBriefingDay: null };
    users = {
      findById: jest.fn().mockImplementation(() => Promise.resolve(user)),
      save: jest.fn().mockImplementation((u: User) => Promise.resolve(u)),
    };
    service = new AiSettingsService(users as unknown as UsersService);
  });

  it('returns defaults for a fresh account', async () => {
    await expect(service.get(1)).resolves.toEqual({
      enabled: false,
      config: null,
      lastBriefingDay: null,
    });
  });

  it('rejects a deleted account', async () => {
    users.findById.mockResolvedValue(null);
    await expect(service.get(1)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('stores the opaque blob verbatim and toggles enabled', async () => {
    const view = await service.update(1, { enabled: true, config: 'QUJD' });
    expect(view).toEqual({
      enabled: true,
      config: 'QUJD',
      lastBriefingDay: null,
    });
    expect(users.save).toHaveBeenCalledTimes(1);
  });

  it('leaves fields that are not in the patch untouched', async () => {
    user.aiConfig = 'OLD';
    await service.update(1, { enabled: true });
    expect(user.aiConfig).toBe('OLD');
    await service.update(1, { config: 'NEW' });
    expect(user.aiEnabled).toBe(true);
    expect(user.aiConfig).toBe('NEW');
  });

  it('clears the blob on an empty string', async () => {
    user.aiConfig = 'OLD';
    await service.update(1, { config: '' });
    expect(user.aiConfig).toBeNull();
  });

  it('claims a briefing day exactly once', async () => {
    await expect(service.claimBriefing(1, '2026-12-30')).resolves.toBe(true);
    await expect(service.claimBriefing(1, '2026-12-30')).resolves.toBe(false);
    await expect(service.claimBriefing(1, '2026-12-29')).resolves.toBe(false);
    await expect(service.claimBriefing(1, '2026-12-31')).resolves.toBe(true);
  });

  it('releases only the matching claim', async () => {
    user.aiLastBriefingDay = '2026-12-30';
    await service.releaseBriefing(1, '2026-12-29');
    expect(user.aiLastBriefingDay).toBe('2026-12-30');
    await service.releaseBriefing(1, '2026-12-30');
    expect(user.aiLastBriefingDay).toBeNull();
  });
});
