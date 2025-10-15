# Part of Odoo. See LICENSE file for full copyright and licensing details.

import re
import logging
from stdnum import util as stdnum_util
from stdnum.exceptions import ValidationError

_logger = logging.getLogger(__name__)


_VAT_PREFIX_RE = re.compile(r"^([A-Za-z]{2})(.+)$")


def _normalize_candidates(vat, country_code=None):
    """Yield the country codes we should attempt validation against."""
    candidates = []
    if country_code:
        candidates.append(country_code.lower())

    match = _VAT_PREFIX_RE.match(vat)
    if match:
        candidates.append(match.group(1).lower())

    seen = set()
    for code in candidates:
        if code and code not in seen:
            seen.add(code)
            yield code


def is_valid_vat(vat, country_code=None):
    """Return True when the provided VAT number is recognised by python-stdnum."""
    if not vat:
        return False

    if not stdnum_util:
        _logger.warning("python-stdnum not available, cannot validate VAT number: %s", vat)
        return False

    normalized = stdnum_util.clean(vat, " -./").strip().upper()
    if not normalized:
        return False

    for candidate_code in _normalize_candidates(normalized, country_code):
        try:
            module = stdnum_util.get_cc_module(candidate_code, "vat")
        except (ImportError, AttributeError, KeyError):
            continue

        validator = getattr(module, "is_valid", None)
        if not validator:
            continue

        try:
            if validator(normalized):
                return True
        except ValidationError:
            continue

    return False
