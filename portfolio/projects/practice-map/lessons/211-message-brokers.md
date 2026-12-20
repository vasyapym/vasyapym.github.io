<!-- lesson-meta: {"practicePrompt":"Sketch a route for each warehouse message: a postage job, a shipment event and a live temperature reading. Mark where each message waits, who shares work, and what happens if a worker crashes just after buying postage or a reader arrives a month late.","checkPrompt":"Without looking, explain how to give two departments independent copies while sharing each department’s work among workers in RabbitMQ, Kafka and Core NATS. Explain why an acknowledgement can’t guarantee a single postage charge, and name the boundaries of ordering and replay."} -->
<!-- lesson-theory: {"problem":"Queue, log and bus describe different aspects of messaging, yet product names often stand in for all three. That hides the conditions under which work can disappear, repeat or finish out of order.","model":"Ask who should get a copy, who should share work, and what must survive an absent reader. A queue tracks pending work; a retained log lets independent readers track their own progress; live publish/subscribe reaches current listeners. A delivery guarantee covers particular handoffs, not automatically the business effect.","mechanics":"RabbitMQ exchanges route messages to bound queues whose workers compete for deliveries. Conventional Kafka groups divide partitions among members and commit offsets independently of other groups. Core NATS routes by subject and selects one member per matching queue group; JetStream adds storage and consumer state. Acknowledging after an effect leaves a retry window that a stable idempotency key can help close. Partitioning and serial processing can preserve order for a chosen entity. Retention and compaction determine which records remain available for replay.","pitfalls":["Treating a publisher confirmation as proof of routing or completed work","Putting independent departments in one competing consumer group","Expecting a Core NATS queue group to store missed messages","Assuming more Kafka consumers than partitions will increase group parallelism","Mistaking delivery order for completion order","Assuming a saved offset protects records from deletion or compaction","Retrying an external purchase with a fresh idempotency key","Replaying historical events through a worker that performs live side effects"],"whenNot":"This is a selection model, not a throughput ranking, a durability configuration or a claim that every background job needs a broker. The technical baseline is June 2024; December 2026 defaults and release changes were not verified. Check the official documentation for the deployed version and test the actual failure behaviour."} -->

# Queues, logs and buses: RabbitMQ, Kafka and NATS

A warehouse buys postage for a parcel. The carrier takes the money, the warehouse computer crashes, and a minute later another computer gets the same job. Should it buy postage? To choose between RabbitMQ, Kafka and NATS, it helps to know why even a perfectly functioning messaging system might put you in this position.

## Three messages leave the warehouse

Consider three things the warehouse might want to say.

*Buy postage for parcel 82.* This is a job. Ten workers may be available, but you want one of them to take it. If that worker disappears halfway through, you want somebody else to pick it up. Once the job is done, you’re happy to cross it off. That’s the appeal of a **queue**.

*Parcel 82 shipped.* This is a fact. Billing needs it, customer support needs it, and next month somebody will want to calculate how long parcels spend on the loading dock. You’d like that person to be able to read last month’s events without asking the warehouse to ship everything again. That’s the appeal of a **log**: an ordered record that readers can revisit while it’s retained.

*Loading dock temperature: 11°C.* This is a live update for a wall display. If the display goes offline for lunch, it can wait for the next reading. That’s a good fit for **live publish/subscribe**: send a message to whoever is listening on a named channel.

A *message bus* is the shared infrastructure through which applications talk. The word tells you remarkably little about what happens if nobody’s listening. For that, ask where the message will be when the listener comes back.

## Who gets a copy?

In RabbitMQ’s familiar queue model, a publisher sends a message to an **exchange**, a router that uses rules called bindings to decide which queues should receive it. Put ten postage workers on one queue and they compete for jobs. Give billing and support separate queues bound to receive shipment events and each department gets its own copy. A slow afternoon in billing needn’t hold up support.

Once a worker acknowledges a delivery, telling RabbitMQ it’s finished, that queue can discard the message. A new department can’t ordinarily get last month’s shipments by adding a queue today. RabbitMQ also offers **streams** for workloads that need a retained record.

Kafka starts with that record. A named feed, or **topic**, is divided into partitions, each a log of records with numbered positions called offsets. In a conventional Kafka **consumer group**, the members divide the partitions among themselves. A billing group and a support group can each read the same records and save their own progress.

