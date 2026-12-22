/**
 * MasterHRMS k6 Steady-State Load Test (CHK-13.07)
 * Run locally via Docker:
 *   docker run --rm --network host -i grafana/k6 run - < tests/load/k6-load-test.js
 * Env overrides:
 *   BASE_URL=http://127.0.0.1:4000 AUTH_TOKEN=<jwt>
 */
import http from "k6/http";
import { check, sleep } from "k6";
import { Rate } from "k6/metrics";

const errorRate = new Rate("custom_errors");

export const options = {
  stages: [
    { duration: "30s", target: 20 },
    { duration: "1m", target: 35 },
    { duration: "30s", target: 50 },
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    custom_errors: ["rate<0.01"],
    "http_req_duration{endpoint:health}": ["p(95)<100", "p(99)<200"],
    "http_req_duration{endpoint:read}": ["p(95)<200", "p(99)<400"],
    "http_req_duration{endpoint:bootstrap}": ["p(95)<500", "p(99)<900"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:4000";
const AUTH_TOKEN = __ENV.AUTH_TOKEN || "";

export default function () {
  // 1. Health & readiness probe
  const healthRes = http.get(`${BASE_URL}/api/health/live`, { tags: { endpoint: "health" } });
  const okHealth = check(healthRes, {
    "health 200": (r) => r.status === 200,
    "x-request-id present": (r) => Boolean(r.headers["X-Request-Id"]),
  });
  errorRate.add(!okHealth);

  if (AUTH_TOKEN) {
    const authHeaders = {
      headers: {
        Authorization: `Bearer ${AUTH_TOKEN}`,
        "Content-Type": "application/json",
      },
    };

    const bootstrapRes = http.get(`${BASE_URL}/api/v1/workspace/bootstrap`, {
      ...authHeaders,
      tags: { endpoint: "bootstrap" },
    });
    errorRate.add(!check(bootstrapRes, { "bootstrap 200": (r) => r.status === 200 }));

    const empRes = http.get(`${BASE_URL}/api/v1/hr/employees?page=1&limit=25`, {
      ...authHeaders,
      tags: { endpoint: "read" },
    });
    errorRate.add(!check(empRes, { "employees 200": (r) => r.status === 200 }));

    const leaveRes = http.get(`${BASE_URL}/api/leave?page=1&limit=25`, {
      ...authHeaders,
      tags: { endpoint: "read" },
    });
    errorRate.add(!check(leaveRes, { "leave 200": (r) => r.status === 200 }));
  }

  sleep(0.5);
}
