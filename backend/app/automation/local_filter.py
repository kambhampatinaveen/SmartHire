import re

_JOB_KEEP_RE = re.compile(
    r"(?i)\b(?:"
    r"application|applied|shortlist(?:ed)?|interview|offer(?:ed| letter)?|"
    r"unfortunately|regret|not moving forward|recruiter|talent acquisition|"
    r"hiring|assessment|coding challenge|online test|job alert|"
    r"recommended jobs|top job picks|careers?|candidate|offer\s+letter"
    r")\b"
)
_JOB_DOMAIN_RE = re.compile(
    r"(?i)(?:linkedin\.com|naukri\.com|unstop\.com|greenhouse\.io|lever\.co|"
    r"ashbyhq\.com|workday\.com|myworkdayjobs\.com|smartrecruiters\.com|icims\.com|"
    r"wellfound\.com|internshala\.com|instahyre\.com|hackerrank\.com)"
)
_OTP_OR_SECURITY_RE = re.compile(
    r"(?i)\b(?:one[- ]time\s+(?:password|passcode|code)|otp\b|verification\s+code|"
    r"2fa\s+code|mfa\s+code|security\s+alert|new\s+sign[- ]in|password\s+reset|"
    r"confirm\s+your\s+email\s+address)\b"
)
_FINANCE_RECEIPT_RE = re.compile(
    r"(?i)\b(?:payment\s+received|transaction\s+alert|upi\s+txn|debited\s+from|"
    r"credited\s+to|order\s+confirmed|invoice\s+#|tax\s+invoice|out\s+for\s+delivery|"
    r"shipped\s+via|tracking\s+number|monthly\s+statement|bank\s+statement)\b"
)
_PROMO_NEWSLETTER_RE = re.compile(
    r"(?i)\b(?:weekly\s+digest|top\s+stories|flash\s+sale|limited[- ]time\s+offer|"
    r"%\s*off\b|coupon\s+code|webinar\s+replay|newsletter)\b"
)


def local_prefilter_email(
    sender_email: str,
    subject: str,
    body_text: str,
    headers: dict[str, str] | None = None,
) -> tuple[bool, str]:
    """
    Fast local pre-filter run before Groq classification to cut token waste.
    Returns (should_skip_as_non_job, reason).
    """
    sender_l = (sender_email or "").lower()
    combined = f"{subject or ''}\n{body_text or ''}"

    # Always classify mails from known ATS / job platforms or mentioning job/application terms
    if _JOB_DOMAIN_RE.search(sender_l) or _JOB_KEEP_RE.search(combined):
        return False, ""

    if _OTP_OR_SECURITY_RE.search(combined):
        return True, "local_prefilter:otp_or_security"

    if _FINANCE_RECEIPT_RE.search(combined):
        return True, "local_prefilter:finance_or_receipt"

    if _PROMO_NEWSLETTER_RE.search(combined):
        return True, "local_prefilter:promo_or_newsletter"

    hdrs = headers or {}
    if hdrs.get("list-unsubscribe") and len(combined) < 4000:
        return True, "local_prefilter:bulk_unsubscribe_non_job"

    return False, ""
