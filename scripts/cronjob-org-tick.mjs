import { pathToFileURL } from 'node:url';

export const CRON_JOB_API_URL = 'https://api.cron-job.org';
export const CRON_JOB_TITLE = 'NutriLink production internal jobs tick';
export const TICK_ENDPOINT_PATH = '/internal/jobs/tick';
export const MAX_EXECUTION_AGE_SECONDS = 45 * 60;
export const HISTORY_CHECK_WINDOW_SECONDS = 6 * 60 * 60;

const EXPECTED_SCHEDULE = {
  timezone: 'UTC',
  expiresAt: 0,
  hours: [-1],
  mdays: [-1],
  minutes: [0, 15, 30, 45],
  months: [-1],
  wdays: [-1],
};

export function loadConfiguration(source) {
  const apiKey = source.CRONJOB_ORG_API_KEY;
  const tickSecret = source.CRONJOB_ORG_TICK_SECRET;
  const apiBaseUrl = source.NUTRILINK_API_BASE_URL;

  if (!apiKey || /\s/.test(apiKey)) {
    throw new Error('CRONJOB_ORG_API_KEY must be configured.');
  }
  if (!tickSecret || tickSecret.length < 32 || /\s/.test(tickSecret)) {
    throw new Error(
      'CRONJOB_ORG_TICK_SECRET must be a non-empty secret of at least 32 characters.',
    );
  }
  if (apiKey === tickSecret) {
    throw new Error(
      'CRONJOB_ORG_API_KEY and CRONJOB_ORG_TICK_SECRET must be distinct.',
    );
  }
  if (!apiBaseUrl) {
    throw new Error('NUTRILINK_API_BASE_URL must be configured.');
  }

  let apiOrigin;
  try {
    const parsedUrl = new URL(apiBaseUrl);
    if (
      parsedUrl.protocol !== 'https:' ||
      parsedUrl.username ||
      parsedUrl.password ||
      parsedUrl.pathname !== '/' ||
      parsedUrl.search ||
      parsedUrl.hash
    ) {
      throw new Error();
    }
    apiOrigin = parsedUrl.origin;
  } catch {
    throw new Error(
      'NUTRILINK_API_BASE_URL must be an HTTPS origin without a path.',
    );
  }

  return { apiKey, tickSecret, apiOrigin };
}

export function expectedJobConfiguration({ apiOrigin, tickSecret }) {
  const tickUrl = new URL(TICK_ENDPOINT_PATH, apiOrigin).toString();

  return {
    enabled: true,
    title: CRON_JOB_TITLE,
    saveResponses: false,
    url: tickUrl,
    auth: { enable: false, user: '', password: '' },
    extendedData: {
      headers: {
        Authorization: `Bearer ${tickSecret}`,
        'Content-Type': 'application/json',
      },
      body: '',
    },
    requestTimeout: 90,
    redirectSuccess: false,
    schedule: EXPECTED_SCHEDULE,
    requestMethod: 1,
  };
}

function normalizedHeaders(headers) {
  if (!headers || typeof headers !== 'object' || Array.isArray(headers)) {
    return null;
  }

  return Object.fromEntries(
    Object.entries(headers)
      .map(([name, value]) => [name.toLowerCase(), String(value)])
      .toSorted(([left], [right]) => left.localeCompare(right)),
  );
}

function normalizedSchedule(schedule) {
  if (!schedule || typeof schedule !== 'object') return null;

  const arrayValues = ['hours', 'mdays', 'minutes', 'months', 'wdays'];
  const normalized = {
    timezone: schedule.timezone,
    expiresAt: schedule.expiresAt ?? 0,
  };

  for (const key of arrayValues) {
    normalized[key] = Array.isArray(schedule[key])
      ? schedule[key].toSorted((left, right) => left - right)
      : null;
  }

  return normalized;
}

function sameJsonValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function configurationDrift(actual, expected) {
  const drift = {};
  const scalarKeys = [
    'enabled',
    'title',
    'saveResponses',
    'url',
    'requestTimeout',
    'redirectSuccess',
    'requestMethod',
  ];

  for (const key of scalarKeys) {
    if (actual?.[key] !== expected[key]) drift[key] = expected[key];
  }

  if (
    !sameJsonValue(
      normalizedSchedule(actual?.schedule),
      normalizedSchedule(expected.schedule),
    )
  ) {
    drift.schedule = expected.schedule;
  }

  if (actual?.auth?.enable !== false) drift.auth = expected.auth;

  const actualExtendedData = actual?.extendedData;
  if (
    !sameJsonValue(
      normalizedHeaders(actualExtendedData?.headers),
      normalizedHeaders(expected.extendedData.headers),
    ) ||
    (actualExtendedData?.body ?? '') !== expected.extendedData.body
  ) {
    drift.extendedData = expected.extendedData;
  }

  return drift;
}

