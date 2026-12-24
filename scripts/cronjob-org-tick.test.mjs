import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CRON_JOB_TITLE,
  TICK_ENDPOINT_PATH,
  expectedJobConfiguration,
  loadConfiguration,
  reconcileCronJob,
} from './cronjob-org-tick.mjs';

const CONFIG = {
  apiKey: 'fake-cron-job-org-api-key',
  tickSecret: 'fake-cron-job-org-tick-secret-1234567890',
  apiOrigin: 'https://api.nutrilink.example',
};
const JOB_ID = 24680;
const NOW_MS = Date.UTC(2026, 11, 4, 12, 0, 0);
const NOW_SECONDS = Math.floor(NOW_MS / 1000);

function apiResponse(body, status = 200) {
  return new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function fakeFetch(responses) {
  const requests = [];
  const fetchImpl = async (url, init = {}) => {
    requests.push({
      url: new URL(url).toString(),
      method: init.method ?? 'GET',
      headers: init.headers,
      body: init.body === undefined ? undefined : JSON.parse(init.body),
    });
    const next = responses.shift();
    if (!next) throw new Error('No fake cron API response configured.');
    return apiResponse(next.body, next.status);
  };

  return { fetchImpl, requests };
}

function detailedJob(overrides = {}) {
  return {
    jobDetails: {
      ...expectedJobConfiguration(CONFIG),
      jobId: JOB_ID,
      ...overrides,
    },
  };
}

function existingJobList() {
  return {
    jobs: [{ jobId: JOB_ID, title: CRON_JOB_TITLE }],
    someFailed: false,
  };
}

function healthyHistory(date = NOW_SECONDS - 5 * 60) {
  return {
    history: [{ date, status: 1, httpStatus: 200 }],
    predictions: [NOW_SECONDS + 15 * 60],
  };
}

test('loadConfiguration requires distinct credentials and an HTTPS origin', () => {
  assert.throws(
    () => loadConfiguration({ NUTRILINK_API_BASE_URL: CONFIG.apiOrigin }),
    /CRONJOB_ORG_API_KEY/,
  );
  assert.throws(
    () =>
      loadConfiguration({
        CRONJOB_ORG_API_KEY: CONFIG.apiKey,
        CRONJOB_ORG_TICK_SECRET: CONFIG.tickSecret,
        NUTRILINK_API_BASE_URL: 'http://api.nutrilink.example',
      }),
    /HTTPS origin/,
  );
  assert.deepEqual(
    loadConfiguration({
      CRONJOB_ORG_API_KEY: CONFIG.apiKey,
      CRONJOB_ORG_TICK_SECRET: CONFIG.tickSecret,
      NUTRILINK_API_BASE_URL: `${CONFIG.apiOrigin}/`,
    }),
    CONFIG,
  );
});

test('creates a single configured job when no matching title exists', async () => {
  const { fetchImpl, requests } = fakeFetch([
    { body: { jobs: [], someFailed: false } },
    { body: { jobId: JOB_ID } },
    { body: detailedJob() },
  ]);
  const logs = [];

  const result = await reconcileCronJob(CONFIG, {
    fetchImpl,
    nowMs: NOW_MS,
    log: (message) => logs.push(message),
  });

  assert.deepEqual(result, {
    action: 'created',
    jobId: JOB_ID,
    historyChecked: false,
  });
  assert.deepEqual(
    requests.map(({ method, url }) => [method, new URL(url).pathname]),
    [
      ['GET', '/jobs'],
      ['PUT', '/jobs'],
      ['GET', `/jobs/${JOB_ID}`],
    ],
  );
  assert.equal(
    requests.some(
      (request) => new URL(request.url).pathname === TICK_ENDPOINT_PATH,
    ),
    false,
  );
  const createdJob = requests[1].body.job;
  assert.equal(createdJob.requestMethod, 1);
  assert.equal(createdJob.enabled, true);
  assert.equal(createdJob.saveResponses, false);
  assert.equal(
    createdJob.url,
    `https://api.nutrilink.example${TICK_ENDPOINT_PATH}`,
  );
  assert.equal(createdJob.schedule.timezone, 'UTC');
  assert.deepEqual(createdJob.schedule.minutes, [0, 15, 30, 45]);
  assert.equal(
    createdJob.extendedData.headers.Authorization,
    `Bearer ${CONFIG.tickSecret}`,
  );
  assert.equal(JSON.stringify(logs).includes(CONFIG.tickSecret), false);
});

test('leaves a compliant job unchanged and checks recent history', async () => {
  const { fetchImpl, requests } = fakeFetch([
    { body: existingJobList() },
    { body: detailedJob() },
    { body: healthyHistory() },
  ]);

  const result = await reconcileCronJob(CONFIG, {
    fetchImpl,
    nowMs: NOW_MS,
    log: () => {},
  });

  assert.deepEqual(result, {
    action: 'unchanged',
    jobId: JOB_ID,
    historyChecked: true,
  });
  assert.deepEqual(
    requests.map(({ method, url }) => [method, new URL(url).pathname]),
    [
      ['GET', '/jobs'],
      ['GET', `/jobs/${JOB_ID}`],
      ['GET', `/jobs/${JOB_ID}/history`],
    ],
  );
});

test('patches configuration drift and verifies the repaired job', async () => {
  const expected = expectedJobConfiguration(CONFIG);
  const driftedJob = {
    ...expected,
    enabled: false,
    requestMethod: 0,
    url: 'https://old-api.nutrilink.example/internal/jobs/tick',
    schedule: { ...expected.schedule, timezone: 'Europe/Paris' },
    extendedData: {
      headers: {
        Authorization: 'Bearer stale-fake-secret',
        'Content-Type': 'application/json',
      },
      body: '',
    },
  };
  const { fetchImpl, requests } = fakeFetch([
    { body: existingJobList() },
    { body: detailedJob(driftedJob) },
    { body: {} },
    { body: detailedJob() },
    { body: healthyHistory() },
  ]);

  const result = await reconcileCronJob(CONFIG, {
    fetchImpl,
    nowMs: NOW_MS,
    log: () => {},
  });

  assert.equal(result.action, 'repaired');
  assert.deepEqual(
    requests.map(({ method, url }) => [method, new URL(url).pathname]),
    [
      ['GET', '/jobs'],
      ['GET', `/jobs/${JOB_ID}`],
      ['PATCH', `/jobs/${JOB_ID}`],
      ['GET', `/jobs/${JOB_ID}`],
      ['GET', `/jobs/${JOB_ID}/history`],
    ],
  );
  assert.equal(requests[2].body.job.requestMethod, 1);
  assert.equal(requests[2].body.job.enabled, true);
  assert.equal(
    requests[2].body.job.extendedData.headers.Authorization,
    `Bearer ${CONFIG.tickSecret}`,
  );
});

test('finds and repairs a drifted title by the stable endpoint URL', async () => {
  const expected = expectedJobConfiguration(CONFIG);
  const driftedJob = { ...expected, title: 'Renamed cron job', jobId: JOB_ID };
  const { fetchImpl, requests } = fakeFetch([
    {
      body: {
        jobs: [{ jobId: JOB_ID, title: driftedJob.title, url: expected.url }],
        someFailed: false,
      },
    },
    { body: detailedJob(driftedJob) },
    { body: {} },
    { body: detailedJob() },
    { body: healthyHistory() },
  ]);

  const result = await reconcileCronJob(CONFIG, {
    fetchImpl,
    nowMs: NOW_MS,
    log: () => {},
  });

  assert.equal(result.action, 'repaired');
  assert.equal(requests[2].body.job.title, CRON_JOB_TITLE);
  assert.equal(requests.filter(({ method }) => method === 'PUT').length, 0);
});

test('fails instead of creating a duplicate stable-title job', async () => {
  const { fetchImpl, requests } = fakeFetch([
    {
      body: {
        jobs: [
          { jobId: 1, title: CRON_JOB_TITLE },
          { jobId: 2, title: CRON_JOB_TITLE },
        ],
        someFailed: false,
      },
    },
  ]);

  await assert.rejects(
    () => reconcileCronJob(CONFIG, { fetchImpl, nowMs: NOW_MS, log: () => {} }),
    /Multiple cron-job.org jobs/,
  );
  assert.equal(requests.length, 1);
});

test('fails when cron-job.org reports a recent failed execution', async () => {
  const { fetchImpl } = fakeFetch([
    { body: existingJobList() },
    { body: detailedJob() },
    {
      body: {
        history: [
          { date: NOW_SECONDS - 60, status: 1, httpStatus: 200 },
          { date: NOW_SECONDS - 5 * 60, status: 1, httpStatus: 503 },
        ],
        predictions: [],
      },
    },
  ]);

  await assert.rejects(
    () => reconcileCronJob(CONFIG, { fetchImpl, nowMs: NOW_MS, log: () => {} }),
    /recent cron-job.org tick execution failed/,
  );
});

test('fails when the last successful execution is too old', async () => {
  const { fetchImpl } = fakeFetch([
    { body: existingJobList() },
    { body: detailedJob() },
    { body: healthyHistory(NOW_SECONDS - 46 * 60) },
  ]);

  await assert.rejects(
    () => reconcileCronJob(CONFIG, { fetchImpl, nowMs: NOW_MS, log: () => {} }),
    /has not executed within the expected interval/,
  );
});

test('fails if the cron API cannot guarantee a complete job list', async () => {
  const { fetchImpl } = fakeFetch([{ body: { jobs: [], someFailed: true } }]);

  await assert.rejects(
    () => reconcileCronJob(CONFIG, { fetchImpl, nowMs: NOW_MS, log: () => {} }),
    /complete job list/,
  );
});
