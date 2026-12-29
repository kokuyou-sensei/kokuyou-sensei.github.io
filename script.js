// document.getElementById呼び出しをID単位でメモ化するヘルパー(言語切替1クリックで
// 約38回発生するDOM検索を削減するため導入)。要素そのものの参照は再生成されないID構成が前提。
const $ = (function () {
  const cache = {};
  return function (id) {
    return cache[id] || (cache[id] = document.getElementById(id));
  };
})();

// script.js自身の実際のURLからベースパスを算出(ページのURLではなく)。
// en/index.html等、サブディレクトリから読み込まれた場合でも同じ相対パス指定で
// day-master-types-en.js等を正しく解決するための土台(2026-09-05、英語圏SEO対応で追加)。
const SCRIPT_BASE = (function () {
  const scripts = document.getElementsByTagName('script');
  for (let i = 0; i < scripts.length; i++) {
    const src = scripts[i].src;
    if (src && /script\.js(\?.*)?$/.test(src)) {
      return src.replace(/script\.js(\?.*)?$/, '');
    }
  }
  return './';
})();

// 干支・節入り・四柱の計算は koyomi.js(先に読み込む)。

// ===== 大運(10年ごとの運気サイクル)計算 =====
// 伝統的な四柱推命のルール: 年干が陽干(甲丙戊庚壬)の男性・陰干(乙丁己辛癸)の女性は「順行」、
// 逆(陰干の男性・陽干の女性)は「逆行」。起運年齢は、生まれた日時から最寄りの節(順行なら次の節、
// 逆行なら直前の節)までの日数を3日=1年換算で求める(1日=4ヶ月換算、端数はそのまま反映)。
// 大運の干支は月柱を起点に、60干支を順行なら+1ずつ、逆行なら-1ずつ進めたもの。
// y/m/d/hour/minuteは出生地補正(地方時)をかける前のJST。節入りは絶対時刻なので、
// 地方時に直した時刻と比べると東西で最大±50分ずれる(2026-10-31修正)。
function computeDaYun(pillars, y, m, d, hour, minute, gender) {
  const yearStemIdx = STEMS.indexOf(pillars.year.stem);
  const yearIsYang = STEM_YINYANG[yearStemIdx] === '陽';
  const forward = (yearIsYang && gender === 'male') || (!yearIsYang && gender === 'female');

  const jd = gregorianToJD(y, m, d, hour, minute);
  // 月柱と同じ節入り表(暦要項の時刻+Meeus)から、直前・直後の節を取る
  const around = setsuAround(jd, y);
  const prevTermJD = around.prev.jd;
  const nextTermJD = around.next.jd;

  const daysDiff = forward ? (nextTermJD - jd) : (jd - prevTermJD);
  const totalYearsFloat = Math.max(0, daysDiff / 3);
  let startYears = Math.floor(totalYearsFloat);
  let startMonths = Math.round((totalYearsFloat - startYears) * 12);
  // 端数の四捨五入で「○歳12ヶ月」になる場合は1歳繰り上げて0ヶ月にする
  if (startMonths >= 12) { startYears += 1; startMonths = 0; }

  const monthStemIdx = STEMS.indexOf(pillars.month.stem);
  const monthBranchIdx = BRANCHES.indexOf(pillars.month.branch);
  const monthIdx60 = combinedGanzhiIndex(monthStemIdx, monthBranchIdx);

  const periods = [];
  for (let i = 1; i <= 8; i++) {
    const idx = (((monthIdx60 + (forward ? i : -i)) % 60) + 60) % 60;
    periods.push({
      stem: STEMS[idx % 10],
      branch: BRANCHES[idx % 12],
      startAge: startYears + (i - 1) * 10,
    });
  }
  return { forward, startYears, startMonths, periods };
}

