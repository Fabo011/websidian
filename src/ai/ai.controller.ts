import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards';
import { AppConfig } from '../config/configuration';
import { AiRelayService } from './ai-relay.service';
import { AiServerModelService } from './ai-server-model.service';
import { AiSettingsService } from './ai-settings.service';
import { AiWebService } from './ai-web.service';
import {
  ClaimBriefingDto,
  FetchUrlDto,
  RelayDto,
  UpdateAiSettingsDto,
  WebSearchDto,
} from './dto/ai.dto';

/**
 * AI Mode API. The agent itself runs in the browser (it is the only place that
 * can decrypt the vault), so the server's job is small: keep the user's
 * VK-encrypted provider settings, proxy web search, fetch public pages for the
 * agent, and — only when the operator allows it — relay model calls for
 * endpoints without CORS.
 */
@Controller('api/ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly web: AiWebService,
    private readonly relay: AiRelayService,
    private readonly serverModel: AiServerModelService,
    private readonly config: ConfigService,
  ) {}

  private assertEnabled(): void {
    if (!this.config.get<AppConfig>('app').ai.enabled) {
      throw new ForbiddenException('AI Mode is disabled on this server.');
    }
  }

  @Get('settings')
  async get(@CurrentUser() user: AuthenticatedUser) {
    this.assertEnabled();
    return {
      ...(await this.settings.get(user.id)),
      relayAvailable: this.relay.enabled,
      searchAvailable: this.web.searchAvailable,
      serverModel: this.serverModel.describe(),
    };
  }

  @Put('settings')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateAiSettingsDto,
  ) {
    this.assertEnabled();
    return this.settings.update(user.id, {
      enabled: dto.enabled,
      config: dto.config,
    });
  }

  @Post('briefing/claim')
  @HttpCode(200)
  async claim(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ClaimBriefingDto,
  ) {
    this.assertEnabled();
    return { claimed: await this.settings.claimBriefing(user.id, dto.day) };
  }

  @Post('briefing/release')
  @HttpCode(200)
  async release(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ClaimBriefingDto,
  ) {
    this.assertEnabled();
    await this.settings.releaseBriefing(user.id, dto.day);
    return { ok: true };
  }

  @Post('search')
  @HttpCode(200)
  async search(@Body() dto: WebSearchDto) {
    this.assertEnabled();
    return { results: await this.web.search(dto.query, dto.count) };
  }

  @Post('fetch')
  @HttpCode(200)
  async fetch(@Body() dto: FetchUrlDto) {
    this.assertEnabled();
    return this.web.fetchPage(dto.url);
  }

  @Post('relay')
  async relayCall(@Body() dto: RelayDto, @Res() res: Response) {
    this.assertEnabled();
    await this.relay.forward(dto, res);
  }

  /** Models of the operator's own AI, in the OpenAI `/models` shape. */
  @Get('server/models')
  async serverModels() {
    this.assertEnabled();
    const ids = await this.serverModel.models();
    return { data: ids.map((id) => ({ id })) };
  }

  /** OpenAI-compatible chat call to the operator's own AI (streamed). */
  @Post('server/chat/completions')
  async serverChat(
    @Body() body: Record<string, unknown>,
    @Res() res: Response,
  ) {
    this.assertEnabled();
    await this.serverModel.chat(body, res);
  }
}
