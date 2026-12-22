# role-variants Specification

## Purpose

A custom site per role type, reached only from the link inside a role resume.

## Requirements

### Requirement: One file per variant (G6)
Each variant SHALL be one JSON file with role id, slug, resume version, project order, hero line and About; adding a variant SHALL need only one new file.

#### Scenario: New variant file
- **WHEN** a new valid variant file is added
- **THEN** the build makes `/r/<slug>/` with that content

### Requirement: Hidden variant pages (G6)
Variant pages SHALL have `noindex` robots meta, SHALL NOT be in the sitemap or robots.txt, and SHALL NOT be linked from the main page.

#### Scenario: Main page links
- **WHEN** the main page HTML is read
- **THEN** it contains no variant slug
