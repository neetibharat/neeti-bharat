import { describe, expect, it } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../core/config/env.validation';
import { ProvidersController } from './providers.controller';

function build(values: Partial<Record<keyof Env, unknown>>) {
  const config = { get: (key: keyof Env) => values[key] } as unknown as ConfigService<Env, true>;
  return new ProvidersController(config);
}

describe('ProvidersController', () => {
  it('reports which providers are set up and whether sign-up is open', () => {
    const controller = build({ GOOGLE_CLIENT_ID: 'g', MICROSOFT_CLIENT_ID: '', OPEN_SIGNUP: true });
    expect(controller.providers()).toEqual({ google: true, microsoft: false, openSignup: true });
  });

  it('reports sign-up as closed when the switch is off', () => {
    expect(build({ OPEN_SIGNUP: false }).providers().openSignup).toBe(false);
  });
});
