const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function belowThousand(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) {
    parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : ''));
  } else if (n > 0) parts.push(ONES[n]);
  return parts.join(' ');
}

/** Whole number in the Indian system (crore, lakh, thousand). Works on a digit string, no floats. */
export function integerInWords(digits: string): string {
  let s = digits.replace(/^0+/, '');
  if (!s) return 'Zero';
  const out: string[] = [];
  // Crores can themselves exceed 99, so recurse on the crore part.
  if (s.length > 7) {
    out.push(`${integerInWords(s.slice(0, -7))} Crore`);
    s = s.slice(-7);
  }
  const n = Number(s);
  const lakh = Math.floor(n / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (lakh) out.push(`${belowThousand(lakh)} Lakh`);
  if (thousand) out.push(`${belowThousand(thousand)} Thousand`);
  if (rest) out.push(belowThousand(rest));
  return out.join(' ').replace(/\s+/g, ' ').trim() || 'Zero';
}

/** "Rupees One Lakh Twenty Thousand and Fifty Paise Only" from a fixed-scale amount string. */
export function rupeesInWords(amount: string): string {
  const neg = amount.startsWith('-');
  const [i, f = '00'] = (neg ? amount.slice(1) : amount).split('.');
  const paise = Number((f + '00').slice(0, 2));
  const words = `Rupees ${integerInWords(i)}${paise ? ` and ${integerInWords(String(paise))} Paise` : ''} Only`;
  return neg ? `Minus ${words}` : words;
}
