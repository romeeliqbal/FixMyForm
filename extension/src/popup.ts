const unpairedView = document.getElementById('unpaired-view')!;
const pairedView = document.getElementById('paired-view')!;
const pairedInfo = document.getElementById('paired-info')!;
const apiUrlInput = document.getElementById('api-url') as HTMLInputElement;
const pairCodeInput = document.getElementById('pair-code') as HTMLInputElement;
const pairBtn = document.getElementById('pair-btn') as HTMLButtonElement;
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
