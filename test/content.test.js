// Runs the real content script against a fake player and a fake translator.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const cue = (startTime, endTime, text) =>
  ({ startTime, endTime, text, getCueAsHTML() { return { textContent: this.text }; } });

function setup({ cues, availability = 'available', translate = async (t) => `EN<${t}>` }) {
  const track = {
    mode: 'showing', kind: 'subtitles', cues,
    removeCue(c) { this.cues = this.cues.filter((x) => x !== c); },
  };
  const app = { track, calls: [], created: 0, badge: null };
  let tick, onChange;
  const context = {
    console: { warn() {} },
    setInterval: (fn) => { tick = fn; },
    document: {
      querySelectorAll: () => [{ currentTime: 0, textTracks: [track] }],
      createElement: () => (app.badge = { style: {}, isConnected: false, remove() { this.isConnected = false; } }),
      body: { append: (b) => { b.isConnected = true; } },
    },
    chrome: { storage: { local: { get: async (d) => d }, onChanged: { addListener: (f) => { onChange = f; } } } },
    Translator: {
      availability: async () => availability,
      create: async () => {
        app.created++;
        return { translate: (t) => { app.calls.push(t); return translate(t); }, destroy() {} };
      },
    },
  };
  context.self = context;
  vm.runInNewContext(`${read('text.js')}\n${read('content.js')}`, context);
  const settle = () => new Promise((r) => setTimeout(r, 5));
  app.run = async (ticks = 3) => { await settle(); for (let i = 0; i < ticks; i++) { tick(); await settle(); } };
  app.setMode = (newValue) => onChange({ mode: { newValue } });
  return app;
}

test('shows English by default, switches mode and restores the original', async () => {
  const app = setup({ cues: [cue(1, 2, 'Hej.')] });
  await app.run();
  assert.equal(app.track.cues[0].text, 'EN<Hej.>');
  app.setMode('both');
  assert.equal(app.track.cues[0].text, 'Hej.\nEN<Hej.>');
  app.setMode('off');
  assert.equal(app.track.cues[0].text, 'Hej.');
});

test('drops duplicates that the player re-adds after a seek', async () => {
  const app = setup({ cues: [cue(1, 2, 'Hej.')] });
  await app.run();
  app.track.cues.push(cue(1, 2, 'Hej.'));
  await app.run();
  assert.equal(app.track.cues.length, 1);
  assert.equal(app.calls.length, 1);
});

for (const state of ['hidden', 'disabled']) {
  test(`does not translate its own English after subtitles were ${state}`, async () => {
    const app = setup({ cues: [cue(1, 2, 'Hej.')] });
    await app.run();
    const { cues } = app.track;
    app.track.mode = state;
    if (state === 'disabled') app.track.cues = null;
    await app.run();
    Object.assign(app.track, { mode: 'showing', cues });
    await app.run();
    assert.deepEqual(app.calls, ['Hej.']);
    assert.equal(cues[0].text, 'EN<Hej.>');
  });
}

test('gives up on a sentence that keeps failing and carries on', async () => {
  const app = setup({
    cues: [cue(1, 2, 'Trasig.'), cue(3, 4, 'Bra.')],
    translate: async (t) => { if (t === 'Trasig.') throw new Error('no'); return `EN<${t}>`; },
  });
  await app.run(12);
  assert.equal(app.calls.filter((t) => t === 'Trasig.').length, 2);
  assert.equal(app.track.cues[0].text, 'Trasig.');
  assert.equal(app.track.cues[1].text, 'EN<Bra.>');
});

test('waits for a click before downloading, and ignores a second click', async () => {
  const app = setup({ cues: [cue(1, 2, 'Hej.')], availability: 'downloadable' });
  await app.run();
  assert.equal(app.created, 0);
  const click = () => app.badge.onclick({ stopPropagation() {} });
  click();
  click();
  await app.run();
  assert.equal(app.created, 1);
  assert.equal(app.track.cues[0].text, 'EN<Hej.>');
});
