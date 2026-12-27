# About

## Important

## Skills

* Always load when needed and use `hallmark`, `Taste-skills` skills.


## Frontend / Backend Sync

* Whenever a new field is added to a backend model or database entity that is surfaced in the frontend (e.g. settings panels), it must also be handled in the corresponding frontend component so the two stay in sync. This is a convention/reminder only — there is no automatic syncing mechanism; the frontend enumerates fields explicitly.

## Planning/Spec-ing

Always Use Tracer bullets approach for creating specs

> Use Tracer bullets comes from the Pragmatic Programmer. When building systems, you want to write code that gets you feedback as quickly as possible. Tracer bullets are small slices of functionality that go through all layers of the system, allowing you to test and validate your approach early. This helps in identifying potential issues and ensures that the overall architecture is sound before investing significant time in development.

create specs in `specs/`. Maintain a PROGRESS.md file to track the progress of the implementation phases.

### Before starting work
* Always in plan mode to make a plan
* After get the plan, make sure you Write the plan to `.agents/tasks/PLAN.md` 
* The plan should be a detailed implementation plan and the reasoning behind them, as well as tasks broken down.
* If the task require external knowledge or certain package, also research to get latest knowledge (Use Task tool for research)
* Don't over plan it, always think MVP.
* Once you write the plan, firstly ask me to review it. Do not continue until I approve the plan.

### While implementing
* You should update the plan as you work.
* After you complete tasks in the plan, you should update and append detailed descriptions of the changes you made, so following tasks can be easily hand over to other engineers.

## Implementation Guidelines

* Create a new branch before working on a new feature/spec (branch name patterns: feat/, fix/, just like conventional commit pre-fixes)
* Reconcile the spec and log the progress after each phase of development
* Commit after each meaningful phase
* Commit the spec before the development commits
* Use comments only when necessary to explain "why?" not "how?", how must be clear from the code itself


## Development Details

### Guidelines for writing good code for a developer
0. Please Do-not Generate patch Fix, always Generate Root Fix Only!
1. Choose clean code over clever code.
2. Write object oriented code as much as possible.
3. Keep function sizes small, ideally 10 lines.
4. Try and keep files between 100 and 300 lines.
5. Don't keep too many files in a folder or module. Try and keep it under 15.
6. Avoid abbreviations.
7. Use standard API as much as possible.
8. Reuse. Write as little code as possible.
9. Use the project's design system or existing UI component library for UI styling.
10. Always write tests, and make sure they work.
11. Build the minimum working app, then iterate towards your goals.
12. Keep the verbosity low in new changes (inline comments, docstrings, etc.).
    Explain only what's absolutely needed in inline comments.
    Actual changes explanation can be part of the commit message.

## Regression tests

* When we fix a bug, add at the very least a Unit test, and verify before/after by temp revert of fix to make sure the test tests what is intended
* For bigger features/workflows, e2e playwright tests are a must.
* also use agent-browser to test in the browser

## Another Details

## Commit or PR Style

### Pull Requests

* The canonical repo is <organization>/<repository> (git remote upstream). fork (origin) entirely.
* Branch off upstream/develop (run git fetch upstream develop first), not local/fork develop - the fork's develop is often stale and inflates the diff.
* Push the feature branch to upstream (<organization>/<repository>) and raise the PR there: gh pr create --repo <organization>/<repository> --base develop .... Set gh repo set-default <organization>/<repository> so this is the default.
* Before raising, sanity-check the diff is only your files: git diff --stat upstream/develop..<branch>. A huge diff means you based on or targeted the wrong (fork) develop - fix the base before opening the PR.
* Raise PR always against the develop branch
* Keep pull request descriptions stupid simple

## Some formats:
* h2 Problem (1-2 sentences), h2 Solution: good for bugs, etc.
* h2 Why? h2 What? h2 How?: good for new features and enhancements