"""Build the official N4 sample-question deck from the supplied scan.

Render N4-mondai.pdf first with scripts/jlpt-2012-render.swift to
/private/tmp/jlpt2019-q-{page}.png. The supplied N4Sample.mp3 contains only
Problem 1 #2, Problem 2 #2, Problem 3 #1, and Problem 4 #1.
"""
import json
from pathlib import Path
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'dist/japanese-n4/books/jlpt-n4-sample'
OUT.mkdir(parents=True,exist_ok=True)
TMP=Path('/private/tmp')
assets={};questions=[]
ANS_V=[2,2,4,1,2,3,1,4,3,3]
ANS_GR=[1,3,4,3,4,2,1,2,4,2,1,4,1,4,2,3]

def page(n):return Image.open(TMP/f'jlpt2019-q-{n}.png').convert('RGB')
def crop(n,top,bottom,left=.12,right=.88):
 im=page(n);return im.crop((int(im.width*left),int(im.height*top),int(im.width*right),int(im.height*bottom)))
def stack(*images):
 width=max(x.width for x in images);height=sum(x.height for x in images)+24*(len(images)-1)
 out=Image.new('RGB',(width,height),'white');y=0
 for im in images:out.paste(im,(0,y));y+=im.height+24
 return out
def asset(im,key):
 im.save(OUT/f'{key}.jpg',quality=91,optimize=True,subsampling=0)
 assets[key]={'path':f'{key}.jpg','mimeType':'image/jpeg'}

def ruby(text,*items):
 result=[]
 for word,reading in items:
  start=text.find(word)
  assert start>=0,(text,word)
  result.append({'start':start,'text':word,'reading':reading})
 return sorted(result,key=lambda x:x['start'])

def add(section,problem,local,answer,source,prompt,choices,**extra):
 number=len(questions)+1;assert answer<len(choices)
 key=f'q{number:03}';asset(source,key)
 category={'V':'vocabulary','G':'grammar','R':'reading','L':'listening'}[section]
 q={'id':f'jlpt-n4-sample-{number:03}','number':number,'category':category,
    'sectionLabel':{'V':'Vocabulary','G':'Grammar','R':'Reading','L':'Listening'}[section]+f' · Problem {problem}',
    'localQuestion':local,'bookPrompt':f'{category.title()} · Problem {problem} · Question {local}',
    'choiceCount':len(choices),'answer':answer,'questionAsset':key,'explanationAsset':key,
    'explanationText':f'Official answer: {answer+1}.','publicExam':True,
    'questionText':{'prompt':prompt,'choices':choices}}
 for name in ('focus','choiceFocus','ruby','choiceRuby'):
  if name in extra:q['questionText'][name]=extra.pop(name)
 q.update(extra);questions.append(q)

# Vocabulary · Problems 1–5. The two glyph-choice items use their printed options.
add('V',1,1,1,crop(1,.235,.34),'あには バスで 会社に 通っています。',['むかって','かよって','わたって','もどって'],focus='通って')
add('V',1,2,1,crop(1,.34,.425),'わたしの せんもんは 医学です。',['かがく','いがく','すうがく','ぶんがく'],focus='医学')
add('V',2,3,3,crop(1,.62,.715),'ふねで にもつを おくります。',['1','2','3','4'],focus='おくります',imageChoices=True)
add('V',2,4,0,crop(1,.72,.81),'毎日 ラジオで おんがくを 聞いています。',['1','2','3','4'],focus='おんがく',imageChoices=True)
add('V',3,5,1,crop(2,.245,.355),'スーパーで もらった（　　　）を 見ると、何を 買ったか わかります。',['レジ','レシート','おつり','さいふ'])
add('V',3,6,2,crop(2,.37,.49),'（　　　）しないで、どうぞ たくさん たべて ください。',['しつれい','しっぱい','えんりょ','はんたい'])
add('V',4,7,0,crop(3,.235,.415),'だいどころに りょうりが のこっています。',['りょうりは だいどころに まだ あります。','りょうりは だいどころに もう ありません。','だいどころで りょうりを つくっています。','だいどころで りょうりを よういしています。'],focus='だいどころに りょうりが のこっています。')
add('V',4,8,3,crop(3,.43,.61),'パスポート ばんごうを しらせて ください。',['パスポート ばんごうを うつして ください。','パスポート ばんごうを なおして ください。','パスポート ばんごうを きめて ください。','パスポート ばんごうを おしえて ください。'],focus='パスポート ばんごうを しらせて ください。')
choices=['きのう、いもうとと 大きな 花を けんぶつしました。','きのう、テレビで にほんの ニュースを けんぶつしました。','きのう、ともだちと きょうとの まちを けんぶつしました。','きのう、しごとで 車の こうじょうを けんぶつしました。']
add('V',5,9,2,crop(4,.235,.51),'けんぶつ',choices,choiceFocus=['けんぶつ']*4)
choices=['としょかんの となりの じゅうしょは ゆうびんきょくです。','あしたの かいぎの じゅうしょは 5かいです。','ここに あなたの うちの じゅうしょを かいて ください。','わたしに Eメールの じゅうしょを おしえて ください。']
add('V',5,10,2,crop(4,.53,.81),'じゅうしょ',choices,choiceFocus=['じゅうしょ']*4)

