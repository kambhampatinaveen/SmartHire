const GMAIL_HEX_ID_RE = /^[a-fA-F0-9]{8,64}$/;
const SAFE_RFC822_MSGID_RE = /^[a-zA-Z0-9._~+=@-]{3,255}$/;
const SAFE_EMAIL_RE = /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export function isValidGmailHexId(id?: string | null): id is string {
  return typeof id === "string" && GMAIL_HEX_ID_RE.test(id.trim());
}

export function isSafeRfc822MsgId(id?: string | null): id is string {
  return typeof id === "string" && SAFE_RFC822_MSGID_RE.test(id.trim());
}

export interface GmailLinkInput {
  rfc822MessageId?: string | null;
  threadId?: string | null;
  threadVerified?: boolean | null;
  connectedEmail?: string | null;
}

/**
 * Build a reliable Gmail web/app URL for the connected account:
 * 1. Primary (RFC822 Message-ID search, always finds the exact mail even across multi-account/archive):
 *    https://mail.google.com/mail/?authuser=<encoded email>#search/rfc822msgid:<encoded msgid>
 * 2. Fallback (only if rfc822MessageId is absent AND threadId is verified to exist):
 *    https://mail.google.com/mail/u/<encoded email>/#all/<threadId>
 * Returns null (hiding the button) on missing or disallowed characters.
 */
export function buildGmailMessageUrl({
  rfc822MessageId,
  threadId,
  threadVerified,
  connectedEmail,
}: GmailLinkInput): string | null {
  const trimmedEmail = connectedEmail?.trim() ?? "";
  const validEmail = SAFE_EMAIL_RE.test(trimmedEmail) ? trimmedEmail : null;

  if (typeof rfc822MessageId === "string" && rfc822MessageId.trim().length > 0) {
    const cleanMsgId = rfc822MessageId.trim();
    if (!SAFE_RFC822_MSGID_RE.test(cleanMsgId)) {
      return null;
    }
    const authParam = validEmail ? `?authuser=${encodeURIComponent(validEmail)}` : "";
    return `https://mail.google.com/mail/${authParam}#search/rfc822msgid:${encodeURIComponent(cleanMsgId)}`;
  }

  if (threadVerified && isValidGmailHexId(threadId)) {
    const accountSegment = validEmail ? encodeURIComponent(validEmail) : "0";
    return `https://mail.google.com/mail/u/${accountSegment}/#all/${threadId.trim()}`;
  }

  return null;
}

/**
 * @deprecated Prefer buildGmailMessageUrl with RFC822 Message-ID + verification flag.
 */
export function buildGmailThreadUrl(
  threadId?: string | null,
  connectedEmail?: string | null,
  rfc822MessageId?: string | null,
  threadVerified?: boolean | null,
): string | null {
  return buildGmailMessageUrl({
    rfc822MessageId,
    threadId,
    threadVerified,
    connectedEmail,
  });
}

export function openGmailUrl(url: string | null): void {
  if (!url) return;
  window.open(url, "_blank", "noopener,noreferrer");
}
