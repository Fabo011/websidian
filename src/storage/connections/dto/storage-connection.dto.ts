import { Type } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { StorageConfigDto } from '../../dto/storage-config.dto';

/** Create a storage connection: credentials (tested, then only the sealed
 *  copy is stored) plus user-chosen labels. */
export class CreateStorageConnectionDto extends StorageConfigDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;
}

/** Change labels, quota, or (with re-test) the credentials. */
export class UpdateStorageConnectionDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  quotaGb?: number;

  /** New credentials (with `sealed`); tested before saving. */
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => StorageConfigDto)
  credentials?: StorageConfigDto;
}

/** Body carrying decrypted credentials for a one-off server action. */
export class ConnectionCredsDto {
  @IsObject()
  @ValidateNested()
  @Type(() => StorageConfigDto)
  credentials: StorageConfigDto;
}

/** Copy the active vault into another connection. */
export class MigrateStorageDto extends ConnectionCredsDto {
  @IsString()
  @Matches(/^[0-9a-f-]{36}$/)
  targetId: string;

  @IsIn(['keep', 'overwrite'])
  mode: 'keep' | 'overwrite';
}
