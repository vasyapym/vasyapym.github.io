import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A library wants a website where readers can borrow books. By lunchtime, the programmer has discovered a need for accounts, passwords, database tables, forms, permission checks, email and a way for librarians to correct unfortunate mistakes. Django, Rails and Laravel begin with the cheerful assumption that somebody has needed a website before."},
    ],
  },
  {
    heading: "What comes in the box",
    blocks: [
      {"kind":"p","text":"A web framework gives a program a structure for receiving requests and returning responses. A batteries-included framework goes further. It supplies answers to a considerable number of questions you have not yet had the pleasure of asking."},
      {"kind":"p","text":"How do URLs reach application code? Where do database credentials belong? How should a password be stored? How can the team change the database without conducting a small ceremony on every developer's laptop?"},
      {"kind":"p","text":"Django is associated with Python, Ruby on Rails with Ruby, and Laravel with PHP. All three provide substantial machinery for building database-backed web applications."},
      {"kind":"p","text":"They also offer a social technology: a set of conventions that lets one programmer make reasonably good guesses about another programmer's intentions."},
      {"kind":"p","text":"Give an experienced Rails developer a conventional Rails application, and they can go looking for the code that handles a loan without first interviewing its author. The corresponding pleasure exists in Django and Laravel."},
      {"kind":"p","text":"That predictability is one of the batteries. It rarely gets a logo."},
    ],
  },
  {
    heading: "Follow a book out of the building",
    blocks: [
      {"kind":"p","text":"A reader presses Borrow. The browser sends a request to the library's server."},
      {"kind":"p","text":"The framework has to decide which application code should handle that combination of URL and HTTP method. This is routing."},
      {"kind":"p","text":"Along the way, the request may pass through reusable processing stages called middleware. One might establish a session. Another might make the logged-in user available. Another might participate in protection against forged requests from other websites."},
      {"kind":"p","text":"Middleware can sometimes return a response early. It can also act on the way out, perhaps adding a response header. Order matters: a stage that expects a session will be disappointed if the session machinery has not run yet."},
      {"kind":"p","text":"The request eventually reaches application logic. Rails and Laravel commonly put request-handling actions in controllers. Django generally calls the corresponding request handler a view. Meanwhile, what Rails programmers call a view is closer to what Django programmers call a template."},
      {"kind":"p","text":"There is no prize for settling the terminology. Find the code that makes the decision."},
      {"kind":"p","text":"In this case, the decision is whether this reader may borrow this particular copy of the book."},
      {"kind":"p","text":"Notice the word *particular*. The library might own six copies of the same novel. The database needs to distinguish the work, the physical copy and the loan. No routing convention will rescue a design that has accidentally lent out the abstract concept of literature."},
    ],
  },
  {
    heading: "The database speaks through an interpreter",
    blocks: [
      {"kind":"p","text":"All three frameworks include an object-relational mapper, or ORM."},
      {"kind":"p","text":"A relational database stores information in tables. Application code commonly deals in objects. The ORM describes relationships between the two and translates many ordinary operations into database queries."},
      {"kind":"p","text":"Django has its model and QuerySet APIs. Rails has Active Record. Laravel has Eloquent. In all three, you can express something like finding a reader's current loans without writing the underlying SQL yourself."},
      {"kind":"p","text":"This is real convenience. It is also an invitation to forget that a conversation with another system is taking place."},
      {"kind":"p","text":"Suppose the librarian opens a page listing current loans and the title of each book. The application retrieves a collection of loans. Then, while preparing each row of the page, it separately retrieves the related book."},
      {"kind":"p","text":"One query for the list, followed by another for each entry. This is the celebrated *N+1 query problem*, celebrated chiefly by people who have just found it."},
      {"kind":"p","text":"Each framework offers ways to load related records in advance, using joins or additional grouped queries as appropriate. The useful skill is recognizing when the innocent-looking act of reading an object property might involve a trip to the database."},
      {"kind":"p","text":"There is a deeper trap at the borrowing desk. Two readers request the last available copy at almost the same moment. Both application processes check availability before either records a loan."},
      {"kind":"p","text":"Both can obtain the answer yes."},
      {"kind":"p","text":"An ORM does not automatically turn a sequence of sensible operations into one indivisible decision. You might need an appropriate database constraint, a conditional update, or a transaction with suitable locking. The precise solution depends on the database and the way loans are represented."},
      {"kind":"p","text":"The important rule belongs as close as practical to the place where competing writes meet."},
    ],
  },
  {
    heading: "Changing yesterday's database",
    blocks: [
      {"kind":"p","text":"After launch, the library introduces due dates."},
      {"kind":"p","text":"Changing the application model is only part of the job. There is already a database, possibly full of loans whose borrowers were never promised a particular return date."},
      {"kind":"p","text":"A migration is a recorded step in the evolution of that database. It might add a column, create an index or transform existing information."},
      {"kind":"p","text":"Django can derive many migration operations from changes in model definitions, comparing them with recorded migration state. Rails and Laravel commonly use generators to create migration files whose operations developers specify or refine."},
      {"kind":"p","text":"None can decide what yesterday's borrowers agreed to."},
      {"kind":"p","text":"A cautious rollout might initially permit an absent due date, deploy code that understands both situations, fill in old records according to an agreed policy, and only later require a due date where appropriate."},
      {"kind":"p","text":"That sequence also helps when old and new versions of an application are running during the same deployment."},
      {"kind":"p","text":"A migration file is an account of intended change. It is not a guarantee that the change will be quick, reversible or free of disruptive database locks."},
    ],
  },
  {
    heading: "Three flavours of helpfulness",
    blocks: [
      {"kind":"p","text":"Django makes a particularly strong first impression when you register models with its built-in administrative site. A library can acquire useful internal editing screens surprisingly early. Those screens are intended primarily for trusted management tasks; the public borrowing experience deserves its own design."},
      {"kind":"p","text":"Rails leans famously into convention over configuration. Standard naming and resource-oriented routes let ordinary application code express a great deal with relatively little ceremony. The reward is greatest when your application shares the framework's expectations."},
      {"kind":"p","text":"Laravel offers expressive conveniences around Eloquent, request handling, validation and queues, together with a service container that can assemble objects and their dependencies. Its facades offer concise access to services behind the scenes."},
      {"kind":"p","text":"These are differences of emphasis. All three can be extended, all three can produce clear code, and all three can host a mystery in which nobody knows why an email was sent."},
      {"kind":"p","text":"That last possibility is the price of magic. A model callback, observer or signal can cause work far from the line that appeared to save a record. Sometimes that is exactly the right abstraction. Sometimes it makes the most important business decision the hardest one to locate."},
      {"kind":"p","text":"Choose conventions generously for ordinary plumbing. Be more demanding about visibility where money changes hands, permissions are granted or the last copy of a book leaves the building."},
      {"kind":"p","text":"A good framework saves you from making the same uninteresting decision repeatedly. A good application makes its interesting decisions easy to find."},
    ],
  },
];;
