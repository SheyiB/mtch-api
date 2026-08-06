import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private commandClient: Redis;
  private subscriberClient: Redis;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const redisUrl = this.configService.get<string>('REDIS_URL') || 'redis://localhost:6379';

    this.commandClient = new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      lazyConnect: false,
    });

    this.subscriberClient = new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      lazyConnect: false,
    });

    this.commandClient.on('error', (err) => {
      this.logger.error(`Redis Command Client Error: ${err.message}`);
    });

    this.subscriberClient.on('error', (err) => {
      this.logger.error(`Redis Subscriber Client Error: ${err.message}`);
    });
  }

  onModuleDestroy() {
    this.commandClient?.disconnect();
    this.subscriberClient?.disconnect();
  }

  getClient(): Redis {
    return this.commandClient;
  }

  getSubscriber(): Redis {
    return this.subscriberClient;
  }
}
