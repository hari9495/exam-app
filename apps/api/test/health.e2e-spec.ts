import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('boots the app module', () => {
    expect(app).toBeDefined();
  });

  // D-009: the old /uploads static mount is gone (files live in blob storage, served by signed links).
  it('serves no files from the old uploads folder, even one that exists', async () => {
    const dir = join(__dirname, '..', 'uploads');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'd009-probe.txt'), 'probe');
    try {
      await request(app.getHttpServer()).get('/uploads/d009-probe.txt').expect(404);
    } finally {
      rmSync(join(dir, 'd009-probe.txt'), { force: true });
    }
  });

  it('still answers its normal routes', async () => {
    await request(app.getHttpServer()).get('/api/v1/health').expect((r) => expect(r.status).not.toBe(404));
  });
});