// ===== 日主(日干)タイプ別 結果コンテンツ =====
const DAY_MASTER_TYPES = {
  0: { // 甲
    title: '大樹', reading: 'きのえ',
    shareFlaw: '頼られるのは慣れてるのに、頼るのは下手でしょう',
    line: 'あなたは、甲(きのえ)。天へ一直線に幹を伸ばす大樹よ。',
    desc: '曲がったことが大嫌いで、一度「こうだ」と決めたら簡単には折れない。その揺るがなさが、周りに安心と方向を与えているのよ。大樹の下に人が集まるように、あなたの周りには自然と人が寄ってくるはず。ただね、幹が太い木ほど、しなることを知らないと嵐で折れるの。あなたの弱点は、強さそのもの。頼られることには慣れているのに、頼ることを知らないでしょう。根を張るというのは、一人で立つことじゃない。支え合う土を持つことよ。たまには枝を下ろして、誰かに寄りかかりなさい。それができた時、あなたは本当の意味で大きくなるわ。',
    work: '指示を待つより自分で切り拓く立場で伸びるタイプ。裁量を持たせれば持たせるほど成果を出すから、リーダーや独立の道を恐れないことね。ただし、まっすぐ進むあまり周りの声が耳に入らなくなる癖がある。振り返ったら誰もいなかった、なんて事態だけは避けなさい。',
    love: '好きになったら脇目もふらず一直線。駆け引きなんて器用な真似はできないでしょう。その誠実さは何よりの武器だけど、押す一方では相手が息切れするわ。時には立ち止まって、相手の歩幅に合わせる優しさを覚えなさい。',
    relationships: '裏表がなく約束を違えないから、「あの人が言うなら」と信頼を集めるタイプ。ただ、自分の正しさを物差しにして人を測る癖があるわね。人にはそれぞれの事情と弱さがあるの。それを裁かずに受け止められた時、あなたの木陰はもっと多くの人の休み場所になるわ。広く浅くより、深く根を絡ませ合える少数を大事にしなさい。',
    advice: '折れない木より、しなれる木の方が長く生きるのよ。強情と芯の強さを、履き違えないことね。',
  },
  1: { // 乙
    title: '草花', reading: 'きのと',
    shareFlaw: '合わせるのが上手すぎて、自分の咲き方を忘れるのよ',
    line: 'あなたは、乙(きのと)。踏まれても翌朝には立ち上がる草花よ。',
    desc: '一見か弱そうに見えて、その実、誰よりも粘り強い人。強風には逆らわず身を伏せて、嵐が過ぎればまた顔を上げる。そのしなやかさこそ、あなたの生き抜く知恵よ。どんな環境に植え替えられても、いつの間にか根づいてしまう適応力は天賦のもの。ただね、周りに合わせることが上手すぎて、「本当は自分がどう咲きたいのか」を見失う瞬間があるでしょう。譲ってばかりの優しさは、いつしか周りに甘えられるだけの都合の良さに変わるの。折れない草には、静かな意地があるものよ。時には風に逆らって、あなた自身の色で咲きなさい。',
    work: 'チームの隙間を埋める調整役として、なくてはならない存在になるタイプ。空気を読み、角を立てずに物事を進める力は立派な才能よ。ただ、意見を求められた場面でまで一歩引いていると、その働きは誰にも見えないまま。ここぞという時は、はっきり言葉にしなさい。',
    love: '相手の色に染まりやすく、気づけば自分を見失っているタイプ。顔色をうかがうだけの関係は、いずれあなたを枯らすわよ。素のあなたを見せても離れない相手、むしろ水をくれる相手。選ぶべきは、そういう人よ。',
    relationships: '誰とでも波風を立てずにやっていける器用さがあるタイプ。嫌われることがほとんどない代わりに、誰とも本当には深まらない。その距離の取り方に、心当たりがあるでしょう。合わせる相手と、本音を預ける相手は分けなさい。あなたの柔らかさは、安売りするものじゃないの。信じられる少数にだけ、根の深いところを見せればいいのよ。',
    advice: '譲るのと、諦めるのは別物よ。ここだけは、と思う場所では我を通しなさい。踏まれても、根っこまでは譲らないことね。',
  },
  2: { // 丙
    title: '太陽', reading: 'ひのえ',
    shareFlaw: '人前で輝いた分、一人になると燃え尽きがちなのよ',
    line: 'あなたは、丙(ひのえ)。何もかも照らし出す真昼の太陽よ。',
    desc: '隠そうとしても隠しきれない、生まれつきの華がある人。喜怒哀楽がそのまま顔に出て、その裏表のなさが周りの心まで明るくするの。あなたが部屋に入るだけで空気が変わる、そんな経験があるでしょう。ただね、太陽は沈むところを人に見せないもの。人前で輝くほどに、一人になった夜の静けさが応えるはずよ。熱しやすく冷めやすいのも、常に燃えていないと不安だから。でも、照らし続けるためには、自分を休ませる時間が要るの。誰も見ていない場所で充電することを、後ろめたく思わないことね。翳りも含めて、あなたは太陽なのよ。',
    work: '人前に立つ・発信する・場を沸かせる役割で本領を発揮するわ。営業や企画、表舞台の仕事とは相性抜群よ。ただ、日の当たらない地道な作業になると、途端に燃料切れを起こすでしょう。派手さのない仕事をやり切る力こそ、あなたの輝きを本物にするの。',
    love: '一目惚れの、真夏の太陽型。燃え上がるのは早いけれど、冷めるのも早い。相手を「本当に愛されているの?」と不安にさせた経験があるはずよ。恋の始まりの熱より、日常を照らし続ける根気。あなたに試されるのは、そこね。',
    relationships: '気づけば輪の中心にいるタイプ。初対面の壁など無いに等しく、誰とでもすぐ打ち解けられるわ。ただ、その明るさが眩しすぎて、あなたの陰の部分に気づく人は少ないの。「悩みなんて無さそう」と言われて、少し寂しかったことがあるでしょう。弱音を見せられる相手を、一人でいいから確保しておきなさい。それがあなたの命綱になるのよ。',
    advice: '沈まない太陽はないの。休むことも、輝きのうちよ。',
  },
  3: { // 丁
    title: '灯火', reading: 'ひのと',
    shareFlaw: '誰より深く考えてるのに『何を考えてるかわからない』と言われるのよ',
    line: 'あなたは、丁(ひのと)。闇の中でこそ美しく揺れる灯火よ。',
    desc: '物静かな佇まいの奥に、誰にも消せない炎を隠している人。感受性が鋭く、人の心の機微を細部まで感じ取ってしまう。だから傷つきやすいし、人一倍疲れやすいのよ。周りには「何を考えているかわからない」と言われても、実際はその場の誰よりも深く考え、深く感じている。太陽のように万人を照らす必要はないの。灯火の光は、暗闇にいる誰か一人の足元を照らすためにあるもの。それがあなたの役目よ。ただ、内に秘めた熱は、表に出さなければ無いのと同じに扱われてしまう。想いの一割でいいから、言葉と行動にして見せなさい。',
    work: '一つの分野をじっくり掘り下げる専門的な仕事や、少人数で丁寧に取り組む仕事が向いているわ。派手に目立つより、静かに信頼を積み上げていくタイプ。無理に社交的な役回りを演じると芯から消耗するから、自分の燃え方を守れる環境を選びなさい。',
    love: '心の扉を開くまでに時間がかかる分、一度開いた相手には深く、静かに、長く尽くすタイプ。ただ、不満や寂しさを溜め込んで、ある日ふっと火が消えるように離れたくなる癖があるでしょう。小出しに吐き出すことを覚えなさい。',
    relationships: '狭く、深く。心を許した数人との絆は、他の誰にも真似できない濃さを持つわ。一方で、大人数の集まりでは灯りが薄まるように存在感が消えるでしょう。でも、それを欠点だと思わないことね。あなたの価値は、一対一の静けさの中でこそ光るの。無理に輪の中心を目指すより、あなたの火を必要としている一人のそばにいなさい。',
    advice: 'その繊細さは弱さじゃない、感度の高さよ。鈍感なふりで自分を殺さないことね。灯は灯のまま、燃えていていいのよ。',
  },
  4: { // 戊
    title: '山', reading: 'つちのえ',
    shareFlaw: '動じないのはいいけど、自分からも動かないでしょう',
    line: 'あなたは、戊(つちのえ)。千年動かぬ、悠然たる山よ。',
    desc: '多少の嵐ではびくともしない、生まれついての安定感がある人。周りが浮き足立つ場面ほど、あなたの静けさが皆の支えになるの。「あの人がいると安心する」、そう言われてきたでしょう。ただ、動かない山は、裏を返せば自分からは動かない山でもある。慣れた場所、慣れたやり方に居座りすぎて、変化への一歩が億劫になっていないかしら。でもね、あなたが一度腹を決めた時の実行力は、誰にも真似できないほど大きいのよ。周りが「まさかあの人が」と驚く決断を、静かに下せる人。その力を、守りだけでなく攻めにも使いなさい。',
    work: '長期戦でこそ光るタイプ。コツコツ積み上げる仕事や、責任を預かる管理的な立場が性に合うわ。方針がころころ変わる職場や、スピード一辺倒の環境は消耗するだけ。ただ、石橋を叩きすぎて好機を逃す癖があるわね。たまには叩かずに渡る勇気も持ちなさい。',
    love: '時間をかけて信頼を積む堅実型。浮ついた関係には興味がなく、腰を据えた安定を求めるタイプよ。ただ、想いを言葉にするのが苦手で、「私のこと、どう思っているの?」と相手を不安にさせがち。山は黙っていても動かないけれど、人の心は言葉がないと離れていくのよ。',
    relationships: '口数は少なくとも、その動じなさで自然と頼られるタイプ。ただ、自分から歩み寄るのは苦手で、待ちの姿勢になりがちね。実はじっくり相手を観察して、信頼に足る人かを静かに見極めているのでしょう。一度懐に入れた相手への義理堅さは、山のごとし。その懐の深さをもっと知ってもらうためにも、たまには自分から声をかけなさい。それだけで関係は動き出すわ。',
    advice: '守りの固さは十分よ。あとは一歩、自分から外へ踏み出すだけね。',
  },
  5: { // 己
    title: '田畑', reading: 'つちのと',
    shareFlaw: '尽くしすぎて、自分を耕すのを忘れるのよ',
    line: 'あなたは、己(つちのと)。蒔かれた種を残らず育て上げる、豊かな田畑よ。',
    desc: '人を育て、支えることに天性の才を持つ人。あなたの何気ない一言や手助けに救われた人は、あなたが思っているより、ずっと多いのよ。土が黙って作物を育てるように、見返りを求めず尽くせるのがあなたの器。ただね、土だって痩せるの。栄養を与え続けるばかりで、自分自身を耕すことを忘れていないかしら。誰かの実りを喜んでいるうちに、ふと「自分の人生はどこにあるの」と虚しくなる夜が来るはずよ。人に注ぐ愛情の二割でいい、自分に向けなさい。あなたという畑が肥えてこそ、育てられる実りも大きくなるのだから。',
    work: '育てる・支える・まとめる役割で真価を発揮するタイプ。教育や人材育成、サポート職、縁の下の要となる仕事と相性がいいわ。ただ、手柄を人に譲る癖のせいで、正当な評価を取りこぼしがち。成果は自分の口で伝えなさい。それは自慢ではなく、報告よ。',
    love: '尽くすことに幸せを感じるタイプ。ただ、世話を焼きすぎると、恋人ではなく保護者になってしまうわよ。「してあげる」ばかりの関係は、対等とは言えない。あなたの望みも口に出しなさい。甘える側に回れて初めて、釣り合いが取れるのよ。',
    relationships: '聞き役・支え役が板についているタイプ。頼られると断れず、気づけば皆の相談窓口になっているでしょう。でも、あなた自身が弱った時、周りは案外気づかないの。いつも元気そうに見えるからよ。「実は疲れている」「今日は無理」と言えるようになりなさい。弱さを見せるのは、相手を信頼している証。それを渡された相手は、むしろ嬉しいものよ。',
    advice: '与えるだけの畑は、いつか痩せるの。あなたも誰かに耕されなさい。',
  },
  6: { // 庚
    title: '刃', reading: 'かのえ',
    shareFlaw: '正しいことを、言わなくていい場面でも言うでしょう',
    line: 'あなたは、庚(かのえ)。曇りなく研ぎ澄まされた刃よ。',
    desc: '曖昧なものを曖昧なままにしておけない、切れ味鋭い人。白か黒か、正しいか間違いか。その明快さと決断の速さは、迷いだらけの世の中で得がたい強さよ。皆が言いよどむことを、あなたは真っ先に口にできる。ただね、よく切れる刃ほど、振るう場所を選ばなければ人を傷つけるの。あなたの「正しさ」は、いつも誰かの「事情」を切り捨てていないかしら。刃の本当の価値は、何を切るかではなく、何を切らずにおくかで決まるのよ。抜くべき時と、鞘に収めておくべき時。その見極めができた時、あなたは本物になるわ。',
    work: '決断と実行が求められる局面でこそ輝くタイプ。交渉ごとや、膿を出し切るべき場面での判断力は誰にも負けないわ。なあなあで進む組織には強い苛立ちを感じるでしょう。ただ、正論は言い方ひとつで薬にも刃にもなる。切り口の美しさにも、こだわりなさい。',
    love: '駆け引き抜きの直球勝負。思ったことをそのまま口にするから、誠実と取られることもあれば、鋭すぎると距離を置かれることもあるでしょう。好きな相手にこそ、刃を置いて素手で触れなさい。優しい言葉は、あなたが思うより効くのよ。',
    relationships: 'はっきり物を言う分、敵と味方がくっきり分かれるタイプ。でも、それでいいの。八方美人より、よほど信頼される生き方よ。あなたに苦言を呈してほしいと願う人すらいるはず。それだけ、言葉に嘘がないということだから。ただ、味方への感謝は案外伝えていないでしょう。守りたいものの名前は、口に出して言いなさい。',
    advice: '本当に強い刃は、めったに抜かれないものよ。鞘に収めていても、その輝きは曇らないの。',
  },
  7: { // 辛
    title: '宝石', reading: 'かのと',
    shareFlaw: '傷つきやすいのに、傷ついた顔だけは見せないのよ',
    line: 'あなたは、辛(かのと)。幾多の研磨に耐えて生まれた宝石よ。',
    desc: '鋭い美意識と、繊細な感性を併せ持つ人。人が見過ごす小さな綻びに真っ先に気づき、細部まで完璧を求めてしまう。その厳しさは、まず誰より自分自身に向かうでしょう。傷つきやすいのに、傷ついた顔を人に見せたくない。プライドの高さと打たれ弱さが同居しているのが、あなたの複雑なところよ。でもね、宝石が輝くのは、削られた過去があるからなの。あなたが恥じているその傷こそ、光を美しく乱反射させる面になっている。完璧である必要はないわ。他人に向ける採点の、半分の甘さで自分を採点しなさい。',
    work: '細部の精度が問われる仕事や、美的センスを活かせる分野で光るタイプ。雑な仕事が許せない性分は、品質そのものであなたの名を高めるわ。ただ、基準が高すぎて、自分も周りも息切れさせがち。「八割で出す」勇気も、時には必要よ。',
    love: '理想が高く、簡単には妥協しないタイプ。素直になりたいのに、プライドが先に立って可愛げのない一言を選んでしまう夜があるでしょう。でもね、弱さを見せられる相手にだけは、飾らないあなたでいなさい。磨く前の素肌にこそ、本当の価値があるのよ。',
    relationships: '選び抜いた少数と、深く。誰にでも心を開かないから「近寄りがたい」と言われがちだけど、恥じることはないわ。宝石は、路傍に転がっていないものよ。実際に打ち解けた相手は、あなたが誰より情に厚く、義理堅いことを知っているはず。心を開くのに時間がかかるのは欠点ではなく、それだけ本気で人と向き合う証。焦らず、あなたの速度で磨き合える相手を選びなさい。',
    advice: '傷を恥じないことね。その傷が、あなたの輝きの角度を作ったのよ。',
  },
  8: { // 壬
    title: '大海', reading: 'みずのえ',
    shareFlaw: '自由すぎて『掴めない人』と言われてきたでしょう',
    line: 'あなたは、壬(みずのえ)。岸に縛られず地平まで広がる大海よ。',
    desc: 'スケールが大きく、何より自由を愛する人。一つの場所、一つの正解に留まることが性に合わないでしょう。常識の枠を平然と越えていく発想力と行動力は、周りには真似のできない魅力よ。ただね、海は満ちれば引くもの。その気まぐれな潮の満ち引きが、「あの人は掴めない」という不信に変わることもあるはずよ。器の大きさは本物。だからこそ惜しいの、一つの場所に腰を据えてやり抜いた経験の少なさが。流れ続けるだけの水は、何も満たせないわ。一度でいいから、あなたの全部を注ぎ込む港を決めてみなさい。',
    work: '決まりきった毎日より、変化と刺激のある環境で生きるタイプ。複数の物事を同時に回す器用さと、常識外れの発想力が武器よ。ただし、軌道に乗る手前で飽きて手放す癖が最大の敵。始めたことを最後まで見届けた数だけ、あなたの信用は積み上がるの。',
    love: '束縛が何より苦手な自由人。追われると引き、離れられると追いたくなる困った性分でしょう。相手は「本気なの?」と不安なはずよ。自由でいたいなら、その分、言葉の錨を打ちなさい。「大丈夫、離れない」の一言が、あなたの自由を守るのよ。',
    relationships: '誰とでも気さくにやれる社交性の持ち主。人脈は海のように広がるけれど、深入りは巧みに避けているでしょう。特定の誰かに寄りかかることを、無意識に恐れているのよ。でもね、どんな大海にも深いところがあるように、あなたの深部を知る人が一人もいないのは寂しすぎるわ。信頼できる相手には、浅瀬より奥へ招き入れなさい。',
    advice: '広さは十分。次は深さよ。一つの港に、錨を下ろしてごらんなさい。',
  },
  9: { // 癸
    title: '雨露', reading: 'みずのと',
    shareFlaw: '全部見抜いてるのに、黙っているのよ',
    line: 'あなたは、癸(みずのと)。音もなく大地に染み入る雨露よ。',
    desc: '多くを語らず、静かに周りを観察している人。その瞳は、人が隠したつもりの本音や、場の空気のわずかな変化まで見抜いているでしょう。鋭い直感と深い知性。それがあなたの水源よ。ただ、雨露は静かすぎて、そこにあることに誰も気づかないの。あなたの中には、言葉にされないまま眠っている洞察が湖ほど溜まっているはずよ。「察してもらう」のを待つのは、もうやめなさい。あなたが黙っている限り、その知性は無いものと同じに扱われる。静かな水ほど、口を開いた時の一滴が深く響くもの。その一滴を、惜しまないことね。',
    work: '調査・分析・企画の裏側など、深く考える仕事で真価を発揮するタイプ。あなたの出す答えの質は、声の大きい人たちの十歩先を行っているはずよ。ただ、黙っていては誰にも届かない。会議で一度、あなたから口火を切ってごらんなさい。周りの目が変わるわ。',
    love: '本音を見せず、察してもらうのを待ちがちなタイプ。でもね、言わない想いは、無い想いと同じに扱われるのが恋というものよ。百の察しを期待するより、一つの言葉を渡しなさい。あなたの静かな一言は、思うよりずっと深く相手に染みるわ。',
    relationships: '聞き上手で、相手の本音を自然と引き出してしまうタイプ。皆あなたに話を聞いてほしがるのに、あなたの話を聞いてくれる人には出会えていないでしょう。それはあなたが、自分の話をする隙を与えていないからよ。謎めいた人のままでは、誰もあなたを支えられないの。信頼できる相手には、あなたの雨を降らせてみなさい。',
    advice: '黙っていても伝わる、は幻想よ。大事な一滴ほど、声にして落としなさい。',
  },
};

// 干ごとの短い気質フレーズ(年柱・月柱・時柱の解釈に流用)
const STEM_FLAVOR = [
  'まっすぐで独立心の強い',       // 甲
  '柔軟でしなやかな',             // 乙
  '華やかで情熱的な',             // 丙
  '物静かだが内に熱を秘めた',     // 丁
  'どっしりと安定した',           // 戊
  '面倒見のいい世話好きな',       // 己
  '白黒はっきりさせたい芯の強い', // 庚
  '美意識の高い繊細な',           // 辛
  '自由でスケールの大きい',       // 壬
  '直感力に優れた物静かな',       // 癸
];

// 英語表示用(STEM_FLAVORと同じ並び)。"a/an" を含めて持つ
const STEM_FLAVOR_EN = [
  'an upright, fiercely independent',
  'a flexible, supple',
  'a vivid, passionate',
  'a quiet but inwardly burning',
  'a solid, steady',
  'a caring, attentive',
  'a strong-willed, clear-cut',
  'a refined, sensitive',
  'a free, expansive',
  'an intuitive, quiet',
];
// 十二支の英語名(BRANCHESと同じ並び)。大運の読みを英語表示にする時に使う
const BRANCH_EN = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];

