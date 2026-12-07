import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { AdminOperationsService } from '../src/admin/operations/admin-operations.service';

/**
 * Cron-safe reminder runner. An external scheduler can call:
 *   pnpm --filter backend db:operations-reminders
 * Dedupe keys make repeated runs safe.
 */
async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const operations = app.get(AdminOperationsService);
    const result = await operations.runReminders({
      id: 'system',
      role: 'ADMIN',
      name: 'Operations reminder job',
    });
    console.log(
      `Operations reminders: created=${result.created}, skipped=${result.skipped}, total=${result.total}`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error('Operations reminder job failed:', error);
  process.exitCode = 1;
});
