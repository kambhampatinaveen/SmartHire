from email.utils import parseaddr
import ipaddress
import re
from urllib.parse import urlparse

OFFICIAL_JOB_PLATFORM_DOMAINS: dict[str, tuple[str, ...]] = {
    "linkedin": ("linkedin.com",),
    "naukri": ("naukri.com",),
    "unstop": ("unstop.com",),
}

ALLOWED_APPLY_HOST_SUFFIXES: tuple[str, ...] = (
    "linkedin.com",
    "naukri.com",
    "unstop.com",
    "greenhouse.io",
    "lever.co",
    "ashbyhq.com",
    "myworkdayjobs.com",
    "workday.com",
    "smartrecruiters.com",
    "icims.com",
    "wellfound.com",
    "internshala.com",
    "instahyre.com",
    "hackerrank.com",
    "rippling.com",
)

_OTP_LINE_RE = re.compile(
    r"(?i)(\b(?:otp|one[- ]time(?:\s+password|\s+passcode|\s+code)?|verification\s+code|security\s+code|login\s+code|passcode|2fa\s+code|mfa\s+code)\b(?:\s+(?:is|was|code|number))?[\s:=#-]{0,8})((?=[A-Z0-9]*\d)[A-Z0-9]{4,8}\b)"
)
_CODE_BEFORE_PHRASE_RE = re.compile(
    r"(?i)\b([0-9]{4,8})(\s+(?:is\s+your|as\s+your)\s+(?:otp|verification\s+code|security\s+code|one[- ]time\s+code|login\s+code))\b"
)
_PASSWORD_RE = re.compile(
    r"(?i)(\b(?:password|passwd|temp(?:orary)?\s+password|pin)\b\s*[:=]\s*)(\S+)"
)
_CVV_RE = re.compile(r"(?i)(\b(?:cvv|cvc|security\s+code\s+on\s+card)\b\s*[:=#-]?\s*)(\d{3,4}\b)")
_TOKEN_RE = re.compile(
    r"\b(?:gsk_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9_-]{16,}|ya29\.[A-Za-z0-9._-]{16,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b"
)
_BEARER_RE = re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._-]{12,}")
_CARD_CANDIDATE_RE = re.compile(r"(?<!\w)(?:\d[ -]?){13,19}(?!\w)")


def _passes_luhn(digits: str) -> bool:
    if not digits.isdigit() or not (13 <= len(digits) <= 19):
        return False
    total = 0
    reverse_digits = digits[::-1]
    for idx, ch in enumerate(reverse_digits):
        n = ord(ch) - 48
        if idx % 2 == 1:
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


def scrub_sensitive_text(text: str, max_chars: int = 2000) -> str:
    """Remove prompt-injection delimiters, OTPs, passwords, cards, and secrets before AI processing."""
    if not text:
        return ""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", text)
    cleaned = re.sub(r"(?i)</?untrusted_email_data>", "", cleaned)
    cleaned = _OTP_LINE_RE.sub(r"\1[REDACTED_OTP]", cleaned)
    cleaned = _CODE_BEFORE_PHRASE_RE.sub(r"[REDACTED_OTP]\2", cleaned)
    cleaned = _PASSWORD_RE.sub(r"\1[REDACTED_PASSWORD]", cleaned)
    cleaned = _CVV_RE.sub(r"\1[REDACTED_CVV]", cleaned)
    cleaned = _TOKEN_RE.sub("[REDACTED_SECRET]", cleaned)
    cleaned = _BEARER_RE.sub("Bearer [REDACTED_SECRET]", cleaned)

    def _redact_card(match: re.Match[str]) -> str:
        raw = match.group(0)
        digits = re.sub(r"[ -]", "", raw)
        return "[REDACTED_CARD]" if _passes_luhn(digits) else raw

    cleaned = _CARD_CANDIDATE_RE.sub(_redact_card, cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:max_chars]


_REPLY_SPLIT_RE = re.compile(
    r"(?im)(?:^On\s.+?\bwrote:\s*$|^-{3,}\s*Original Message\s*-{3,}|^From:\s.+?Sent:\s|^_{5,})"
)
_SIGNATURE_SPLIT_RE = re.compile(
    r"(?im)(?:^--\s*$|^Sent from my (?:iPhone|iPad|Android|Pixel)|^Unsubscribe\b|^You received this (?:email|message) because|^To stop receiving these emails)"
)


def trim_email_for_classification(text: str, max_chars: int = 1200) -> str:
    """Strip quoted reply chains, mobile signatures, and boilerplate footers before scrubbing & capping tokens."""
    if not text:
        return ""
    trimmed = text
    reply_match = _REPLY_SPLIT_RE.search(trimmed)
    if reply_match and reply_match.start() > 80:
        trimmed = trimmed[: reply_match.start()]
    sig_match = _SIGNATURE_SPLIT_RE.search(trimmed)
    if sig_match and sig_match.start() > 80:
        trimmed = trimmed[: sig_match.start()]
    lines = [ln for ln in trimmed.splitlines() if not ln.lstrip().startswith(">")]
    return scrub_sensitive_text("\n".join(lines), max_chars=max_chars)


