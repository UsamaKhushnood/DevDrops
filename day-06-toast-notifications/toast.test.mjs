// toast.test.mjs — tests for toast.js, run with: node --test toast.test.mjs
// Uses a small hand-rolled DOM stub so no browser or jsdom is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createToastSystem } from './toast.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.className = '';
    this.dataset = {};
    this.style = {};
    this.children = [];
    this.parentNode = null;
    this.textContent = '';
    this.type = '';
    this._attrs = {};
    this._listeners = {};
  }
  setAttribute(name, value) { this._attrs[name] = value; }
  getAttribute(name) { return this._attrs[name] ?? null; }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  removeChild(child) {
    const i = this.children.indexOf(child);
    if (i !== -1) this.children.splice(i, 1);
    child.parentNode = null;
    return child;
  }
  addEventListener(type, fn) {
    (this._listeners[type] ??= []).push(fn);
  }
  dispatch(type) {
    for (const fn of this._listeners[type] ?? []) fn();
  }
  querySelector(selector) {
    // Only what the tests need: class selectors, one level deep search.
    const wanted = selector.startsWith('.') ? selector.slice(1) : null;
    const walk = (el) => {
      for (const child of el.children) {
        if (wanted && child.className.split(' ').includes(wanted)) return child;
        const found = walk(child);
        if (found) return found;
      }
      return null;
    };
    return walk(this);
  }
}

function fakeDocument() {
  const body = new FakeElement('body');
  return {
    body,
    createElement: (tag) => new FakeElement(tag),
  };
}

function system(opts = {}) {
  const doc = fakeDocument();
  const toast = createToastSystem(opts, { document: doc });
  return { doc, toast };
}

test('creates one container with the position class and aria-live', () => {
  const { doc, toast } = system({ position: 'bottom-left' });
  toast.info('Hello');
  assert.equal(doc.body.children.length, 1);
  const box = doc.body.children[0];
  assert.ok(box.className.includes('devdrops-toast-bottom-left'));
  assert.equal(box.getAttribute('aria-live'), 'polite');
  toast.dismissAll();
});

test('each type renders its class and icon', () => {
  const { doc, toast } = system();
  const cases = [
    ['success', '✓', 'toast.success'],
    ['error', '✕', 'toast.error'],
    ['info', 'ℹ', 'toast.info'],
    ['warning', '⚠', 'toast.warning'],
  ];
  for (const [type, icon, label] of cases) {
    const id = toast[type](`${label} message`);
    assert.equal(toast.count(), 1, label);
    const el = doc.body.children[0].children[0];
    assert.ok(el.className.includes(`devdrops-toast-${type}`), label);
    assert.equal(el.querySelector('.devdrops-toast-icon').textContent, icon, label);
    toast.dismiss(id);
  }
  assert.equal(toast.count(), 0);
});

test('message is set as text, never parsed as HTML', () => {
  const { doc, toast } = system();
  toast.info('<script>alert(1)</script>');
  const el = doc.body.children[0].children[0];
  const msg = el.querySelector('.devdrops-toast-message');
  assert.equal(msg.textContent, '<script>alert(1)</script>');
  assert.equal(el.children.some((c) => c.tagName === 'SCRIPT'), false);
  toast.dismissAll();
});

test('title renders above the message', () => {
  const { doc, toast } = system();
  toast.error('Disk is full.', { title: 'Backup failed' });
  const el = doc.body.children[0].children[0];
  assert.equal(el.querySelector('.devdrops-toast-title').textContent, 'Backup failed');
  assert.equal(el.querySelector('.devdrops-toast-message').textContent, 'Disk is full.');
  toast.dismissAll();
});

test('dismiss removes the toast and returns true; unknown id returns false', () => {
  const { doc, toast } = system();
  const id = toast.info('One');
  assert.equal(toast.dismiss(999999), false);
  assert.equal(toast.dismiss(id), true);
  assert.equal(toast.count(), 0);
  assert.equal(doc.body.children[0].children.length, 0);
});

test('dismissAll clears every toast', () => {
  const { toast } = system();
  toast.info('A');
  toast.info('B');
  toast.info('C');
  assert.equal(toast.count(), 3);
  toast.dismissAll();
  assert.equal(toast.count(), 0);
});

test('maxToasts drops the oldest toast first', () => {
  const { doc, toast } = system({ maxToasts: 2 });
  const first = toast.info('First');
  toast.info('Second');
  toast.info('Third');
  assert.equal(toast.count(), 2);
  assert.equal(toast.dismiss(first), false, 'oldest should already be gone');
  const ids = doc.body.children[0].children.map((el) => el.dataset.toastId);
  assert.equal(ids.length, 2);
  toast.dismissAll();
});

test('auto-dismisses after duration, sticky toasts stay', async () => {
  const { toast } = system({ duration: 40 });
  const gone = toast.info('Short-lived');
  const sticky = toast.info('Sticky', { duration: 0 });
  await sleep(120);
  assert.equal(toast.dismiss(gone), false, 'timed-out toast should be gone');
  assert.equal(toast.count(), 1);
  assert.equal(toast.dismiss(sticky), true);
});

test('close button dismisses the toast', () => {
  const { doc, toast } = system();
  const id = toast.info('Closable');
  const el = doc.body.children[0].children[0];
  const btn = el.querySelector('.devdrops-toast-close');
  assert.ok(btn, 'close button exists');
  btn.dispatch('click');
  assert.equal(toast.count(), 0);
  assert.equal(toast.dismiss(id), false);
});

test('hover pauses the auto-dismiss timer', async () => {
  const { doc, toast } = system({ duration: 120 });
  const id = toast.info('Hover me');
  const el = doc.body.children[0].children[0];
  el.dispatch('mouseenter');
  await sleep(200);
  assert.equal(toast.count(), 1, 'still there while hovered');
  el.dispatch('mouseleave');
  await sleep(200);
  assert.equal(toast.dismiss(id), false, 'gone after hover ends and time runs out');
});

test('onDismiss callback fires with the toast id', () => {
  const { toast } = system();
  let seen = null;
  const id = toast.info('Callback', { onDismiss: (dismissedId) => { seen = dismissedId; } });
  toast.dismiss(id);
  assert.equal(seen, id);
});

test('invalid options throw clear errors', () => {
  assert.throws(() => system({ position: 'middle' }), /Invalid position/);
  assert.throws(() => system({ duration: -1 }), /duration must be a number/);
  assert.throws(() => system({ maxToasts: 0 }), /maxToasts/);
  const { toast } = system();
  assert.throws(() => toast.show(''), /non-empty string/);
  assert.throws(() => toast.show('x', { type: 'sparkle' }), /Invalid type/);
  assert.throws(() => toast.show('x', { duration: -5 }), /duration must be a number/);
});
