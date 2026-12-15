import { AppError } from '@shared/errors/domain-error';

export class NetworkIdentityUnavailableError extends AppError { constructor() { super('Identificação de rede indisponível.', 503, 'auth_networkidentityunavailable'); } }
export class GuestRateLimitError extends AppError { constructor() { super('Muitas tentativas.', 429, 'auth_guestratelimit'); } }
export class GuestRateUnavailableError extends AppError { constructor() { super('Serviço indisponível.', 503, 'auth_guestrateunavailable'); } }
export class InvalidDisplayNameError extends AppError { constructor() { super('Nome inválido.', 400, 'auth_invaliddisplayname'); } }
export class GoogleNotConfiguredError extends AppError { constructor() { super('Google OAuth ainda não configurado.', 501, 'auth_googlenotconfigured'); } }
export class InvalidOAuthOriginError extends AppError { constructor() { super('Origem de autenticação inválida.', 503, 'auth_invalidoauthorigin'); } }
export class InvalidOAuthStateError extends AppError { constructor() { super('Sessão de autenticação inválida.', 400, 'auth_invalidoauthstate'); } }
export class GoogleAuthenticationUnavailableError extends AppError { constructor() { super('Autenticação indisponível.', 503, 'auth_googleauthenticationunavailable'); } }
export class UnauthenticatedError extends AppError { constructor() { super('Não autenticado.', 401, 'auth_unauthenticated'); } }
export class ExpiredSessionError extends AppError { constructor() { super('Sessão expirada.', 401, 'auth_expired_session'); } }
export class UnauthorizedOriginError extends AppError { constructor() { super('Origem não autorizada.', 403, 'auth_origin'); } }
export class UnauthorizedMutationError extends AppError { constructor() { super('Requisição não autorizada.', 403, 'auth_csrf'); } }
export class ApiRateLimitError extends AppError { constructor() { super('Muitas tentativas.', 429, 'auth_api_rate_limit'); } }
export class ApiRateUnavailableError extends AppError { constructor() { super('Serviço indisponível.', 503, 'auth_api_rate_unavailable'); } }
