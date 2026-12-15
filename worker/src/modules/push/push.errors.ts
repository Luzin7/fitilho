import { AppError } from '@shared/errors/domain-error';

export class PushNotConfiguredError extends AppError { constructor() { super('Notificações ainda não configuradas.', 503, 'push_pushnotconfigured'); } }
export class InvalidPushEndpointError extends AppError { constructor() { super('Endpoint inválido.', 400, 'push_invalidpushendpoint'); } }
export class PushSubscriptionMissingError extends AppError { constructor() { super('Nenhuma inscrição encontrada.', 404, 'push_pushsubscriptionmissing'); } }
export class PushTestFailedError extends AppError { constructor() { super('Não foi possível enviar a notificação de teste.', 502, 'push_pushtestfailed'); } }
export class InvalidPushSubscriptionError extends AppError { constructor() { super('Inscrição de notificação inválida.', 400, 'push_invalidpushsubscription'); } }
export class InvalidPushPreferencesError extends AppError { constructor() { super('Preferências inválidas.', 400, 'push_invalidpushpreferences'); } }
export class ExpiredPushSubscriptionError extends AppError { constructor(readonly removed: number) { super('Inscrição expirada e removida.', 410, 'push_expired'); } }
