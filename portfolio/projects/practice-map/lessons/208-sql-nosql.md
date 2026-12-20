<!-- lesson-meta: {"practicePrompt":"Sketch order 417 with two soups and a sandwich. Show how you’d find the oldest waiting order in each database, then mark what must change when a cook claims it and what you’d do if the tablet died immediately afterwards.","checkPrompt":"Without looking, explain who keeps a compound index and a Redis sorted set in agreement with order status in the designs above. Give an example of a schema change that’s cheap and one that could make an old receipt impossible to interpret."} -->
<!-- lesson-theory: {"problem":"SQL versus NoSQL sounds like a choice between rigid tables and flexible records. That distinction hides how differently databases organise the work of answering a question and keeping the answer correct.","model":"A schema is a set of promises about what stored facts mean and which values are allowed. An access pattern describes what the application repeatedly needs to find or change. A design assigns responsibility for keeping those promises and doing the work that makes common answers easy to retrieve.","mechanics":"PostgreSQL can enforce relationships with foreign keys and combine rows with joins. MongoDB can embed an order’s items and apply an atomic update within the document. A compound index on status and time can locate the earliest waiting order, and the database maintains it on writes. A Redis sorted set can rank waiting order numbers by arrival time and remove the lowest-scoring entry atomically. The application must coordinate that set with any separately stored order status and provide recovery for abandoned work.","pitfalls":["Assuming NoSQL databases share a data model.","Embedding a list that can grow for the lifetime of a customer.","Treating a successful lookup as a reservation.","Mistaking atomic removal from a queue for reliable completion of a job.","Maintaining a second copy of an answer without a repair plan.","Using today’s menu price to calculate historical sales.","Allowing one field to acquire two meanings without recording which applies.","Assuming that a database’s name tells you which writes will survive a failure."],"whenNot":"This is a design exercise, not a performance ranking or a guarantee about any deployment. The examples don’t establish that a restaurant needs multiple databases or that Redis must be a cache. December 2026 release details and hosted-service defaults haven’t been verified; check the documentation and configuration of the deployed version before relying on validation, persistence or replication behaviour."} -->

# SQL and NoSQL: PostgreSQL, MongoDB and Redis walk into a query

A restaurant needs to know what’s in order 417, which order the kitchen should cook next, and how much it earned from soup last month. All three questions concern the same food. They make surprisingly different demands on a database.

## What’s in 417?

Suppose you’re building the restaurant’s ordering system. An order has a number, a time, a status and a handful of items. Each item has a quantity and a price. So far, you could sketch the whole business on the back of a receipt. In fact, someone has.

In PostgreSQL, you might make a table of orders and a table of order items. Each item carries the number of the order it belongs to. Give PostgreSQL a *foreign key* rule and it will reject an item that refers to a nonexistent order. You can also require a quantity to be a whole number, present and greater than zero.

These rules are part of the *schema*: a description of the shape of the data and the promises you can count on. Even the little script someone writes on Sunday to import telephone orders has to keep those promises.

To produce the receipt, you can use SQL, a language for asking questions of data. A *join* matches the order to its items by order number. You describe which records belong together; PostgreSQL works out how to find them.

In MongoDB, a natural design is one document per order, with the items tucked inside it as a list. If you’ve seen JSON, you’ll recognise the family resemblance. Read the document and you have the receipt. A change to several fields within that one document can be made atomically: the change takes effect as a whole or not at all.

There’s a good reason to put the items inside the order. They’re usually read together, they belong to that order, and even a fairly ambitious lunch party puts a practical limit on how many there’ll be. Putting every order a customer has ever placed inside the *customer* document would be a different proposition. That list gets longer for as long as the restaurant remains in business.

MongoDB and Redis both get called *NoSQL*. So far this tells us about as much about Redis as knowing that two members of staff aren’t the chef.

## Which order comes next?

Redis lets you store values under keys and do useful things with the values according to their type. Under a key like `order:417`, you could keep a *hash*, a collection of named fields such as status and table number. That’s handy if you know you want 417.

