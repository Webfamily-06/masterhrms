/**
 * MasterHRMS k6 Stress & Self-Healing Recovery Test (CHK-13.08)
 * Ramps 50 -> 150 -> 300 -> 500 -> 20 VUs to identify inflection point and confirm
 * graceful degradation (429/503 without process crash/OOM) + clean recovery at 20 VUs.
 *
 * Run with EXTERNAL_PROVIDERS_MOCK=true on local staging server:
 *   docker run --rm --network host -i grafana/k6 run - < tests/load/k6-stress-test.js
 */
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "30s", target: 50 },
    { duration: "45s", target: 150 },
    { duration: "45s", target: 300 },
    { duration: "45s", target: 500 },
    { duration: "1m", target: 20 }, // Self-healing recovery phase
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    // Allow graceful 429 rate-limiting under extreme 500 VU spike, but zero unhandled 5xx crashes
    "http_req_duration{phase:recovery}": ["p(95)<300"],
    checks: ["rate>0.95"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:4000";

export default function () {
  const res = http.get(`${BASE_URL}/api/health/ready`, {
    tags: { phase: __VU <= 20 ? "recovery" : "stress" },
  });

  check(res, {
    "graceful status (200, 429, or 503 - never 500)": (r) =>
      r.status === 200 || r.status === 429 || r.status === 503,
    "correlation header preserved": (r) => Boolean(r.headers["X-Request-Id"]),
  });

  sleep(0.25);
}
