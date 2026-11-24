import {STARTER_QUESTIONS} from './questions.mjs?v=synonyms-furigana';
import {renderFurigana} from './furigana.mjs?v=1';
import {CATEGORIES, normalizeQuestion, nextQuestion, recordAnswer} from './logic.mjs';
import {loadPrivateDecks, savePrivateDeck, removePrivateDeck, privateAssetUrl} from './private-deck.mjs?v=genki-written';
import {BOOK_TOTAL, normalizeBookJourney, nextBookNumber, recordBookAnswer, recordBookSkip, bookJourneyStats} from './book-journey.mjs?v=skip-questions';
import {renderRichAnswer} from './rich-answer.mjs';
import {scoreN4Practice} from './exam-score.mjs';
import {TEST_PASS_MARKS, buildTestSections, supportsTestMode, newTestAttempt, normalizeTestAttempt, beginTestSection, closeTestSection, scoreTest, formatClock} from './test-mode.mjs?v=2';
import {renderGenkiLayout} from './genki-layout.mjs?v=textbook-ocr-2';
import {PUBLIC_ANSWER_TRANSLATIONS} from './answer-translations.mjs?v=english-answer-notes';

const $ = id => document.getElementById(id);
const BANK_KEY = 'little-arcade-japanese-n4-bank';
const PROGRESS_KEY = 'little-arcade-japanese-n4-progress';
const BOOK_JOURNEY_KEY = 'little-arcade-japanese-n4-book-journey-v1';
const EXAM_ATTEMPT_KEY = 'little-arcade-japanese-n4-exam-attempt-v1';
const SELECTED_BOOK_KEY = 'little-arcade-japanese-n4-selected-book';
const LIBRARY_TAB_KEY = 'little-arcade-japanese-n4-library-tab';
const LAST_STARTED_KEY = 'little-arcade-japanese-n4-last-started';
const QUICK_JOURNEY_KEY = 'little-arcade-japanese-n4-quick-journey-v1';
const FAVORITES_KEY = 'little-arcade-japanese-n4-favorites-v1';
const FURIGANA_KEY = 'little-arcade-japanese-n4-furigana-v1';
const TEST_RUN_KEY = 'little-arcade-japanese-n4-test-run-v1';
const DEFAULT_BOOK_ID = 'n4-n5-500';
const bookTitle = deck => deck?.manifest.title || 'Study book';
const LABELS = {all:'Mixed practice', kanji:'Kanji', vocabulary:'Vocabulary', synonyms:'Synonyms', grammar:'Grammar', reading:'Reading', listening:'Listening', book:'Private book'};
const starterIds = new Set(STARTER_QUESTIONS.map(q => q.id));
const read = (key, fallback) => {try {return JSON.parse(localStorage.getItem(key)) ?? fallback;} catch {return fallback;}};
const write = (key, value) => {try {localStorage.setItem(key, JSON.stringify(value)); return true;} catch {return false;}};
let bank = read(BANK_KEY, {custom:[], overrides:{}, hidden:[]});
if (!bank || !Array.isArray(bank.custom) || !Array.isArray(bank.hidden) || !bank.overrides) bank = {custom:[], overrides:{}, hidden:[]};
const BANK_PAGE_SIZE = 100;
let bankPage = 0;
let saved = read(PROGRESS_KEY, {turn:0, progress:{}});
if (!saved || typeof saved.turn !== 'number' || !saved.progress) saved = {turn:0, progress:{}};
let quickJourneys = read(QUICK_JOURNEY_KEY, {});
if (!quickJourneys || typeof quickJourneys !== 'object' || Array.isArray(quickJourneys)) quickJourneys = {};
let bookJourney = normalizeBookJourney(read(BOOK_JOURNEY_KEY, null));
let examAnswers = {};
let category = 'all';
let round = null;
let current = null;
let shownAnswer = 0;
let answered = false;
let currentView = 'home';
let audio = null;
let activeSpeech = null;
let audioContext = null;
let privateDeck = null;
let privateDecks = new Map();
let selectedBookId = read(SELECTED_BOOK_KEY, DEFAULT_BOOK_ID);
let libraryTab = read(LIBRARY_TAB_KEY, 'quick');
if (!['quick','tests','books'].includes(libraryTab)) libraryTab = 'quick';
let libraryQuery = '';
let favorites = read(FAVORITES_KEY, []);
if (!Array.isArray(favorites)) favorites = [];
favorites = favorites.filter(item => item && typeof item.key === 'string' && typeof item.id === 'string');
let favoriteReview = false;
let reviewEntries = [];
let reviewIndex = 0;
let favoriteOrigin = null;
let privateUrls = [];
let testRun = null;
let testTimer = null;
let wordExamples = null;
import('./word-examples.mjs?v=3').then(module => {wordExamples = module.WORD_EXAMPLES;}).catch(() => {});
const privateCoverUrls = new Map();

const bookTotal = () => privateDeck?.manifest.questions.length ?? BOOK_TOTAL;
const bookStats = () => bookJourneyStats(bookJourney, bookTotal());
const bookJourneyKey = id => id === DEFAULT_BOOK_ID ? BOOK_JOURNEY_KEY : `${BOOK_JOURNEY_KEY}:${id}`;
const selectedCoverUrl = () => privateCoverUrls.get(selectedBookId) ?? null;
const isSouMatome = () => category === 'book' && selectedBookId === 'sou-matome-n4-kanji-kotoba';
const isScoredExam = () => selectedBookId === 'jlpt-n4-2012' || selectedBookId === 'jlpt-n4-2016' || privateDeck?.manifest.scoredExam === true;
const examAttemptKey = id => `${EXAM_ATTEMPT_KEY}:${id}`;
function loadExamAnswers(id) {
  if (!isScoredExam()) return {};
  const stored = read(examAttemptKey(id), null);
  if (stored?.answers && typeof stored.answers === 'object' && !Array.isArray(stored.answers)) return stored.answers;
  const answers = {};
  // Before the review queue starts, the journey still identifies every first-pass miss and skip.
  if (bookJourney.nextNumber <= bookTotal()) {
    for (let number = 1; number < bookJourney.nextNumber; number++)
      answers[number] = bookJourney.skipped.includes(number) ? null : !bookJourney.missed.includes(number);
  }
  write(examAttemptKey(id), {answers});
  return answers;
}
function saveExamAnswer(number, value) {
  if (!isScoredExam() || Object.hasOwn(examAnswers, number)) return;
  examAnswers[number] = value;
  write(examAttemptKey(selectedBookId), {answers:examAnswers});
}
const examScore = () => scoreN4Practice(privateDeck?.manifest.questions ?? [], examAnswers);
function bookPosition(question) {
  if (!question?.week || !question?.day || !question?.localQuestion) return `question ${question?.number ?? bookJourney.nextNumber} of ${bookTotal()}`;
  const total = question.dayTotal ?? (question.day === 7 ? 20 : question.week <= 3 ? 8 : 4);
  return `Week ${question.week} · Day ${question.day} · Question ${question.localQuestion} of ${total}`;
}

