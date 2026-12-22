// Pure text logic: no DOM or Chrome APIs, so test/text.test.js can run it in Node.
const SubText = (() => {
  const MAX_GAP_S = 2; // a longer pause means a new sentence
  const MAX_JOINED = 4; // subtitles per sentence
  const MAX_LINE = 42;

  // Join wrapped lines into one sentence, but keep "- Hi / - Hello" dialogue apart.
  const splitSpeakers = (text) =>
    text.split('\n').map((l) => l.trim()).filter(Boolean).reduce((parts, line) => {
      if (!parts.length || /^[-–—]/.test(line)) parts.push(line);
      else parts[parts.length - 1] += ' ' + line;
      return parts;
    }, []);

  // Cut text at the word gap nearest to target, preferring one after punctuation.
  function cut(text, target) {
    let best = null;
    for (const m of text.matchAll(/\s+/g)) {
      const bonus = /[,.;:!?]/.test(text[m.index - 1]) ? text.length * 0.12 : 0;
      const score = Math.abs(m.index - target) - bonus;
      if (!best || score < best.score) best = { score, at: m.index };
    }
    return best ? [text.slice(0, best.at), text.slice(best.at).trim()] : [text, ''];
  }

  // Spread the English over the subtitles in proportion to the Swedish.
  function splitLike(text, lengths) {
    const parts = [];
    let rest = text.trim();
    let left = lengths.reduce((a, b) => a + b, 0);
    for (const length of lengths.slice(0, -1)) {
      const [head, tail] = cut(rest, rest.length * (length / left));
      parts.push(head);
      rest = tail;
      left -= length;
    }
    parts.push(rest);
    // Too few English words to go round: show the whole sentence throughout.
    return parts.every(Boolean) ? parts : lengths.map(() => text.trim());
  }

  // Fill lines up to width; only a single word longer than that can exceed it.
  function fill(words, width) {
    const lines = [];
    for (const word of words) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && longer.length <= width) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    return lines;
  }

  // As few lines as fit in MAX_LINE, made as even in length as possible.
  function wrap(text) {
    const words = text.split(/\s+/).filter(Boolean);
    const count = fill(words, MAX_LINE).length;
    let width = Math.min(MAX_LINE, Math.ceil(text.length / Math.max(count, 1)));
    while (width < MAX_LINE && fill(words, width).length > count) width++;
    return fill(words, width).join('\n');
  }

  // Does the sentence in subtitle a carry on in subtitle b?
  function continues(a, b) {
    if (b.start - a.end > MAX_GAP_S) return false;
    if (/^[-–—]/m.test(a.plain) || /^[-–—]/m.test(b.plain)) return false;
    const isSign = (t) => t === t.toUpperCase(); // on-screen text in capitals
    if (isSign(a.plain) || isSign(b.plain)) return false;
    return isOpen(a.plain) || /^(…|\.\.\.)?\p{Ll}/u.test(b.plain);
  }
  const isOpen = (text) => !/[.!?:…]["'”’»)]*$/.test(text);

  // cues: [{ cue, plain }] sorted by start time. Returns sentences, each a list of
  // subtitles: [[{ plain, cues, start, end }]]
  function groupSentences(cues) {
    // TV4 cuts a subtitle in two at stream segment borders: undo that first.
    const units = [];
    for (const { cue, plain } of cues) {
      if (!plain) continue;
      const last = units.at(-1);
      if (last && last.plain === plain && cue.startTime - last.end < 0.1) {
        last.cues.push(cue);
        last.end = cue.endTime;
      } else {
        units.push({ plain, cues: [cue], start: cue.startTime, end: cue.endTime });
      }
    }
    const groups = [];
    for (const unit of units) {
      const group = groups.at(-1);
      if (group && group.length < MAX_JOINED && continues(group.at(-1), unit)) group.push(unit);
      else groups.push([unit]);
    }
    return groups;
  }

  return { splitSpeakers, splitLike, wrap, isOpen, groupSentences };
})();

if (typeof module !== 'undefined') module.exports = SubText;
