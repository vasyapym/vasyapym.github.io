<!-- lesson-meta: {"practicePrompt":"Write the Oslo settings in JSON, YAML and TOML. Then sketch what an old printer and a new printer will each do with an ordinary request and a preview request, and choose a rollout plan that keeps previews off paper.","checkPrompt":"Explain how Norway can become a boolean, what an application schema can catch and what it cannot recover. Explain why Protobuf field numbers matter, when an absent value differs from zero and how a readable message can still break a contract."} -->
<!-- lesson-theory: {"problem":"A file can be valid, load successfully and still tell a program to do the wrong thing. Choosing a format means understanding which decisions it makes and which ones the people exchanging data still owe each other.","model":"Syntax governs how data is written. A reader turns that writing into typed values, and an application schema describes which values and structures are acceptable. The wider contract includes what missing values mean and what actions a message should cause. Compatibility depends on which versions meet and what each does next.","mechanics":"YAML loaders resolve unquoted values according to a set of type rules. JSON and TOML require quoted string values, but TOML also recognizes dates. Application validation checks the loaded data against requirements such as a country list and a copy limit. Binary Protobuf identifies fields by number, and proto3 optional fields let readers check presence. Testing old and new readers in both directions exposes changes in behavior that successful decoding can hide.","pitfalls":["Assuming all YAML loaders interpret NO alike","Converting a value to a string before checking its original type","Expecting a format to enforce business limits","Treating an omitted field and an explicit zero as interchangeable","Reusing a retired Protobuf field number","Assuming binary Protobuf and its JSON representation handle unknown fields alike","Letting an old reader ignore a new instruction that must be obeyed","Testing only whether a message decodes"],"whenNot":"These are starting points for configuration and data exchange, not benchmarks or a storage-format ranking. The Protobuf examples use proto3. Individual YAML library defaults were not verified for December 2026; check the installed loader and its selected schema."} -->

# JSON, YAML, TOML and Protobuf walk into a schema

A parcel bound for Norway has acquired a new destination: `false`. The configuration file looks fine. The software that read it followed a published set of rules. Somewhere between those two modest achievements lies much of what you need to know about choosing a data format.

## A short trip to Norway

Suppose you run a parcel service. Each packing station has a little YAML file with settings for the label printer. At the Oslo station it reads:

```yaml
country: NO
copies: 2
```

`NO` is the two-letter country code for Norway. Under the boolean rules commonly used with YAML 1.1, `NO` is also one of several ways to say *false*. A loader using those rules hands your program a boolean, the kind of value you’d expect in answer to a yes-or-no question.

Under YAML 1.2’s recommended *core schema*, the same `NO` is a string: two letters, just as you intended. Both sets of rules are out in the world. To make your intention clear to either reader, write `country: "NO"`.

There’s a useful distinction hiding in the word *schema*. A YAML schema tells the loader, among other things, how to decide what kind of value an unquoted piece of text represents. Your parcel service needs a schema of its own: a description of what a valid printer setting looks like. It might say that `country` must be a string drawn from the countries you serve, and `copies` must be an integer from 1 through 5.

That second schema could have caught the problem before anyone tried to post a parcel to a truth value. It couldn’t have recovered the original spelling. By the time it sees `false`, the loader may have thrown away the evidence that anyone wrote `NO`.

This is why it matters **where you check the data**. Check the values your program actually received, before any helpful code converts them to the types you wanted. Turning a boolean into the string `"false"` does little for international trade.

## Who’s doing the writing?

Here’s the same configuration in JSON:

```json
{"country": "NO", "copies": 2}
```

JSON requires quotes around strings and object keys. Its only boolean spellings are `true` and `false`. The writer has to settle the Norway question before the reader gets involved.

That small vocabulary is handy when programs written in different languages exchange data. It also leaves some work for the two parties. JSON has no date type. If a shipping API sends `"2026-12-20"`, the JSON reader gives you a string. You need an agreement about what it means. Is that the day the parcel leaves, or the day somebody has rather optimistically promised it will arrive?