const deckKind = deck => deck?.manifest.scoredExam || /^JLPT N4 (?:\(\d{4}\)|Papers|Official)/i.test(bookTitle(deck)) ? 'tests' : 'books';
const deckYear = deck => Number(bookTitle(deck).match(/20\d{2}/)?.[0] || 0);
function quickJourneyFor(name, deck = questions()) {
  const current = quickJourneys[name];
  const eligible = deck.filter(question => name === 'all' || question.category === name);
  if (Number.isSafeInteger(current?.nextNumber) && current.nextNumber > 0) {
    return {nextNumber:current.nextNumber,
      pendingId:eligible.some(question => question.id === current.pendingId) ? current.pendingId : null,
      skippedIds:Array.isArray(current.skippedIds) ? current.skippedIds.filter(id => eligible.some(question => question.id === id)) : [],
      answeredInCycle:current.answeredInCycle === true};
  }
  // Existing answer history predates this counter. Use it to retain the learner's place.
  const answered = name === 'all' ? 0 : eligible.reduce((sum, question) => sum + (saved.progress[question.id]?.seen || 0), 0);
  return {nextNumber:answered + 1,pendingId:null,skippedIds:[],answeredInCycle:false};
}
// Kanji, Vocabulary and Synonyms count through their set in rounds, so the counter never passes the
// set size: question 108 of a 107-question set is round 2, question 1.
function roundPosition(position, total) {
  if (!total || position < 1) return {round:1, number:Math.max(position, 1)};
  return {round:Math.floor((position - 1) / total) + 1, number:(position - 1) % total + 1};
}
function roundLabel(position, total) {
  const {round, number} = roundPosition(position, total);
  return `${round > 1 ? `Round ${round} · ` : ''}Question ${number} of ${total}`;
}
function saveQuickJourney(name, journey) {
  quickJourneys[name] = {...journey};
  write(QUICK_JOURNEY_KEY, quickJourneys);
}
function advanceQuickJourney(answeredNow = false) {
  if (!round?.quickJourney) return;
  round.quickJourney.nextNumber = round.position + 1;
  round.quickJourney.pendingId = null;
  round.quickJourney.skippedIds = [...round.skipped];
  round.quickJourney.answeredInCycle ||= answeredNow;
  saveQuickJourney(category, round.quickJourney);
}
function updateResume() {
  const last = read(LAST_STARTED_KEY, null);
  const deck = last?.category === 'book' ? privateDecks.get(last.bookId) : null;
  const quick = last?.category && last.category !== 'book' && LABELS[last.category];
  $('resume-card').hidden = !deck && !quick;
  if (deck) {
    const total = deck.manifest.questions.length;
    const journey = normalizeBookJourney(read(bookJourneyKey(last.bookId), null), total);
    const number = nextBookNumber(journey, total);
    $('resume-title').textContent = bookTitle(deck) + (last.mode === 'test' ? ' · Test mode' : '');
    const testAttempt = last.mode === 'test' ? normalizeTestAttempt(read(testRunKey(last.bookId), null)) : null;
    if (testAttempt) $('resume-detail').textContent = testAttempt.phase === 'done' ? 'Take the test again' : `Section ${testAttempt.sectionIndex + 1} of 3`;
    else $('resume-detail').textContent = deckKind(deck) === 'tests' && bookJourneyStats(journey, total).firstPassComplete
      ? `Question 1 of ${total}`
      : number <= total ? `Question ${number} of ${total}` : 'Review missed questions';
  } else if (quick) {
    $('resume-title').textContent = LABELS[last.category];
    const total = questions().filter(question => last.category === 'all' || question.category === last.category).length;
    const position = quickJourneyFor(last.category).nextNumber;
    $('resume-detail').textContent = ['kanji','vocabulary','synonyms'].includes(last.category)
      ? roundLabel(position, total) : `Question ${position}`;
  }
}
function applyLibraryView() {
  const searching = libraryQuery.trim().toLocaleLowerCase();
  const favoriteActions = $(libraryTab === 'quick' ? 'quick-actions' : 'private-import').querySelector('.private-import-actions');
  if ($('open-favorites').parentElement !== favoriteActions) favoriteActions.prepend($('open-favorites'));
  $('categories').dataset.libraryTab = libraryTab;
  document.querySelectorAll('.category:not(.book-category)').forEach(button => button.hidden = libraryTab !== 'quick');
  const cards = [...document.querySelectorAll('.book-category')];
  let visible = 0;
  for (const card of cards) {
    const match = searching ? card.dataset.title.includes(searching) : card.dataset.kind === libraryTab;
    card.hidden = libraryTab === 'quick' || !match;
    if (!card.hidden) visible++;
  }
  document.querySelectorAll('.library-year').forEach(heading => {
    heading.hidden = libraryTab !== 'tests' || Boolean(searching) || !cards.some(card => card.dataset.kind === 'tests' && card.dataset.year === heading.dataset.year && !card.hidden);
  });
  document.querySelectorAll('.library-tab').forEach(button => {
    const active = button.dataset.libraryTab === libraryTab;
    button.setAttribute('aria-selected', String(active));
    button.classList.toggle('is-active', active);
  });
  $('library-search-wrap').hidden = libraryTab === 'quick';
  $('quick-actions').hidden = libraryTab !== 'quick';
  $('private-import').hidden = libraryTab === 'quick';
  $('import-private-label').hidden = libraryTab === 'quick';
  $('library-empty').hidden = libraryTab === 'quick' || visible > 0;
  $('library-scroll-hint').hidden = libraryTab === 'quick' || visible < 3;
  $('library-empty').textContent = searching ? 'No matching materials.' : libraryTab === 'books' ? 'No study books yet. Import a private deck below.' : 'No practice tests yet. Import a private deck below.';
  const selected = cards.find(card => card.dataset.bookId === selectedBookId && !card.hidden);
  $('launch-row').hidden = libraryTab !== 'quick' && !selected;
  if (libraryTab !== 'quick') {
    $('reset-book-progress').hidden = !selected;
    $('remove-private-deck').disabled = !selected || Boolean(privateDeck?.publicBase);
  }
}
function setLibraryTab(tab, chooseVisible = true) {
  libraryTab = tab;
  write(LIBRARY_TAB_KEY, tab);
  applyLibraryView();
  if (!chooseVisible) return;
  if (tab === 'quick') {
    if (category === 'book') document.querySelector('.category[data-category="all"]').click();
  } else if (!$('library-search').value && (category !== 'book' || !document.querySelector(`.book-category[data-book-id="${CSS.escape(selectedBookId)}"]:not([hidden])`))) {
    const first = document.querySelector('.book-category:not([hidden])');
    if (first) selectBook(first.dataset.bookId, false);
  }
  applyLibraryView();
  updateHome();
}
function selectBook(id, reveal = true) {
  if (!privateDecks.has(id)) return;
  selectedBookId = id;
  privateDeck = privateDecks.get(id);
  bookJourney = normalizeBookJourney(read(bookJourneyKey(id), null), bookTotal());
  examAnswers = loadExamAnswers(id);
  write(SELECTED_BOOK_KEY, id);
  category = 'book';
  document.querySelectorAll('.category').forEach(button => {
    const active = button.dataset.category === 'book' && button.dataset.bookId === id;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const cover = selectedCoverUrl();
  $('book-home-cover').src = cover || '';
  $('book-home-cover').alt = `Cover of ${bookTitle(privateDeck)}`;
  $('book-home-title').textContent = bookTitle(privateDeck);
  $('book-home-count').textContent = `${bookTotal()}-question ${isScoredExam() ? 'practice test' : 'book practice'}`;
  if (privateDeck.publicBase && privateDeck.manifest.sourceUrl) {
    const source = privateDeck.manifest.source || bookTitle(privateDeck);
    const sourceUrl = privateDeck.manifest.sourceUrl;
    $('book-source').href = sourceUrl;
    $('book-source').textContent = `Source: ${source} ↗`;
  }
  if (reveal) setLibraryTab(deckKind(privateDeck), false);
  updatePrivateDeck();
  applyLibraryView();
}

function renderBookCategories() {
  document.querySelectorAll('.book-category').forEach(button => button.remove());
  document.querySelectorAll('.library-year').forEach(heading => heading.remove());
  for (const url of privateCoverUrls.values()) if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  privateCoverUrls.clear();
  const sortedDecks = [...privateDecks].sort(([idA,a],[idB,b]) => {
    const kindA=deckKind(a),kindB=deckKind(b);
    if (kindA!==kindB) return kindA==='tests'?-1:1;
    if (kindA==='tests') return deckYear(b)-deckYear(a) || bookTitle(b).localeCompare(bookTitle(a));
    return (idA===DEFAULT_BOOK_ID?-1:idB===DEFAULT_BOOK_ID?1:bookTitle(a).localeCompare(bookTitle(b)));
  });
  let previousYear = null;
  for (const [id, deck] of sortedDecks) {
    if (deckKind(deck)==='tests' && deckYear(deck)!==previousYear) {
      previousYear=deckYear(deck);
      const heading=document.createElement('div');heading.className='library-year';heading.dataset.year=String(previousYear);
      heading.textContent=previousYear || 'Other tests';$('categories').append(heading);
    }
    const cover = deck.manifest.coverAsset ? privateAssetUrl(deck, deck.manifest.coverAsset) : null;
    if (cover) privateCoverUrls.set(id, cover);
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'category book-category';
    button.dataset.category = 'book'; button.dataset.bookId = id;
    button.dataset.kind = deckKind(deck);
    button.dataset.year = String(deckYear(deck));
    button.dataset.title = bookTitle(deck).toLocaleLowerCase();
    button.setAttribute('aria-pressed', 'false');
    if (id === DEFAULT_BOOK_ID) button.id = 'book-category';
    const art = document.createElement('span'); art.className = 'book-category-art';
    if (cover) {const image = document.createElement('img'); image.src = cover; image.alt = ''; if (id === DEFAULT_BOOK_ID) image.id = 'book-category-cover'; art.append(image);}
    else {const fallback = document.createElement('span'); fallback.textContent = '本'; if (id === DEFAULT_BOOK_ID) fallback.id = 'book-category-fallback'; art.append(fallback);}
    const title = document.createElement('strong'); title.textContent = bookTitle(deck);
    const count = document.createElement('small');
    const total = deck.manifest.questions.length;
    const journey = normalizeBookJourney(read(bookJourneyKey(id), null), total);
    const stats = bookJourneyStats(journey, total);
    count.textContent = `${stats.seen} / ${total} visited`;
    if (button.dataset.kind === 'tests' && stats.firstPassComplete) {
      const stored = read(examAttemptKey(id), null)?.answers || {};
      const score = scoreN4Practice(deck.manifest.questions, stored);
      if (score.estimate) count.textContent += score.estimate.meetsThresholds ? ' · Estimated pass' : ' · Keep practicing';
    }
    if (id === DEFAULT_BOOK_ID) {title.id = 'book-category-title'; count.id = 'book-category-count';}
    const track = document.createElement('span');track.className='book-card-track';
    const fill = document.createElement('span');fill.style.width=`${Math.round(100*stats.seen/total)}%`;track.append(fill);
    button.append(art, title, count, track);
    button.addEventListener('click', () => selectBook(id));
    $('categories').append(button);
  }
  applyLibraryView();
  updateResume();
}
function refreshBookCards() {
  for (const card of document.querySelectorAll('.book-category')) {
    const id=card.dataset.bookId,deck=privateDecks.get(id);
    if (!deck) continue;
    const total=deck.manifest.questions.length;
    const stats=bookJourneyStats(normalizeBookJourney(read(bookJourneyKey(id), null), total), total);
    let label=`${stats.seen} / ${total} visited`;
    if (card.dataset.kind==='tests' && stats.firstPassComplete) {
      const score=scoreN4Practice(deck.manifest.questions,read(examAttemptKey(id),null)?.answers||{});
      if (score.estimate) label+=score.estimate.meetsThresholds?' · Estimated pass':' · Keep practicing';
    }
    card.querySelector('small').textContent=label;
    card.querySelector('.book-card-track span').style.width=`${Math.round(100*stats.seen/total)}%`;
    card.classList.toggle('is-active',category==='book'&&id===selectedBookId);
    card.setAttribute('aria-pressed',String(category==='book'&&id===selectedBookId));
  }
  updateResume();
}

function clearPrivateImages() {
  for (const url of privateUrls) if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  privateUrls = [];
  $('book-question-image').removeAttribute('src');
  $('book-illustration-image').removeAttribute('src');
  $('book-answer-image').removeAttribute('src');
  $('book-explanation-image').removeAttribute('src');
}

function showPrivateImage(element, assetId) {
  const url = privateAssetUrl(privateDeck, assetId);
  if (url.startsWith('blob:')) privateUrls.push(url);
  element.src = url;
  element.hidden = false;
}

function renderPassageLayout(target, layout) {
  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  };
  const rich = (tag, className, value, ruby, focus) => {
    const node = element(tag, className);
    renderBookQuestionText(node, value, ruby, focus);
    return node;
  };
  const decorateEssayBlanks = node => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    for (const textNode of textNodes) {
      const parts = textNode.textContent.split(/(【\d+】|\[\d+\])/g);
      if (parts.length === 1) continue;
      const replacement = document.createDocumentFragment();
      for (const part of parts) {
        const number = /^(?:【|\[)(\d+)(?:】|\])$/.exec(part);
        replacement.append(number ? element('strong', 'jlpt-essay-blank', number[1]) : document.createTextNode(part));
      }
      textNode.replaceWith(replacement);
    }
  };
  if (layout.kind === 'jlpt-essay') {
    const section = element('section', 'jlpt-essay');
    if (layout.intro) section.append(rich('p', 'jlpt-essay-intro', layout.intro, layout.introRuby));
    const paper = element('div', 'jlpt-essay-paper');
    paper.append(rich('h3', 'jlpt-essay-title', layout.title, layout.titleRuby));
    paper.append(rich('p', 'jlpt-essay-author', layout.author, layout.authorRuby));
    for (const [index, paragraph] of layout.paragraphs.entries()) {
      const line = rich('p', `jlpt-essay-paragraph${layout.paragraphIndents?.[index] === false ? ' is-flush' : ''}`, paragraph, layout.paragraphRuby?.[index]);
      decorateEssayBlanks(line);
      paper.append(line);
    }
    section.append(paper);
    target.replaceChildren(section);
    return;
  }
  if (layout.kind === 'jlpt-note') {
    const section = element('section', 'jlpt-note');
    section.append(rich('p', 'jlpt-note-intro', layout.intro, layout.introRuby));
    const paper = element('div', 'jlpt-note-paper');
    paper.append(rich('p', 'jlpt-note-recipient', layout.recipient, layout.recipientRuby));
    for (const [index, paragraph] of layout.paragraphs.entries())
      paper.append(rich('p', 'jlpt-note-paragraph', paragraph, layout.paragraphRuby?.[index]));
    paper.append(rich('p', 'jlpt-note-signature', layout.signature, layout.signatureRuby));
    section.append(paper);
    target.replaceChildren(section);
    return;
  }
  if (layout.kind === 'jlpt-prose') {
    const section = element('section', 'jlpt-prose');
    for (const [index, paragraph] of layout.paragraphs.entries()) {
      const line = rich('p', 'jlpt-prose-paragraph', paragraph, layout.paragraphRuby?.[index]);
      for (const marker of layout.markers?.filter(item => item.paragraph === index) || []) {
        const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const textNode = walker.currentNode;
          const at = textNode.textContent.indexOf(marker.text);
          if (at < 0) continue;
          const replacement = document.createDocumentFragment();
          replacement.append(document.createTextNode(textNode.textContent.slice(0, at)));
          const reference = element('span', 'jlpt-prose-reference');
          reference.append(element('u', '', marker.text), element('small', '', marker.number));
          replacement.append(reference, document.createTextNode(textNode.textContent.slice(at + marker.text.length)));
          textNode.replaceWith(replacement);
          break;
        }
      }
      section.append(line);
    }
    target.replaceChildren(section);
    return;
  }
  if (layout.kind === 'jlpt-park-notice') {
    const section = element('section', 'jlpt-park-notice');
    section.append(rich('p', 'jlpt-park-intro', layout.intro, layout.introRuby));
    const paper = element('div', 'jlpt-park-paper');
    paper.append(rich('h3', 'jlpt-park-title', layout.title, layout.titleRuby));
    const list = element('ul', 'jlpt-park-list');
    for (const [index, item] of layout.items.entries()) {
      const row = element('li', 'jlpt-park-item');
      row.append(rich('p', '', item.text, layout.itemRuby?.[index]));
      if (item.subitems?.length) {
        const sublist = element('ul', 'jlpt-park-sublist');
        for (const [subindex, subitem] of item.subitems.entries()) sublist.append(rich('li', '', subitem, layout.subitemRuby?.[index]?.[subindex]));
        row.append(sublist);
      }
      list.append(row);
    }
    paper.append(list);section.append(paper);target.replaceChildren(section);
    return;
  }
  if (layout.kind === 'jlpt-email') {
    const section = element('section', 'jlpt-email');
    section.append(rich('p', 'jlpt-email-intro', layout.intro, layout.introRuby));
    const paper = element('div', 'jlpt-email-paper');
    paper.append(rich('p', 'jlpt-email-recipient', layout.recipient, layout.recipientRuby));
    for (const [index, paragraph] of layout.paragraphs.entries()) paper.append(rich('p', 'jlpt-email-paragraph', paragraph, layout.paragraphRuby?.[index]));
    paper.append(rich('p', 'jlpt-email-signature', layout.signature, layout.signatureRuby));
    section.append(paper);target.replaceChildren(section);
    return;
  }
  if (layout.kind === 'sample-letter') {
    const section = element('section', 'jlpt-sample-letter');
    section.append(rich('p', 'jlpt-sample-letter-intro', layout.intro, layout.introRuby));
    const paper = element('div', 'jlpt-sample-letter-paper');
    for (const [index, line] of layout.lines.entries()) {
      const lineNode = rich('p', 'jlpt-sample-letter-line', line, layout.lineRuby?.[index]);
      const walker = document.createTreeWalker(lineNode, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      while (walker.nextNode()) textNodes.push(walker.currentNode);
      for (const textNode of textNodes) {
        const parts = textNode.textContent.split(/(\[[5-9]\])/g);
        if (parts.length === 1) continue;
        const replacement = document.createDocumentFragment();
        for (const part of parts) {
          const number = /^\[([5-9])\]$/.exec(part);
          replacement.append(number ? element('strong', 'jlpt-sample-letter-blank', number[1]) : document.createTextNode(part));
        }
        textNode.replaceWith(replacement);
      }
      paper.append(lineNode);
    }
    paper.append(element('p', 'jlpt-sample-letter-date', layout.date));
    paper.append(element('p', 'jlpt-sample-letter-signature', layout.signature));
    section.append(paper);
    target.append(section);
    return;
  }
  if (layout.kind === 'jlpt-layout') {
    const notice = element('section', `jlpt-printed-layout ${layout.variant || ''}`);
    if (layout.masthead) notice.append(rich('p', 'jlpt-layout-masthead', layout.masthead));
    if (layout.intro && layout.variant !== 'jlpt-spring-schedule') notice.append(rich('p', 'jlpt-layout-intro', layout.intro, layout.introRuby, layout.introFocus));
    const paper = layout.variant === 'jlpt-handwritten-memo' ? element('div', 'jlpt-memo-paper')
      : layout.variant === 'jlpt-lost-notice' ? element('div', 'jlpt-lost-paper') : notice;
    paper.append(rich('h3', '', layout.title, layout.titleRuby, layout.titleFocus));
    if (layout.intro && layout.variant === 'jlpt-spring-schedule') paper.append(rich('p', 'jlpt-layout-intro', layout.intro, layout.introRuby, layout.introFocus));
    if (layout.subtitle) paper.append(rich('p', 'jlpt-layout-subtitle', layout.subtitle, layout.subtitleRuby, layout.subtitleFocus));
    for (const [index, paragraph] of (layout.paragraphs || []).entries())
      paper.append(rich('p', '', paragraph, layout.paragraphRuby?.[index], layout.paragraphFocus?.[index]));
    if (layout.items?.length) {
      const list = element('ul', 'jlpt-layout-items');
      for (const [index, item] of layout.items.entries())
        list.append(rich('li', '', item, layout.itemsRuby?.[index], layout.itemsFocus?.[index]));
      paper.append(list);
    }
    if (layout.note) paper.append(rich('p', 'jlpt-layout-note', layout.note, layout.noteRuby, layout.noteFocus));
    if (layout.columns) {
      const wrap = element('div', 'book-notice-table-wrap');
      const table = element('table', 'book-notice-table');
      const head = element('tr');
      for (const column of layout.columns) head.append(element('th', '', column));
      const thead = element('thead');thead.append(head);table.append(thead);
      const body = element('tbody');
      for (const [rowIndex, row] of layout.rows.entries()) {
        const tr = element('tr');
        for (const [cellIndex, cell] of row.entries()) {
          if (layout.variant === 'jlpt-spring-schedule' && cellIndex === 0) {
            const td = element('td', 'jlpt-event-cell');
            const split = cell.indexOf('\n');
            const heading = split < 0 ? cell : cell.slice(0, split);
            const description = split < 0 ? '' : cell.slice(split + 1);
            const headingRuby = (layout.cellRuby?.[rowIndex]?.[cellIndex] || []).filter(item => item.start < heading.length);
            const descriptionRuby = (layout.cellRuby?.[rowIndex]?.[cellIndex] || [])
              .filter(item => item.start > heading.length)
              .map(item => ({...item, start:item.start - heading.length - 1}));
            const title = element('div', 'jlpt-event-heading');
            const number = heading.slice(0, 1);
            const name = heading.slice(2);
            title.append(element('span', 'jlpt-event-number', number));
            title.append(rich('span', 'jlpt-event-name', name,
              headingRuby.filter(item => item.start >= 2).map(item => ({...item, start:item.start - 2}))));
            td.append(title);
            if (description) td.append(rich('div', 'jlpt-event-description', description, descriptionRuby));
            tr.append(td);
          } else tr.append(rich('td', '', cell, layout.cellRuby?.[rowIndex]?.[cellIndex]));
        }
        body.append(tr);
      }
      table.append(body);wrap.append(table);paper.append(wrap);
    }
    if (layout.footer) paper.append(element('p', 'jlpt-layout-footer', layout.footer));
    if (paper !== notice) notice.append(paper);
    target.replaceChildren(notice);
    return;
  }
  if (layout.kind === 'sports-notice') {
    const notice = element('section', 'book-sports-notice');
    notice.append(rich('h3', '', layout.title, layout.titleRuby), rich('p', 'book-sports-date', layout.date, layout.dateRuby),
      element('p', 'book-sports-venue', `場所　${layout.venue}`), rich('p', '', layout.intro, layout.introRuby));
    const wrap = element('div', 'book-notice-table-wrap');
    const table = element('table', 'book-notice-table');
    const head = element('thead');
    const header = element('tr');
    for (const [index, label] of layout.columns.entries()) header.append(rich('th', '', label, layout.columnRuby?.[index]));
    head.append(header);
    const body = element('tbody');
    for (const [rowIndex, row] of layout.rows.entries()) {
      const tr = element('tr');
      for (const [cellIndex, value] of row.entries()) {
        if (cellIndex === 0 && rowIndex > 0 && layout.rows[rowIndex - 1][0] === value) continue;
        const cell = rich('td', cellIndex === 0 ? 'book-sports-group' : '', value, layout.cellRuby?.[rowIndex]?.[cellIndex]);
        if (cellIndex === 0) {
          let span = 1;
          while (layout.rows[rowIndex + span]?.[0] === value) span++;
          cell.rowSpan = span;
        }
        tr.append(cell);
      }
      body.append(tr);
    }
    table.append(head, body); wrap.append(table); notice.append(wrap);
    if (layout.noteBlocks) {
      const notes = element('div', 'book-sports-notes');
      for (const block of layout.noteBlocks) {
        const group = element('div', `book-sports-note${block.warning ? ' is-warning' : ''}`);
        for (const line of block.lines) group.append(rich('p', `book-sports-note-line indent-${line.indent || 0}`, line.text, line.ruby));
        notes.append(group);
      }
      notice.append(notes);
    } else for (const [index, note] of layout.notes.entries()) notice.append(rich('p', 'book-notice-note', note, layout.noteRuby?.[index]));
    if (layout.footer) notice.append(rich('p', 'book-sports-footer', layout.footer, layout.footerRuby));
    target.replaceChildren(notice);
    return;
  }
  const notice = element('section', 'book-notice');
  const header = element('div', 'book-notice-header');
  header.append(element('h3', '', layout.title), element('span', 'book-notice-badge', layout.badge));
  notice.append(header);
  const bullets = element('ul', 'book-notice-bullets');
  for (const bullet of layout.bullets) bullets.append(element('li', '', bullet));
  notice.append(bullets);
  const tableWrap = element('div', 'book-notice-table-wrap');
  const table = element('table', 'book-notice-table');
  const head = element('thead');
  const headings = element('tr');
  for (const column of layout.columns) headings.append(element('th', '', column));
  head.append(headings);
  const body = element('tbody');
  for (const row of layout.rows) {
    const line = element('tr');
    for (const cell of row) line.append(element('td', '', cell));
    body.append(line);
  }
  table.append(head, body);
  tableWrap.append(table);
  notice.append(tableWrap);
  for (const note of layout.notes) notice.append(element('p', 'book-notice-note', note));
  notice.append(element('p', 'book-notice-warning', layout.warning));
  target.replaceChildren(notice);
}

