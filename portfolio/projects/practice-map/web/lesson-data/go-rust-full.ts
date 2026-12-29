import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A web server receives a photograph, starts a background task to resize it and returns a response. The task still needs the photograph after the request handler has finished. Who keeps the memory alive? Go and Rust have rather different answers, and those answers explain a surprising amount about what it feels like to build software in each language."},
    ],
  },
  {
    heading: "The photograph outlives the photographer",
    blocks: [
      {"kind":"p","text":"A program needs somewhere to put information. Some information has an obvious lifetime: a temporary number used while calculating an answer can disappear when the calculation finishes."},
      {"kind":"p","text":"Other information has a more complicated social life."},
      {"kind":"p","text":"Our photograph might be referenced by a request handler, an image-processing task and a cache. The handler finishes first. The task finishes later. The cache keeps the photograph until it needs the space."},
      {"kind":"p","text":"Releasing the memory too early leaves somebody trying to read bytes that may now belong to something else. Never releasing it makes the server steadily more interested in acquiring additional RAM."},
      {"kind":"p","text":"Both Go and Rust aim to prevent familiar memory-management errors in ordinary safe code. They differ in where much of the bookkeeping happens."},
      {"kind":"p","text":"Go provides a runtime with a garbage collector. Rust uses ownership and borrowing rules checked by the compiler, together with code that performs cleanup when appropriate."},
      {"kind":"p","text":"The first approach can be thought of as discovering which possessions are still in use and the second as establishing who is responsible for each possession before the party starts."},
    ],
  },
  {
    heading: "Go follows the connections",
    blocks: [
      {"kind":"p","text":"In Go, a request handler can pass a reference to data into a function running concurrently. If the handler returns while the other work still needs that data, the implementation can keep the data alive."},
      {"kind":"p","text":"The compiler uses techniques including escape analysis to help decide where values can be stored. A local value doesn't necessarily spend its entire existence on the current function's stack."},
      {"kind":"p","text":"For garbage-collected heap memory, Go's mainstream runtime traces reachability. Starting from places such as active execution stacks and global variables, it follows references to discover objects still reachable by the program."},
      {"kind":"p","text":"Objects that are no longer reachable can be reclaimed."},
      {"kind":"p","text":"The nice part is how little application code needs to know about the exact moment that happens. Several parts of the program can hold references without negotiating who gets the final turn with the memory."},
      {"kind":"p","text":"There are costs. The collector does work, needs memory headroom and can affect latency. Go's collector performs much of its work concurrently with the application, but concurrency doesn't make that work free."},
      {"kind":"p","text":"And reachability isn't usefulness. A cache that retains every photograph forever contains perfectly reachable garbage. The collector will politely preserve the collection."},
      {"kind":"p","text":"It also doesn't know that a file should be closed as soon as writing to it is finished. Go programmers commonly arrange explicit cleanup with `defer`, which schedules a function call for when the surrounding function returns."},
      {"kind":"p","text":"Memory is only one resource whose lifetime matters."},
    ],
  },
  {
    heading: "Rust asks for the paperwork earlier",
    blocks: [
      {"kind":"p","text":"In Rust, an ordinary value has an owner. When ownership ends, its cleanup normally runs automatically."},
      {"kind":"p","text":"Suppose a function creates a `Vec<u8>`, a growable collection of bytes holding our photograph. Passing that vector by value into another function normally transfers ownership. After the move, the original binding can't simply keep using the vector."},
      {"kind":"p","text":"This doesn't ordinarily require copying the entire photograph. Moving the vector can transfer its small control structure while leaving the underlying allocation in place."},
      {"kind":"p","text":"What if the other function only wants to inspect the photograph?"},
      {"kind":"p","text":"It can borrow it. A shared reference allows reading; an exclusive mutable reference allows modification. In the ordinary borrowing model, either multiple shared references or an exclusive mutable reference to the same data are allowed, with the relevant access restrictions enforced over their active lifetimes."},
      {"kind":"p","text":"The borrow checker rejects arrangements that could leave a reference pointing at something that has already gone away."},
      {"kind":"p","text":"That includes a surprisingly ordinary mistake. Imagine keeping a reference to the first element of a growable vector, then adding elements until the vector needs a larger allocation. Moving the contents to that allocation could invalidate the old reference."},
      {"kind":"p","text":"Rust prevents an incompatible borrow from being maintained across such a mutation. The compiler has taken an interest in afternoon plans."},
      {"kind":"p","text":"For our background task, moving the photograph into the task may be the simplest solution. If several tasks genuinely need shared ownership, Rust provides tools such as `Arc`, an atomically reference-counted smart pointer."},
      {"kind":"p","text":"Shared ownership is possible. It's just visible in the design."},
    ],
  },
  {
    heading: "The error is part of the conversation",
    blocks: [
      {"kind":"p","text":"The languages also have recognisably different manners when something goes wrong."},
      {"kind":"p","text":"A Go function commonly returns a result and an `error`. The caller examines the error, often with the familiar `if err != nil`, and decides whether to return it, add context, retry or recover another way."},
      {"kind":"p","text":"The repetition is deliberate in spirit: the failure path is ordinary control flow and is usually close to the operation that failed. Go also has panics, but routine failures such as an absent file are generally represented as errors."},
      {"kind":"p","text":"Rust commonly returns `Result<T, E>`, a value representing either success with a `T` or failure with an `E`."},
      {"kind":"p","text":"The caller can inspect the alternatives with pattern matching. The `?` operator can extract a success or return early with a compatible error, making a sequence of fallible operations relatively compact."},
      {"kind":"p","text":"Neither language chooses a sensible recovery policy on the programmer's behalf. A program can ignore a Go error or use Rust's `unwrap()` in a place where failure is entirely plausible."},
      {"kind":"p","text":"What differs is how strongly and in what form the language forces that possibility to be confronted."},
    ],
  },
  {
    heading: "Several things happening at once",
    blocks: [
      {"kind":"p","text":"Go makes concurrent work particularly approachable. A `go` statement starts a goroutine, a lightweight execution unit managed by the runtime. Channels let goroutines exchange values. Mutexes and other synchronisation tools are available when sharing memory is appropriate."},
      {"kind":"p","text":"A worker receiving photographs over a channel is a natural design."},
      {"kind":"p","text":"But sending a Go slice through a channel doesn't automatically create an independent copy of all its bytes. The sender and receiver may still refer to the same underlying array. Careless concurrent modification can produce a data race."},
      {"kind":"p","text":"Rust's ownership rules extend into concurrency. Traits named `Send` and `Sync` help express which values can safely move across threads or be shared through references. Safe Rust prevents data races, assuming the soundness of the unsafe code and libraries underneath it."},
      {"kind":"p","text":"That leaves plenty of room for deadlocks, incorrect ordering, missed deadlines and two perfectly synchronised operations making the wrong business decision."},
      {"kind":"p","text":"Rust supports operating-system threads and asynchronous programming. Its asynchronous facilities commonly work with an executor supplied by a library, whereas Go's goroutine scheduler is part of the standard runtime experience."},
      {"kind":"p","text":"The contrast is less “one language has concurrency” than “how much concurrency machinery should the language ecosystem select on the programmer's behalf?”"},
    ],
  },
  {
    heading: "Which weekend is worth keeping?",
    blocks: [
      {"kind":"p","text":"Go often suits teams that value a small language, straightforward deployment and an integrated approach to network services and concurrency."},
      {"kind":"p","text":"Rust is particularly attractive when predictable resource ownership, low-level control, memory safety without a tracing garbage collector or close integration with systems code matter enough to justify a more demanding learning curve."},
      {"kind":"p","text":"These are tendencies, not job descriptions. Either can build a web service. Neither guarantees a fast one."},
      {"kind":"p","text":"For a real choice, measure representative memory use, tail latency, throughput and operational complexity. Runtime details evolve; the implementation descriptions here use a June 2024 baseline, so check the current Go runtime documentation and Rust standard library and executor guidance."},
      {"kind":"p","text":"The deepest difference is when the language requires a resource question to be settled. Go is often willing to let the program run and inspect what remains reachable. Rust would prefer a convincing account of the relationships before compilation finishes."},
      {"kind":"p","text":"Both approaches can save a weekend. They tend to save different weekends."},
    ],
  },
];;
