import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A program asks for a hundred bytes of memory. The computer supplies them. This sounds like a completed transaction until you ask who must return them, what happens if somebody keeps their address and whether the hundred bytes contain anything worth reading. C, C++ and Zig tell three different stories about how much of that conversation belongs in the language."},
    ],
  },
  {
    heading: "An address is not a property deed",
    blocks: [
      {"kind":"p","text":"Imagine a row of numbered lockers."},
      {"kind":"p","text":"A pointer is a little like a note containing a locker number. The note is small. Whatever lives in the locker might be enormous. Copy the note and you have two ways to find the same locker, not two copies of its contents."},
      {"kind":"p","text":"This gives pointers their extraordinary usefulness. A function can receive access to a large data structure without copying the whole thing."},
      {"kind":"p","text":"It also gives them their difficulties. The note doesn't necessarily tell you whether the locker still belongs to you, whether you're authorised to change its contents or how many neighbouring lockers form part of the same reservation."},
      {"kind":"p","text":"Real pointers have language rules beyond the numerical address, including rules concerning which objects they may access and how arithmetic on them works. Treating them as ordinary integers with better public relations will eventually cause trouble."},
      {"kind":"p","text":"Suppose a C program reserves space for a hundred characters using `malloc(100)`. It receives a pointer on success, or a null pointer if the allocation fails. The allocated bytes haven't been initialised for the program's use."},
      {"kind":"p","text":"The application must arrange to initialise whatever it reads, stay inside the allocation and eventually release it with the appropriate operation, here `free`."},
      {"kind":"p","text":"Now suppose two variables hold pointers to those same bytes. Freeing the allocation through one of them doesn't automatically update the other."},
      {"kind":"p","text":"The second pointer is no longer a valid way to access that object. The physical memory might still contain the old bytes. The reservation has ended."},
    ],
  },
  {
    heading: "The most misunderstood word in C",
    blocks: [
      {"kind":"p","text":"What happens if the program reads through that stale pointer?"},
      {"kind":"p","text":"A popular answer is that it reads whatever happens to be there. Another is that the program crashes. Both describe things you might observe."},
      {"kind":"p","text":"Neither describes the language rule."},
      {"kind":"p","text":"In C, accessing an object after its lifetime ends can invoke **undefined behaviour**. The language standard imposes no requirements on the behaviour of a program in such a case."},
      {"kind":"p","text":"This is more consequential than receiving an unpredictable value."},
      {"kind":"p","text":"A compiler is allowed to optimise on the assumption that defined executions respect the language's rules. If a particular circumstance could only arise through undefined behaviour, the compiler may conclude that it needn't preserve behaviour for that circumstance."},
      {"kind":"p","text":"As a result, apparent safeguards can sometimes disappear during optimisation, and symptoms can change when you add logging. The machine executing the final instructions doesn't know that the original source code looked reassuring."},
      {"kind":"p","text":"Signed integer overflow is another classic example in C and C++: ordinary signed arithmetic that produces an unrepresentable result has undefined behaviour. Unsigned arithmetic, by contrast, has defined modular behaviour, though that doesn't automatically make a wrapped-around allocation size correct."},
      {"kind":"p","text":"Undefined behaviour isn't a special runtime event that the processor must announce. It's a hole in the contract between your program and the language implementation."},
      {"kind":"p","text":"Warnings, static analysis and runtime sanitizers are valuable precisely because the ordinary execution environment may make no announcement at all. They find many mistakes, not every possible one."},
    ],
  },
  {
    heading: "C++ puts someone in charge",
    blocks: [
      {"kind":"p","text":"C++ retained much of C's low-level vocabulary while developing a powerful convention for managing ownership: **RAII**, short for Resource Acquisition Is Initialization."},
      {"kind":"p","text":"The name sounds as though it escaped from a committee meeting. The idea is excellent."},
      {"kind":"p","text":"Put responsibility for a resource inside an object. Establish its usable state through construction. Arrange for the object's destructor to release the resource when the object's lifetime ends."},
      {"kind":"p","text":"A local `std::vector` can own a dynamically allocated collection. Exit its scope normally or through ordinary exception unwinding, and its destructor arranges the necessary cleanup."},
      {"kind":"p","text":"You can return early from five different places in a function without writing five separate reminders to release the vector's storage."},
      {"kind":"p","text":"The same technique applies to files, locks and network connections. A lock guard can acquire a mutex when constructed and release it when destroyed. The deadline for remembering to unlock has moved from every exit path to the design of one small class."},
      {"kind":"p","text":"C++ also provides smart pointers. `std::unique_ptr` expresses exclusive ownership of an object. Ownership can move. `std::shared_ptr` supports shared ownership through reference counting, though cycles of owning references require care."},
      {"kind":"p","text":"None of this makes a raw pointer into a lifetime guarantee. A reference to an element of a vector can still become invalid when the vector reallocates its storage."},
      {"kind":"p","text":"RAII answers the question “Who releases this resource?” beautifully. Other questions, such as “Can this observer outlive the owner?”, can still require careful design."},
    ],
  },
  {
    heading: "Zig would like to see the bill",
    blocks: [
      {"kind":"p","text":"Zig revisits many of the jobs C is used for: systems programming, working close to hardware and building software that needs to cooperate with existing C libraries."},
      {"kind":"p","text":"One of its distinctive conventions is to make allocation particularly visible."},
      {"kind":"p","text":"An **allocator** is a mechanism for handing out and, where supported, reclaiming memory. A function that needs dynamic storage can accept an allocator supplied by its caller."},
      {"kind":"p","text":"Why bother? Because different jobs have remarkably different ideas of a convenient lifetime."},
      {"kind":"p","text":"Imagine parsing a configuration file. The parser builds hundreds of small structures, uses them together and eventually discards the whole collection."},
      {"kind":"p","text":"An arena allocator can obtain chunks of storage, serve many small allocations from them and reclaim the arena's allocations together. No need to individually negotiate the departure of every tiny syntax node."},
      {"kind":"p","text":"For a small embedded program, a fixed buffer might be more appropriate. For testing, an allocator with diagnostics may help uncover leaks or incorrect frees."},
      {"kind":"p","text":"By accepting an allocator, a library can leave the storage policy to the part of the application that understands the workload."},
      {"kind":"p","text":"Zig also has `defer` for arranging cleanup when a scope exits, and `errdefer` for cleanup when a scope exits through an error. Its error-union model makes allocation failure an ordinary possibility for code to handle or propagate."},
      {"kind":"p","text":"These mechanisms help make responsibility visible. They don't automatically prove that a pointer remains valid, or that a caller chose an arena whose lifetime is long enough for the returned data."},
      {"kind":"p","text":"Zig's language and standard library have been evolving substantially. These concepts reflect a June 2024 baseline; for December 2026 code, consult the language reference and standard library for the exact Zig version in use, especially allocator interfaces and safety-check behaviour."},
    ],
  },
  {
    heading: "What manual memory actually means",
    blocks: [
      {"kind":"p","text":"All three languages can use sophisticated allocation strategies. C programs can employ arenas. C++ has allocator interfaces and memory resources. Zig programs can wrap ownership and cleanup in reusable abstractions."},
      {"kind":"p","text":"The interesting difference is which habits each language makes convenient, conventional or automatic."},
      {"kind":"p","text":"C gives you a relatively direct language for describing storage and operations on it, with substantial responsibility left to the programmer and the surrounding libraries."},
      {"kind":"p","text":"Modern C++ encourages resource-owning types that perform cleanup as part of their normal lifetimes."},
      {"kind":"p","text":"Zig gives particular prominence to explicit allocation policy, visible errors and scope-based cleanup."},
      {"kind":"p","text":"New languages keep revisiting C partly because its territory hasn't disappeared. Operating systems, embedded devices, existing libraries and hardware interfaces still demand control over representation, cost and resource use. What keeps changing is our appetite for managing those demands with handwritten conventions alone."},
      {"kind":"p","text":"When reviewing a piece of low-level code, try following one allocation through its entire life. Who requested it? How much space is there? Which parts have been initialised? Who may change them? Which references might still exist when the storage is released?"},
      {"kind":"p","text":"If the answers are easy to find, the design is doing useful work."},
      {"kind":"p","text":"If the answers depend on remembering what a colleague said near the coffee machine in February, you have discovered a fourth memory-management strategy. It has a rather short effective lifetime."},
    ],
  },
];;
