import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

type Bucket = { count: number; resetAt: number };

/** Simple in-process rate limiter (per instance). Prefer Redis later for multi-replica. */
@Injectable()
export class RateLimitService {
  private buckets = new Map<string, Bucket>();

  /**
   * @param key unique key (ip + route + identifier)
   * @param limit max hits
   * @param windowMs window length
   */
  consume(key: string, limit: number, windowMs: number) {
    const now = Date.now();
    const cur = this.buckets.get(key);
    if (!cur || cur.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return;
    }
    if (cur.count >= limit) {
      const retrySec = Math.max(1, Math.ceil((cur.resetAt - now) / 1000));
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: 'Too many attempts. Try again later.', retryAfter: retrySec },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    cur.count += 1;
  }
}