function buildBackgroundTextEn(pillars) {
  const flavor = (p) => STEM_FLAVOR_EN[STEMS.indexOf(p.stem)];
  return [
    `The year you were born carries ${flavor(pillars.year)} energy, so that color has likely become part of you through your upbringing and your family.`,
    `Once you're out in the working world, ${flavor(pillars.month)} side of you comes through strongly.`,
    pillars.hour
      ? `And in the inner self you rarely show, the part that deepens with age, ${flavor(pillars.hour)} energy emerges.`
      : 'With your birth time, I can also read your inner self and your later years (add it under the optional fields).',
  ].join(' ');
}

function buildBackgroundText(pillars) {
  if (LANG === 'en') return buildBackgroundTextEn(pillars);
  const yStemIdx = STEMS.indexOf(pillars.year.stem);
  const mStemIdx = STEMS.indexOf(pillars.month.stem);
  const parts = [];
  parts.push(`生まれた年の星回りには、${STEM_FLAVOR[yStemIdx]}気が流れ込んでいるから、育った環境や家族との関わりの中で、その色が自然と身についているはずよ。`);
  parts.push(`社会に出て働く時期のあなたには、${STEM_FLAVOR[mStemIdx]}気質が強く出るでしょうね。`);
  if (pillars.hour) {
    const hStemIdx = STEMS.indexOf(pillars.hour.stem);
    parts.push(`人に見せない内面や、歳を重ねてから強まる部分には、${STEM_FLAVOR[hStemIdx]}気が表れてくるはずよ。`);
  } else {
    parts.push('生まれた時刻がわかると、内面や晩年の傾向まで読めます(時刻と性別は入力欄の「任意」から)。');
  }
  return parts.join('');
}

// 価格帯は「目安」の断定ではなく、品目ごとの価格帯(price)をAmazon検索の価格フィルタ(p_36は円×100)にして表示と一致させる
function priceRangeParam(price) {
  const m = /¥([\d,]+)〜([\d,]+)/.exec(price || '');
  return m ? `&rh=p_36%3A${Number(m[1].replace(/,/g, '')) * 100}-${Number(m[2].replace(/,/g, '')) * 100}` : '';
}
function affiliateUrl(keyword, price) {
  const base = `https://www.amazon.co.jp/s?k=${encodeURIComponent(keyword)}${priceRangeParam(price)}`;
  return AFFILIATE_TAG ? `${base}&tag=${encodeURIComponent(AFFILIATE_TAG)}` : base;
}
const AFFILIATE_TAG = 'tinywonders-22';
// 結果画面の商品枠(2026-11-22〜): 日主ごとの開運アイテムをやめ、全員に同じ1枠を出す。
// 買う理由は「運が上がる」ではなく「わかったことを予定に書き込む道具」(企画/サイトの芯_誰に何を_2026-11-22.md)。
// 効果を約束しない・価格を書かない。「2027」はspinoff-common.jsのSPINOFF_TECHOとHTMLのラベルにもある。2027年9月ごろに翌年へ直す。
const TECHO_ITEM = {
  emoji: '📔', name: '2027年の手帳・暦', keyword: '2027 手帳 一粒万倍日',
  reason: '2027年の縁起のいい日、書いておく場所はあるかしら。一粒万倍日(始めたことが大きく育つとされる日)のような日が載っている手帳を選べば、予定を立てる時に自然と目に入るわ。',
};

// ===== JA/EN切替(2026-08-30着手、2026-08-30完了。10日主全てFable翻訳済み。
// isPendingTranslationの仕組み自体は将来の追加日主/フィールドのために維持) =====
let LANG = 'ja';

// EN版データは day-master-types-en.js に分離し、初回のEN切替時のみ遅延読み込みする
// (No.72対応、日本語のみ利用者には約12KBの英語全文字列を読み込ませないため)。
// letで宣言し、day-master-types-en.js側は同じ識別子への代入のみ行う(constでの再宣言はエラーになる)。
let DAY_MASTER_TYPES_EN = null;
let enDataLoadPromise = null;
function ensureEnDataLoaded() {
  if (DAY_MASTER_TYPES_EN) return Promise.resolve();
  if (enDataLoadPromise) return enDataLoadPromise;
  enDataLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT_BASE + 'day-master-types-en.js';
    s.onload = resolve;
    s.onerror = (e) => {
      // 失敗したPromiseを保持し続けると以後の再試行ができないため、破棄して次回に再読み込みさせる
      enDataLoadPromise = null;
      s.remove();
      reject(e);
    };
    document.head.appendChild(s);
  });
  return enDataLoadPromise;
}

function getDayMasterType(stemIdx) {
  const ja = DAY_MASTER_TYPES[stemIdx];
  if (LANG !== 'en') return { ...ja, isPendingTranslation: false };
  const en = DAY_MASTER_TYPES_EN && DAY_MASTER_TYPES_EN[stemIdx];
  if (en) return { ...ja, ...en, isPendingTranslation: false };
  return { ...ja, isPendingTranslation: true };
}

