import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { User } from '../user.entity';
import { UsersService } from '../users.service';
import { DATA_MIGRATIONS, DataMigration } from './data-migrations';
import { readDataVersion, userDataVersion } from './data-version';

/**
 * Per-user data migrations, run at login.
 *
 * The target version comes from `database_version.txt`. A user whose
 * `dataVersion` is lower gets every step between their version and the
 * target, in order. A user already at the target costs one comparison and
 * runs no migration code at all.
 */
@Injectable()
export class DataMigrationService implements OnModuleInit {
  private readonly logger = new Logger(DataMigrationService.name);
  private target = 1;
  /** Replaceable in tests. */
  steps: DataMigration[] = DATA_MIGRATIONS;
  loadTarget: () => number = () => readDataVersion();

  constructor(private readonly users: UsersService) {}

  onModuleInit(): void {
    this.target = this.loadTarget();
    const max = this.steps.reduce((m, s) => Math.max(m, s.version), 1);
    if (this.target > max) {
      throw new Error(
        `database_version.txt is ${this.target} but the newest data migration is ${max}.`,
      );
    }
    this.logger.log(`Data version ${this.target}.`);
  }

  /** The version this build migrates users to. */
  get targetVersion(): number {
    return this.target;
  }

  /** The version new accounts start at (they have nothing to migrate). */
  newUserVersion(): number {
    return this.target;
  }

  /**
   * Run the user's pending steps. Returns the user's version afterwards.
   * Never throws: a failing step is logged and retried at the next login.
   */
  async runForUser(user: User): Promise<number> {
    let version = userDataVersion(user);
    if (version >= this.target) return version;
    for (const step of this.steps) {
      if (step.version <= version || step.version > this.target) continue;
      let result: 'done' | 'pending';
      try {
        result = await step.run(user);
      } catch (err) {
        this.logger.warn(
          `Data migration ${step.version} failed for user ${user.id}: ${String(err)}`,
        );
        break;
      }
      if (result !== 'done') break;
      version = step.version;
      await this.users.setDataVersion(user, version);
      this.logger.log(`User ${user.id} migrated to data version ${version}.`);
    }
    return version;
  }
}
