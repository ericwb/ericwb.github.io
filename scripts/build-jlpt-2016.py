"""Build the 98-question N4 practice set supplied in JLPT N4_2016.

The clean JLPT 2018 workbook PDFs are byte-for-byte equivalent in question
content to the supplied scans (apart from a distributor footer). The answer
sheet and recordings came from the supplied folder.
"""
import json
import re
from urllib.request import urlretrieve
from pathlib import Path
import pymupdf as fitz
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist/japanese-n4/books/jlpt-n4-2016'
OUT.mkdir(parents=True, exist_ok=True)
TMP = Path('/private/tmp')
DOC={}
for section in 'VGRL':
    pdf=TMP/f'jlpt2016-official-{section}.pdf'
    if not pdf.exists():
        urlretrieve(f'https://www.jlpt.jp/samples/sample2018/pdf/N4{section}.pdf',pdf)
    DOC[section]=fitz.open(str(pdf))
    for page_index,page in enumerate(DOC[section]):
        image=TMP/f'jlpt2016-{section}-{page_index}.png'
        if not image.exists():page.get_pixmap(matrix=fitz.Matrix(2.5,2.5),alpha=False).save(str(image))
STARTS = {
 'V': {2:[285,374,438,502,566,630,694],3:[68,157],4:[259,323,387,451,515,579],5:[259,323,387,451,541,605,693],6:[67,157,247],7:[362,502,643],8:[68,208],9:[336,477,617],10:[68,208]},
 'G': {2:[252,323,380,444,533,597,661],3:[60,124,214,330,393,508,623],4:[60],5:[495,610,707],6:[67,150]},
}
ANS_V=[3,4,1,2,4,3,4,2,1,2,3,4,1,3,4,1,2,2,3,2,1,4,3,4,1,2,2,4,1,3,3,1,3,2,4]
ANS_G=[3,4,2,1,4,1,3,4,2,4,3,2,3,1,2,1,2,3,1,4,3,1,4,2,3]
ANS_R=[4,2,3,4,3,1,2,3,4,1]
ANS_L=[1,3,2,4,3,3,3,1,1,2,4,2,2,4,3,2,2,1,3,2,1,3,3,1,2,3,2,1]
assets={}; questions=[];ruby_refs={}

def save_image(im,key):
    filename='q073-complete.jpg' if key=='q073' else f'{key}.jpg'
    im.convert('RGB').save(OUT/filename,quality=88,optimize=True,subsampling=0)
    assets[key]={'path':filename,'mimeType':'image/jpeg'}

def page_image(section,page):
    return Image.open(TMP/f'jlpt2016-{section}-{page}.png')

def crop(section,page,y0,y1,x0=.105,x1=.90):
    im=page_image(section,page)
    scale=im.height/DOC[section][page].rect.height
    return im.crop((int(x0*im.width),int((y0-8)*scale),int(x1*im.width),int((y1+8)*scale)))

def lines(section,page,y0,y1):
    """Main-size text spans in reading order, omitting printed furigana."""
    rows={}
    for b in DOC[section][page].get_text('dict')['blocks']:
      for line in b.get('lines',[]):
       if not y0-2 <= line['bbox'][1] < y1: continue
       spans=[s for s in line['spans'] if s['size']>=9 and s['text'].strip() and 50<=s['bbox'][0]<540]
       if spans:rows.setdefault(round(line['bbox'][1]/10),[]).extend(spans)
    return [(y*10,sorted(spans,key=lambda s:s['bbox'][0])) for y,spans in sorted(rows.items())]

def plain(spans,skip_leading_number=False):
    if skip_leading_number and spans and re.fullmatch('[\x01-\x0f]+',spans[0]['text']):spans=spans[1:]
    result=''; last=None
    for s in spans:
      t=s['text']; t=''.join(str(ord(c)-1) if '\x02'<=c<='\x0b' else c for c in t)
      t=t.replace('\x01','').replace('\t',' ')
      if last is not None and s['bbox'][0]-last>4 and result and not result.endswith(' '): result+=' '
      result+=t;last=s['bbox'][2]
    return re.sub(' +',' ',result).strip()

