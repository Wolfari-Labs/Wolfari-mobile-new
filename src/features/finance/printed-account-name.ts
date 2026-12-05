const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
const label = /^(?:ten (?:chu tai khoan|tai khoan|nguoi nhan|nguoi thu huong)|chu tai khoan|nguoi thu huong|nguoi nhan|account (?:holder|name))\b\s*[:：-]?\s*/;
const caption = /\b(?:ngan hang|bank|qr|vietqr|napas|chuyen khoan|thanh toan|tai khoan|so tien|noi dung|nhan tien|quet ma|giao dich|vietcombank|agribank|vietinbank|techcombank|bien lai|transfer|account|chia se|luu anh|tai anh|tai xuong|sao chep|ma qr|cua toi|mo app)\b/;
const noteLabel = /^(?:noi dung|loi nhan|ghi chu|transfer note|message)\b/;
/** Digits as OCR tends to misread them in an account number. */
const digits = (value: string) => fold(value).replace(/^(?:so tai khoan|stk|account number)\s*[:：]?\s*/, '')
  .replace(/[ .\-_]/g, '').replace(/[o]/g, '0').replace(/[il|]/g, '1').replace(/s/g, '5').replace(/b/g, '8');

/**
 * Suggest the account holder's name printed around a VietQR (a bank app screenshot or a photo),
 * for the person to review. Never a transfer note or a bank name.
 * In order: a labelled name; an uppercase name beside the account number; the only uppercase
 * name on the picture. Anything ambiguous gives no suggestion.
 */
export function printedAccountName(text: string, account: string): string | undefined {
  // Recognition leaves stray fragments (from the QR, icons): skip them so neighbours stay neighbours.
  const lines = text.normalize('NFC').split(/\r?\n/).map(line => line.trim().replace(/\s+/g, ' '))
    .filter(line => (line.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 3);
  function candidate(line = '') {
    if (line.length > 100 || !/^[\p{L}][\p{L}\p{M}'’-]*(?: [\p{L}][\p{L}\p{M}'’-]*){1,9}$/u.test(line) || caption.test(fold(line))) return;
    return line;
  }
  const afterNote = (index: number) => noteLabel.test(fold(lines[index - 1] ?? ''));
  const uppercase = (index: number) => {
    const name = candidate(lines[index]);
    return name && name === name.toUpperCase() && !afterNote(index) && name.split(' ').every(word => word.length <= 12) ? name : undefined;
  };
  const labelled = new Set<string>();
  for (const [index, line] of lines.entries()) {
    const match = label.exec(fold(line));
    if (match) {
      const name = candidate(line.slice(match[0].length).trim() || lines[index + 1]);
      if (name) labelled.add(name);
    }
  }
  if (labelled.size) return labelled.size === 1 ? [...labelled][0] : undefined;
  // Many banks print an unlabelled uppercase name immediately beside the account number.
  const target = digits(account);
  const beside = new Set<string>();
  let accountSeen = false;
  for (const [index, line] of lines.entries()) {
    if (digits(line) !== target) continue;
    accountSeen = true;
    for (const adjacent of [index - 1, index + 1]) {
      const name = uppercase(adjacent);
      if (name) beside.add(name);
    }
  }
  if (beside.size) return beside.size === 1 ? [...beside][0] : undefined;
  // The number may be missing or misread; a single uppercase name on the picture is still the holder.
  if (accountSeen) return undefined;
  const names = new Set(lines.map((_, index) => uppercase(index)).filter((name): name is string => !!name));
  return names.size === 1 ? [...names][0] : undefined;
}
