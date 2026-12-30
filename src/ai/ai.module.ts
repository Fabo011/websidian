import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { AiController } from './ai.controller';
import { AiHttpService } from './ai-http.service';
import { AiRelayService } from './ai-relay.service';
import { AiServerModelService } from './ai-server-model.service';
import { AiSettingsService } from './ai-settings.service';
import { AiWebService } from './ai-web.service';

/** AI Mode: bring-your-own model, agent in the browser. */
@Module({
  imports: [AuthModule, UsersModule],
  controllers: [AiController],
  providers: [
    AiSettingsService,
    AiWebService,
    AiRelayService,
    AiServerModelService,
    AiHttpService,
  ],
})
export class AiModule {}
