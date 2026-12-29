# resume-delivery Specification

## Purpose

One click from the hero to the resume, with versioned PDFs that carry their version in metadata.

## Requirements

### Requirement: Resume modal (G5)
The Resume button SHALL open a flush modal that shows the PDF and offers "Open in new tab" and "Download" (file name TonyWong_Resume.pdf).

#### Scenario: Download name
- **WHEN** the visitor uses Download
- **THEN** the download has the file name TonyWong_Resume.pdf

### Requirement: Versioned resumes (G5)
A manifest SHALL list each resume version (id, role, date, file), and each PDF SHALL carry title, subject = role and keywords = version id, with no local paths.

#### Scenario: Variant resume
- **WHEN** a variant names a resume version
- **THEN** its modal shows the PDF of that version

### Requirement: A site without a resume
If a variant has `"resume": null`, its page SHALL show no Resume button, no resume window and no link to a resume file.

#### Scenario: No resume
- **WHEN** a visitor opens a page of a variant without a resume
- **THEN** the page offers GitHub, LinkedIn and Email, and no resume
- **AND** the addresses of the removed files answer 404