const UI_TEXT = {
  ja: {
    pageTitle: '黒曜先生の四柱推命 - 生年月日から無料鑑定',
    pageDescription: '生年月日から四柱推命ベースで占う無料診断。占い師「黒曜先生」があなたの本質をズバッと一言で言い切ります。怖がらせる言葉は使いません。',
    eyebrowStart: '四柱推命ベース・無料鑑定',
    startTitle: '生年月日で、黒曜先生があなたを視る',
    startLeadHtml: '占い師「黒曜先生」が、あなたの本質を<span class="accent">一言で言い切ります。</span><br>怖がらせることは言いません。',
    nichishuLink: '📖 占う前に、10タイプの結果例を見る',
    labelBirthdate: '生年月日を入力',
    labelBirthtime: '生まれた時刻(わからなくても、多くの場合は日主は変わりません)',
    labelBirthplace: '生まれた場所(時刻を入れた時だけ使います)',
    birthplacePlaceholder: '選択しない',
    labelGender: '性別(大運の計算に使います)',
    genderOptionNone: '選択しない',
    genderOptionMale: '男性',
    genderOptionFemale: '女性',
    subheadDayun: '🔄 大運(10年ごとの運気の巡り)',
    dayunIntro: (years, months, forward) => `${years}歳${months}ヶ月から、${forward ? '月柱を起点に干支を1つずつ進めながら' : '月柱を起点に干支を1つずつ遡りながら'}、10年ごとに運気の基調が変わっていくわ。`,
    dayunAgeLabel: (age) => `${age}歳〜`,
    dayunHint: '性別を入れると、10年ごとの運気の流れ「大運」も出ます。',
    optionalBadge: '任意',
    startBtn: '占ってもらう ✦',
    startSub: '生年月日から、あなたの核となる気質を鑑定します。生まれた時刻まで入れると、より詳しい鑑定になります',
    privacyNote: '🔒 入力内容は送信・保存されません',
    loadingText: '黒曜先生が、生まれた日を読み解いています…',
    ariaScreenStart: '生年月日入力',
    ariaScreenLoading: '鑑定中',
    ariaScreenResult: '鑑定結果',
    ariaYear: '生まれた年',
    ariaMonth: '生まれた月',
    ariaDay: '生まれた日',
    yearPlaceholder: '年',
    monthPlaceholder: '月',
    dayPlaceholder: '日',
    ariaAd: '広告',
    ariaResultActions: '結果の共有・操作',
    errorRequired: '生年月日を、年・月・日すべて選んでから占ってもらいなさい。',
    errorGeneric: '占いの途中で何かが乱れたようね。もう一度、試してごらんなさい。',
    subheadWork: '💼 仕事・お金の傾向',
    subheadLove: '💞 恋愛の傾向',
    subheadRelationships: '🤝 人間関係の傾向',
    subheadBackground: '🌙 生まれ持った背景',
    pendingTranslationNote: '',
    setsuNames: ['小寒', '立春', '啓蟄', '清明', '立夏', '芒種', '小暑', '立秋', '白露', '寒露', '立冬', '大雪'],
    setsuNote: (name, isRisshun, timeUnknown) => `メインのタイプ(日主)は変わらないわ。「生まれ持った背景」の一部と大運は、${name}の境目にあたるため、前後どちらの月にもなりうるの。${isRisshun ? '立春なので、生まれ年(と大運の順行・逆行)も同じよ。' : ''}${timeUnknown ? '生まれた時刻を入れるとはっきりするわ。' : ''}`,
    adviceLabel: '【黒曜先生からひとこと】',
    eyebrowResult: '鑑定結果',
    dayMasterLabel: (stem, reading) => `生まれた日の干(日主):${stem}(${reading})`,
    resultHeadline: (title, shared) => shared ? `この人は〈${title}〉タイプ` : `あなたは〈${title}〉タイプ`,
    hitokotoLabel: '黒曜先生の見立て:',
    resultWhy: '四柱推命では、生まれた日の干(日主)をその人の芯として読みます。',
    nenunTeaserTitle: (title) => `📅 2027年のあなた:〈${title}〉`,
    luckyLabel: '📔 縁起のいい日が載った2027年の手帳',
    luckySeeMore: (name) => `${name}を見てみる`,
    shareBtn: 'Xでシェア ✦',
    lineBtn: 'LINEでシェア',
    shareNativeBtn: '共有する 📤',
    copyUrlBtn: '結果URLをコピー 🔗',
    copiedLabel: 'コピーしました ✓',
    copyFailedLabel: 'コピーできませんでした',
    restartBtn: 'もう一度占う',
    restartBtnFirstVisit: '自分も占ってもらう ✦',
    luckyRemindText: '📔 2027年の手帳をもう一度見る ↑',
    resultExpandText: '続きを見る(仕事・恋愛・人間関係など) ▼',
    interestLinkText: '🔔 もっと詳しく知りたい方へ(準備中・タップで「興味あり」を伝える/お知らせはXで)',
    interestThanksText: '「興味あり」を受け取りました。ありがとうございます。準備ができたらX(@kokuyou_sensei)でお知らせします🔔',
    followLabel1: '✨ あなたのタイプをもっと読む',
    followLinkMyNichishu: 'あなたの日主のページ',
    followLabel2: '🌙 番外編(2027年・金運・天職・前世・守護霊)',
    followLinkKinun: '金運診断',
    followLinkTenshoku: '天職診断',
    followLinkNenun: '2027年の運勢',
    followLinkZensei: '前世診断',
    followLinkShugorei: '守護霊診断',
    footerPr: '🔖 本ページの「手帳」のリンクにはアフィリエイト(広告)リンクを含みます。リンク経由の購入により、当サイトが紹介料を得る場合があります。Amazonのアソシエイトとして、Desk Animals Labは適格販売により収入を得ています。掲載商品の内容・効果を保証するものではありません。',
    footerDisclaimer: '本診断はエンタメ目的のコンテンツです。占い師「黒曜先生」は架空のキャラクターであり、実在の人物とは関係ありません。四柱推命の考え方をベースにしていますが、生まれ年・生まれ月の区切り(立春などの節入り)は、2004〜2027年は国立天文台が公開している暦要項の時刻、それ以外の年は太陽の位置の天文計算(誤差は十数分程度)で判定しています。夜23時以降に生まれた方は、生まれた日の干支を翌日のものとして扱う昔ながらの考え方を採用していますが、これは流派によって扱いが異なる点にご留意ください。出生地(都道府県)を選ぶと、県庁所在地の経度から時刻を補正しますが、季節による誤差(均時差、最大±16分程度)は計算に含めていない簡易補正です。1948〜1951年の夏時間(サマータイム)の期間に生まれた方は、入力した時刻から1時間戻して計算します。鑑定の文章はAIを使って作成し、運営者が確認しています。挿絵はAI画像生成、英語版はAIによる翻訳です。科学的な診断や実際の鑑定に代わるものではありません。',
    transparencyTitle: '🔮 この鑑定が、他の占いと違うところ',
    transparencyBody: '多くの占いは、生年月日から一つの運勢だけを告げるものよ。でも私は、あなたの本質・仕事・恋愛・人間関係・アドバイスの5つを、それぞれ別々に見立てているの。四柱推命でいう「日主(にっしゅ)」——生まれた日の十干を軸にして、あなたという木がどんな形をしているかを読み解いているのよ。',
    transparencyNote: '占いは当てるためのものじゃなく、自分を見つめ直すきっかけにしてほしいの。生まれ年と生まれ月の区切り(節入り)は、2004〜2027年は国立天文台が公開している暦要項の時刻、それ以外の年は太陽の位置の天文計算(誤差は十数分程度)で判定しているわ。あなたの生年月日はどこにも残さない——それだけは約束する。',
    footerPrivacy: '生年月日は端末の中だけで計算し、送信・保存しません。アクセス解析にGoogleアナリティクス(Cookie)を使い、鑑定結果のタイプやボタンの操作などを送信しています。',
    footerPrivacyLink: '詳しくはプライバシーポリシー',
    optionalSummary: '生まれた時刻・場所・性別も入れる(任意・より詳しく)',
    footerNichishuLink: '10タイプの結果例を見る',
    footerOperator: '運営: Desk Animals Lab / お問い合わせ:',
    // シェア文(2026-11-12): 1行目にタイプ名、辛口の一言、干合の相手、最後に問いかけ(URLはこの後ろに付く)。人から送られた結果を見ている時は主語を変える
    shareText: (r) => `${r.shared ? `【${r.stem}(${r.title})】タイプの鑑定を見た。` : `私は【${r.stem}(${r.title})】タイプだった。`}\n黒曜先生いわく「${r.flaw}」\n干合で引き合うのは【${r.pStem}(${r.pTitle})】の人だって。\n#黒曜診断 #四柱推命 ※エンタメ目的の診断です\nあなたは何タイプ?→`,
    shareTextLine: (r) => `${r.shared ? `【${r.stem}(${r.title})】タイプの鑑定を見た。` : `私は【${r.stem}(${r.title})】タイプだった。`}黒曜先生いわく「${r.flaw}」。あなたは何タイプ?\n※エンタメ目的の診断です`,
    kangoLabel: '相性メモ: 干合(かんごう)で引き合うのは ',
    kangoSuffix: ' の人',
    dailyFortuneLabel: '🔮 今日の運勢',
    dailyFortuneLine: (stem, reading, line) => `${stem}(${reading})の日。${line}`,
    dailyStreakText: (n) => `🔥 ${n}日連続でチェック中!`,
  },
  en: {
    pageTitle: "Free BaZi Day Master Reading — Kokuyou-sensei's Four Pillars",
    pageDescription: 'Find your BaZi Day Master and Four Pillars of Destiny for free from your birth date — no signup. Fortune-teller Kokuyou-sensei sums up your true nature in one blunt line.',
    eyebrowStart: 'BaZi-Based Free Reading',
    startTitle: 'Kokuyou-sensei Reads Your Birth Date',
    startLeadHtml: 'Fortune-teller Kokuyou-sensei sums up your true nature <span class="accent">in one line.</span>',
    nichishuLink: '📖 Browse the 10 Day-Master Types First (Japanese)',
    labelBirthdate: 'Enter Your Birth Date',
    labelBirthtime: 'Birth Time (if known)',
    labelBirthplace: 'Birthplace (if known)',
    birthplacePlaceholder: 'Not selected',
    labelGender: 'Sex (if known — used for the Da Yun cycle)',
    genderOptionNone: 'Not selected',
    genderOptionMale: 'Male',
    genderOptionFemale: 'Female',
    subheadDayun: '🔄 Da Yun (10-Year Luck Cycles)',
    dayunIntro: (years, months, forward) => `Starting at age ${years} years ${months} months, your fortune's underlying tone shifts every 10 years, ${forward ? 'moving forward through the stem-branch cycle from your month pillar' : 'moving backward through the stem-branch cycle from your month pillar'}.`,
    dayunAgeLabel: (age) => `Age ${age}+`,
    dayunHint: "Add your sex (assigned at birth) too, and you'll also see your \"Da Yun\" — the 10-year luck cycles. Add it and get your reading again if you're curious.",
    optionalBadge: 'Optional',
    startBtn: 'Get Your Reading ✦',
    startSub: "We'll read your core nature from your birth date. Add your birth time for an even deeper reading.",
    privacyNote: '🔒 Nothing you enter is sent or stored',
    loadingText: 'Kokuyou-sensei is reading the day you were born…',
    ariaScreenStart: 'Enter your birth date',
    ariaScreenLoading: 'Reading in progress',
    ariaScreenResult: 'Your reading',
    ariaYear: 'Birth year',
    ariaMonth: 'Birth month',
    ariaDay: 'Birth day',
    yearPlaceholder: 'Year',
    monthPlaceholder: 'Month',
    dayPlaceholder: 'Day',
    ariaAd: 'Advertisement',
    ariaResultActions: 'Share and result actions',
    errorRequired: 'Choose a year, month, and day before asking for your reading.',
    errorGeneric: 'Something went wrong mid-reading. Give it another try.',
    subheadWork: '💼 Career & Money',
    subheadLove: '💞 Love',
    subheadRelationships: '🤝 Relationships',
    subheadBackground: '🌙 What Shaped You',
    pendingTranslationNote: '🌐 English write-up for this type is coming soon — shown in Japanese for now.',
    setsuNames: ['Minor Cold', 'Start of Spring', 'Awakening of Insects', 'Clear and Bright', 'Start of Summer', 'Grain in Ear', 'Minor Heat', 'Start of Autumn', 'White Dew', 'Cold Dew', 'Start of Winter', 'Major Snow'],
    setsuNote: (name, isRisshun, timeUnknown) => `Your main type (Day Master) doesn't change. Part of "What Shaped You" and your Da Yun cycles fall right on the ${name} boundary, so they could belong to either the earlier or the later month.${isRisshun ? ' Because this is the Start of Spring, the same goes for your birth year (and whether your Da Yun runs forward or backward).' : ''}${timeUnknown ? ' Add your birth time and it becomes clear.' : ''}`,
    adviceLabel: '【A word from Kokuyou-sensei】',
    eyebrowResult: 'RESULT',
    dayMasterLabel: (stem, reading) => `Day Master (the stem of your birth day): ${stem} (${reading})`,
    resultHeadline: null,
    hitokotoLabel: '',
    resultWhy: 'In Four Pillars, the stem of the day you were born (your Day Master) is read as your core self.',
    nenunTeaserTitle: null,
    luckyLabel: "🔮 Kokuyou-sensei's Lucky Pick",
    luckySeeMore: (name) => `Shop ${name}`,
    shareBtn: 'Share on X ✦',
    lineBtn: 'Share on LINE',
    shareNativeBtn: 'Share 📤',
    copyUrlBtn: 'Copy Result URL 🔗',
    copiedLabel: 'Copied ✓',
    copyFailedLabel: 'Copy failed',
    restartBtn: 'Try Again',
    restartBtnFirstVisit: 'Get Your Own Reading ✦',
    luckyRemindText: '🎁 See the Lucky Pick Again ↑',
    resultExpandText: 'See more (career, love, relationships...) ▼',
    interestLinkText: '🔔 Want an even deeper reading? (Coming soon — tap to say you are interested / updates on X)',
    interestThanksText: "Got it — thanks for letting us know you're interested! Updates will be posted on X (@kokuyou_sensei, in Japanese) 🔔",
    followLabel1: '✨ Read more about your type',
    followLinkMyNichishu: 'Your Day-Master page (Japanese)',
    followLabel2: "🌙 Side readings (Japanese)",
    followLinkKinun: 'Money Luck Reading (Japanese)',
    followLinkTenshoku: 'Career Calling Reading (Japanese)',
    followLinkNenun: '2027 Fortune Reading (Japanese)',
    followLinkZensei: 'Past Life Reading (Japanese)',
    followLinkShugorei: 'Guardian Spirit Reading (Japanese)',
    footerPr: '🔖 The "Lucky Item" links on this page include affiliate links. Purchases made through them may earn this site a referral fee. As an Amazon Associate, Desk Animals Lab earns from qualifying purchases. We do not guarantee any luck-bringing effect from the items listed.',
    footerDisclaimer: "This reading is for entertainment purposes only. Fortune-teller \"Kokuyou-sensei\" is a fictional character, unrelated to any real person. It's based on BaZi (Four Pillars of Destiny) principles, and the year and month boundaries (the solar terms, such as the start of spring) are set as follows — 2004–2027: solar-term times published by the National Astronomical Observatory of Japan (NAOJ); other years: astronomical calculation of the sun's position (error up to ~15 min). Births after 11pm follow the traditional convention of using the next day's stem/branch, though this varies by school of thought. If you select a birthplace (prefecture), we adjust the time using that prefectural capital's longitude, but this is a simplified correction that does not account for the seasonal equation of time (up to about ±16 minutes). If you were born during Japan's daylight saving time (1948–1951), we subtract one hour from the time you enter. The reading text is written with AI and checked by the operator; the illustrations are AI-generated, and the English version is an AI translation. It is not a substitute for a scientific assessment or a professional reading.",
    transparencyTitle: "🔮 What makes this reading different",
    transparencyBody: 'Most fortune-telling sites give you a single, generic reading. This one breaks it into five separate readings — your core nature, career, love, relationships, and advice — each read independently. It\'s built around your "Day Master" in BaZi (Four Pillars of Destiny): the heavenly stem of the day you were born, which shapes what kind of tree you are.',
    transparencyNote: "This isn't meant to predict your future — it's meant to give you something to reflect on. Your year and month boundaries (solar terms) use, for 2004–2027, the solar-term times published by NAOJ (National Astronomical Observatory of Japan), and for other years an astronomical calculation of the sun's position (error up to ~15 min). And your birth date is never stored anywhere, full stop.",
    footerPrivacy: "Your birth date is calculated only on your device and is never sent or stored. We use Google Analytics (cookies), which receives your result type and button clicks, among other usage data.",
    footerPrivacyLink: 'Privacy Policy (Japanese)',
    optionalSummary: 'Add birth time, place & sex (optional, for a deeper reading)',
    footerNichishuLink: 'Browse the 10 Day-Master Types (Japanese)',
    footerOperator: 'Operated by Desk Animals Lab / Contact:',
    shareText: (r) => `Kokuyou-sensei just read my fortune.\n${r.line}\nGet your own reading →\n(For entertainment purposes only)\n#KokuyoFortuneReading #BaZi`,
    shareTextLine: (r) => `Kokuyou-sensei just read my fortune. ${r.line}\nGet your own reading →\n(For entertainment purposes only)`,
    dailyFortuneLabel: "🔮 Today's Fortune",
    dailyFortuneLine: (stem, reading, line) => `Today is a ${stem} (${reading}) day. ${line}`,
    dailyStreakText: (n) => `🔥 ${n}-day streak!`,
  },
};

// preload+media="print"で読み込んだGoogle Fontsを実際に適用する(初期描画をブロックしないための構成)。
// インラインonload属性はCSP(script-src 'self')でブロックされるため、外部JS側で切り替える。
(function applyPreloadedFont() {
  const fontLink = $('font-link');
  if (fontLink) fontLink.media = 'all';
})();

// ===== 画面制御 =====
let lastResult = null;
// 結果URL(?r=)経由でこのページを開いた(=誰かの結果を見ている)かどうか。restartボタンの文言分岐に使う。
let isSharedView = false;
// 有料鑑定への興味シグナル計測(No.86)。クリック後はお礼文言に差し替えて再クリックを無効化する。
let interestPaidClicked = false;

