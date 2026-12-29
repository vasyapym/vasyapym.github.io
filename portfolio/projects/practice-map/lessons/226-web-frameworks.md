<!-- lesson-meta: {"practicePrompt":"Trace a library borrowing request from its route through middleware, application logic and database writes. Introduce two simultaneous requests for the final copy, then design a migration that adds due dates without pretending existing loans already have them.","checkPrompt":"Explain what an ORM saves a developer from writing, how an N+1 query arises and why a check followed by a write can fail under concurrency. Describe one characteristic convenience of Django, Rails and Laravel."} -->
<!-- lesson-theory: {"problem":"Integrated web frameworks make common operations easy to express while hiding database work, processing order and conventions that can affect correctness.","model":"A batteries-included framework supplies both reusable machinery and a shared organization for a web application. It handles repeated infrastructure decisions, while the application and database must still enforce the domain's important rules. Convenience is most valuable when the resulting behavior remains inspectable.","mechanics":"Routing selects request-handling code. Ordered middleware processes requests and responses. ORMs translate object operations into database queries and can load related records in groups. Migrations record changes to database structure and sometimes data. Constraints, conditional updates or appropriately coordinated transactions protect invariants under competing writes. Framework hooks can trigger additional behavior around ordinary operations.","pitfalls":["Mistaking authentication for permission to perform a particular action","Assuming middleware order is irrelevant","Issuing a separate database query for every related record","Treating an ORM availability check as protection against concurrent writes","Assuming a generated migration understands historical business rules","Deploying incompatible schema and application changes together","Hiding consequential decisions inside distant callbacks","Assuming a built-in administration site is a finished public application"],"whenNot":"This comparison does not imply that integrated frameworks suit every workload or that any ORM supplies database-independent concurrency guarantees. The baseline is June 2024; check the deployed framework and database documentation for middleware defaults, migration behavior, transaction isolation and locking."} -->

# Batteries included: Django, Rails and Laravel compared

A library wants a website where readers can borrow books. By lunchtime, the programmer has discovered a need for accounts, passwords, database tables, forms, permission checks, email and a way for librarians to correct unfortunate mistakes. Django, Rails and Laravel begin with the cheerful assumption that somebody has needed a website before.

## What comes in the box

A web framework gives a program a structure for receiving requests and returning responses. A batteries-included framework goes further. It supplies answers to a considerable number of questions nobody has yet had the pleasure of asking.

How do URLs reach application code? Where do database credentials belong? How should a password be stored? How can the team change the database without conducting a small ceremony on every developer's laptop?

Django is associated with Python, Ruby on Rails with Ruby, and Laravel with PHP. All three provide substantial machinery for building database-backed web applications.

They also offer a social technology: a set of conventions that lets one programmer make reasonably good guesses about another programmer's intentions.

Give an experienced Rails developer a conventional Rails application, and they can go looking for the code that handles a loan without first interviewing its author. The corresponding pleasure exists in Django and Laravel.

That predictability is one of the batteries. It rarely gets a logo.

## Follow a book out of the building

A reader presses Borrow. The browser sends a request to the library's server.

The framework has to decide which application code should handle that combination of URL and HTTP method. This is routing.

Along the way, the request may pass through reusable processing stages called middleware. One might establish a session. Another might make the logged-in user available. Another might participate in protection against forged requests from other websites.

Middleware can sometimes return a response early. It can also act on the way out, perhaps adding a response header. Order matters: a stage that expects a session will be disappointed if the session machinery has not run yet.

The request eventually reaches application logic. Rails and Laravel commonly put request-handling actions in controllers. Django generally calls the corresponding request handler a view. Meanwhile, what Rails programmers call a view is closer to what Django programmers call a template.

There is no prize for settling the terminology. Find the code that makes the decision.

In this case, the decision is whether this reader may borrow this particular copy of the book.

Notice the word *particular*. The library might own six copies of the same novel. The database needs to distinguish the work, the physical copy and the loan. No routing convention will rescue a design that has accidentally lent out the abstract concept of literature.

## The database speaks through an interpreter

All three frameworks include an object-relational mapper, or ORM.

A relational database stores information in tables. Application code commonly deals in objects. The ORM describes relationships between the two and translates many ordinary operations into database queries.

Django has its model and QuerySet APIs. Rails has Active Record. Laravel has Eloquent. In all three, something like finding a reader's current loans can be expressed without writing the underlying SQL.

This is real convenience. It is also an invitation to forget that a conversation with another system is taking place.

Suppose the librarian opens a page listing current loans and the title of each book. The application retrieves a collection of loans. Then, while preparing each row of the page, it separately retrieves the related book.

One query for the list, followed by another for each entry. This is the celebrated *N+1 query problem*, celebrated chiefly by people who have just found it.

Each framework offers ways to load related records in advance, using joins or additional grouped queries as appropriate. The useful skill is recognizing when the innocent-looking act of reading an object property might involve a trip to the database.

There is a deeper trap at the borrowing desk. Two readers request the last available copy at almost the same moment. Both application processes check availability before either records a loan.

Both can obtain the answer yes.

An ORM does not automatically turn a sequence of sensible operations into one indivisible decision. An appropriate database constraint, a conditional update, or a transaction with suitable locking may be needed. The precise solution depends on the database and the way loans are represented.

The important rule belongs as close as practical to the place where competing writes meet.

## Changing yesterday's database

After launch, the library introduces due dates.

Changing the application model is only part of the job. There is already a database, possibly full of loans whose borrowers were never promised a particular return date.

A migration is a recorded step in the evolution of that database. It might add a column, create an index or transform existing information.

Django can derive many migration operations from changes in model definitions, comparing them with recorded migration state. Rails and Laravel commonly use generators to create migration files whose operations developers specify or refine.

None can decide what yesterday's borrowers agreed to.

A cautious rollout might initially permit an absent due date, deploy code that understands both situations, fill in old records according to an agreed policy, and only later require a due date where appropriate.

That sequence also helps when old and new versions of an application are running during the same deployment.

A migration file is an account of intended change. It is not a guarantee that the change will be quick, reversible or free of disruptive database locks.

## Three flavours of helpfulness

Django makes a particularly strong first impression when models are registered with its built-in administrative site. A library can acquire useful internal editing screens surprisingly early. Those screens are intended primarily for trusted management tasks; the public borrowing experience deserves its own design.

Rails leans famously into convention over configuration. Standard naming and resource-oriented routes let ordinary application code express a great deal with relatively little ceremony. The reward is greatest when an application shares the framework's expectations.

Laravel offers expressive conveniences around Eloquent, request handling, validation and queues, together with a service container that can assemble objects and their dependencies. Its facades offer concise access to services behind the scenes.

These are differences of emphasis. All three can be extended, all three can produce clear code, and all three can host a mystery in which nobody knows why an email was sent.

That last possibility is the price of magic. A model callback, observer or signal can cause work far from the line that appeared to save a record. Sometimes that is exactly the right abstraction. Sometimes it makes the most important business decision the hardest one to locate.

Choose conventions generously for ordinary plumbing. Be more demanding about visibility where money changes hands, permissions are granted or the last copy of a book leaves the building.

A good framework saves a developer from making the same uninteresting decision repeatedly. A good application makes its interesting decisions easy to find.
