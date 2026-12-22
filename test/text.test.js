const test = require('node:test');
const assert = require('node:assert/strict');
const { splitSpeakers, splitLike, wrap, groupSentences } = require('../text.js');

const sub = (startTime, endTime, plain) => ({ cue: { startTime, endTime }, plain });
const joined = (...subs) => groupSentences(subs).map((g) => g.map((u) => u.plain));

test('joins a sentence that runs over two subtitles', () => {
  assert.deepEqual(joined(sub(0, 2, 'Jag tror att vi'), sub(2, 4, 'måste åka hem.'), sub(4, 5, 'Kom nu.')),
    [['Jag tror att vi', 'måste åka hem.'], ['Kom nu.']]);
});

test('keeps dialogue, signs and long pauses apart', () => {
  assert.equal(joined(sub(0, 1, '-Hej\n-Hej'), sub(1, 2, 'du')).length, 2);
  assert.equal(joined(sub(0, 1, 'HELSINGFORS'), sub(1, 2, 'Vi väntar')).length, 2);
  assert.equal(joined(sub(0, 1, 'Vi väntar'), sub(9, 10, 'på dig')).length, 2);
});

test('treats a subtitle cut at a segment border as one', () => {
  const [[unit]] = groupSentences([sub(0, 1, 'Ledarskap.'), sub(1, 2, 'Ledarskap.')]);
  assert.equal(unit.cues.length, 2);
});

test('splits speakers but joins wrapped lines', () => {
  assert.deepEqual(splitSpeakers('Se till att\nge order'), ['Se till att ge order']);
  assert.deepEqual(splitSpeakers('-Hej\n-Nej'), ['-Hej', '-Nej']);
});

test('splits English without losing words or leaving a subtitle empty', () => {
  const text = 'I think we have to go home before it gets dark.';
  const parts = splitLike(text, [20, 30]);
  assert.equal(parts.length, 2);
  assert.equal(parts.join(' '), text);
  assert.deepEqual(splitLike('Leadership.', [5, 5]), ['Leadership.', 'Leadership.']);
});

test('wraps long text into even lines that never exceed 42 characters', () => {
  assert.equal(wrap('Short line.'), 'Short line.');
  assert.equal(wrap(''), '');
  const texts = [
    'This English line is clearly longer than forty-two characters.',
    'Well, if we do not leave right now then the whole company will be stuck out here in the forest until the morning.',
    'Yes, but the commander has already told everyone that nobody is allowed to leave before the exercise is over, no matter what.',
  ];
  for (const text of texts) {
    const lines = wrap(text).split('\n');
    assert.equal(lines.join(' '), text);
    assert.ok(lines.every((l) => l.length <= 42), lines.join(' | '));
    assert.ok(lines.length <= Math.ceil(text.length / 42) + 1);
  }
  assert.equal(wrap(texts[0]).split('\n').length, 2);
});
