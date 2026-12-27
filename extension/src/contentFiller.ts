export interface FillInstruction {
  fieldId: string;
  fieldType: string;
  value: string | null;
  documentDownloadUrl: string | null;
  documentFilename: string | null;
  documentMimeType: string | null;
  documentSize: number | null;
}

export interface FillItemResult {
  fieldId: string;
  status: 'filled' | 'skipped' | 'manual' | 'failed' | 'mismatch';
  message: string;
}

const FORBIDDEN_BUTTON_TEXT =
  /\b(submit|apply(\s+now)?|pay(\s+now)?|confirm|finish|place\s+order|complete\s+application|send\s+application)\b/i;

/**
 * Explicit safety guard: FixMyForm must NEVER click irreversible submit/apply/pay/confirm/finish controls.
 */
export function isForbiddenActionControl(el: Element): boolean {
  if (el instanceof HTMLInputElement && el.type.toLowerCase() === 'submit') {
    return true;
  }
  const text = (
    el.textContent ||
    el.getAttribute('value') ||
    el.getAttribute('aria-label') ||
    ''
  ).trim();
  return FORBIDDEN_BUTTON_TEXT.test(text);
}

/**
 * Self-contained DOM filler for chrome.scripting.executeScript({ func: applyFillInstruction }).
 * IMPORTANT: All helpers used at runtime are nested inside applyFillInstruction so Chrome's
 * function serialization never loses module-level closures.
 */
