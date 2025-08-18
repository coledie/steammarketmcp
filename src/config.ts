import { config as dotenvConfig } from 'dotenv';
import { ServerConfig, LogLevel } from './types.js';

// Load environment variables
dotenvConfig();

export const config: ServerConfig = {
  steamApiKey: process.env.STEAM_API_KEY,
  port: parseInt(process.env.PORT || '3000', 10),
  logLevel: (process.env.LOG_LEVEL as keyof LogLevel) || 'INFO',
  cache: {
    ttl: parseInt(process.env.CACHE_TTL || '300', 10), // 5 minutes default
    checkperiod: parseInt(process.env.CACHE_CHECK_PERIOD || '120', 10), // 2 minutes default
    useClones: process.env.CACHE_USE_CLONES !== 'false',
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10), // 1 minute
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
  },
};

export function validateConfig(): void {
  const errors: string[] = [];

  if (config.port && (config.port < 1 || config.port > 65535)) {
    errors.push('PORT must be between 1 and 65535');
  }

  if (config.cache?.ttl && config.cache.ttl < 1) {
    errors.push('CACHE_TTL must be greater than 0');
  }

  if (config.cache?.checkperiod && config.cache.checkperiod < 1) {
    errors.push('CACHE_CHECK_PERIOD must be greater than 0');
  }

  if (config.rateLimit?.windowMs && config.rateLimit.windowMs < 1000) {
    errors.push('RATE_LIMIT_WINDOW_MS must be at least 1000 (1 second)');
  }

  if (config.rateLimit?.maxRequests && config.rateLimit.maxRequests < 1) {
    errors.push('RATE_LIMIT_MAX_REQUESTS must be greater than 0');
  }

  const validLogLevels: (keyof LogLevel)[] = ['ERROR', 'WARN', 'INFO', 'DEBUG'];
  if (config.logLevel && !validLogLevels.includes(config.logLevel)) {
    errors.push(`LOG_LEVEL must be one of: ${validLogLevels.join(', ')}`);
  }

  if (errors.length > 0) {
    throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
  }
}

export function getRequiredConfig<T>(key: keyof ServerConfig, defaultValue?: T): T {
  const value = config[key] as T;
  
  if (value === undefined && defaultValue === undefined) {
    throw new Error(`Required configuration missing: ${String(key)}`);
  }
  
  if (value !== undefined) {
    return value;
  }
  if (defaultValue !== undefined) {
    return defaultValue;
  }
  throw new Error(`Required configuration missing: ${String(key)}`);
}

export function printConfig(): void {
  console.log('Configuration:');
  console.log(`  Port: ${config.port}`);
  console.log(`  Log Level: ${config.logLevel}`);
  console.log(`  Steam API Key: ${config.steamApiKey ? '***set***' : 'not set'}`);
  console.log(`  Cache TTL: ${config.cache?.ttl}s`);
  console.log(`  Rate Limit: ${config.rateLimit?.maxRequests} requests per ${config.rateLimit?.windowMs}ms`);
}
