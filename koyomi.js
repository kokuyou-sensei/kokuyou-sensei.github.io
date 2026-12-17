// 暦の計算(干支・節入り・四柱)の共通ファイル(2026-10-31、script.jsから切り出し)。
// script.js(本体の鑑定)・spinoff-common.js(番外編5本)・天中殺のページが共通で読み込む。
// 読み込み順: koyomi.js → script.js / spinoff-common.js(このファイルはDOMに触らない)。

// ===== 干支計算エンジン =====
// 検証済み基準日: 2007-01-01 = 乙未日(60干支インデックス31)
// 出典: 儒略日ベースの日干支計算式 (JDN+49) mod 60 の実例より逆算
const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const STEM_READING = ['きのえ', 'きのと', 'ひのえ', 'ひのと', 'つちのえ', 'つちのと', 'かのえ', 'かのと', 'みずのえ', 'みずのと'];
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const STEM_ELEMENT = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
const STEM_YINYANG = ['陽', '陰', '陽', '陰', '陽', '陰', '陽', '陰', '陽', '陰'];
const BRANCH_READING = ['ね', 'うし', 'とら', 'う', 'たつ', 'み', 'うま', 'ひつじ', 'さる', 'とり', 'いぬ', 'い'];

// 60干支(六十干支)の通し番号を、単独のstemIdx(0-9)・branchIdx(0-11)から逆算する。
// 大運の計算で月柱を起点に60干支を1つずつ進める/戻すために必要(中国式剰余定理の簡易版、
// 60=lcm(10,12)なのでstemIdxを起点に10ずつ足しながらbranchIdxと一致するものを探せば必ず1つに定まる)。
function combinedGanzhiIndex(stemIdx, branchIdx) {
  for (let k = 0; k < 6; k++) {
    const i = stemIdx + 10 * k;
    if (i % 12 === branchIdx) return i;
  }
  return 0; // 理論上到達しない(有効な干支の組み合わせなら必ず見つかる)
}

// ===== 大運(10年ごとの運気サイクル)計算用の太陽黄経エンジン(2026-09-12追加) =====
// 節気(立春・啓蟄等の「節」12個)の正確な瞬間を求めるには、太陽の黄経が特定の角度
// (315度=立春, 345度=啓蟄, 15度=清明...30度おき)を通過する日時を計算する必要がある。
// Jean Meeus「Astronomical Algorithms」の低精度太陽黄経式(誤差0.01度程度、四柱推命の
// 大運計算には十分な精度)を実装。国立天文台の暦要項(2023〜2025年の立春時刻)と照合し、
// 誤差1〜9分程度(実用上問題ない精度)であることを検証済み。
// (2026-10-31追記: 2004〜2027年の288節を暦要項と比べると最大約13分。表(NAOJ_SETSU)にある年は暦要項の時刻を使う)
function normalizeDeg(x) { return ((x % 360) + 360) % 360; }
function degToRad(x) { return x * Math.PI / 180; }

// グレゴリオ暦(JST基準の年月日時分)からユリウス日を求める(標準的な天文計算式)
function gregorianToJD(y, m, d, hourJST, minuteJST) {
  let yy = y, mm = m;
  if (mm <= 2) { yy -= 1; mm += 12; }
  const A = Math.floor(yy / 100);
  const B = 2 - A + Math.floor(A / 4);
  const hourUT = hourJST - 9; // JST→UT(ΔTの影響は0.001度未満で無視できる)
  const dayFrac = d + (hourUT + minuteJST / 60) / 24;
  return Math.floor(365.25 * (yy + 4716)) + Math.floor(30.6001 * (mm + 1)) + dayFrac + B - 1524.5;
}

