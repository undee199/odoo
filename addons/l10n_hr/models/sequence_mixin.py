"""Overrides to Odoo's sequence.mixin for Croatian fiscal invoice format.

This logic shapes the generated `name` for Croatian sales invoices and credit
notes into the legally required pattern that embeds two journal-level fields:

  {JOURNAL_CODE}-{YEAR}-{SEQ}/{OZNAKA_POSLOVNOG_PROSTORA}/{OZNAKA_NAPLATNOG_UREĐAJA}

- For credit notes using a separate refund sequence, alternate identifiers
  (odobrenje) can be configured on the journal.
- Sequences reset yearly and use a fixed zero-padded counter.
"""

import pytz

from odoo import _, models, api
from odoo.exceptions import ValidationError
import re
import logging
from datetime import datetime

_logger = logging.getLogger(__name__)


class SequenceMixin(models.AbstractModel):
    _inherit = 'sequence.mixin'

    @api.model
    def _get_sequence_format_param(self, previous):
        """
        Build the format string and values for Croatian invoice numbering.
        Extends the base implementation to inject journal fields into the
        name. Handles both the first number of a period and subsequent ones.
        """
        move_type = self.move_type if hasattr(self, 'move_type') else None
        # Add defensive checks for company_id and country_id - are they actually required?
        country_code = self.company_id.country_id.code if self.company_id and self.company_id.country_id else None
        if move_type not in ['out_invoice', 'out_refund'] or country_code != 'HR':  # Should it not be used for in_ moves as well?
            return super(SequenceMixin, self)._get_sequence_format_param(previous)
        if self.move_type == 'out_refund' and self.journal_id.refund_sequence:
            premises_label = self.journal_id.l10n_hr_business_premises_label_refund
            register_label = self.journal_id.l10n_hr_register_label_refund
        else:
            premises_label = self.journal_id.l10n_hr_business_premises_label_refund
            register_label = self.journal_id.l10n_hr_register_label_refund

        if not previous:
            # Handle the first sequence
            current_year = datetime.now(pytz.timezone('Europe/Zagreb')).year
            format_values = {
                'code': self.journal_id.code,
                'year': current_year,
                'seq': 1,
                'premises_label': premises_label,
                'register_label': register_label,
                'seq_length': 4,  # Adjust as needed, e.g., 4 for zero-padding
                'year_length': 4,
                'year_end_length': 0,  # Not used in this format
                'month': 0,  # Setting to 0 indicates that month is not used
            }
            format_str = '{code}-{year:0{year_length}d}-{seq:0{seq_length}d}/{premises_label}/{register_label}'
            _logger.debug(f"Initial sequence format: {format_str}, Format values: {format_values}")
            return format_str, format_values

        # Existing logic for handling previous sequences
        regex = r'^(?P<code>.*?)-(?P<year>\d{4})-(?P<seq>\d+)/(?P<premises_label>[^/]+)/(?P<register_label>[^/]+)$'
        match = re.match(regex, previous)
        if not match:
            _logger.warning(f"The previous sequence '{previous}' does not match the expected format. Resetting to initial sequence.")            
            # Reset to initial sequence since previous does not match
            current_year = datetime.now(pytz.timezone('Europe/Zagreb')).year
            format_values = {
                'code': self.journal_id.code,
                'year': current_year,
                'seq': 1,
                'premises_label': premises_label,
                'register_label': register_label,
                'seq_length': 4,
                'year_length': 4,
                'year_end_length': 0,
                'month': 0,
            }
            format_str = '{code}-{year:0{year_length}d}-{seq:0{seq_length}d}/{premises_label}/{register_label}'
            _logger.debug(f"Reset sequence format: {format_str}, Format values: {format_values}")
            return format_str, format_values

        format_values = match.groupdict()
        # Convert 'seq' and 'year' to integers
        try:
            format_values['seq'] = int(format_values.get('seq', '0'))
        except ValueError:
            _logger.error(f"Invalid sequence number in '{previous}': seq='{format_values.get('seq')}'")
            raise ValidationError("Invalid sequence number format.")
        try:
            format_values['year'] = int(format_values.get('year', '0'))
        except ValueError:
            _logger.error(f"Invalid year in '{previous}': year='{format_values.get('year')}'")
            raise ValidationError("Invalid year format.")

        # Handle 'year_end' if it exists, else set to 0
        format_values['year_end'] = int(format_values.get('year_end', '0')) if 'year_end' in format_values else 0
        # Set lengths for dynamic formatting
        format_values['seq_length'] = 4  # Fixed to 4
        format_values['year_length'] = len(str(format_values['year']))
        format_values['year_end_length'] = len(str(format_values['year_end']))  # Ensure 'year_end_length' is always set
        # Add 'month' key with a default value
        format_values['month'] = 0  # Setting to 0 indicates that month is not used

        # Ensure the invoice is associated with a journal
        if not self.journal_id:
            _logger.error("Journal is not set for this invoice.")
            raise ValidationError(_("Journal is not set for this invoice."))
        # Get custom fields from the journal
        journal_code = self.journal_id.code

        if not premises_label:
            _logger.error("Business premises label is not set on the journal.")
            raise ValidationError("Business premises label is not set on the journal.")
        if not register_label:
            _logger.error("Register label is not set on the journal.")
            raise ValidationError(_("Register label is not set on the journal."))

        format_values['code'] = journal_code
        format_values['premises_label'] = premises_label
        format_values['register_label'] = register_label
        format_str = '{code}-{year:0{year_length}d}-{seq:0{seq_length}d}/{premises_label}/{register_label}'
        _logger.debug(f"Sequence format: {format_str}, Format values: {format_values}")
        return format_str, format_values

    @api.model
    def _deduce_sequence_number_reset(self, name):
        """
        Detect if the used sequence resets yearly, monthly or never.
        :param name: the sequence that is used as a reference to detect the resetting periodicity.
        """
        move_type = self.move_type if hasattr(self, 'move_type') else None
        # Add defensive checks for company_id and country_id - are these actually required?
        country_code = self.company_id.country_id.code if self.company_id and self.company_id.country_id else None
        if move_type not in ['out_invoice', 'out_refund'] or country_code != 'HR':
            return super()._deduce_sequence_number_reset(name)

        regex = r'^(?P<code>.*?)-(?P<year>\d{4})-(?P<seq>\d+)/(?P<premises_label>[^/]+)/(?P<register_label>[^/]+)$'
        match = re.match(regex, name or '')
        if match:
            return 'year'
        return super()._deduce_sequence_number_reset(name)
