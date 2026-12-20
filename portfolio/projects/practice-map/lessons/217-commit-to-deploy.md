<!-- lesson-meta: {"practicePrompt":"Sketch a delivery path for a small application, from a feature branch to a running deployment. Give the local check procedure a Make target, identify the CI inputs and mark where the source commit and built artifact acquire separate identities.","checkPrompt":"Explain Git's snapshot model, the difference between merge and rebase and what a successful CI run establishes. Describe why rebuilding a tested commit during deployment can still introduce uncertainty."} -->
<!-- lesson-theory: {"problem":"Teams often treat a branch name, a green CI result and a deployed application as interchangeable descriptions of a software version.","model":"Delivery is a chain of identities and recorded transformations. Git identifies recorded source history, Make expresses project procedures, CI performs selected checks and deployment connects a particular artifact to an environment. Each link has inputs the previous link may not capture.","mechanics":"Git stores content-addressed blobs, trees and commits. Branch references move as history develops. Merge joins histories while rebase creates replacement commits. Make expresses prerequisite relationships and command recipes. GitHub Actions runs event-driven jobs on runners. Deployment records can associate artifact digests with revisions and environments.","pitfalls":["Treating Git history as nothing but stored line edits","Rebasing shared work without coordinating","Assuming a branch name permanently identifies a revision","Forgetting phony declarations for command-like Make targets","Duplicating maintenance procedures separately in CI","Mistaking a green check for proof of correctness","Running untrusted contributions with unnecessary credentials","Rebuilding for production without tracking the resulting artifact"],"whenNot":"This is a delivery model rather than a complete release, supply-chain security or rollback policy. GitHub Actions details use a June 2024 baseline; verify current event behaviour, runner environments, permissions and repository protection settings."} -->

# From commit to deploy: Git, GitHub Actions and Make

A colleague asks which version of the application is running in production. You say, “The latest one.” Your colleague looks at the three commits made during lunch, the deployment that failed yesterday and the laptop from which somebody once fixed an emergency. It becomes apparent that “latest” is a surprisingly ambitious theory of time.

## Give the work an identity

Imagine saving a project by copying its entire directory each evening. Monday's directory contains Monday's project. Tuesday's contains Tuesday's.

It's wasteful, but there's a wonderful property to this arrangement: to understand Tuesday's project, you don't need to know which edits were made on Monday night.

Git's underlying model is closer to these snapshots than to a diary of line-by-line edits.

Git stores file contents in objects called *blobs*. A *tree* records names, modes and references to other objects, representing a directory. A *commit* refers to a root tree and records information including its parent commits, its message and authorship details.

The clever bit is how these objects get their names. Git computes an identifier from an object's type, size and contents using a cryptographic hash function. Identical file contents can be represented by the same blob, even if they appear under different filenames.

So Tuesday's snapshot needn't duplicate every unchanged file. A new commit can refer to existing objects. Git can also compress stored objects using differences between them, but that's a storage technique rather than the meaning of a commit.

The distinction becomes useful when something goes wrong. A commit identifies a particular recorded state and its place in history. It doesn't merely mean “apply these edits to whatever happens to be lying around.”

There is one important limitation: it identifies what Git recorded. Your uncommitted changes, a database on your laptop and today's response from a package server are not magically included.

## A branch weighs almost nothing

If you picture a branch as a second copy of the project, making twenty branches sounds extravagant.

A Git branch is essentially a movable name pointing to a commit. Make a new commit on your current branch and the name normally moves forward. The older commit remains in the history through the new commit's parent reference.

Suppose you and a colleague branch from the same commit. You fix the checkout page. Your colleague changes how prices are calculated. There are now two lines of development.

A merge can bring them together in a commit with both histories as parents. A rebase can instead replay your changes onto another starting point, creating new commits with new identities.

This is why rebasing a shared branch needs coordination. Other people's work may still refer to the old history. Making the diagram tidier has social consequences.

Teams choose branching models partly to decide *when* they'll discover disagreements.

Long-lived feature branches let people work independently for a while. They can also leave two reasonable designs quietly growing incompatible for weeks. Trunk-based development favours integrating small changes frequently into a shared main line, sometimes hiding unfinished features behind switches.

Neither arrangement makes incompatible changes compatible. It moves the meeting at which the incompatibility is introduced to its authors.

## A command you can agree on

Now suppose the checkout change is ready for review. How should someone establish that it works?

The project README says to install dependencies, run a formatter, start a test database and execute three test commands. One command mentions a directory renamed last spring.

Make offers a modest but powerful improvement: give the procedure a name.

A project might define a target called `check`, so a developer can type `make check`. That target could depend on targets called `lint` and `test`, each with its own recipe of commands.

Make was designed around a more interesting idea than command shortcuts. If an output file depends on some input files, Make can ordinarily decide whether to rebuild the output by comparing their modification times. Independent prerequisites may also be built in parallel when requested.

A test run, however, isn't usually a file you want to keep up to date. Targets such as `check` and `test` are commonly declared `.PHONY` in GNU Make, so an unfortunate file named `test` doesn't persuade Make that the testing has already happened.

The project now has a vocabulary for its own maintenance.

But naming a command doesn't make it reproducible. `make check` can still invoke different Python versions on two machines, download different dependencies or rely on an environment variable known only to one person's shell.

Reproducibility requires identifying the inputs as well as recording the instructions.

## Hire a particularly literal colleague

Continuous integration, or CI, is the practice of integrating changes regularly and checking that the combined project still meets agreed conditions.

GitHub Actions gives a repository a way to express automated work in workflow files. An event, such as a pull request, can trigger a workflow. Its jobs run on machines called runners, and the jobs contain steps that execute commands or reusable actions.

A useful workflow checks out the intended revision, prepares a specified environment, installs dependencies from a reviewed lockfile and runs `make check`.

Notice that the workflow doesn't need to invent a second testing procedure for the cloud. The same project command serves both developer and runner.

This makes CI an **executable contract**. A reviewer can inspect what “passes CI” actually means. The answer might be excellent. It might also turn out to be a spelling check performed on an empty directory.

A green tick means the configured work succeeded under the conditions in which it ran. Whether that is a condition of merging depends on repository rules. Whether the work was sufficient is still an engineering judgement.

And a runner executes code. For untrusted contributions, the permissions and secrets available to that code matter enormously. Check current GitHub Actions security guidance, event semantics and repository settings before granting privileges; the workflow model here uses a June 2024 baseline.

## Build once, know what arrived

There's a final gap between a checked commit and a running application.

Imagine CI builds a package, tests it and throws it away. The deployment system fetches the source and builds another package on a different machine.

Even with the same commit, differences in compilers, dependencies or build-time inputs can produce different results.

Where practical, build a deployable artifact once, test that artifact and promote it through environments. Record its identity, such as a content digest, alongside the source revision and deployment record. Keep environment-specific configuration explicit.

This doesn't guarantee a successful deployment. Production has real traffic, real data and a talent for finding things you didn't think to simulate. But it removes one uncomfortable uncertainty: whether the thing you shipped was the thing you examined.

Now revisit the colleague's question.

You can name the source commit, the checks it passed, the artifact those sources produced and the deployment that installed it. You can also say which parts, such as configuration, may have changed independently.

That's the journey from commit to deploy. Git remembers the work. Make names the procedure. CI enforces the chosen checks. Deployment records connect the result to a running system.

And lunch can once again be a meal rather than a unit of software versioning.
