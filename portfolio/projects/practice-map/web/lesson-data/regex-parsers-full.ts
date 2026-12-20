import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A colleague asks you to find every price in a document. A regular expression does the job before the coffee is ready. The following week, the document has comments, quoted strings, nested calculations and a small language for applying discounts. Your regular expression is now six lines long and has developed opinions about parentheses."},
    ],
  },
  {
    heading: "A machine with a very short memory",
    blocks: [
      {"kind":"p","text":"Suppose a product code consists of two uppercase English letters followed by four ordinary decimal digits."},
      {"kind":"p","text":"A regular expression for the shape of that code is `[A-Z]{2}[0-9]{4}`. Ask the matching library to match the entire input, and `AB1234` qualifies while `AB12345` doesn't."},
      {"kind":"p","text":"Imagine checking the code by handing one character at a time to a tiny machine."},
      {"kind":"p","text":"At first it expects a letter. After receiving one, it expects another. After the second letter, it expects a digit. Four digits later, it will accept the code if the input ends there."},
      {"kind":"p","text":"The machine doesn't need to remember which letters it saw. It only needs to know which stage of the check it has reached."},
      {"kind":"p","text":"This is a **finite-state machine**. Its possible states can be listed in advance. A language, in the computer-science sense, is simply a set of strings. Languages that can be recognised by finite-state machines are called *regular languages*."},
      {"kind":"p","text":"That adjective has nothing to do with whether the strings look ordinary. A machine can recognise arbitrarily long strings containing an even number of a particular character using just two counting states: even and odd."},
      {"kind":"p","text":"The machine can read forever. Its memory needn't grow."},
      {"kind":"p","text":"This is the first life of regular expressions: a mathematical notation for describing patterns that a machine with bounded state can recognise."},
    ],
  },
  {
    heading: "The other life began when programmers wanted features",
    blocks: [
      {"kind":"p","text":"What developers call regex today is also a family of practical pattern languages implemented by software libraries."},
      {"kind":"p","text":"The distinction matters because some of those languages can express things beyond classical regular languages."},
      {"kind":"p","text":"Consider a repeated word, as in “the the”. Some regex engines let you capture a sequence of characters and refer back to the exact captured text later in the pattern. This is a **backreference**."},
      {"kind":"p","text":"Recognising whether two unrestricted strings are identical can require remembering an arbitrarily long first string. A finite list of states isn't enough for the general problem."},
      {"kind":"p","text":"So the claim that regular expressions can only recognise regular languages is true of the mathematical formalism and false of various tools people actually call regular expressions."},
      {"kind":"p","text":"There is a second distinction hiding here. What a pattern *describes* and how a particular engine *searches for a match* are different questions."},
      {"kind":"p","text":"Even a thoroughly regular pattern can be expensive to run."},
    ],
  },
  {
    heading: "The many ways to divide a sausage",
    blocks: [
      {"kind":"p","text":"Consider the pattern `(a+)+b`, used to match an entire input."},
      {"kind":"p","text":"The inner `a+` means one or more copies of `a`. The outer `+` means one or more such groups. A final `b` must follow."},
      {"kind":"p","text":"Give it `aaaab`. The four copies of `a` could belong to one group of four, two groups of two, a group of three and a group of one, or several other arrangements."},
      {"kind":"p","text":"All of those arrangements accept the same text. In fact, for the language being recognised here, `a+b` is enough."},
      {"kind":"p","text":"Now imagine an engine that tries one arrangement and, when something later fails, goes back to try another. This is **backtracking**."},
      {"kind":"p","text":"With the final `b` present, such an engine may find a successful arrangement quickly. When that final requirement cannot be satisfied, a straightforward backtracking implementation may explore an enormous collection of unsuccessful arrangements."},
      {"kind":"p","text":"This is the source of **catastrophic backtracking**: a small increase in input length can produce a wildly disproportionate increase in work."},
      {"kind":"p","text":"Actual engines vary. Some can optimise away particular failures before exploring the alternatives. Others use matching algorithms that avoid this kind of repeated search for supported patterns."},
      {"kind":"p","text":"The lesson is not that parentheses are dangerous. It's that a matcher can spend a great deal of time rediscovering equivalent ways to arrive at the same position."},
      {"kind":"p","text":"An automaton-style approach can instead track the relevant possibilities together, avoiding repeated exploration of identical states. Engines in the RE2 family deliberately limit their supported features to provide predictable matching behaviour, including linear time in input length for a fixed pattern."},
      {"kind":"p","text":"For software processing untrusted text, that trade can be very attractive. Simpler patterns, reasonable input limits and appropriate engine safeguards are also practical protections. Check the guarantees of the actual library you're deploying rather than assuming that all regex engines share them."},
    ],
  },
  {
    heading: "The parenthesis that needs a notebook",
    blocks: [
      {"kind":"p","text":"Now consider the little discount language:"},
      {"kind":"p","text":"`price * (1 - (discount + bonus))`"},
      {"kind":"p","text":"To check the parentheses, you can keep a counter. Add one for an opening parenthesis. Subtract one for a closing parenthesis. Reject the input if the count ever goes below zero or finishes anywhere but zero."},
      {"kind":"p","text":"Simple enough. Yet if nesting is unrestricted, the counter may need to grow without bound. Our finite-state machine has just been asked to acquire a notebook."},
      {"kind":"p","text":"Things get more interesting with several kinds of brackets. The string `([)]` has the right number of each kind, but closes them in the wrong order."},
      {"kind":"p","text":"A stack works nicely here. Push each opening bracket onto it. When a closing bracket arrives, check that it matches the most recent unclosed opening bracket, then remove that opening bracket."},
      {"kind":"p","text":"The stack remembers the unfinished business in the order we'll need it."},
      {"kind":"p","text":"Some practical regex engines support recursive patterns that can handle selected nested structures. And if a format has a small, fixed maximum depth, you can sometimes describe that limited version with ordinary regular expressions."},
      {"kind":"p","text":"Neither observation makes a growing expression language pleasant to maintain as a single pattern."},
    ],
  },
  {
    heading: "When the result needs a shape",
    blocks: [
      {"kind":"p","text":"Suppose the discount language now permits `2 + 3 * 4`."},
      {"kind":"p","text":"Getting an answer requires more than deciding that the characters are allowed. We need to establish that multiplication groups more tightly than addition, producing 14 rather than 20."},
      {"kind":"p","text":"A **grammar** describes how pieces of a language may be assembled. One way to organise this grammar is to say that an expression consists of terms joined by addition or subtraction, a term consists of factors joined by multiplication or division, and a factor can be a number or a parenthesised expression."},
      {"kind":"p","text":"Notice the last part. An expression can contain a factor that contains another expression. Nesting has a natural home."},
      {"kind":"p","text":"A parser can follow these rules and produce a tree. The root of our example is addition. Its left child is 2. Its right child is multiplication, with children 3 and 4."},
      {"kind":"p","text":"A later part of the program can evaluate that tree, display it differently or explain why a particular operation isn't allowed. Parsing gives the expression a structure; it needn't perform the calculation itself."},
      {"kind":"p","text":"Regex often remains useful at the entrance. A tokenizer might recognise numbers, names and operators before the parser assembles them. The two techniques get along perfectly well once relieved of the duty to replace each other."},
      {"kind":"p","text":"The practical moment to reach for a grammar is often earlier than the moment a regex becomes mathematically impossible. It's when the next person maintaining the program would find it easier to understand the rules of the language than the tricks used to recognise it."},
      {"kind":"p","text":"Especially if that next person is you, returning from holiday."},
    ],
  },
];;
