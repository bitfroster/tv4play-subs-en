// TV4 Play uses Shaka Player, which puts subtitles in a native TextTrack well
// ahead of playback. We translate each cue early and rewrite its text in place.
(() => {
  const { splitSpeakers, splitLike, wrap, isOpen, groupSentences } = SubText;
  const PAIR = { sourceLanguage: 'sv', targetLanguage: 'en' };
  const SCAN_MS = 300;
  const WAIT_FOR_REST_S = 5; // how late we may wait for the end of a sentence
  const MAX_TRIES = 2; // then leave that sentence in Swedish

  let mode = 'en'; // 'en' | 'both' | 'off'
  let translator = null;
  let starting = false;
  let working = false;
  let badge = null;

  // track -> Map(cue -> { raw, plain }). Strong references on purpose: a cue
  // forgotten while still in its track would be mistaken for a new one and its
  // English translated again.
  const sources = new Map();
  const translations = new Map(); // sentence key -> English, one entry per subtitle
  const failures = new Map(); // sentence key -> failed attempts

  async function translateOne(text) {
    const out = [];
    for (const part of splitSpeakers(text)) {
      const [, dash, body] = part.match(/^([-–—]\s*)?(.*)$/s);
      out.push((dash || '') + (body ? await translator.translate(body) : ''));
    }
    return out.map(wrap).join('\n');
  }

  async function translateSentence(texts) {
    if (texts.length === 1) return [await translateOne(texts[0])];
    const flat = texts.map((t) => t.replace(/\s+/g, ' '));
    const english = await translator.translate(flat.join(' '));
    return splitLike(english, flat.map((t) => t.length)).map(wrap);
  }

  function render(cue, raw, english) {
    // The player draws cue text literally, so no markup or escaping here.
    let text = raw;
    if (english && mode === 'en') text = english;
    if (english && mode === 'both') text = `${raw}\n${english}`;
    if (cue.text !== text) cue.text = text;
  }

  function subtitleTracks() {
    return [...document.querySelectorAll('video')].flatMap((video) =>
      [...video.textTracks]
        .filter((track) => /subtitles|captions/.test(track.kind))
        .map((track) => ({ video, track })));
  }

  // Refresh what we know about a track's cues; returns them sorted by time.
  function readCues(track) {
    const known = sources.get(track);
    const current = new Map();
    const seen = new Set();
    for (const cue of [...track.cues]) {
      const source = known?.get(cue) ||
        { raw: cue.text, plain: cue.getCueAsHTML().textContent.trim() };
      // Shaka skips re-adding a cue only if its text matches, and we changed
      // the text, so drop the duplicates it may add after a seek.
      const key = `${cue.startTime}|${cue.endTime}|${source.raw}`;
      if (seen.has(key)) { track.removeCue(cue); continue; }
      seen.add(key);
      current.set(cue, source);
    }
    sources.set(track, current);
    return [...current].map(([cue, { plain }]) => ({ cue, plain }))
      .sort((a, b) => a.cue.startTime - b.cue.startTime);
  }

  // Show every translation we have; returns the sentences still to do, soonest first.
  function scan() {
    const tracks = subtitleTracks();
    const onPage = new Set(tracks.map(({ track }) => track));
    for (const track of sources.keys()) if (!onPage.has(track)) sources.delete(track);

    const pending = [];
    for (const { video, track } of tracks) {
      if (!track.cues) continue; // disabled: keep our notes, its cues may come back
      const groups = groupSentences(readCues(track));
      const source = sources.get(track);
      groups.forEach((group, i) => {
        const texts = group.map((unit) => unit.plain);
        const key = JSON.stringify(texts);
        const english = translations.get(key);
        group.forEach((unit, j) =>
          unit.cues.forEach((cue) => render(cue, source.get(cue).raw, english?.[j])));

        const start = group[0].start;
        const mayGrow = i === groups.length - 1 && isOpen(texts.at(-1)) &&
          start - video.currentTime > WAIT_FOR_REST_S;
        const wanted = track.mode === 'showing' && group.at(-1).end >= video.currentTime;
        if (wanted && !english && !mayGrow && (failures.get(key) || 0) < MAX_TRIES) {
          pending.push({ key, texts, start });
        }
      });
    }
    return pending.sort((a, b) => a.start - b.start);
  }

  async function tick() {
    const next = scan()[0];
    if (!next || mode === 'off' || working) return;
    if (!translator) return startTranslator();
    working = true;
    let job = next;
    try {
      // Rescan after each sentence so a seek immediately changes what comes first.
      for (; job && mode !== 'off'; job = scan()[0]) {
        translations.set(job.key, await translateSentence(job.texts));
      }
    } catch (err) {
      console.warn('[tv4-subs-en] translation failed', job.texts, err);
      failures.set(job.key, (failures.get(job.key) || 0) + 1);
      translator.destroy();
      translator = null; // the next tick starts a fresh one
    } finally {
      working = false;
    }
  }

  async function startTranslator() {
    if (starting) return;
    starting = true; // stays true on failure, so we wait for a click to retry
    if (!('Translator' in self)) {
      return showBadge('English subtitles need desktop Chrome 138 or newer');
    }
    try {
      const state = await Translator.availability(PAIR);
      if (state === 'unavailable') return showBadge('Swedish to English is not available in this browser');
      if (state === 'available') return await createTranslator();
      // Chrome only allows the model download after a user gesture.
      showBadge('Click to download Swedish → English translation', createTranslator);
    } catch (err) {
      failed(err);
    }
  }

  async function createTranslator() {
    if (badge?.isConnected) showBadge('Starting translation…'); // and no second click
    try {
      translator = await Translator.create({
        ...PAIR,
        monitor: (m) => m.addEventListener('downloadprogress', (e) =>
          showBadge(`Downloading translation: ${Math.round(e.loaded * 100)}%`)),
      });
      hideBadge();
      starting = false;
    } catch (err) {
      failed(err);
    }
  }

  function failed(err) {
    console.warn('[tv4-subs-en] could not start the translator', err);
    showBadge('Translation could not start. Click to retry', createTranslator);
  }

  function showBadge(text, onClick) {
    if (!badge) {
      badge = document.createElement('button');
      badge.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647;padding:10px 14px;' +
        'border:0;border-radius:8px;background:#fff;color:#111;font:14px system-ui;cursor:pointer';
    }
    badge.textContent = text;
    badge.onclick = onClick ? (e) => { e.stopPropagation(); onClick(); } : hideBadge;
    (document.fullscreenElement || document.body).append(badge);
  }

  function hideBadge() {
    badge?.remove();
  }

  chrome.storage.local.get({ mode }).then((saved) => {
    mode = saved.mode;
    setInterval(tick, SCAN_MS);
  });
  chrome.storage.onChanged.addListener((changes) => {
    if (!changes.mode) return;
    mode = changes.mode.newValue;
    if (mode === 'off') hideBadge();
    scan();
  });
})();
