import cluster from 'node:cluster';
import { setupPrimary } from '@socket.io/cluster-adapter';
import { env } from '../config/env.js';
import { logger } from '../core/utils/logger.js';

export function startPrimary(count) {
  setupPrimary();
  let shuttingDown = false;

  const fork = (index) => {
    const worker = cluster.fork({ JOBS_ENABLED: index === 0 && env.JOBS_ENABLED ? 'true' : 'false' });
    worker.on('exit', (code, signal) => {
      if (shuttingDown) return;
      logger.error({ index, code, signal }, 'Proceso de la API terminado, se reinicia');
      setTimeout(() => fork(index), 1000);
    });
  };

  for (let index = 0; index < count; index += 1) fork(index);
  logger.info({ workers: count }, 'API en modo clúster');

  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    setTimeout(() => process.exit(1), 12_000).unref();
    for (const worker of Object.values(cluster.workers)) worker.process.kill('SIGTERM');
    const check = setInterval(() => {
      if (Object.keys(cluster.workers).length === 0) {
        clearInterval(check);
        logger.info({ signal }, 'Clúster detenido');
        process.exit(0);
      }
    }, 100);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
