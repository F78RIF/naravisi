// NaraVisi · backend/src/container.js
// Fungsi   : Merangkai semua service; dependensi luar bisa diganti saat pengujian.
// Kebutuhan: semua RF
// Terkait  : services/*.js, test/support/testApp.js

import { createDbDescriptionCache, createDescriptionCache } from './lib/descriptionCache.js';
import { systemClock } from './lib/time.js';
import { createAccountService } from './services/accountService.js';
import { createAdminService } from './services/adminService.js';
import { createDescriptionService } from './services/descriptionService.js';
import { createHistoryService } from './services/historyService.js';
import { createMidtransClient } from './services/midtransClient.js';
import { createPaymentService } from './services/paymentService.js';
import { createQuotaService } from './services/quotaService.js';
import { createReportService } from './services/reportService.js';
import { createSettingsService } from './services/settingsService.js';
import { createSubscriptionService } from './services/subscriptionService.js';

/** Merangkai semua service. Dependensi luar (db, AI, Midtrans, jam) dapat diganti saat pengujian. */
export function createServices({ db, config, aiClient, clock = systemClock(), midtrans }) {
  const mt = midtrans ?? createMidtransClient(config.midtrans);
  const subscriptions = createSubscriptionService({ db, config, clock });
  const quota = createQuotaService({ db, config, subscriptions });
  const history = createHistoryService({ db, config, clock });
  const accounts = createAccountService({ db, config, clock, subscriptions, quota });
  const settings = createSettingsService({ db });
  const reports = createReportService({ db, clock, history });
  const payments = createPaymentService({ db, config, clock, subscriptions, midtrans: mt });
  const admin = createAdminService({ db, config, clock, accounts, subscriptions });
  const descriptions = createDescriptionService({
    aiClient,
    maxImageBytes: config.maxImageBytes,
    quota,
    history,
    subscriptions,
    // Bawaan 'db': cache dibagi semua instance serverless; 'memori' hanya untuk satu proses.
    cache: (config.descriptionCacheStore === 'memori' ? createDescriptionCache : createDbDescriptionCache)({
      db,
      maxEntries: config.descriptionCacheSize ?? 0,
      ttlMs: (config.descriptionCacheTtlMinutes ?? 1440) * 60000,
    }),
  });

  return { db, config, aiClient, subscriptions, quota, history, accounts, settings, reports, payments, admin, descriptions };
}
