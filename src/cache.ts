import NodeCache from 'node-cache';
import { CacheOptions } from './types.js';

export class CacheManager {
  private cache: NodeCache;

  constructor(options: CacheOptions = {}) {
    this.cache = new NodeCache({
      stdTTL: options.ttl || 300, // Default 5 minutes
      checkperiod: options.checkperiod || 120, // Check every 2 minutes
      useClones: options.useClones !== false, // Default true
      deleteOnExpire: true,
      maxKeys: 1000, // Limit cache size
    });

    // Setup event listeners
    this.cache.on('expired', (key, value) => {
      console.debug(`Cache key expired: ${key}`);
    });

    this.cache.on('del', (key, value) => {
      console.debug(`Cache key deleted: ${key}`);
    });
  }

  /**
   * Get a value from cache
   */
  get<T>(key: string): T | undefined {
    try {
      return this.cache.get<T>(key);
    } catch (error) {
      console.error(`Cache get error for key ${key}:`, error);
      return undefined;
    }
  }

  /**
   * Set a value in cache
   */
  set<T>(key: string, value: T, ttl?: number): boolean {
    try {
      if (ttl !== undefined) {
        return this.cache.set(key, value, ttl);
      } else {
        return this.cache.set(key, value);
      }
    } catch (error) {
      console.error(`Cache set error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete a key from cache
   */
  del(key: string): number {
    try {
      return this.cache.del(key);
    } catch (error) {
      console.error(`Cache delete error for key ${key}:`, error);
      return 0;
    }
  }

  /**
   * Check if a key exists in cache
   */
  has(key: string): boolean {
    try {
      return this.cache.has(key);
    } catch (error) {
      console.error(`Cache has error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Get multiple values from cache
   */
  mget<T>(keys: string[]): { [key: string]: T } {
    try {
      return this.cache.mget(keys);
    } catch (error) {
      console.error(`Cache mget error for keys ${keys.join(', ')}:`, error);
      return {};
    }
  }

  /**
   * Set multiple values in cache
   */
  mset<T>(keyValuePairs: Array<{ key: string; val: T; ttl?: number }>): boolean {
    try {
      return this.cache.mset(keyValuePairs);
    } catch (error) {
      console.error('Cache mset error:', error);
      return false;
    }
  }

  /**
   * Get all keys from cache
   */
  keys(): string[] {
    try {
      return this.cache.keys();
    } catch (error) {
      console.error('Cache keys error:', error);
      return [];
    }
  }

  /**
   * Get cache statistics
   */
  getStats() {
    try {
      return this.cache.getStats();
    } catch (error) {
      console.error('Cache stats error:', error);
      return {
        keys: 0,
        hits: 0,
        misses: 0,
        ksize: 0,
        vsize: 0
      };
    }
  }

  /**
   * Flush all cache entries
   */
  flushAll(): void {
    try {
      this.cache.flushAll();
    } catch (error) {
      console.error('Cache flush error:', error);
    }
  }

  /**
   * Get TTL for a key
   */
  getTtl(key: string): number | undefined {
    try {
      return this.cache.getTtl(key);
    } catch (error) {
      console.error(`Cache getTtl error for key ${key}:`, error);
      return undefined;
    }
  }

  /**
   * Set TTL for an existing key
   */
  ttl(key: string, ttl: number): boolean {
    try {
      return this.cache.ttl(key, ttl);
    } catch (error) {
      console.error(`Cache ttl error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Get or set pattern - if key exists, return it, otherwise compute and cache
   */
  async getOrSet<T>(
    key: string, 
    computeFn: () => Promise<T>, 
    ttl?: number
  ): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== undefined) {
      return cached;
    }

    try {
      const computed = await computeFn();
      this.set(key, computed, ttl);
      return computed;
    } catch (error) {
      console.error(`Cache getOrSet compute error for key ${key}:`, error);
      throw error;
    }
  }

  /**
   * Increment a numeric value in cache
   */
  increment(key: string, amount: number = 1): number | undefined {
    try {
      const current = this.get<number>(key) || 0;
      const newValue = current + amount;
      this.set(key, newValue);
      return newValue;
    } catch (error) {
      console.error(`Cache increment error for key ${key}:`, error);
      return undefined;
    }
  }

  /**
   * Decrement a numeric value in cache
   */
  decrement(key: string, amount: number = 1): number | undefined {
    return this.increment(key, -amount);
  }

  /**
   * Add to a set in cache
   */
  addToSet<T>(key: string, value: T, ttl?: number): boolean {
    try {
      const currentSet = this.get<Set<T>>(key) || new Set<T>();
      currentSet.add(value);
      return this.set(key, currentSet, ttl);
    } catch (error) {
      console.error(`Cache addToSet error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Remove from a set in cache
   */
  removeFromSet<T>(key: string, value: T): boolean {
    try {
      const currentSet = this.get<Set<T>>(key);
      if (!currentSet) {
        return false;
      }
      currentSet.delete(value);
      return this.set(key, currentSet);
    } catch (error) {
      console.error(`Cache removeFromSet error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Check if value exists in a set
   */
  isInSet<T>(key: string, value: T): boolean {
    try {
      const currentSet = this.get<Set<T>>(key);
      return currentSet ? currentSet.has(value) : false;
    } catch (error) {
      console.error(`Cache isInSet error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Clean up expired entries manually
   */
  cleanup(): void {
    try {
      // NodeCache handles this automatically, but we can force it
      const keys = this.keys();
      keys.forEach(key => {
        const ttl = this.getTtl(key);
        if (ttl !== undefined && ttl < Date.now()) {
          this.del(key);
        }
      });
    } catch (error) {
      console.error('Cache cleanup error:', error);
    }
  }

  /**
   * Get cache size in bytes (approximate)
   */
  getSize(): number {
    try {
      const stats = this.getStats();
      return stats.vsize || 0;
    } catch (error) {
      console.error('Cache getSize error:', error);
      return 0;
    }
  }

  /**
   * Close cache and clean up resources
   */
  close(): void {
    try {
      this.cache.close();
    } catch (error) {
      console.error('Cache close error:', error);
    }
  }
}