# Grammar · Problems 1–3.
add('G',1,1,0,crop(6,.35,.49),'A「わたしの けしゴム、見ませんでしたか。」\nB「あ、つくえの 下に（　　　）よ。」',['おちて います','おちて いません','おちます','おちません'])
add('G',1,2,2,crop(6,.53,.705),'（病院で）\nA「先生、もう 薬を 飲まなくても いいですか。」\nB「いいえ、来週の 月曜までは（　　　）。」',['飲んでも いいです','飲まないで ください','飲んで ください','飲んでは いけません'],ruby=ruby('（病院で）\nA「先生、もう 薬を 飲まなくても いいですか。」\nB「いいえ、来週の 月曜までは（　　　）。」',('病院','びょういん'),('薬','くすり'),('月曜','げつよう')))
add('G',2,3,3,crop(7,.665,.79),'大川「山下さん、おれいの 手紙は もう 出しましたか。」\n山下「いいえ、＿＿ ＿＿ ★ ＿＿ です。」',['書いて','今','ところ','いる'],ruby=ruby('大川「山下さん、おれいの 手紙は もう 出しましたか。」\n山下「いいえ、＿＿ ＿＿ ★ ＿＿ です。」',('大川','おおかわ'),('山下','やました')),answerOrder=[2,1,4,3],explanationText='Full order: 2 → 1 → 4 → 3. 今 書いて いる ところ です。')
add('G',2,4,2,crop(7,.79,.895),'山田さんは ＿＿ ★ ＿＿ ＿＿ です。',['上手','ギターも','ひけるし','歌も'],ruby=ruby('山田さんは ＿＿ ★ ＿＿ ＿＿ です。',('山田','やまだ')),choiceRuby=[ruby(c,('上手','じょうず')) if '上手' in c else ruby(c,('歌','うた')) if '歌' in c else [] for c in ['上手','ギターも','ひけるし','歌も']],answerOrder=[2,3,4,1],explanationText='Full order: 2 → 3 → 4 → 1. ギターも ひけるし 歌も 上手です。')
letter=('田中さん、お元気ですか。わたしは先週、大学の近くにひっこしをしました。前はアパートから大学まで電車とバスで1時間半ぐらいかかりました。でも、今のアパート[5]大学まで歩いて10分ぐらいです。[6]、ここにひっこすことにしました。少しせまいですが、新しくてきれいだし、近所にスーパーもあります。駅からも近くて、生活がとても[7]。それに、アパートのへやのまどから見えるけしきもいいです。だから、ひっこしをして本当によかったと[8]。この手紙といっしょに、わたしのへやのまどから見たけしきの写真を[9]。それでは、また。\n2010年2月25日　アリ')
letter_image=crop(8,.20,.79)
for local,answer,top,bottom,choices in [
 (5,3,.11,.19,['も','が','や','は']),
 (6,1,.20,.29,['しかし','それで','たとえば','それから']),
 (7,0,.30,.43,['便利に なりました','便利だったそうです','便利だったからです','便利でしょうか']),
 (8,1,.44,.57,['思うようです','思っています','思ったようです','思っていました']),
 (9,3,.58,.70,['送ってみませんか','送ってください','送りましょうか','送ります'])]:
 extra={}
 if local==7:extra['choiceRuby']=[ruby(c,('便利','べんり')) for c in choices]
 if local==8:extra['choiceRuby']=[ruby(c,('思','おも')) for c in choices]
 if local==9:extra['choiceRuby']=[ruby(c,('送','おく')) for c in choices]
 add('G',3,local,answer,stack(letter_image,crop(9,top,bottom)),f'手紙の [{local}] に 何を 入れますか。',choices,passage=letter,**extra)

