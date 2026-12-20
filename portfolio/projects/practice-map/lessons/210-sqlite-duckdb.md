<!-- lesson-meta: {"practicePrompt":"Sketch the café with two tills and a reporting laptop. Mark where each sale commits, how fresh the Tuesday report is, and what happens when the tills lose contact with one croissant left. Then choose a backup method and explain how you would test it.","checkPrompt":"Explain without looking how a SQLite WAL reader can see a steady snapshot while a sale commits, and why copying the main file can miss that sale. Distinguish the work DuckDB saves through column storage from the work it saves through vectorized execution, then name a requirement that would make you introduce a server."} -->
<!-- lesson-theory: {"problem":"A database in a file sounds like a smaller database server. That picture obscures which requests get cheaper, which kinds of work suit each engine and who can enforce a decision across devices.","model":"Embedding puts the engine inside the app; it does not determine how the engine stores or processes data. SQLite suits short transactions and targeted lookups, while DuckDB suits analysis across many rows. A shared authority becomes valuable when independent clients must agree before acting.","mechanics":"SQLite can use a barcode index to locate a row without scanning the table. In WAL mode a writer appends revised pages and a commit marker while each reader holds a boundary on the committed log. Checkpoints copy pages back as active snapshots permit. DuckDB can read just the columns a query needs. Its operators process batches of values to spread execution overhead across many rows. A shared service can serialize competing stock claims before confirming a sale.","pitfalls":["Assuming WAL allows multiple simultaneous SQLite writers","Holding a write transaction open while waiting for user input","Leaving a read transaction open long enough to impede checkpoint progress","Copying only the main file while committed changes remain in the WAL","Treating app-crash recovery as a guarantee against power-loss data loss","Confusing column storage with vectorized execution","Assuming independent processes can freely write the same DuckDB file","Expecting disconnected tills to enforce a shared stock limit without an allocation or reconciliation policy"],"whenNot":"This is a workload and coordination model, not a benchmark, a complete sync design or a guarantee about a particular storage device. Version-sensitive guidance is based on behavior documented by June 2024; December 2026 releases were not verified. Check DuckDB’s Concurrency guide and SQLite’s Write-Ahead Logging page and release notes for the versions you deploy."} -->

# A database in a file: SQLite and DuckDB for local-first apps

A café till has two jobs. At eight in the morning it needs to sell you a croissant, even if the internet is down. At closing time the owner wants to know how many croissants go unsold on rainy Tuesdays. Both jobs can run on the till itself, with a database in a file. Which database you’d pick depends on what it has to do between hearing the question and giving you an answer.

## Where did the server go?

With a database server, your app sends a request to another running program. That program might live across the ocean or on the very same laptop. Either way, it owns the database files and decides how to handle requests from its various customers.

SQLite and DuckDB are *embedded* databases. Your app loads the database engine as a library, much as it might load a library for decoding a photo. When the app asks a question in SQL, the language both databases understand, the engine runs inside the app’s own process. It can open a local file and get to work. There’s no separate database service to install, start or persuade to start again.

That changes the economics of a small request. Suppose the till looks up a product each time the cashier scans a barcode. A trip across a network could take considerably longer than the lookup itself. Inside the app, the trip is a function call. You can afford quite a few of those before it’s worth getting clever about combining them.

It also changes what happens when the café loses its connection. If the till keeps its working records locally, it can still ring up sales. Whether it can take a card payment is a separate question, of considerable interest to the queue.

## SQLite and the unfinished sale

A sale might involve adding a receipt, recording three items and reducing the stock count. Put those changes in one *transaction* and SQLite can make them an all-or-nothing proposition. If the app crashes halfway through, you don’t want the stock count to suggest that a croissant has left the building without a receipt.

SQLite stores ordinary tables as rows in tree-shaped structures divided into fixed-size chunks called *pages*. An index on the barcode gives it a short route to the right row. For the till’s daily diet of small lookups and changes, that’s a good fit.

Now the owner opens a sales report just as the cashier starts another sale. Should the cashier have to wait for the owner to finish reading?

SQLite has an optional mode called **write-ahead logging**, or WAL. In this mode, instead of immediately overwriting pages in the main database file, SQLite appends revised pages to a log alongside it. A commit marker in the log says, in effect, that a transaction is complete.