// ===== 出生地(真太陽時補正、2026-09-12追加) =====
// 日本標準時(JST)は東経135度(明石市)の子午線を基準にしているため、実際の太陽が
// 南中する時刻(真太陽時)は出生地の経度によって最大±50分ほどずれる。時柱(2時間ごとの
// 干支)の境目付近に生まれた人はこの補正で時柱そのものが変わり得るため、任意入力として
// 都道府県(=県庁所在地の経度で近似)を追加した。均時差(季節による最大±16分の変動)は
// 計算せず経度差のみの簡易補正とする(エンタメ精度、footerDisclaimerで明示)。
// 経度は県庁所在地のおおよその値(小数点2桁、資料により多少前後する)。
const PREFECTURES = [
  { ja: '北海道', en: 'Hokkaido', lon: 141.35 },
  { ja: '青森県', en: 'Aomori', lon: 140.74 },
  { ja: '岩手県', en: 'Iwate', lon: 141.15 },
  { ja: '宮城県', en: 'Miyagi', lon: 140.87 },
  { ja: '秋田県', en: 'Akita', lon: 140.10 },
  { ja: '山形県', en: 'Yamagata', lon: 140.36 },
  { ja: '福島県', en: 'Fukushima', lon: 140.47 },
  { ja: '茨城県', en: 'Ibaraki', lon: 140.45 },
  { ja: '栃木県', en: 'Tochigi', lon: 139.88 },
  { ja: '群馬県', en: 'Gunma', lon: 139.06 },
  { ja: '埼玉県', en: 'Saitama', lon: 139.65 },
  { ja: '千葉県', en: 'Chiba', lon: 140.12 },
  { ja: '東京都', en: 'Tokyo', lon: 139.69 },
  { ja: '神奈川県', en: 'Kanagawa', lon: 139.64 },
  { ja: '新潟県', en: 'Niigata', lon: 139.02 },
  { ja: '富山県', en: 'Toyama', lon: 137.21 },
  { ja: '石川県', en: 'Ishikawa', lon: 136.66 },
  { ja: '福井県', en: 'Fukui', lon: 136.22 },
  { ja: '山梨県', en: 'Yamanashi', lon: 138.57 },
  { ja: '長野県', en: 'Nagano', lon: 138.18 },
  { ja: '岐阜県', en: 'Gifu', lon: 136.76 },
  { ja: '静岡県', en: 'Shizuoka', lon: 138.38 },
  { ja: '愛知県', en: 'Aichi', lon: 136.91 },
  { ja: '三重県', en: 'Mie', lon: 136.51 },
  { ja: '滋賀県', en: 'Shiga', lon: 135.87 },
  { ja: '京都府', en: 'Kyoto', lon: 135.76 },
  { ja: '大阪府', en: 'Osaka', lon: 135.52 },
  { ja: '兵庫県', en: 'Hyogo', lon: 135.18 },
  { ja: '奈良県', en: 'Nara', lon: 135.83 },
  { ja: '和歌山県', en: 'Wakayama', lon: 135.17 },
  { ja: '鳥取県', en: 'Tottori', lon: 134.24 },
  { ja: '島根県', en: 'Shimane', lon: 133.05 },
  { ja: '岡山県', en: 'Okayama', lon: 133.93 },
  { ja: '広島県', en: 'Hiroshima', lon: 132.46 },
  { ja: '山口県', en: 'Yamaguchi', lon: 131.47 },
  { ja: '徳島県', en: 'Tokushima', lon: 134.56 },
  { ja: '香川県', en: 'Kagawa', lon: 134.04 },
  { ja: '愛媛県', en: 'Ehime', lon: 132.77 },
  { ja: '高知県', en: 'Kochi', lon: 133.53 },
  { ja: '福岡県', en: 'Fukuoka', lon: 130.42 },
  { ja: '佐賀県', en: 'Saga', lon: 130.30 },
  { ja: '長崎県', en: 'Nagasaki', lon: 129.87 },
  { ja: '熊本県', en: 'Kumamoto', lon: 130.74 },
  { ja: '大分県', en: 'Oita', lon: 131.61 },
  { ja: '宮崎県', en: 'Miyazaki', lon: 131.42 },
  { ja: '鹿児島県', en: 'Kagoshima', lon: 130.56 },
  { ja: '沖縄県', en: 'Okinawa', lon: 127.68 },
];

function populateBirthplaceSelect() {
  const sel = $('birthplace');
  if (!sel) return;
  const placeholder = document.createElement('option');
  placeholder.value = '';
  sel.appendChild(placeholder);
  PREFECTURES.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = String(p.lon);
    sel.appendChild(opt);
  });
  renderBirthplaceOptionLabels();
}

// 言語切替のたびに都道府県名だけ差し替える(value=経度は変えない、選択状態を保つため)
function renderBirthplaceOptionLabels() {
  const sel = $('birthplace');
  if (!sel) return;
  const t = UI_TEXT[LANG];
  sel.options[0].textContent = t.birthplacePlaceholder;
  PREFECTURES.forEach((p, i) => {
    sel.options[i + 1].textContent = LANG === 'en' ? p.en : p.ja;
  });
}

// 経度差から真太陽時への補正分数(均時差は含まない簡易補正)。東経135度を基準に、
// 4分/度で加減する(東ほど進み、西ほど遅れる)。
function solarTimeCorrectionMinutes(longitude) {
  return Math.round((longitude - 135) * 4);
}

// 出生地補正込みで、日主・時柱計算に使う実効的な年月日・時・分を求める。
// 補正の結果、日付が前後にずれる場合(未明生まれ+西日本など)は年月日も繰り上げ/繰り下げる。
// 1948〜1951年の日本の夏時間(サマータイム)。母子手帳などの時刻は1時間進んでいるので、
// 計算の前に1時間戻して日本標準時にする(5〜9月の各期間。境目の日の細かい時刻までは見ない簡易補正)。
const JAPAN_DST_PERIODS = [
  [1948, 5, 2, 9, 11], [1949, 4, 3, 9, 10], [1950, 5, 7, 9, 9], [1951, 5, 6, 9, 8],
];
function isJapanDST(y, m, d) {
  const p = JAPAN_DST_PERIODS.find(r => r[0] === y);
  if (!p) return false;
  const v = m * 100 + d;
  return v >= p[1] * 100 + p[2] && v <= p[3] * 100 + p[4];
}
function applyJapanDST(y, m, d, hour, minute) {
  if (hour === null || !isJapanDST(y, m, d)) return { y, m, d, hour, minute };
  const dt = new Date(Date.UTC(y, m - 1, d, hour, minute) - 3600000);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), hour: dt.getUTCHours(), minute: dt.getUTCMinutes() };
}

function applyBirthplaceCorrection(y, m, d, hour, minute, longitude) {
  if (longitude === null || longitude === undefined || isNaN(longitude)) {
    return { y, m, d, hour, minute };
  }
  const correction = solarTimeCorrectionMinutes(longitude);
  let totalMinutes = hour * 60 + minute + correction;
  let dayOffset = 0;
  while (totalMinutes < 0) { totalMinutes += 1440; dayOffset -= 1; }
  while (totalMinutes >= 1440) { totalMinutes -= 1440; dayOffset += 1; }
  const correctedHour = Math.floor(totalMinutes / 60);
  const correctedMinute = totalMinutes % 60;
  if (dayOffset === 0) {
    return { y, m, d, hour: correctedHour, minute: correctedMinute };
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + dayOffset);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), hour: correctedHour, minute: correctedMinute };
}

// 生年月日入力(年/月/日の3セレクト)。ネイティブtype="date"のドラムロールスクロール負担を避けるための構成。
function populateBirthdateSelects() {
  const yearSel = $('birth-year');
  const monthSel = $('birth-month');
  const daySel = $('birth-day');
  const currentYear = new Date().getFullYear();
  for (let y = currentYear; y >= 1920; y--) {
    const opt = document.createElement('option');
    opt.value = String(y);
    opt.textContent = String(y);
    yearSel.appendChild(opt);
  }
  for (let m = 1; m <= 12; m++) {
    const opt = document.createElement('option');
    opt.value = String(m);
    opt.textContent = String(m);
    monthSel.appendChild(opt);
  }
  refreshDayOptions();
  yearSel.addEventListener('change', refreshDayOptions);
  monthSel.addEventListener('change', refreshDayOptions);
}

function daysInMonth(year, month) {
  if (!year || !month) return 31;
  return new Date(Number(year), Number(month), 0).getDate();
}

function refreshDayOptions() {
  const yearSel = $('birth-year');
  const monthSel = $('birth-month');
  const daySel = $('birth-day');
  const prevValue = daySel.value;
  const max = daysInMonth(yearSel.value, monthSel.value);
  daySel.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = UI_TEXT[LANG].dayPlaceholder;
  daySel.appendChild(placeholder);
  for (let d = 1; d <= max; d++) {
    const opt = document.createElement('option');
    opt.value = String(d);
    opt.textContent = String(d);
    daySel.appendChild(opt);
  }
  if (prevValue && Number(prevValue) <= max) daySel.value = prevValue;
}
populateBirthdateSelects();
populateBirthplaceSelect();

function showScreen(id) {
  // ?r=で開いた時に<head>で付けた結果画面固定のクラスは、画面を切り替えた時点で外す(外さないと「もう一度占う」で入力画面に戻れない)
  if (id !== 'screen-result') document.documentElement.classList.remove('deep-link-result');
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  $(id).classList.add('active');
}

function showBirthdateError(message) {
  const t = UI_TEXT[LANG];
  const errorEl = $('birthdate-error');
  errorEl.textContent = message || t.errorRequired;
  errorEl.style.display = 'block';
  ['birth-year', 'birth-month', 'birth-day'].forEach(id => {
    const el = $(id);
    el.classList.add('invalid');
    el.setAttribute('aria-invalid', 'true');
  });
}

function clearBirthdateError() {
  const errorEl = $('birthdate-error');
  errorEl.style.display = 'none';
  ['birth-year', 'birth-month', 'birth-day'].forEach(id => {
    const el = $(id);
    el.classList.remove('invalid');
    el.removeAttribute('aria-invalid');
  });
}

function focusResultHeading() {
  const heading = $('result-line');
  heading.setAttribute('tabindex', '-1');
  heading.focus();
}

function startDivination() {
  const y = $('birth-year').value;
  const m = $('birth-month').value;
  const d = $('birth-day').value;
  if (!y || !m || !d) {
    showBirthdateError();
    return;
  }
  clearBirthdateError();
  if (typeof gtag === 'function') gtag('event', 'quiz_start', { quiz_name: 'kokuyo' });
  const timeInput = $('birthtime');
  let hour = null;
  let minute = 0;
  if (timeInput.value) {
    const parts = timeInput.value.split(':');
    hour = Number(parts[0]);
    minute = Number(parts[1]) || 0;
  }
  const birthplaceSel = $('birthplace');
  const longitude = (hour !== null && birthplaceSel && birthplaceSel.value) ? Number(birthplaceSel.value) : null;
  const genderSel = $('birth-gender');
  const gender = (genderSel && genderSel.value) ? genderSel.value : null;
  showScreen('screen-loading');
  setTimeout(() => {
    try {
      const std = applyJapanDST(Number(y), Number(m), Number(d), hour, minute);
      let by = std.y, bm = std.m, bd = std.d, bh = std.hour, bMin = std.minute;
      // 年柱・月柱・大運の節入り判定は補正前のJSTで行う(節入りは絶対時刻のため)
      const jst = { y: by, m: bm, d: bd, hour: bh, minute: bMin };
      if (hour !== null && longitude !== null) {
        const corrected = applyBirthplaceCorrection(by, bm, bd, bh, bMin, longitude);
        by = corrected.y; bm = corrected.m; bd = corrected.d; bh = corrected.hour; bMin = corrected.minute;
      }
      renderResult(by, bm, bd, bh, bMin, gender, jst);
      if (typeof gtag === 'function') gtag('event', 'quiz_complete', { quiz_name: 'kokuyo' });
    } catch (e) {
      console.error('鑑定の生成に失敗しました', e);
      showScreen('screen-start');
      showBirthdateError(UI_TEXT[LANG].errorGeneric);
    }
  }, 700);
}

// y/m/d/hour/minuteは出生地補正後(日柱・時柱用)、jstは補正前のJST(年柱・月柱・大運用)
function renderResult(y, m, d, hour, minute, gender, jst) {
  const src = jst || { y, m, d, hour, minute };
  const pillars = computeFourPillars(y, m, d, hour, src);
  let dayYun = null;
  if (gender) {
    // 大運の起運計算には出生時刻の精度があった方が良いが必須ではないため、
    // 時刻未入力の場合は正午(12:00 JST)を暫定値として使う(日付レベルの精度は保たれる)
    const known = src.hour !== null && src.hour !== undefined;
    dayYun = computeDaYun(pillars, src.y, src.m, src.d, known ? src.hour : 12, known ? (src.minute || 0) : 0, gender);
  }
  applyResult(pillars, dayYun);
}

// 生年月日そのものではなく、干支インデックスだけをURLに載せて結果を再現するための符号化
// (birthdateをそのままURLに残さないためのプライバシー配慮)。末尾1文字は現在の表示言語(j/e)。
function buildResultCode(pillars) {
  const y = STEMS.indexOf(pillars.year.stem);
  const m = STEMS.indexOf(pillars.month.stem);
  const h = pillars.hour ? STEMS.indexOf(pillars.hour.stem) : 'x';
  const langChar = LANG === 'en' ? 'e' : 'j';
  return `${pillars.day.stemIdx}${y}${m}${h}${langChar}`;
}

