## ADDED Requirements

### Requirement: A site without a resume
If a variant has `"resume": null`, its page SHALL show no Resume button, no resume window and no link to a resume file.

#### Scenario: No resume
- **WHEN** a visitor opens a page of a variant without a resume
- **THEN** the page offers GitHub, LinkedIn and Email, and no resume
- **AND** the addresses of the removed files answer 404