The kitchen doesn’t. It wants the oldest order still waiting.

That’s an *access pattern*: a question the application will ask repeatedly, with some idea of how it needs the answer delivered. Here we want one result, in a particular order, from a changing subset of the orders. We’ll ask again every time a cook becomes available.

In Redis you could keep a *sorted set* under `kitchen:waiting`. Its members are order numbers, each with a numerical score representing when the order came in. Redis keeps the members in score order. A cook can take the lowest-scoring member out with one operation. If two cooks do this at once, they won’t both get the same entry.

A small triumph, until a cook’s tablet dies just after taking the entry. The order is no longer waiting, and nobody knows to make it. A reliable handoff needs a way to track work taken but not finished and recover it if the cook never checks back in. Even a perfectly durable record of that removal would faithfully preserve the problem.

## Who keeps the list up to date?

Back in PostgreSQL, you could ask for waiting orders, earliest first, and take the first one. MongoDB can answer the same question about order documents. With only a few orders, either database might quite reasonably inspect them all.

Now imagine keeping years of receipts in the same database. To find lunch amid the archaeological record, you could give either database a compound *index* on status and then order time. Think of a second, much slimmer book of entries arranged first by status and, within each status, by time. The database can go to the start of ‘waiting’ and find the earliest entry there. If exact ties matter, add an order number as a final sorting rule and index field.

The database maintains the index as orders arrive and change status. That costs space and work on writes. In return, you don’t have to remember to tell a second book that 417 is now soup in progress.

The Redis sorted set was doing much the same job as that index. In our design, though, **the application owns the promise that the waiting list agrees with the orders**. If it changes a status and then fails before updating the list, the two can disagree. Redis has ways to group operations atomically within Redis. They don’t automatically cover a write to PostgreSQL as well.

There’s a useful question to ask whenever someone shows you a wonderfully fast lookup: *Who did the work to make that answer ready, and what happens if they miss a turn?*

## How much did we earn from soup?

A month passes. Soup goes up in price. You join last month’s order items to today’s menu, multiply quantities by prices, and discover that raising prices has improved last month’s sales. The owner would like you to try this with rent.

The price charged belongs on the order item. The current price belongs on the menu. They may have been identical at lunch, but they’re two different facts. Keeping both is sensible in a table, a document or a Redis hash.

Now suppose the early MongoDB documents have a field called `price`. The first ordering app wrote a unit price there. The telephone import wrote the total for the line. Both wrote perfectly good numbers. For a quantity of one, every test passed.

MongoDB lets documents in a collection have different shapes by default. You can also set validation rules, including requiring particular fields and types. PostgreSQL, for its part, lets you put flexible JSON data in a column. Neither product can infer what the person who wrote `price` meant.

Flexibility is cheap when a new field, say `giftNote`, can be absent and everyone agrees what absence means. It gets expensive when every reader needs to know which version of the app wrote a record before it can interpret the contents. You can pay once to convert old records, or keep paying in reports, refunds and every new app that reads them. If nobody recorded which import produced which orders, you may have lost the information needed to convert them at all.

## What would you open with?

For this restaurant, I’d start with PostgreSQL alone. The order and its items can be saved together in a transaction, the kitchen can use an indexed query, and there’ll be more questions like the one about soup. I’d design the cook’s claim as a separate, recoverable change of status. Merely finding the oldest order doesn’t reserve it.

If most work revolved around reading and updating a whole order, with quite different details for catering, delivery and table service, I’d give MongoDB a serious look. If a busy kitchen display needed a fast, disposable copy of the waiting list, Redis would be a candidate once I’d measured the need and knew how to rebuild the list.

Disposable is a choice about that copy, not a property of Redis. If Redis will hold the only copy of an order, check its persistence and replication settings against the failures you need to survive. For any of the three, consult the documentation for the version and service you actually run, and practise restoring your data. A successful lunch is a poor test of what survives a power cut.