function decodeResultCode(code) {
  if (!/^[0-9][0-9][0-9]([0-9]|x)[je]?$/.test(code)) return null;
  const dayIdx = Number(code[0]);
  const yearIdx = Number(code[1]);
  const monthIdx = Number(code[2]);
  const hourPart = code[3];
  const langChar = code[4];
  // 正規表現で単一桁の数字であることは保証済みだが、STEMS配列(10要素)との整合性も明示的に確認しておく
  // (将来STEMSの要素数を変更した際にundefined参照で画面が壊れることを防ぐ安全弁)
  if (dayIdx > 9 || yearIdx > 9 || monthIdx > 9) return null;
  return {
    day: { stem: STEMS[dayIdx], branch: '', stemIdx: dayIdx },
    year: { stem: STEMS[yearIdx], branch: '' },
    month: { stem: STEMS[monthIdx], branch: '' },
    hour: hourPart === 'x' ? null : { stem: STEMS[Number(hourPart)], branch: '' },
    lang: langChar === 'e' ? 'en' : (langChar === 'j' ? 'ja' : null),
  };
}

function resultUrl() {
  if (!lastResult) return location.href;
  return location.origin + location.pathname + '?r=' + buildResultCode(lastResult.pillars);
}

// STEMS(甲乙丙丁戊己庚辛壬癸)と同じ並び順の日主スラッグ。nichishu/{slug}.htmlのファイル名と一致。
const STEM_SLUG = ['kinoe', 'kinoto', 'hinoe', 'hinoto', 'tsuchinoe', 'tsuchinoto', 'kanoe', 'kanoto', 'mizunoe', 'mizunoto'];

// 2026-09-11: X/LINEシェア時のリンクプレビュー(OGP)対策。`?r=`の動的URLはクローラーが
// JSを実行しないため常に汎用OGPのまま。nichishu/{slug}.htmlは日主タイプ別の専用OGP画像を
// 既に持つため、SNS共有リンクにはこちらを使う(JAのみ、nichishu配下にEN版が無いためEN時は
// 従来のresultUrl()を維持)。コピーURL・ネイティブ共有は従来通り完全な結果コードURLのまま。
function shareOgUrl() {
  if (!lastResult || LANG === 'en') return resultUrl();
  const path = location.pathname;
  const dir = path.endsWith('/') ? path : path.slice(0, path.lastIndexOf('/') + 1);
  return location.origin + dir + 'nichishu/' + STEM_SLUG[lastResult.pillars.day.stemIdx] + '.html';
}

// ===== 今日の運勢(2026-09-12、[[project_diagnostic_web_tool]]流入拡大策より) =====
// 生年月日を入力する前のスタート画面でも「今日の日主」を軽く見せることで、
// 診断せずに帰る訪問者にもその場で価値を渡し、翌日以降の再訪を誘発する狙い。
// 実装は既存のcomputeFourPillars()をそのまま今日の日付に適用するだけで、
// 新規の占いロジックを増やさずに済む(本鑑定とは別に書き下ろした短い一言のみ新規)。
const DAILY_FORTUNE_JA = [
  '地に足をつけて、じっくり構える日。焦らず一歩ずつ進みなさい。',
  'しなやかに、人に合わせて動くと吉。無理に逆らわなくて大丈夫よ。',
  '今日はあなたが場の中心。堂々と、明るく振る舞いなさい。',
  '静かな時間を大切に。一人でじっくり考えると答えが見えるわ。',
  'どっしり構えて動かないのが吉。周りに振り回されないことね。',
  '誰かのために動くと運が巡る日。与えることを恐れないで。',
  '白黒はっきりさせるのに向いた日。迷わず決断しなさい。',
  '細部にこだわると光る日。丁寧な仕上げを心がけて。',
  '自由に動きたくなる日。予定を詰めすぎず余白を残しなさい。',
  '静かに観察すると発見がある日。焦って動かなくて大丈夫よ。',
];
const DAILY_FORTUNE_EN = [
  'Stand firm today — steady progress beats rushing.',
  "Bend with the moment; flexibility works in your favor.",
  "You're the center of attention today — shine boldly.",
  'Quiet reflection brings clarity. Give yourself some solo time.',
  "Stay grounded and unmoved — don't let others rush you.",
  'Give generously today; helping others brings your luck around.',
  "A good day for clear decisions — don't hesitate.",
  'Attention to detail pays off. Polish the small things.',
  'Restlessness kicks in — leave room in your schedule.',
  'Quiet observation reveals something today. No need to rush.',
];
const STEM_EN = ['Kinoe', 'Kinoto', 'Hinoe', 'Hinoto', 'Tsuchinoe', 'Tsuchinoto', 'Kanoe', 'Kanoto', 'Mizunoe', 'Mizunoto'];
const STEM_READING_EN = ['kinoe', 'kinoto', 'hinoe', 'hinoto', 'tsuchinoe', 'tsuchinoto', 'kanoe', 'kanoto', 'mizunoe', 'mizunoto'];

function computeTodayStemIdx() {
  const now = new Date();
  const pillars = computeFourPillars(now.getFullYear(), now.getMonth() + 1, now.getDate(), null);
  return pillars.day.stemIdx;
}

// 連続訪問日数をlocalStorageで記録(プライベートモード等で使えない環境でも診断自体は続行)。
const DAILY_STREAK_KEY = 'kokuyoDailyStreak';
function localDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function updateDailyStreak() {
  try {
    const today = new Date();
    const todayStr = localDateStr(today);
    const raw = localStorage.getItem(DAILY_STREAK_KEY);
    const data = raw ? JSON.parse(raw) : { lastDate: null, streak: 0 };
    if (data.lastDate === todayStr) return data.streak;
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const newStreak = data.lastDate === localDateStr(yesterday) ? data.streak + 1 : 1;
    localStorage.setItem(DAILY_STREAK_KEY, JSON.stringify({ lastDate: todayStr, streak: newStreak }));
    return newStreak;
  } catch (e) {
    return 0;
  }
}
function renderDailyFortune() {
  const t = UI_TEXT[LANG];
  const idx = computeTodayStemIdx();
  const stemEl = document.getElementById('daily-fortune-text');
  if (!stemEl) return;
  if (LANG === 'en') {
    stemEl.textContent = t.dailyFortuneLine(STEM_EN[idx], STEM_READING_EN[idx], DAILY_FORTUNE_EN[idx]);
  } else {
    stemEl.textContent = t.dailyFortuneLine(STEMS[idx], STEM_READING[idx], DAILY_FORTUNE_JA[idx]);
  }
  document.getElementById('daily-fortune-label').textContent = t.dailyFortuneLabel;
  const streak = updateDailyStreak();
  const streakEl = document.getElementById('daily-streak-text');
  if (streak > 1) {
    streakEl.textContent = t.dailyStreakText(streak);
    streakEl.style.display = '';
  } else {
    streakEl.style.display = 'none';
  }
}

// 結果画面の「2027年のあなた」(2026-12-13〜)。番外編の2027年の運勢と同じ日主で、手帳に書く月まで出す。
// 自分の結果なら日支も分かるので ?dm=<干><支> で本人の結果として開き、共有URL(日支なし)ならタイプ別ページへ。
function renderNenunTeaser(pillars, t) {
  const box = $('nenun-teaser');
  if (!box) return;
  const nenun = (typeof NENUN_DATA !== 'undefined') ? NENUN_DATA.find(n => n.stem === pillars.day.stem) : null;
  if (LANG !== 'ja' || !nenun || !t.nenunTeaserTitle) { box.hidden = true; return; }
  $('nenun-teaser-title').textContent = t.nenunTeaserTitle(nenun.title);
  $('nenun-teaser-text').textContent = nenun.months;
  const link = $('nenun-teaser-link');
  const base = link.dataset.base || '';
  const branchIdx = BRANCHES.indexOf(pillars.day.branch);
  link.setAttribute('href', branchIdx >= 0
    ? `${base}nenun.html?dm=${pillars.day.stemIdx}${String(branchIdx).padStart(2, '0')}`
    : `${base}nenun/${STEM_SLUG[pillars.day.stemIdx]}.html`);
  box.hidden = false;
}

function applyResult(pillars, dayYun) {
  const t = UI_TEXT[LANG];
  const type = getDayMasterType(pillars.day.stemIdx);
  lastResult = { pillars, type, dayYun: dayYun || null };
  // 結果画面の「あなたの日主のページ」(2026-10-31、独自サイト化でMBTI・恋愛64導線から差し替え)
  const myNichishuLink = $('follow-link-mynichishu');
  if (myNichishuLink) myNichishuLink.setAttribute('href', (myNichishuLink.dataset.base || 'nichishu/') + STEM_SLUG[pillars.day.stemIdx] + '.html');

  $('result-daymaster-label').textContent = t.dayMasterLabel(pillars.day.stem, (LANG === 'en' ? STEM_READING_EN : STEM_READING)[pillars.day.stemIdx]);
  $('result-line').textContent = t.resultHeadline ? t.resultHeadline(type.title, isSharedView) : type.line;
  const hitokotoEl = $('result-hitokoto');
  hitokotoEl.textContent = LANG === 'ja' ? `${t.hitokotoLabel}「${type.shareFlaw}」` : '';
  hitokotoEl.hidden = LANG !== 'ja';
  $('result-why').textContent = t.resultWhy;
  renderNenunTeaser(pillars, t);
  // 相性メモ(日本語版だけ。要素はJSで作るので英語版のDOMには影響しない)。相手の日主ページへのリンク付き
  let kangoEl = $('result-kango');
  if (LANG === 'ja') {
    if (!kangoEl) {
      kangoEl = document.createElement('p');
      kangoEl.id = 'result-kango';
      kangoEl.className = 'result-kango';
      $('result-details').insertAdjacentElement('afterbegin', kangoEl);
    }
    const p = kangoPartnerIdx(pillars.day.stemIdx);
    const a = document.createElement('a');
    a.href = (myNichishuLink && myNichishuLink.dataset.base || 'nichishu/') + STEM_SLUG[p] + '.html';
    a.textContent = STEMS[p] + '(' + DAY_MASTER_TYPES[p].title + ')';
    kangoEl.replaceChildren(t.kangoLabel, a, t.kangoSuffix);
    kangoEl.hidden = false;
  } else if (kangoEl) {
    kangoEl.hidden = true;
  }
  $('result-desc').textContent = type.desc;
  $('result-work').textContent = type.work;
  $('result-love').textContent = type.love;
  $('result-relationships').textContent = type.relationships;
  $('result-background').textContent = buildBackgroundText(pillars);
  $('result-advice').textContent = t.adviceLabel + type.advice;

  const pendingNoteEl = $('result-pending-note');
  if (type.isPendingTranslation) {
    pendingNoteEl.textContent = t.pendingTranslationNote;
    pendingNoteEl.style.display = 'block';
  } else {
    pendingNoteEl.style.display = 'none';
  }

  // 節入りの日(時刻不明)・節入りの直前直後の生まれは、月柱(立春なら年柱も)が前後どちらもありうる
  // 古いHTMLがキャッシュに残っていて要素が無い場合でも結果画面を止めない
  const setsuNoteEl = $('result-setsu-note');
  if (!setsuNoteEl) {
    // 何もしない
  } else if (pillars.nearSetsu) {
    setsuNoteEl.textContent = t.setsuNote(t.setsuNames[pillars.nearSetsu.k], pillars.nearSetsu.k === 1, pillars.nearSetsu.timeUnknown);
    setsuNoteEl.style.display = 'block';
  } else {
    setsuNoteEl.style.display = 'none';
  }

  const luckyLink = $('lucky-link');
  luckyLink.href = affiliateUrl(TECHO_ITEM.keyword, '');
  luckyLink.removeAttribute('tabindex');
  $('lucky-emoji').textContent = TECHO_ITEM.emoji;
  // 英語表示ではlucky-link自体を非表示にする(applyLangUI)ので、文言は日本語だけ
  $('lucky-name').textContent = t.luckySeeMore(TECHO_ITEM.name);
  $('lucky-reason').textContent = TECHO_ITEM.reason;
  const luckyPriceEl = $('lucky-price');
  if (luckyPriceEl) luckyPriceEl.textContent = '';
  $('btn-restart').textContent = isSharedView ? t.restartBtnFirstVisit : t.restartBtn;

  renderDaYunSection(lastResult.dayYun);

  // 新しい結果を表示するたびに「続きを見る」の開示状態をリセットする(前回開いたままにしない)
  $('result-details').classList.remove('expanded');
  $('result-expand-btn').classList.remove('expanded');

  // 結果表示後は非表示の入力欄に生年月日・時刻を残さない(共有端末での閲覧リスク軽減)
  $('birth-year').value = '';
  $('birth-month').value = '';
  $('birth-day').value = '';
  refreshDayOptions();
  $('birthtime').value = '';
  $('birthplace').value = '';
  $('birth-gender').value = '';

  showScreen('screen-result');
  focusResultHeading();
  observeLuckyView();
}

