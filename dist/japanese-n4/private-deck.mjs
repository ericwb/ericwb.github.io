const MAGIC = 'N4DECK01';
const DATABASE = 'little-arcade-private-japanese';
const STORE = 'decks';
const KEY = 'book';
const DEFAULT_BOOK_ID = 'n4-n5-500';
const MAX_SIZE = 120_000_000;
const CATEGORIES = new Set(['kanji', 'vocabulary', 'grammar', 'reading', 'listening']);

function validSegments(segments) {
  return Array.isArray(segments) && segments.length > 0 && segments.length <= 30 && segments.every(segment =>
    typeof segment === 'string' && segment.length <= 500 ||
    segment && typeof segment === 'object' && (
      typeof segment.ruby === 'string' && segment.ruby.length <= 80 && /^(?=.*[\p{Script=Han}々])[\p{Script=Han}々0-9０-９]+$/u.test(segment.ruby) && typeof segment.reading === 'string' && segment.reading.length <= 80 ||
      typeof segment.strong === 'string' && segment.strong.length <= 80 ||
      typeof segment.english === 'string' && segment.english.length <= 300
    ));
}

function validRichAnswer(answer) {
  return answer && typeof answer.translation === 'string' && answer.translation.length <= 500 &&
    validSegments(answer.prompt) && Array.isArray(answer.sections) && answer.sections.length <= 10 &&
    answer.sections.every(section => typeof section?.character === 'string' && section.character.length <= 10 &&
      Array.isArray(section.lines) && section.lines.length <= 12 && section.lines.every(validSegments));
}

function validQuestionText(value, choiceCount) {
  return value && typeof value.prompt === 'string' && value.prompt.length > 0 && value.prompt.length <= 1000 &&
    (value.focus == null || typeof value.focus === 'string' && value.focus.length <= 80 && value.prompt.includes(value.focus)) &&
    Array.isArray(value.choices) && value.choices.length === choiceCount &&
    value.choices.every(choice => typeof choice === 'string' && choice.length > 0 && choice.length <= 250) &&
    (value.choiceFocus == null || Array.isArray(value.choiceFocus) && value.choiceFocus.length === choiceCount &&
      value.choiceFocus.every((focus, index) => typeof focus === 'string' && focus.length <= 100 && value.choices[index].includes(focus))) &&
    (value.ruby == null || validQuestionRuby(value.ruby, value.prompt)) &&
    (value.choiceRuby == null || Array.isArray(value.choiceRuby) && value.choiceRuby.length === choiceCount &&
      value.choiceRuby.every((ruby, index) => validQuestionRuby(ruby, value.choices[index])));
}

function validQuestionRuby(items, text) {
  if (!Array.isArray(items) || items.length > 50) return false;
  let end = 0;
  for (const item of items) {
    if (!Number.isSafeInteger(item?.start) || item.start < end ||
        typeof item.text !== 'string' || item.text.length < 1 || item.text.length > 30 ||
        !/[\p{Script=Han}々]/u.test(item.text) ||
        text.slice(item.start, item.start + item.text.length) !== item.text ||
        typeof item.reading !== 'string' || !/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(item.reading) ||
        item.reading.length > 80) return false;
    end = item.start + item.text.length;
  }
  return true;
}

function validPassageLayout(value) {
  const text = (item, max) => typeof item === 'string' && item.length > 0 && item.length <= max;
  return value && value.kind === 'notice-table' &&
    text(value.title, 100) && text(value.badge, 100) &&
    Array.isArray(value.bullets) && value.bullets.length <= 5 && value.bullets.every(item => text(item, 300)) &&
    Array.isArray(value.columns) && value.columns.length === 4 && value.columns.every(item => text(item, 50)) &&
    Array.isArray(value.rows) && value.rows.length > 0 && value.rows.length <= 10 &&
    value.rows.every(row => Array.isArray(row) && row.length === 4 && row.every(item => text(item, 100))) &&
    Array.isArray(value.notes) && value.notes.length <= 5 && value.notes.every(item => text(item, 500)) &&
    text(value.warning, 500);
}