When the report starts reading, it remembers how far the committed log had got. For each page it needs, it can use the latest version up to that point, falling back to the main file if necessary. Meanwhile, the cashier’s sale can go into the log beyond that point. The report gets a consistent view. The cashier gets on with the sale.

Eventually a *checkpoint* copies changes back into the main file. It has to respect the views that active readers still need. A report that holds a read transaction open all afternoon can therefore keep the log growing. It’s possible to be a nuisance here without changing a single thing.

WAL lets readers and a writer make progress together. **SQLite still allows only one writer at a time per database.** Short writes can take turns quite happily. Start a write transaction and then wait for the customer to find a loyalty card, and you’ve put every other writer in that queue.

Two practical consequences matter before you trust the till with money. First, a committed sale may still be in the WAL. Copying just the main file while the app is running can leave sales behind. Use SQLite’s online backup API or another documented snapshot method, and test the restore.

Second, surviving an app crash and surviving a power cut are different promises. In WAL mode, SQLite’s `synchronous=NORMAL` setting can lose recent commits after power failure. `FULL` adds a log sync at each commit, asking the storage system to make those writes durable. That promise depends on the storage system honoring the request.

## DuckDB and the rainy Tuesdays

For the owner’s question, we’ll need records of how many croissants were baked and left over, plus the weather. No choice of database will extract unsold pastries from receipts alone.

Suppose the café has years of daily stock records for every product at every branch. The owner wants to compare average leftovers on wet and dry Tuesdays. We’re going to examine a lot of rows, but we need only a few facts from each. We can leave the supplier’s name and the manager’s increasingly terse notes about the oven well alone.

DuckDB stores table data by **column**. That lets it read the columns the question needs without hauling in all the others. Similar values stored together also tend to compress well. And if the café already exports records in Parquet, a column-oriented file format, DuckDB can query those files directly without first importing them into its own database.

Then there’s **vectorized execution**. Think about the instruction “Is this a Tuesday?” An engine working one row at a time might repeatedly pass a row from one operation to the next, checking the day, checking the product, updating a total. The bookkeeping around each little piece of arithmetic can cost more than the arithmetic.

DuckDB’s operators work on batches of values called vectors. One operation can check a batch of dates and pass along the positions that qualified. The next can use those positions to work on the corresponding quantities. The engine spreads the cost of organizing the work over many values, and the processor gets a chance to run tight, efficient loops.

Column storage saves work fetching data. Vectorized execution saves work processing it. You can have either without the other. Neither is much of a selling point when you already know the barcode and want one price.

## Who gets the last croissant?

For one till, I’d start with SQLite. I’d even run the Tuesday report there until I had a reason not to. An index that covers the few columns a report needs can make SQLite surprisingly competitive. Try the actual report on a realistic amount of data while somebody rings up sales.

If reports become expensive, the till can keep recording sales in SQLite while DuckDB analyzes a periodic export. The owner gets fast reports at the price of knowing only what was true at the last export. Put that time on the report.

Now give the café two tills. Each can work offline. Each has a perfectly consistent local record showing one croissant left. Each sells it.

Neither database has malfunctioned. **A transaction can protect a decision only where the competing claims meet.** If both tills must agree before promising the last pastry, give them a shared authority, perhaps a small service on the café’s own network. If they must also sell while disconnected from each other, the owner has to choose a policy: allocate stock to each till in advance, or accept occasional overselling and sort it out later.

Putting a live SQLite WAL database on a shared network drive won’t do. Its readers and writer rely on shared memory on the same machine. And DuckDB’s established embedded model supports concurrent writers within one process; don’t assume independent apps can all open the same file for writing.

That last detail is worth checking against the version you ship. I’m relying on behavior documented by June 2024 and can’t verify December 2026 changes. DuckDB’s *Concurrency* guide and SQLite’s *Write-Ahead Logging* page and release notes are the places to check for newer access options and WAL fixes.

A file beats a server when the app already has the data and the authority to do its work. A server earns its keep when independent clients need somewhere to agree. You can put that server in the café, and it might even use SQLite. The important purchase was a place to form one queue.