// 商品枠(手帳)の表示計測(affiliate_clickと同じresult_type形式)。結果を描画するたびに
// 付け直し、#lucky-linkが画面に半分以上入った時点で1回だけsection_viewを送る。
let luckyViewObserver = null;
function observeLuckyView() {
  if (luckyViewObserver) { luckyViewObserver.disconnect(); luckyViewObserver = null; }
  const link = $('lucky-link');
  if (!link || !lastResult || typeof IntersectionObserver === 'undefined') return;
  const params = {
    quiz_name: 'kokuyo', placement: 'result_card', item_name: TECHO_ITEM.name, mode: isSharedView ? 'gift' : 'self',
    result_type: `stem_${lastResult.pillars.day.stemIdx}`,
  };
  luckyViewObserver = new IntersectionObserver((entries, obs) => {
    if (!entries.some((en) => en.isIntersecting && en.intersectionRatio >= 0.5)) return;
    obs.disconnect();
    if (luckyViewObserver === obs) luckyViewObserver = null;
    if (typeof gtag === 'function') gtag('event', 'section_view', params);
  }, { threshold: 0.5 });
  luckyViewObserver.observe(link);
}

function renderDaYunSection(dayYun) {
  const t = UI_TEXT[LANG];
  const section = $('dayun-section');
  const hint = $('dayun-hint');
  if (!dayYun) {
    section.style.display = 'none';
    hint.style.display = 'block';
    hint.textContent = t.dayunHint;
    return;
  }
  hint.style.display = 'none';
  section.style.display = 'block';
  $('dayun-intro').textContent = t.dayunIntro(dayYun.startYears, dayYun.startMonths, dayYun.forward);
  const listEl = $('dayun-list');
  listEl.innerHTML = '';
  dayYun.periods.forEach((p) => {
    const stemIdx = STEMS.indexOf(p.stem);
    const branchIdx = BRANCHES.indexOf(p.branch);
    const card = document.createElement('div');
    card.className = 'dayun-card';
    const ageEl = document.createElement('span');
    ageEl.className = 'dayun-age';
    ageEl.textContent = t.dayunAgeLabel(p.startAge);
    const ganzhiEl = document.createElement('span');
    ganzhiEl.className = 'dayun-ganzhi';
    ganzhiEl.textContent = (LANG === 'en') ? `${p.stem}${p.branch}` : `${p.stem}${p.branch}`;
    const readingEl = document.createElement('span');
    readingEl.className = 'dayun-reading';
    readingEl.textContent = LANG === 'en' ? `${STEM_EN[stemIdx]} · ${BRANCH_EN[branchIdx]}` : `${STEM_READING[stemIdx]}・${BRANCH_READING[branchIdx]}`;
    card.appendChild(ageEl);
    card.appendChild(ganzhiEl);
    card.appendChild(readingEl);
    listEl.appendChild(card);
  });
}

function restart() {
  $('birth-year').value = '';
  $('birth-month').value = '';
  $('birth-day').value = '';
  refreshDayOptions();
  $('birthtime').value = '';
  $('birthplace').value = '';
  $('birth-gender').value = '';
  clearBirthdateError();
  isSharedView = false;
  // 言語切替時に前回の結果画面へ戻されないよう、結果を破棄する
  lastResult = null;
  $('btn-restart').textContent = UI_TEXT[LANG].restartBtn;
  showScreen('screen-start');
}

// シェア手段別の効果測定(gtag未読み込み時は何もしない、計測失敗が機能を止めないよう安全に呼ぶ)
// 干合(甲己・乙庚・丙辛・丁壬・戊癸)の相手。シェア文と結果画面の相性メモで使う(2026-11-12)
function kangoPartnerIdx(stemIdx) { return (stemIdx + 5) % 10; }

function shareInfo() {
  const idx = lastResult.pillars.day.stemIdx;
  const p = kangoPartnerIdx(idx);
  return { line: lastResult.type.line, shared: isSharedView, stem: STEMS[idx], title: DAY_MASTER_TYPES[idx].title, flaw: DAY_MASTER_TYPES[idx].shareFlaw, pStem: STEMS[p], pTitle: DAY_MASTER_TYPES[p].title };
}

function trackShareEvent(method) {
  if (typeof gtag === 'function') gtag('event', 'share', { method });
}

// 有料鑑定への興味シグナル計測(No.86)。決済実装前の低コストな実需検証、個人情報は一切収集しない。
function trackInterestPaidReading(e) {
  e.preventDefault();
  if (interestPaidClicked) return;
  interestPaidClicked = true;
  if (typeof gtag === 'function') gtag('event', 'interest_paid_reading');
  $('interest-paid-link').textContent = UI_TEXT[LANG].interestThanksText;
  $('interest-paid-link').removeAttribute('href');
  $('interest-paid-link').style.cursor = 'default';
}

function shareResult() {
  if (!lastResult) return;
  const t = UI_TEXT[LANG];
  const text = t.shareText(shareInfo());
  const url = 'https://x.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(shareOgUrl());
  window.open(url, '_blank', 'noopener');
  trackShareEvent('x');
}

function shareResultLine() {
  if (!lastResult) return;
  const t = UI_TEXT[LANG];
  const text = t.shareTextLine(shareInfo());
  const url = 'https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(shareOgUrl()) + '&text=' + encodeURIComponent(text);
  window.open(url, '_blank', 'noopener');
  trackShareEvent('line');
}

// Web Share API(モバイルOSの共有シート経由)。未対応環境ではbtn-share-nativeボタン自体を表示しない。
function shareResultNative() {
  if (!lastResult || !navigator.share) return;
  const t = UI_TEXT[LANG];
  navigator.share({
    title: t.pageTitle,
    text: t.shareTextLine(shareInfo()),
    url: resultUrl(),
  }).then(() => trackShareEvent('native')).catch(() => {});
}

function copyResultUrl() {
  if (!lastResult) return;
  const t = UI_TEXT[LANG];
  const btn = $('btn-copy-url');
  // 表示中に連打されても、差し替え前の文言を取り違えない
  const restoreAfter = (label) => {
    if (!btn._flashTimer) btn._origLabel = btn.textContent;
    clearTimeout(btn._flashTimer);
    btn.textContent = label;
    btn._flashTimer = setTimeout(() => { btn.textContent = btn._origLabel; btn._flashTimer = null; }, 2000);
  };
  if (!navigator.clipboard) {
    restoreAfter(t.copyFailedLabel);
    return;
  }
  navigator.clipboard.writeText(resultUrl())
    .then(() => { trackShareEvent('copy_url'); restoreAfter(t.copiedLabel); })
    .catch(() => restoreAfter(t.copyFailedLabel));
}

// ===== JA/EN切替UI =====
// 専用X(@kokuyou_sensei)への入口(2026-11-12、日本語版だけ)。結果画面のシェアボタンの下とフッターに1行ずつ。
// 要素はJSで作るので英語版のDOMには影響しない
const X_FOLLOW_URL = 'https://x.com/kokuyou_sensei';
function applyXFollow() {
  const spots = [
    ['x-follow-result', document.querySelector('#screen-result .result-actions'), 'lucky-remind'],
    ['x-follow-footer', $('footer-operator') && $('footer-operator').parentElement, ''],
  ];
  spots.forEach(([id, anchor, cls]) => {
    let el = $(id);
    if (LANG !== 'ja' || !anchor) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('p');
    el.id = id;
    if (cls) el.className = cls;
    const a = document.createElement('a');
    a.className = 'footer-link';
    a.href = X_FOLLOW_URL;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = '縁起のいい日を前の晩にお知らせ → 黒曜先生のX @kokuyou_sensei';
    el.append(id === 'x-follow-result' ? '🌙 ' : '', a);
    anchor.insertAdjacentElement('afterend', el);
  });
}

function applyLangUI() {
  const t = UI_TEXT[LANG];
  document.title = t.pageTitle;
  const metaDescEl = document.querySelector('meta[name="description"]');
  if (metaDescEl) metaDescEl.setAttribute('content', t.pageDescription);
  $('start-eyebrow').textContent = t.eyebrowStart;
  $('start-title').textContent = t.startTitle;
  // startLeadHtmlはUI_TEXT内のハードコード文字列のみ(外部入力やURLパラメータ由来の値は絶対に代入しないこと)
  $('start-lead').innerHTML = t.startLeadHtml;
  renderDailyFortune();
  $('nichishu-link').textContent = t.nichishuLink;
  $('label-birthdate').textContent = t.labelBirthdate;
  $('label-birthtime').textContent = t.labelBirthtime;
  $('label-birthplace').textContent = t.labelBirthplace;
  renderBirthplaceOptionLabels();
  $('label-gender').textContent = t.labelGender;
  $('gender-option-none').textContent = t.genderOptionNone;
  $('gender-option-male').textContent = t.genderOptionMale;
  $('gender-option-female').textContent = t.genderOptionFemale;
  $('subhead-dayun').textContent = t.subheadDayun;
  $('optional-badge').textContent = t.optionalBadge;
  $('btn-start').textContent = t.startBtn;
  $('start-sub').textContent = t.startSub;
  $('loading-text').textContent = t.loadingText;
  $('subhead-work').textContent = t.subheadWork;
  $('subhead-love').textContent = t.subheadLove;
  $('subhead-relationships').textContent = t.subheadRelationships;
  $('subhead-background').textContent = t.subheadBackground;
  $('lucky-label').childNodes[0].nodeValue = t.luckyLabel;
  $('btn-share').textContent = t.shareBtn;
  $('btn-share-line').textContent = t.lineBtn;
  const shareNativeBtn = $('btn-share-native');
  if (shareNativeBtn) shareNativeBtn.textContent = t.shareNativeBtn;
  $('btn-copy-url').textContent = t.copyUrlBtn;
  $('btn-restart').textContent = isSharedView ? t.restartBtnFirstVisit : t.restartBtn;
  $('lucky-remind-link').textContent = t.luckyRemindText;
  $('result-expand-btn').textContent = t.resultExpandText;
  $('interest-paid-link').textContent = interestPaidClicked ? t.interestThanksText : t.interestLinkText;
  $('privacy-note').textContent = t.privacyNote;
  $('screen-start').setAttribute('aria-label', t.ariaScreenStart);
  $('screen-loading').setAttribute('aria-label', t.ariaScreenLoading);
  $('screen-result').setAttribute('aria-label', t.ariaScreenResult);
  $('birth-year').setAttribute('aria-label', t.ariaYear);
  $('birth-month').setAttribute('aria-label', t.ariaMonth);
  $('birth-day').setAttribute('aria-label', t.ariaDay);
  $('birth-year').options[0].textContent = t.yearPlaceholder;
  $('birth-month').options[0].textContent = t.monthPlaceholder;
  refreshDayOptions();
  document.querySelector('#screen-result .result-actions').setAttribute('aria-label', t.ariaResultActions);
  $('footer-operator').textContent = t.footerOperator;
  applyXFollow();
  $('follow-label-1').textContent = t.followLabel1;
  $('follow-link-mynichishu').textContent = t.followLinkMyNichishu;
  $('follow-label-2').textContent = t.followLabel2;
  $('follow-link-kinun').textContent = t.followLinkKinun;
  $('follow-link-tenshoku').textContent = t.followLinkTenshoku;
  $('follow-link-nenun').textContent = t.followLinkNenun;
  $('follow-link-zensei').textContent = t.followLinkZensei;
  $('start-spinoff-label').textContent = t.followLabel2;
  $('start-spinoff-kinun').textContent = t.followLinkKinun;
  $('start-spinoff-tenshoku').textContent = t.followLinkTenshoku;
  $('start-spinoff-nenun').textContent = t.followLinkNenun;
  $('start-spinoff-zensei').textContent = t.followLinkZensei;
  $('start-spinoff-shugorei').textContent = t.followLinkShugorei;
  $('follow-link-shugorei').textContent = t.followLinkShugorei;
  $('footer-pr').textContent = t.footerPr;
  $('footer-disclaimer').textContent = t.footerDisclaimer;
  $('transparency-title').textContent = t.transparencyTitle;
  $('transparency-body').textContent = t.transparencyBody;
  $('transparency-note').textContent = t.transparencyNote;
  $('footer-privacy').textContent = t.footerPrivacy;
  $('footer-privacy-link').textContent = t.footerPrivacyLink;
  $('optional-summary').textContent = t.optionalSummary;
  $('footer-nichishu-link').textContent = t.footerNichishuLink;
  // 日主当てクイズ(友達版)は日本語専用のため、英語表示では招待ボタンを出さない
  // 日主当てクイズは日本語のみ。英語表示では日本語ラベルの招待グループごと隠す
  $('btn-invite-guess').parentElement.hidden = LANG === 'en';
  // 英語表示では手帳の枠(amazon.co.jp・日本のタグ)とアフィリエイト表記を出さない
  // (MBTI診断と同じ方針。米国タグ未取得のまま英語でAmazon Associateを名乗らないため、2026-10-13)
  $('lucky-link').hidden = LANG === 'en';
  $('lucky-remind-link').parentNode.hidden = LANG === 'en';
  $('result-eyebrow').textContent = t.eyebrowResult;
  $('footer-pr').hidden = LANG === 'en';
  document.documentElement.lang = LANG;
  // 結果画面が表示中に切り替えた場合、鑑定結果(言語依存のテキスト)を再計算してから再描画する
  if (lastResult) {
    applyResult(lastResult.pillars, lastResult.dayYun);
  }
}
function setLang(lang) {
  LANG = lang;
  $('btn-lang-ja').classList.toggle('active', lang === 'ja');
  $('btn-lang-en').classList.toggle('active', lang === 'en');
  $('btn-lang-ja').setAttribute('aria-pressed', String(lang === 'ja'));
  $('btn-lang-en').setAttribute('aria-pressed', String(lang === 'en'));
  applyLangUI();
  // EN未読み込みなら裏で取得し、完了後(かつ依然EN表示中)なら結果を翻訳込みで再描画する
  if (lang === 'en' && !DAY_MASTER_TYPES_EN) {
    ensureEnDataLoaded().then(() => {
      if (LANG === 'en') applyLangUI();
    }).catch(() => {});
  }
}
$('btn-lang-ja').addEventListener('click', () => setLang('ja'));
$('btn-lang-en').addEventListener('click', () => setLang('en'));

