// The On this computer stand-in for the data SDK's telemetry module (docs/specs/local-route.md, section 16). The
// local build aliases it in for the LOCKED src/lib/connector-policy-monitor.ts: there is no host metric stream on
// this route, so initializeLogger does nothing and the connector policy banner never rises.

export interface NetworkRequestMetric {
  type: "networkRequest";
  data: { url: string; method: string; statusCode: number; duration: number; responseSize?: number };
}
export interface OtherMetric {
  type: "sessionLoadSummary" | "dataRequestsSummary";
  data: Record<string, unknown>;
}
export type Metric = NetworkRequestMetric | OtherMetric;

export interface ILogger {
  logMetric?(value: Metric): void;
}

export function initializeLogger(logger: ILogger): void {
  void logger;
}