# Reading · Problems 4–6.
coffee=('コーヒーが好きな人に、便利なお店を紹介します。\n「中野コーヒー」では、インターネットでコーヒーを買うことができます。\nコーヒーを送ってもらうには、普通200円かかりますが、500グラム以上頼むと、ただになります。\nそして、500グラム以上買うと、200円安くなります。\nお店でコーヒーを選ぶのも楽しいですが、忙しいときなど、一度利用してみませんか。')
add('R',4,10,1,crop(10,.18,.83),'インターネットで、「中野コーヒー」から 100グラム400円の コーヒーを 500グラム買いたいです。いくらに なりますか。',['1,700円','1,800円','2,000円','2,200円'],passage=coffee)
move=('日本では、むかしから引っ越しをしたとき、近所の家へあいさつに行く習慣があります。「これからいろいろお世話になります。どうぞよろしくお願いします。」という意味です。\nアパートやマンションでは、自分の部屋の隣に住んでいる人や、上の部屋と下の部屋に住んでいる人などにあいさつをします。引っ越しをしたら、すぐにあいさつに行きましょう。あいさつに行くときは、小さな品物を持って行くことが多いです。例えば、タオルやせっけん、おかしなどです。しかし、大事なのはあいさつをすることなのですから、どんな物を持って行くかはあまり心配しなくてもいいです。あいさつに行ったけれども、留守だったときは、あいさつのことばを書いた手紙などを玄関のポストに入れておくのがいいです。\n最近は、「引っ越しのあいさつ」をしない人も多くなっています。特に、一人で住むときは、あいさつをしない人がたくさんいます。しかし、私は「引っ越しのあいさつ」は、やはりいい習慣だと思います。')
move_image=crop(11,.18,.59)
add('R',5,11,0,stack(move_image,crop(11,.615,.77)),'日本では、引っ越しをしたとき、どんな習慣が ありますか。',['小さな物を持って近所にあいさつする。','隣の人に何か小さな物を渡す。','隣の人にあいさつの手紙を書いて出す。','あいさつの手紙を自分の家の玄関にはる。'],passage=move,choiceRuby=[[],ruby('隣の人に何か小さな物を渡す。',('隣','となり'),('渡','わた')),ruby('隣の人にあいさつの手紙を書いて出す。',('隣','となり')),ruby('あいさつの手紙を自分の家の玄関にはる。',('玄関','げんかん'))])
add('R',5,12,3,stack(move_image,crop(12,.11,.27)),'どうして「引っ越しのあいさつ」をしますか。',['アパートなどに住むときは、ほとんどの人がしているから。','引っ越しをしたら、必ずしなければならないから。','「これからここに住みます」と知らせないと、失礼だから。','「よろしくお願いします」という気持ちを伝えたいから。'],passage=move,choiceRuby=[[],ruby('引っ越しをしたら、必ずしなければならないから。',('引っ越','ひっこ'),('必','かなら')),ruby('「これからここに住みます」と知らせないと、失礼だから。',('失礼','しつれい')),ruby('「よろしくお願いします」という気持ちを伝えたいから。',('願','ねが'),('伝','つた'))])
add('R',5,13,0,stack(move_image,crop(12,.285,.44)),'①手紙などを玄関のポストに入れておくのは どうしてですか。',['あいさつに来たことを知らせたいから。','あとで品物を取りに来て欲しいから。','暇なときに遊びに来て欲しいから。','あとで連絡してもらいたいから。'],focus='手紙などを玄関のポストに入れておく',passage=move,choiceRuby=[[],ruby('あとで品物を取りに来て欲しいから。',('欲','ほ')),ruby('暇なときに遊びに来て欲しいから。',('暇','ひま'),('遊','あそ'),('欲','ほ')),ruby('あとで連絡してもらいたいから。',('連絡','れんらく'))])
add('R',5,14,3,stack(move_image,crop(12,.445,.61)),'最近は、どんな人が増えていますか。',['一人で住む人','ほかの人と住む人','「引っ越しのあいさつ」をする人','「引っ越しのあいさつ」をしない人'],passage=move,choiceRuby=[[],[],ruby('「引っ越しのあいさつ」をする人',('引っ越','ひっこ')),ruby('「引っ越しのあいさつ」をしない人',('引っ越','ひっこ'))])
notice=crop(14,.10,.90)
for local,answer,prompt,choices,top,bottom in [
 (15,1,'今日は1日です。ビールの瓶がたくさんあって、早く捨てたいです。何日にどこに捨てますか。',['1日にごみ箱A','2日にごみ箱C','6日にごみ箱D','7日にごみ箱B'],.20,.40),
 (16,2,'今日は1日です。古い本棚とカセットテープがあって、早く捨てたいです。何日にどこに捨てますか。',['本棚を1日にごみ箱A、カセットテープを2日にごみ箱C','本棚を1日にごみ箱A、カセットテープを7日にごみ箱B','本棚を6日にごみ箱D、カセットテープを7日にごみ箱B','本棚を6日にごみ箱D、カセットテープを2日にごみ箱C'],.42,.61)]:
 qimg=crop(13,top,bottom);combined=stack(notice,qimg)
 add('R',6,local,answer,combined,prompt,choices,
     illustrationRegion={'x':0,'y':0,'width':notice.width,'height':notice.height,'pageWidth':combined.width},
     choiceRuby=[ruby(c,('本棚','ほんだな'),('箱','ばこ')) if '本棚' in c else ruby(c,('箱','ばこ')) for c in choices])

