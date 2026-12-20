import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A web server spends an extraordinary amount of its working life waiting for other computers. It waits for a database, a payment provider, a file store. An asynchronous program makes an appealing proposal: while we are waiting for one customer's answer, perhaps we could attend to another customer. The interesting engineering begins when all the customers arrive at once."},
    ],
  },
  {
    heading: "The clerk with a very good notebook",
    blocks: [
      {"kind":"p","text":"Imagine a hotel reception desk staffed by one clerk."},
      {"kind":"p","text":"A guest asks whether a room is ready. The clerk phones housekeeping. Rather than hold the receiver in silence until somebody answers, the clerk leaves a request, notes what to do when the reply arrives, and attends to the next guest."},
      {"kind":"p","text":"There is still only one clerk. But several guests' requests are in progress."},
      {"kind":"p","text":"This is concurrency: work on multiple activities overlaps in time. Parallelism means work is actually being performed simultaneously. The distinction is easy to miss because both can make a queue move faster."},
      {"kind":"p","text":"In a typical JavaScript execution environment, an event loop arranges for pieces of JavaScript to run on a thread. Python's `asyncio` offers a comparable model: an event loop runs callbacks and advances tasks."},
      {"kind":"p","text":"Meanwhile, an operating system can be handling network traffic. A database can be searching an index. A runtime might delegate certain operations to worker threads. There may be plenty of genuine parallelism elsewhere."},
      {"kind":"p","text":"The clerk is simply not doing two pieces of paperwork at the same instant."},
    ],
  },
  {
    heading: "What happens at an await",
    blocks: [
      {"kind":"p","text":"Consider a function that requests a customer's account balance and then uses the answer to prepare a statement."},
      {"kind":"p","text":"In JavaScript, calling an `async` function starts executing its body, ordinarily until it reaches its first suspension or finishes. The call returns a promise: an object representing an eventual result or failure."},
      {"kind":"p","text":"In Python, calling an `async def` function ordinarily produces a coroutine object. The body does not begin merely because you have obtained that object. You can await it or schedule it as a task, for example with `asyncio.create_task`."},
      {"kind":"p","text":"This small difference explains a surprising number of programs that appear to be politely waiting for themselves."},
      {"kind":"p","text":"When an operation cannot yet provide a result, `await` can suspend the current activity. Its unfinished business is retained. The event loop can run something else, and the activity can resume when the result becomes available."},
      {"kind":"p","text":"There is a subtle difference here too. JavaScript continues after an `await` asynchronously, even with an already fulfilled promise. In Python, awaiting something that can complete immediately need not yield control to another task."},
      {"kind":"p","text":"So `await` is not a universal instruction to give everybody else a turn."},
      {"kind":"p","text":"Nor is it a command to start everything at once. If you await the account lookup before starting an independent address lookup, the two waits will ordinarily happen in sequence. If both can safely proceed together, you can initiate both before waiting for their combined result."},
      {"kind":"p","text":"The word *independent* is doing useful work. You cannot sensibly request the details of an account whose identity you have yet to discover."},
    ],
  },
  {
    heading: "There is more than one queue",
    blocks: [
      {"kind":"p","text":"Suppose housekeeping replies just as the clerk finishes checking in a guest. Who gets attention next?"},
      {"kind":"p","text":"JavaScript's answer depends partly on its host environment. In a browser, there are tasks associated with things such as events and timers. There is also a microtask queue used for work including promise reactions."},
      {"kind":"p","text":"At a typical microtask checkpoint, the browser drains pending microtasks, including new ones they enqueue, before proceeding to later work. A chain that continually replenishes the queue can delay other tasks and opportunities to render the page."},
      {"kind":"p","text":"This is why a timer requesting zero delay is not a reservation for the very next instant."},
      {"kind":"p","text":"Node.js has its own scheduling phases and conventions. Python's `asyncio` has its own rules for ready callbacks, timers and I/O. Transplanting a memorized browser queue diagram into either environment is a poor investment."},
      {"kind":"p","text":"The portable lesson is that becoming ready and being run are separate events."},
      {"kind":"p","text":"If your JavaScript callback spends a long time resizing an image in a tight loop, a completed network request may sit waiting for attention. A CPU-heavy Python function called directly inside an `asyncio` task can produce the same effect."},
      {"kind":"p","text":"Adding `async` to the function's nameplate does not add a second clerk."},
    ],
  },
  {
    heading: "The queue you forgot you owned",
    blocks: [
      {"kind":"p","text":"Now imagine the hotel accepts reservations faster than housekeeping can prepare rooms."},
      {"kind":"p","text":"It is tempting to create an asynchronous task for every incoming request. Tasks are relatively cheap. Unfortunately, each unfinished task may retain customer information, buffers, connections and a touching belief in eventual success."},
      {"kind":"p","text":"If arrivals sustainably exceed completions, unfinished work accumulates somewhere."},
      {"kind":"p","text":"*Backpressure* means arranging for a slow consumer to influence how much work a producer sends or starts. A bounded Python `asyncio.Queue`, for example, can make a producer wait when the queue is full. JavaScript streams provide mechanisms for respecting a consumer's capacity to accept more data."},
      {"kind":"p","text":"A concurrency limit is related but not identical. A semaphore might restrict database work to a manageable number of simultaneous operations. Creating an unlimited population of tasks waiting for that semaphore still leaves you with an unlimited waiting room."},
      {"kind":"p","text":"Sometimes the right answer is to pause reading. Sometimes it is to reject new work quickly, ask clients to retry later, or discard obsolete updates. A live map need not lovingly render every location a delivery van occupied while the browser was asleep."},
      {"kind":"p","text":"These are product decisions as much as scheduling decisions. Which work is still worth doing?"},
    ],
  },
  {
    heading: "The customer has left",
    blocks: [
      {"kind":"p","text":"A guest gives up and walks out. Housekeeping is still preparing the room."},
      {"kind":"p","text":"Cancellation is the attempt to carry that news through a running system."},
      {"kind":"p","text":"In JavaScript, an `AbortController` can signal cancellation to operations that support its signal, such as a compatible `fetch` request. A promise itself does not supply a universal mechanism for stopping whatever produced it."},
      {"kind":"p","text":"In `asyncio`, cancelling a task requests that a cancellation exception be delivered to its coroutine at an opportunity for the loop to do so. Cleanup belongs in places such as `finally` blocks. Suppressing cancellation carelessly can interfere with the coordination of larger groups of tasks."},
      {"kind":"p","text":"Python's `TaskGroup` helps give related tasks a shared lifetime. If a child fails with an ordinary unhandled exception, the group generally cancels its remaining children and waits for them. JavaScript's `Promise.all` rejects on an input rejection, but does not automatically stop the other operations."},
      {"kind":"p","text":"And neither language can recall an email that a remote server has already sent."},
      {"kind":"p","text":"That is the deepest limit of the hotel analogy. The clerk's notebook is not the whole hotel. A reliable asynchronous design accounts for work outside the notebook too: who owns it, how much may accumulate, what happens if it fails, and whether it still makes sense after the guest has gone home."},
    ],
  },
];;
