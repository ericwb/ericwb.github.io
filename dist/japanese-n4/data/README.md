N4 and N5 vocabulary source: https://github.com/elzup/jlpt-word-list

The bundled CSVs are distributed under the adjacent MIT license. The site builds
multiple-choice reading questions from rows with one written form containing
kanji and one hiragana reading. Rows with multiple spellings, incompatible
written/reading forms, or ambiguous answers are omitted. The generated
`word-questions.mjs` file is reproducible with
`scripts/build-japanese-n4-words.py` from the repository root.
