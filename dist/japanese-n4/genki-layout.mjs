const NS = 'http://www.w3.org/2000/svg';

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = value;
  return node;
}

function numberCell(number, japanese, roman) {
  const cell = element('div', 'genki-number-cell');
  cell.append(element('b', '', number), element('span', '', japanese), element('small', '', roman));
  return cell;
}

function exercise(label, title, audio, items) {
  const section = element('section', 'genki-exercise');
  const heading = element('h3', '', `${label}. ${title}`);
  heading.append(element('small', 'genki-track-code', audio));
  section.append(heading);
  const list = element('div', 'genki-exercise-items');
  items.forEach((value, index) => list.append(element('div', '', `(${String.fromCharCode(97 + index)}) ${value}`)));
  section.append(list);
  return section;
}

function renderNumbersPage(target) {
  const page = element('div', 'genki-numbers-page');
  page.append(element('h3', 'genki-page-title', 'れんしゅう  Practice'));
  const heading = element('div', 'genki-number-title', 'Ⅰ すうじ (Numbers)');
  heading.append(element('small', 'genki-track-code', 'K01-07'));
  page.append(heading);
  const chart = element('div', 'genki-number-chart');
  const columns = [
    [
      ['0', 'ゼロ／れい', 'zero / ree'], ['1', 'いち', 'ichi'], ['2', 'に', 'ni'],
      ['3', 'さん', 'san'], ['4', 'よん／し／（よ）', 'yon / shi / (yo)'],
      ['5', 'ご', 'go'], ['6', 'ろく', 'roku'], ['7', 'なな／しち', 'nana / shichi'],
      ['8', 'はち', 'hachi'], ['9', 'きゅう／く', 'kyuu / ku'], ['10', 'じゅう', 'juu'],
    ],
    [
      ['11', 'じゅういち', 'juuichi'], ['12', 'じゅうに', 'juuni'],
      ['13', 'じゅうさん', 'juusan'], ['14', 'じゅうよん／じゅうし', 'juuyon / juushi'],
      ['15', 'じゅうご', 'juugo'], ['16', 'じゅうろく', 'juuroku'],
      ['17', 'じゅうなな／じゅうしち', 'juunana / juushichi'],
      ['18', 'じゅうはち', 'juuhachi'], ['19', 'じゅうきゅう／じゅうく', 'juukyuu / juuku'],
      ['20', 'にじゅう', 'nijuu'],
    ],
    [
      ['30', 'さんじゅう', 'sanjuu'], ['40', 'よんじゅう', 'yonjuu'],
      ['50', 'ごじゅう', 'gojuu'], ['60', 'ろくじゅう', 'rokujuu'],
      ['70', 'ななじゅう', 'nanajuu'], ['80', 'はちじゅう', 'hachijuu'],
      ['90', 'きゅうじゅう', 'kyuujuu'], ['100', 'ひゃく', 'hyaku'],
    ],
  ];
  for (const group of columns) {
    const column = element('div', 'genki-number-column');
    group.forEach(([number,japanese,roman]) => column.append(numberCell(number,japanese,roman)));
    chart.append(column);
  }
  page.append(chart);
  page.append(exercise('A', 'Read the following numbers.', 'K01-08', ['5','9','7','1','10','8','2','6','4','3']));
  page.append(exercise('B', 'Read the following numbers.', 'K01-09', ['45','83','19','76','52','100','38','61','24','97']));
  page.append(exercise('C', 'What are the answers?', 'K01-10', ['5 + 3','9 + 1','3 + 4','6 − 6','10 + 9','8 − 7','40 − 25']));
  target.replaceChildren(page);
}

