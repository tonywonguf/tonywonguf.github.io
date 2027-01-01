# Each job gets only the rights that it needs

## Why
Each job of the deploy had the rights to publish the site, also the jobs that only build and test. The prgate job kept two tokens on the disk while it ran tools from package registries, and two of these tools had no fixed version. The actions had a tag as their version, and a tag can move.

## What changes
- In `pages.yml`, only the job `deploy` can publish. The other jobs can only read.
- In `prgate.yml`, the checkouts keep no token on the disk, and the tools have fixed versions and run no install scripts.
- Each action in the workflows has a fixed commit. The comment gives the version. An action can still use another action by its tag (`upload-pages-artifact` does).
- `test/unit/ci.test.js` checks these rules.
