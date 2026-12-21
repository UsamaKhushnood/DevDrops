// modal.js — dependency-free accessible modal dialog for the browser.
// Zero dependencies, no build step. Works as an ES module in the browser
// and in Node (pass a document — see the tests).
//
// Usage (browser):
//   import { createModal, confirmDialog } from './modal.js';
//
//   const modal = createModal({ title: 'Settings', content: 'Hello!' });
//   modal.open();
//
//   if (await confirmDialog({ title: 'Delete?', message: 'This cannot be undone.', danger: true })) {
//     // user confirmed
//   }

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

let nextId = 1;

// Stack of currently open modals, so only the topmost one answers
// Escape / Tab, and body scroll stays locked until the last one closes.
const openStack = [];
let savedBodyOverflow = null;

function lockScroll(doc) {
  if (openStack.length === 1) {
    savedBodyOverflow = doc.body.style.overflow ?? '';
    doc.body.style.overflow = 'hidden';
  }
}

function unlockScroll(doc) {
  if (openStack.length === 0) {
    doc.body.style.overflow = savedBodyOverflow ?? '';
    savedBodyOverflow = null;
  }
}

/**
 * Create a modal dialog.
 *
 * @param {object} options
 * @param {string} [options.title]            Heading text (also aria-labelledby).
 * @param {string|Element} [options.content]  Body: a string is inserted as
 *                                            text (never HTML); an element is moved in.
 * @param {boolean} [options.closeOnBackdrop=true]
 * @param {boolean} [options.closeOnEscape=true]
 * @param {boolean} [options.showCloseButton=true]
 * @param {Function} [options.onOpen]
 * @param {Function} [options.onClose]        Called with the close reason.
 * @param {object} [deps]                     { document } — for tests / SSR.
 * @returns {{open: Function, close: Function, destroy: Function,
 *            isOpen: Function, element: Element}}
 */
