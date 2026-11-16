const KANJI_RUN = /[㐀-鿿々]+/u;
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Split a written word into [text, reading] segments so readings sit only over kanji
// (e.g. 食べる/たべる → [['食','た'],['べる']]). Falls back to one segment for the whole word.
export function furiganaSegments(written, reading) {
  const parts = written.match(/[㐀-鿿々]+|[^㐀-鿿々]+/gu) ?? [];
  if (!reading || !parts.some(part => KANJI_RUN.test(part))) return [[written]];
  const pattern = parts.map(part => KANJI_RUN.test(part) ? '(.+?)' : `(${escape(part)})`).join('');
  const match = reading.match(new RegExp(`^${pattern}$`, 'u'));
  if (!match) return [[written, reading]];
  return parts.map((part, index) => KANJI_RUN.test(part) ? [part, match[index + 1]] : [part]);
}

export function renderFurigana(target, written, reading) {
  target.replaceChildren(...furiganaSegments(written, reading).map(([text, kana]) => {
    if (!kana) return document.createTextNode(text);
    const ruby = document.createElement('ruby');
    const rt = document.createElement('rt');
    rt.textContent = kana;
    ruby.append(text, rt);
    return ruby;
  }));
}
