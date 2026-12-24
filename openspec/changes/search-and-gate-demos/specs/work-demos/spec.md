## ADDED Requirements

### Requirement: The search demo runs the real engine
The search demo SHALL use the exact search of miltoast, compiled from an unchanged checkout. The site SHALL serve the commit and the hash of the module.

#### Scenario: Same answer as brute force
- **WHEN** 200 queries run on 2,000 random points
- **THEN** each result has the same points in the same order as a full search in JavaScript

### Requirement: The gate demo uses the rule of harness-loop
The gate demo SHALL give the same p values and the same decision as the Rust code for the same cases and the same seed.

#### Scenario: Lucky fix
- **WHEN** a fix with no true effect wins some held-out cases by chance, and the Holm p value is 0.05 or more
- **THEN** the gate does not promote it

#### Scenario: Guard metric
- **WHEN** a fix has a significant gain and a guard metric drops by more than its noise band
- **THEN** the gate rejects the fix
