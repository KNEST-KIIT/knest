import { logInfo } from '@/server/log'

const SHUTDOWN_HOOK = Symbol.for('knest.shutdownHook')

export function registerShutdownHooks(): void {
  const g = globalThis as Record<symbol, unknown>
  if (g[SHUTDOWN_HOOK]) return
  g[SHUTDOWN_HOOK] = true

  const shutdown = async (signal: string) => {
    logInfo('server_shutdown_start', { signal })
    const [{ stopMalwareScanWorker }, { stopOutboxWorker }, { stopCleanupWorker }, { stopReconcileWorker }, { pool }] = await Promise.all([
      import('@/server/security/scan-worker'),
      import('@/server/email/outbox'),
      import('@/server/maintenance/cleanup'),
      import('@/server/storage/reconcile-worker'),
      import('@/db/client'),
    ])
    stopMalwareScanWorker()
    stopOutboxWorker()
    stopCleanupWorker()
    stopReconcileWorker()
    await Promise.race([
      pool.end().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 5_000)),
    ])
    process.exit(0)
  }

  process.once('SIGTERM', () => void shutdown('SIGTERM'))
  process.once('SIGINT', () => void shutdown('SIGINT'))
}
