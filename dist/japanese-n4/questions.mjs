import {WORD_QUESTIONS} from './word-questions.mjs?v=synonyms-meals';

// The remaining original practice items are modeled on N4 question types.
const g = (id, prompt, choices, answer, explanation) => ({id, category:'grammar', prompt, choices, answer, explanation});
const r = (id, passage, prompt, choices, answer, explanation) => ({id, category:'reading', passage, prompt, choices, answer, explanation});
const l = (id, audioText, prompt, choices, answer, explanation) => ({id, category:'listening', audioText, audioUrl:`audio/${id}.mp3`, prompt, choices, answer, explanation});

export const STARTER_QUESTIONS = [
  ...WORD_QUESTIONS,

  g('g01','音楽を _____ 勉強します。',['聞きながら','聞いたら','聞くまで','聞くより'],0,'Verb stem + ながら expresses two actions happening at the same time.'),
  g('g02','明日は早いので、もう _____ なりません。',['寝なければ','寝ても','寝たことが','寝ながら'],0,'〜なければなりません means must do something.'),
  g('g03','日本へ _____ ことがありますか。',['行った','行って','行くの','行き'],0,'Past tense + ことがある asks whether someone has had an experience.'),
  g('g04','雨が _____、かさを持って行きます。',['降りそうなので','降りそうなで','降りそうのに','降りそうこと'],0,'降りそうなので means “because it looks like it will rain.”'),
  g('g05','会議の前に、資料を読んで _____。',['おきます','しまいます','みせます','あります'],0,'〜ておく means to do something in advance for later use.'),
  g('g06','ここで写真を _____ もいいですか。',['撮って','撮る','撮った','撮り'],0,'〜てもいいですか asks permission: may I take a photo?'),
  g('g07','子どものころは泳げませんでしたが、今は泳げる _____ なりました。',['ように','ために','ことに','そうに'],0,'Potential form + ようになる describes becoming able to do something.'),
  g('g08','財布を家に忘れて _____。',['しまいました','おきました','あります','みました'],0,'〜てしまう can express regret about an unfortunate completed action.'),

  r('r01','田中さんは朝八時に家を出ました。バスが遅れたので、会社には九時半に着きました。','田中さんはどうして会社に遅く着きましたか。',['バスが遅れたから','朝寝坊したから','電車を間違えたから','会社が遠くなったから'],0,'The passage says バスが遅れたので: because the bus was late.'),
  r('r02','図書館は月曜日に休みです。火曜日から金曜日までは午後七時まで、土曜日と日曜日は午後五時まで開いています。','日曜日、図書館は何時まで開いていますか。',['午後五時','午後七時','午後九時','開いていません'],0,'The weekend hours end at 5 p.m. (午後五時).'),
  r('r03','明日、駅の前で友だちと会います。映画は二時からですが、その前にいっしょに昼ご飯を食べるので、十二時に集まります。','友だちは何時に集まりますか。',['十二時','二時','三時','午前十時'],0,'They meet at noon for lunch before the 2 p.m. movie.'),
  r('r04','山田さんへ。今日は頭が痛いので、学校を休みます。宿題のページを教えてください。よろしくお願いします。佐藤','佐藤さんは山田さんに何を聞きたいですか。',['宿題のページ','病院の場所','明日の天気','先生の電話番号'],0,'佐藤 asks which pages are assigned for homework.'),
  r('r05','この店では、毎週水曜日にパンが二割引きになります。ただし、飲み物とケーキは安くなりません。','水曜日に安くなるものはどれですか。',['パン','飲み物','ケーキ','全部'],0,'Only bread (パン) gets a 20% discount on Wednesdays.'),
  r('r06','公園で犬を散歩させてもいいですが、自転車に乗ってはいけません。ごみは持って帰ってください。','公園でしてもいいことは何ですか。',['犬の散歩','自転車に乗ること','ごみを捨てること','夜に車を止めること'],0,'The sign permits walking a dog but forbids cycling.'),
  r('r07','母は午前中に買い物に行きました。父は昼ご飯を作りました。私は食べたあとで皿を洗いました。','皿を洗ったのはだれですか。',['私','母','父','みんな'],0,'私は…皿を洗いました: the narrator washed the dishes.'),
  r('r08','来週の旅行は、雨でも行きます。ただし、台風が来た場合は、金曜日の朝に中止を知らせます。','旅行が中止になるかもしれないのはいつですか。',['台風が来たとき','少し雨が降ったとき','晴れたとき','金曜日になったとき'],0,'The trip goes ahead in rain; a typhoon could cause cancellation.'),

  l('l01','すみません、駅はどこですか。この道をまっすぐ行って、右に曲がってください。','駅へはどう行きますか。',['まっすぐ行って右に曲がる','すぐ左に曲がる','バスに乗る','橋を渡る'],0,'The speaker says to go straight and then turn right.'),
  l('l02','映画は何時からですか。三時からです。でも、二時半に会いましょう。','二人は何時に会いますか。',['二時半','三時','三時半','二時'],0,'They will meet at 2:30, before the 3:00 movie.'),
  l('l03','今日は雨が降りそうですね。ええ。かさを持って行きましょう。','何を持って行きますか。',['かさ','本','コート','地図'],0,'The speaker suggests bringing an umbrella (かさ).'),
  l('l04','このシャツはいくらですか。いつもは三千円ですが、今日は五百円安いです。','今日のシャツはいくらですか。',['二千五百円','二千円','三千円','五百円'],0,'The usual 3,000-yen price is 500 yen lower today: 2,500 yen.'),
  l('l05','明日の会議は十時からでしたね。いいえ、十一時に変わりました。','会議は何時からですか。',['十一時','十時','九時','十二時'],0,'The meeting changed from 10:00 to 11:00.'),
  l('l06','お昼は何を食べますか。朝はパンを食べたので、お昼はうどんにします。','お昼には何を食べますか。',['うどん','パン','ご飯','そば'],0,'The speaker ate bread in the morning and will have udon for lunch.'),
  l('l07','このバスは病院へ行きますか。いいえ、病院へは次のバスに乗ってください。','病院へ行くにはどうしますか。',['次のバスに乗る','このバスに乗る','歩いて帰る','電車を待つ'],0,'The next bus goes to the hospital.'),
  l('l08','山田さんはもう帰りましたか。いいえ、まだ教室で先生と話しています。','山田さんは今どこにいますか。',['教室','家','駅','図書館'],0,'Yamada is still speaking with the teacher in the classroom.'),
];
