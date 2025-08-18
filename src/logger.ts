import { LogLevel } from './types.js';

export class Logger {
  private level: keyof LogLevel;
  private levels: LogLevel = {
    ERROR: 0,
    WARN: 1,
    INFO: 2,
    DEBUG: 3
  };

  constructor(level: keyof LogLevel = 'INFO') {
    this.level = level;
  }

  private shouldLog(messageLevel: keyof LogLevel): boolean {
    return this.levels[messageLevel] <= this.levels[this.level];
  }

  private formatMessage(level: string, message: string, meta?: any): string {
    const timestamp = new Date().toISOString();
    const prefix = `[${timestamp}] [${level}]`;
    
    if (meta) {
      return `${prefix} ${message} ${JSON.stringify(meta)}`;
    }
    
    return `${prefix} ${message}`;
  }

  private log(level: keyof LogLevel, message: string, meta?: any): void {
    if (!this.shouldLog(level)) {
      return;
    }

    const formattedMessage = this.formatMessage(level, message, meta);

    // Use stderr for all logging to avoid interfering with JSON-RPC on stdout
    switch (level) {
      case 'ERROR':
        console.error(formattedMessage);
        break;
      case 'WARN':
        console.warn(formattedMessage);
        break;
      case 'INFO':
        process.stderr.write(formattedMessage + '\n');
        break;
      case 'DEBUG':
        process.stderr.write(formattedMessage + '\n');
        break;
      default:
        process.stderr.write(formattedMessage + '\n');
    }
  }

  error(message: string, meta?: any): void {
    this.log('ERROR', message, meta);
  }

  warn(message: string, meta?: any): void {
    this.log('WARN', message, meta);
  }

  info(message: string, meta?: any): void {
    this.log('INFO', message, meta);
  }

  debug(message: string, meta?: any): void {
    this.log('DEBUG', message, meta);
  }

  setLevel(level: keyof LogLevel): void {
    this.level = level;
  }

  getLevel(): keyof LogLevel {
    return this.level;
  }
}
