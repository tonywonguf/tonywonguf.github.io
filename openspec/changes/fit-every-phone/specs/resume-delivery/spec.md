## ADDED Requirements

### Requirement: The resume on a phone
On a device that a finger controls, the resume window SHALL show the pictures of the pages and no PDF frame. A page SHALL have the full width of the window. A tap or two fingers SHALL make the page larger at that place, and the bar SHALL stay in its place. A device with a mouse and a PDF viewer SHALL show the PDF as before.

#### Scenario: Read the resume with a thumb
- **WHEN** a visitor opens the resume on a phone and taps the page
- **THEN** the page gets larger at the tapped place, and the visitor can move it in each direction
- **AND** a second tap shows the full width again
- **AND** Close is visible all the time

### Requirement: A window that is tested with no resume on the site
The browser tests SHALL open the resume window with a made-up resume, also when the site has none. The made-up resume SHALL not be in the build of the site.

#### Scenario: No resume on the site
- **WHEN** the browser tests run and each variant has `"resume": null`
- **THEN** the tests of the resume window run on the sample page
- **AND** `dist/` has no file of the sample