function assertHealthyHistory(payload, nowSeconds) {
  const history = payload?.history;
  if (!Array.isArray(history) || history.length === 0) {
    throw new Error(
      'cron-job.org has no execution history for the existing tick job.',
    );
  }

  const orderedHistory = history.toSorted(
    (left, right) => right.date - left.date,
  );
  const latest = orderedHistory[0];
  if (
    !Number.isFinite(latest?.date) ||
    nowSeconds - latest.date > MAX_EXECUTION_AGE_SECONDS
  ) {
    throw new Error(
      'The cron-job.org tick has not executed within the expected interval.',
    );
  }

  const recentHistory = orderedHistory.filter(
    (item) => item.date >= nowSeconds - HISTORY_CHECK_WINDOW_SECONDS,
  );
  const failedExecution = recentHistory.find(
    (item) =>
      item.status !== 1 ||
      !Number.isInteger(item.httpStatus) ||
      item.httpStatus < 200 ||
      item.httpStatus >= 300,
  );
  if (failedExecution) {
    throw new Error('A recent cron-job.org tick execution failed.');
  }
}

export async function reconcileCronJob(
  config,
  { fetchImpl = fetch, nowMs = Date.now(), log = console.log } = {},
) {
  const expected = expectedJobConfiguration(config);
  const apiRequest = async (path, method = 'GET', payload) => {
    let response;
    try {
      response = await fetchImpl(new URL(path, `${CRON_JOB_API_URL}/`), {
        method,
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      });
    } catch {
      throw new Error(`cron-job.org API request failed (${method} ${path}).`);
    }

    if (!response.ok) {
      throw new Error(
        `cron-job.org API returned HTTP ${response.status} for ${method} ${path}.`,
      );
    }

    const responseText = await response.text();
    if (!responseText) return {};

    try {
      return JSON.parse(responseText);
    } catch {
      throw new Error(
        `cron-job.org API returned invalid JSON for ${method} ${path}.`,
      );
    }
  };

  const jobList = await apiRequest('/jobs');
  if (jobList.someFailed === true || !Array.isArray(jobList.jobs)) {
    throw new Error('cron-job.org could not return a complete job list.');
  }

  const matches = jobList.jobs.filter(
    (job) => job.title === CRON_JOB_TITLE || job.url === expected.url,
  );
  if (matches.length > 1) {
    throw new Error(
      'Multiple cron-job.org jobs match the stable NutriLink tick title.',
    );
  }

  const created = matches.length === 0;
  let jobId;
  if (created) {
    const creation = await apiRequest('/jobs', 'PUT', { job: expected });
    jobId = creation.jobId;
    if (!Number.isInteger(jobId) || jobId <= 0) {
      throw new Error(
        'cron-job.org did not return a valid ID for the created tick job.',
      );
    }
  } else {
    jobId = matches[0].jobId;
    if (!Number.isInteger(jobId) || jobId <= 0) {
      throw new Error(
        'cron-job.org returned an invalid ID for the existing tick job.',
      );
    }
  }

  let detailsResponse = await apiRequest(`/jobs/${jobId}`);
  let jobDetails = detailsResponse.jobDetails;
  if (!jobDetails || jobDetails.jobId !== jobId) {
    throw new Error(
      'cron-job.org did not return details for the selected tick job.',
    );
  }

  let drift = configurationDrift(jobDetails, expected);
  let action = created ? 'created' : 'unchanged';
  if (Object.keys(drift).length > 0) {
    if (!created) {
      await apiRequest(`/jobs/${jobId}`, 'PATCH', { job: drift });
      action = 'repaired';
    }

    detailsResponse = await apiRequest(`/jobs/${jobId}`);
    jobDetails = detailsResponse.jobDetails;
    drift = configurationDrift(jobDetails, expected);
    if (Object.keys(drift).length > 0) {
      throw new Error(
        'cron-job.org tick configuration still differs after reconciliation.',
      );
    }
  }

  if (created) {
    log(
      `Created cron-job.org tick job ${jobId}; history will be checked on the next run.`,
    );
    return { action, jobId, historyChecked: false };
  }

  const history = await apiRequest(`/jobs/${jobId}/history`);
  assertHealthyHistory(history, Math.floor(nowMs / 1000));
  log(
    `cron-job.org tick job ${jobId} is configured and its recent history is healthy.`,
  );
  return { action, jobId, historyChecked: true };
}

async function runFromEnvironment() {
  const config = loadConfiguration(process.env);
  const result = await reconcileCronJob(config);
  console.log(`cron-job.org tick reconciliation: ${result.action}.`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  runFromEnvironment().catch((error) => {
    console.error(
      error instanceof Error ? error.message : 'Cron reconciliation failed.',
    );
    process.exitCode = 1;
  });
}