// 英語圏SEO用ランディングページ(en/index.html)から読み込まれた場合、初期表示言語を
// 英語に強制する(2026-09-05追加)。?r=結果URLの言語復元は後続のloadFromResultCode()が
// 優先して上書きする。
// 日本語メインサイトではFORCE_LANGが存在せず、以前はここでsetLang()が一度も呼ばれて
// いなかった。setLang()の内部でしか実行されないapplyLangUI()も未実行のままとなり、
// UI_TEXT.jaの内容(フッター免責文言等)が反映されずindex.html側の静的な初期文言が
// 表示され続ける不具合があった(MBTI診断で2026-09-08発見・修正、本サイトにも同型の
// バグを確認し横展開)。FORCE_LANG未設定時も明示的にsetLang('ja')を実行するよう修正。
setLang(typeof FORCE_LANG !== 'undefined' && FORCE_LANG === 'en' ? 'en' : 'ja');

$('btn-start').addEventListener('click', startDivination);
$('btn-restart').addEventListener('click', restart);
$('btn-share').addEventListener('click', shareResult);
$('btn-share-line').addEventListener('click', shareResultLine);
$('btn-copy-url').addEventListener('click', copyResultUrl);
$('interest-paid-link').addEventListener('click', trackInterestPaidReading);
// Web Share API非対応環境(主にデスクトップ)ではボタン自体を出さない
if (navigator.share) {
  const shareNativeBtn = $('btn-share-native');
  if (shareNativeBtn) {
    shareNativeBtn.style.display = '';
    shareNativeBtn.addEventListener('click', shareResultNative);
  }
}

// 結果URL(?r=符号)で直接開かれた場合は、その場で同じ結果を再現して表示する
// (符号の末尾1文字に埋め込まれた表示言語も復元する。旧形式の符号(言語なし)は従来通りja扱い)
(function loadFromResultCode() {
  const code = new URLSearchParams(location.search).get('r');
  if (!code) return;
  const pillars = decodeResultCode(code);
  if (!pillars) {
    // 不正な結果コード。<head>のインラインスクリプトが誤って先読み表示していた場合に備え、
    // 通常のスタート画面に戻す(CSSの`html.deep-link-result`によるresult強制表示を解除)。
    document.documentElement.classList.remove('deep-link-result');
    showBirthdateError('結果を読み込めませんでした。もう一度、生年月日から占ってごらんなさい。');
    return;
  }
  isSharedView = true;
  if (pillars.lang) {
    LANG = pillars.lang;
    $('btn-lang-ja').classList.toggle('active', LANG === 'ja');
    $('btn-lang-en').classList.toggle('active', LANG === 'en');
    $('btn-lang-ja').setAttribute('aria-pressed', String(LANG === 'ja'));
    $('btn-lang-en').setAttribute('aria-pressed', String(LANG === 'en'));
    applyLangUI();
  }
  applyResult(pillars);
  if (LANG === 'en' && !DAY_MASTER_TYPES_EN) {
    ensureEnDataLoaded().then(() => {
      if (LANG === 'en') applyLangUI();
    }).catch(() => {});
  }
})();

// ===== 日主当てクイズ(友達版、2026-09-12追加) =====
// MBTI診断のType Guesserと同系統のバイラル機能。日主は五行(木火土金水)×陰陽の
// 組み合わせなので、MBTIの4軸クイズとは違い「元素を当てる1問+陰陽を当てる1問」の
// 2問だけで済む(STEMSの並び順が元素ペアそのものなので、elementIdx*2+polarityIdxで
// そのままstemIndexになる)。JA固定(EN未対応、必要になったら追って翻訳する)。
let guessAnswers = { element: null, polarity: null };
let guessTargetStemIdx = null;

function inviteGuessUrl() {
  if (!lastResult) return location.href;
  return location.origin + location.pathname + '?guess=' + lastResult.pillars.day.stemIdx;
}
function copyInviteGuessUrl() {
  if (!lastResult) return;
  const btn = $('btn-invite-guess');
  // 表示中に連打されても、差し替え前の文言を取り違えない
  const restoreAfter = (label) => {
    if (!btn._flashTimer) btn._origLabel = btn.textContent;
    clearTimeout(btn._flashTimer);
    btn.textContent = label;
    btn._flashTimer = setTimeout(() => { btn.textContent = btn._origLabel; btn._flashTimer = null; }, 2000);
  };
  if (!navigator.clipboard) {
    restoreAfter('コピーできませんでした');
    return;
  }
  navigator.clipboard.writeText(inviteGuessUrl()).then(() => {
    if (typeof gtag === 'function') gtag('event', 'guess_invite_copy');
    restoreAfter('コピーしました ✓');
  }).catch(() => restoreAfter('コピーできませんでした'));
}

function updateGuessSubmitState() {
  $('btn-guess-submit').disabled = !(guessAnswers.element !== null && guessAnswers.polarity !== null);
}

document.querySelectorAll('.guess-option-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const group = btn.dataset.group;
    document.querySelectorAll(`.guess-option-btn[data-group="${group}"]`).forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected');
    guessAnswers[group] = Number(btn.dataset.value);
    updateGuessSubmitState();
  });
});

function renderGuessReveal(guessedStemIdx) {
  const titleEl = $('guess-reveal-title');
  const body = $('guess-reveal-body');
  if (guessTargetStemIdx === null) {
    titleEl.textContent = '';
    body.innerHTML = '<p class="lead">このリンクは予想クイズ用ではないみたいね。診断結果の画面から「友達に日主を当ててもらう」を使って、送り直してもらいなさい。</p>';
    return;
  }
  const guessedType = getDayMasterType(guessedStemIdx);
  const actualType = getDayMasterType(guessTargetStemIdx);
  const isCorrect = guessedStemIdx === guessTargetStemIdx;
  titleEl.textContent = isCorrect ? '大正解! 🎉' : '惜しい!';
  body.innerHTML = isCorrect
    ? `<p class="lead">よく見てるじゃない。その人の日主は、ちゃんと言い当てた通り「${actualType.title}(${actualType.reading})」よ。</p>`
    : `<p class="lead">あなたの予想は「${guessedType.title}(${guessedType.reading})」だったけれど、本当は「${actualType.title}(${actualType.reading})」だったの。人は見かけ通りとは限らないものよ。</p>`;
}

function finishGuessQuiz() {
  const guessedStemIdx = guessAnswers.element * 2 + guessAnswers.polarity;
  const isCorrect = guessTargetStemIdx !== null && guessedStemIdx === guessTargetStemIdx;
  if (typeof gtag === 'function') gtag('event', 'guess_quiz_complete', { guessed: guessedStemIdx, target: guessTargetStemIdx, correct: isCorrect });
  renderGuessReveal(guessedStemIdx);
  showScreen('screen-guess-reveal');
}

$('btn-invite-guess').addEventListener('click', copyInviteGuessUrl);
$('btn-guess-submit').addEventListener('click', finishGuessQuiz);
$('btn-guess-take-quiz').addEventListener('click', () => showScreen('screen-start'));

// ヘッダーの「番外編」(./#bangaihen)は、結果画面などスタート以外の画面では行き先が非表示のため空振りしていた(2026-10-31)。
// スタート画面に戻してから番外編の欄へスクロールする(結果は保持しない=「もう一度占う」と同じ)。
function goToBangaihen() {
  if (location.hash !== '#bangaihen') return;
  if (!$('screen-start').classList.contains('active') || document.documentElement.classList.contains('deep-link-result')) restart();
  const el = $('bangaihen');
  if (el) el.scrollIntoView();
}
window.addEventListener('hashchange', goToBangaihen);
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href$="#bangaihen"]');
  if (!a || a.pathname !== location.pathname || a.search !== location.search) return;
  if (location.hash === '#bangaihen') { e.preventDefault(); goToBangaihen(); }
});
goToBangaihen();

// 招待リンク(?guess=<0-9>)から着地した場合、当てクイズ画面をその場で表示する
(function loadFromGuessLink() {
  const target = new URLSearchParams(location.search).get('guess');
  // 1桁の数字のみ受け付ける(Number()だと空文字・" 1"・"1e0"等も通ってしまうため)
  if (target === null || !/^[0-9]$/.test(target)) return;
  const n = Number(target);
  guessTargetStemIdx = n;
  if (typeof gtag === 'function') gtag('event', 'guess_quiz_start');
  showScreen('screen-guess');
})();

// ===== アクセス解析 =====
// GA4読み込みは analytics.js に一本化(index.htmlでscript.jsより先に読み込む)。

// 商品枠(アフィリエイト)リンクのクリックはこれまで明示計測がなく、GA4拡張計測の
// 自動outboundクリック検知任せだった(MBTI診断は.lucky-itemに明示trackEvent('affiliate_click')
// 済みだが黒曜診断は未実装だったため揃える、2026-09-26追加)。
document.addEventListener('click', (e) => {
  if (e.target.closest('.lucky-item')) {
    if (typeof gtag === 'function') {
      gtag('event', 'affiliate_click', {
        quiz_name: 'kokuyo', placement: 'result_card', mode: isSharedView ? 'gift' : 'self',
        result_type: lastResult ? `stem_${lastResult.pillars.day.stemIdx}` : '',
        item_name: TECHO_ITEM.name,
      });
    }
    return;
  }
});

// ===== 結果画面のプログレッシブディスクロージャー(「ちょい見せ」設計、2026-09-26追加) =====
// 結果画面は最初はタイプ名+短い説明+シェアボタンのみを見せ、仕事/恋愛/人間関係/背景・
// 商品枠は「続きを見る」クリックで初めて開示する(診断コンテンツのUXベストプラクティス、
// reference_diagnostic_ux_design_patterns_2026参照)。早い段階でシェアの動機を作りつつ、
// 「続きが気になる」状態を維持する狙い。
$('result-expand-btn').addEventListener('click', () => {
  $('result-details').classList.add('expanded');
  $('result-expand-btn').classList.add('expanded');
  const kango = $('result-kango');
  const first = (kango && !kango.hidden) ? kango : $('subhead-work');
  if (first) { first.setAttribute('tabindex', '-1'); first.focus(); }
  if (typeof gtag === 'function') gtag('event', 'result_expand_click');
});