# The source recording contains only these four of the eight printed listening questions.
audio='https://www.jlpt.jp/e/samples/mp3/N4Sample.mp3'
add('L',1,2,3,crop(16,.55,.90),'音声を聞いて、いちばんいいものを選んでください。',['1','2','3','4'],imageChoices=True,audioUrl=audio,audioStart=39.5,audioEnd=108.0)
add('L',2,2,2,crop(17,.60,.85),'音声を聞いて、いちばんいいものを選んでください。',['電車が おくれたから','ねぼうしたから','うちに さいふを わすれたから','バスの中に さいふを わすれたから'],audioUrl=audio,audioStart=160.5,audioEnd=238.5,choiceRuby=[ruby('電車が おくれたから',('電車','でんしゃ')),[],[],ruby('バスの中に さいふを わすれたから',('中','なか'))])
add('L',3,1,2,crop(18,.26,.58),'音声を聞いて、いちばんいい答えを選んでください。',['1','2','3'],spokenChoices=True,noPrintedQuestion=True,audioUrl=audio,audioStart=279.5,audioEnd=299.3)
add('L',4,1,2,crop(19,.26,.37),'音声を聞いて、いちばんいい返事を選んでください。',['1','2','3'],spokenChoices=True,noPrintedQuestion=True,audioUrl=audio,audioStart=342.0,audioEnd=365.6)
assert len(questions)==30
assert all(q['answer']==ANS_V[q['localQuestion']-1]-1 for q in questions[:10])
assert all(q['answer']==ANS_GR[q['localQuestion']-1]-1 for q in questions[10:26])
asset(crop(0,.08,.90,.10,.90),'cover')
manifest={'format':'little-arcade-public-n4-deck','version':1,'bookId':'jlpt-n4-sample',
 'title':'JLPT N4 Official Sample Questions (2009)','source':'Official Japanese-Language Proficiency Test sample questions',
 'sourceUrl':'https://www.jlpt.jp/e/samples/sample09.html','coverAsset':'cover',
 'questions':questions,'assets':assets}
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
print('Built',len(questions),'questions',len(assets),'images')
