# Toast Notifications

Dependency-free toast notifications for the browser. No build step, no framework, no dependencies — just two files.

## Files

| File | What it is |
|------|-----------|
| `toast.js` | The toast system (ES module, also exposes `window.DevDropsToast` for plain scripts) |
| `toast.css` | All styling, including slide-in animation and progress bar |
| `demo.html` | Interactive demo — open it in a browser and click around |
| `toast.test.mjs` | 12 tests, run with `node --test toast.test.mjs` (no browser needed) |

## Usage

```html
<link rel="stylesheet" href="toast.css">
<script type="module">
  import { createToastSystem } from './toast.js';

  const toast = createToastSystem({ position: 'bottom-right' });

  toast.success('Profile saved.');
  toast.error('Could not reach the server.', { duration: 6000 });
  toast.info('New version available.', { title: 'Update' });
  toast.warning('Storage is 90% full.', { duration: 0 }); // sticky
</script>
```

Or without modules:

```html
<link rel="stylesheet" href="toast.css">
<script src="toast.js"></script>
<script>
  const toast = DevDropsToast.createToastSystem();
  toast.success('It works.');
</script>
```

## API

### `createToastSystem(options)`

| Option | Default | What it does |
|--------|---------|--------------|
| `position` | `'top-right'` | `top-right`, `top-left`, `bottom-right`, `bottom-left`, `top-center`, `bottom-center` |
| `duration` | `4000` | Auto-dismiss after this many ms. `0` = sticky until dismissed |
| `dismissible` | `true` | Show a close (×) button on each toast |
| `maxToasts` | `5` | Maximum visible toasts — the oldest is removed first |
| `pauseOnHover` | `true` | Hovering a toast pauses its auto-dismiss timer |

### Methods

| Method | What it does |
|--------|--------------|
| `toast.show(message, options)` | Show a toast (default type `info`) |
| `toast.success(message, options)` | Green toast |
| `toast.error(message, options)` | Red toast |
| `toast.info(message, options)` | Blue toast |
| `toast.warning(message, options)` | Amber toast |
| `toast.dismiss(id)` | Remove one toast by the id `show()` returned (`true` if it existed) |
| `toast.dismissAll()` | Remove all toasts |
| `toast.count()` | How many toasts are currently visible |

Per-toast options: `type`, `duration`, `title`, `dismissible`, `onDismiss(id)`.

```js
const id = toast.info('Uploading…', { duration: 0, title: 'Backup' });
// …later
toast.dismiss(id);
```

## Details

- **Safe by default** — messages are set with `textContent`, so `<script>` in a message is shown as text, never run.
- **Accessible** — the container uses `aria-live="polite"` and each toast has `role="status"`; the close button has an `aria-label`.
- **Pause on hover** — the auto-dismiss timer (and progress bar) pause while the pointer is over a toast.
- **Reduced motion** — the slide-in animation and progress bar are disabled when the user prefers reduced motion.

## Tests

```bash
node --test toast.test.mjs
# 12 tests: types, icons, HTML safety, titles, dismiss, maxToasts,
# auto-dismiss, sticky toasts, close button, hover pause, callbacks, validation
```

## Demo

Open `demo.html` in any browser — no server needed. Try the buttons, switch positions, and hover a toast to pause its timer.
