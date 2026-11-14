"""Build the public N4 2012 practice workbook image assets from rendered source pages.

Render the supplied PDFs at 2.5x with scripts/jlpt-2012-render.swift (or an
equivalent PDF renderer) as /private/tmp/jlpt2012-hi-{V,G,R,L}-{page}.png.
Listening audio is deliberately linked from jlpt.jp, never copied here.
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist/japanese-n4/books/jlpt-n4-2012'
OUT.mkdir(parents=True, exist_ok=True)
TMP = Path('/private/tmp')

def page(section, number):
    return Image.open(TMP / f'jlpt2012-hi-{section}-{number}.png').convert('RGB')

def crop(section, number, top, bottom):
    im = page(section, number)
    return im.crop((int(im.width * .10), int(im.height * top),
                    int(im.width * .91), int(im.height * bottom)))

def stacked(*images):
    width = max(im.width for im in images)
    height = sum(im.height for im in images) + (len(images) - 1) * 24
    result = Image.new('RGB', (width, height), '#fff')
    y = 0
    for im in images:
        result.paste(im, (0, y))
        y += im.height + 24
    return result

def save(im, key):
    name = f'{key}.jpg'
    im.save(OUT / name, quality=88, optimize=True, subsampling=0)
    assets[key] = {'path': name, 'mimeType': 'image/jpeg'}
    return key

assets = {}
questions = []
answers = {
    'V': [1,1,4,2,2,3,1,2,4,1,4,3,4,4,1,4,3,2,2,4,3,1,2,3,3,2,1,3,2,4,3,4,1,2],
    'G': [3,4,1,2,4,2,3,1,2,4,1,1,3,4,2,3,2,4,3,3,2,3,2,1,4],
    'R': [4,3,2,3,2,4,4,1,3,2],
    'L': [1,4,3,4,3,2,2,1,4,2,3,3,1,2,3,1,2,1,2,1,2,3,2,1,2,3,3,1],
}
assert all(len(answers[k]) == n for k,n in [('V',34),('G',25),('R',10),('L',28)])

def add(section, local, image, label, choice_count=4, audio=None, spoken=False):
    number = len(questions) + 1
    key = save(image, f'q{number:03}')
    answer = answers[section][local - 1] - 1
    assert answer < choice_count, (section, local, answer)
    q = {
        'id': f'private-jlpt-n4-2012-{number:03}', 'number': number,
        'category': {'V':'vocabulary','G':'grammar','R':'reading','L':'listening'}[section],
        'sectionLabel': label, 'localQuestion': local,
        'bookPrompt': f'{label} · Question {local}',
        'choiceCount': choice_count, 'answer': answer,
        'questionAsset': key, 'explanationAsset': key,
        'explanationText': f'Official answer: {answer + 1}.',
        'publicExam': True,
    }
    if audio:
        q.update({'audioUrl': audio[0], 'audioStart': audio[1], 'audioEnd': audio[2]})
    if spoken: q['spokenChoices'] = True
    questions.append(q)

def split_page(section, page_no, first, starts, end, label):
    for offset, top in enumerate(starts):
        bottom = starts[offset + 1] if offset + 1 < len(starts) else end
        add(section, first + offset, crop(section, page_no, top - .012, bottom - .008), label)

# Vocabulary: five numbered problems, exactly as in the printed workbook.
split_page('V', 2, 1, [.330,.405,.480,.557,.631,.706,.782,.857], .944, 'Vocabulary · Problem 1')
split_page('V', 3, 9, [.075], .210, 'Vocabulary · Problem 1')
split_page('V', 4, 10, [.300,.376,.451,.526,.603,.677], .805, 'Vocabulary · Problem 2')
split_page('V', 5, 16, [.330,.401,.482,.557,.632,.704,.782], .901, 'Vocabulary · Problem 3')
split_page('V', 6, 23, [.073,.150], .290, 'Vocabulary · Problem 3')
split_page('V', 7, 25, [.420,.585,.752], .939, 'Vocabulary · Problem 4')
split_page('V', 8, 28, [.074,.239], .452, 'Vocabulary · Problem 4')
split_page('V', 9, 30, [.392,.557,.724], .923, 'Vocabulary · Problem 5')
split_page('V', 10, 33, [.073,.239], .453, 'Vocabulary · Problem 5')

split_page('G', 2, 1, [.305,.376,.446,.516,.600,.707], .882, 'Grammar · Problem 1')
split_page('G', 3, 7, [.075,.173,.314,.450,.554,.621,.735], .884, 'Grammar · Problem 1')
split_page('G', 4, 14, [.065,.207], .358, 'Grammar · Problem 1')
split_page('G', 5, 16, [.585,.720], .898, 'Grammar · Problem 2')
split_page('G', 6, 18, [.075,.211,.285], .485, 'Grammar · Problem 2')
for local, top, bottom in [(21,.072,.170),(22,.170,.274),(23,.274,.438),(24,.438,.516),(25,.516,.651)]:
    add('G', local, stacked(crop('G',7,.07,.92), crop('G',8,top,bottom)), 'Grammar · Problem 3')

for local, p in [(1,0),(2,1),(3,2),(4,3)]:
    add('R', local, crop('R',p,.075,.68), 'Reading · Problem 4')
    questions[-1]['bookPrompt'] = f'Reading · Problem 4 · Question {local + 25}'
passage = crop('R',4,.075,.55)
add('R',5,stacked(passage,crop('R',4,.55,.722)),'Reading · Problem 5')
questions[-1]['bookPrompt'] = 'Reading · Problem 5 · Question 30'
add('R',6,stacked(passage,crop('R',4,.722,.895)),'Reading · Problem 5')
questions[-1]['bookPrompt'] = 'Reading · Problem 5 · Question 31'
add('R',7,stacked(passage,crop('R',5,.075,.240)),'Reading · Problem 5')
questions[-1]['bookPrompt'] = 'Reading · Problem 5 · Question 32'
add('R',8,stacked(passage,crop('R',5,.240,.410)),'Reading · Problem 5')
questions[-1]['bookPrompt'] = 'Reading · Problem 5 · Question 33'
notice = crop('R',7,.095,.925)
add('R',9,stacked(notice,crop('R',6,.17,.337)),'Reading · Problem 6')
questions[-1]['bookPrompt'] = 'Reading · Problem 6 · Question 34'
add('R',10,stacked(notice,crop('R',6,.337,.545)),'Reading · Problem 6')
questions[-1]['bookPrompt'] = 'Reading · Problem 6 · Question 35'

audio_base = 'https://www.jlpt.jp/samples/'
audio_urls = [audio_base + 'sample2012/mp3/N4Q1.mp3',
              audio_base + 'sample2017/mp3/N4Q2.mp3',
              audio_base + 'sample2012/mp3/N4Q3.mp3',
              audio_base + 'sample2012/mp3/N4Q4.mp3']
time_ranges = [
    [(162.8,216.2),(228.3,289.3),(301.3,351.1),(363.2,427.8),(439.8,502.9),(514.9,571.2),(583.2,640.9),(653.0,712.7)],
    [(178.3,247.8),(267.8,351.5),(371.5,434.3),(454.3,530.0),(550.0,627.9),(647.9,723.7),(743.7,794.1)],
    [(85.2,113.0),(123.0,151.8),(161.8,191.8),(201.8,228.1),(238.0,263.1)],
    [(89.1,109.8),(117.6,140.6),(148.5,172.7),(180.5,204.4),(212.2,235.7),(243.5,266.1),(273.9,296.0),(303.8,328.8)],
]
for problem, specs in enumerate(time_ranges, 1):
    for local, (start, end) in enumerate(specs, 1):
        if problem == 1:
            p = 3 + (local - 1) // 2
            top, bottom = ((.075,.495) if local % 2 else (.495,.925))
            if local == 3: top, bottom = .075, .34
            if local == 4: top, bottom = .34, .925
            im = crop('L',p,top,bottom)
        elif problem == 2:
            p = 8 + (local - 1) // 2
            top, bottom = ((.075,.495) if local % 2 else (.495,.925))
            im = crop('L',p,top,bottom)
        elif problem == 3:
            p = 13 + (local - 1) // 2
            top, bottom = ((.075,.495) if local % 2 else (.495,.925))
            im = crop('L',p,top,bottom)
        else:
            im = Image.new('RGB',(860,230),'#fff')
            draw = ImageDraw.Draw(im)
            font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',36)
            draw.text((48,52),f'Listening · Problem 4 · Question {local}',fill='#243b48',font=font)
            draw.text((48,120),'Listen to the response choices, then select 1, 2, or 3.',fill='#536778',font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',24))
        add('L',sum(len(s) for s in time_ranges[:problem-1])+local,im,
            f'Listening · Problem {problem}',3 if problem in (3,4) else 4,
            (audio_urls[problem-1],start,end),problem in (3,4))
        questions[-1]['bookPrompt'] = f'Listening · Problem {problem} · Question {local}'

cover = page('V',0)
save(cover.crop((int(cover.width*.16),int(cover.height*.18),int(cover.width*.84),int(cover.height*.72))), 'cover')
assert len(questions) == 97
transcriptions = json.loads((ROOT / 'scripts/jlpt-2012-transcriptions.json').read_text())
for question in questions:
    transcription = transcriptions.get(str(question['number']))
    if not transcription: continue
    question['questionText'] = {key: transcription[key] for key in ('prompt','choices','focus','ruby','choiceRuby','choiceFocus') if key in transcription}
    for key in ('passage','passageLayout','spokenChoices','imageChoices','noPrintedQuestion'):
        if key in transcription: question[key] = transcription[key]
    if 55 <= question['number'] <= 59:
        question['questionText']['prompt'] = ''
        question['noPrintedPrompt'] = True
assert len(transcriptions) == 87
manifest = {
    'format':'little-arcade-public-n4-deck','version':1,
    'bookId':'jlpt-n4-2012','title':'JLPT N4 (2012)',
    'source':'Official Worldwide Japanese-Language Proficiency Test Website',
    'sourceUrl':'https://www.jlpt.jp/e/samples/sampleindex.html',
    'coverAsset':'cover','questions':questions,'assets':assets,
}
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
print(f'Built {len(questions)} questions, {len(assets)} images, {sum(p.stat().st_size for p in OUT.glob("*.jpg"))/1e6:.1f} MB')
