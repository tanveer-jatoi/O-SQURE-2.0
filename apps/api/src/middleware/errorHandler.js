const env = require('../config/env');

function notFoundHandler(_req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Route not found',
    },
  });
}

function normalizeError(err) {
  if (err.statusCode && err.code) {
    return {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details || null,
    };
  }

  if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return {
      statusCode: 400,
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body',
      details: null,
    };
  }

  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      path: e.path,
      message: e.message,
    }));
    return {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Database validation failed',
      details,
    };
  }

  if (err.name === 'CastError') {
    return {
      statusCode: 400,
      code: 'INVALID_ID',
      message: `Invalid value for ${err.path || 'identifier'}`,
      details: null,
    };
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    return {
      statusCode: 409,
      code: 'DUPLICATE_KEY',
      message: fields.length
        ? `Duplicate value for ${fields.join(', ')}`
        : 'Duplicate key conflict',
      details: fields.length ? fields : null,
    };
  }

  if (err.message === 'Not allowed by CORS') {
    return {
      statusCode: 403,
      code: 'CORS_FORBIDDEN',
      message: 'Origin not allowed by CORS',
      details: null,
    };
  }

  return {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: env.nodeEnv === 'production' ? 'Internal server error' : err.message || 'Internal server error',
    details: null,
  };
}

function errorHandler(err, _req, res, _next) {
  const normalized = normalizeError(err);

  if (normalized.statusCode >= 500 && env.nodeEnv !== 'test') {
    console.error('[API_ERROR]', err);
  }

  res.status(normalized.statusCode).json({
    error: {
      code: normalized.code,
      message: normalized.message,
      ...(normalized.details ? { details: normalized.details } : {}),
    },
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
  normalizeError,
};