export function createModal(options = {}, deps = {}) {
  const {
    title = '',
    content = '',
    closeOnBackdrop = true,
    closeOnEscape = true,
    showCloseButton = true,
    onOpen = null,
    onClose = null,
  } = options;

  if (typeof title !== 'string') throw new Error('title must be a string.');
  if (typeof content !== 'string' && (content === null || typeof content !== 'object')) {
    throw new Error('content must be a string or a DOM element.');
  }

  const doc = deps.document ?? globalThis.document;
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('createModal needs a document — pass one via deps, or run it in a browser.');
  }

  const id = nextId++;
  const titleId = `devdrops-modal-title-${id}`;

  const backdrop = doc.createElement('div');
  backdrop.className = 'devdrops-modal-backdrop';
  backdrop.hidden = true;

  const dialog = doc.createElement('div');
  dialog.className = 'devdrops-modal';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  if (title) dialog.setAttribute('aria-labelledby', titleId);
  dialog.setAttribute('tabindex', '-1');

  const header = doc.createElement('div');
  header.className = 'devdrops-modal-header';

  const heading = doc.createElement('h2');
  heading.className = 'devdrops-modal-title';
  heading.id = titleId;
  heading.textContent = title;
  header.appendChild(heading);

  let closeButton = null;
  if (showCloseButton) {
    closeButton = doc.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'devdrops-modal-close';
    closeButton.setAttribute('aria-label', 'Close dialog');
    closeButton.textContent = '×';
    closeButton.addEventListener('click', () => close('close-button'));
    header.appendChild(closeButton);
  }

  const body = doc.createElement('div');
  body.className = 'devdrops-modal-body';
  if (typeof content === 'string') {
    const p = doc.createElement('p');
    p.textContent = content; // textContent only — no HTML injection
    body.appendChild(p);
  } else {
    body.appendChild(content);
    // Any element inside the content with data-modal-close closes the modal.
    if (typeof content.querySelectorAll === 'function') {
      for (const el of content.querySelectorAll('[data-modal-close]')) {
        el.addEventListener('click', () => close('content-button'));
      }
    }
  }

  dialog.appendChild(header);
  dialog.appendChild(body);
  backdrop.appendChild(dialog);

  let open = false;
  let destroyed = false;
  let previouslyFocused = null;

  function focusableElements() {
    if (typeof dialog.querySelectorAll !== 'function') return [];
    return [...dialog.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
      (el) => !el.disabled && el.getAttribute('tabindex') !== '-1' && !el.hidden,
    );
  }

  function onKeydown(event) {
    if (!open || openStack[openStack.length - 1] !== api) return;
    if (event.key === 'Escape' && closeOnEscape) {
      event.preventDefault();
      close('escape');
    } else if (event.key === 'Tab') {
      // Focus trap: keep Tab cycling inside the dialog.
      const items = focusableElements();
      if (items.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = doc.activeElement;
      if (event.shiftKey && (active === first || active === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  backdrop.addEventListener('click', (event) => {
    if (closeOnBackdrop && event.target === backdrop) close('backdrop');
  });

  function openModal() {
    if (destroyed) throw new Error('This modal has been destroyed.');
    if (open) return;
    open = true;
    previouslyFocused = doc.activeElement ?? null;
    if (!backdrop.parentNode) doc.body.appendChild(backdrop);
    backdrop.hidden = false;
    backdrop.className = 'devdrops-modal-backdrop devdrops-modal-open';
    openStack.push(api);
    lockScroll(doc);
    if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('keydown', onKeydown, true);
    }
    const items = focusableElements();
    // Prefer the first control in the body over the × close button.
    const bodyItems = items.filter((el) => el !== closeButton);
    (bodyItems[0] ?? items[0] ?? dialog).focus();
    if (onOpen) onOpen();
  }

  function close(reason = 'programmatic') {
    if (!open) return;
    open = false;
    backdrop.hidden = true;
    backdrop.className = 'devdrops-modal-backdrop';
    const i = openStack.indexOf(api);
    if (i !== -1) openStack.splice(i, 1);
    unlockScroll(doc);
    if (typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('keydown', onKeydown, true);
    }
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      previouslyFocused.focus();
    }
    previouslyFocused = null;
    if (onClose) onClose(reason);
  }

  function destroy() {
    if (destroyed) return;
    close('destroy');
    destroyed = true;
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
  }

  const api = {
    open: openModal,
    close,
    destroy,
    isOpen: () => open,
    element: backdrop,
    dialog,
    body,
  };
  return api;
}

/**
 * A ready-made confirm dialog. Resolves true on confirm, false on
 * cancel / Escape / backdrop click / close button.
 *
 * @param {object} options
 * @param {string} [options.title='Are you sure?']
 * @param {string} [options.message='']
 * @param {string} [options.confirmText='Confirm']
 * @param {string} [options.cancelText='Cancel']
 * @param {boolean} [options.danger=false]  Red confirm button.
 */
export function confirmDialog(options = {}, deps = {}) {
  const {
    title = 'Are you sure?',
    message = '',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    danger = false,
  } = options;

  const doc = deps.document ?? globalThis.document;
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('confirmDialog needs a document — pass one via deps, or run it in a browser.');
  }

  return new Promise((resolve) => {
    const content = doc.createElement('div');
    if (message) {
      const p = doc.createElement('p');
      p.textContent = message;
      content.appendChild(p);
    }
    const actions = doc.createElement('div');
    actions.className = 'devdrops-modal-actions';

    const cancel = doc.createElement('button');
    cancel.type = 'button';
    cancel.className = 'devdrops-modal-btn';
    cancel.textContent = cancelText;

    const confirm = doc.createElement('button');
    confirm.type = 'button';
    confirm.className = danger
      ? 'devdrops-modal-btn devdrops-modal-btn-danger'
      : 'devdrops-modal-btn devdrops-modal-btn-primary';
    confirm.textContent = confirmText;

    actions.appendChild(cancel);
    actions.appendChild(confirm);
    content.appendChild(actions);

    let settled = false;
    const settle = (value, reason) => {
      if (settled) return;
      settled = true;
      modal.destroy();
      resolve(value);
      void reason;
    };

    const modal = createModal(
      {
        title,
        content,
        onClose: () => settle(false),
      },
      deps,
    );

    cancel.addEventListener('click', () => settle(false));
    confirm.addEventListener('click', () => settle(true));

    modal.open();
    // Safer default for destructive actions: focus Cancel, not Confirm.
    if (danger) cancel.focus();
  });
}
