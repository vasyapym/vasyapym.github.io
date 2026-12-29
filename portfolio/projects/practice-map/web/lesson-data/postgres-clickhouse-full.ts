import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A theatre has one seat left for Friday night. Two people click Buy. Meanwhile, upstairs, someone wants to know how much money every theatre in the chain has taken since opening day. Both jobs involve the same tickets. Only one of them can tolerate a brief period during which two people believe they’re going to see *Hamlet*."},
    ],
  },
  {
    heading: "The box office has a deadline",
    blocks: [
      {"kind":"p","text":"The first job is an example of **online transaction processing**, or OLTP. A transaction is a group of operations that succeed or fail together. The box office needs to claim a seat and record a sale. If recording the sale fails, the seat should go back on the market."},
      {"kind":"p","text":"The second job is **online analytical processing**, or OLAP. Here the database might examine years of sales to produce a result small enough to fit on a napkin."},
      {"kind":"p","text":"The interesting difference is what counts as wasted work. At the box office, examining other people’s tickets is a waste. Upstairs, examining everybody’s tickets is practically the job description. What’s wasteful is reading everybody’s seat number."},
      {"kind":"p","text":"That distinction goes a long way towards explaining the design of PostgreSQL and ClickHouse. First, though, we owe two people an answer about Friday."},
    ],
  },
  {
    heading: "How to sell a seat once",
    blocks: [
      {"kind":"p","text":"Suppose a PostgreSQL table has one row per seat per performance, with a database constraint that keeps that combination unique. An available seat has no booking ID. Inside a transaction, the box office tries this:"},
      {"kind":"p","text":"If the update claims one row, the application records the sale and commits the transaction. If it claims none, it mustn’t issue a ticket."},
      {"kind":"p","text":"At PostgreSQL’s default isolation level, Read Committed, a second buyer trying the same update with a different booking ID may have to wait. If the first transaction commits, PostgreSQL checks the second buyer’s condition again against the updated row. B12 now has a booking ID. The second update claims nothing."},
      {"kind":"p","text":"That little `IS NULL` does real work. Reading the seat’s availability first and then unconditionally writing a booking ID would leave a gap in which the answer could go out of date."},
      {"kind":"p","text":"Now suppose someone runs a seating report while the first buyer’s transaction is still open. Must the report wait too?"},
      {"kind":"p","text":"Usually, no. PostgreSQL uses **multiversion concurrency control**, or MVCC. An update creates a new version of a row. An ordinary `SELECT` gets a *snapshot*: rules for deciding which versions it can see. At Read Committed, each statement gets a fresh snapshot. A report that starts before the booking commits can still see the old, available B12, even if it reaches that row after the commit."},
      {"kind":"p","text":"So the report can quite correctly say B12 was available, while the second buyer quite correctly fails to get it. **A snapshot is an observation, not a reservation.**"},
      {"kind":"p","text":"Keeping old versions costs space. Once no relevant snapshot needs them, PostgreSQL’s vacuum machinery can reclaim space for reuse. A long-running report can delay that cleanup. Upstairs and downstairs have found a way to inconvenience each other after all."},
    ],
    examples: [
      {"title":"Блок 1","code":"UPDATE seats\nSET booking_id = 731\nWHERE performance_id = 42\n  AND seat_label = 'B12'\n  AND booking_id IS NULL;","explanation":"Пояснение не заполнено."},
    ],
  },
  {
    heading: "One ticket, please",
    blocks: [
      {"kind":"p","text":"Consider a sales table with a ticket ID, sale time, theatre ID, amount paid, seat label and plenty of other details. A customer has lost a ticket."},
      {"kind":"p","text":"In a conventional PostgreSQL table, the fields of a row generally live together on a storage page. With a unique B-tree index on `ticket_id`, PostgreSQL can follow the index to the row’s location, visit the table and check that the row version is visible. Having found the ticket, it has most or all of what it needs close at hand."},
      {"kind":"p","text":"Now run exactly that SQL on a ClickHouse table using its common MergeTree engine. Suppose the table is sorted by `(sold_at, ticket_id)`."},
      {"kind":"p","text":"Each batch of data written as a *part* is sorted in that order. Within a part, ClickHouse stores values from each column together. Its primary index is typically *sparse*: it records key values at intervals, helping the engine skip stretches of rows called granules."},
      {"kind":"p","text":"The catch is the order of the keys. Imagine looking for a surname in a directory alphabetised first by town, then by surname. Without the town, quite a bit of reading may lie ahead."},
      {"kind":"p","text":"Likewise, without a sale time, ClickHouse may have to scan much of the ticket ID column to locate ticket 731. And a MergeTree primary key, unlike a PostgreSQL primary key, **doesn’t enforce uniqueness**."},
      {"kind":"p","text":"Put `ticket_id` first in the sort order and the lookup can get much cheaper. That also gives up the lovely arrangement by time that made it easy to skip whole stretches of history when someone asked about last weekend."},
    ],
    examples: [
      {"title":"Блок 2","code":"SELECT *\nFROM sales\nWHERE ticket_id = 731;","explanation":"Пояснение не заполнено."},
    ],
  },
  {
    heading: "Every ticket, please",
    blocks: [
      {"kind":"p","text":"Upstairs would like the gross value of all recorded sales, grouped by theatre. Assume one currency."},
      {"kind":"p","text":"On a wide PostgreSQL table, a sequential scan brings in pages containing seat labels, ticket IDs and all manner of things the calculation will politely ignore. Selecting just two columns saves work, but it doesn’t make the other fields disappear from those pages."},
      {"kind":"p","text":"ClickHouse can read the two columns it needs and leave the others alone. It can also process batches of values at a time. And the values have had an interesting journey to the processor."},
      {"kind":"p","text":"Imagine a stretch of the theatre ID column:"},
      {"kind":"p","text":"One way to encode that sequence is “five 17s, three 23s”. That’s run-length encoding, an illustration rather than a claim about which codec ClickHouse will use. Even when sales from different theatres are jumbled together, a small set of repeating IDs gives a compressor useful patterns. Consecutive timestamps in time order offer another opportunity: the gaps between them may take fewer bits to express than the timestamps themselves."},
      {"kind":"p","text":"Putting like values together makes those patterns easier to exploit. The actual savings depend on the data, its order and the codec. Decompression spends processor time, but fetching fewer bytes from storage can save more time than decoding them costs."},
      {"kind":"p","text":"Notice that **sorting and compression can help even when the query skips no rows at all**."},
    ],
    examples: [
      {"title":"Блок 3","code":"SELECT theatre_id, SUM(paid_cents)\nFROM sales\nGROUP BY theatre_id;","explanation":"Пояснение не заполнено."},
      {"title":"Блок 4","code":"17  17  17  17  17  23  23  23","explanation":"Пояснение не заполнено."},
    ],
  },
  {
    heading: "Do we need two databases?",
    blocks: [
      {"kind":"p","text":"Quite possibly not. PostgreSQL can run the totals query in parallel. An index containing both required columns may even let it answer from the index alone, provided enough table pages are marked as having rows visible to everyone. For a busy box office with a modest reporting workload, try the report there first."},
      {"kind":"p","text":"If broad scans start competing with ticket sales, a separate ClickHouse copy may earn its keep. Then upstairs acquires a new question: *Up to what time are these totals complete?* A delayed or replayed batch of sales can make a beautifully fast answer wrong. Gap detection and double-counting prevention must be settled before the dashboard can be trusted."},
      {"kind":"p","text":"The product details here use a June 2024 baseline. I couldn’t verify December 2026 changes to ClickHouse transaction support; before relying on it for booking guarantees, check the official ClickHouse **Transactional (ACID) support** documentation for the specific version, engine and deployment."},
      {"kind":"p","text":"For performance, take both queries to a realistically sized copy of the data. Inspect the plans and how much each engine actually reads. Then run the report while the box office is busy. The most revealing number may be how long it now takes to sell B12."},
    ],
  },
];;