export async function parsePrivateDeck(file) {
  if (!(file instanceof Blob) || file.size < 64 || file.size > MAX_SIZE) throw Error('Choose a valid private deck under 120 MB.');
  const header = new DataView(await file.slice(0, 12).arrayBuffer());
  const magic = Array.from({length: 8}, (_, i) => String.fromCharCode(header.getUint8(i))).join('');
  if (magic !== MAGIC) throw Error('This is not a Little Arcade private book deck.');
  const length = header.getUint32(8);
  if (length < 50 || length > 2_000_000 || 12 + length >= file.size) throw Error('The private deck header is invalid.');
  let manifest;
  try { manifest = JSON.parse(await file.slice(12, 12 + length).text()); }
  catch { throw Error('The private deck index could not be read.'); }
  if (manifest?.format !== 'little-arcade-private-n4-deck' || ![1, 2, 3, 4, 5, 6, 7, 8].includes(manifest.version)) throw Error('Unsupported private deck version.');
  if (manifest.scoredExam != null && typeof manifest.scoredExam !== 'boolean') throw Error('The private deck scoring setting is invalid.');
  if (manifest.title != null && (typeof manifest.title !== 'string' || manifest.title.length > 100)) throw Error('The private deck title is invalid.');
  if (manifest.bookId != null && (typeof manifest.bookId !== 'string' || !/^[a-z0-9-]{1,60}$/.test(manifest.bookId))) throw Error('The private deck ID is invalid.');
  if (!Array.isArray(manifest.questions) || manifest.questions.length < 1 || manifest.questions.length > 1000) throw Error('The private deck has an invalid question count.');
  if (!manifest.assets || typeof manifest.assets !== 'object') throw Error('The private deck has no images.');
  if (manifest.coverAsset != null && (typeof manifest.coverAsset !== 'string' || !manifest.assets[manifest.coverAsset])) throw Error('The private deck cover is missing.');
  const payloadLength = file.size - 12 - length;
  for (const asset of Object.values(manifest.assets)) {
    if (!Number.isSafeInteger(asset?.offset) || !Number.isSafeInteger(asset?.length) ||
        asset.offset < 0 || asset.length < 100 || asset.offset + asset.length > payloadLength) throw Error('The private deck contains an invalid image.');
  }
  const ids = new Set();
  for (const question of manifest.questions) {
    if (typeof question?.id !== 'string' || !/^private-[a-z0-9-]+-\d{3,4}$/.test(question.id) || ids.has(question.id) ||
        !Number.isInteger(question.number) || question.number < 1 || question.number > 1000 ||
        !CATEGORIES.has(question.category) ||
        (question.responseMode === 'written' ? question.choiceCount !== 0 || question.answer !== 0 : ![2, 3, 4].includes(question.choiceCount) || !Number.isInteger(question.answer) || question.answer < 0 || question.answer >= question.choiceCount) ||
        (question.responseMode != null && question.responseMode !== 'written') ||
        !manifest.assets[question.questionAsset] || !manifest.assets[question.explanationAsset] ||
        (question.illustrationAsset != null && !manifest.assets[question.illustrationAsset]) ||
        (question.spokenChoices != null && typeof question.spokenChoices !== 'boolean') ||
        (question.illustrationRegion != null && (!question.illustrationRegion ||
          !['x','y','width','height','pageWidth','pageHeight'].every(key => Number.isSafeInteger(question.illustrationRegion[key])) ||
          question.illustrationRegion.x < 0 || question.illustrationRegion.y < 0 ||
          question.illustrationRegion.width < 1 || question.illustrationRegion.height < 1 ||
          question.illustrationRegion.pageWidth > 4000 || question.illustrationRegion.pageHeight > 4000 ||
          question.illustrationRegion.x + question.illustrationRegion.width > question.illustrationRegion.pageWidth ||
          question.illustrationRegion.y + question.illustrationRegion.height > question.illustrationRegion.pageHeight)) ||
        (question.audioAsset != null && (!manifest.assets[question.audioAsset] || manifest.assets[question.audioAsset].mimeType !== 'audio/mpeg')) ||
        (question.passage != null && (typeof question.passage !== 'string' || question.passage.length > 8000)) ||
        (question.passageLayout != null && !validPassageLayout(question.passageLayout)) ||
        (question.audioText != null && (typeof question.audioText !== 'string' || question.audioText.length > 5000)) ||
        (question.explanationText != null && (typeof question.explanationText !== 'string' || question.explanationText.length > 5000)) ||
        (question.dayTotal != null && (!Number.isInteger(question.dayTotal) || question.dayTotal < 1 || question.dayTotal > 100)) ||
        (manifest.version >= 2 && question.choiceCount === 2 && !manifest.assets[question.answerAsset]) ||
        (question.richAnswer != null && !validRichAnswer(question.richAnswer)) ||
        (question.questionText != null && !validQuestionText(question.questionText, question.choiceCount))) {
      throw Error('The private deck contains an invalid question.');
    }
    ids.add(question.id);
  }
  return {manifest, payloadStart: 12 + length};
}

function database() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {reject(Error('Local browser storage is unavailable.')); return;}
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || Error('Could not open local browser storage.'));
  });
}

async function transact(mode, action) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      let result;
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error || Error('Local browser storage failed.'));
      transaction.onabort = () => reject(transaction.error || Error('Local browser storage failed.'));
      transaction.oncomplete = () => resolve(result);
    });
  } finally { db.close(); }
}

export async function savePrivateDeck(file) {
  const parsed = await parsePrivateDeck(file);
  const bookId = parsed.manifest.bookId || DEFAULT_BOOK_ID;
  const record = {file, ...parsed, bookId};
  await transact('readwrite', store => {
    const request = store.put(record, `deck:${bookId}`);
    if (bookId === DEFAULT_BOOK_ID) store.delete(KEY);
    return request;
  });
  return record;
}

export async function loadPrivateDecks() {
  const records = await transact('readonly', store => store.getAll());
  const decks = new Map();
  for (const record of records) {
    if (record?.file && record?.manifest) {
      const bookId = record.bookId || record.manifest.bookId || DEFAULT_BOOK_ID;
      decks.set(bookId, {...record, bookId});
    }
  }
  return decks;
}

export async function removePrivateDeck(bookId) {
  await transact('readwrite', store => store.delete(`deck:${bookId}`));
  if (bookId === DEFAULT_BOOK_ID) await transact('readwrite', store => store.delete(KEY));
}

export function privateAssetUrl(deck, assetId) {
  const asset = deck.manifest.assets[assetId];
  if (!asset) throw Error('Asset missing from private deck.');
  if (deck.publicBase) {
    if (!/^[a-z0-9-]+\.(jpg|png|webp)$/i.test(asset.path || '')) throw Error('Invalid public book asset.');
    return new URL(asset.path, deck.publicBase).href;
  }
  return URL.createObjectURL(deck.file.slice(deck.payloadStart + asset.offset,
    deck.payloadStart + asset.offset + asset.length, asset.mimeType || 'image/jpeg'));
}
