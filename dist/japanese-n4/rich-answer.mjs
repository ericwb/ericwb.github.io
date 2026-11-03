function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = value;
  return node;
}

function appendSegments(target, segments) {
  for (const segment of segments) {
    if (typeof segment === 'string') {target.append(document.createTextNode(segment)); continue;}
    if (segment.ruby != null) {
      const ruby = element('ruby', '', segment.ruby);
      ruby.append(element('rt', '', segment.reading));
      if (segment.underline) {
        const wrapper = element('span', 'rich-underline');
        wrapper.append(ruby);
        target.append(wrapper);
      } else target.append(ruby);
    } else if (segment.strong != null) target.append(element('strong', segment.underline ? 'rich-underline' : '', segment.strong));
    else if (segment.english != null) target.append(element('span', 'rich-english', segment.english));
  }
}

export function renderRichAnswer(target, question) {
  const answer = question.richAnswer;
  const category = question.richAnswerCategory || question.category;
  target.replaceChildren();
  target.classList.remove('rich-kanji', 'rich-vocabulary', 'rich-grammar');
  target.classList.add(`rich-${category}`);
  const side = element('div', 'rich-side', {kanji:'もじ', vocabulary:'ごい', grammar:'ぶんぽう'}[category] || 'もじ');
  side.lang = 'ja';
  const head = element('div', 'rich-head');
  head.append(element('span', 'rich-number', String(question.richAnswerNumber || question.number)), element('strong', 'rich-choice-number', String((question.richAnswerChoice ?? question.answer) + 1)));
  const prompt = element('div', 'rich-prompt');
  prompt.lang = 'ja';
  appendSegments(prompt, answer.prompt);
  head.append(prompt);
  const translation = element('p', 'rich-translation', answer.translation);
  const sections = element('div', 'rich-sections');
  for (const section of answer.sections) {
    const row = element('div', 'rich-section');
    if ([...section.character].length > 3) row.classList.add('is-wide-label');
    const character = element('div', 'rich-character', section.character);
    character.lang = 'ja';
    const lines = element('div', 'rich-lines');
    for (const segments of section.lines) {
      const line = element('div', 'rich-line');
      line.lang = 'ja';
      appendSegments(line, segments);
      lines.append(line);
    }
    row.append(character, lines);
    sections.append(row);
  }
  target.append(side, head, translation, sections);
  target.hidden = false;
}
