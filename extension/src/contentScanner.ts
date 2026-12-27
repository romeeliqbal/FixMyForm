export interface ScannedFormField {
  fieldId: string;
  label: string;
  placeholder: string;
  helpText: string;
  name: string;
  idAttr: string;
  tagName: 'input' | 'textarea' | 'select';
  inputType: string;
  required: boolean;
  options: Array<{ value: string; label: string }>;
  maxLength: number | null;
  accept: string | null;
  hasExistingValue: boolean;
  framePath: string;
}

export interface PageScanResult {
  targetUrl: string;
  pageTitle: string;
  fields: ScannedFormField[];
  unsupportedControls: string[];
}

/**
 * Self-contained DOM scanner for chrome.scripting.executeScript({ func: scanActivePage }).
 * IMPORTANT: All helper functions MUST remain nested inside scanActivePage so Chrome's
 * function serialization never loses module-level closures.
 */
export function scanActivePage(): PageScanResult {
  const fields: ScannedFormField[] = [];
  const unsupportedControls: string[] = [];
  const seenElements = new WeakSet<Element>();
  let globalCounter = 0;

  function escapeSelector(val: string): string {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
      return CSS.escape(val);
    }
    return val.replace(/["\\]/g, '\\$&');
  }

  function getLabelText(el: HTMLElement, doc: Document): string {
    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();

    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const text = labelledBy
        .split(/\s+/)
        .map((id) => doc.getElementById(id)?.textContent?.trim() ?? '')
        .filter(Boolean)
        .join(' ');
      if (text) return text;
    }

    const id = el.getAttribute('id');
    if (id) {
      const explicitLabel = doc.querySelector(`label[for="${escapeSelector(id)}"]`);
      if (explicitLabel && explicitLabel.textContent && explicitLabel.textContent.trim()) {
        return explicitLabel.textContent.trim();
      }
    }

    const parentLabel = el.closest('label');
    if (parentLabel && parentLabel.textContent && parentLabel.textContent.trim()) {
      return parentLabel.textContent.trim();
    }

    return '';
  }

  function getHelpText(el: HTMLElement, doc: Document): string {
    const describedBy = el.getAttribute('aria-describedby');
    if (!describedBy) return '';
    return describedBy
      .split(/\s+/)
      .map((id) => doc.getElementById(id)?.textContent?.trim() ?? '')
      .filter(Boolean)
      .join(' ')
      .slice(0, 400);
  }

  function scanRoot(root: Document | ShadowRoot, ownerDoc: Document, framePath: string) {
    const elements = root.querySelectorAll('input, textarea, select');

    elements.forEach((node) => {
      if (seenElements.has(node)) return;
      seenElements.add(node);

      if (
        !(node instanceof HTMLInputElement) &&
        !(node instanceof HTMLTextAreaElement) &&
        !(node instanceof HTMLSelectElement)
      ) {
        return;
      }

      if (node instanceof HTMLInputElement) {
        const t = node.type.toLowerCase();
        // Never read password fields or non-data button/hidden inputs
        if (['hidden', 'submit', 'button', 'reset', 'image', 'password'].includes(t)) {
          return;
        }
      }

      globalCounter++;
      const existingId = node.getAttribute('data-fmf-id');
      const fieldId = existingId || `${framePath}_f_${globalCounter}`;
      node.setAttribute('data-fmf-id', fieldId);

      const tagName = node.tagName.toLowerCase() as 'input' | 'textarea' | 'select';
      const inputType =
        node instanceof HTMLInputElement ? node.type.toLowerCase() || 'text' : tagName;

      const options =
        node instanceof HTMLSelectElement
          ? Array.from(node.options).map((opt) => ({
              value: opt.value,
              label: opt.textContent?.trim() ?? opt.value,
            }))
          : [];

      const hasExistingValue =
        node instanceof HTMLInputElement &&
        (node.type === 'checkbox' || node.type === 'radio')
          ? node.checked
          : Boolean(node.value && node.value.trim().length > 0);

      fields.push({
        fieldId,
        label: getLabelText(node, ownerDoc),
        placeholder: node.getAttribute('placeholder') ?? '',
        helpText: getHelpText(node, ownerDoc),
        name: node.getAttribute('name') ?? '',
        idAttr: node.getAttribute('id') ?? '',
        tagName,
        inputType,
        required: node.hasAttribute('required') || node.getAttribute('aria-required') === 'true',
        options,
        maxLength:
          node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement
            ? node.maxLength > 0
              ? node.maxLength
              : null
            : null,
        accept: node instanceof HTMLInputElement ? node.getAttribute('accept') : null,
        hasExistingValue,
        framePath,
      });
    });

    // Traverse open shadow roots (for web-component / dynamic forms)
    const allNodes = root.querySelectorAll('*');
    allNodes.forEach((el, idx) => {
      if (el.shadowRoot) {
        scanRoot(el.shadowRoot, ownerDoc, `${framePath}_shadow${idx}`);
      }
    });

    // Scan accessible same-origin iframes and report cross-origin iframes
    const iframes = root.querySelectorAll('iframe');
    iframes.forEach((iframe, idx) => {
      try {
        const childDoc = iframe.contentDocument;
        if (childDoc) {
          scanRoot(childDoc, childDoc, `${framePath}_iframe${idx}`);
        } else {
          unsupportedControls.push(`Cross-origin iframe (${iframe.src || `frame ${idx + 1}`})`);
        }
      } catch {
        unsupportedControls.push(
          `Blocked cross-origin iframe (${iframe.src || `frame ${idx + 1}`})`
        );
      }
    });
  }

  scanRoot(document, document, 'main');

  return {
    targetUrl: window.location.href,
    pageTitle: document.title,
    fields,
    unsupportedControls,
  };
}