function clock(hour, minute = 0) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'genki-clock');
  svg.setAttribute('aria-label', `${hour}:${String(minute).padStart(2,'0')}`);
  const circle = document.createElementNS(NS, 'circle');
  circle.setAttribute('cx','50'); circle.setAttribute('cy','50'); circle.setAttribute('r','43');
  circle.setAttribute('fill','none'); circle.setAttribute('stroke','#343434'); circle.setAttribute('stroke-width','1.4');
  svg.append(circle);
  const hand = (length, degrees, width) => {
    const radians = degrees * Math.PI / 180;
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1','50'); line.setAttribute('y1','50');
    line.setAttribute('x2',String(50 + Math.sin(radians)*length));
    line.setAttribute('y2',String(50 - Math.cos(radians)*length));
    line.setAttribute('stroke','#303030'); line.setAttribute('stroke-width',String(width));
    line.setAttribute('stroke-linecap','round'); svg.append(line);
  };
  hand(36, minute*6, 2.3);
  hand(28, ((hour%12)+minute/60)*30, 3.1);
  const pin = document.createElementNS(NS,'circle');
  pin.setAttribute('cx','50'); pin.setAttribute('cy','50'); pin.setAttribute('r','2.5'); pin.setAttribute('fill','#303030');
  svg.append(pin);
  return svg;
}

function renderTimePage(target) {
  const page = element('div','genki-numbers-page genki-time-page');
  const title = element('div','genki-number-title','Ⅱ じかん (Time)');
  title.append(element('small','genki-track-code','K01-11'));
  page.append(title);
  const reference = element('div','genki-clock-reference');
  const labels = [
    [1,0,'いちじ','ichiji'],[2,0,'にじ','niji'],[3,0,'さんじ','sanji'],
    [4,0,'よじ','yoji'],[5,0,'ごじ','goji'],[6,0,'ろくじ','rokuji'],
    [7,0,'しちじ','shichiji'],[8,0,'はちじ','hachiji'],[9,0,'くじ','kuji'],
    [10,0,'じゅうじ','juuji'],[11,0,'じゅういちじ','juuichiji'],
    [12,0,'じゅうにじ','juuniji'],[1,30,'いちじはん','ichiji han'],
  ];
  for (const [hour,minute,japanese,roman] of labels) {
    const item=element('div','genki-clock-item');
    item.append(clock(hour,minute),element('span','',japanese),element('small','',roman));
    reference.append(item);
  }
  page.append(reference);
  const section=element('section','genki-exercise');
  const heading=element('h3','','A. Look at the following pictures and answer the questions.');
  heading.append(element('small','genki-track-code','K01-12'));
  section.append(heading);
  const example=element('p','genki-clock-example','Example: Q: いま なんじですか。  A: いちじはんです。');
  section.append(example);
  const questions=element('div','genki-clock-questions');
  [[3,0],[9,0],[11,0],[7,0],[2,30],[4,30],[12,0],[6,0]].forEach(([hour,minute],index)=>{
    const item=element('div','genki-clock-item');
    item.append(element('b','',`(${index+1})`),clock(hour,minute));
    questions.append(item);
  });
  section.append(questions);page.append(section);
  target.replaceChildren(page);
}

function renderPhonePage(target) {
  const page=element('div','genki-numbers-page genki-phone-page');
  const question=element('section','genki-exercise');
  const heading=element('h3','','B. Answer the questions.');
  heading.append(element('small','genki-track-code','K01-13'));
  question.append(heading,element('p','','Example: Q: とうきょうは いま なんじですか。'),element('p','genki-example-answer','A: ごぜん さんじです。'));
  const map=element('img','genki-map');
  map.id='genki-map';
  map.alt='World map with eight cities and their local times for the time zone exercise';
  const mapViewport=element('div','genki-map-viewport');
  mapViewport.append(map);
  question.append(mapViewport);page.append(question);
  const title=element('div','genki-number-title','Ⅲ でんわばんごう (Telephone Numbers)');
  page.append(title);
  const phones=element('section','genki-exercise');
  const phoneHeading=element('h3','','A. Read the following people’s telephone numbers.');
  phoneHeading.append(element('small','genki-track-code','K01-14'));
  phones.append(phoneHeading,element('p','','Example: やました 283-9547 → に はち さん の きゅう ご よん なな'));
  const entries=element('div','genki-phone-list');
  ['1. だいがく　951-0326','2. せんせい　362-4519','3. メアリー　020-6921-4236','4. たけし　030-8522-1032'].forEach(value=>entries.append(element('div','',value)));
  phones.append(entries);page.append(phones);
  const dialogue=element('section','genki-exercise');
  const dialogueHeading=element('h3','','B. Pair Work—Read the dialogue below with your partner.');
  dialogueHeading.append(element('small','genki-track-code','K01-15'));
  dialogue.append(dialogueHeading);
  ['A: でんわばんごうは なんですか。','B: 283-9547 です。','A: 283-9547 ですね。 （＊ね = right?）','B: はい、そうです。'].forEach(value=>dialogue.append(element('p','genki-dialogue-line',value)));
  page.append(dialogue);
  target.replaceChildren(page);
}

