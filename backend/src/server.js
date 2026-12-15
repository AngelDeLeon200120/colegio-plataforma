import cluster from 'node:cluster';
import { env } from './config/env.js';

if (cluster.isPrimary && env.API_WORKERS > 1) {
  const { startPrimary } = await import('./cluster/primary.js');
  startPrimary(env.API_WORKERS);
} else {
  await import('./worker.js');
}
