const unpairedView = document.getElementById('unpaired-view')!;
const pairedView = document.getElementById('paired-view')!;
const pairedInfo = document.getElementById('paired-info')!;
const apiUrlInput = document.getElementById('api-url') as HTMLInputElement;
const pairCodeInput = document.getElementById('pair-code') as HTMLInputElement;
const pairBtn = document.getElementById('pair-btn') as HTMLButtonElement;
const analyzeBtn = document.getElementById('analyze-btn') as HTMLButtonElement;
const controlsRow = document.getElementById('controls-row')!;
const pauseBtn = document.getElementById('pause-btn') as HTMLButtonElement;
const resumeBtn = document.getElementById('resume-btn') as HTMLButtonElement;
const cancelBtn = document.getElementById('cancel-btn') as HTMLButtonElement;
const verifyBtn = document.getElementById('verify-btn') as HTMLButtonElement;
const unpairBtn = document.getElementById('unpair-btn') as HTMLButtonElement;
const messageEl = document.getElementById('message')!;
const errorEl = document.getElementById('error')!;

function setFeedback(msg: string, err = '') {
  messageEl.textContent = msg;
  errorEl.textContent = err;
}

async function refreshStatus() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
  if (!res?.ok) {
    setFeedback('', res?.error ?? 'Failed to check extension status.');
    return;
  }

  const status = res.data;
  if (status.paired) {
    unpairedView.classList.add('hidden');
    pairedView.classList.remove('hidden');
    pairedInfo.textContent = `Pairing ID: ${status.pairingId}\nExpires: ${new Date(
      status.expiresAt
    ).toLocaleDateString()}`;

    if (status.session && (status.session.status === 'filling' || status.session.status === 'paused')) {
      controlsRow.classList.remove('hidden');
      setFeedback(
        `Session ${status.session.status} (${status.session.progress?.done ?? 0}/${
          status.session.progress?.total ?? 0
        })`,
        ''
      );
    } else {
      controlsRow.classList.add('hidden');
    }

    if (status.offline) {
      setFeedback('Backend unreachable right now.', '');
    }
  } else {
    pairedView.classList.add('hidden');
    unpairedView.classList.remove('hidden');
    if (status.reason) {
      setFeedback('', status.reason);
    }
  }
}

pairBtn.addEventListener('click', async () => {
  const apiBaseUrl = apiUrlInput.value.trim();
  const code = pairCodeInput.value.trim();
  if (!apiBaseUrl || !code) {
    setFeedback('', 'Enter both the Backend API URL and Pairing Code.');
    return;
  }

  pairBtn.disabled = true;
  setFeedback('Pairing...', '');
  const res = await chrome.runtime.sendMessage({
    type: 'PAIR',
    payload: { apiBaseUrl, code },
  });
  pairBtn.disabled = false;

  if (!res?.ok) {
    setFeedback('', res?.error ?? 'Pairing failed.');
    return;
  }

  pairCodeInput.value = '';
  setFeedback('Paired successfully!', '');
  await refreshStatus();
});

analyzeBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) {
    setFeedback('', 'No active browser tab found.');
    return;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(tab.url);
  } catch {
    setFeedback('', 'Unsupported browser page.');
    return;
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    setFeedback(
      '',
      `Unsupported browser page (${parsedUrl.protocol}). Open an HTTP or HTTPS application website.`
    );
    return;
  }

  const granted = await chrome.permissions.request({
    origins: [`${parsedUrl.origin}/*`],
  });
  if (!granted) {
    setFeedback('', `Website permission not granted for ${parsedUrl.origin}.`);
    return;
  }

  analyzeBtn.disabled = true;
  setFeedback('Analyzing form on current page...', '');
  const res = await chrome.runtime.sendMessage({
    type: 'ANALYZE_ACTIVE_TAB',
    payload: { tabId: tab.id },
  });
  analyzeBtn.disabled = false;

  if (!res?.ok) {
    setFeedback('', res?.error ?? 'Analysis failed.');
    return;
  }

  const { sessionId, fieldsIdentified } = res.data;
  setFeedback(`Detected ${fieldsIdentified} fields. Opening Review screen...`, '');
  await chrome.tabs.create({
    url: `http://localhost:5173/autofill/review/${sessionId}`,
  });
});

pauseBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'PAUSE_FILL' });
  await refreshStatus();
});

resumeBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'RESUME_FILL' });
  await refreshStatus();
});

cancelBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'CANCEL_FILL' });
  await refreshStatus();
});

verifyBtn.addEventListener('click', async () => {
  setFeedback('Verifying...', '');
  await refreshStatus();
  if (!errorEl.textContent) {
    setFeedback('Connection verified.', '');
  }
});

unpairBtn.addEventListener('click', async () => {
  unpairBtn.disabled = true;
  await chrome.runtime.sendMessage({ type: 'UNPAIR' });
  unpairBtn.disabled = false;
  setFeedback('Extension unpaired and token revoked.', '');
  await refreshStatus();
});

void refreshStatus();
