import { AppError } from '@shared/errors/domain-error';

export class BillingDisabledError extends AppError { constructor() { super('Pagamento indisponível.', 503, 'billing_disabled'); } }
export class CheckoutUnavailableError extends AppError { constructor() { super('Pagamento indisponível.', 501, 'billing_checkout_unavailable'); } }
export class InvalidWebhookSignatureError extends AppError { constructor() { super('Assinatura inválida.', 401, 'billing_invalidwebhooksignature'); } }
export class InvalidWebhookEventError extends AppError { constructor() { super('Evento inválido.', 400, 'billing_invalidwebhookevent'); } }