def parse_block(section,page,y0,y1):
    raw=lines(section,page,y0,y1); prompt=[]; choices={};active=None;next_choice=1
    for row,(_,spans) in enumerate(raw):
      # A choice number is printed separately from its text, to the right of
      # the question number gutter. It can occur several times on one row.
      markers=[] if row==0 else [i for i,s in enumerate(spans) if len(s['text'])==1 and s['text'] in '\x02\x03\x04\x05' and s['bbox'][0]>=70]
      if markers:
       for j,i in enumerate(markers):
        n=next_choice;next_choice+=1
        chunk=plain(spans[i+1:markers[j+1] if j+1<len(markers) else len(spans)])
        if 1<=n<=4: choices[n]=(choices.get(n,'')+' '+chunk).strip();active=n
      else:
       t=plain(spans,skip_leading_number=active is None)
       if not t:continue
       if active is None:prompt.append(t)
       else:choices[active]=(choices.get(active,'')+' '+t).strip()
    return '\n'.join(prompt),[choices.get(i,'') for i in range(1,5)]

def add(section,problem,local,answer,prompt,choices,source=None,**extra):
    n=len(questions)+1;key=f'q{n:03}'
    if 'rubyRef' in extra:ruby_refs[n]=extra.pop('rubyRef')
    if source is not None:save_image(source,key)
    cat={'V':'vocabulary','G':'grammar','R':'reading','L':'listening'}[section]
    q={'id':f'jlpt-n4-2016-{n:03}','number':n,'category':cat,
       'sectionLabel':cat.title()+f' · Problem {problem}',
       'localQuestion':local,'bookPrompt':cat.title()+f' · Problem {problem} · Question {local}',
       'choiceCount':len(choices),'answer':answer-1,'questionAsset':key if source is not None else None,
       'explanationText':f'Official answer: {answer}.','publicExam':True,
       'questionText':{'prompt':prompt,'choices':choices}}
    q.update(extra);questions.append(q)

# Vocabulary and the first two grammar problems are individual printed items.
vno=0
for page,starts in STARTS['V'].items():
 for i,start in enumerate(starts):
  vno+=1;end=starts[i+1]-5 if i+1<len(starts) else min(DOC['V'][page].rect.height-45,790)
  p,c=parse_block('V',page,start,end)
  problem=1 if vno<=9 else 2 if vno<=15 else 3 if vno<=25 else 4 if vno<=30 else 5
  add('V',problem,vno,ANS_V[vno-1],p,c,crop('V',page,start,end),rubyRef=('V',page,start,end))

gno=0
for page,starts in STARTS['G'].items():
 for i,start in enumerate(starts):
  gno+=1;end=starts[i+1]-5 if i+1<len(starts) else min(DOC['G'][page].rect.height-45,790)
  p,c=parse_block('G',page,start,end)
  add('G',1 if gno<=15 else 2,gno,ANS_G[gno-1],p,c,crop('G',page,start,end),rubyRef=('G',page,start,end))

assert vno==35 and gno==20

# Correct PDF subset-font digits and the two choices whose numerals use a
# different embedded font from the rest of the workbook.
for n,prompt in {22:'わたしの むすこは、1年で 5（ ）くらい せが 高く なりました。',
                 23:'お店で 3だいの パソコンを（ ）、いちばん かるい パソコンを えらびました。',
                 40:'この 日本語の じしょは、150年前に 外国人（ ）作られました。',
                 54:'私は 20さいの たんじょうびに そふが ＿＿ ＿＿ ★ ＿＿ います。'}.items():
    questions[n-1]['questionText']['prompt']=prompt
