// modal.test.mjs — tests for modal.js, run with: node --test modal.test.mjs
// Uses a small hand-rolled DOM stub so no browser or jsdom is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createModal, confirmDialog } from './modal.js';

class FakeElement {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.className = '';
    this.dataset = {};
    this.style = {};
    this.children = [];
    this.parentNode = null;
    this.textContent = '';
    this.type = '';
    this.id = '';
    this.hidden = false;
    this.disabled = false;
    this._attrs = {};
    this._listeners = {};
  }
  setAttribute(name, value) { this._attrs[name] = String(value); }
  getAttribute(name) { return this._attrs[name] ?? null; }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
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
  addEventListener(type, fn) { (this._listeners[type] ??= []).push(fn); }
  removeEventListener(type, fn) {
    this._listeners[type] = (this._listeners[type] ?? []).filter((f) => f !== fn);
  }
  dispatch(type, event = {}) {
    const ev = { target: this, preventDefault() { this.defaultPrevented = true; }, ...event };
    for (const fn of [...(this._listeners[type] ?? [])]) fn(ev);
    return ev;
  }
  click() { this.dispatch('click'); }
  focus() { this.ownerDocument.activeElement = this; }
  querySelectorAll(selector) {
    const parts = selector.split(',').map((s) => s.trim());
    const matches = (el) => parts.some((part) => {
      if (part === '[data-modal-close]') return el.getAttribute('data-modal-close') !== null;
      if (part.startsWith('[tabindex]')) return el.getAttribute('tabindex') !== null && el.getAttribute('tabindex') !== '-1';
      const tag = part.match(/^[a-z]+/i)?.[0]?.toUpperCase();
      if (tag && el.tagName !== tag) return false;
      if (part.includes('[href]') && el.getAttribute('href') === null) return false;
      if (part.includes(':not([disabled])') && el.disabled) return false;
      return Boolean(tag);
    });
    const found = [];
    const walk = (el) => {
      for (const child of el.children) {
        if (matches(child)) found.push(child);
        walk(child);
      }
    };
    walk(this);
    return found;
  }
  findByClass(cls) {
    if (this.className.split(' ').includes(cls)) return this;
    for (const child of this.children) {
      const found = child.findByClass(cls);
      if (found) return found;
    }
    return null;
  }
  findAllByClass(cls, out = []) {
    if (this.className.split(' ').includes(cls)) out.push(this);
    for (const child of this.children) child.findAllByClass(cls, out);
    return out;
  }
}

function fakeDocument() {
  const doc = {
    activeElement: null,
    _listeners: {},
    createElement(tag) { return new FakeElement(tag, doc); },
    addEventListener(type, fn) { (doc._listeners[type] ??= []).push(fn); },
    removeEventListener(type, fn) {
      doc._listeners[type] = (doc._listeners[type] ?? []).filter((f) => f !== fn);
    },
    keydown(event) {
      const ev = { preventDefault() { this.defaultPrevented = true; }, ...event };
      for (const fn of [...(doc._listeners.keydown ?? [])]) fn(ev);
      return ev;
    },
  };
  doc.body = new FakeElement('body', doc);
  return doc;
}

test('open renders dialog with role, aria-modal and labelledby; string content is text', () => {
  const doc = fakeDocument();
  const modal = createModal({ title: 'Settings', content: '<b>not html</b>' }, { document: doc });
  modal.open();
  assert.equal(modal.isOpen(), true);
  assert.equal(doc.body.children.length, 1);
  assert.equal(modal.dialog.getAttribute('role'), 'dialog');
  assert.equal(modal.dialog.getAttribute('aria-modal'), 'true');
  const labelledBy = modal.dialog.getAttribute('aria-labelledby');
  assert.ok(labelledBy);
  assert.equal(modal.element.findByClass('devdrops-modal-title').id, labelledBy);
  assert.equal(modal.body.children[0].textContent, '<b>not html</b>');
  modal.destroy();
});

test('open locks body scroll and close restores it and returns focus', () => {
  const doc = fakeDocument();
  const opener = doc.createElement('button');
  doc.body.appendChild(opener);
  opener.focus();
  doc.body.style.overflow = 'auto';
  const reasons = [];
  const modal = createModal(
    { title: 'Hi', content: 'x', onClose: (r) => reasons.push(r) },
    { document: doc },
  );
  modal.open();
  assert.equal(doc.body.style.overflow, 'hidden');
  assert.notEqual(doc.activeElement, opener);
  modal.close();
  assert.equal(doc.body.style.overflow, 'auto');
  assert.equal(doc.activeElement, opener);
  assert.deepEqual(reasons, ['programmatic']);
  modal.destroy();
});

test('Escape closes, and closeOnEscape:false ignores it', () => {
  const doc = fakeDocument();
  const a = createModal({ title: 'A', content: 'x' }, { document: doc });
  a.open();
  doc.keydown({ key: 'Escape' });
  assert.equal(a.isOpen(), false);
  a.destroy();

  const b = createModal({ title: 'B', content: 'x', closeOnEscape: false }, { document: doc });
  b.open();
  doc.keydown({ key: 'Escape' });
  assert.equal(b.isOpen(), true);
  b.destroy();
});

