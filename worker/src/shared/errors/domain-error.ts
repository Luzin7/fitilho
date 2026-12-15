export class AppError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) { super(message); }
}

export class PayloadTooLargeError extends AppError {
  constructor() { super('Corpo da requisição muito grande.', 413, 'payload_too_large'); }
}

export class AuthenticationError extends AppError {
  constructor() { super('Autenticação indisponível.', 503, 'authentication_unavailable'); }
}

export class RateLimitUnavailableError extends AppError {
  constructor() { super('Serviço indisponível.', 503, 'rate_limit_unavailable'); }
}

export { AppError as DomainError };
