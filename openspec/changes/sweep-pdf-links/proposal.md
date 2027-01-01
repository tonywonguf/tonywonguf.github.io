# The leak sweep reads the text, links and metadata of a PDF

## Why
The sweep looked only at the visible text of a PDF for a phone number or a local path. It did not look for a street address there, and it did not read link targets and metadata.

## What changes
- The sweep reads the visible text, the link targets and the metadata of each PDF, for a phone number, a street address and a local path.
- A call link (`tel:` or `sms:`) with a number is a phone number, in a page and in a PDF.
- The street address check knows names of more than one word, directions, numbered streets and short forms.
- `scripts/resume.mjs` stops when the LaTeX source has a call link with a number that it cannot remove.
- A year before "St. Name" or "Dr. Name" and the name Google Drive are not a street address. A phone number can have a dash or a leading "1.", and in the visible text of a PDF it can have no separator.
