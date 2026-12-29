<!-- lesson-meta: {"practicePrompt":"Sketch the sales table twice: once as PostgreSQL rows with a ticket ID index, once as ClickHouse columns sorted by sale time and then ticket ID. For each SQL query in the lesson, mark what each database can skip. Reverse the ClickHouse sort keys and explain which question just got easier and which got harder.","checkPrompt":"Without looking, explain how a report can see an available seat that a competing buyer fails to claim. Then explain why a query that reads every sale can still benefit from columnar storage, sorting and compression."} -->
<!-- lesson-theory: {"problem":"The same SQL can ask two databases for identical results while making them do radically different amounts of work. Fast access to a record can also be mistaken for a guarantee that two buyers cannot claim it.","model":"Ask which rows the job needs, which fields it needs from those rows and what must remain true while other people write. OLTP often needs a few complete records and coordinated changes; OLAP often needs a few fields from many records. Physical layout determines what can be skipped, while transaction rules determine what readers can see and writers can claim.","mechanics":"PostgreSQL can follow a B-tree index to a row stored on a table page. MVCC gives ordinary reads a snapshot of row versions, and vacuum reclaims space once obsolete versions are no longer needed. At Read Committed, a competing conditional update can wait and recheck its condition after the first writer commits. MergeTree sorts each data part and uses a sparse primary index to skip granules. Columnar reads omit unused fields, and repeated or nearby values can compress well enough to offset decoding costs.","pitfalls":["Reading availability and then claiming a seat without rechecking availability in the write.","Treating an MVCC snapshot as a reservation or assuming competing writes never wait.","Assuming a MergeTree primary key enforces uniqueness.","Expecting a lookup on the second sort key to be as selective as one on the first.","Assuming a short SELECT list makes a PostgreSQL table scan read only those fields from storage.","Treating compression as free or assuming every column compresses equally well.","Adding an analytics copy without handling delayed, missing or replayed sales.","Benchmarking reports in isolation when the real concern is their effect on booking latency."],"whenNot":"This compares conventional PostgreSQL heap tables with ClickHouse MergeTree tables, not every storage engine, index design or workload. It does not claim either product always wins or that a separate analytics database is necessary. Product behaviour uses a June 2024 knowledge baseline; verify current ClickHouse transaction guarantees for the deployed version, engine and configuration."} -->

# Rows and columns: PostgreSQL and ClickHouse answer different questions

A theatre has one seat left for Friday night. Two people click Buy. Meanwhile, upstairs, someone wants to know how much money every theatre in the chain has taken since opening day. Both jobs involve the same tickets. Only one of them can tolerate a brief period during which two people believe they’re going to see *Hamlet*.

## The box office has a deadline

The first job is an example of **online transaction processing**, or OLTP. A transaction is a group of operations that succeed or fail together. The box office needs to claim a seat and record a sale. If recording the sale fails, the seat should go back on the market.

The second job is **online analytical processing**, or OLAP. Here the database might examine years of sales to produce a result small enough to fit on a napkin.

The interesting difference is what counts as wasted work. At the box office, examining other people’s tickets is a waste. Upstairs, examining everybody’s tickets is practically the job description. What’s wasteful is reading everybody’s seat number.

That distinction goes a long way towards explaining the design of PostgreSQL and ClickHouse. First, though, we owe two people an answer about Friday.

## How to sell a seat once

Suppose a PostgreSQL table has one row per seat per performance, with a database constraint that keeps that combination unique. An available seat has no booking ID. Inside a transaction, the box office tries this:

```sql
UPDATE seats
SET booking_id = 731
WHERE performance_id = 42
  AND seat_label = 'B12'
  AND booking_id IS NULL;
```

If the update claims one row, the application records the sale and commits the transaction. If it claims none, it mustn’t issue a ticket.

At PostgreSQL’s default isolation level, Read Committed, a second buyer trying the same update with a different booking ID may have to wait. If the first transaction commits, PostgreSQL checks the second buyer’s condition again against the updated row. B12 now has a booking ID. The second update claims nothing.

That little `IS NULL` does real work. Reading the seat’s availability first and then unconditionally writing a booking ID would leave a gap in which the answer could go out of date.

Now suppose someone runs a seating report while the first buyer’s transaction is still open. Must the report wait too?