questions[54-1]['questionText']['choices']=['大切に','くれた','使って','カメラを']
questions[55-1]['questionText']['choices']=['ぜひ 行きたい','ことが ない','見に 行った','ので']
star_prompts={51:'先月まで 花屋が あった ＿＿ ★ ＿＿ ＿＿ おいしいです。',
              52:'きのうの 夜 家に 帰ってから、かぎを ＿＿ ＿＿ ★ ＿＿ 、覚えて いません。',
              53:'私は ピアノを ＿＿ ＿＿ ★ ＿＿ 時間が ありません。',
              54:'私は 20さいの たんじょうびに そふが ＿＿ ＿＿ ★ ＿＿ います。',
              55:'林「来週、野球の 試合を 見に 行こうと 思って いるんですが、リーさんも いっしょに どうですか。」\nリー「えっ、野球の 試合ですか。いいですね。 ＿＿ ＿＿ ★ ＿＿ です。」'}
orders={51:[4,1,3,2],52:[1,3,2,4],53:[1,4,3,2],54:[2,4,1,3],55:[3,2,4,1]}
for n in range(51,56):
    q=questions[n-1];q['questionText']['prompt']=star_prompts[n]
    q['answerOrder']=orders[n]
    q['explanationText']='Full order: '+' → '.join(map(str,orders[n]))+'.'
for n,focus in enumerate(['楽しかった','味','不便','切って','以外','雲','急行','写さないで','反対',
                           'くろい','けいかく','いしゃ','よる','かして','しあい'],1):
    questions[n-1]['questionText']['focus']=focus
for n in range(26,31):
    qt=questions[n-1]['questionText']
    qt['focus']=qt['prompt']
for n,word in [(31,'さいきん'),(32,'おと'),(33,'けんがく'),(35,'こうじ')]:
    questions[n-1]['questionText']['choiceFocus']=[word]*4
questions[34-1]['questionText']['choiceFocus']=['かざりました','かざりましょう','かざります','かざって']
for n in range(26,36):
    qt=questions[n-1]['questionText']
    assert qt.get('focus','') in qt['prompt']
    assert all(focus in choice for focus,choice in zip(qt.get('choiceFocus',[]),qt['choices']))

def passage(section,page,y0,y1):
    return '\n'.join(plain(spans) for _,spans in lines(section,page,y0,y1) if plain(spans))

# Grammar Problem 3 has a single composition shared by five blanks.
composition=passage('G',7,200,730)
for bad,good in [('12 、','[21] 、'),('私 11 泳げませんでした','私 [22] 泳げませんでした'),
                 ('泳ぎ方を 14 。','泳ぎ方を [23] 。'),('少しずつ 15 。','少しずつ [24] 。'),
                 ('\n13 。','\n[25] 。')]:composition=composition.replace(bad,good)
for local,(start,end) in enumerate(zip([68,132,195,285,374],[132,195,285,374,455]),21):
    _,choices=parse_block('G',8,start,end)
    if local==25:choices=['練習するためです','練習したようです','練習したいです','練習するそうです']
    else:choices=[re.sub(r' \d+$','',c) for c in choices]
    add('G',3,local,ANS_G[local-1],f'作文の [{local}] に 何を 入れますか。',choices,
        crop('G',8,start,end),passage=composition,rubyRef=('G',8,start,end),noPrintedPrompt=True)

# Reading Problems 4–6. Most passages are native text; the printed notice,
# handwritten memo, and schedule are retained as illustrations.
reading_specs=[(0,620,790,157,580),(1,195,340,67,190),(2,438,585,67,425),(3,214,360,67,205)]
for local,(page,start,end,pass_start,pass_end) in enumerate(reading_specs,26):
    prompt,choices=parse_block('R',page,start,end)
    if local==26:choices=['試験が終わるまで待ちます。','先生たちの部屋へ取りに行きます。','忘れ物があった場所へ取りに行きます。','教室で、自分のクラスの先生に話します。']
    source=crop('R',page,pass_start,end)
    extra={'passage':passage('R',page,pass_start,pass_end)}
    if page in (0,2):del extra['passage']
    add('R',4,local,ANS_R[local-26],prompt,choices,source,rubyRef=('R',page,start,end),**extra)

