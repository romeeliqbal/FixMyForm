interface PairingConfig {
  apiBaseUrl: string;
  extensionToken: string;
  pairingId: string;
  expiresAt: string;
}

interface ActiveSessionState {
  sessionId: string | null;
  targetOrigin: string | null;
  status: string;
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
        headers: {
          Authorization: `Bearer ${config.extensionToken}`,
        },
      });
    } catch {
      // Always clear local token even if server is unreachable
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
      headers: {
        Authorization: `Bearer ${config.extensionToken}`,
      },
    });
    if (response.status === 401) {
      await savePairingConfig(null);
      await clearSessionState();
      return { paired: false, reason: 'Pairing was revoked or expired.' };
    }
    const data = await response.json();
    const sessionRes = await chrome.storage.session.get(SESSION_STORAGE_KEY);
    return {
      paired: Boolean(data.paired),
      pairingId: config.pairingId,
      expiresAt: config.expiresAt,
      apiBaseUrl: config.apiBaseUrl,
      session: (sessionRes[SESSION_STORAGE_KEY] as ActiveSessionState | undefined) ?? null,
    };
  } catch {
    return {
      paired: true,
      offline: true,
      pairingId: config.pairingId,
      expiresAt: config.expiresAt,
    };
  }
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

  sendResponse({ ok: false, error: 'Unsupported external message' });
  return false;
});
