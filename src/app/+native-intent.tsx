import { isGoogleReturn, reportGoogleReturn } from "@/features/auth/google/google-oauth";
import { reportBankReturn, returnedTransfer } from "@/features/payments/model/bank-return";

/**
 * A bank app that finished a VietQR transfer opens Wolfari's return page, which bounces here with
 * the expense ID. The transfer screen is still open underneath, so the link is consumed without
 * navigating (navigating away would close it). Google sign-in comes back the same way, to the
 * sign-in screen that is waiting for it. Every other link routes as usual.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    const transfer = returnedTransfer(path);
    if (transfer) {
      reportBankReturn(transfer);
      return initial ? "/" : null;
    }
    if (isGoogleReturn(path)) {
      reportGoogleReturn(path);
      // Android closed the app while the browser was open: the verifier is gone, so ask to start again.
      return initial ? "/sign-in?notice=google-retry" : null;
    }
  } catch {
    // Never let a malformed link crash the app; route it normally.
  }
  return path;
}
