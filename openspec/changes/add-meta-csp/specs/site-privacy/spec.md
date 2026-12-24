## ADDED Requirements

### Requirement: Content security policy
Each built page SHALL have a CSP meta tag before its first script that allows only this origin, the hashes of the inline scripts and the set analytics site.

#### Scenario: Injected script
- **WHEN** a script adds an inline script to a page
- **THEN** the browser does not run it

#### Scenario: Normal visit
- **WHEN** a visitor opens a page
- **THEN** the browser blocks nothing
