import { Injectable } from '@nestjs/common';
import type { RotatorDefinition } from './rotator.types';

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

/**
 * Small per-process cache for the expensive rotator joins (high street →
 * rotator → items → content → business/membership). Volatile state (pointer,
 * scarcity counters, item pause state) is read separately on every selection.
 *
 * The cache is explicitly invalidated by admin mutations. The TTL is a safety
 * net for mutations made outside this process (for example a direct database
 * change) and is intentionally short.
 *
 * If the platform later runs multiple API instances, replace this with a shared
 * cache (Redis) and publish invalidation events; the service interface is
 * deliberately small to make that swap contained.
 */
@Injectable()
export class RotatorCacheService {
  private readonly ttlMs = 5_000;
  private readonly entries = new Map<string, CacheEntry>();

  get<T = RotatorDefinition>(key: string): T | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set(key: string, value: unknown): void {
    this.entries.set(key, {
      expiresAt: Date.now() + this.ttlMs,
      value,
    });
  }

  invalidate(key: string): void {
    this.entries.delete(key);
  }

  invalidateAll(): void {
    this.entries.clear();
  }
}
