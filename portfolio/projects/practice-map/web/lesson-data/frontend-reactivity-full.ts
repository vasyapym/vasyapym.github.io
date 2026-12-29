import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A shopping basket contains three apples. A shopper presses the plus button. The little number changes, the subtotal changes, the delivery offer might change, and a screen reader may need to announce the new result. React, Vue and Svelte are three influential answers to a surprisingly deep question: once a fact changes, how does the rest of the screen find out?"},
    ],
  },
  {
    heading: "The expensive part of remembering",
    blocks: [
      {"kind":"p","text":"The entire interaction could be written by hand: find the quantity element in the browser's document, change its text, calculate the subtotal, find that element, update it, reconsider the delivery offer and continue until everything agrees."},
      {"kind":"p","text":"This works beautifully while everything fits on a napkin."},
      {"kind":"p","text":"Then somebody adds a discount. Somebody else adds a second way to change quantities. Soon there are several paths through the program that must remember the same list of consequences."},
      {"kind":"p","text":"The browser's representation of the document is called the DOM. Updating the DOM is useful work. Remembering every place that needs updating is the particularly treacherous work."},
      {"kind":"p","text":"Reactive user-interface frameworks instead describe relationships. The subtotal depends on the items. The delivery offer depends on the subtotal. The screen depends on all three."},
      {"kind":"p","text":"The frameworks differ in how they discover those relationships, what they repeat when something changes, and which details they allow to be forgotten."},
    ],
  },
  {
    heading: "React: describe the screen again",
    blocks: [
      {"kind":"p","text":"In React, a component is often a function that takes information and returns a description of part of the interface."},
      {"kind":"p","text":"Imagine a basket component whose state contains the items. At one particular render, the component sees those items and calculates what the basket should look like. Its buttons also receive event handlers created with that render's view of the world."},
      {"kind":"p","text":"When a state update is requested, React schedules work. It can call components again to obtain fresh descriptions, work out how those descriptions relate to what was there before, and commit the necessary changes to the actual DOM."},
      {"kind":"p","text":"The lightweight descriptions involved in this process are often discussed under the label *virtual DOM*."},
      {"kind":"p","text":"An important pleasure of React is that the subtotal calculation can be written as ordinary code. If the component renders again, it can calculate the subtotal again. No separate instruction is needed announcing that apples affect arithmetic."},
      {"kind":"p","text":"An important surprise is that a state variable behaves like a snapshot for a particular render."},
      {"kind":"p","text":"Suppose the quantity is three. Inside one event handler, requesting `setQuantity(quantity + 1)` twice makes both expressions calculate four from the same three. That does not express two successive increments."},
      {"kind":"p","text":"The alternative, `setQuantity(q => q + 1)`, describes a transformation of pending state. Queue that transformation twice and the two increments can compose."},
      {"kind":"p","text":"There is also a difference between rendering and committing. React may perform rendering work that never becomes visible. This is one reason a component's rendering logic should not send an invoice, launch an irreversible purchase or otherwise take liberties with the outside world."},
      {"kind":"p","text":"A description of a screen is allowed to be reconsidered. An invoice is less philosophical."},
    ],
  },
  {
    heading: "Vue: notice what was read",
    blocks: [
      {"kind":"p","text":"Vue approaches the problem from another direction."},
      {"kind":"p","text":"With Vue 3's reactive objects and refs, the system can observe access to reactive state. While a tracked computation runs, Vue can record which reactive properties it reads. When relevant properties change, the system knows which dependents may need attention."},
      {"kind":"p","text":"Consider a computed subtotal. It reads quantities and prices. Provided the dependencies are reactive, Vue can cache the result and invalidate it when those dependencies change."},
      {"kind":"p","text":"There is an elegant consequence. Suppose a discount calculation reads a membership level only when a promotion is active. The set of dependencies can change as the computation takes different branches."},
      {"kind":"p","text":"The relationships emerge from what the program actually reads, not merely from a list somebody typed beside it."},
      {"kind":"p","text":"This family of techniques is often discussed in terms of *signals*: reactive values that notify dependent computations when they change. Vue's refs have much in common with that idea, although its complete reactivity system is broader."},
      {"kind":"p","text":"Vue also uses a virtual DOM in its ordinary rendering architecture. Its template compiler can give the runtime information about which parts of a description are dynamic."},
      {"kind":"p","text":"So the popular contest between virtual DOM and signals is a little like asking whether a restaurant uses a booking system or an oven. One helps decide which work is needed; the other concerns a different stage of getting dinner onto the table."},
      {"kind":"p","text":"Vue's convenience has edges. Copy a primitive value out of a reactive object into an ordinary local variable, and that local copy does not continue following the property. The system can track accesses it gets to observe. It cannot supervise every number that has ever passed through the building."},
    ],
  },
  {
    heading: "Svelte: move some thinking earlier",
    blocks: [
      {"kind":"p","text":"Svelte asks how much the framework can learn while building the application, before a customer opens it."},
      {"kind":"p","text":"Its compiler examines components and generates JavaScript to create and update the interface. Rather than relying on a general-purpose virtual DOM comparison for ordinary updates, the generated code can target the relevant DOM operations."},
      {"kind":"p","text":"In classic Svelte, assignments to component variables play an important role in signalling updates. A reactive declaration marked with `$:` can express that a subtotal should be recomputed from other values. The compiler analyzes references to determine dependencies."},
      {"kind":"p","text":"That approach has a revealing limitation. If an important dependency is hidden inside a function, a purely static analysis of the surrounding declaration may not see it."},
      {"kind":"p","text":"As of June 2024, Svelte 5 was developing a newer model called runes, including `$state` and `$derived`, with runtime dependency tracking for derived computations. Check the documentation for the Svelte version actually in use before borrowing syntax from a tutorial. The compiler is central to both approaches; what it arranges for the runtime to discover has changed."},
      {"kind":"p","text":"Compiler magic, in other words, is a division of labour. Some decisions can be made once when building the application. Others require knowledge of what the user just did."},
    ],
  },
  {
    heading: "The fact that is probably best deleted",
    blocks: [
      {"kind":"p","text":"Suppose the basket stores its items, its subtotal and whether the customer qualifies for free delivery."},
      {"kind":"p","text":"That sounds reasonable. It may also be two facts too many."},
      {"kind":"p","text":"If the subtotal follows entirely from the items, and the delivery offer follows entirely from the subtotal and a known policy, storing all three independently creates opportunities for disagreement."},
      {"kind":"p","text":"React can calculate derived values while rendering. Vue can express them as computed values. Svelte can express reactive derivations. Whatever the tool, the design worth considering keeps the independent facts and derives the consequences."},
      {"kind":"p","text":"There are exceptions. The price a customer accepted yesterday is a historical fact, even if a different price could be calculated from today's catalogue."},
      {"kind":"p","text":"And there are genuine effects: saving a basket to a server, subscribing to notifications, controlling a video player. Those involve systems outside the neat little world of derived values. They need decisions about timing, cleanup and obsolete work."},
      {"kind":"p","text":"The most useful architectural question is therefore one that can be asked before choosing a framework: which facts can change independently, and which are merely other ways of looking at them?"},
      {"kind":"p","text":"Answer it well and the framework gets a much smaller mystery to solve every time somebody buys another apple."},
    ],
  },
];;
