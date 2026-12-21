# Modal Dialog

Dependency-free accessible modal dialog for the browser. No build step, no framework, no dependencies — just two files. Includes a promise-based confirm dialog for "Are you sure?" moments.

## Files

| File | What it is |
|------|-----------|
| `modal.js` | The modal system (ES module) |
| `modal.css` | All styling, including dark mode and reduced-motion support |
| `demo.html` | Interactive demo — open it in a browser and click around |
| `modal.test.mjs` | 12 tests, run with `node --test modal.test.mjs` (no browser needed) |

## Usage

```html
<link rel="stylesheet" href="modal.css">
<script type="module">
  import { createModal, confirmDialog } from './modal.js';

  const modal = createModal({
    title: 'Settings',
    content: 'Hello! Press Escape or click outside to close.',
    onClose: (reason) => console.log('closed via', reason),
  });
  modal.open();

  // Confirm dialog — resolves true/false:
  if (await confirmDialog({
    title: 'Delete this project?',
    message: 'This cannot be undone.',
    confirmText: 'Delete',
    danger: true, // red button, and Cancel gets focus first
  })) {
    // user confirmed
  }
</script>
```

Content can also be a DOM element, which is how you build forms. Any element inside it with a `data-modal-close` attribute closes the modal when clicked:

```js
const content = document.createElement('div');
content.innerHTML = `
  <p><label>Name <input type="text"></label></p>
  <button data-modal-close>Done</button>`;
createModal({ title: 'Edit profile', content }).open();
```

String content is always inserted as **text**, never HTML, so user input can't inject markup.

## API

### `createModal(options)`

| Option | Default | What it does |
|--------|---------|--------------|
| `title` | `''` | Heading text; wired up as `aria-labelledby` |
| `content` | `''` | String (inserted as text) or a DOM element |
| `closeOnBackdrop` | `true` | Clicking the backdrop closes the modal |
| `closeOnEscape` | `true` | Pressing Escape closes the modal |
| `showCloseButton` | `true` | Show the × button in the header |
| `onOpen` | — | Called after the modal opens |
| `onClose` | — | Called with the close reason: `escape`, `backdrop`, `close-button`, `content-button`, `programmatic`, or `destroy` |

Returns `{ open, close, destroy, isOpen, element, dialog, body }`.

### `confirmDialog(options)`

| Option | Default | What it does |
|--------|---------|--------------|
| `title` | `'Are you sure?'` | Heading text |
| `message` | `''` | Body text (inserted as text) |
| `confirmText` | `'Confirm'` | Confirm button label |
| `cancelText` | `'Cancel'` | Cancel button label |
| `danger` | `false` | Red confirm button; focus starts on Cancel |

Returns a `Promise<boolean>` — `true` only if the user clicks confirm. Cancel, Escape, backdrop click and the × button all resolve `false`, and the dialog cleans itself up either way.

## Accessibility

- `role="dialog"`, `aria-modal="true"`, `aria-labelledby` pointing at the title
- **Focus trap** — Tab and Shift+Tab cycle inside the dialog
- Focus moves into the dialog on open (first body control, not the ×) and **returns to the opener** on close
- Body scroll is locked while any modal is open, and restored after
- Stacked modals work: only the topmost answers Escape/Tab
- Respects `prefers-reduced-motion` and `prefers-color-scheme: dark`

## Tests

```bash
node --test modal.test.mjs
```

12 tests covering rendering/ARIA, scroll lock, focus return, Escape, backdrop clicks, the focus trap, `data-modal-close`, stacking, destroy, and the confirm dialog resolving both ways. They use a small hand-rolled DOM stub, so no browser or jsdom is needed.
