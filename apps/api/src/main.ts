import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { json, urlencoded, raw, type Request } from 'express';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { configureTrustProxy } from '@exam-platform/shared';
import { AppModule } from './app.module';
import { InternalAppModule } from './internal-app.module';
import { devAttestationOn } from './time/device-key';
import { assertProductionSecrets, resolveInternalBindHost } from './bootstrap-config';
import { mountSmsCallbackBody } from './sms-channel/sms-channel.controller';
import { mountInboundMailBody } from './service-desk/channels.controller';
import { mountInboundMsgBody } from './service-desk/esm3.controller';
import { corsOptionsFor } from './cors-options';
import { ChatIoAdapter } from './service-desk/chat-io.adapter';

// Express's default 100kb JSON body limit rejects the public job-application endpoint's
// résumé upload before it reaches the handler -- POST /public/jobs/:applyToken/apply carries
// the résumé as base64 in the JSON body. 7mb covers a 5MB PDF base64-encoded (~6.7MB) plus
// JSON overhead.
const JSON_BODY_LIMIT = '7mb';

async function bootstrap() {
  // Security review F9: never run in production on the example secrets.
  assertProductionSecrets();
  devAttestationOn(); // answer 3347 (4): refuses to start with PHONE_DEV_ATTESTATION=on in production
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  configureTrustProxy(app);
  // The Stripe webhook must verify an HMAC over the EXACT raw request bytes, so it needs the raw
  // Buffer, not parsed JSON. Mount express.raw on just that path BEFORE the global json() below
  // (json() skips a body express.raw already consumed). Path includes the global 'api/v1' prefix.
  app.use('/api/v1/billing/stripe/webhook', raw({ type: 'application/json' }));
  // SMS gateway callbacks are HMAC-verified over their raw bytes too.
  mountSmsCallbackBody(app);
  // Service Desk inbound mail: raw MIME, HMAC-verified over its exact bytes (M14 §9.1).
  mountInboundMailBody(app);
  mountInboundMsgBody(app);
  app.use(json({ limit: JSON_BODY_LIMIT }));
  app.use(urlencoded({ extended: true, limit: JSON_BODY_LIMIT }));
  app.use(cookieParser());
  // The web app at WEB_ORIGIN and (YX_BASE_DOMAIN set) each company's https://<slug>.<base>; the marketing site
  // (SITE_ORIGIN) only for POST /leads without cookies. Rules in cors-options.ts.
  app.enableCors((req: Request, cb: (err: Error | null, options: CorsOptions) => void) => cb(null, corsOptionsFor(req.originalUrl, req.headers.origin)));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
  app.setGlobalPrefix('api/v1');
  // SD-2.18: live chat sockets shared across API servers through Redis (D1).
  app.useWebSocketAdapter(new ChatIoAdapter(app));
  app.enableShutdownHooks();
  await app.listen(process.env.API_PORT ?? 3001);

  const internalApp = await NestFactory.create(InternalAppModule);
  internalApp.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
  internalApp.setGlobalPrefix('api/v1');
  await internalApp.listen(process.env.API_INTERNAL_PORT ?? 3505, resolveInternalBindHost());
}
bootstrap();