JSON also makes no provision for comments. If the person maintaining the station wants to explain why this particular printer needs two copies, TOML offers a comfortable home for the explanation:

```toml
country = "NO"
copies = 2  # One for the parcel, one for the customs pouch
```

TOML was designed for configuration. It has named sections, requires quotes around string values and even has a type for a calendar date. In TOML, `2026-12-20` and `"2026-12-20"` are different kinds of value. A richer vocabulary saves you some interpretation, provided you meant to use it.

YAML earns its keep when people edit deeply nested settings: say, a list of printers, each with its own paper trays and rules for choosing one. Indentation can make the relationships easy to see. And if the software you use already expects YAML, that’s a fairly persuasive argument for YAML.

For a new, modest hand-edited settings file, I’d start with TOML. For a public web API, I’d start with JSON. In either case I’d write down the parcel service’s rules separately. A tool such as JSON Schema can express many of them, including which fields are required and how large `copies` may be. You can also use it on YAML data that fits JSON’s data model, once you’ve loaded it.

## The printer gets a contract

Now imagine the packing stations send print requests to a central service. You control the software at both ends, and you’d like developers working in several languages to get matching code for reading and writing requests.

This is a good occasion to consider Protocol Buffers, or Protobuf. Here’s a small definition in its proto3 language:

```proto
syntax = "proto3";

message PrintLabel {
  string country = 1;
  optional uint32 copies = 2;
}
```

The numbers on the right are neither sample values nor defaults. They’re permanent field numbers. In Protobuf’s binary encoding, the reader identifies `country` by the number `1`. The name `country` needn’t travel with every parcel.

A compiler can turn this definition into code for working with `PrintLabel` in your chosen languages. Keep the definition around: the binary message alone won’t tell a future archivist that field 1 was a destination country.

`uint32` gives us a nonnegative integer, but it still leaves room to order several billion labels. The five-copy limit remains our responsibility.

And that little word `optional` earns its place. Suppose we decide that leaving out `copies` means *print one*, while explicitly asking for zero is a mistake. With `optional`, generated code lets us ask whether the sender supplied the field. With an ordinary proto3 `uint32` field using implicit presence, the receiving code generally sees zero in both cases.

We’ve now made a promise that doesn’t appear anywhere in the definition: what we’ll do when a value is missing. That promise is part of the **contract**, too.

## An upgrade that prints perfectly by mistake

The warehouse asks for a preview button. We add a field:

```proto
bool preview_only = 3;
```

New printers understand it. Old printers reading the binary message can skip a field number they don’t recognize. The request arrives safely, the old software reads the country and the copy count, and out come two beautiful labels that nobody wanted.

Adding the field was compatible at the level of the binary format. It was incompatible at the level of the warehouse.

Think about upgrades in both directions. A new reader getting an old request sees `preview_only` as false and prints, just as the old sender expected. An old reader getting a new request may ignore the one instruction that mattered most. For this feature, we could upgrade every reader before enabling the button, or give previews a separate destination that never sends work to a printer.

The same test works for JSON APIs. Does the old service reject an unfamiliar field, ignore it, or pass it along? JSON itself offers no answer. And don’t assume Protobuf’s binary rules carry over to its JSON representation, which uses field names and whose parsers reject unknown fields by default.

One housekeeping rule for binary Protobuf: if you retire a field, reserve its number so nobody reuses it. An old request sitting in a backup may one day meet a new reader. You’d prefer they didn’t strike up a conversation in which *copies* now means *kilograms*.

## Keep a few old parcels around

Alongside the schema, keep a handful of small example files or messages and the outcomes you expect. Include Norway, a missing copy count, an explicit zero and a preview request. When you change the software, try old messages on the new reader and new messages on any old reader still in service.

For YAML in particular, I haven’t verified individual libraries’ defaults as of December 2026. Check your installed loader’s documentation and have it read `country: NO`. Inspect the resulting **type** as well as the value. That tiny experiment tells you more about your deployment than the word *YAML* on the box.

And for the preview test, go all the way to the printer. The most important result is a blank sheet of paper still sitting in the tray.
