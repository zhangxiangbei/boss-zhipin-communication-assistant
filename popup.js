const elements = {
  statusBadge: document.querySelector('#statusBadge'),
  refreshButton: document.querySelector('#refreshButton'),
  pageQuery: document.querySelector('#pageQuery'),
  pageCount: document.querySelector('#pageCount'),
  pageMessage: document.querySelector('#pageMessage'),
  previewList: document.querySelector('#previewList'),
  keywordInput: document.querySelector('#keywordInput'),
  countInput: document.querySelector('#countInput'),
  intervalInput: document.querySelector('#intervalInput'),
  progressText: document.querySelector('#progressText'),
  progressBar: document.querySelector('#progressBar'),
  runnerMessage: document.querySelector('#runnerMessage'),
  countdown: document.querySelector('#countdown'),
  startButton: document.querySelector('#startButton'),
  stopButton: document.querySelector('#stopButton')
};

let activeTab = null;
let snapshot = null;
let runnerState = null;

function t(key, substitutions) {
  return chrome.i18n.getMessage(key, substitutions) || key;
}

function localizeDocument() {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll('[data-i18n-title]')) {
    element.title = t(element.dataset.i18nTitle);
  }
  for (const element of document.querySelectorAll('[data-i18n-aria-label]')) {
    element.setAttribute('aria-label', t(element.dataset.i18nAriaLabel));
  }
}

function sendMessage(message) {
  return chrome.runtime.sendMessage(message);
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

function setPreview(items) {
  elements.previewList.replaceChildren();
  for (const item of items || []) {
    const li = document.createElement('li');
    li.textContent = [item.title, item.company, item.salary].filter(Boolean).join(' · ');
    li.title = li.textContent;
    elements.previewList.append(li);
  }
}

function renderSnapshot(result) {
  snapshot = result?.ok ? result : null;
  if (!result?.ok) {
    elements.pageQuery.textContent = t('unavailable');
    elements.pageCount.textContent = '0';
    elements.pageMessage.textContent = result?.error || t('cannotCheckPage');
    setPreview([]);
    elements.startButton.disabled = true;
    return;
  }

  elements.pageQuery.textContent = result.query || t('emptyValue');
  elements.pageCount.textContent = String(result.count || 0);
  elements.pageMessage.textContent = result.supported
    ? t('previewConfirmation')
    : t('openSearchPageFirst');
  setPreview(result.preview);
  if (result.supported && !result.count) {
    elements.pageMessage.textContent = t('noJobsRecognized', String(result.totalDetailLinks || 0));
  }
  elements.startButton.disabled = !result.supported
    || !result.count
    || Boolean(runnerState?.running || runnerState?.status === 'closing');
}

function statusLabel(status) {
  return {
    idle: t('statusIdle'),
    running: t('statusRunning'),
    closing: t('statusClosing'),
    completed: t('statusCompleted'),
    stopped: t('statusStopped'),
    error: t('statusError')
  }[status] || status;
}

function renderState(state) {
  runnerState = state;
  const target = Math.max(1, state.targetCount || 100);
  const processed = state.processedCount || 0;
  const progress = Math.min(100, (processed / target) * 100);

  elements.statusBadge.textContent = statusLabel(state.status);
  elements.statusBadge.className = `badge ${state.status}`;
  elements.progressText.textContent = `${processed} / ${target}`;
  elements.progressBar.style.width = `${progress}%`;
  elements.runnerMessage.textContent = state.message || t('waitingToStart');
  elements.startButton.disabled = Boolean(state.running || state.status === 'closing');
  elements.stopButton.disabled = !state.running;

  if (state.nextActionAt) {
    const seconds = Math.max(0, Math.ceil((state.nextActionAt - Date.now()) / 1000));
    elements.countdown.textContent = t('nextActionIn', String(seconds));
  } else {
    elements.countdown.textContent = '';
  }
}

async function refreshPageCheck() {
  activeTab = await getActiveTab();
  if (!activeTab?.id) {
    renderSnapshot({ ok: false, error: t('noActiveTab') });
    return;
  }
  renderSnapshot(await sendMessage({ type: 'SCAN_TAB', tabId: activeTab.id }));
}

async function refreshState() {
  const response = await sendMessage({ type: 'GET_STATE' });
  if (response?.ok) renderState(response.state);
}

async function start() {
  await refreshPageCheck();
  if (!activeTab?.id || !snapshot?.supported || !snapshot.count) {
    elements.pageMessage.textContent = t('currentPageNoJobs');
    return;
  }

  elements.startButton.disabled = true;
  const response = await sendMessage({
    type: 'START_RUNNER',
    tabId: activeTab.id,
    settings: {
      keyword: elements.keywordInput.value.trim(),
      targetCount: Number(elements.countInput.value),
      intervalSeconds: Number(elements.intervalInput.value),
      closeDelaySeconds: 30
    }
  });

  if (!response?.ok) {
    elements.pageMessage.textContent = response?.error || t('startFailed');
    elements.startButton.disabled = false;
    return;
  }
  renderState(response.state);
}

async function stop() {
  elements.stopButton.disabled = true;
  const response = await sendMessage({ type: 'STOP_RUNNER' });
  if (response?.ok) renderState(response.state);
}

localizeDocument();

elements.refreshButton.addEventListener('click', refreshPageCheck);
elements.startButton.addEventListener('click', start);
elements.stopButton.addEventListener('click', stop);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.bossJobBatchState?.newValue) {
    renderState(changes.bossJobBatchState.newValue);
  }
});

Promise.all([refreshPageCheck(), refreshState()]).catch((error) => {
  elements.pageMessage.textContent = error.message || String(error);
});

setInterval(() => {
  if (runnerState?.nextActionAt) renderState(runnerState);
}, 1000);