shared_reading=passage('R',4,208,730)
for local,(start,end) in enumerate(zip([67,208,342,489],[208,342,489,630]),30):
    prompt,choices=parse_block('R',5,start,end)
    prompt=re.sub(r'\d\d\s*','',prompt)
    add('R',5,local,ANS_R[local-26],prompt,choices,crop('R',5,start,end),passage=shared_reading,rubyRef=('R',5,start,end))

schedule=crop('R',7,90,745)
for local,(start,end) in enumerate(zip([144,336],[336,540]),34):
    prompt,choices=parse_block('R',6,start,end)
    if local==34:
        prompt='ハメスさんとマリアさんは、「春を楽しもう」に行きたいと思っています。4月に行われるもので、お店の中で音楽を聞きながら、お昼に食事ができるものがいいです。ハメスさんたちが選べるのは、どれですか。'
        choices=['②','③','⑤','⑥']
    else:
        prompt='ジーナさんは、「春を楽しもう」に行こうと思っています。土曜日に行きたいですが、集まる時間が13時より早いものには行けません。料金は1,000円以下がいいです。ジーナさんが選べるのは、どれですか。'
        choices=['②と③','②と③と④','②と③と⑤','③と⑤']
    qimg=crop('R',6,start,end)
    combined=Image.new('RGB',(max(schedule.width,qimg.width),schedule.height+qimg.height+24),'white')
    combined.paste(schedule,(0,0));combined.paste(qimg,(0,schedule.height+24))
    add('R',6,local,ANS_R[local-26],prompt,choices,combined,
        rubyRef=('R',6,start,end))

questions[61-1]['passageLayout']={
 'kind':'jlpt-layout','variant':'jlpt-lost-notice','intro':'このお知らせが日本語学校の教室にあります。',
 'title':'忘れ物がありました',
 'paragraphs':['忘れた人は、先生たちの部屋へ取りに来てください。'],
 'items':['① 辞書（103教室にありました）','② 帽子（食堂にありました）'],
 'note':'12月5日（月）から7日（水）までは、試験中ですから、先生たちの部屋には入れません。教室でクラスの先生に言ってください。',
 'footer':'2016年12月1日（木）　大西日本語学校'}
questions[63-1]['passageLayout']={
 'kind':'jlpt-layout','variant':'jlpt-handwritten-memo','intro':'（日本語学校で）\n高田先生の机の上に、このメモがあります。',
 'title':'高田先生',
 'paragraphs':['みそ工場の林さんから電話がありました。',
   '1月に工場見学ができるのは、19日（木）10時、11時と26日（木）14時、15時だそうです。',
   '見学の日と時間が決まったら、電話がほしいと言っていました。',
   '行く人の数も教えてもらいたいそうです。'],
 'footer':'12月1日 10:20　ヒマル'}
schedule_layout={
 'kind':'jlpt-layout','variant':'jlpt-spring-schedule',
 'masthead':'青野市ニュース','intro':'青野市では、毎月、食事会や音楽会などを開いています。',
 'title':'「春を楽しもう」','subtitle':'3月と4月の予定',
 'columns':['名前（料金）','月・日','場所・時間','集まる時間'],
 'rows':[
  ['① 食事会（500円）\n青野市の有名な料理を一緒に作って、食べます。','3/5（日）','花村小学校\n11時～14時','11時'],
  ['② 音楽会（800円）\nお茶とお菓子を楽しみながら、音楽を聞きます。','3/11（土）','さくら寺\n14時～16時','13時50分'],
  ['③ 音楽会（950円）\nピアノやバイオリンのコンサートです。','4/8（土）','市民体育館\n17時～19時','16時50分'],
  ['④ バス旅行（800円）\nバスで東川海岸に行って、海を見ながらお弁当を食べます。','4/15（土）','東川海岸\n8時～14時','市民体育館に8時'],
  ['⑤ お祭り（お金はかかりません）\n毎年行われているお祭りです。歌や踊りを楽しみましょう。','4/23（日）','東公園\n17時～21時','17時より後の好きなとき'],
  ['⑥ 音楽会（1,200円）\nレストランで食事をしながら、ピアノを楽しみましょう。','4/29（土）','レストラン「黒川」\n12時～14時','11時50分']],
 'footer':'青野市「春を楽しもう」係　電話：（0410）28-1002　Eメール：tanoshimo@aono.jp'}
