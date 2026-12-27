import { scanActivePage } from './contentScanner';
import { applyFillInstruction, type FillInstruction, type FillItemResult } from './contentFiller';

interface PairingConfig {
  apiBaseUrl: string;
  extensionToken: string;
  pairingId: string;
  expiresAt: string;
}

interface ActiveSessionState {
  sessionId: string | null;
  targetOrigin: string | null;
  tabId: number | null;
  status: 'idle' | 'analyzing' | 'awaiting_review' | 'filling' | 'paused' | 'completed' | 'cancelled';
  paused: boolean;
  cancelled: boolean;
  progress: { done: number; total: number };
}

const PAIRING_STORAGE_KEY = 'fmf_pairing_config';
const SESSION_STORAGE_KEY = 'fmf_active_session';

async function getPairingConfig(): Promise<PairingConfig | null> {
  const result = await chrome.storage.local.get(PAIRING_STORAGE_KEY);
  return (result[PAIRING_STORAGE_KEY] as PairingConfig | undefined) ?? null;
}

async function savePairingConfig(config: PairingConfig | null): Promise<void> {
  if (!config) {
    await chrome.storage.local.remove(PAIRING_STORAGE_KEY);
    return;
  }
  await chrome.storage.local.set({ [PAIRING_STORAGE_KEY]: config });
}

async function getSessionState(): Promise<ActiveSessionState | null> {
  const res = await chrome.storage.session.get(SESSION_STORAGE_KEY);
  return (res[SESSION_STORAGE_KEY] as ActiveSessionState | undefined) ?? null;
}

async function setSessionState(state: ActiveSessionState | null): Promise<void> {
  if (!state) {
    await chrome.storage.session.remove(SESSION_STORAGE_KEY);
    return;
  }
  await chrome.storage.session.set({ [SESSION_STORAGE_KEY]: state });
}

async function clearSessionState(): Promise<void> {
  await chrome.storage.session.remove(SESSION_STORAGE_KEY);
}

async function handlePair(payload: { apiBaseUrl: string; code: string }) {
  const baseUrl = payload.apiBaseUrl.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/extension/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: payload.code,
      extensionLabel: 'FixMyForm Chrome Extension',
    }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Pairing failed.');
  }

  const config: PairingConfig = {
    apiBaseUrl: baseUrl,
    extensionToken: data.token,
    pairingId: data.pairingId,
    expiresAt: data.expiresAt,
  };
  await savePairingConfig(config);
  return { paired: true, pairingId: config.pairingId, expiresAt: config.expiresAt };
}

