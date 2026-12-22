# site-privacy Specification

## Purpose

Contacts that work for people but not for scrapers, no personal data leaks, and cookieless counts.

## Requirements

### Requirement: Email by script (G11)
The built HTML SHALL NOT contain the email address; a script SHALL build the mailto link.

#### Scenario: Scraper view
- **WHEN** the built HTML is searched for the address
- **THEN** there is no match

### Requirement: No leaks (G11)
The build output SHALL NOT contain a phone number, a street address, a local path, or image EXIF data.

#### Scenario: Sweep
- **WHEN** the leak sweep runs on dist/
- **THEN** it finds nothing

### Requirement: Cookieless analytics (G13)
GoatCounter SHALL load only when its site code in the config is not empty, and SHALL set no cookie.

#### Scenario: Empty code
- **WHEN** the code is empty
- **THEN** the page has no analytics script
