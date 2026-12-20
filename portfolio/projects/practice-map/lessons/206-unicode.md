<!-- lesson-meta: {"practicePrompt":"Write out the two code-point spellings of Café from the lesson, then add Cafe without the accent. Predict how many distinct names remain under exact comparison, after NFC, and under a search rule that also ignores the acute accent. Decide which rule you would use for registration and what you would check before switching to it.","checkPrompt":"Without looking, explain how one emoji can have four different lengths and why two identical-looking names can miss in search but collide in a unique index. Give one example of a difference NFC removes and one it preserves."} -->
<!-- lesson-theory: {"problem":"A string can look right on screen yet fail a lookup, exceed a storage limit or collide with a database record. Different parts of the system may be counting different units or applying different rules for equality.","model":"Bytes encode a sequence of code points; a programming language may expose that sequence through smaller code units. Grapheme clusters approximate the units a person edits, while rendering determines what fits on screen. Normalization gives equivalent spellings a common representation, and collation decides which distinctions matter in a particular comparison.","mechanics":"Decode incoming bytes using the promised encoding and handle errors before discarding the original. Count encoded bytes for storage and segment grapheme clusters for user-facing character counts. Normalize both completed comparison keys to the same form to match canonical equivalents. Configure search and uniqueness separately, checking how the database breaks collation ties. Before changing equality rules, group existing records under the proposed comparison to find collisions.","pitfalls":["Assuming identical appearance means identical code points","Saving replacement characters over the only copy of malformed input","Using a language’s string length as both a byte budget and a user-facing count","Treating a grapheme limit as a bound on storage or display width","Normalizing only the query or only the pieces of a finished key","Expecting NFC to ignore accents or case","Letting a forgiving search rule determine account identity by accident","Changing a collation without checking existing ties and index upgrade requirements"],"whenNot":"These rules do not establish that two names identify the same person, prevent visual impersonation or predict exact rendering. PostgreSQL is an example, not a statement of database defaults. December 2026 release details were not verified; check the installed database and collation provider versions against their own documentation."} -->

# Strings are not text: Unicode, UTF-8 and the database that quietly disagrees with your keyboard

You type `Café` into a directory and find nothing. You paste `Café` from the owner’s email and there it is. You try to register the first spelling as a new account and the database says it’s taken. All three results are possible in the same application. To find out why, it helps to know at least four ways to count to one.

## What came out of the keyboard

Let’s get the two spellings under a microscope. We can leave the `Caf` alone. Here’s what might have come through for the last letter:

- `é` — `U+00E9`, Latin small letter e with acute.
- `é` — `U+0065`, Latin small letter e, followed by `U+0301`, combining acute accent.

If your screen makes the two look identical, it’s doing a good job.

Unicode gives numbers called *code points* to things that writing systems need. Some are letters. Some are instructions of a sort: the combining accent goes with the preceding base. The `U+` notation gives the number in hexadecimal, a way of writing numbers that runs from 0 through 9 and then A through F.

Why keep a code point for `é` if we can build it out of parts? For one thing, earlier computer systems already had a single number for that letter. Unicode had to welcome a great deal of existing writing into the building. Meanwhile, giving every useful combination of letter and marks a private room was hardly going to work.

Unicode calls these two spellings *canonically equivalent*. That’s a much stronger claim than “they look alike in this font.” It’s also a claim that a perfectly respectable string comparison can know nothing about.

## What went down the wire

A computer needs a way to pack those numbers into bytes, the little units in which files and network messages are measured. UTF-8 is one such encoding. It uses one to four bytes per Unicode scalar value, the technical name for a code point eligible to be encoded this way.

In UTF-8, our single `é` travels as two bytes, `C3 A9`. The other spelling travels as three, `65 CC 81`. A search that looks for the first sequence of bytes in a file containing the second will come home empty-handed.

Those bytes also explain a familiar piece of accidental typography. Read `C3 A9` as Windows-1252, an older encoding in which each of those bytes stands on its own, and you get `Ã©`. The accent has acquired a copyright notice.

If you still have the original bytes, you can try decoding them correctly. If a decoder has already replaced bad input with `�` and somebody saved the result over the original, several different mistakes may now have exactly the same spelling. There’s no general way back. At an import boundary, it pays to know the promised encoding and decide what to do with invalid input *before* throwing the bytes away.

