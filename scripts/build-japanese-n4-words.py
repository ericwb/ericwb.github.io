#!/usr/bin/env python3
"""Build unambiguous JLPT-style reading, writing, and synonym questions from the bundled N4/N5 CSVs."""
import csv
import hashlib
import json
import random
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'dist' / 'japanese-n4'
KANJI = re.compile(r'[\u3400-\u9fff]')
WRITTEN = re.compile(r'[\u3400-\u9fffぁ-ゖー]+\Z')
READING = re.compile(r'[ぁ-ゖー]+\Z')

rows = []
for level in ('n4', 'n5'):
    with (ROOT / 'data' / f'{level}.csv').open(newline='', encoding='utf-8-sig') as source:
        for row in csv.DictReader(source):
            written = row['expression'].strip()
            reading = row['reading'].strip()
            if not (KANJI.search(written) and WRITTEN.fullmatch(written) and READING.fullmatch(reading)):
                continue
            # Several noun rows have a verb reading (e.g. 運動/うんどうする).
            if reading.endswith('する') and not written.endswith('する'):
                continue
            rows.append((written, reading, row['meaning'].strip(), level))

# Words added to the upstream lists so they can be studied and paired as synonyms.
EXTRA_WORDS = [
    ('朝食', 'ちょうしょく', 'breakfast', 'n4'),
    ('昼食', 'ちゅうしょく', 'lunch', 'n4'),
    ('夕食', 'ゆうしょく', 'dinner, evening meal', 'n4'),
    ('夕御飯', 'ゆうごはん', 'dinner, evening meal', 'n4'),
    ('晩飯', 'ばんめし', 'dinner, evening meal (casual)', 'n4'),
]
rows.extend(EXTRA_WORDS)

by_written = defaultdict(set)
by_reading = defaultdict(set)
for written, reading, _, _ in rows:
    by_written[written].add(reading)
    by_reading[reading].add(written)

# The same form appears in both files; keep one card and prefer its N4 entry.
unique = {}
for row in rows:
    unique.setdefault((row[0], row[1]), row)
words = [row for row in unique.values() if len(by_written[row[0]]) == 1]
words.sort(key=lambda row: (row[3], row[0], row[1]))
reverse_words = [row for row in words if len(by_reading[row[1]]) == 1]

def options(target, pool, direction):
    written, reading, _, level = target
    answer = reading if direction == 'reading' else written
    possibilities = {}
    for candidate in pool:
        other_written, other_reading, _, other_level = candidate
        value = other_reading if direction == 'reading' else other_written
        if value == answer or other_reading == reading:
            continue
        # Use real words of similar length and shape as plausible distractors.
        shape = other_reading if direction == 'reading' else other_written
        expected = reading if direction == 'reading' else written
        score = (abs(len(shape) - len(expected)) * 5
                 - (shape[0] == expected[0]) * 3
                 - (shape[-1] == expected[-1]) * 2
                 - len(set(shape) & set(expected))
                 + (other_level != level))
        if value not in possibilities or score < possibilities[value]:
            possibilities[value] = score
    nearest = sorted(possibilities, key=lambda value: (possibilities[value], value))[:18]
    seed = int.from_bytes(hashlib.sha256((direction + written + reading).encode()).digest()[:8], 'big')
    rng = random.Random(seed)
    distractors = rng.sample(nearest[:min(10, len(nearest))], 3)
    choices = distractors + [answer]
    rng.shuffle(choices)
    return choices, choices.index(answer)

questions = []
for direction, category, pool in (('reading', 'kanji', words), ('writing', 'vocabulary', reverse_words)):
    for written, reading, meaning, level in pool:
        choices, answer = options((written, reading, meaning, level), pool, direction)
        assert choices[answer] == (reading if direction == 'reading' else written)
        key = hashlib.sha1((written + '\0' + reading).encode()).hexdigest()[:12]
        questions.append({
            'id':f'word-{category}-{key}',
            'category':category,
            'prompt':written if direction == 'reading' else reading,
            'choices':choices,
            'answer':answer,
            'explanation':f'{written}（{reading}） — {meaning}.' if meaning else f'{written}（{reading}）',
        })