Here’s a practical consequence. Give the billing group ten workers but only three partitions to read, and at most three workers will have partitions assigned at once. Kafka divides up stretches of responsibility, not individual jobs from a common pile.

Core NATS routes live messages by names called **subjects**. Ordinary subscribers each receive matching publications while connected; subscribers that join the same **queue group** share the work, with one member selected per message. Despite the name, a Core NATS queue group doesn’t keep a backlog for absent workers.

NATS **JetStream** adds storage and consumers that can track delivery and acknowledgements. Depending on retention policy, a stream can preserve history for several readers or remove work as it’s acknowledged. Knowing that a team uses NATS still leaves you one very important question short.

## What did the acknowledgement prove?

Back to the postage bill. There are two separate handoffs: the publisher hands a job to the messaging system, then the messaging system hands it to a worker. Evidence that the first succeeded says nothing about whether the carrier got paid.

Even the first handoff deserves a careful question. RabbitMQ can send a publisher confirmation for a message that matched no queue. If routing matters, the publisher can use the AMQP 0-9-1 *mandatory* flag and handle returned messages as well as confirmations. The exchange did its job. Its job included finding out that nobody wanted yours.

At the worker end, suppose you acknowledge the job **before** buying postage. Crash in between and the job can vanish unfinished. Acknowledge **after** buying postage and a crash in between can cause another attempt.

That’s the trade behind two common delivery guarantees. **At most once** allows a message to go missing rather than be delivered again. Core NATS uses this model. **At least once** allows repeat deliveries so unfinished work can be retried. It depends on the message surviving long enough and the system continuing to try. A retention limit or exhausted retry policy deserves a place in your failure plan.

For postage, give the purchase a stable ID and use a carrier API that honours it as an **idempotency key**: repeat the same request with that key and the carrier recognises the original purchase rather than charging again. Check how long it remembers keys. If the carrier offers no such facility, you may need to look up the purchase or set ambiguous cases aside for review.

Kafka’s transactions can make writing results to Kafka and committing the input offsets one atomic operation. That’s a useful scope for *exactly once*. The carrier’s bank account is outside it.

## In what order, and for how long?

A customer changes the delivery address, then asks the warehouse to dispatch the parcel. You probably care which happens first. You probably don’t care where somebody else’s socks fit into that sequence.

Kafka preserves record order within a partition. Using the parcel ID as the key is a common way to keep related records together, provided the partitioning scheme stays consistent. That preserves the order in which they enter the log. It can’t repair two publishers sending them in the wrong order.

And delivery order isn’t completion order. Even if a RabbitMQ queue hands out the address change first, a second worker might finish dispatch before the first worker finishes typing. Where order matters, process one operation at a time for that parcel, or have the application check the expected version of its state before acting.

Replay has a similar catch. A Kafka group can move its reading position back, but its saved position doesn’t reserve the data. Time or size limits can remove old records; log compaction can remove earlier values for a key. If you need every address change for an audit, keeping the latest address won’t do.

Also, give the analyst a separate reader that calculates shipping times. Rewinding the postage buyer is an expensive way to make a chart.

## Choose by staging a small disaster

Start with a database job table if one application already owns the data and a modest amount of background work. You may be able to record the order and its pending job in the same database transaction. That closes a nasty gap where the order gets saved but the application crashes before publishing the job.

For routed work with competing workers, I’d start by evaluating RabbitMQ queues. For independent teams that need to reread a shared history, I’d start with Kafka. For live subject-based communication, I’d start with Core NATS. If you already run NATS or RabbitMQ well, try JetStream or RabbitMQ streams against your replay requirements before adopting another system.

These mechanics reflect a June 2024 baseline. I couldn’t verify December 2026 defaults; check the RabbitMQ, Apache Kafka or NATS documentation for your deployed version, especially acknowledgement, replication, retention and redelivery settings.

Then unplug a worker just after the carrier charges you. Leave a reader offline for the longest outage you expect. Send the address change and dispatch in quick succession. Before each test, write down what you expect to find afterwards, including on the carrier’s bill. That’s a delivery guarantee you can actually put to work.
