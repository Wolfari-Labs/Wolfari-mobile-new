/** Base64url of an ASCII app link, for the Gateway page the wallet returns the browser to. */
export function paymentReturnPage(apiBaseUrl: string, appLink: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const bytes = [...appLink].map(char => {
    const code = char.charCodeAt(0);
    if (code > 0x7e || code < 0x20) throw new Error('App link must be ASCII');
    return code;
  });
  let token = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = bytes.slice(i, i + 3), n = (a << 16) | (b << 8) | c;
    token += alphabet[(n >> 18) & 63] + alphabet[(n >> 12) & 63] + (i + 1 < bytes.length ? alphabet[(n >> 6) & 63] : '') + (i + 2 < bytes.length ? alphabet[n & 63] : '');
  }
  return `${apiBaseUrl.replace(/\/+$/, '')}/qr-payments/payment-return/${token}`;
}

/**
 * The `url` a bank app opens after a successful VietQR deeplink transfer (dl.vietqr.io/pay).
 * VietQR expects an https page: with an app scheme such as wolfarimobile:// VietinBank iPay opened
 * on its home screen instead of the filled-in transfer, while VietQR's own sample worked.
 *
 * With an https Gateway, the page is Wolfari's own return page carrying the expense ID: it bounces
 * into the app, which then records the expense without the extra tap. The bounce is only the bank
 * app's signal, not a signed receipt. Without https (local http Gateway) VietQR's sample page is
 * used and the person confirms by hand. EXPO_PUBLIC_PAYMENT_RETURN_API_URL names an https address
 * of the same Gateway (for example a tunnel) when the app itself talks to it over http.
 */
export const VIETQR_SAMPLE_RETURN_URL = 'https://www.vietqr.io/deeplink';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function httpsBase(value?: string) {
  const text = value?.trim();
  if (!text) return undefined;
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && !url.username && !url.password ? text.replace(/\/+$/, '') : undefined;
  } catch { return undefined; }
}

/** The return page for one transfer, or VietQR's sample page when no https Gateway is known. */
export function bankReturnUrl(transferId?: string, options: { configured?: string; apiBase?: string; appLink?: string } = {}): string {
  const base = httpsBase(options.configured) ?? httpsBase(options.apiBase);
  if (!base || !transferId || !UUID.test(transferId) || !options.appLink) return VIETQR_SAMPLE_RETURN_URL;
  try {
    return `${paymentReturnPage(base, options.appLink)}?transfer=${transferId.toLowerCase()}`;
  } catch { return VIETQR_SAMPLE_RETURN_URL; }
}

/** The transfer a bounced return link reports (wolfarimobile://payment-return?transfer=…). */
export function returnedTransfer(path: string): string | undefined {
  const match = /(?:^|\/)payment-return\/?\?(?:.*&)?transfer=([0-9a-fA-F-]{36})(?:&|#|$)/.exec(path);
  return match && UUID.test(match[1]!) ? match[1]!.toLowerCase() : undefined;
}

// Returns that arrived, kept until the transfer screen picks them up (it may be in the background).
const returned = new Set<string>();
const listeners = new Set<(id: string) => void>();
export function reportBankReturn(id: string) {
  returned.add(id);
  for (const listener of listeners) listener(id);
}
/** True once for a transfer whose bank app came back through the return page. */
export function takeBankReturn(id: string) {
  return returned.delete(id.toLowerCase());
}
export function onBankReturn(listener: (id: string) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
