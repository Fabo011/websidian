import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Largest accepted encrypted settings blob (base64). */
export const AI_CONFIG_MAX = 64 * 1024;

export class UpdateAiSettingsDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  /**
   * VK-encrypted settings (base64). Opaque to the server; an empty string
   * clears the stored providers.
   */
  @IsOptional()
  @IsString()
  @MaxLength(AI_CONFIG_MAX)
  @Matches(/^[A-Za-z0-9+/=]*$/, { message: 'config must be base64.' })
  config?: string;
}

export class ClaimBriefingDto {
  /** The client's local calendar day. */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'day must be YYYY-MM-DD.' })
  day: string;
}

export class WebSearchDto {
  @IsString()
  @MaxLength(400)
  query: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  count?: number;
}

export class FetchUrlDto {
  @IsString()
  @MaxLength(2048)
  url: string;
}

export class RelayDto {
  /** Full upstream URL: must end in /chat/completions or /models. */
  @IsString()
  @MaxLength(2048)
  url: string;

  @IsOptional()
  @IsIn(['GET', 'POST'])
  method?: 'GET' | 'POST';

  /** Bearer token for the upstream provider. Never stored or logged. */
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  apiKey?: string;

  /** JSON request body for POST /chat/completions. */
  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}
