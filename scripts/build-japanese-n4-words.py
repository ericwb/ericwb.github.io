#!/usr/bin/env python3
"""Build unambiguous JLPT-style reading questions from the bundled N4/N5 CSVs."""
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

assert len({q['id'] for q in questions}) == len(questions)
assert all(len(set(q['choices'])) == 4 for q in questions)
output = ROOT / 'word-questions.mjs'
output.write_text(
    '// Generated from elzup/jlpt-word-list N4 and N5 CSVs (MIT). See data/LICENSE.\n'
    + 'export const WORD_QUESTIONS = ' + json.dumps(questions, ensure_ascii=False, separators=(',', ':')) + ';\n',
    encoding='utf-8')
print(f'{len(words)} kanji reading questions, {len(reverse_words)} vocabulary writing questions')
