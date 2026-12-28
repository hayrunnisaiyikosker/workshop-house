import { randomUUID } from 'node:crypto';

/**
 * A provider only starts a checkout and reports its outcome. Card data is entered on
 * the provider's own page and never reaches this application.
 */
export interface PaymentProvider {
  name: string;
  /** Returns our reference and the page the learner is sent to. */
  start(): { reference: string; redirectUrl: string };
}

const sandbox: PaymentProvider = {
  name: 'sandbox',
  start() {
    const reference = `sandbox_${randomUUID()}`;
    return { reference, redirectUrl: `/payments/sandbox/${reference}` };
  },
};

/**
 * PAYMENT_MODE=sandbox shows a clearly labelled test checkout. Anything else means
 * no online provider is configured and a coordinator confirms payments by hand.
 * A real provider (for example iyzico) is added here, with signature-checked callbacks.
 */
export function getPaymentProvider(): PaymentProvider | null {
  if (process.env['PAYMENT_MODE'] !== 'sandbox') return null;
  // In production it also needs an explicit opt-in, since it confirms bookings without money
  if (process.env['NODE_ENV'] === 'production' && process.env['ALLOW_SANDBOX_IN_PRODUCTION'] !== 'true') {
    return null;
  }
  return sandbox;
}