def _host_matches_domain(host: str, domain: str) -> bool:
    h = host.lower().strip(".")
    d = domain.lower().strip(".")
    return h == d or h.endswith(f".{d}")


def extract_sender_domain(from_header: str) -> tuple[str, str]:
    """Return normalized (sender_email, domain) parsed strictly from the From address."""
    _, addr = parseaddr(from_header or "")
    addr = addr.strip().lower()
    if "@" not in addr:
        return addr, ""
    return addr, addr.split("@", 1)[1]


def parse_email_auth_results(headers: dict[str, str]) -> dict[str, object]:
    """Inspect Authentication-Results and Received-SPF headers for SPF/DKIM pass status."""
    from_raw = headers.get("from", "")
    sender_email, sender_domain = extract_sender_domain(from_raw)

    auth_results = headers.get("authentication-results", "").lower()
    received_spf = headers.get("received-spf", "").lower()
    dkim_sig = headers.get("dkim-signature", "").lower()

    spf_pass = bool(
        re.search(r"\bspf=pass\b", auth_results) or received_spf.strip().startswith("pass")
    )
    spf_fail = bool(
        re.search(r"\bspf=(fail|softfail|temperror|permerror|none)\b", auth_results)
        or received_spf.strip().startswith(("fail", "softfail"))
    )

    dkim_pass = bool(re.search(r"\bdkim=pass\b", auth_results))
    dkim_fail = bool(
        re.search(r"\bdkim=(fail|temperror|permerror|neutral|none)\b", auth_results)
    )
    dmarc_pass = bool(re.search(r"\bdmarc=pass\b", auth_results))

    # Extract DKIM signing domain d= if present
    dkim_domain = ""
    dkim_header_match = re.search(r"\bheader\.d=([a-z0-9.-]+)", auth_results)
    if dkim_header_match:
        dkim_domain = dkim_header_match.group(1)
    elif dkim_sig:
        sig_d = re.search(r"\bd=([a-z0-9.-]+)", dkim_sig)
        if sig_d:
            dkim_domain = sig_d.group(1)

    verified = (spf_pass and not spf_fail) and (dkim_pass and not dkim_fail)
    return {
        "sender_email": sender_email,
        "sender_domain": sender_domain,
        "dkim_domain": dkim_domain,
        "spf_pass": spf_pass and not spf_fail,
        "dkim_pass": dkim_pass and not dkim_fail,
        "dmarc_pass": dmarc_pass,
        "auth_verified": verified,
    }


def is_verified_job_platform_sender(
    from_header: str, headers: dict[str, str]
) -> tuple[bool, str | None, str]:
    """
    Validate that the email originates from an official job platform domain
    (linkedin.com, naukri.com, unstop.com or official subdomains) AND passes SPF + DKIM.
    Returns (is_valid, source_platform, rejection_reason).
    """
    auth = parse_email_auth_results(headers)
    sender_domain = str(auth["sender_domain"] or "")
    if not sender_domain:
        return False, None, "missing_sender_domain"

    matched_source: str | None = None
    for platform, domains in OFFICIAL_JOB_PLATFORM_DOMAINS.items():
        if any(_host_matches_domain(sender_domain, dom) for dom in domains):
            matched_source = platform
            break

    if not matched_source:
        return False, None, "untrusted_or_lookalike_domain"

    if not auth["spf_pass"] or not auth["dkim_pass"]:
        return False, matched_source, "failed_spf_or_dkim"

    dkim_domain = str(auth.get("dkim_domain") or "")
    if dkim_domain:
        official_domains = OFFICIAL_JOB_PLATFORM_DOMAINS[matched_source]
        if not any(_host_matches_domain(dkim_domain, dom) for dom in official_domains):
            return False, matched_source, "dkim_domain_mismatch"

    return True, matched_source, ""


def validate_safe_apply_url(raw_url: str | None) -> str | None:
    """Validate an https apply URL against known safe job/ATS hosts without ever fetching it."""
    if not raw_url:
        return None
    candidate = raw_url.strip()
    if len(candidate) > 1000:
        return None
    parsed = urlparse(candidate)
    if parsed.scheme.lower() != "https" or not parsed.netloc:
        return None
    if parsed.username or parsed.password:
        return None

    host = (parsed.hostname or "").lower().strip(".")
    if not host or host in {"localhost", "127.0.0.1", "0.0.0.0"} or host.endswith(".local"):
        return None

    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            return None
    except ValueError:
        pass

    if not any(_host_matches_domain(host, allowed) for allowed in ALLOWED_APPLY_HOST_SUFFIXES):
        return None

    return parsed._replace(fragment="").geturl()