function studyQuestions() {
  return category === 'book' ? (privateDeck?.manifest.questions ?? []) : questions();
}

// Readings for the built-in vocabulary set (written word → hiragana), used for furigana.
const WORD_READINGS = new Map(STARTER_QUESTIONS.filter(q => q.id.startsWith('word-vocabulary-'))
  .map(q => [q.choices[q.answer], q.prompt]));
let furiganaOn = read(FURIGANA_KEY, false) === true;
const showsFurigana = question => furiganaOn && supportsFurigana(question);
const supportsFurigana = question => question?.category === 'synonyms' && !question.questionText;
function renderFuriganaToggle() {
  $('furigana-toggle').hidden = !supportsFurigana(current);
  $('furigana-toggle').setAttribute('aria-pressed', String(furiganaOn));
  $('furigana-state').textContent = furiganaOn ? 'On' : 'Off';
}
// Draw (or clear) readings over the current prompt and choices without reshuffling them.
function applyFurigana() {
  renderFuriganaToggle();
  if (!supportsFurigana(current)) return;
  const on = showsFurigana(current);
  const paint = (target, word) => on ? renderFurigana(target, word, WORD_READINGS.get(word)) : (target.textContent = word);
  paint($('question-prompt'), current.prompt);
  document.querySelectorAll('#choices [data-choice-index]').forEach(span => paint(span, current.choices[Number(span.dataset.choiceIndex)]));
  $('play-view').classList.toggle('has-furigana', on);
}

function questions() {
  const hidden = new Set(bank.hidden);
  return [
    ...STARTER_QUESTIONS.filter(q => !hidden.has(q.id)).map(q => bank.overrides[q.id] ?? q),
    ...bank.custom,
  ];
}

function show(view) {
  for (const name of ['home','play','section','result','bank','favorites']) $(name + '-view').hidden = name !== view;
  currentView = view;
  $('app').classList.toggle('quiz-active', view === 'play');
}

