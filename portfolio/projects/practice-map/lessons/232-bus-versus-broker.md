<!-- lesson-meta: {"practicePrompt":"Trace one price update from the XML ERP message through a bus: show the format conversion, the field and code mapping, the enrichment lookup and the delivery to a healthy website and an unavailable marketplace. Then explain what a consumer-lag dashboard would show while the unit code was still wrong.","checkPrompt":"Explain the difference between a message broker such as Kafka and an ESB: what each understands about a message, what transformation adds beyond format conversion, and why a shared format is not yet a canonical model."} -->
<!-- lesson-theory: {"problem":"A company's systems all speak JSON, yet the same number can mean ten pairs in one system and one piece in another; and Kafka and an ESB look like the same kind of middleware.","model":"A broker stores and delivers bytes without interpreting them, while a bus is configured to understand what each message means. That single difference explains why a shared format is not a shared model and why healthy delivery numbers do not prove correct data.","mechanics":"A broker appends messages to topics and consumers read at their own offsets, with messages retained for a configured period; transformation converts formats, maps fields and codes, and enriches messages from lookups; a canonical model fixes the agreed business meaning, not the file format; content-based routing inspects message content to choose destinations; message history traces each delivery and failure; consumer lag measures unread messages, not whether their values are right.","pitfalls":["Assuming a shared JSON format removes the need for translation.","Treating a message broker and an integration bus as the same kind of middleware.","Calling a canonical model a file format instead of agreed meaning.","Letting every consumer carry its own copy of unit or code conversions.","Mapping fields without enriching facts that are missing from the message.","Putting pricing rules and other business decisions inside the bus.","Reading healthy consumer lag as proof the data is correct.","Retrying a delivery failure without an idempotent receiver.","Claiming hands-on product experience when only the mechanics are understood."],"whenNot":"This lesson explains the durable difference between a message broker and a bus and the mechanics of transformation; it does not document Datareon's actual screens, component names or setup, and does not claim that a bus replaces Kafka."} -->

# The Broker Doesn't Read Your Mail

A company's ERP announces a new price. The message is XML, and the part that matters looks like this:

```xml
<Item>
  <Code>SKU-9</Code>
  <Price>1290.00</Price>
  <Unit>778</Unit>
</Item>
```

The website accepts JSON, so somebody writes a small converter:

```json
{ "Code": "SKU-9", "Price": 1290.00, "Unit": "778" }
```

The JSON is valid. The website accepts it, stores the price and reports success. By lunchtime customers are looking at a pair of socks for 1,290 roubles.

Unit 778 is the Russian classifier code for a pack. The ERP was quoting the price of ten pairs, and the website sells them one at a time. Every byte arrived and every system behaved. The only thing lost was the meaning.

That small disaster is the clearest way to understand what an integration platform is for, and why it is a different thing from Kafka, even though both sit in the middle and pass messages along.

## What Kafka would have done

Kafka would have delivered the wrong price superbly.

Kafka is a message broker built around a log. A **producer** appends a message to a named **topic**. **Consumers** read the topic at their own pace, each group keeping its place with a bookmark called an **offset**. Reading does not remove anything: messages stay for a configured retention period, so a new consumer can start from the oldest one still kept.

To the broker, the content of a message is just bytes. It does not know that 778 means a pack, and it does not need to. That indifference is a large part of why it is fast and why the same Kafka can carry prices, clicks and temperature readings.

It also means that putting Kafka between two systems does not remove the translation work. It moves it. If the broker does not know what a pack is, then every consumer that cares has to find out for itself: the website, the marketplace and the mobile app each carry their own copy of the rule, and sooner or later one of them is out of date.

## What a bus does differently

An enterprise service bus, or ESB, is the place where a company chooses to keep that knowledge once. Datareon belongs to this category. A bus usually has queues inside it, and may use a broker for transport, so the two do overlap. The difference is that a bus is configured to open the message.

In our case it would do three things to the price:

- **Convert the format:** XML becomes the platform's internal structure.
- **Map the fields and codes:** `Code` becomes `sku`, and 778 becomes "pack".
- **Enrich the message:** the pack size is not in the message at all, so the bus looks it up in the product catalogue and finds ten.

The result might look like this:

```json
{ "sku": "SKU-9", "price": 129.00, "currency": "RUB", "per": "piece" }
```

All three steps are called **transformation**, and the first is the easy one. The other two require somebody to know the business.

This final shape, agreed across the company, is a **canonical model**. It is tempting to describe it as "we convert everything to JSON", but the first, disastrous message was JSON too. JSON settles where the brackets go. The model settles that a price is always in roubles, always for one piece, and always in a field called `price`. You could keep the same model in XML and lose nothing important.

The model is also what makes growth affordable. A new marketplace needs one mapping, from the canonical price to its own format. It never has to learn that the ERP thinks in packs.

Understanding the content is what makes the bus's other jobs possible. It can **route** by content, sending wholesale-only items to the dealer portal and not to the shop. It can also recognise a business error: if the catalogue has no pack size for SKU-9, no honest price can be calculated, and the message should be set aside for a person instead of being passed on with a guess.

There is a cost. A place that understands everything is a place everyone depends on, and a bus stuffed with business rules becomes the system nobody dares to change. A sensible boundary is that the bus may know how to *express* a price in another system's terms, but it should not decide what the price is.

## What you would see on the screen

Products arrange and name things differently, so check Datareon's current documentation or a demo for its actual screens and labels. The things you need to find are fairly constant, though: the connections to each system, the flow a message follows, the mapping between source and target fields, the queues, and the history of individual messages.

The history is where the idea becomes visible. Here is an invented example of what it needs to tell you:

```text
Flow: price-update     Item: SKU-9
09:14:02  received     ERP, XML
09:14:02  enriched     pack size = 10
09:14:02  mapped       129.00 RUB per piece
09:14:03  routed       website, marketplace
09:14:03  delivered    website, HTTP 200
09:14:03  failed       marketplace, HTTP 503, will retry
```

Read it as a story about one price. The website has it. The marketplace was temporarily unavailable and will be tried again. If someone complains that the price is wrong, the "mapped" line is the first place to look, because it shows what the bus believed the message meant.

Compare the classic number to watch in Kafka, **consumer lag**: how many messages a group has yet to read. Lag tells you whether consumers are keeping up. It cannot tell you that they are keeping up with nonsense.

## Saying it out loud

If an interviewer asks for the difference, a short answer could be:

> "Kafka stores and distributes events, and the broker doesn't interpret them. An ESB connects specific systems: it transforms messages, routes them by content, and tracks each delivery. They work well together, with Kafka carrying the events and the ESB translating them for systems that need it."

A good follow-up is "What was hard about the transformation?" The pack of socks is a better answer than any definition. If you have not used the product itself, say so, then explain how you would trace a wrong price through it. That shows how you think, and it holds up under the next question.

---

**A situation to reason through**

A company's systems all speak JSON. A manager concludes that no translation is needed and connects them through Kafka alone.

The loyalty app publishes each order with `"amount": 129000`, because it counts in kopecks. Accounting reads the same field and assumes roubles. The order was for 1,290 roubles. Three weeks pass before anyone notices.

1. During those three weeks, what would consumer lag show, and what would accounting's records show?
2. Where would you put the correction, so that a third system joining next year cannot make the same mistake?
3. The correction is live, but three weeks of orders are still wrong. How could Kafka help repair them, and what must be true of both Kafka and accounting for that to be safe?

Send back your reasoning, or any part that seems off. Neither is required.