test('backdrop click closes only when the backdrop itself is clicked', () => {
  const doc = fakeDocument();
  const modal = createModal({ title: 'Hi', content: 'x' }, { document: doc });
  modal.open();
  modal.element.dispatch('click', { target: modal.dialog });
  assert.equal(modal.isOpen(), true);
  modal.element.dispatch('click', { target: modal.element });
  assert.equal(modal.isOpen(), false);
  modal.destroy();
});

test('closeOnBackdrop:false and the × button', () => {
  const doc = fakeDocument();
  const modal = createModal(
    { title: 'Hi', content: 'x', closeOnBackdrop: false },
    { document: doc },
  );
  modal.open();
  modal.element.dispatch('click', { target: modal.element });
  assert.equal(modal.isOpen(), true);
  modal.element.findByClass('devdrops-modal-close').click();
  assert.equal(modal.isOpen(), false);
  modal.destroy();
});

test('Tab is trapped: wraps from last to first and Shift+Tab from first to last', () => {
  const doc = fakeDocument();
  const content = doc.createElement('div');
  const first = doc.createElement('button');
  const last = doc.createElement('button');
  content.appendChild(first);
  content.appendChild(last);
  const modal = createModal({ title: 'Form', content }, { document: doc });
  modal.open();
  assert.equal(doc.activeElement, first); // first body control, not the ×
  last.focus();
  const ev = doc.keydown({ key: 'Tab', shiftKey: false });
  assert.equal(ev.defaultPrevented, true);
  // Focusable order: × (header), first, last — wrap goes to the ×.
  assert.equal(doc.activeElement, modal.element.findByClass('devdrops-modal-close'));
  const ev2 = doc.keydown({ key: 'Tab', shiftKey: true });
  assert.equal(ev2.defaultPrevented, true);
  assert.equal(doc.activeElement, last);
  modal.destroy();
});

test('data-modal-close elements inside content close the modal', () => {
  const doc = fakeDocument();
  const content = doc.createElement('div');
  const done = doc.createElement('button');
  done.setAttribute('data-modal-close', '');
  content.appendChild(done);
  const modal = createModal({ title: 'Hi', content }, { document: doc });
  modal.open();
  done.click();
  assert.equal(modal.isOpen(), false);
  modal.destroy();
});

test('stacked modals: Escape closes only the topmost, scroll stays locked', () => {
  const doc = fakeDocument();
  const bottom = createModal({ title: 'Bottom', content: 'x' }, { document: doc });
  const top = createModal({ title: 'Top', content: 'y' }, { document: doc });
  bottom.open();
  top.open();
  doc.keydown({ key: 'Escape' });
  assert.equal(top.isOpen(), false);
  assert.equal(bottom.isOpen(), true);
  assert.equal(doc.body.style.overflow, 'hidden');
  doc.keydown({ key: 'Escape' });
  assert.equal(bottom.isOpen(), false);
  assert.equal(doc.body.style.overflow, '');
  bottom.destroy();
  top.destroy();
});

test('destroy removes the element and reopening throws', () => {
  const doc = fakeDocument();
  const modal = createModal({ title: 'Hi', content: 'x' }, { document: doc });
  modal.open();
  modal.destroy();
  assert.equal(doc.body.children.length, 0);
  assert.throws(() => modal.open(), /destroyed/);
});

test('invalid options throw', () => {
  const doc = fakeDocument();
  assert.throws(() => createModal({ title: 42 }, { document: doc }), /title/);
  assert.throws(() => createModal({ content: 42 }, { document: doc }), /content/);
  assert.throws(() => createModal({ title: 'x' }, { document: null }), /document/);
});

test('confirmDialog resolves true on confirm and cleans up', async () => {
  const doc = fakeDocument();
  const promise = confirmDialog(
    { title: 'Delete?', message: 'Sure?', confirmText: 'Delete', danger: true },
    { document: doc },
  );
  const buttons = doc.body.findAllByClass('devdrops-modal-btn');
  assert.equal(buttons.length, 2);
  // Danger dialogs focus Cancel first.
  assert.equal(doc.activeElement.textContent, 'Cancel');
  buttons.find((b) => b.textContent === 'Delete').click();
  assert.equal(await promise, true);
  assert.equal(doc.body.children.length, 0);
  assert.equal(doc.body.style.overflow, '');
});

test('confirmDialog resolves false on cancel and on Escape', async () => {
  const doc = fakeDocument();
  const p1 = confirmDialog({ message: 'Sure?' }, { document: doc });
  doc.body.findAllByClass('devdrops-modal-btn')
    .find((b) => b.textContent === 'Cancel').click();
  assert.equal(await p1, false);

  const p2 = confirmDialog({ message: 'Sure?' }, { document: doc });
  doc.keydown({ key: 'Escape' });
  assert.equal(await p2, false);
  assert.equal(doc.body.children.length, 0);
});