Usually, no. PostgreSQL uses **multiversion concurrency control**, or MVCC. An update creates a new version of a row. An ordinary `SELECT` gets a *snapshot*: rules for deciding which versions it can see. At Read Committed, each statement gets a fresh snapshot. A report that starts before the booking commits can still see the old, available B12, even if it reaches that row after the commit.

So the report can quite correctly say B12 was available, while the second buyer quite correctly fails to get it. **A snapshot is an observation, not a reservation.**

Keeping old versions costs space. Once no relevant snapshot needs them, PostgreSQL’s vacuum machinery can reclaim space for reuse. A long-running report can delay that cleanup. Upstairs and downstairs have found a way to inconvenience each other after all.

## One ticket, please

Consider a sales table with a ticket ID, sale time, theatre ID, amount paid, seat label and plenty of other details. A customer has lost a ticket.

```sql
SELECT *
FROM sales
WHERE ticket_id = 731;
```

In a conventional PostgreSQL table, the fields of a row generally live together on a storage page. With a unique B-tree index on `ticket_id`, PostgreSQL can follow the index to the row’s location, visit the table and check that the row version is visible. Having found the ticket, it has most or all of what it needs close at hand.

Now run exactly that SQL on a ClickHouse table using its common MergeTree engine. Suppose the table is sorted by `(sold_at, ticket_id)`.

Each batch of data written as a *part* is sorted in that order. Within a part, ClickHouse stores values from each column together. Its primary index is typically *sparse*: it records key values at intervals, helping the engine skip stretches of rows called granules.

The catch is the order of the keys. Imagine looking for a surname in a directory alphabetised first by town, then by surname. Without the town, quite a bit of reading may lie ahead.

Likewise, without a sale time, ClickHouse may have to scan much of the ticket ID column to locate ticket 731. And a MergeTree primary key, unlike a PostgreSQL primary key, **doesn’t enforce uniqueness**.

Put `ticket_id` first in the sort order and the lookup can get much cheaper. That also gives up the lovely arrangement by time that made it easy to skip whole stretches of history when someone asked about last weekend.

## Every ticket, please

Upstairs would like the gross value of all recorded sales, grouped by theatre. Assume one currency.

```sql
SELECT theatre_id, SUM(paid_cents)
FROM sales
GROUP BY theatre_id;
```

On a wide PostgreSQL table, a sequential scan brings in pages containing seat labels, ticket IDs and all manner of things the calculation will politely ignore. Selecting just two columns saves work, but it doesn’t make the other fields disappear from those pages.

ClickHouse can read the two columns it needs and leave the others alone. It can also process batches of values at a time. And the values have had an interesting journey to the processor.

Imagine a stretch of the theatre ID column:

```text
17  17  17  17  17  23  23  23
```

One way to encode that sequence is “five 17s, three 23s”. That’s run-length encoding, an illustration rather than a claim about which codec ClickHouse will use. Even when sales from different theatres are jumbled together, a small set of repeating IDs gives a compressor useful patterns. Consecutive timestamps in time order offer another opportunity: the gaps between them may take fewer bits to express than the timestamps themselves.

Putting like values together makes those patterns easier to exploit. The actual savings depend on the data, its order and the codec. Decompression spends processor time, but fetching fewer bytes from storage can save more time than decoding them costs.

Notice that **sorting and compression can help even when the query skips no rows at all**.

## Do we need two databases?

Quite possibly not. PostgreSQL can run the totals query in parallel. An index containing both required columns may even let it answer from the index alone, provided enough table pages are marked as having rows visible to everyone. For a busy box office with a modest reporting workload, try the report there first.

If broad scans start competing with ticket sales, a separate ClickHouse copy may earn its keep. Then upstairs acquires a new question: *Up to what time are these totals complete?* A delayed or replayed batch of sales can make a beautifully fast answer wrong. Gap detection and double-counting prevention must be settled before the dashboard can be trusted.

The product details here use a June 2024 baseline. I couldn’t verify December 2026 changes to ClickHouse transaction support; before relying on it for booking guarantees, check the official ClickHouse **Transactional (ACID) support** documentation for the specific version, engine and deployment.

For performance, take both queries to a realistically sized copy of the data. Inspect the plans and how much each engine actually reads. Then run the report while the box office is busy. The most revealing number may be how long it now takes to sell B12.

