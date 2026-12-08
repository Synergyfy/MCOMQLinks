#!/usr/bin/env node
/**
 * Lightweight load/smoke test for the public surfaces.
 *
 * Usage:
 *   BASE_URL=http://localhost:6007 DURATION=10 CONCURRENCY=20 \
 *     node scripts/load-test.mjs
 *
 * Optional:
 *   TARGETS=/h/peckham-high-street,/public/q/CODE/resolve
 *   TRACKING_TARGET=/public/tracking/events
 *   MAX_ERROR_RATE=0.01
 *
 * This is a baseline tool, not a replacement for a full load test in staging.
 * It reports p50/p95/p99 latency and request/error counts.
 */

const baseUrl = (process.env.BASE_URL || 'http://localhost:6007').replace(
  /\/+$/,
  '',
);
const durationSeconds = Number(process.env.DURATION || 10);
const concurrency = Number(process.env.CONCURRENCY || 20);
const maxErrorRate = Number(process.env.MAX_ERROR_RATE || 0.01);
const targets = (process.env.TARGETS || '/h/peckham-high-street')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean)
  .map((path) => (path.startsWith('http') ? path : `${baseUrl}${path}`));

const trackingTarget = process.env.TRACKING_TARGET;

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

async function oneRequest(index) {
  const url = targets[index % targets.length];
  const started = performance.now();
  let status = 0;
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': 'mcomlinks-load-test' },
    });
    status = response.status;
    await response.arrayBuffer();
  } catch {
    status = 0;
  }
  return { status, durationMs: performance.now() - started, url };
}

async function main() {
  const latencies = [];
  let errors = 0;
  let completed = 0;
  const deadline = Date.now() + durationSeconds * 1000;

  async function worker(workerIndex) {
    let index = workerIndex;
    while (Date.now() < deadline) {
      const result = await oneRequest(index++);
      completed += 1;
      latencies.push(result.durationMs);
      if (result.status < 200 || result.status >= 400) {
        errors += 1;
        if (errors <= 5) {
          console.error(`error ${result.status} ${result.url}`);
        }
      }
    }
  }

  const started = Date.now();
  await Promise.all(
    Array.from({ length: concurrency }, (_, index) => worker(index)),
  );
  const elapsed = (Date.now() - started) / 1000;

  if (trackingTarget) {
    const url = trackingTarget.startsWith('http')
      ? trackingTarget
      : `${baseUrl}${trackingTarget}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'mcomlinks-load-test',
      },
      body: JSON.stringify({
        eventType: 'OFFER_VIEW',
        sessionId: `load-${Date.now()}`,
        eventKey: `load-${Date.now()}`,
      }),
    });
    console.log(`tracking ingest status=${response.status}`);
  }

  latencies.sort((a, b) => a - b);
  const errorRate = completed ? errors / completed : 1;
  const summary = {
    baseUrl,
    durationSeconds: Number(elapsed.toFixed(2)),
    concurrency,
    requests: completed,
    errors,
    errorRate: Number(errorRate.toFixed(4)),
    requestsPerSecond: Number((completed / elapsed).toFixed(2)),
    latencyMs: {
      min: Math.round(latencies[0] ?? 0),
      p50: Math.round(percentile(latencies, 50)),
      p95: Math.round(percentile(latencies, 95)),
      p99: Math.round(percentile(latencies, 99)),
      max: Math.round(latencies[latencies.length - 1] ?? 0),
    },
  };
  console.log(JSON.stringify(summary, null, 2));

  if (errorRate > maxErrorRate) {
    console.error(
      `Error rate ${errorRate} exceeds MAX_ERROR_RATE ${maxErrorRate}`,
    );
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
