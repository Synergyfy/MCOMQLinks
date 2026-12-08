import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  it('renders counters, histograms and process metrics', () => {
    const metrics = new MetricsService();
    metrics.inc('http_requests_total', {
      method: 'GET',
      route: 'GET /health',
      status: 200,
    });
    metrics.inc('http_requests_total', {
      method: 'GET',
      route: 'GET /health',
      status: 200,
    });
    metrics.observe(
      'http_request_duration_ms',
      { method: 'GET', route: 'GET /health' },
      12,
    );

    const output = metrics.render();
    expect(output).toContain('mcomlinks_info');
    expect(output).toContain('mcomlinks_process_uptime_seconds');
    expect(output).toContain(
      'http_requests_total{method="GET",route="GET /health",status="200"} 2',
    );
    expect(output).toContain(
      'http_request_duration_ms_bucket{method="GET",route="GET /health",le="25"} 1',
    );
    expect(output).toContain(
      'http_request_duration_ms_count{method="GET",route="GET /health"} 1',
    );
  });
});