questions[69-1]['passageLayout']=schedule_layout
questions[70-1]['passageLayout']=schedule_layout

assert len(questions)==70
for q in questions:
    c=q['questionText']['choices']
    if len(c)!=4 or any(not x for x in c):print('INCOMPLETE',q['number'],q['questionText'])

# The listening illustrations remain images. Printed choice text is rendered
# as text wherever the question does not depend on a drawing.
audio_base='https://www.jlpt.jp/samples/sample2018/mp3/N4Q'
clip_starts={1:[157.3,224.4,311.7,378.9,446.8,533.8,616.8,675.0,771.4],
             2:[139.0,251.0,338.9,454.5,569.6,685.6,780.0,891.1],
             3:[87.0,123.0,157.0,204.0,235.0,272.3],
             4:[85.0,122.0,154.0,189.0,222.0,251.0,285.0,322.0,362.2]}
visuals_1=[(3,65,625),(4,65,415),(4,415,780),(5,65,760),
           (6,65,410),(6,410,765),(7,65,350),(7,350,765)]
visuals_2=[(9,65,400),(9,434,610),(10,65,400),(10,434,610),
           (11,65,400),(11,434,610),(12,65,330)]
visuals_3=[(14,65,420),(14,420,765),(15,65,420),(15,420,765),(16,65,550)]
choices_1={
 1:['アウ','アエ','イウ','イエ'],
 4:['アイウエ','アイウ','イウエ','イウ'],
 7:['えき前の ほんや','大学の 中の ほんや','じむしょ','しょくどうの 前'],
 8:['アイ','アウ','イウ','イ']}
choices_2=[
 ['うみの ちかくで しょくじした','山に のぼった','うみで およいだ','かいがんを さんぽした'],
 ['ジュース','アイスクリーム','キャンディー','クッキー'],
 ['山本さんが きょうしつに いるとき','山本さんが きょうしつを 出たとき','山本さんが としょかんに いるとき','山本さんが としょかんを 出たとき'],
 ['あく 時間が はやく なる','しまる 時間が おそく なる','中学生いかは ただに なる','チケットが 安く なる'],
 ['いろいろな ばしょに おいて あること','うって いる ものの しゅるいが 多いこと','ことばを 話すこと','お金が ぬすまれないこと'],
 ['5時から 5時半まで','5時から 6時まで','5時半から 6時まで','5時半から 6時半まで'],
 ['食べものの 店が たくさん あるから','まつりが あって にぎやかだから','ふねの 上で さくらが 見られるから','会社から あるいて 行けるから']]

for problem,visuals,answers in [(1,visuals_1,ANS_L[:8]),(2,visuals_2,ANS_L[8:15]),
                                 (3,visuals_3,ANS_L[15:20])]:
  for idx,(page,y0,y1) in enumerate(visuals):
    local=idx+1;image=crop('L',page,y0,y1,x0=.05,x1=.94)
    if problem==1:choices=choices_1.get(local,['1','2','3','4'])
    elif problem==2:choices=choices_2[idx]
    else:choices=['1','2','3']
    # Problem 3, question 2: choice 3 speaks through 156.1s, beyond the usual 2s cutoff.
    extra={'audioUrl':audio_base+str(problem)+'.mp3',
           'audioStart':clip_starts[problem][idx],
           'audioEnd':156.5 if problem==3 and local==2 else clip_starts[problem][idx+1]-2,
           'noPrintedQuestion':problem==3,
           'imageChoices':problem==1 and local in (2,3,5,6) or problem==3,
           'spokenChoices':problem==3}
    if problem==2:extra['rubyRef']=('L',page,y0,y1)
    if problem==1 and local!=7 or problem==3:
       visible_fraction={1:.60,4:.58,8:.78}.get(local,1) if problem==1 else 1
       extra['illustrationRegion']={'x':0,'y':0,'width':image.width,
                                    'height':int(image.height*visible_fraction),'pageWidth':image.width}
    add('L',problem,local,answers[idx],
        '音声を聞いて、いちばんいいものを選んでください。',choices,image,**extra)

