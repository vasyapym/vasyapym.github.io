import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A restaurant receives an online order for twelve pizzas. Somewhere between the customer's browser and the kitchen, twelve becomes `\"12\"`. The difference is almost invisible to a human. To a program, it can be the difference between adding two pizzas and preparing 122. TypeScript and Python offer ways to catch this sort of mistake before dinner. Understanding what they cannot catch is arguably the more useful skill."},
    ],
  },
  {
    heading: "Two lives of a program",
    blocks: [
      {"kind":"p","text":"A program has a life before it runs. Somebody writes it, an editor suggests completions, a colleague changes a function, a tool examines the result. Then it has another life, during which actual customers do things nobody thought to put in the tests."},
      {"kind":"p","text":"Static type checking belongs to the first life. It examines descriptions of possible values and asks whether the operations in the program make sense for those descriptions."},
      {"kind":"p","text":"Suppose a TypeScript function declares that its argument is a `number`. A checker can object when another function passes it a string. In ordinary TypeScript compilation, the annotation itself disappears from the resulting JavaScript. There is no little official stationed at the entrance to the function inspecting numbers."},
      {"kind":"p","text":"Python takes a slightly different route. Its type annotations can be available to programs at runtime. Libraries use them for purposes such as building data models. But Python itself does not generally enforce function annotations when you call the function."},
      {"kind":"p","text":"Write a Python function expecting an `int`, give it a string, and the function can quite happily begin work. Whether it finishes is another matter."},
      {"kind":"p","text":"The distinction matters because checking your own program and inspecting the world outside it are two different jobs."},
    ],
  },
  {
    heading: "The remarkably useful art of guessing",
    blocks: [
      {"kind":"p","text":"People sometimes imagine that adopting types means writing down everything the computer ought already to know."},
      {"kind":"p","text":"Fortunately, computers can be persuaded to do some of the paperwork."},
      {"kind":"p","text":"If you write `const quantity = 12` in TypeScript, the checker can infer a type from the value. In this case it can even retain the specific literal type `12`. A changeable variable initialized with the same value will ordinarily get the broader type `number`."},
      {"kind":"p","text":"A Python checker can likewise work out that a local variable initialized with an integer contains an integer, without an explicit annotation."},
      {"kind":"p","text":"This is *inference*. It is not a prediction based on how the program usually behaves. It is a conclusion drawn from the code according to the checker's rules."},
      {"kind":"p","text":"Inference is especially pleasant inside short functions. At the boundaries between pieces of a program, an explicit type often earns its keep for a different reason: it records a decision."},
      {"kind":"p","text":"Imagine a function that calculates a delivery fee and happens to return a whole number today. Is that because delivery fees must be whole numbers, or because nobody has introduced a fractional fee yet?"},
      {"kind":"p","text":"The implementation tells you what happens. A thoughtfully chosen interface tells you what other people are entitled to depend on."},
    ],
  },
  {
    heading: "Does a duck need a certificate?",
    blocks: [
      {"kind":"p","text":"Suppose the kitchen printer needs an object with a method called `print` that accepts some text."},
      {"kind":"p","text":"One way to identify suitable objects is by their family tree. The object must belong to a particular class or one of its descendants. This is the basic idea behind *nominal* typing: names and declared relationships establish membership."},
      {"kind":"p","text":"Another way is to inspect the object's advertised capabilities. Does it have the right method, accepting the right sort of argument and returning the right sort of result?"},
      {"kind":"p","text":"This is *structural* typing."},
      {"kind":"p","text":"TypeScript relies heavily on structural compatibility. Two independently written object types can be compatible without either author knowing the other exists. There are qualifications, particularly around private and protected class members, but the shape of an object does a great deal of work."},
      {"kind":"p","text":"Python's ordinary class types are largely nominal. Its typing system also offers `Protocol`, which lets a checker recognize compatible structures without requiring explicit inheritance."},
      {"kind":"p","text":"Neither approach is obviously the grown-up one."},
      {"kind":"p","text":"Structural typing is wonderful when a new printer should work without asking the author of an old printer library for permission. Nominal distinctions are wonderful when two values have identical shapes but dangerously different meanings."},
      {"kind":"p","text":"A customer ID and an order ID might both be integers. Their ability to substitute for each other is not a charming example of flexibility."},
      {"kind":"p","text":"Python's `NewType` and TypeScript patterns commonly called branded types can introduce distinctions a checker understands without requiring elaborate runtime objects. They are useful precisely because the physical representation of a value does not contain its whole meaning."},
    ],
  },
  {
    heading: "The border inspection",
    blocks: [
      {"kind":"p","text":"Now the order arrives over the network."},
      {"kind":"p","text":"The server receives some JSON. There might be a quantity. It might be a number. It might be negative. It might be a perfectly respectable number of pizzas for a wedding and a deeply unreasonable number for a bicycle courier."},
      {"kind":"p","text":"Writing a TypeScript assertion such as `data as Order` does not inspect any of this. Neither does Python's `typing.cast`. Both can persuade a checker to accept a description you supply. Neither makes the description true."},
      {"kind":"p","text":"A runtime validator does a different job. It examines the actual value, checks the required fields and their contents, and rejects or deliberately converts unsuitable input."},
      {"kind":"p","text":"In TypeScript, `unknown` is a useful starting point for uncertain data because it generally requires you to establish something about a value before using it. In Python, `object` can serve a similar purpose in checked code. Both languages also have escape hatches called `any` or `Any`, which allow much more to pass unchecked."},
      {"kind":"p","text":"The difference is roughly the difference between an unopened parcel and a parcel someone has already signed for."},
      {"kind":"p","text":"A good boundary converts uncertain external data into an internal representation the rest of the program can reasonably trust. Ideally, validation and the static description come from the same definition, or are tested against each other. Otherwise, the two accounts of what constitutes an order may quietly drift apart."},
      {"kind":"p","text":"Even a validated order still needs business checks. A valid customer ID does not establish that this customer owns that order."},
    ],
  },
  {
    heading: "When types pay rent",
    blocks: [
      {"kind":"p","text":"Gradual typing lets checked and less-checked code coexist. You can start with the functions that handle orders, leave an old reporting script alone, and improve coverage over time. The exact guarantees depend on checker settings and on how much unchecked information crosses into checked code."},
      {"kind":"p","text":"The best investment is often a distinction that travels far."},
      {"kind":"p","text":"If a value can be missing, say so. If a payment can be pending, successful or declined, consider representing those states explicitly, with the information appropriate to each. A declined payment probably has a reason; a successful one might have a receipt. Now the checker can help prevent somebody from printing a receipt for a payment that never happened."},
      {"kind":"p","text":"Less attractive is a type so clever that six colleagues must convene to understand a three-line function."},
      {"kind":"p","text":"The useful question is not how much of the program has annotations. It is how many mistakes a future change would have to announce before reaching a customer."},
      {"kind":"p","text":"A type earns its rent when it remembers something important on your behalf, particularly on a Friday afternoon when you have quite reasonably stopped wanting to remember anything at all."},
    ],
  },
];;