export async function applyFillInstruction(
  item: FillInstruction,
  approved: boolean
): Promise<FillItemResult> {
  const FORBIDDEN_RE =
    /\b(submit|apply(\s+now)?|pay(\s+now)?|confirm|finish|place\s+order|complete\s+application|send\s+application)\b/i;

  function isForbidden(el: Element): boolean {
    if (el instanceof HTMLInputElement && el.type.toLowerCase() === 'submit') {
      return true;
    }
    const text = (
      el.textContent ||
      el.getAttribute('value') ||
      el.getAttribute('aria-label') ||
      ''
    ).trim();
    return FORBIDDEN_RE.test(text);
  }

  function escapeAttr(val: string): string {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
      return CSS.escape(val);
    }
    return val.replace(/["\\]/g, '\\$&');
  }

  function setNativeValue(
    el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
    value: string
  ) {
    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;

    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor?.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function findElementByFieldId(
    fieldId: string,
    root: Document | ShadowRoot = document
  ): HTMLElement | null {
    const direct = root.querySelector(`[data-fmf-id="${escapeAttr(fieldId)}"]`);
    if (direct instanceof HTMLElement) return direct;

    const allNodes = root.querySelectorAll('*');
    for (const node of allNodes) {
      if (node.shadowRoot) {
        const inShadow = findElementByFieldId(fieldId, node.shadowRoot);
        if (inShadow) return inShadow;
      }
    }

    const iframes = root.querySelectorAll('iframe');
    for (const iframe of iframes) {
      try {
        if (iframe.contentDocument) {
          const nested = findElementByFieldId(fieldId, iframe.contentDocument);
          if (nested) return nested;
        }
      } catch {
        // Cross-origin iframe cannot be accessed
      }
    }
    return null;
  }

  function isAcceptedFileType(
    acceptAttr: string | null,
    mimeType: string,
    filename: string
  ): boolean {
    if (!acceptAttr || acceptAttr.trim() === '') return true;
    const tokens = acceptAttr
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const ext = filename.includes('.') ? `.${filename.split('.').pop()!.toLowerCase()}` : '';
    return tokens.some((token) => {
      if (token === mimeType.toLowerCase()) return true;
      if (token.endsWith('/*') && mimeType.toLowerCase().startsWith(token.slice(0, -1))) {
        return true;
      }
      if (token.startsWith('.') && token === ext) return true;
      return false;
    });
  }

  if (!approved) {
    return {
      fieldId: item.fieldId,
      status: 'skipped',
      message: 'Session not approved. Nothing was written to the page.',
    };
  }

  const el = findElementByFieldId(item.fieldId);
  if (!el) {
    return {
      fieldId: item.fieldId,
      status: 'failed',
      message: 'Field element not found on page.',
    };
  }

  if (isForbidden(el)) {
    return {
      fieldId: item.fieldId,
      status: 'manual',
      message: 'Blocked by safety guard: irreversible submit/confirm controls are never clicked.',
    };
  }

  if (item.fieldType === 'file') {
    if (!(el instanceof HTMLInputElement) || el.type.toLowerCase() !== 'file') {
      return {
        fieldId: item.fieldId,
        status: 'manual',
        message: 'Custom upload widget detected; please upload manually.',
      };
    }

    if (!item.documentDownloadUrl || !item.documentFilename || !item.documentMimeType) {
      return {
        fieldId: item.fieldId,
        status: 'manual',
        message: 'No approved document available; upload manually.',
      };
    }

    const acceptAttr = el.getAttribute('accept');
    if (!isAcceptedFileType(acceptAttr, item.documentMimeType, item.documentFilename)) {
      return {
        fieldId: item.fieldId,
        status: 'manual',
        message: `Site accepts (${acceptAttr}) which does not match ${item.documentMimeType}.`,
      };
    }

    try {
      const resp = await fetch(item.documentDownloadUrl);
      if (!resp.ok) {
        return {
          fieldId: item.fieldId,
          status: 'manual',
          message: 'Could not fetch approved document for attachment; upload manually.',
        };
      }
      const blob = await resp.blob();
      const file = new File([blob], item.documentFilename, { type: item.documentMimeType });
      const dt = new DataTransfer();
      dt.items.add(file);
      el.files = dt.files;
      el.dispatchEvent(new Event('change', { bubbles: true }));

      if (!el.files || el.files.length === 0) {
        return {
          fieldId: item.fieldId,
          status: 'manual',
          message: 'Browser rejected programmatic file attachment; upload manually.',
        };
      }
      return {
        fieldId: item.fieldId,
        status: 'filled',
        message: `Attached ${item.documentFilename}.`,
      };
    } catch {
      return {
        fieldId: item.fieldId,
        status: 'manual',
        message: 'File attachment failed; please upload manually.',
      };
    }
  }

  const value = item.value ?? '';
  if (!value) {
    return { fieldId: item.fieldId, status: 'skipped', message: 'Empty value skipped.' };
  }

  if (el instanceof HTMLSelectElement) {
    const lowerTarget = value.toLowerCase();
    const matchedOpt = Array.from(el.options).find(
      (o) =>
        o.value.toLowerCase() === lowerTarget ||
        (o.textContent?.trim().toLowerCase() ?? '') === lowerTarget
    );
    if (!matchedOpt) {
      return {
        fieldId: item.fieldId,
        status: 'manual',
        message: `No dropdown option clearly matches "${value}".`,
      };
    }
    setNativeValue(el, matchedOpt.value);
    if (el.value !== matchedOpt.value) {
      return {
        fieldId: item.fieldId,
        status: 'mismatch',
        message: 'Dropdown value did not persist after setting.',
      };
    }
    return { fieldId: item.fieldId, status: 'filled', message: 'Selected option.' };
  }

  if (el instanceof HTMLInputElement && el.type.toLowerCase() === 'radio') {
    const groupName = el.name;
    const radios = groupName
      ? Array.from(document.querySelectorAll(`input[type="radio"][name="${escapeAttr(groupName)}"]`))
      : [el];
    const lowerTarget = value.toLowerCase();
    const match = radios.find(
      (r) =>
        r instanceof HTMLInputElement &&
        (r.value.toLowerCase() === lowerTarget ||
          (r.closest('label')?.textContent?.trim().toLowerCase() ?? '') === lowerTarget)
    ) as HTMLInputElement | undefined;

    if (!match) {
      return {
        fieldId: item.fieldId,
        status: 'manual',
        message: `No radio option clearly matches "${value}".`,
      };
    }
    match.checked = true;
    match.dispatchEvent(new Event('input', { bubbles: true }));
    match.dispatchEvent(new Event('change', { bubbles: true }));
    return { fieldId: item.fieldId, status: 'filled', message: 'Selected radio option.' };
  }

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.type.toLowerCase() === 'password') {
      return {
        fieldId: item.fieldId,
        status: 'manual',
        message: 'Password fields are never autofilled.',
      };
    }

    if (el.maxLength > 0 && value.length > el.maxLength) {
      return {
        fieldId: item.fieldId,
        status: 'mismatch',
        message: `Value (${value.length} chars) exceeds field maxlength (${el.maxLength}).`,
      };
    }

    if (el instanceof HTMLInputElement && el.type.toLowerCase() === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return {
          fieldId: item.fieldId,
          status: 'mismatch',
          message: `Date "${value}" is not in YYYY-MM-DD format.`,
        };
      }
    }

    setNativeValue(el, value);

    if (el.value !== value) {
      return {
        fieldId: item.fieldId,
        status: 'mismatch',
        message: 'Field value did not match expected value after filling.',
      };
    }

    return { fieldId: item.fieldId, status: 'filled', message: 'Filled and verified.' };
  }

  return {
    fieldId: item.fieldId,
    status: 'manual',
    message: 'Unsupported control type.',
  };
}