async function handleUnpair() {
  const config = await getPairingConfig();
  if (config) {
    try {
      await fetch(`${config.apiBaseUrl}/extension/unpair`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.extensionToken}` },
      });
    } catch {
      // Clear local token even if server is unreachable
    }
  }
  await savePairingConfig(null);
  await clearSessionState();
  return { unpaired: true };
}

async function handleGetStatus() {
  const config = await getPairingConfig();
  if (!config) {
    return { paired: false };
  }

  try {
    const response = await fetch(`${config.apiBaseUrl}/extension/status`, {
      headers: { Authorization: `Bearer ${config.extensionToken}` },
    });
    if (response.status === 401) {
      await savePairingConfig(null);
      await clearSessionState();
      return { paired: false, reason: 'Pairing was revoked or expired.' };
    }
    const data = await response.json();
    const session = await getSessionState();
    return {
      paired: Boolean(data.paired),
      pairingId: config.pairingId,
      expiresAt: config.expiresAt,
      apiBaseUrl: config.apiBaseUrl,
      session,
    };
  } catch {
    return {
      paired: true,
      offline: true,
      pairingId: config.pairingId,
      expiresAt: config.expiresAt,
      session: await getSessionState(),
    };
  }
}

async function handleAnalyzeActiveTab(payload?: { tabId?: number }) {
  const config = await getPairingConfig();
  if (!config) {
    throw new Error('Extension is not paired. Pair your extension in Settings first.');
  }

  let tab: chrome.tabs.Tab | undefined;
  if (typeof payload?.tabId === 'number') {
    tab = await chrome.tabs.get(payload.tabId).catch(() => undefined);
  }
  if (!tab) {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  }
  if (!tab?.id || !tab.url) {
    throw new Error('No active browser tab found.');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(tab.url);
  } catch {
    throw new Error('Unsupported browser page.');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error(
      `Unsupported browser page (${parsedUrl.protocol}). Open an HTTP or HTTPS application website.`
    );
  }

  const hasPermission = await chrome.permissions.contains({
    origins: [`${parsedUrl.origin}/*`],
  });
  if (!hasPermission) {
    throw new Error(
      `Website permission not granted for ${parsedUrl.origin}. Please grant site access when prompted.`
    );
  }

  let injectionResults: chrome.scripting.InjectionResult<ReturnType<typeof scanActivePage>>[];
  try {
    injectionResults = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scanActivePage,
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unknown injection error';
    throw new Error(`Content script injection failed: ${reason}`);
  }

  const firstResult = injectionResults?.[0];
  if (!firstResult) {
    throw new Error('Content script did not respond.');
  }

  const scan = firstResult.result;
  if (!scan) {
    throw new Error('Content script did not return a scan result.');
  }

  if (scan.fields.length === 0) {
    throw new Error(
      'No supported form fields detected on this page. If the form is inside a login gate or cross-origin frame, log in first and retry.'
    );
  }

  let resp: Response;
  try {
    resp = await fetch(`${config.apiBaseUrl}/autofill/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.extensionToken}`,
      },
      body: JSON.stringify(scan),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    throw new Error(`Backend request failed: ${msg}`);
  }

  if (resp.status === 401) {
    await savePairingConfig(null);
    await clearSessionState();
    throw new Error('Authentication expired or revoked. Please pair your extension again.');
  }

  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(
      `Backend request failed (${resp.status}): ${data?.error?.message ?? 'Analysis error'}`
    );
  }

  await setSessionState({
    sessionId: data.session.id,
    targetOrigin: data.session.target_origin,
    tabId: tab.id,
    status: 'awaiting_review',
    paused: false,
    cancelled: false,
    progress: { done: 0, total: scan.fields.length },
  });

  return {
    sessionId: data.session.id,
    targetOrigin: data.session.target_origin,
    fieldsIdentified: scan.fields.length,
    unsupportedControls: data.unsupportedControls ?? [],
  };
}

async function handleExecuteApprovedFill(payload: {
  sessionId: string;
  approvedOrigin: string;
  fillInstructions: FillInstruction[];
}) {
  const config = await getPairingConfig();
  if (!config) throw new Error('Extension is not paired.');

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) throw new Error('No active tab found.');

  const currentOrigin = new URL(tab.url).origin;
  if (currentOrigin !== payload.approvedOrigin) {
    throw new Error(
      `Destination domain changed (${currentOrigin} !== ${payload.approvedOrigin}). Stopped for safety.`
    );
  }

  await setSessionState({
    sessionId: payload.sessionId,
    targetOrigin: payload.approvedOrigin,
    tabId: tab.id,
    status: 'filling',
    paused: false,
    cancelled: false,
    progress: { done: 0, total: payload.fillInstructions.length },
  });

  const results: FillItemResult[] = [];
  let docsAttached = 0;

  for (let i = 0; i < payload.fillInstructions.length; i++) {
    // Check pause / cancel state between each field
    let state = await getSessionState();
    while (state?.paused && !state.cancelled) {
      await new Promise((r) => setTimeout(r, 400));
      state = await getSessionState();
    }
    if (state?.cancelled) {
      await clearSessionState();
      return { cancelled: true, results };
    }

    const instr = payload.fillInstructions[i];
    const [{ result: itemRes }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: applyFillInstruction,
      args: [instr, true],
    });

    if (itemRes) {
      results.push(itemRes);
      if (instr.fieldType === 'file' && itemRes.status === 'filled') {
        docsAttached++;
      }
    }

    await setSessionState({
      sessionId: payload.sessionId,
      targetOrigin: payload.approvedOrigin,
      tabId: tab.id,
      status: 'filling',
      paused: false,
      cancelled: false,
      progress: { done: i + 1, total: payload.fillInstructions.length },
    });
  }

  const anyFailedOrMismatch = results.some(
    (r) => r.status === 'failed' || r.status === 'mismatch' || r.status === 'manual'
  );
  const finalStatus =
    results.length === 0
      ? 'failed'
      : anyFailedOrMismatch
      ? 'partially_completed'
      : 'completed';

  await fetch(`${config.apiBaseUrl}/autofill/sessions/${payload.sessionId}/complete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.extensionToken}`,
    },
    body: JSON.stringify({
      status: finalStatus,
      results: results.map((r) => ({ fieldId: r.fieldId, status: r.status })),
      documentsAttached: docsAttached,
    }),
  }).catch(() => {});

  // Never keep profile values or documents in the extension after the session ends
  await clearSessionState();

  return { status: finalStatus, results, documentsAttached: docsAttached };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message?.type === 'GET_STATUS') {
        sendResponse({ ok: true, data: await handleGetStatus() });
      } else if (message?.type === 'PAIR') {
        sendResponse({ ok: true, data: await handlePair(message.payload) });
      } else if (message?.type === 'UNPAIR') {
        sendResponse({ ok: true, data: await handleUnpair() });
      } else if (message?.type === 'ANALYZE_ACTIVE_TAB') {
        sendResponse({ ok: true, data: await handleAnalyzeActiveTab(message.payload) });
      } else if (message?.type === 'EXECUTE_FILL') {
        sendResponse({ ok: true, data: await handleExecuteApprovedFill(message.payload) });
      } else if (message?.type === 'PAUSE_FILL') {
        const s = await getSessionState();
        if (s) await setSessionState({ ...s, paused: true, status: 'paused' });
        sendResponse({ ok: true });
      } else if (message?.type === 'RESUME_FILL') {
        const s = await getSessionState();
        if (s) await setSessionState({ ...s, paused: false, status: 'filling' });
        sendResponse({ ok: true });
      } else if (message?.type === 'CANCEL_FILL') {
        const s = await getSessionState();
        if (s) await setSessionState({ ...s, cancelled: true, status: 'cancelled' });
        sendResponse({ ok: true });
      } else {
        sendResponse({ ok: false, error: 'Unknown command' });
      }
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : 'Unexpected extension error',
      });
    }
  })();
  return true;
});

// External messages from FixMyForm web app (restricted by manifest externally_connectable)
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  const origin = sender.url ? new URL(sender.url).origin : '';
  if (origin !== 'http://localhost:5173') {
    sendResponse({ ok: false, error: 'Unauthorized origin' });
    return false;
  }

  if (message?.type === 'PING') {
    handleGetStatus()
      .then((status) => sendResponse({ ok: true, data: status }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message?.type === 'OPEN_APPROVED_FILL' && message.payload) {
    handleExecuteApprovedFill(message.payload)
      .then((res) => sendResponse({ ok: true, data: res }))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Fill failed',
        })
      );
    return true;
  }

  sendResponse({ ok: false, error: 'Unsupported external message' });
  return false;
});