function favoriteKey(question = current) {
  return JSON.stringify([category === 'book' ? selectedBookId : 'quick', question.id]);
}
function updateFavoriteControls() {
  $('favorites-count').textContent = String(favorites.length);
  const active = Boolean(current && favorites.some(item => item.key === favoriteKey()));
  $('favorite-question').setAttribute('aria-pressed', String(active));
  $('bookmark-action-label').textContent = active ? 'Bookmarked' : 'Bookmark';
  $('favorite-question').title = active ? 'Remove bookmark' : 'Bookmark this question';
}
function toggleFavorite() {
  if (!current || currentView !== 'play') return;
  const key = favoriteKey();
  const next = favorites.some(item => item.key === key)
    ? favorites.filter(item => item.key !== key)
    : [...favorites, {key, id:current.id, bookId:category === 'book' ? selectedBookId : null,
      title:category === 'book' ? bookTitle(privateDeck) : `${LABELS[current.category]} practice`,
      label:category === 'book' ? bookPosition(current) : `${LABELS[current.category]} question`,
      preview:current.questionText?.prompt || current.prompt || current.bookPrompt || current.passage?.slice(0,120) || ''}];
  if (!write(FAVORITES_KEY, next)) {setChoiceHint('Could not save bookmarks in this browser.'); return;}
  favorites = next;
  updateFavoriteControls();
}
function resolvedFavorite(item) {
  const deck = item.bookId ? privateDecks.get(item.bookId) : null;
  const question = item.bookId ? deck?.manifest.questions.find(q => q.id === item.id)
    : questions().find(q => q.id === item.id);
  return question ? {item, question, deck} : null;
}
function removeFavoriteFromList(key) {
  const index = favorites.findIndex(item => item.key === key);
  if (index < 0) return;
  const next = favorites.filter(item => item.key !== key);
  if (!write(FAVORITES_KEY, next)) {
    $('favorites-status').textContent = 'Could not remove this bookmark. Browser storage is unavailable.';
    return;
  }
  favorites = next;
  $('favorites-status').textContent = '';
  renderFavorites();
  const remaining = $('favorites-list').querySelectorAll('.favorite-remove');
  (remaining[Math.min(index, remaining.length - 1)] || $('favorites-home')).focus();
}
function renderFavorites() {
  const list = $('favorites-list');
  list.replaceChildren();
  $('favorites-empty').hidden = favorites.length > 0;
  for (const item of favorites) {
    const resolved = resolvedFavorite(item);
    const row = document.createElement('div'); row.className = 'favorites-row';
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'favorites-item';
    const title = document.createElement('strong'); title.textContent = item.title || 'Study question';
    const label = document.createElement('small'); label.textContent = item.label || item.id;
    const preview = document.createElement('span'); preview.textContent = resolved ? item.preview : 'Material unavailable in this browser. Import it again to review this bookmark.';
    button.append(title,label,preview);
    button.disabled = !resolved;
    if (resolved) button.addEventListener('click', () => openFavorite(item.key));
    const remove = document.createElement('button');
    remove.type = 'button'; remove.className = 'favorite-remove'; remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${item.label || item.id} from bookmarks`);
    remove.addEventListener('click', () => removeFavoriteFromList(item.key));
    row.append(button, remove);
    list.append(row);
  }
  updateFavoriteControls();
}
function showFavorites() {
  stopAudio();
  clearPrivateImages();
  if (favoriteReview && favoriteOrigin) {
    if (privateDecks.has(favoriteOrigin.selectedBookId)) selectBook(favoriteOrigin.selectedBookId, false);
    category = favoriteOrigin.category;
    document.querySelectorAll('.category').forEach(button => {
      const active = button.dataset.category === category && (category !== 'book' || button.dataset.bookId === selectedBookId);
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }
  favoriteOrigin = null;
  favoriteReview = false;
  round = null;
  current = null;
  $('favorites-status').textContent = '';
  renderFavorites();
  show('favorites');
}
function openFavorite(key) {
  reviewEntries = favorites.map(resolvedFavorite).filter(Boolean);
  reviewIndex = reviewEntries.findIndex(entry => entry.item.key === key);
  if (reviewIndex < 0) return;
  favoriteOrigin = {category, selectedBookId};
  favoriteReview = true;
  const entry = reviewEntries[reviewIndex];
  if (entry.deck) selectBook(entry.item.bookId, false);
  else category = 'all';
  $('practice-home').textContent = '← Bookmarks';
  show('play');
  renderQuestion();
}
function nextFavorite() {
  while (++reviewIndex < reviewEntries.length && !favorites.some(item => item.key === reviewEntries[reviewIndex].item.key)) {}
  if (reviewIndex >= reviewEntries.length) {showFavorites(); return;}
  const entry = reviewEntries[reviewIndex];
  if (entry.deck) selectBook(entry.item.bookId, false);
  else category = 'all';
  renderQuestion();
}

function setAudioButtonPlaying(playing) {
  const button = $('play-audio');
  button.disabled = playing;
  button.classList.toggle('is-playing', playing);
  button.textContent = playing ? 'Playing audio…' : '▶ Play audio';
  button.setAttribute('aria-label', playing ? 'Japanese audio is playing' : 'Play Japanese audio');
}

function stopAudio() {
  if (audio) {audio.pause(); audio.currentTime = 0; audio = null;}
  activeSpeech = null;
  window.speechSynthesis?.cancel();
  setAudioButtonPlaying(false);
}

function chime(correct) {
  try {
    audioContext ??= new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(correct ? 560 : 260, now);
    oscillator.frequency.exponentialRampToValueAtTime(correct ? 840 : 190, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(now); oscillator.stop(now + 0.18);
  } catch {}
}

function setChoiceHint(message, keyboardOnly = false) {
  const hint = $('choice-hint');
  hint.textContent = message;
  hint.classList.toggle('keyboard-only', keyboardOnly);
}

function playListening() {
  if (!current || current.category !== 'listening') return;
  stopAudio();
  if (current.audioUrl || current.audioAsset) {
    const url = current.audioAsset ? privateAssetUrl(privateDeck, current.audioAsset) : current.audioUrl;
    if (current.audioAsset && url.startsWith('blob:')) privateUrls.push(url);
    const clipAudio = new Audio(url);
    audio = clipAudio;
    setAudioButtonPlaying(true);
    clipAudio.addEventListener('pause', () => {
      if (audio === clipAudio) setAudioButtonPlaying(false);
    });
    clipAudio.addEventListener('ended', () => {
      if (audio === clipAudio) setAudioButtonPlaying(false);
    });
    if (Number.isFinite(current.audioStart)) {
      const clip = current;
      clipAudio.addEventListener('loadedmetadata', () => {
        if (audio === clipAudio && current === clip) {
          clipAudio.currentTime = clip.audioStart;
          clipAudio.play().catch(fallback);
        }
      }, {once:true});
      clipAudio.addEventListener('timeupdate', () => {
        if (audio === clipAudio && current === clip && clipAudio.currentTime >= clip.audioEnd) clipAudio.pause();
      });
    }
    let fallbackStarted = false;
    const fallback = () => {
      if (fallbackStarted || audio !== clipAudio) return;
      fallbackStarted = true;
      audio = null;
      setAudioButtonPlaying(false);
      speakListening();
    };
    clipAudio.addEventListener('error', fallback, {once:true});
    if (Number.isFinite(current.audioStart)) clipAudio.load();
    else clipAudio.play().catch(fallback);
    return;
  }
  speakListening();
}

function speakListening() {
  if (!current.audioText) {
    setChoiceHint(current.publicExam
      ? 'Official JLPT audio could not play. Open the source link on the main screen to listen there.'
      : 'Audio could not play. Check this question’s audio URL in the question bank.');
    return;
  }
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    setChoiceHint('Audio could not play. Add a working audio URL or use a browser with Japanese speech.');
    return;
  }
  const utterance = new SpeechSynthesisUtterance(current.audioText);
  utterance.lang = 'ja-JP';
  utterance.rate = 0.86;
  const voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith('ja'));
  if (voice) utterance.voice = voice;
  activeSpeech = utterance;
  const finish = () => {
    if (activeSpeech !== utterance) return;
    activeSpeech = null;
    setAudioButtonPlaying(false);
  };
  utterance.onend = finish;
  utterance.onerror = finish;
  setAudioButtonPlaying(true);
  try {speechSynthesis.speak(utterance);}
  catch {finish(); setChoiceHint('Audio could not play. Check this question’s audio source.');}
}

// ---- Test mode: timed sections, answers checked only at the end ----
const testRunKey = id => `${TEST_RUN_KEY}:${id}`;
const testModeAvailable = () => category === 'book' && Boolean(privateDeck) && isScoredExam() && supportsTestMode(privateDeck.manifest.questions);
const storedTestAttempt = (id = selectedBookId) => normalizeTestAttempt(read(testRunKey(id), null));
const saveTestRun = () => write(testRunKey(testRun.bookId), testRun.attempt);
const testSection = () => testRun.sections[testRun.attempt.sectionIndex];
function testPosition() {
  const section = testSection();
  const position = testRun.attempt.positions[section.id] ?? 0;
  return Math.min(Math.max(0, Number.isInteger(position) ? position : 0), section.numbers.length - 1);
}
const testQuestion = () => testRun.questions.get(testSection().numbers[testPosition()]);
function startTest() {
  if (!testModeAvailable()) return;
  favoriteReview = false;
  $('practice-home').textContent = '← Main screen';
  const deckQuestions = privateDeck.manifest.questions;
  let attempt = storedTestAttempt();
  if (!attempt || attempt.phase === 'done') attempt = newTestAttempt();
  testRun = {bookId:selectedBookId, questions:new Map(deckQuestions.map(question => [question.number, question])),
    sections:buildTestSections(deckQuestions), attempt, notice:''};
  round = {presented:0, answered:0, correct:0, missed:new Set(), skipped:new Set(), lastId:null, quickJourney:null, position:0, total:0};
  if (!saveTestRun()) {
    testRun = null;
    $('category-count').textContent = 'Could not start the test. Browser storage is unavailable.';
    return;
  }
  write(LAST_STARTED_KEY, {category:'book', bookId:selectedBookId, mode:'test'});
  updateResume();
  continueTest();
}
function continueTest() {
  const attempt = testRun.attempt;
  if (attempt.phase === 'running' && Date.now() >= attempt.deadline) closeSection(true);
  else if (attempt.phase === 'done') showTestResult();
  else if (attempt.phase === 'intro') showSectionIntro();
  else {show('play'); startTestClock(); renderQuestion();}
}
function showSectionIntro() {
  stopTestClock(); stopAudio(); clearPrivateImages();
  const section = testSection();
  const index = testRun.attempt.sectionIndex;
  $('section-eyebrow').textContent = `${bookTitle(privateDeck).toUpperCase()} · SECTION ${index + 1} OF ${testRun.sections.length}`;
  $('section-heading').textContent = section.japanese;
  $('section-title').textContent = section.title;
  $('section-minutes').textContent = `${section.minutes} min`;
  $('section-questions').textContent = String(section.numbers.length);
  $('section-notice').textContent = testRun.notice;
  $('section-notice').hidden = !testRun.notice;
  testRun.notice = '';
  $('section-begin').textContent = index === 0 ? 'Begin the test →' : 'Begin section →';
  show('section');
  $('section-begin').focus({preventScroll:true});
}
function beginSection() {
  if (!testRun || testRun.attempt.phase !== 'intro') return;
  testRun.attempt = beginTestSection(testRun.attempt, testRun.sections);
  saveTestRun();
  show('play');
  startTestClock();
  renderQuestion();
}
function closeSection(timeUp) {
  const section = testSection();
  testRun.attempt = closeTestSection(testRun.attempt, testRun.sections, timeUp ? testRun.attempt.deadline : Date.now());
  saveTestRun();
  testRun.notice = timeUp ? `Time is up. The ${section.short} section has closed.` : `${section.short} section submitted.`;
  if (testRun.attempt.phase === 'done') showTestResult();
  else showSectionIntro();
}
function endSectionEarly() {
  if (!testRun || testRun.attempt.phase !== 'running') return;
  const section = testSection();
  const open = section.numbers.filter(number => !Number.isInteger(testRun.attempt.answers[number])).length;
  const last = testRun.attempt.sectionIndex === testRun.sections.length - 1;
  const left = formatClock(testRun.attempt.deadline - Date.now());
  if (!confirm(`${last ? 'Finish the test' : `End the ${section.short} section`} now? You still have ${left} left.`
    + `${open ? ` ${open} question${open === 1 ? ' is' : 's are'} unanswered.` : ''} You cannot return to this section afterward.`)) return;
  closeSection(false);
}
function startTestClock() {
  stopTestClock();
  updateTestClock();
  testTimer = setInterval(updateTestClock, 1000);
}
function stopTestClock() {
  clearInterval(testTimer);
  testTimer = null;
}
function updateTestClock() {
  if (!testRun || testRun.attempt.phase !== 'running') {stopTestClock(); return;}
  const left = testRun.attempt.deadline - Date.now();
  const clock = $('test-clock');
  clock.textContent = formatClock(left);
  clock.classList.toggle('is-low', left <= 5 * 60000);
  clock.classList.toggle('is-urgent', left <= 60000);
  clock.setAttribute('aria-label', `${formatClock(left)} left in this section`);
  if (left <= 0 && currentView === 'play') closeSection(true);
}
function goToTestQuestion(position) {
  const section = testSection();
  if (position < 0 || position >= section.numbers.length || position === testPosition()) return;
  testRun.attempt.positions[section.id] = position;
  saveTestRun();
  renderQuestion();
}
const moveTest = step => goToTestQuestion(testPosition() + step);
function chooseTestAnswer(index) {
  testRun.attempt.answers[current.number] = index;
  saveTestRun();
  paintTestChoices();
  renderTestNav();
}
function paintTestChoices() {
  const chosen = testRun.attempt.answers[current.number];
  [...$('choices').children].forEach((button, index) => {
    button.classList.toggle('is-selected', index === chosen);
    button.setAttribute('aria-pressed', String(index === chosen));
  });
}
function renderTestNav() {
  const section = testSection();
  const nav = $('test-nav');
  if (nav.dataset.section !== `${testRun.bookId}:${section.id}`) {
    nav.dataset.section = `${testRun.bookId}:${section.id}`;
    nav.replaceChildren(...section.numbers.map((number, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'test-nav-item';
      button.textContent = String(index + 1);
      button.addEventListener('click', () => goToTestQuestion(index));
      return button;
    }));
  }
  const position = testPosition();
  let answeredCount = 0;
  section.numbers.forEach((number, index) => {
    const button = nav.children[index];
    const done = Number.isInteger(testRun.attempt.answers[number]);
    if (done) answeredCount++;
    button.classList.toggle('is-answered', done);
    button.classList.toggle('is-current', index === position);
    if (index === position) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current');
    button.setAttribute('aria-label', `Question ${index + 1}${done ? ', answered' : ', unanswered'}`);
  });
  nav.dataset.summary = `${answeredCount} of ${section.numbers.length} answered`;
}
function applyTestView() {
  const on = Boolean(testRun) && testRun.attempt.phase === 'running';
  $('play-view').classList.toggle('is-test-mode', on);
  $('test-clock').hidden = !on;
  $('test-nav').hidden = !on;
  $('test-controls').hidden = !on;
  if (!on) return;
  const section = testSection();
  const position = testPosition();
  const last = position === section.numbers.length - 1;
  $('skip').hidden = true;
  $('next').hidden = true;
  $('practice-title').textContent = `${bookTitle(privateDeck)} · Test mode`;
  $('question-count').textContent = `${section.short.toUpperCase()} · ${position + 1} / ${section.numbers.length}`;
  $('test-prev').disabled = position === 0;
  $('test-next').disabled = last;
  $('test-end').textContent = testRun.attempt.sectionIndex === testRun.sections.length - 1 ? 'Finish test' : 'End section';
  setChoiceHint('Answers are checked at the end · ← → to move · 1–4 to choose', true);
  paintTestChoices();
  renderTestNav();
  updateTestClock();
}
function showTestResult() {
  stopTestClock(); stopAudio(); clearPrivateImages();
  const score = scoreTest(privateDeck.manifest.questions, testRun.attempt.answers);
  $('result-eyebrow').textContent = 'JLPT N4 · TEST MODE RESULT';
  $('result-heading').textContent = score.passed ? '合格' : '不合格';
  $('result-summary').textContent = `${score.passed ? 'Passed' : 'Did not pass'} · ${score.total} / 180 · ${bookTitle(privateDeck)}`;
  $('result-numbers').hidden = true;
  renderTestReport($('exam-result-report'), score, testRun.attempt);
  $('result-note').textContent = 'Your practice-mode progress for this test is unchanged.';
  $('again').hidden = false;
  $('again').textContent = 'Take the test again →';
  $('again').dataset.mode = 'test';
  testRun = null;
  updateHome();
  refreshBookCards();
  show('result');
}
function renderTestReport(target, score, attempt, compact = false) {
  target.hidden = false;
  target.classList.add('test-report');
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const heading = make('h3', '', compact ? 'Last test-mode result' : 'Score report');
  const verdict = make('strong', `exam-verdict ${score.passed ? 'meets' : 'below'}`,
    score.passed ? '合格 Passed' : '不合格 Did not pass');
  const table = make('table', 'test-score-table');
  const head = make('tr');
  head.append(make('th', '', 'Scores by scoring section'), make('th', '', 'Score'), make('th', '', 'Pass mark'));
  table.append(head);
  const rows = [
    ['言語知識（文字・語彙・文法）・読解', 'Language Knowledge (Vocabulary/Grammar) · Reading', score.languageReading, 120, TEST_PASS_MARKS.languageReading, score.sectionPass.languageReading],
    ['聴解', 'Listening', score.listening, 60, TEST_PASS_MARKS.listening, score.sectionPass.listening],
    ['総合得点', 'Total score', score.total, 180, TEST_PASS_MARKS.total, score.total >= TEST_PASS_MARKS.total],
  ];
  rows.forEach(([japanese, english, points, max, mark, ok], index) => {
    const row = make('tr', index === rows.length - 1 ? 'is-total' : '');
    const name = make('td');
    name.append(make('span', 'test-score-ja', japanese), make('span', 'test-score-en', english));
    const value = make('td', `test-score-value ${ok ? 'meets' : 'below'}`, `${points} / ${max}`);
    row.append(name, value, make('td', 'test-score-mark', String(mark)));
    table.append(row);
  });
  const reference = make('div', 'test-reference');
  reference.append(make('span', 'test-reference-title', '参考情報 Reference information'));
  for (const [japanese, english, grade] of [['文字・語彙', 'Vocabulary', score.reference.vocabulary], ['文法', 'Grammar', score.reference.grammar]]) {
    const cell = make('div', 'test-reference-cell');
    cell.append(make('span', '', `${japanese} ${english}`), make('strong', '', grade));
    reference.append(cell);
  }
  reference.append(make('small', '', 'A: 67% or more correct · B: 34% to under 67% · C: under 34%'));
  target.replaceChildren(heading, verdict, table, reference);
  if (!compact) {
    const details = make('div', 'test-section-details');
    details.append(make('h4', '', 'By section'));
    for (const section of buildTestSections(privateDeck.manifest.questions)) {
      const result = score.sections[section.id];
      const used = attempt.used?.[section.id];
      const row = make('div', 'test-section-row');
      row.append(make('strong', '', section.title),
        make('span', '', `${result.correct} / ${result.total} correct${result.unanswered ? ` · ${result.unanswered} unanswered` : ''}`
          + (Number.isFinite(used) ? ` · ${attempt.closedByTime?.[section.id] ? 'time ran out' : `${formatClock(used)} of ${section.minutes}:00 used`}` : '')));
      if (result.missed.length) {
        const positions = result.missed.map(number => section.numbers.indexOf(number) + 1);
        row.append(make('small', '', `Answered incorrectly: question${positions.length === 1 ? '' : 's'} ${positions.join(', ')}`));
      }
      details.append(row);
    }
    target.append(details);
  }
  target.append(make('p', 'exam-caveat', 'Scores are scaled from your percentage correct. The official JLPT uses scaled scores based on answer patterns, so this is a practice estimate, not an official result.'));
}
function updateTestHome() {
  const available = testModeAvailable();
  $('start-test').hidden = !available;
  $('start').replaceChildren(document.createTextNode(available ? 'Practice ' : 'Start practicing '),
    Object.assign(document.createElement('span'), {textContent:'↗'}));
  if (!available) return;
  const attempt = storedTestAttempt();
  const sections = buildTestSections(privateDeck.manifest.questions);
  const inProgress = attempt && attempt.phase !== 'done';
  $('start-test').textContent = inProgress ? 'Resume test' : 'Start test';
  $('start-test').title = inProgress
    ? `Test in progress · ${sections[attempt.sectionIndex].short}${attempt.phase === 'running' ? ` · ${formatClock(attempt.deadline - Date.now())} left` : ''}`
    : `Timed like the real test: ${sections.map(item => `${item.short} ${item.minutes} min`).join(', ')}. Answers are checked at the end.`;
  if (attempt?.phase === 'done') renderTestReport($('exam-home-report'), scoreTest(privateDeck.manifest.questions, attempt.answers), attempt, true);
}

function renderExamReport(target) {
  const active = category === 'book' && isScoredExam() && Boolean(privateDeck);
  target.hidden = !active;
  target.classList.remove('test-report');
  target.replaceChildren();
  if (!active) return;
  const score = examScore();
  const add = (tag, className, textValue) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = textValue;
    target.append(node);
    return node;
  };
  add('h3', '', 'JLPT N4 practice result');
  if (!score.complete) {
    add('p', '', score.visited === 0 && bookStats().firstPassComplete
      ? 'This book was started before practice scoring was added. Reset it to start a scored first pass.'
      : `${score.visited} of ${score.total} first-pass questions recorded. Your estimate appears after all questions, including skipped ones, have been visited.`);
    return;
  }
  add('strong', `exam-verdict ${score.estimate.meetsThresholds ? 'meets' : 'below'}`,
    score.estimate.meetsThresholds ? 'Meets the N4 practice thresholds' : 'Below the N4 practice thresholds');
  const rows = [
    ['Language Knowledge + Reading',score.estimate.languageReading,120,38,score.sections.languageReading],
    ['Listening',score.estimate.listening,60,19,score.sections.listening],
  ];
  const list = add('div', 'exam-score-rows', '');
  for (const [label,points,max,minimum,section] of rows) {
    const row = document.createElement('div');
    const name = document.createElement('span');name.textContent = `${label} · ${section.correct}/${section.total} correct`;
    const value = document.createElement('strong');value.textContent = `${points}/${max}`;
    const mark = document.createElement('small');mark.textContent = `Minimum ${minimum}`;
    row.append(name,value,mark);list.append(row);
  }
  const total = add('p', 'exam-total', `Estimated total: ${score.estimate.total}/180 · Minimum 90`);
  total.setAttribute('aria-label', total.textContent);
  add('p', 'exam-caveat', 'Estimated from first-pass answers. The official JLPT uses scaled scores based on answer patterns, so this is not an official score or a guaranteed pass result.');
  const link = document.createElement('a');
  link.href = 'https://www.jlpt.jp/sp/e/guideline/results.html';
  link.target = '_blank';link.rel = 'noopener noreferrer';link.textContent = 'Official N4 scoring rules ↗';
  target.append(link);
}

function updateHome() {
  const selectedCard = [...document.querySelectorAll('.book-category:not([hidden])')]
    .find(card => card.dataset.bookId === selectedBookId);
  if (libraryTab !== 'quick' && (category !== 'book' || !selectedCard)) {
    $('category-count').textContent = '';
    $('start').disabled = true;
    $('book-home-hero').hidden = true;
    $('book-source').hidden = true;
    $('progress-art').hidden = true;
    $('progress-heading').textContent = libraryTab === 'books' ? 'STUDY BOOKS' : 'PRACTICE TESTS';
    $('stat-grid').hidden = true;
    $('review-note').textContent = libraryTab === 'books'
      ? 'Import a study book to see your progress.'
      : 'Choose a practice test to see your progress.';
    $('exam-home-report').hidden = true;
    $('start-test').hidden = true;
    updateResume();
    return;
  }
  $('stat-grid').hidden = false;
  const deck = studyQuestions();
  const scopedDeck = category === 'all' || category === 'book' ? deck : deck.filter(q => q.category === category);
  const count = scopedDeck.length;
  const stats = bookStats();
  $('category-count').textContent = category === 'book'
    ? deckKind(privateDeck) === 'tests' && stats.firstPassComplete ? `Next: question 1 of ${bookTotal()}`
      : stats.complete ? `Perfect ${bookTotal()} complete` : stats.firstPassComplete
      ? `${stats.remaining} question${stats.remaining === 1 ? '' : 's'} to revisit (${stats.skipped} skipped)`
      : `Next: ${bookPosition(privateDeck?.manifest.questions.find(question => question.number === nextBookNumber(bookJourney, bookTotal())))}`
    : ['kanji','vocabulary','synonyms'].includes(category)
      ? `Next: ${roundLabel(quickJourneyFor(category, deck).nextNumber, count).replace('Question', 'question').replace(/^Round/, 'round')}`
      : `${count} question${count === 1 ? '' : 's'} in this set`;
  $('start').disabled = count === 0 || (category === 'book' && stats.complete && deckKind(privateDeck) !== 'tests');
  $('book-home-hero').hidden = category !== 'book' || !selectedCoverUrl();
  $('book-source').hidden = category !== 'book' || !privateDeck?.publicBase || !privateDeck.manifest.sourceUrl;
  $('progress-art').hidden = category === 'book' && Boolean(selectedCoverUrl());
  $('progress-heading').textContent = category === 'book' ? 'BOOK PROGRESS'
    : category === 'all' ? 'ALL QUICK PRACTICE' : `${LABELS[category].toUpperCase()} PROGRESS`;
  const bookIds = category === 'book' ? new Set(deck.map(q => q.id)) : null;
  const quickCategories = category !== 'book' && category !== 'all'
    ? new Map([...STARTER_QUESTIONS,...bank.custom].map(q => [q.id,(bank.overrides[q.id] ?? q).category])) : null;
  const records = Object.entries(saved.progress)
    .filter(([id, progress]) => (category === 'book' ? bookIds.has(id)
      : category === 'all' ? !id.startsWith('private-') : quickCategories.get(id) === category)
      && progress && Number.isFinite(progress.seen))
    .map(([, progress]) => progress);
  const total = records.reduce((n,p) => n + p.seen, 0);
  const correct = records.reduce((n,p) => n + p.correct, 0);
  $('stat-answered').textContent = total.toLocaleString();
  $('stat-accuracy').textContent = total ? `${Math.round(correct / total * 100)}%` : '—';
  const needsReview = scopedDeck.filter(q => saved.progress[q.id]?.lapses > 0 && saved.progress[q.id].dueAt <= saved.turn).length;
  $('review-note').textContent = category === 'book'
    ? stats.complete ? `Perfect ${bookTotal()}! Every book question has been answered correctly.`
      : stats.firstPassComplete ? `First pass complete. Revisit ${stats.remaining} question${stats.remaining === 1 ? '' : 's'} until all ${bookTotal()} are mastered.`
      : `${stats.seen} of ${bookTotal()} visited in order. Skipped and missed questions return after the first pass.`
    : needsReview ? `${needsReview} question${needsReview === 1 ? '' : 's'} ready for another look. Missed items come back before new ones.`
      : 'Every answer shapes your practice. Questions you miss return sooner.';
  renderExamReport($('exam-home-report'));
  updateTestHome();
  updateResume();
}

function renderBookQuestionText(target, value, annotations = [], focus = '') {
  const focusRanges = (Array.isArray(focus) ? focus : [focus]).filter(Boolean)
    .map(phrase => [value.indexOf(phrase), phrase.length])
    .filter(([start]) => start >= 0)
    .map(([start, length]) => [start, start + length]);
  const focused = (start, end) => focusRanges.some(([from, to]) => start >= from && end <= to);
  const parts = [];
  let continuousUnderline = null;
  function addPart(content, underlined) {
    if (!underlined) {
      continuousUnderline = null;
      parts.push(content);
      return;
    }
    if (!continuousUnderline) {
      continuousUnderline = document.createElement('u');
      parts.push(continuousUnderline);
    }
    continuousUnderline.append(content);
  }
  let at = 0;
  function addText(start, end) {
    if (start >= end) return;
    const boundaries = [start, end];
    for (const [from, to] of focusRanges) {
      if (from > start && from < end) boundaries.push(from);
      if (to > start && to < end) boundaries.push(to);
    }
    boundaries.sort((a, b) => a - b);
    for (let index = 0; index < boundaries.length - 1; index++) {
      const from = boundaries[index], to = boundaries[index + 1];
      const content = document.createTextNode(value.slice(from, to).replace(/([（(])[\s\u3000]*([）)])/g, '$1\u3000\u3000\u3000$2'));
      addPart(content, focused(from, to));
    }
  }
  for (const item of annotations || []) {
    addText(at, item.start);
    const ruby = document.createElement('ruby');
    ruby.append(document.createTextNode(item.text));
    const reading = document.createElement('rt'); reading.textContent = item.reading; ruby.append(reading);
    addPart(ruby, focused(item.start, item.start + item.text.length));
    at = item.start + item.text.length;
  }
  addText(at, value.length);
  target.replaceChildren(...parts);
}

function elementChoiceNumber(number) {
  const label = document.createElement('span');
  label.className = 'book-choice-index';
  label.textContent = number;
  return label;
}

function nextRegularQuestion() {
  const deck = studyQuestions();
  let available = deck.filter(question => !round.skipped.has(question.id));
  if (!available.some(question => category === 'all' || question.category === category)) {
    const skippedEveryQuestion = deck.filter(question => category === 'all' || question.category === category)
      .every(question => round.skipped.has(question.id));
    const resetSkipOnlyPass = skippedEveryQuestion && !round.quickJourney.answeredInCycle;
    round.skipped.clear();
    available = deck;
    round.quickJourney.skippedIds = [];
    round.quickJourney.answeredInCycle = false;
    if (resetSkipOnlyPass) round.quickJourney.nextNumber = 1;
    saveQuickJourney(category, round.quickJourney);
  }
  const activeCategories = CATEGORIES.filter(name => available.some(question => question.category === name));
  const practiceCategory = category === 'all'
    ? activeCategories[(round.presented + round.mixOffset) % activeCategories.length]
    : category;
  return nextQuestion(available, practiceCategory, saved.progress, saved.turn, round.lastId);
}

function renderBookProgress() {
  const track = $('progress-track');
  track.hidden = favoriteReview || category !== 'book' || Boolean(testRun);
  if (track.hidden) return;
  const total = bookTotal();
  if (track.children.length !== total) {
    const markers = document.createDocumentFragment();
    for (let number = 1; number <= total; number++) {
      const marker = document.createElement('span');
      marker.className = 'progress-marker';
      markers.append(marker);
    }
    track.replaceChildren(markers);
    track.style.setProperty('--progress-columns', Math.ceil(total / (total > 200 ? 2 : 1)));
    track.style.setProperty('--progress-mobile-columns', Math.ceil(total / (total > 200 ? 4 : 2)));
    track.classList.toggle('is-dense', total > 300);
  }
  const missed = new Set(bookJourney.missed);
  const skipped = new Set(bookJourney.skipped);
  const seen = Math.min(total, bookJourney.nextNumber - 1);
  for (let index = 0; index < total; index++) {
    const number = index + 1;
    const status = number > seen ? 'unanswered'
      : missed.has(number) ? 'wrong'
      : skipped.has(number) ? 'skipped' : 'correct';
    const marker = track.children[index];
    if (marker.dataset.status !== status) {
      marker.dataset.status = status;
      marker.className = `progress-marker is-${status}`;
    }
    marker.title = `Question ${number}: ${status === 'wrong' ? 'incorrect' : status}`;
  }
  track.setAttribute('aria-label', `${seen - missed.size - skipped.size} correct, ${missed.size} incorrect, ${skipped.size} skipped, ${total - seen} unanswered of ${total} questions`);
}

function examChoiceColumns(question) {
  if (question.choiceColumns) return question.choiceColumns;
  if (question.bookStyle !== 'jlpt') return null;
  if (question.spokenChoices || question.choiceCount === 3) return 3;
  if (question.imageChoices) return 2;
  const section = `${question.sourceSection || ''} ${question.sectionLabel || ''}`.toLowerCase();
  const choices = Array.isArray(question.questionText?.choices) ? question.questionText.choices : [];
  const longest = Math.max(0, ...choices.map(choice => String(choice?.text ?? choice ?? '').length));
  if (question.category === 'reading' || question.category === 'listening') return 1;
  if (question.category === 'vocabulary') {
    if (/problem [45]|section 6/.test(section) || longest > 15) return 1;
    return longest > 6 ? 2 : 4;
  }
  if (/problem 2/.test(section)) return 2;
  if (/problem 3|section 7/.test(section)) return longest > 5 ? 2 : 4;
  if (longest > 13) return 1;
  return longest > 6 ? 2 : 4;
}

function renderQuestion() {
  renderQuestionBody();
  applyTestView();
}

function renderQuestionBody() {
  stopAudio();
  clearPrivateImages();
  const pending = !favoriteReview && category !== 'book' && round.resumePendingId
    ? studyQuestions().find(question => question.id === round.resumePendingId && (category === 'all' || question.category === category))
    : null;
  current = testRun ? testQuestion() : favoriteReview ? reviewEntries[reviewIndex]?.question : category === 'book'
    ? privateDeck?.manifest.questions.find(question => question.number === nextBookNumber(bookJourney, bookTotal()))
    : pending || nextRegularQuestion();
  if (!current) {show('home'); return;}
  if (!favoriteReview && category !== 'book') {
    round.presented++;
    round.position = round.quickJourney.nextNumber;
    round.quickJourney.pendingId = current.id;
    round.resumePendingId = null;
    saveQuickJourney(category, round.quickJourney);
  }
  if (!favoriteReview) round.lastId = current.id;
  answered = false;
  updateFavoriteControls();
  const choiceColumns = examChoiceColumns(current);
  const genkiTextbook = current.id.startsWith('private-genki-i-textbook-');
  const textbookPage = genkiTextbook ? Number(current.textbookPage || current.id.match(/-(\d{3})$/)?.[1]) : null;
  const hasGenkiLayout = genkiTextbook && ([48,49,50,51].includes(textbookPage) || Array.isArray(current.ocrLines) && current.ocrLines.length > 0);
  $('play-view').classList.toggle('is-book', Boolean(current.questionAsset));
  $('play-view').classList.toggle('is-written', current.responseMode === 'written');
  $('play-view').classList.toggle('is-jlpt-workbook', Boolean(current.publicExam || current.bookStyle === 'jlpt'));
  $('play-view').classList.toggle('is-public-exam', Boolean((current.publicExam || current.bookStyle === 'jlpt') && (choiceColumns || !current.questionText || current.imageChoices || current.spokenChoices && current.choiceCount === 3)));
  $('play-view').classList.toggle('is-single-column-text-choices', Boolean(choiceColumns === 1 && current.questionText && !current.imageChoices && !current.spokenChoices));
  $('play-view').classList.toggle('is-printed-essay-choices', Boolean(current.id.startsWith('jlpt-n4-2012-0') && current.passageLayout?.kind === 'jlpt-essay'));
  $('play-view').classList.toggle('is-sou-matome', isSouMatome());
  $('play-view').classList.toggle('is-jlpt-sample', current.id.startsWith('jlpt-n4-sample-'));
  $('play-view').classList.toggle('is-handwritten-reading', current.id === 'jlpt-n4-2016-062' || current.id === 'jlpt-n4-2016-064');
  const sampleHandwriting = /^jlpt-n4-sample-0(20|21|22|23|24)$/.test(current.id);
  $('play-view').classList.toggle('is-sample-handwriting', sampleHandwriting);
  $('play-view').classList.remove('has-answer');
  $('practice-title').textContent = favoriteReview ? `Bookmarks · ${reviewEntries[reviewIndex].item.title}` : category === 'book'
    ? bookTitle(privateDeck)
    : category === 'all' ? LABELS.all : `${LABELS[category]} practice`;
  $('question-count').textContent = favoriteReview ? reviewEntries[reviewIndex].item.label.toUpperCase() : category === 'book'
    ? current.week && current.day ? bookPosition(current).toUpperCase() : `QUESTION ${current.number} / ${bookTotal()}`
    : ['kanji','vocabulary','synonyms'].includes(category)
      ? (({round:pass, number}) => `${pass > 1 ? `ROUND ${pass} · ` : ''}QUESTION ${String(number).padStart(2,'0')} / ${round.total}`)(roundPosition(round.position, round.total))
    : `QUESTION ${String(round.position).padStart(2,'0')}`;
  renderBookProgress();
  const singleSkillPractice = category !== 'all' && category !== 'book';
  $('play-view').classList.toggle('is-single-skill-practice', singleSkillPractice);
  // The top row only holds the category label, so drop it when the label is hidden.
  document.querySelector('.question-meta').hidden = singleSkillPractice;
  $('question-category').hidden = singleSkillPractice;
  $('question-category').textContent = current.responseMode === 'written' ? current.sectionLabel.toUpperCase()
    : current.questionAsset
    ? (current.sectionLabel
      ? `${current.sectionLabel}${/\bquestion\s+\d+/i.test(current.sectionLabel) ? '' : ` · Question ${current.localQuestion || current.number}`}`.toUpperCase()
      : `${current.day ? `DAY ${current.day} · ` : `WEEK ${current.week} · `}${LABELS[current.category].toUpperCase()}`)
    : LABELS[current.category].toUpperCase();
  if (current.questionText) renderBookQuestionText($('question-prompt'), current.questionText.prompt, current.questionText.ruby, current.questionText.focus);
  else $('question-prompt').textContent = genkiTextbook
    ? `Complete the exercises on textbook page ${textbookPage}`
    : current.questionAsset ? (current.bookPrompt || `Book question ${current.number}`) : current.prompt;
  if (showsFurigana(current)) renderFurigana($('question-prompt'), current.prompt, WORD_READINGS.get(current.prompt));
  $('play-view').classList.toggle('has-furigana', showsFurigana(current));
  renderFuriganaToggle();
  $('question-prompt').hidden = Boolean(current.noPrintedPrompt) || current.category === 'listening' && /^音声を聞いて/u.test(current.questionText?.prompt || '');
  $('question-prompt').classList.toggle('book-heading', Boolean(current.questionAsset));
  $('question-prompt').classList.toggle('book-text-heading', Boolean(current.questionText));
  $('question-prompt').classList.toggle('jlpt-schedule-prompt', current.id === 'jlpt-n4-2016-069' || current.id === 'jlpt-n4-2016-070');
  $('book-original').hidden = !current.questionAsset || Boolean(current.noPrintedQuestion);
  $('book-original').open = Boolean(current.questionAsset && !current.noPrintedQuestion && !genkiTextbook && (current.responseMode === 'written' ? current.showOriginal : (!current.questionText || current.imageChoices)));
  $('book-original').querySelector('summary').textContent = current.publicExam ? 'Printed question' : 'View original printed question';
  $('genki-layout').hidden = !genkiTextbook;
  if (hasGenkiLayout) {
    renderGenkiLayout($('genki-layout'), {...current,textbookPage});
    if (textbookPage === 50 && current.genkiFigureAsset) showPrivateImage($('genki-map'), current.genkiFigureAsset);
    else if (textbookPage === 50) {
      const map=$('genki-map');
      map.hidden=true;
      map.insertAdjacentElement('afterend',Object.assign(document.createElement('p'),{textContent:'Reimport the updated textbook deck to see the map for this exercise.'}));
    }
  }
  else if (genkiTextbook) {
    const note = document.createElement('p');
    note.className = 'genki-reimport';
    note.textContent = 'This imported copy uses the older OCR format. Reimport the updated Genki I Textbook Exercises deck to see the corrected text layout.';
    $('genki-layout').replaceChildren(note);
  } else $('genki-layout').replaceChildren();
  const illustration = $('book-illustration');
  illustration.hidden = !current.illustrationRegion;
  if (current.illustrationRegion) {
    const region = current.illustrationRegion;
    illustration.style.width = `${region.width}px`;
    illustration.style.height = '';
    illustration.style.aspectRatio = `${region.width} / ${region.height}`;
    const image = $('book-illustration-image');
    image.style.width = `${region.pageWidth / region.width * 100}%`;
    image.style.left = `${-region.x / region.width * 100}%`;
    image.style.top = `${-region.y / region.height * 100}%`;
    showPrivateImage(image, current.illustrationAsset || current.questionAsset);
  }
  $('book-review-answer').hidden = true;
  $('book-rich-answer').hidden = true;
  $('book-explanation-image').hidden = true;
  if (current.questionAsset && !current.noPrintedQuestion) showPrivateImage($('book-question-image'), current.questionAsset);
  if (sampleHandwriting && current.passage) {
    $('question-passage').replaceChildren(...current.passage.split('\n').map(paragraph => {
      const span = document.createElement('span');
      span.className = 'jlpt-sample-handwriting-paragraph';
      span.textContent = paragraph;
      return span;
    }));
  } else if (current.passageRuby || current.passageFocus) renderBookQuestionText($('question-passage'), current.passage ?? '', current.passageRuby, current.passageFocus);
  else $('question-passage').textContent = current.passage ?? '';
  $('question-passage').hidden = Boolean(current.passageLayout);
  $('passage-layout').hidden = !current.passageLayout;
  if (current.passageLayout) renderPassageLayout($('passage-layout'), current.passageLayout);
  else $('passage-layout').replaceChildren();
  $('passage-wrap').hidden = genkiTextbook || !(current.passage || current.passageLayout);
  $('audio-wrap').hidden = current.category !== 'listening' && !current.audioAsset && !current.audioUrl;
  $('audio-wrap').querySelector('p').textContent = current.responseMode === 'written' ? 'Play the recording while completing the exercise.' : 'Play the audio, then choose an answer.';
  $('feedback').hidden = true;
  $('listening-choice-review').hidden = true;
  $('listening-choice-review').replaceChildren();
  $('audio-transcript').hidden = true;
  $('next').hidden = true;
  $('skip').hidden = false;
  $('skip').textContent = favoriteReview ? 'Next bookmark →' : 'Skip →';
  setChoiceHint(favoriteReview ? 'Review only · your progress will not change' : current.responseMode === 'written' ? 'Write your answer, reveal the key, then mark your result · S to skip'
    : current.questionAsset ? `Press 1–${current.choiceCount} to answer · S to skip`
    : current.id.startsWith('word-kanji-') ? 'Choose the hiragana reading · press 1–4 · S to skip'
    : current.id.startsWith('word-vocabulary-') ? 'Press 1–4 to answer · S to skip'
    : current.id.startsWith('word-synonym-') ? ''
    : current.category === 'listening' ? 'Play audio · press 1–4 to answer · S to skip' : 'Press 1–4 to answer · S to skip', true);
  const choices = $('choices'); choices.replaceChildren();
  if (current.responseMode === 'written') $('feedback').after(choices);
  else $('written-response').before(choices);
  $('written-response').hidden = current.responseMode !== 'written';
  $('written-text').value = '';
  $('reveal-written').hidden = false;
  if (current.responseMode === 'written') {
    shownAnswer = 0;
    $('question-prompt').focus({preventScroll:true});
    return;
  }
  choices.style.setProperty('--exam-choice-count', String(choiceColumns || current.choiceCount || 4));
  if (current.questionAsset) {
    shownAnswer = current.answer;
    for (let index = 0; index < current.choiceCount; index++) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'choice book-choice';
      if (current.imageChoices) {
        button.textContent = String(index + 1);
        button.setAttribute('aria-label', `Answer choice ${index + 1}`);
      } else if (current.questionText) {
        if (!current.spokenChoices) button.classList.add('has-answer-text');
        const content = document.createElement('span');
        renderBookQuestionText(content, current.questionText.choices[index], current.questionText.choiceRuby?.[index], current.questionText.choiceFocus?.[index]);
        if (current.spokenChoices) button.append(content);
        else if (choiceColumns === 1) button.append(elementChoiceNumber(index + 1), content);
        else button.append(document.createTextNode(`${index + 1}  `), content);
      } else button.textContent = current.publicExam ? String(index + 1) : `Choice ${index + 1}`;
      if (current.publicExam) button.setAttribute('aria-label', `Answer choice ${index + 1}`);
      button.addEventListener('click', () => answer(index));
      choices.append(button);
    }
    $('question-prompt').focus({preventScroll:true});
    return;
  }
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  shownAnswer = order.indexOf(current.answer);
  order.forEach((choiceIndex, index) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'choice';
    const letter = document.createElement('span'); letter.className = 'choice-letter'; letter.textContent = String(index + 1);
    const text = document.createElement('span'); text.textContent = current.choices[choiceIndex]; text.dataset.choiceIndex = choiceIndex;
    if (showsFurigana(current)) renderFurigana(text, current.choices[choiceIndex], WORD_READINGS.get(current.choices[choiceIndex]));
    button.append(letter, text);
    button.addEventListener('click', () => answer(index));
    choices.append(button);
  });
  $('question-prompt').focus({preventScroll:true});
}

function startRound() {
  favoriteReview = false;
  $('practice-home').textContent = '← Main screen';
  if (category === 'book' && deckKind(privateDeck) === 'tests' && bookStats().firstPassComplete && !clearSelectedBookProgress()) {
    $('category-count').textContent = 'Could not restart the test. Browser storage is unavailable.';
    return;
  }
  const deck = studyQuestions();
  if (!deck.some(q => category === 'all' || category === 'book' || q.category === category)) return;
  if (category === 'book' && bookStats().complete) return;
  write(LAST_STARTED_KEY,category==='book'?{category,bookId:selectedBookId}:{category});
  updateResume();
  const quickJourney = category === 'book' ? null : quickJourneyFor(category, deck);
  round = {presented:0, answered:0, correct:0, missed:new Set(), skipped:new Set(), lastId:null,
    quickJourney,resumePendingId:quickJourney?.pendingId ?? null,position:0,
    mixOffset:Math.floor(Math.random() * CATEGORIES.length),
    showExamOnCompletion:category === 'book' && deckKind(privateDeck) === 'tests' && !bookStats().firstPassComplete,
    total:deck.filter(q => q.category === category).length};
  if (quickJourney) round.skipped = new Set(quickJourney.skippedIds);
  show('play');
  renderQuestion();
}

function skipQuestion() {
  if (currentView !== 'play' || answered || !current) return;
  if (testRun) {moveTest(1); return;}
  if (favoriteReview) {nextFavorite(); return;}
  stopAudio();
  if (category === 'book') {
    const firstPass = bookJourney.nextNumber <= bookTotal();
    bookJourney = recordBookSkip(bookJourney, current.number, bookTotal());
    write(bookJourneyKey(selectedBookId), bookJourney);
    if (firstPass) saveExamAnswer(current.number, null);
    if (firstPass && !round.showExamOnCompletion && bookJourney.skipped.length === bookTotal()) {
      if (!clearSelectedBookProgress()) {
        setChoiceHint('Could not reset progress. Browser storage is unavailable.');
        return;
      }
      renderQuestion();
      return;
    }
  } else {round.skipped.add(current.id);advanceQuickJourney();}
  if (round.showExamOnCompletion && bookStats().firstPassComplete) finishRound();
  else renderQuestion();
}

function revealWrittenAnswer() {
  if (currentView !== 'play' || answered || current?.responseMode !== 'written') return;
  $('reveal-written').hidden = true;
  $('feedback-heading').hidden = false;
  $('feedback-heading').textContent = 'Compare your answer with the key.';
  $('feedback-explanation').textContent = 'Use the printed key to check your response.';
  $('book-review-answer').hidden = true;
  if (current.answerAsset) {
    showPrivateImage($('book-answer-image'), current.answerAsset);
    $('book-review-answer').hidden = false;
  }
  $('feedback').className = 'feedback';
  $('feedback').hidden = false;
  if (favoriteReview) {
    answered = true;
    $('skip').hidden = true;
    $('next').hidden = false;
    $('next').textContent = 'Next bookmark →';
    setChoiceHint('Review only · your progress will not change');
    return;
  }
  const choices = $('choices');
  for (const [index, label] of ['I got it', 'Review again'].entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'choice book-choice';
    button.textContent = label;
    button.addEventListener('click', () => answer(index));
    choices.append(button);
  }
  setChoiceHint('Mark how you did to save your progress');
}

function answer(index) {
  if (currentView !== 'play' || answered || !current) return;
  if (testRun) {chooseTestAnswer(index); return;}
  answered = true;
  $('play-view').classList.add('has-answer');
  $('skip').hidden = true;
  stopAudio();
  const correct = index === shownAnswer;
  if (!favoriteReview) {
    saved.turn++;
    recordAnswer(saved.progress, current.id, correct, saved.turn);
    write(PROGRESS_KEY, saved);
    if (category === 'book') {
      const firstPass = bookJourney.nextNumber <= bookTotal();
      bookJourney = recordBookAnswer(bookJourney, current.number, correct, bookTotal());
      write(bookJourneyKey(selectedBookId), bookJourney);
      if (firstPass) saveExamAnswer(current.number, correct);
    }
    else {round.skipped.delete(current.id);advanceQuickJourney(true);}
    round.answered++;
    if (correct) {
      round.correct++;
      round.missed.delete(current.id);
    } else round.missed.add(current.id);
  }
  chime(correct);
  [...$('choices').children].forEach((button, i) => {
    button.disabled = true;
    if (i === shownAnswer) button.classList.add('is-correct');
    if (i === index && !correct) button.classList.add('is-wrong');
  });
  $('feedback-heading').hidden = false;
  $('feedback-heading').textContent = favoriteReview
    ? correct ? '✓ Correct.' : `The answer is ${shownAnswer + 1}.`
    : current.responseMode === 'written'
    ? correct ? '✓ Marked correct.' : '↻ Added to your review queue.'
    : correct ? '✓' : '✗';
  $('feedback').className = `feedback ${correct ? 'good' : 'again'}`;
  const embeddedEnglish = current.explanationText?.match(/\bEnglish:\s*([\s\S]*)$/u)?.[1]?.trim();
  const answerTranslation = category === 'book'
    ? current.answerTranslation || PUBLIC_ANSWER_TRANSLATIONS[selectedBookId]?.[current.number] ||
      (embeddedEnglish ? {sentence:embeddedEnglish} : null)
    : null;
  $('feedback-explanation').textContent = current.responseMode === 'written'
    ? 'Use the printed key to check your response.'
    : current.questionAsset
    ? current.explanationText || (isSouMatome() ? `Correct answer: ${current.answer + 1}. ${current.questionText?.choices[current.answer] ?? ''}`
      : current.richAnswer ? '' : 'The printed answer key is shown below.'
      )
    : current.explanation;
  if (answerTranslation?.sentence && /\bEnglish:/u.test($('feedback-explanation').textContent))
    $('feedback-explanation').textContent = $('feedback-explanation').textContent.replace(/\s*English:[\s\S]*$/u, '');
  const translationPanel = $('answer-translation');
  translationPanel.replaceChildren();
  const translationLines = [
    ['Word', answerTranslation?.word && (answerTranslation.wordSource || current.questionText?.focus) ? `${answerTranslation.wordSource || current.questionText.focus} — ${answerTranslation.word}` : answerTranslation?.word],
    [current.category === 'reading' ? 'Question' : 'Sentence', answerTranslation?.sentence],
    ['Correct choice', answerTranslation?.choice],
  ];
  for (const [label, value] of translationLines) {
    if (!value) continue;
    const line = document.createElement('p');
    const title = document.createElement('strong');
    title.textContent = `${label}: `;
    line.append(title, document.createTextNode(value));
    translationPanel.append(line);
  }
  translationPanel.hidden = !translationPanel.children.length;
  renderWordExamples();
  const listeningReview = $('listening-choice-review');
  listeningReview.replaceChildren();
  if (current.category === 'listening' && Array.isArray(current.listeningOptions)
      && current.listeningOptions.length === current.choiceCount) {
    const heading = document.createElement('h3');
    heading.textContent = 'What each option says';
    listeningReview.append(heading);
    current.listeningOptions.forEach((option, choiceIndex) => {
      const row = document.createElement('div');
      row.className = 'listening-choice-review-row';
      if (choiceIndex === shownAnswer) row.classList.add('is-correct');
      if (choiceIndex === index && !correct) row.classList.add('is-wrong');
      const number = document.createElement('span');
      number.className = 'listening-choice-review-number';
      number.textContent = String(choiceIndex + 1);
      const words = document.createElement('div');
      const japanese = document.createElement('div');
      japanese.className = 'listening-choice-review-japanese';
      japanese.lang = 'ja';
      japanese.textContent = option.ja;
      const english = document.createElement('div');
      english.className = 'listening-choice-review-english';
      english.lang = 'en';
      english.textContent = option.en;
      words.append(japanese, english);
      row.append(number, words);
      listeningReview.append(row);
    });
  }
  listeningReview.hidden = !listeningReview.children.length;
  $('feedback-explanation').hidden = Boolean(current.richAnswer);
  // The result mark (✓ or ✗) leads the explanation line instead of sitting in a heading of its own.
  const explanationLine = $('feedback-explanation');
  const inlineMark = !favoriteReview && current.responseMode !== 'written'
    && !explanationLine.hidden && explanationLine.textContent.trim() !== '';
  $('feedback-heading').hidden = inlineMark;
  $('feedback').classList.toggle('has-inline-check', inlineMark);
  if (inlineMark) {
    const mark = document.createElement('span');
    mark.className = `feedback-check ${correct ? 'is-correct' : 'is-wrong'}`;
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = correct ? '✓' : '✗';
    const label = document.createElement('span');
    label.className = 'visually-hidden';
    label.textContent = correct ? 'Correct. ' : `Incorrect. The answer is ${shownAnswer + 1}. `;
    explanationLine.prepend(mark, label);
  }
  $('book-review-answer').hidden = true;
  if (current.responseMode === 'written' && current.answerAsset) {
    showPrivateImage($('book-answer-image'), current.answerAsset);
    $('book-review-answer').hidden = false;
  } else if (!isSouMatome() && current.review && current.answerAsset && !current.richAnswer) {
    showPrivateImage($('book-answer-image'), current.answerAsset);
    $('book-review-answer').hidden = false;
  }
  $('book-explanation-image').hidden = true;
  if (current.richAnswer) renderRichAnswer($('book-rich-answer'), current);
  else if (current.questionAsset && !isSouMatome() && !current.explanationText) showPrivateImage($('book-explanation-image'), current.explanationAsset);
  $('feedback').hidden = false;
  $('audio-transcript').hidden = current.category !== 'listening' || !current.audioText;
  $('audio-transcript').textContent = current.category === 'listening' ? `What you heard: ${current.audioText}` : '';
  $('next').hidden = false;
  $('next').textContent = favoriteReview ? 'Next bookmark →' : category === 'book' && (bookStats().complete || round.showExamOnCompletion && bookStats().firstPassComplete) ? 'See results →' : 'Next question →';
  setChoiceHint('', true);
  if (category === 'book' && !favoriteReview) renderBookProgress();
  $('next').focus({preventScroll:true});
}

// Example sentences for Quick practice words (Tanaka Corpus via word-examples.mjs).
function exampleWords(question) {
  if (category === 'book' && !favoriteReview || !question?.id) return [];
  const answerWord = question.choices?.[question.answer];
  if (question.id.startsWith('word-kanji-')) return [question.prompt];
  if (question.id.startsWith('word-vocabulary-')) return [answerWord];
  if (question.id.startsWith('word-synonym-')) return [question.prompt, answerWord];
  return [];
}
// Sentence with furigana ([start, length, reading] per kanji run) and the studied word highlighted.
function renderExampleSentence(target, japanese, shown, rubies) {
  const start = japanese.indexOf(shown), end = start < 0 ? -1 : start + shown.length;
  const rubyAt = new Map(rubies.map(([at, length, reading]) => [at, [length, reading]]));
  const mark = document.createElement('mark');
  let position = 0;
  while (position < japanese.length) {
    let node, next;
    if (rubyAt.has(position)) {
      const [length, reading] = rubyAt.get(position);
      node = document.createElement('ruby');
      const rt = document.createElement('rt');
      rt.textContent = reading;
      node.append(japanese.slice(position, position + length), rt);
      next = position + length;
    } else {
      next = position + 1;
      while (next < japanese.length && !rubyAt.has(next) && next !== start && next !== end) next++;
      node = document.createTextNode(japanese.slice(position, next));
    }
    if (position >= start && position < end) {
      if (!mark.isConnected) target.append(mark);
      mark.append(node);
    } else target.append(node);
    position = next;
  }
}
function renderWordExamples() {
  const panel = $('word-example');
  panel.replaceChildren();
  const words = exampleWords(current).filter(word => wordExamples?.[word]);
  for (const word of words) {
    const [japanese, english, shown, rubies = []] = wordExamples[word];
    const row = document.createElement('div');
    row.className = 'word-example-row';
    const sentence = document.createElement('p');
    sentence.lang = 'ja';
    sentence.className = 'word-example-ja';
    renderExampleSentence(sentence, japanese, shown, rubies);
    const translation = document.createElement('p');
    translation.className = 'word-example-en';
    translation.textContent = english;
    if (words.length > 1) {
      const label = document.createElement('span');
      label.className = 'word-example-word';
      label.lang = 'ja';
      label.textContent = word;
      row.append(label);
    }
    row.append(sentence, translation);
    panel.append(row);
  }
  panel.hidden = !words.length;
}

function finishRound() {
  stopAudio();
  clearPrivateImages();
  const restartingTest = category === 'book' && deckKind(privateDeck) === 'tests';
  $('result-eyebrow').textContent = 'BOOK COMPLETE';
  $('result-heading').textContent = 'よくできました！';
  $('result-numbers').hidden = false;
  $('result-correct').textContent = `${round.correct} / ${round.answered}`;
  $('result-reviews').textContent = String(category === 'book' ? bookJourney.queue.length : round.missed.size);
  $('result-summary').textContent = restartingTest && bookStats().firstPassComplete
    ? `All ${bookTotal()} test questions visited.`
    : category === 'book' && bookStats().complete
    ? `Perfect ${bookTotal()}! You have answered every book question correctly.`
    : category === 'book' && bookStats().firstPassComplete
      ? `All ${bookTotal()} visited. ${bookJourney.queue.length} question${bookJourney.queue.length === 1 ? '' : 's'} remain in your review queue.`
      : round.correct >= round.answered * 0.8 ? 'A strong round. Keep building your recall.' : 'You made progress. The tricky questions will come back soon.';
  $('result-note').textContent = restartingTest
    ? 'This test’s progress has been cleared. You can take it again from question 1.'
    : category === 'book'
    ? bookStats().complete ? 'Your book journey is complete. You can reset it from the home screen.'
      : bookStats().firstPassComplete ? 'The review queue repeats skipped and missed questions until each is answered correctly.'
        : `Skipped and missed book questions wait until you have reached question ${bookTotal()}.`
    : 'Missed questions stay in your review queue for the next round.';
  renderExamReport($('exam-result-report'));
  $('again').hidden = category === 'book' && bookStats().complete && !restartingTest;
  $('again').textContent = 'Practice again →';
  delete $('again').dataset.mode;
  if (restartingTest && !clearSelectedBookProgress())
    $('result-note').textContent = 'Could not clear this test’s progress. Browser storage is unavailable.';
  if (category === 'book') updatePrivateDeck(); else updateHome();
  refreshBookCards();
  show('result');
}

function returnHome() {
  if (favoriteReview) {showFavorites(); return;}
  stopTestClock();
  testRun = null;
  stopAudio();
  clearPrivateImages();
  round = null;
  current = null;
  updateHome();
  refreshBookCards();
  show('home');
}

function next() {
  if (!answered || currentView !== 'play') return;
  if (favoriteReview) {nextFavorite(); return;}
  if (category === 'book' && (bookStats().complete || round.showExamOnCompletion && bookStats().firstPassComplete)) finishRound();
  else renderQuestion();
}

function bankStatus(message, error = false) {
  $('bank-status').textContent = message;
  $('bank-status').classList.toggle('error', error);
}

function renderBank() {
  const deck = questions();
  $('bank-count').textContent = `${deck.length} questions · ${bank.custom.length} added by you`;
  $('restore-starters').hidden = bank.hidden.length === 0;
  const query = $('bank-search').value.trim().toLocaleLowerCase();
  const filtered = deck.filter(q => ($('bank-filter').value === 'all' || q.category === $('bank-filter').value)
    && (!query || [q.prompt, ...q.choices].some(value => value.toLocaleLowerCase().includes(query))));
  const list = $('bank-list'); list.replaceChildren();
  const pageCount = Math.max(1, Math.ceil(filtered.length / BANK_PAGE_SIZE));
  bankPage = Math.min(bankPage, pageCount - 1);
  const first = bankPage * BANK_PAGE_SIZE;
  const last = Math.min(first + BANK_PAGE_SIZE, filtered.length);
  $('bank-showing').textContent = filtered.length
    ? `Showing ${first + 1}–${last} of ${filtered.length.toLocaleString()} matching questions`
    : 'No matching questions';
  $('bank-pages').hidden = pageCount <= 1;
  $('bank-page-label').textContent = `Page ${bankPage + 1} of ${pageCount}`;
  $('bank-prev').disabled = bankPage === 0;
  $('bank-next').disabled = bankPage === pageCount - 1;
  for (const q of filtered.slice(first, last)) {
    const row = document.createElement('div'); row.className = 'bank-item';
    const info = document.createElement('div');
    const badge = document.createElement('span'); badge.className = 'bank-badge'; badge.textContent = LABELS[q.category];
    const label = document.createElement('strong'); label.textContent = q.prompt;
    info.append(badge, label);
    const actions = document.createElement('div'); actions.className = 'bank-item-actions';
    const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Edit';
    edit.addEventListener('click', () => editQuestion(q));
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove';
    remove.addEventListener('click', () => removeQuestion(q));
    actions.append(edit, remove); row.append(info, actions); list.append(row);
  }
  if (!filtered.length) {const empty = document.createElement('p'); empty.textContent = 'No questions in this category yet.'; list.append(empty);}
}

function clearEditor() {
  $('question-form').reset();
  $('edit-id').value = '';
  $('editor-title').textContent = 'Add a question';
  updateEditorFields();
}

function editQuestion(q) {
  $('edit-id').value = q.id;
  $('edit-category').value = q.category;
  $('edit-prompt').value = q.prompt;
  $('edit-passage').value = q.passage ?? '';
  $('edit-audio-text').value = q.audioText ?? '';
  $('edit-audio-url').value = q.audioUrl ?? '';
  q.choices.forEach((choice, i) => {$(`edit-choice-${i}`).value = choice;});
  $('edit-answer').value = String(q.answer);
  $('edit-explanation').value = q.explanation;
  $('editor-title').textContent = 'Edit question';
  updateEditorFields();
  $('question-form').scrollIntoView({behavior:'smooth', block:'start'});
  $('edit-prompt').focus();
}

function updateEditorFields() {
  const kind = $('edit-category').value;
  $('edit-passage-wrap').hidden = kind !== 'reading';
  $('edit-audio-wrap').hidden = kind !== 'listening';
}

function newId() {return `custom-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;}

function saveQuestion(event) {
  event.preventDefault();
  const id = $('edit-id').value || newId();
  let q;
  try {
    q = normalizeQuestion({
      id, category:$('edit-category').value, prompt:$('edit-prompt').value,
      passage:$('edit-passage').value, audioText:$('edit-audio-text').value, audioUrl:$('edit-audio-url').value,
      choices:[0,1,2,3].map(i => $(`edit-choice-${i}`).value),
      answer:Number($('edit-answer').value), explanation:$('edit-explanation').value,
    }, id);
  } catch (error) {bankStatus(error.message, true); return;}
  const nextBank = structuredClone(bank);
  if (starterIds.has(id)) nextBank.overrides[id] = q;
  else {
    const index = nextBank.custom.findIndex(item => item.id === id);
    if (index < 0) nextBank.custom.push(q); else nextBank.custom[index] = q;
  }
  nextBank.hidden = nextBank.hidden.filter(value => value !== id);
  if (!write(BANK_KEY, nextBank)) {bankStatus('Could not save. Browser storage may be full or disabled.', true); return;}
  bank = nextBank;
  clearEditor(); renderBank(); updateHome();
  bankStatus('Question saved. It is now in your practice deck.');
}

function removeQuestion(q) {
  if (!confirm(`Remove this ${LABELS[q.category].toLowerCase()} question from your deck?`)) return;
  const nextBank = structuredClone(bank);
  if (starterIds.has(q.id)) {
    nextBank.hidden.push(q.id);
    delete nextBank.overrides[q.id];
  } else nextBank.custom = nextBank.custom.filter(item => item.id !== q.id);
  if (!write(BANK_KEY, nextBank)) {bankStatus('Could not save this change.', true); return;}
  bank = nextBank;
  if ($('edit-id').value === q.id) clearEditor();
  renderBank(); updateHome(); bankStatus('Question removed from your deck.');
}

async function importQuestions(file) {
  if (!file) return;
  if (file.size > 5_000_000) {bankStatus('Choose a JSON file smaller than 5 MB.', true); return;}
  try {
    const payload = JSON.parse(await file.text());
    const items = Array.isArray(payload) ? payload : payload.questions;
    if (!Array.isArray(items) || !items.length || items.length > 3000) throw Error('JSON must contain a nonempty questions array (up to 3,000 items).');
    const nextBank = structuredClone(bank);
    items.forEach((item, index) => {
      const id = String(item?.id ?? '').trim() || newId();
      const q = normalizeQuestion({...item, id}, id);
      if (starterIds.has(id)) nextBank.overrides[id] = q;
      else {
        const existing = nextBank.custom.findIndex(old => old.id === id);
        if (existing < 0) nextBank.custom.push(q); else nextBank.custom[existing] = q;
      }
      nextBank.hidden = nextBank.hidden.filter(value => value !== id);
    });
    if (!write(BANK_KEY, nextBank)) throw Error('Browser storage is full or unavailable. Try a smaller file.');
    bank = nextBank; renderBank(); updateHome();
    bankStatus(`Imported ${items.length} question${items.length === 1 ? '' : 's'}. Matching IDs were updated.`);
  } catch (error) {bankStatus(`Import failed: ${error.message}`, true);}
  $('import-file').value = '';
}

function downloadJSON(name, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = name;
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportQuestions() {
  downloadJSON('little-arcade-japanese-n4-questions.json', {version:1, questions:questions()});
  bankStatus('Question bank exported as JSON. Keep the file as a backup.');
}

function restoreStarters() {
  const nextBank = {...bank, hidden:[]};
  if (!write(BANK_KEY, nextBank)) {bankStatus('Could not restore the starter questions.', true); return;}
  bank = nextBank; renderBank(); updateHome();
  bankStatus('Starter questions restored. Your own questions are unchanged.');
}

function downloadTemplate() {
  downloadJSON('japanese-n4-question-template.json', {version:1, questions:[{
    category:'kanji', prompt:'学校',
    choices:['がっこう','がくこう','がっこ','がこう'], answer:0,
    explanation:'学校（がっこう） means school.',
  }]});
  bankStatus('Template downloaded. Add questions to its array and import the file here. The answer number is zero-based: 0 is choice 1, 3 is choice 4.');
}

function updatePrivateDeck() {
  const count = privateDeck?.manifest.questions.length ?? 0;
  $('remove-private-deck').disabled = count === 0 || Boolean(privateDeck.publicBase);
  $('reset-book-progress').hidden = count === 0;
  $('private-deck-status').textContent = count
    ? ''
    : 'Import a local book deck to practice it here. Files stay in this browser and are never uploaded.';
  updateHome();
}

async function importPrivateBook(file) {
  if (!file) return;
  $('private-deck-status').textContent = 'Importing your private deck into this browser…';
  try {
    const deck = await savePrivateDeck(file);
    if (privateDecks.get(deck.bookId)?.publicBase) {
      selectBook(deck.bookId);
    } else {
      privateDecks.set(deck.bookId, deck);
      renderBookCategories();
      selectBook(deck.bookId);
    }
  } catch (error) {
    $('private-deck-status').textContent = `Import failed: ${error.message}`;
  }
  $('private-deck-file').value = '';
}

async function forgetPrivateBook() {
  try {
    if (!privateDeck || privateDeck.publicBase) return;
    if (!confirm(`Remove ${bookTitle(privateDeck)} from this browser? You can import the book again later.`)) return;
    const tab = libraryTab;
    await removePrivateDeck(selectedBookId);
    clearPrivateImages();
    privateDecks.delete(selectedBookId);
    renderBookCategories();
    const next = [...privateDecks].find(([, deck]) => deckKind(deck) === tab);
    if (next) selectBook(next[0], false);
    else {
      selectedBookId = '';
      write(SELECTED_BOOK_KEY, '');
      privateDeck = null;
      category = 'all';
      document.querySelectorAll('.category').forEach(button => {
        button.classList.remove('is-active');
        button.setAttribute('aria-pressed', 'false');
      });
      updatePrivateDeck();
    }
    setLibraryTab(tab, false);
  } catch (error) {
    $('private-deck-status').textContent = `Could not remove local deck: ${error.message}`;
  }
}

function clearSelectedBookProgress() {
  const nextJourney = normalizeBookJourney(null, bookTotal());
  const ids = new Set(privateDeck.manifest.questions.map(question => question.id));
  const nextSaved = {...saved, progress:Object.fromEntries(Object.entries(saved.progress).filter(([id]) => !ids.has(id)))};
  if (!write(bookJourneyKey(selectedBookId), nextJourney)) return false;
  if (!write(PROGRESS_KEY, nextSaved)) {
    write(bookJourneyKey(selectedBookId), bookJourney);
    return false;
  }
  if (isScoredExam() && !write(examAttemptKey(selectedBookId), {answers:{}})) {
    write(bookJourneyKey(selectedBookId), bookJourney);
    write(PROGRESS_KEY, saved);
    return false;
  }
  bookJourney = nextJourney;
  saved = nextSaved;
  examAnswers = {};
  updatePrivateDeck();
  refreshBookCards();
  return true;
}

function resetBookProgress() {
  if (!privateDeck) return;
  if (!confirm(`Reset progress for ${bookTitle(privateDeck)}? Its answers will be cleared and it will start at question 1.`)) return;
  if (!clearSelectedBookProgress()) {
    $('private-deck-status').textContent = 'Could not reset book progress. Browser storage is unavailable.';
    return;
  }
  write(testRunKey(selectedBookId), null);
  updateHome();
}

function restartRound() {
  if ($('again').dataset.mode === 'test') startTest();
  else startRound();
}

document.querySelectorAll('.category').forEach(button => button.addEventListener('click', () => {
  category = button.dataset.category;
  document.querySelectorAll('.category').forEach(item => {
    const active = item === button;
    item.classList.toggle('is-active', active); item.setAttribute('aria-pressed', String(active));
  });
  updateHome();
}));
document.querySelectorAll('.library-tab').forEach(button => button.addEventListener('click', () => setLibraryTab(button.dataset.libraryTab)));
$('library-search').addEventListener('input', event => {
  libraryQuery=event.target.value;
  applyLibraryView();
  const selected=document.querySelector('.book-category.is-active:not([hidden])');
  if (libraryQuery && !selected) {
    const first=document.querySelector('.book-category:not([hidden])');
    if (first) selectBook(first.dataset.bookId,false);
  }
  applyLibraryView();
});
$('resume-card').addEventListener('click', () => {
  const last=read(LAST_STARTED_KEY,null);
  if (!last) return;
  if (last.category==='book') {
    if (!privateDecks.has(last.bookId)) return;
    selectBook(last.bookId);
    if (last.mode === 'test' && testModeAvailable()) {startTest(); return;}
  } else {
    setLibraryTab('quick');
    document.querySelector(`.category[data-category="${last.category}"]`)?.click();
  }
  startRound();
});
$('start').addEventListener('click', startRound);
$('open-favorites').addEventListener('click', showFavorites);
$('furigana-toggle').addEventListener('click', () => {
  furiganaOn = !furiganaOn;
  write(FURIGANA_KEY, furiganaOn);
  applyFurigana();
});
$('favorites-home').addEventListener('click', () => {updateHome(); refreshBookCards(); show('home');});
$('favorite-question').addEventListener('click', toggleFavorite);
$('practice-home').addEventListener('click', returnHome);
$('next').addEventListener('click', next);
$('skip').addEventListener('click', skipQuestion);
$('reveal-written').addEventListener('click', revealWrittenAnswer);
$('again').addEventListener('click', restartRound);
$('results-home').addEventListener('click', () => {updateHome(); show('home');});
$('start-test').addEventListener('click', startTest);
$('section-begin').addEventListener('click', beginSection);
$('section-home').addEventListener('click', returnHome);
$('test-prev').addEventListener('click', () => moveTest(-1));
$('test-next').addEventListener('click', () => moveTest(1));
$('test-end').addEventListener('click', endSectionEarly);
$('play-audio').addEventListener('click', playListening);
$('open-bank').addEventListener('click', () => {show('bank'); renderBank();});
$('bank-home').addEventListener('click', () => {updateHome(); show('home');});
$('edit-category').addEventListener('change', updateEditorFields);
$('question-form').addEventListener('submit', saveQuestion);
$('clear-editor').addEventListener('click', clearEditor);
$('bank-filter').addEventListener('change', () => {bankPage = 0; renderBank();});
$('bank-search').addEventListener('input', () => {bankPage = 0; renderBank();});
$('bank-prev').addEventListener('click', () => {bankPage--; renderBank(); $('bank-list').scrollTop = 0;});
$('bank-next').addEventListener('click', () => {bankPage++; renderBank(); $('bank-list').scrollTop = 0;});
$('import-file').addEventListener('change', event => importQuestions(event.target.files[0]));
$('export-bank').addEventListener('click', exportQuestions);
$('download-template').addEventListener('click', downloadTemplate);
$('restore-starters').addEventListener('click', restoreStarters);
$('private-deck-file').addEventListener('change', event => importPrivateBook(event.target.files[0]));
$('remove-private-deck').addEventListener('click', forgetPrivateBook);
$('reset-book-progress').addEventListener('click', resetBookProgress);
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input,textarea,select,[contenteditable]')) return;
  if (currentView !== 'play') return;
  const choiceIndex = /^[1-4]$/.test(event.key) ? Number(event.key) - 1 : -1;
  if (testRun) {
    if (choiceIndex >= 0 && choiceIndex < (current?.choiceCount ?? 4)) {event.preventDefault(); answer(choiceIndex);}
    else if (event.key === 'ArrowRight') {event.preventDefault(); moveTest(1);}
    else if (event.key === 'ArrowLeft') {event.preventDefault(); moveTest(-1);}
    else if (event.code === 'Space' && current?.category === 'listening') {event.preventDefault(); playListening();}
    return;
  }
  if (!answered && current?.responseMode !== 'written' && choiceIndex >= 0 && choiceIndex < (current?.choiceCount ?? 4)) {event.preventDefault(); answer(choiceIndex);}
  else if (!answered && event.key.toLowerCase() === 's') {event.preventDefault(); skipQuestion();}
  else if (answered && event.key === 'Enter') {event.preventDefault(); next();}
  else if (!answered && event.code === 'Space' && current?.category === 'listening') {event.preventDefault(); playListening();}
});
updateFavoriteControls();
updateHome();
show('home');
const publicBookSpecs = [
  {id:'jlpt-n4-2012', version:'source-verified-cloze-prompts'},
  {id:'jlpt-n4-2016', version:'listening-option-review'},
  {id:'jlpt-n4-sample', version:'choice-layout-and-word-spacing'},
  {id:'n4-paper-29-2021', version:'printed-choice-layout'},
  {id:'n4-paper-30-2022', version:'printed-choice-layout'},
];
Promise.allSettled([
  loadPrivateDecks(),
  ...publicBookSpecs.map(spec => fetch(new URL(`./books/${spec.id}/manifest.json?v=${spec.version}`, import.meta.url)).then(response => {
    if (!response.ok) throw Error(`Public book returned ${response.status}`);
    return response.json();
  })),
]).then(([local, ...publicBooks]) => {
  const localDecks = local.status === 'fulfilled' ? local.value : new Map();
  privateDecks = new Map();
  publicBooks.forEach((book, index) => {
    if (book.status !== 'fulfilled') return;
    const manifest = book.value;
    const spec = publicBookSpecs[index];
    if (manifest.format === 'little-arcade-public-n4-deck' && manifest.bookId === spec.id && manifest.questions?.length) {
      privateDecks.set(manifest.bookId, {bookId:manifest.bookId, manifest,
        publicBase:new URL(`./books/${spec.id}/`, import.meta.url)});
    }
  });
  for (const [id, deck] of localDecks) {
    if (!privateDecks.has(id)) privateDecks.set(id, deck);
  }
  renderBookCategories();
  if (privateDecks.size) selectBook(privateDecks.has(selectedBookId) ? selectedBookId : privateDecks.keys().next().value,false);
  else updatePrivateDeck();
  setLibraryTab(libraryTab);
})
  .catch(error => {$('private-deck-status').textContent = `Books unavailable: ${error.message}`;});
