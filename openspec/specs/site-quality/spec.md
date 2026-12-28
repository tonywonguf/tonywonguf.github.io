# site-quality Specification

## Purpose

Speed, accessibility and craft gates that every build must pass.

## Requirements

### Requirement: Performance budget (G9)
The main page SHALL have LCP under 1 s in Lighthouse, under 100 KB of JS (gzip) before three.js, and CLS 0.

#### Scenario: Lighthouse
- **WHEN** Lighthouse runs on the built main page
- **THEN** performance, accessibility, best practices and SEO are each 100 or as close as recorded

### Requirement: Keyboard and focus (G10)
Every control SHALL be reachable by keyboard with a visible focus ring, and dialogs SHALL trap focus while open.

#### Scenario: Tab order
- **WHEN** the visitor presses Tab from the top
- **THEN** focus moves through skip link, nav, hero actions, toggle, cards in order with a visible ring

### Requirement: Phones (G9)
On narrow screens the field SHALL use a lower resolution and the cards SHALL stay flat with a small lift.

#### Scenario: Phone width
- **WHEN** the viewport is 390 px wide
- **THEN** cards do not tilt and no horizontal scroll appears

### Requirement: Merge gate
Each pull request to `main` SHALL run the unit tests, the build, the browser tests in Chromium and WebKit, the speed gate and a mutation run on the changed files of `src/lib`.

#### Scenario: A check fails
- **WHEN** one of the checks fails on a pull request
- **THEN** its job is red and the log names the test, the limit or the mutant

### Requirement: Speed gate
The main page SHALL have 98 or more in each of the four Lighthouse scores on a phone, a largest paint under 1200 ms, a blocking time of 50 ms or less, a layout shift under 0.01 and a first load under 100 KB. Each value is the median of 3 runs.

#### Scenario: A page that is too heavy
- **WHEN** the first load has 100 KB or more
- **THEN** the speed gate fails and prints the size of each request

### Requirement: Mutation score
The tests of a changed logic file SHALL find 80 percent or more of its mutants. A mutant with a written reason counts as found.

#### Scenario: Weak tests
- **WHEN** the tests find less than 80 percent of the mutants
- **THEN** the job fails and prints the file, the line and the change of each survivor

### Requirement: Pictures for the review
Each pull request to `main` SHALL have pictures of the built page and a video from a WebKit iPhone, as a download of the workflow run. The job that makes them does not decide about the merge.

#### Scenario: A change to the page
- **WHEN** a pull request changes the page
- **THEN** a reviewer can see each screen and each press in the work section without a phone

### Requirement: Fast deploy
The deploy of a merge SHALL run the browser tests in parallel parts, and it SHALL stop when one of them fails.

#### Scenario: A browser test fails after a merge
- **WHEN** one part of the browser tests fails
- **THEN** the old page stays live
