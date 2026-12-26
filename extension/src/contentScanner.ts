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

function getLabelText(el: HTMLElement, doc: Document): string {
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel?.trim()) return ariaLabel.trim();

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
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(id)
        : id.replace(/["\\]/g, '\\$&');
    const explicitLabel = doc.querySelector(`label[for="${escaped}"]`);
    if (explicitLabel?.textContent?.trim()) {
      return explicitLabel.textContent.trim();
    }
  }

  const parentLabel = el.closest('label');
  if (parentLabel?.textContent?.trim()) {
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

function scanDocumentRoot(
  doc: Document,
  framePath: string,
  fields: ScannedFormField[],
  unsupportedControls: string[]
) {
  let counter = 0;
  const elements = doc.querySelectorAll('input, textarea, select');

  elements.forEach((node) => {
    if (
      !(node instanceof HTMLInputElement) &&
      !(node instanceof HTMLTextAreaElement) &&
      !(node instanceof HTMLSelectElement)
    ) {
      return;
    }

    if (node instanceof HTMLInputElement) {
      const ignoredTypes = ['hidden', 'submit', 'button', 'reset', 'image'];
      if (ignoredTypes.includes(node.type.toLowerCase())) {
        return;
      }
    }

    counter++;
    const existingId = node.getAttribute('data-fmf-id');
    const fieldId = existingId || `${framePath}_f_${counter}`;
    node.setAttribute('data-fmf-id', fieldId);

    const tagName = node.tagName.toLowerCase() as 'input' | 'textarea' | 'select';
    const inputType =
      node instanceof HTMLInputElement
        ? node.type.toLowerCase() || 'text'
        : tagName;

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
      label: getLabelText(node, doc),
      placeholder: node.getAttribute('placeholder') ?? '',
      helpText: getHelpText(node, doc),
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

  // Detect iframes (scan same-origin, report cross-origin)
  const iframes = doc.querySelectorAll('iframe');
  iframes.forEach((iframe, idx) => {
    try {
      const childDoc = iframe.contentDocument;
      if (childDoc) {
        scanDocumentRoot(childDoc, `${framePath}_iframe${idx}`, fields, unsupportedControls);
      } else {
        unsupportedControls.push(`Cross-origin iframe (${iframe.src || `frame ${idx + 1}`})`);
      }
    } catch {
      unsupportedControls.push(`Blocked cross-origin iframe (${iframe.src || `frame ${idx + 1}`})`);
    }
  });
}

export function scanActivePage(): PageScanResult {
  const fields: ScannedFormField[] = [];
  const unsupportedControls: string[] = [];
  scanDocumentRoot(document, 'main', fields, unsupportedControls);

  return {
    targetUrl: window.location.href,
    pageTitle: document.title,
    fields,
    unsupportedControls,
  };
}
