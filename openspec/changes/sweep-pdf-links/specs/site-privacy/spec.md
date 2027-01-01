## ADDED Requirements

### Requirement: The sweep reads the text, links and metadata of a PDF
The leak sweep SHALL check the visible text, the link targets and the metadata of each PDF in the build output for a phone number, a street address and a local path.

#### Scenario: A call link in a resume
- **WHEN** a PDF in `dist/` has a link to a phone number, and the number is not in its visible text
- **THEN** the build fails