for idx in range(8):
  add('L',4,idx+1,ANS_L[20+idx],
      '音声を聞いて、いちばんいい返事を選んでください。',['1','2','3'],
      crop('L',17,65,280),spokenChoices=True,noPrintedQuestion=True,
      audioUrl=audio_base+'4.mp3',audioStart=clip_starts[4][idx],
      audioEnd=clip_starts[4][idx+1]-2)

assert len(questions)==98
assert [sum(q['category']==cat for q in questions) for cat in ('vocabulary','grammar','reading','listening')]==[35,25,10,28]
assert all(q['questionText']['prompt'] and len(q['questionText']['choices'])==q['choiceCount'] and all(q['questionText']['choices']) for q in questions)
# Spoken choices follow the official 2018 N4 listening script:
# https://www.jlpt.jp/samples/sample2018/pdf/N4script.pdf
# Picture choices are short descriptions of the printed illustrations.
listening_options=json.loads((ROOT/'scripts/jlpt-2018-listening-options.json').read_text())
assert set(map(int,listening_options))==set(range(71,99))
for number,options in listening_options.items():
    q=questions[int(number)-1]
    assert q['category']=='listening' and len(options)==q['choiceCount']
    assert all(len(option)==2 and all(option) for option in options)
    q['listeningOptions']=[{'ja':japanese,'en':english} for japanese,english in options]
for n in range(51,56):
    q=questions[n-1]
    star_slot=q['questionText']['prompt'].split('★')[0].count('＿＿')
    assert q['answerOrder'][star_slot]==q['answer']+1,(n,star_slot,q['answerOrder'])

def ruby_from_page(section,page,y0,y1,text):
    """Associate printed small ruby glyphs with the large glyphs below them."""
    small=[];large=[]
    for block in DOC[section][page].get_text('rawdict')['blocks']:
      for line in block.get('lines',[]):
       if not y0-10 <= line['bbox'][1] < y1:continue
       for span in line['spans']:
        chars=span.get('chars',[])
        if span['size']<9:
         reading=''.join(c['c'] for c in chars).strip()
         if reading and re.search('[ぁ-ゖァ-ヺ]',reading):small.append((span['bbox'],reading))
        elif span['size']>=10:
         large.extend(c for c in chars if re.search('[一-龯々]',c['c']))
    result=[];cursor=0
    for box,reading in sorted(small,key=lambda s:(round(s[0][1]/10),s[0][0])):
      targets=[c for c in large if 4<c['bbox'][1]-box[1]<17 and
               box[0]-3<=(c['bbox'][0]+c['bbox'][2])/2<=box[2]+3]
      if not targets:continue
      base=''.join(c['c'] for c in sorted(targets,key=lambda c:c['bbox'][0]))
      at=text.find(base,cursor)
      if at<0:at=text.find(base)
      if at<0:continue
      if result and at<result[-1]['start']+len(result[-1]['text']):continue
      result.append({'start':at,'text':base,'reading':reading});cursor=at+len(base)
    return result