// Meeusの低精度太陽視黄経(度)。ユリウス日を受け取り、J2000.0からのユリウス世紀数Tで多項式展開する
function solarApparentLongitude(jd) {
  const T = (jd - 2451545.0) / 36525;
  const L0 = normalizeDeg(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
  const M = normalizeDeg(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
  const Mrad = degToRad(M);
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mrad)
    + (0.019993 - 0.000101 * T) * Math.sin(2 * Mrad)
    + 0.000289 * Math.sin(3 * Mrad);
  const trueLon = L0 + C;
  const Omega = 125.04 - 1934.136 * T;
  const apparentLon = trueLon - 0.00569 - 0.00478 * Math.sin(degToRad(Omega));
  return normalizeDeg(apparentLon);
}

// 太陽黄経が目標角度(targetDeg)に達するユリウス日を、近似日時(approxJD)から反復計算で求める。
// 太陽黄経はほぼ一定速度(約0.9856度/日)で増加するため、数回の反復で分単位まで収束する。
function findSolarTermJD(targetDeg, approxJD) {
  let jd = approxJD;
  for (let i = 0; i < 8; i++) {
    const lon = solarApparentLongitude(jd);
    let diff = targetDeg - lon;
    diff = ((diff + 180) % 360 + 360) % 360 - 180;
    jd += diff / 0.9856;
  }
  return jd;
}

function dayGanzhiIndex(y, m, d) {
  const ref = Date.UTC(2007, 0, 1); // 2007-01-01 = index 31 (乙未)
  const target = Date.UTC(y, m - 1, d);
  const diff = Math.round((target - ref) / 86400000);
  return (((31 + diff) % 60) + 60) % 60;
}

// 23時以降(遅子時)は日柱の計算上、翌日の干支を用いる(四柱推命の伝統的な取り扱い、諸説あり)
function dayGanzhiIndexForHour(y, m, d, hour) {
  if (hour !== null && hour >= 23) {
    const next = new Date(Date.UTC(y, m - 1, d));
    next.setUTCDate(next.getUTCDate() + 1);
    return dayGanzhiIndex(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
  }
  return dayGanzhiIndex(y, m, d);
}

// 五鼠遁: 日干グループ(0:甲己 1:乙庚 2:丙辛 3:丁壬 4:戊癸)ごとの子時の干インデックス
const RAT_START_STEM = [0, 2, 4, 6, 8]; // 甲丙戊庚壬

function hourGanzhi(dayStemIdx, hour) {
  const group = dayStemIdx % 5;
  // 子時=23:00-00:59を0とし、以後2時間ごとに丑,寅...と進む
  const branchPos = Math.floor((hour + 1) / 2) % 12;
  const stemIdx = (RAT_START_STEM[group] + branchPos) % 10;
  return { stem: STEMS[stemIdx], branch: BRANCHES[branchPos] };
}

// ===== 年柱・月柱: 節入り(太陽黄経)で判定(2026-10-31、近似日付から切り替え) =====
// 以前は立春=2/4・各節=固定の月日・0時切り替えの近似で、約1.3%(1925〜2030年の総当たりで
// 1,035/77,432)の年柱・月柱が誤っていた(例: 1984-02-04は甲子年としていたが、1984年の立春は
// 2/5 0:19 JSTなので正しくは癸亥年)。
// 年の境目=太陽黄経315度(立春)、月の境目=315度から30度ごと(節)。判定に使う時刻は
// 出生地補正(地方時)をかける前のJST(節入りは絶対時刻のため)。
// 表(NAOJ_SETSU)にある年は国立天文台 暦要項の時刻(中央標準時)を使い、表にない年は
// Meeusの太陽黄経(findSolarTermJD、誤差は十数分以内)で求める。

// 12節の太陽黄経と、Meeusの反復計算の初期値に使うおおよその月日(小寒から暦順)
const SETSU_DEG = [285, 315, 345, 15, 45, 75, 105, 135, 165, 195, 225, 255];
const SETSU_APPROX_MD = [[1, 6], [2, 4], [3, 6], [4, 5], [5, 6], [6, 6], [7, 7], [8, 8], [9, 8], [10, 8], [11, 7], [12, 7]];
// 節の順番(小寒=0〜大雪=11)→月支の並び(寅=0始まり)。小寒は丑月(11)、立春は寅月(0)
const SETSU_MONTH_POS = [11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// 国立天文台 暦要項「二十四節気および雑節」の12節(小寒・立春・啓蟄・清明・立夏・芒種・
// 小暑・立秋・白露・寒露・立冬・大雪)。各要素は "MMDDhhmm"(中央標準時=JST)
// 出典: https://eco.mtk.nao.ac.jp/koyomi/yoko/2024/rekiyou242.html 等(年ごとのrekiyouYY2.html。
// 2001〜2003年のページは公開されていない)。
// 【追加手順】新しい年の暦要項(https://eco.mtk.nao.ac.jp/koyomi/yoko/YYYY/rekiyouYY2.html)から、
// 12節の日時を小寒→大雪の順に "MMDDhhmm" で並べた1行を下に追加する(番外編5本・天中殺のページも
// この表を使うので、追加はここ1か所だけでよい)。
// 読み込み時に12個そろっているか・Meeusとの差が30分以内かを確かめ、外れた年はMeeusに切り替える。
const NAOJ_SETSU = {
  2004: '01060919 02042056 03051456 04041943 05051302 06051714 07070331 08071320 09071613 10080749 11071059 12070349',
  2005: '01051503 02040243 03052045 04050134 05051853 06052302 07070917 08071903 09072157 10081333 11071642 12070933',
  2006: '01052047 02040827 03060229 04050715 05060031 06060437 07071451 08080041 09080339 10081921 11072235 12071527',
  2007: '01060240 02041418 03060818 04051305 05060620 06061027 07072042 08080631 09080929 10090112 11080424 12072114',
  2008: '01060825 02042000 03051359 04041846 05051203 06051612 07070227 08071216 09071514 10080657 11071011 12070302',
  2009: '01051414 02040150 03051948 04050034 05051751 06052159 07070813 08071801 09072058 10081240 11071556 12070852',
  2010: '01052009 02040748 03060146 04050630 05052344 06060349 07071402 08072349 09080245 10081826 11072142 12071438',
  2011: '01060155 02041333 03060730 04051212 05060523 06060927 07071942 08080533 09080834 10090019 11080335 12072029',
  2012: '01060744 02041922 03051321 04041806 05051120 06051526 07070141 08071131 09071429 10080612 11070926 12070219',
  2013: '01051334 02040113 03051915 04050002 05051718 06052123 07070735 08071720 09072016 10081158 11071514 12070809',
  2014: '01051924 02040703 03060102 04050547 05052259 06060303 07071315 08072302 09080201 10081748 11072107 12071404',
  2015: '01060121 02041258 03060656 04051139 05060453 06060858 07071912 08080501 09080800 10082343 11080259 12071953',
  2016: '01060708 02041846 03051244 04041728 05051042 06051449 07070103 08071053 09071351 10080533 11070848 12070141',
  2017: '01051256 02040034 03051833 04042317 05051631 06052037 07070651 08071640 09071939 10081122 11071438 12070733',
  2018: '01051849 02040628 03060028 04050513 05052225 06060229 07071242 08072231 09080130 10081715 11072032 12071326',
  2019: '01060039 02041214 03060610 04051051 05060403 06060806 07071821 08080413 09080717 10082306 11080224 12071918',
  2020: '01060630 02041803 03051157 04041638 05050951 06051358 07070014 08071006 09071308 10080455 11070814 12070109',
  2021: '01051223 02032359 03051754 04042235 05051547 06051952 07070605 08071554 09071853 10081039 11071359 12070657',
  2022: '01051814 02040551 03052344 04050420 05052126 06060126 07071138 08072129 09080032 10081622 11071945 12071246',
  2023: '01060005 02041143 03060536 04051013 05060319 06060718 07071731 08080323 09080627 10082216 11080136 12071833',
  2024: '01060549 02041727 03051123 04041602 05050910 06051310 07062320 08070909 09071211 10080400 11070720 12070017',
  2025: '01051133 02032310 03051707 04042149 05051457 06051857 07070505 08071452 09071752 10080941 11071304 12070605',
  2026: '01051723 02040502 03052259 04050340 05052049 06060048 07071057 08072043 09072341 10081529 11071852 12071153',
  2027: '01052310 02041046 03060440 04050917 05060225 06060626 07071637 08080227 09080528 10082117 11080039 12071738',
};

// ある西暦年の12節の瞬間(ユリウス日)。年ごとにメモ化する。
// fromTable: 暦要項の表の時刻を使ったか(注記の判定幅を変えるため)
const SETSU_TABLE_MAX_DIFF_MIN = 30; // 表の書き間違い検知: Meeusとの差がこれを超えたら表を使わない
const setsuCache = {};
function setsuOfYear(year) {
  if (setsuCache[year]) return setsuCache[year];
  const calc = SETSU_DEG.map((deg, k) => {
    const [am, ad] = SETSU_APPROX_MD[k];
    return findSolarTermJD(deg, gregorianToJD(year, am, ad, 12, 0));
  });
  let tableJD = null;
  if (NAOJ_SETSU[year]) {
    const items = NAOJ_SETSU[year].split(' ');
    const jds = items.map((s) => (/^\d{8}$/.test(s)
      ? gregorianToJD(year, Number(s.slice(0, 2)), Number(s.slice(2, 4)), Number(s.slice(4, 6)), Number(s.slice(6, 8)))
      : NaN));
    const valid = jds.length === 12 && jds.every((jd, k) => Math.abs(jd - calc[k]) * 1440 <= SETSU_TABLE_MAX_DIFF_MIN);
    if (valid) tableJD = jds;
    else console.warn(`NAOJ_SETSU ${year}: 12個そろっていないか、Meeusとの差が${SETSU_TABLE_MAX_DIFF_MIN}分を超えています。この年は天文計算で判定します。`);
  }
  const list = calc.map((jd, k) => ({ jd: tableJD ? tableJD[k] : jd, year, k, fromTable: !!tableJD }));
  setsuCache[year] = list;
  return list;
}

// ユリウス日jdの直前(jd以下)と直後の節を返す。yearはjdのおおよその西暦年
function setsuAround(jd, year) {
  const all = setsuOfYear(year - 1).concat(setsuOfYear(year), setsuOfYear(year + 1));
  for (let i = all.length - 1; i > 0; i--) {
    if (all[i].jd <= jd) return { prev: all[i], next: all[i + 1] };
  }
  return { prev: all[0], next: all[1] };
}

// JSTの年月日時分から、年柱・月柱を決める節を求める。
// 返り値: { effYear: 立春基準の年, monthPos: 寅=0〜丑=11 }
function pillarSetsu(y, m, d, hour, minute) {
  const jd = gregorianToJD(y, m, d, hour, minute);
  const prev = setsuAround(jd, y).prev;
  // 小寒(k=0)〜立春前は前年扱い。それ以外は節の属する年がそのまま立春基準の年
  const effYear = prev.k === 0 ? prev.year - 1 : prev.year;
  return { effYear, monthPos: SETSU_MONTH_POS[prev.k] };
}

// 節入りの境目にかかる生まれかを判定する。かかる場合は { k: 節の番号(小寒=0〜大雪=11), timeUnknown }、
// かからなければnull。時刻不明なら「生まれた日(JST)に節入りがある」、時刻ありなら
// 「節入りの前後◯分以内」(表にある年は暦要項の時刻なので±15分、表にない年はMeeusの誤差を見込んで±30分)。
// 分→日の換算は 分 / 1440。
const SETSU_NEAR_MIN_TABLE = 15;
const SETSU_NEAR_MIN_CALC = 30;
function setsuNearInfo(y, m, d, hour, minute) {
  if (hour === null) {
    const dayStart = gregorianToJD(y, m, d, 0, 0);
    const dayEnd = dayStart + 1;
    const hit = setsuOfYear(y).find((s) => s.jd >= dayStart && s.jd < dayEnd);
    return hit ? { k: hit.k, timeUnknown: true } : null;
  }
  const jd = gregorianToJD(y, m, d, hour, minute);
  const around = setsuAround(jd, y);
  for (const s of [around.prev, around.next]) {
    const limitDays = (s.fromTable ? SETSU_NEAR_MIN_TABLE : SETSU_NEAR_MIN_CALC) / 1440;
    if (Math.abs(jd - s.jd) <= limitDays) return { k: s.k, timeUnknown: false };
  }
  return null;
}

// 五虎遁: 年干グループ(0:甲己 1:乙庚 2:丙辛 3:丁壬 4:戊癸)ごとの寅月の干インデックス
const TIGER_START_STEM = [2, 4, 6, 8, 0]; // 丙戊庚壬甲
const MONTH_BRANCH_ORDER = ['寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥', '子', '丑'];

// y/m/d/hourは日柱・時柱用(出生地補正後)の値。jstは年柱・月柱用の補正前JST
// { y, m, d, hour, minute }(hourはnull可)。省略時はy/m/d/hourをそのまま使う。
// 時刻不明のときは正午(12:00 JST)で年柱・月柱を判定する。
function computeFourPillars(y, m, d, hour, jst) {
  const h = (hour === undefined || hour === null || isNaN(hour)) ? null : hour;
  const dayIdx = dayGanzhiIndexForHour(y, m, d, h);
  const src = jst || { y, m, d, hour: h, minute: 0 };
  const srcHour = (src.hour === undefined || src.hour === null || isNaN(src.hour)) ? null : src.hour;
  const srcMin = srcHour === null ? 0 : (src.minute || 0);
  const setsu = pillarSetsu(src.y, src.m, src.d, srcHour === null ? 12 : srcHour, srcHour === null ? 0 : srcMin);
  const yearIdx = (((setsu.effYear - 1984) % 60) + 60) % 60; // 1984年 = 甲子(index0)
  const monthStemIdx = (TIGER_START_STEM[(yearIdx % 10) % 5] + setsu.monthPos) % 10;
  const result = {
    day: { stem: STEMS[dayIdx % 10], branch: BRANCHES[dayIdx % 12], stemIdx: dayIdx % 10 },
    year: { stem: STEMS[yearIdx % 10], branch: BRANCHES[yearIdx % 12] },
    month: { stem: STEMS[monthStemIdx], branch: MONTH_BRANCH_ORDER[setsu.monthPos] },
    hour: null,
    nearSetsu: setsuNearInfo(src.y, src.m, src.d, srcHour, srcMin),
  };
  if (h !== null) {
    result.hour = hourGanzhi(dayIdx % 10, h);
  }
  return result;
}

// ===== 天中殺(算命学)/空亡(四柱推命) =====
// 日柱の旬(60干支を10ずつ区切った6グループ)で決まる、干の入らない2つの支。
// 甲子〜癸酉=戌亥、甲戌〜癸未=申酉、甲申〜癸巳=午未、甲午〜癸卯=辰巳、甲辰〜癸丑=寅卯、甲寅〜癸亥=子丑。
// 返り値は先の支のインデックス(子=0)。2つ目はその次(+1)
function kuubouFirstBranch(dayIdx60) {
  const xun = Math.floor(dayIdx60 / 10);
  return (10 - 2 * xun + 12) % 12;
}

// 立春基準の西暦年の年支(子=0)。1984年=甲子
function yearBranchIdx(effYear) {
  return (((effYear - 1984) % 12) + 12) % 12;
}

// 節(setsuOfYearの要素k)から始まる月の月支(子=0)。小寒=丑、立春=寅…大雪=子
function setsuMonthBranchIdx(k) {
  return (SETSU_MONTH_POS[k] + 2) % 12;
}

// ユリウス日→JSTの年月日 { y, m, d }
function jdToJstDate(jd) {
  const t = new Date((jd - 2440587.5) * 86400000 + 9 * 3600000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
