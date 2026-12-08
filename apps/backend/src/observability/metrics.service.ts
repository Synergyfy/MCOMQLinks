import { Injectable } from '@nestjs/common';

type Labels = Record<string, string | number | boolean | null | undefined>;

const DURATION_BUCKETS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];

function labelString(labels: Labels): string {
  const parts = Object.keys(labels)
    .sort()
    .filter((key) => labels[key] !== undefined && labels[key] !== null)
    .map((key) => `${key}="${String(labels[key]).replace(/"/g, '\\"')}"`);
  return parts.join(',');
}

function seriesKey(name: string, labels: Labels): string {
  return `${name}|${labelString(labels)}`;
}

/**
 * Dependency-free in-memory metrics registry. Suitable for a single instance
 * and for scraping by Prometheus or a hosted collector. For multi-instance
 * deployments, scrape each instance or move the registry to a shared sink.
 */
@Injectable()
export class MetricsService {
  private readonly counters = new Map<
    string,
    { name: string; labels: string; value: number }
  >();
  private readonly durations = new Map<
    string,
    {
      name: string;
      labels: string;
      buckets: number[];
      count: number;
      sum: number;
    }
  >();

  inc(name: string, labels: Labels = {}, value = 1): void {
    const key = seriesKey(name, labels);
    const existing = this.counters.get(key);
    if (existing) {
      existing.value += value;
      return;
    }
    this.counters.set(key, {
      name,
      labels: labelString(labels),
      value,
    });
  }

  observe(name: string, labels: Labels, value: number): void {
    const key = seriesKey(name, labels);
    let entry = this.durations.get(key);
    if (!entry) {
      entry = {
        name,
        labels: labelString(labels),
        buckets: DURATION_BUCKETS.map(() => 0),
        count: 0,
        sum: 0,
      };
      this.durations.set(key, entry);
    }
    entry.count += 1;
    entry.sum += value;
    DURATION_BUCKETS.forEach((bucket, index) => {
      if (value <= bucket) entry!.buckets[index] += 1;
    });
  }

  snapshot() {
    return {
      counters: Object.fromEntries(
        Array.from(this.counters.values()).map((entry) => [
          `${entry.name}{${entry.labels}}`,
          entry.value,
        ]),
      ),
      durations: Object.fromEntries(
        Array.from(this.durations.values()).map((entry) => [
          `${entry.name}{${entry.labels}}`,
          { count: entry.count, sum: entry.sum },
        ]),
      ),
    };
  }

  render(): string {
    const lines: string[] = [];
    lines.push('# HELP mcomlinks_info Static information about this process');
    lines.push('# TYPE mcomlinks_info gauge');
    lines.push(
      `mcomlinks_info{version="${process.env.APP_VERSION || '1.0.0'}",environment="${process.env.NODE_ENV || 'development'}"} 1`,
    );
    lines.push('# HELP mcomlinks_process_uptime_seconds Process uptime');
    lines.push('# TYPE mcomlinks_process_uptime_seconds gauge');
    lines.push(
      `mcomlinks_process_uptime_seconds ${Math.round(process.uptime())}`,
    );

    const memory = process.memoryUsage();
    lines.push('# HELP mcomlinks_process_memory_bytes Process memory usage');
    lines.push('# TYPE mcomlinks_process_memory_bytes gauge');
    for (const [kind, value] of Object.entries(memory)) {
      lines.push(`mcomlinks_process_memory_bytes{kind="${kind}"} ${value}`);
    }

    const countersByName = new Map<string, typeof this.counters>();
    for (const [key, entry] of this.counters.entries()) {
      const list = countersByName.get(entry.name) ?? new Map();
      list.set(key, entry);
      countersByName.set(entry.name, list as typeof this.counters);
    }
    for (const [name, entries] of countersByName.entries()) {
      lines.push(`# TYPE ${name} counter`);
      for (const entry of entries.values()) {
        lines.push(
          `${entry.name}${entry.labels ? `{${entry.labels}}` : ''} ${entry.value}`,
        );
      }
    }

    const durationsByName = new Map<string, typeof this.durations>();
    for (const [key, entry] of this.durations.entries()) {
      const list = durationsByName.get(entry.name) ?? new Map();
      list.set(key, entry);
      durationsByName.set(entry.name, list as typeof this.durations);
    }
    for (const [name, entries] of durationsByName.entries()) {
      lines.push(`# HELP ${name} Duration in milliseconds`);
      lines.push(`# TYPE ${name} histogram`);
      for (const entry of entries.values()) {
        const labelPrefix = entry.labels ? `${entry.labels},` : '';
        DURATION_BUCKETS.forEach((bucket, index) => {
          lines.push(
            `${name}_bucket{${labelPrefix}le="${bucket}"} ${entry.buckets[index]}`,
          );
        });
        lines.push(
          `${name}_bucket{${labelPrefix}le="+Inf"} ${entry.count}`,
        );
        lines.push(
          `${name}_sum${entry.labels ? `{${entry.labels}}` : ''} ${entry.sum}`,
        );
        lines.push(
          `${name}_count${entry.labels ? `{${entry.labels}}` : ''} ${entry.count}`,
        );
      }
    }

    return `${lines.join('\n')}\n`;
  }
}
