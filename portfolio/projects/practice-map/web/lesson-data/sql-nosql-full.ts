import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A restaurant needs to know what’s in order 417, which order the kitchen should cook next, and how much it earned from soup last month. All three questions concern the same food. They make surprisingly different demands on a database."},
    ],
  },
  {
    heading: "What’s in 417?",
    blocks: [
      {"kind":"p","text":"Suppose you’re building the restaurant’s ordering system. An order has a number, a time, a status and a handful of items. Each item has a quantity and a price. So far, you could sketch the whole business on the back of a receipt. In fact, someone has."},
      {"kind":"p","text":"In PostgreSQL, you might make a table of orders and a table of order items. Each item carries the number of the order it belongs to. Give PostgreSQL a *foreign key* rule and it will reject an item that refers to a nonexistent order. You can also require a quantity to be a whole number, present and greater than zero."},
      {"kind":"p","text":"These rules are part of the *schema*: a description of the shape of the data and the promises you can count on. Even the little script someone writes on Sunday to import telephone orders has to keep those promises."},
      {"kind":"p","text":"To produce the receipt, you can use SQL, a language for asking questions of data. A *join* matches the order to its items by order number. You describe which records belong together; PostgreSQL works out how to find them."},
      {"kind":"p","text":"In MongoDB, a natural design is one document per order, with the items tucked inside it as a list. If you’ve seen JSON, you’ll recognise the family resemblance. Read the document and you have the receipt. A change to several fields within that one document can be made atomically: the change takes effect as a whole or not at all."},
      {"kind":"p","text":"There’s a good reason to put the items inside the order. They’re usually read together, they belong to that order, and even a fairly ambitious lunch party puts a practical limit on how many there’ll be. Putting every order a customer has ever placed inside the *customer* document would be a different proposition. That list gets longer for as long as the restaurant remains in business."},
      {"kind":"p","text":"MongoDB and Redis both get called *NoSQL*. So far this tells us about as much about Redis as knowing that two members of staff aren’t the chef."},
    ],
  },
  {
    heading: "Which order comes next?",
    blocks: [
      {"kind":"p","text":"Redis lets you store values under keys and do useful things with the values according to their type. Under a key like `order:417`, you could keep a *hash*, a collection of named fields such as status and table number. That’s handy if you know you want 417."},
      {"kind":"p","text":"The kitchen doesn’t. It wants the oldest order still waiting."},
      {"kind":"p","text":"That’s an *access pattern*: a question the application will ask repeatedly, with some idea of how it needs the answer delivered. Here we want one result, in a particular order, from a changing subset of the orders. We’ll ask again every time a cook becomes available."},
      {"kind":"p","text":"In Redis you could keep a *sorted set* under `kitchen:waiting`. Its members are order numbers, each with a numerical score representing when the order came in. Redis keeps the members in score order. A cook can take the lowest-scoring member out with one operation. If two cooks do this at once, they won’t both get the same entry."},
      {"kind":"p","text":"A small triumph, until a cook’s tablet dies just after taking the entry. The order is no longer waiting, and nobody knows to make it. A reliable handoff needs a way to track work taken but not finished and recover it if the cook never checks back in. Even a perfectly durable record of that removal would faithfully preserve the problem."},
    ],
  },
  {
    heading: "Who keeps the list up to date?",
    blocks: [
      {"kind":"p","text":"Back in PostgreSQL, you could ask for waiting orders, earliest first, and take the first one. MongoDB can answer the same question about order documents. With only a few orders, either database might quite reasonably inspect them all."},
      {"kind":"p","text":"Now imagine keeping years of receipts in the same database. To find lunch amid the archaeological record, you could give either database a compound *index* on status and then order time. Think of a second, much slimmer book of entries arranged first by status and, within each status, by time. The database can go to the start of ‘waiting’ and find the earliest entry there. If exact ties matter, add an order number as a final sorting rule and index field."},
      {"kind":"p","text":"The database maintains the index as orders arrive and change status. That costs space and work on writes. In return, you don’t have to remember to tell a second book that 417 is now soup in progress."},
      {"kind":"p","text":"The Redis sorted set was doing much the same job as that index. In our design, though, **the application owns the promise that the waiting list agrees with the orders**. If it changes a status and then fails before updating the list, the two can disagree. Redis has ways to group operations atomically within Redis. They don’t automatically cover a write to PostgreSQL as well."},
      {"kind":"p","text":"There’s a useful question to ask whenever someone shows you a wonderfully fast lookup: *Who did the work to make that answer ready, and what happens if they miss a turn?*"},
    ],
  },
  {
    heading: "How much did we earn from soup?",
    blocks: [
      {"kind":"p","text":"A month passes. Soup goes up in price. You join last month’s order items to today’s menu, multiply quantities by prices, and discover that raising prices has improved last month’s sales. The owner would like you to try this with rent."},
      {"kind":"p","text":"The price charged belongs on the order item. The current price belongs on the menu. They may have been identical at lunch, but they’re two different facts. Keeping both is sensible in a table, a document or a Redis hash."},
      {"kind":"p","text":"Now suppose the early MongoDB documents have a field called `price`. The first ordering app wrote a unit price there. The telephone import wrote the total for the line. Both wrote perfectly good numbers. For a quantity of one, every test passed."},
      {"kind":"p","text":"MongoDB lets documents in a collection have different shapes by default. You can also set validation rules, including requiring particular fields and types. PostgreSQL, for its part, lets you put flexible JSON data in a column. Neither product can infer what the person who wrote `price` meant."},
      {"kind":"p","text":"Flexibility is cheap when a new field, say `giftNote`, can be absent and everyone agrees what absence means. It gets expensive when every reader needs to know which version of the app wrote a record before it can interpret the contents. You can pay once to convert old records, or keep paying in reports, refunds and every new app that reads them. If nobody recorded which import produced which orders, you may have lost the information needed to convert them at all."},
    ],
  },
  {
    heading: "What would you open with?",
    blocks: [
      {"kind":"p","text":"For this restaurant, I’d start with PostgreSQL alone. The order and its items can be saved together in a transaction, the kitchen can use an indexed query, and there’ll be more questions like the one about soup. I’d design the cook’s claim as a separate, recoverable change of status. Merely finding the oldest order doesn’t reserve it."},
      {"kind":"p","text":"If most work revolved around reading and updating a whole order, with quite different details for catering, delivery and table service, I’d give MongoDB a serious look. If a busy kitchen display needed a fast, disposable copy of the waiting list, Redis would be a candidate once I’d measured the need and knew how to rebuild the list."},
      {"kind":"p","text":"Disposable is a choice about that copy, not a property of Redis. If Redis will hold the only copy of an order, check its persistence and replication settings against the failures you need to survive. For any of the three, consult the documentation for the version and service you actually run, and practise restoring your data. A successful lunch is a poor test of what survives a power cut."},
    ],
  },
];;
