import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule as BetterAuthModule } from '@thallesp/nestjs-better-auth';
import { ApiKeysModule } from '../api-keys/api-keys.module';
import { BillingModule } from '../billing/billing.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { AccessModule } from './access.module';
import { AUTH, AuthInstanceModule } from './auth-instance';
import type { Auth } from './auth.factory';
import { MeController } from './controllers/me.controller';
import { ProvidersController } from './controllers/providers.controller';
import { RequestAccessGuard } from './services/request-access.guard';

@Module({
  imports: [
    BetterAuthModule.forRootAsync({
      imports: [AuthInstanceModule],
      inject: [AUTH],
      // The library's own global guard is switched off: RequestAccessGuard runs it, then the organisation check, in
      // that order, so nothing depends on which module is listed first. The library reads this switch here, not from
      // what the factory returns.
      disableGlobalAuthGuard: true,
      // The payment provider signs the exact bytes it sends, so its webhook needs them.
      useFactory: (auth: Auth) => ({ auth, bodyParser: { rawBody: true } }),
    }),
    AuthInstanceModule,
    AccessModule,
    ApiKeysModule,
    BillingModule,
    OrganizationsModule,
  ],
  controllers: [MeController, ProvidersController],
  providers: [{ provide: APP_GUARD, useClass: RequestAccessGuard }],
})
export class AuthModule {}
