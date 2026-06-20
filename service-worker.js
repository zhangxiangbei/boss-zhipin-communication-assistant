const STORAGE_KEY = 'bossJobBatchState';
const RUN_ALARM = 'boss-job-communicate-next';

let tickInProgress = false;

function t(key, substitutions) {
  return chrome.i18n.getMessage(key, substitutions) || key;
}

function freshState() {
  return {
    status: 'idle',
    running: false,
    sourceTabId: null,
    keyword: 'AI讲师',
    targetCount: 100,
    intervalSeconds: 7,
    processedCount: 0,
    skippedCount: 0,
    seenUrls: [],
    idleTicks: 0,
    startedAt: null,
    nextActionAt: null,
    lastJob: null,
    message: t('openOnSearchPage')
  };
}

async function getState() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return { ...freshState(), ...(stored[STORAGE_KEY] || {}) };
}

async function setState(patch) {
  const current = await getState();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}

async function ensureContentScript(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'PING' });
    return;
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content-script.js']
    });
  }
}

async function sendToSource(tabId, message) {
  await ensureContentScript(tabId);
  return chrome.tabs.sendMessage(tabId, message);
}

function normalizeKeyword(value) {
  return String(value || '').toLowerCase().replace(/\s+/g, '');
}

async function scanTab(tabId) {
  try {
    const response = await sendToSource(tabId, { type: 'SCAN_PAGE' });
    if (!response?.ok) throw new Error(response?.error || t('pageCheckFailed'));
    return { ok: true, ...response.snapshot };
  } catch (error) {
    return { ok: false, error: error.message || String(error) };
  }
}

async function clearRunAlarm() {
  await chrome.alarms.clear(RUN_ALARM);
}

async function scheduleNext(seconds) {
  const when = Date.now() + Math.max(7, seconds) * 1000;
  await clearRunAlarm();
  await chrome.alarms.create(RUN_ALARM, { when });
  await setState({ nextActionAt: when });
}

async function finishRunner(message, status = 'completed') {
  await clearRunAlarm();
  return setState({
    running: false,
    status,
    nextActionAt: null,
    message
  });
}

async function stopRunner(reason = t('manuallyStopped')) {
  return finishRunner(reason, 'stopped');
}

async function processNextJob() {
  if (tickInProgress) return;
  tickInProgress = true;

  try {
    const state = await getState();
    if (!state.running || state.status !== 'running') return;

    let response;
    try {
      response = await sendToSource(state.sourceTabId, {
        type: 'COMMUNICATE_NEXT',
        seenUrls: state.seenUrls
      });
    } catch (error) {
      await finishRunner(t('cannotReadSearchPage', String(error.message || error)), 'error');
      return;
    }

    if (response?.skip && response.job) {
      const skippedCount = state.skippedCount + 1;
      await setState({
        skippedCount,
        seenUrls: [...state.seenUrls, response.job.url],
        idleTicks: 0,
        lastJob: response.job,
        message: t('skippedMessage', [response.error, response.job.title, String(state.intervalSeconds)])
      });
      await scheduleNext(state.intervalSeconds);
      return;
    }

    if (!response?.ok || !response.job || !response.communicated) {
      if (response?.job && response?.error) {
        await finishRunner(`${response.error}：${response.job.title}`, 'error');
        return;
      }

      const idleTicks = state.idleTicks + 1;
      if (idleTicks >= 3) {
        await finishRunner(t('noNewJobsEnd', String(state.processedCount)));
        return;
      }

      await setState({
        idleTicks,
        message: t('temporaryNoJobRetry', [
          response?.error || t('temporarilyNoNewJobs'),
          String(state.intervalSeconds),
          String(idleTicks)
        ])
      });
      await scheduleNext(state.intervalSeconds);
      return;
    }

    const processedCount = state.processedCount + 1;
    const nextState = await setState({
      processedCount,
      seenUrls: [...state.seenUrls, response.job.url],
      idleTicks: 0,
      lastJob: response.job,
      message: t('communicatedProgress', [
        String(processedCount),
        String(state.targetCount),
        response.job.title
      ])
    });

    if (processedCount >= state.targetCount) {
      await finishRunner(t('runCompleted', String(processedCount)));
      return;
    }

    await scheduleNext(nextState.intervalSeconds);
  } finally {
    tickInProgress = false;
  }
}

async function startRunner(message) {
  const tabId = message.tabId;
  const keyword = String(message.settings?.keyword || 'AI讲师').trim();
  const targetCount = Math.min(100, Math.max(1, Number(message.settings?.targetCount) || 100));
  const intervalSeconds = Math.max(7, Number(message.settings?.intervalSeconds) || 7);

  const snapshot = await scanTab(tabId);
  if (!snapshot.ok) return snapshot;
  if (!snapshot.supported) return { ok: false, error: t('openSearchPageFirst') };
  if (snapshot.count === 0) return { ok: false, error: t('jobListNotRecognized') };

  const expected = normalizeKeyword(keyword);
  const actual = normalizeKeyword(snapshot.query);
  if (expected && actual !== expected) {
    return {
      ok: false,
      error: t('queryMismatch', [snapshot.query || t('emptyValue'), keyword])
    };
  }

  await clearRunAlarm();
  const state = {
    ...freshState(),
    status: 'running',
    running: true,
    sourceTabId: tabId,
    keyword,
    targetCount,
    intervalSeconds,
    startedAt: Date.now(),
    message: t('runStarted', snapshot.query)
  };
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  await processNextJob();
  return { ok: true, state: await getState() };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handle = async () => {
    if (message.type === 'GET_STATE') return { ok: true, state: await getState() };
    if (message.type === 'SCAN_TAB') return scanTab(message.tabId);
    if (message.type === 'START_RUNNER') return startRunner(message);
    if (message.type === 'STOP_RUNNER') return { ok: true, state: await stopRunner() };
    return { ok: false, error: t('unknownMessage') };
  };

  handle().then(sendResponse).catch((error) => {
    sendResponse({ ok: false, error: error.message || String(error) });
  });
  return true;
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === RUN_ALARM) processNextJob();
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const state = await getState();
  if (tabId === state.sourceTabId && state.running) {
    await stopRunner(t('searchPageClosed'));
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  await clearRunAlarm();
  await chrome.storage.local.set({ [STORAGE_KEY]: freshState() });
});
