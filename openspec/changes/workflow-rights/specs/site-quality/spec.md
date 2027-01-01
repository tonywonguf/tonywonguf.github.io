## ADDED Requirements

### Requirement: Rights of the workflow jobs
A job that runs packages SHALL have no right to publish the site and SHALL keep no token with write access or for a private repository on the disk. Each action and each tool that a workflow installs SHALL have a fixed version.

#### Scenario: A package of the build is bad
- **WHEN** a package in the build or in the browser tests of the deploy reads the rights of its job
- **THEN** it finds read access to the public repository only
