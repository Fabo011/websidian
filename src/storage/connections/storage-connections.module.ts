import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { UsersModule } from '../../users/users.module';
import { StorageConnection } from './storage-connection.entity';
import { StorageConnectionsController } from './storage-connections.controller';
import { StorageConnectionsService } from './storage-connections.service';

/** Multiple storage connections per account, switching and vault copy. */
@Module({
  imports: [
    AuthModule,
    UsersModule,
    TypeOrmModule.forFeature([StorageConnection]),
  ],
  controllers: [StorageConnectionsController],
  providers: [StorageConnectionsService],
  exports: [StorageConnectionsService],
})
export class StorageConnectionsModule {}
