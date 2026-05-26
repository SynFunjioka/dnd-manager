import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';

const BLACKLIST_PREFIX = 'blacklist:access:';

@Injectable()
export class TokenBlacklistService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /**
   * Adds an access token's JTI (or token hash) to the blacklist.
   * TTL is set to the remaining lifetime of the token so Redis auto-expires the entry.
   */
  async blacklist(tokenId: string, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) return;
    await this.redis.set(`${BLACKLIST_PREFIX}${tokenId}`, '1', 'EX', ttlSeconds);
  }

  async isBlacklisted(tokenId: string): Promise<boolean> {
    const result = await this.redis.get(`${BLACKLIST_PREFIX}${tokenId}`);
    return result !== null;
  }
}