for n,ref in ruby_refs.items():
    qt=questions[n-1]['questionText']
    separator='\uffff';full=qt['prompt']+separator+separator.join(qt['choices'])
    found=ruby_from_page(*ref,full)
    if not found:continue
    bounds=[(0,len(qt['prompt']))];offset=len(qt['prompt'])+1
    for choice in qt['choices']:
        bounds.append((offset,offset+len(choice)));offset+=len(choice)+1
    prompt_ruby=[];choice_ruby=[[] for _ in qt['choices']]
    for item in found:
        for index,(start,end) in enumerate(bounds):
            if start<=item['start'] and item['start']+len(item['text'])<=end:
                mapped={**item,'start':item['start']-start}
                (prompt_ruby if index==0 else choice_ruby[index-1]).append(mapped)
                break
    if prompt_ruby:qt['ruby']=prompt_ruby
    if any(choice_ruby):qt['choiceRuby']=choice_ruby

questions[62-1]['passage']=re.sub(r'^1２\n','',questions[62-1]['passage'])
questions[64-1]['passage']=re.sub(r'^1４\n','',questions[64-1]['passage'])
questions[62-1]['questionText']['focus']='私の楽しみ'
questions[62-1]['passageFocus']='私の楽しみ'
questions[65-1]['questionText']['focus']='「どうしよう。」'
questions[67-1]['questionText']['focus']='お礼を言いました'
questions[67-1]['questionText']['prompt']='なぜ②お礼を言いましたか。'
for item in questions[67-1]['questionText'].get('ruby',[]):
    if item['start']>=3:item['start']+=1
for n in range(65,69):
    questions[n-1]['passageFocus']=['「どうしよう。」','お礼を言いました。']

for n,ref in {**{n:('G',7,200,730) for n in range(56,61)},
              62:('R',1,67,190),64:('R',3,67,205),
              **{n:('R',4,208,730) for n in range(65,69)}}.items():
    q=questions[n-1]
    annotations=ruby_from_page(*ref,q['passage'])
    if annotations:q['passageRuby']=annotations

lost=questions[61-1]['passageLayout']
def printed_ruby(text, readings):
    annotations=[]
    for word,reading in readings:
        at=text.index(word)
        annotations.append({'start':at,'text':word,'reading':reading})
    return sorted(annotations,key=lambda item:item['start'])

lost['titleRuby']=printed_ruby(lost['title'],[('忘','わす')])
lost['titleFocus']=lost['title']
lost['paragraphRuby']=[printed_ruby(lost['paragraphs'][0],[('忘','わす'),('部屋','へや'),('取','と')])]
lost['itemsRuby']=[printed_ruby(lost['items'][0],[('辞書','じしょ')]),
                   printed_ruby(lost['items'][1],[('帽子','ぼうし')])]
lost['noteRuby']=printed_ruby(lost['note'],[('部屋','へや'),('入','はい')])
lost['noteFocus']='12月5日（月）から7日（水）まで'

schedule_layout['cellRuby']=[
    [ruby_from_page('R',7,y0,y1,cell) for cell in row]
    for (y0,y1),row in zip([(250,330),(330,408),(408,486),(486,558),(558,642),(642,720)],schedule_layout['rows'])]

for q in questions:
    qt=q['questionText']
    for value,annotations in [(qt['prompt'],qt.get('ruby',[])),
                              (q.get('passage',''),q.get('passageRuby',[])),
                              *zip(qt['choices'],qt.get('choiceRuby',[[] for _ in qt['choices']]))]:
        for item in annotations:
            assert value[item['start']:item['start']+len(item['text'])]==item['text'],(q['number'],item)

# A year tag identifies the user's supplied collection. The source statement
# records the official workbook edition the pages match.
save_image(crop('V',0,60,700,x0=.05,x1=.95),'cover')
manifest={'format':'little-arcade-public-n4-deck','version':1,
          'bookId':'jlpt-n4-2016','title':'JLPT N4 (2018)',
          'source':'JLPT Official Practice Workbook Vol. 2 (2018)',
          'sourceUrl':'https://www.jlpt.jp/e/samples/sampleindex.html',
          'coverAsset':'cover','questions':questions,'assets':assets}
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
print('Built',len(questions),'questions and',len(assets),'source images')

if __name__=='__main__':
 (TMP/'jlpt2016-initial.json').write_text(json.dumps(questions,ensure_ascii=False,indent=2))