function renderNextPage(target) {
  const page=element('div','genki-numbers-page genki-phone-page');
  const group=element('section','genki-exercise');
  group.append(element('h3','','C. Group Work—Use the dialogue above and ask three classmates their telephone numbers.'));
  const table=element('div','genki-phone-table');
  table.append(element('b','','name'),element('b','','telephone number'));
  for(let i=0;i<3;i++) {table.append(element('span','',`(${i+1})`),element('span','',''));}
  group.append(table);page.append(group);
  const phrases=element('section','genki-exercise');
  phrases.append(element('h3','','Ⅳ にほんごの がくせい'));
  phrases.append(element('p','','Translate the following phrases into Japanese using の (no).  K01-16'));
  phrases.append(element('p','','Example: student of Japanese language → にほんごの がくせい'));
  const list=element('div','genki-phone-list');
  ['1. my teacher','2. my telephone number','3. my name','4. Takashi’s major','5. Mary’s friend','6. student of the University of London','7. teacher of the Japanese language','8. high school teacher'].forEach(value=>list.append(element('div','',value)));
  phrases.append(list);page.append(phrases);
  const mary=element('section','genki-exercise');
  mary.append(element('h3','','Ⅴ メアリーさんは アメリカじんです'));
  mary.append(element('p','','A. Look at the chart on the next page and describe each person using the cues in (a) through (e).'));
  mary.append(element('p','','1. たけしさん　2. スーさん　3. ロバートさん　4. やましたせんせい'));
  ['(a) Nationality　K01-17','Example: メアリーさん → メアリーさんは アメリカじんです。','(b) Year in school　K01-18','Example: メアリーさん → メアリーさんは にねんせいです。','(c) Age　K01-19','Example: メアリーさん → メアリーさんは じゅうきゅうさいです。'].forEach(value=>mary.append(element('p','',value)));
  page.append(mary);target.replaceChildren(page);
}

function renderReflowOCR(target, lines) {
  const page = element('div', 'genki-reflow-page');
  const sorted = [...lines].filter(line => line && typeof line.text === 'string' && line.text.trim() && line.y > .065 && line.y < .95)
    .sort((a,b) => Math.abs(a.y-b.y) > .012 ? a.y-b.y : a.x-b.x);
  const rows = [];
  for (const line of sorted) {
    const last = rows.at(-1);
    if (last && Math.abs(line.y-last.y) < .012) last.lines.push(line);
    else rows.push({y:line.y,lines:[line]});
  }
  let previous = null;
  for (const row of rows) {
    row.lines.sort((a,b)=>a.x-b.x);
    const wrapper=element('div','genki-reflow-row');
    if (previous != null && row.y-previous > .03) wrapper.classList.add('has-gap');
    for (const line of row.lines) {
      const value = line.text.replace(/PIactice|Pract ice/g,'Practice').replace(/\b[kK][oO]1[-.]?(\d{2})\b/g,'K01-$1');
      const span=element('span',line.height < .011 ? 'is-small' : '',value);
      if (line.width > .55) span.classList.add('is-wide');
      wrapper.append(span);
    }
    page.append(wrapper);
    previous=row.y;
  }
  target.replaceChildren(page);
}

export function renderGenkiLayout(target, question) {
  if (question.textbookPage === 48) renderNumbersPage(target);
  else if (question.textbookPage === 49) renderTimePage(target);
  else if (question.textbookPage === 50) renderPhonePage(target);
  else if (question.textbookPage === 51) renderNextPage(target);
  else renderReflowOCR(target, question.ocrLines || []);
}