## How long is the new sign?

The café adds a little illustration to its listing: 👩🏽‍💻.

That’s a woman, a skin-tone modifier, a zero-width joiner and a laptop. The joiner helps signal that the pieces belong in a combined picture. Whether you get that picture depends on the software and fonts displaying it.

Here’s the bill for that one addition:

- **15 bytes** in UTF-8.
- **7 code units** in UTF-16, the units JavaScript’s string `.length` counts.
- **4 code points**, what Python 3’s `len()` counts for this string.
- **1 extended grapheme cluster** under Unicode’s default segmentation rules.

A grapheme cluster is a practical approximation to what a person might treat as one character. It gives an editor a good starting point for deciding where the cursor can stop. It doesn’t tell you how wide the result will be, or settle how every language’s speakers would like Backspace to behave.

So when the designer asks for a 30-character limit, invite them to finish the sentence. Thirty characters *so the sign fits on one line*? Measure the rendered text. *So customers get roughly equal room for a short name*? Count grapheme clusters. *So the name fits in a 30-byte field*? Count encoded bytes, and prepare for a surprisingly brief career in international hospitality.

You may need two limits. A single grapheme cluster can contain a very long run of combining marks. A friendly counter on the form doesn’t put a dependable ceiling on storage.

## A common spelling for the machine

Back to the missing café. Unicode supplies a procedure called *normalization* that can give canonically equivalent strings the same sequence of code points.

One widely used form, NFC, puts combining marks in a prescribed order where needed and composes pieces where the rules allow. Both our endings come out as `U+00E9`. Another form, NFD, takes them apart. Both come out as `U+0065 U+0301`.

Either form works for this comparison, provided you apply it to both sides. Normalizing the search box alone is an excellent way to make the bug permanent for half your customers.

There’s a small engineering surprise here. Take two strings already in NFC: one ends in `e`, the other starts with a combining acute accent. Join them and the result is no longer in NFC. If you build a comparison key out of pieces, normalize the finished key.

NFC won’t make `Cafe` equal to `Café`. The accent is part of the spelling. Whether a customer ought to have to type it is a question for the directory.

## The database gets a vote

A *collation* supplies rules for comparing and ordering strings. Think of filing names in a phone book. In Swedish, `ö` gets a place after `z`. In German dictionary order, it files near `o`. Neither arrangement can be deduced by inspecting the little dots.

The consequential part for our directory is what happens when two entries tie. A comparison can give letters the most weight, accents less and case less still. Depending on which distinctions you ask it to consider, it might put `Cafe`, `Café` and `CAFÉ` in one bucket.

In PostgreSQL, for example, a *deterministic* collation breaks a tie between different byte sequences by comparing the bytes. With a *nondeterministic* collation, the tie can stand. A suitably configured ICU collation of the latter kind can treat our two spellings of `Café` as equal. ICU is a library that supplies language-aware text handling.

Now we can reconstruct opening day. The search service kept the owner’s spelling in a lookup table and compared strings exactly. Typing the other spelling missed; pasting the original worked. Registration went to a database with a unique index using a collation that treated the spellings as equal. The database declined to admit a second café. For once, the meeting could have been an email, provided everybody pasted from it.

## Which differences can we forget?

A customer searching for `resume` might be delighted to find `résumé`. Someone claiming an account name might be less delighted to discover that this makes them the same person.

Keep the spelling you want to display. Decide separately what should find it and what should count as a duplicate. For account names, one option is to derive a comparison key under an explicit rule, then enforce uniqueness on that key with a database comparison that won’t quietly discard further distinctions. Give the search engine its own, more generous rules.

Before changing a rule, try it on the records you already have. Group them by the proposed comparison and inspect the groups with more than one member. That’s where a seemingly innocent improvement to spelling turns into a decision about who keeps an account.

I couldn’t verify December 2026 library releases. For a live system, check the collation on the actual index, the installed provider’s version and your database version’s upgrade guidance. Sorting rules can change underneath an index built with the old ones.

The useful thing about those two copies of `Café` is that they fit in a bug report. Keep both. Take them through typing, pasting, saving, searching and signing up. At each stop, say whether you expect one result or two. You’ve just written a remarkably good first test for a text system.

