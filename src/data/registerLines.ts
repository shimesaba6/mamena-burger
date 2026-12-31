export interface RegisterLineSpec {
  hasCoupon: boolean;
  line: string;
  retryLine: string;
}

const NORMAL_LINES: RegisterLineSpec[] = [
  {
    hasCoupon: false,
    line: '通常セットでよろしくにゃ♪',
    retryLine: 'えへへ、今日はクーポン忘れたにゃ！通常700円でお願いにゃ♪',
  },
  {
    hasCoupon: false,
    line: 'そのまま通常価格でお会計お願いにゃ！',
    retryLine: 'あわわ、割引券は持ってないにゃ〜！700円（通常）でいいよ♪',
  },
  {
    hasCoupon: false,
    line: 'クーポンなしだけど、お腹ぺこぺこにゃ♪',
    retryLine: 'お気持ちうれしいけど、通常セット700円で大丈夫にゃ♪',
  },
  {
    hasCoupon: false,
    line: 'いつも通りのセット、700円で払うにゃ〜',
    retryLine: 'あれっ？今日は通常料金の700円だにゃ〜♪',
  },
  {
    hasCoupon: false,
    line: 'スマホお家に置いてきちゃった！通常でお願いにゃ',
    retryLine: 'クーポン持ってないから、700円のほうを押してにゃ♪',
  },
];

const COUPON_LINES: RegisterLineSpec[] = [
  {
    hasCoupon: true,
    line: 'スマホの島ねこクーポン見せるにゃ！',
    retryLine: 'あっ、クーポン持ってたにゃ！500円にしてね♪',
  },
  {
    hasCoupon: true,
    line: '今日おトクな割引券持ってきたよ〜♪',
    retryLine: 'ほらほら、スマイルクーポンがあるにゃ！500円割でお願い♪',
  },
  {
    hasCoupon: true,
    line: 'アプリのスマイル割引使いたいのにゃ♪',
    retryLine: 'おっと！アプリ割引で500円になるはずだにゃ〜♪',
  },
  {
    hasCoupon: true,
    line: 'チラシのワンコインクーポン持ってきたにゃ！',
    retryLine: 'あはは、クーポン見落としちゃった？500円（クーポン割）にゃ♪',
  },
  {
    hasCoupon: true,
    line: '島ねこポイントでクーポン当たったのにゃ〜♪',
    retryLine: 'せっかくだからクーポン割500円を使わせてにゃ♪',
  },
];

export function pickRegisterLine(hasCoupon: boolean): RegisterLineSpec {
  const pool = hasCoupon ? COUPON_LINES : NORMAL_LINES;
  return pool[Math.floor(Math.random() * pool.length)];
}
