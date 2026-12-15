import { AppError } from '@shared/errors/domain-error';

export class PushNotConfiguredError extends AppError { constructor() { super('Notificações ainda não configuradas.', 503, 'push_pushnotconfigured'); } }
export class InvalidPushEndpointError extends AppError { constructor() { super('Endpoint inválido.', 400, 'push_invalidpushendpoint'); } }
export class InvalidPushSubscriptionError extends AppError { constructor() { super('Inscrição de notificação inválida.', 400, 'push_invalidpushsubscription'); } }
export class InvalidPushPreferencesError extends AppError { constructor() { super('Preferências inválidas.', 400, 'push_invalidpushpreferences'); } }