# Synonym questions: hand-picked groups of interchangeable words. Every word must
# come from the vocabulary (writing) set so this quiz stays within the same list.
# Part of speech: n = noun, v = verb, d = descriptive (adjective or adverb); then meaning, words, usage note.
SYNONYM_GROUPS = [
    ('n', 'airport', ['空港', '飛行場'], ''),
    ('n', 'dictionary', ['辞書', '字引', '辞典'], ''),
    ('n', 'baby', ['赤ちゃん', '赤ん坊'], ''),
    ('n', 'child', ['子供', '子', 'お子さん'], ''),
    ('n', 'wife', ['妻', '家内', '奥さん'], '家内 is humble; 奥さん is someone else’s wife.'),
    ('n', 'husband', ['夫', 'ご主人'], 'ご主人 is someone else’s husband.'),
    ('n', 'father', ['父', 'お父さん'], 'お父さん is the polite form.'),
    ('n', 'mother', ['母', 'お母さん'], 'お母さん is the polite form.'),
    ('n', 'older brother', ['兄', 'お兄さん'], 'お兄さん is the polite form.'),
    ('n', 'older sister', ['姉', 'お姉さん'], 'お姉さん is the polite form.'),
    ('n', 'daughter', ['娘', 'お嬢さん'], 'お嬢さん is someone else’s daughter.'),
    ('n', 'woman', ['女性', '女'], ''),
    ('n', 'man', ['男性', '男'], ''),
    ('n', 'student', ['学生', '生徒'], ''),
    ('n', 'everyone', ['皆', '皆さん'], ''),
    ('n', 'house, home', ['家', 'お宅'], 'お宅 is the polite form.'),
    ('n', 'breakfast', ['朝御飯', '朝食'], ''),
    ('n', 'lunch', ['昼御飯', '昼食'], ''),
    ('n', 'dinner, evening meal', ['夕飯', '晩御飯', '夕食', '夕御飯', '晩飯'], '晩飯 is casual.'),
    ('n', 'tonight, this evening', ['今夜', '今晩'], ''),
    ('n', 'recently, these days', ['最近', 'この頃'], ''),
    ('n', 'daytime', ['昼', '昼間'], ''),
    ('n', 'the end, the last part', ['終わり', '最後'], ''),
    ('n', 'place', ['場所', '所'], ''),
    ('n', 'reason', ['理由', '訳'], ''),
    ('n', 'feeling, mood', ['気持ち', '気分'], ''),
    ('n', 'half', ['半分', '半'], ''),
    ('n', 'road, street', ['道', '通り'], ''),
    ('n', 'neighborhood, nearby', ['近所', '近く'], ''),
    ('n', 'inside', ['中', '内'], ''),
    ('n', 'car', ['自動車', '車'], ''),
    ('n', 'food', ['食料品', '食べ物'], ''),
    ('n', 'class, lecture', ['授業', '講義'], ''),
    ('v', 'to think', ['思う', '考える'], ''),
    ('v', 'to say', ['言う', '申す', '申し上げる'], '申す and 申し上げる are humble.'),
    ('v', 'to go or come', ['参る', '伺う'], 'Both are humble forms.'),
    ('v', 'to eat', ['食べる', '召し上がる'], '召し上がる is honorific.'),
    ('v', 'to scold', ['叱る', '怒る'], ''),
    ('v', 'to work', ['働く', '勤める'], '勤める means working for a company or organization.'),
    ('v', 'to sleep', ['寝る', '眠る'], ''),
    ('v', 'to let someone know, to tell', ['伝える', '知らせる'], ''),
    ('v', 'to break', ['壊れる', '割れる'], ''),
    ('d', 'wonderful, amazing', ['素晴らしい', '凄い'], ''),
    ('d', 'beautiful', ['美しい', '綺麗'], ''),
    ('d', 'disliked, unpleasant', ['嫌', '嫌い'], ''),
    ('d', 'important', ['大切', '大事'], ''),
    ('d', 'dangerous', ['危ない', '危険'], ''),
    ('d', 'very, extremely', ['非常に', '大変'], ''),
    ('d', 'considerably, quite a lot', ['随分', '大分'], ''),
    ('d', 'most, the best', ['一番', '最も'], ''),
]
# Groups whose meanings overlap enough that one should never be a wrong answer for the other.
RELATED_GROUPS = [
    {'baby', 'child'}, {'child', 'daughter'}, {'house, home', 'inside'}, {'lunch', 'daytime'},
    {'very, extremely', 'considerably, quite a lot'}, {'very, extremely', 'wonderful, amazing'},
    {'wonderful, amazing', 'beautiful'}, {'to say', 'to let someone know, to tell'},
    {'tonight, this evening', 'dinner, evening meal'},
]
vocabulary = {written: (reading, meaning) for written, reading, meaning, _ in reverse_words}
synonym_words = [word for _, _, members, _ in SYNONYM_GROUPS for word in members]
assert len(set(synonym_words)) == len(synonym_words), 'A word appears in two synonym groups.'
missing = [word for word in synonym_words if word not in vocabulary]
assert not missing, f'Synonym words outside the vocabulary set: {missing}'

def related(a, b):
    return a == b or any({a, b} <= pair for pair in RELATED_GROUPS)

synonym_count = 0
for pos, gloss, members, note in SYNONYM_GROUPS:
    for index, word in enumerate(members):
        seed = int.from_bytes(hashlib.sha256(('synonym' + word).encode()).digest()[:8], 'big')
        rng = random.Random(seed)
        answer = members[(index + 1) % len(members)] if index else members[1]
        pool = sorted(other for other_pos, other_gloss, others, _ in SYNONYM_GROUPS
                      if other_pos == pos and not related(gloss, other_gloss) for other in others)
        choices = rng.sample(pool, 3) + [answer]
        rng.shuffle(choices)
        reading = vocabulary[word][0]
        key = hashlib.sha1((word + '\0' + reading).encode()).hexdigest()[:12]
        questions.append({
            'id':f'word-synonym-{key}',
            'category':'synonyms',
            'prompt':word,
            'choices':choices,
            'answer':choices.index(answer),
            'explanation':f'{word}（{reading}） and {answer}（{vocabulary[answer][0]}） both mean “{gloss}.”'
                + (f' Also: {"、".join(f"{w}（{vocabulary[w][0]}）" for w in members if w not in (word, answer))}.'
                   if len(members) > 2 else '')
                + (f' {note}' if note else ''),
        })
        synonym_count += 1

assert len({q['id'] for q in questions}) == len(questions)
assert all(len(set(q['choices'])) == 4 for q in questions)
output = ROOT / 'word-questions.mjs'
output.write_text(
    '// Generated from elzup/jlpt-word-list N4 and N5 CSVs (MIT). See data/LICENSE.\n'
    + 'export const WORD_QUESTIONS = ' + json.dumps(questions, ensure_ascii=False, separators=(',', ':')) + ';\n',
    encoding='utf-8')
print(f'{len(words)} kanji reading questions, {len(reverse_words)} vocabulary writing questions, '
      f'{synonym_count} synonym questions')
