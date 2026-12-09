'use strict';

class AppError extends Error {
  constructor(code, message, status = 500, details) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

class ProviderError extends Error {
  constructor(code, message, opts = {}) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
    this.status = opts.status || 0;
    this.retryable = !!opts.retryable;
    this.provider = opts.provider;
    this.keyIndex = opts.keyIndex;
    this.body = opts.body;
  }
}

class NoProviderError extends AppError {
  constructor(message, attempts) {
    super('NO_PROVIDER', message || 'No AI provider could answer the request.', 503, { attempts: attempts || [] });
    this.name = 'NoProviderError';
  }
}

class ValidationError extends AppError {
  constructor(message, details) {
    super('VALIDATION', message, 400, details);
    this.name = 'ValidationError';
  }
}

class RateLimitError extends AppError {
  constructor(message) {
    super('RATE_LIMIT', message || 'Too many requests. Try again shortly.', 429);
    this.name = 'RateLimitError';
  }
}

class AuthError extends AppError {
  constructor(message) {
    super('UNAUTHORIZED', message || 'Missing or invalid API token.', 401);
    this.name = 'AuthError';
  }
}

module.exports = { AppError, ProviderError, NoProviderError, ValidationError, RateLimitError, AuthError };
