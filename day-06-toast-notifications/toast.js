// toast.js — dependency-free toast notifications for the browser.
// Zero dependencies, no build step. Works as an ES module in the browser
// and in Node (pass a document — see the tests).
//
// Usage (browser):
//   import { createToastSystem } from './toast.js';
//   const toast = createToastSystem({ position: 'bottom-right' });
//   toast.success('Profile saved.');
//   toast.error('Could not reach the server.', { duration: 6000 });
//   toast.info('New version available.', { title: 'Update' });

const ICONS = {
  success: '✓',
  error: '✕',
  info: 'ℹ',
  warning: '⚠',
};

const VALID_TYPES = ['success', 'error', 'info', 'warning'];

const VALID_POSITIONS = [
  'top-right',
  'top-left',
  'bottom-right',
  'bottom-left',
  'top-center',
  'bottom-center',
];

const DEFAULTS = {
  position: 'top-right',
  duration: 4000, // ms; 0 = sticky until dismissed
  dismissible: true,
  maxToasts: 5,
  pauseOnHover: true,
};

let nextId = 1;

export function createToastSystem(options = {}, deps = {}) {
  const config = { ...DEFAULTS, ...options };
  if (!VALID_POSITIONS.includes(config.position)) {
    throw new Error(`Invalid position "${config.position}". Use one of: ${VALID_POSITIONS.join(', ')}`);
  }
  if (typeof config.duration !== 'number' || config.duration < 0) {
    throw new Error('duration must be a number >= 0');
  }
  if (!Number.isInteger(config.maxToasts) || config.maxToasts < 1) {
    throw new Error('maxToasts must be an integer >= 1');
  }

  const doc = deps.document ?? globalThis.document;
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('createToastSystem needs a document — pass one via deps, or run it in a browser.');
  }
  const setTimeoutFn = deps.setTimeout ?? globalThis.setTimeout;
  const clearTimeoutFn = deps.clearTimeout ?? globalThis.clearTimeout;

  const toasts = new Map(); // id -> { el, timer, remaining, startedAt, duration }
  let container = null;

  function getContainer() {
    if (container) return container;
    container = doc.createElement('div');
    container.className = `devdrops-toast-container devdrops-toast-${config.position}`;
    container.setAttribute('aria-live', 'polite');
    doc.body.appendChild(container);
    return container;
  }

  function clearTimer(entry) {
    if (entry.timer !== null) {
      clearTimeoutFn(entry.timer);
      entry.timer = null;
    }
  }

  function startTimer(entry) {
    if (entry.duration <= 0) return; // sticky
    entry.startedAt = Date.now();
    entry.timer = setTimeoutFn(() => dismiss(entry.id), entry.remaining);
  }

  function show(message, opts = {}) {
    if (typeof message !== 'string' || message.trim() === '') {
      throw new Error('Toast message must be a non-empty string.');
    }
    const type = opts.type ?? 'info';
    if (!VALID_TYPES.includes(type)) {
      throw new Error(`Invalid type "${type}". Use one of: ${VALID_TYPES.join(', ')}`);
    }
    const duration = opts.duration ?? config.duration;
    if (typeof duration !== 'number' || duration < 0) {
      throw new Error('duration must be a number >= 0');
    }

    const box = getContainer();

    // Enforce the cap: drop the oldest toast first.
    while (box.children.length >= config.maxToasts) {
      const oldest = box.children[0];
      dismiss(Number(oldest.dataset.toastId));
    }

    const id = nextId++;
    const el = doc.createElement('div');
    el.className = `devdrops-toast devdrops-toast-${type}`;
    el.setAttribute('role', 'status');
    el.dataset.toastId = String(id);

    const icon = doc.createElement('span');
    icon.className = 'devdrops-toast-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = ICONS[type];

    const body = doc.createElement('div');
    body.className = 'devdrops-toast-body';
    if (opts.title) {
      const title = doc.createElement('strong');
      title.className = 'devdrops-toast-title';
      title.textContent = opts.title;
      body.appendChild(title);
    }
    const text = doc.createElement('span');
    text.className = 'devdrops-toast-message';
    text.textContent = message; // textContent, never innerHTML — no HTML injection
    body.appendChild(text);

    el.appendChild(icon);
    el.appendChild(body);

    if (opts.dismissible ?? config.dismissible) {
      const close = doc.createElement('button');
      close.type = 'button';
      close.className = 'devdrops-toast-close';
      close.setAttribute('aria-label', 'Dismiss notification');
      close.textContent = '×';
      close.addEventListener('click', () => dismiss(id));
      el.appendChild(close);
    }

    if (duration > 0) {
      const bar = doc.createElement('span');
      bar.className = 'devdrops-toast-progress';
      bar.style.animationDuration = `${duration}ms`;
      el.appendChild(bar);
    }

    const entry = { id, el, timer: null, remaining: duration, startedAt: 0, duration };
    toasts.set(id, entry);

    if (config.pauseOnHover && duration > 0) {
      el.addEventListener('mouseenter', () => {
        clearTimer(entry);
        entry.remaining = Math.max(0, entry.remaining - (Date.now() - entry.startedAt));
      });
      el.addEventListener('mouseleave', () => {
        if (toasts.has(id)) startTimer(entry);
      });
    }

    box.appendChild(el);
    startTimer(entry);

    if (typeof opts.onDismiss === 'function') entry.onDismiss = opts.onDismiss;
    return id;
  }

  function dismiss(id) {
    const entry = toasts.get(id);
    if (!entry) return false;
    clearTimer(entry);
    toasts.delete(id);
    if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
    if (typeof entry.onDismiss === 'function') entry.onDismiss(id);
    return true;
  }

  function dismissAll() {
    [...toasts.keys()].forEach(dismiss);
  }

  return {
    show,
    success: (message, opts = {}) => show(message, { ...opts, type: 'success' }),
    error: (message, opts = {}) => show(message, { ...opts, type: 'error' }),
    info: (message, opts = {}) => show(message, { ...opts, type: 'info' }),
    warning: (message, opts = {}) => show(message, { ...opts, type: 'warning' }),
    dismiss,
    dismissAll,
    count: () => toasts.size,
    config: { ...config },
  };
}

// Browser global for non-module use: <script src="toast.js"></script>
// then window.DevDropsToast.createToastSystem(...)
if (typeof globalThis.window !== 'undefined') {
  globalThis.DevDropsToast = { createToastSystem };
}
