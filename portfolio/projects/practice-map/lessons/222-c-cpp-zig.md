<!-- lesson-meta: {"practicePrompt":"Trace the lifetime of a dynamically allocated buffer through creation, use, an early error and successful return. Describe how you would assign cleanup responsibility in C, express it with an owning C++ type and select an allocator and cleanup scope in Zig.","checkPrompt":"Explain why copying a pointer does not copy ownership or storage, what undefined behaviour means and how RAII differs from explicit scope-based cleanup. Give a workload where an arena allocator is appropriate and one where its lifetime would be a problem."} -->
<!-- lesson-theory: {"problem":"Low-level programming is often reduced to remembering when to free memory, obscuring the separate questions of valid access, ownership, object lifetime, allocation policy and error handling.","model":"A pointer provides a means of access under language-specific rules, not an automatic guarantee of ownership or validity. C commonly leaves resource discipline to explicit conventions, C++ can tie cleanup to object lifetime and Zig emphasises visible allocation policy and scope-based cleanup. All three require designs that respect the lifetimes of outstanding references.","mechanics":"Allocation provides storage that must be used within its bounds and lifetime. Undefined behaviour removes language-level guarantees for affected executions. C++ constructors and destructors pair resource acquisition with release. Smart pointers encode selected ownership policies. Allocators provide different storage and reclamation strategies. Zig defer and errdefer arrange cleanup on relevant scope exits.","pitfalls":["Treating a pointer as proof that an object still exists","Reading uninitialised storage","Assuming a freed allocation remains safe until overwritten","Expecting undefined behaviour to produce a reliable crash","Confusing unsigned wraparound with correct size calculation","Assuming RAII protects every non-owning reference","Creating cycles of owning reference-counted pointers","Returning data backed by an arena that is about to be destroyed","Assuming scope-based cleanup proves memory safety"],"whenNot":"This lesson is not a complete language-lawyer account of pointer provenance, object representation, exceptions or platform-specific allocation. Zig details use a June 2024 baseline and require verification against the chosen compiler version; C and C++ code should likewise be reviewed against its selected standard and implementation."} -->

# C, C++ and Zig: manual memory without the folklore

A program asks for a hundred bytes of memory. The computer supplies them. This sounds like a completed transaction until you ask who must return them, what happens if somebody keeps their address and whether the hundred bytes contain anything worth reading. C, C++ and Zig tell three different stories about how much of that conversation belongs in the language.

## An address is not a property deed

Imagine a row of numbered lockers.

A pointer is a little like a note containing a locker number. The note is small. Whatever lives in the locker might be enormous. Copy the note and you have two ways to find the same locker, not two copies of its contents.

This gives pointers their extraordinary usefulness. A function can receive access to a large data structure without copying the whole thing.

It also gives them their difficulties. The note doesn't necessarily tell you whether the locker still belongs to you, whether you're authorised to change its contents or how many neighbouring lockers form part of the same reservation.

Real pointers have language rules beyond the numerical address, including rules concerning which objects they may access and how arithmetic on them works. Treating them as ordinary integers with better public relations will eventually cause trouble.

Suppose a C program reserves space for a hundred characters using `malloc(100)`. It receives a pointer on success, or a null pointer if the allocation fails. The allocated bytes haven't been initialised for the program's use.

The application must arrange to initialise whatever it reads, stay inside the allocation and eventually release it with the appropriate operation, here `free`.

Now suppose two variables hold pointers to those same bytes. Freeing the allocation through one of them doesn't automatically update the other.

The second pointer is no longer a valid way to access that object. The physical memory might still contain the old bytes. The reservation has ended.

## The most misunderstood word in C

What happens if the program reads through that stale pointer?

A popular answer is that it reads whatever happens to be there. Another is that the program crashes. Both describe things you might observe.

Neither describes the language rule.

In C, accessing an object after its lifetime ends can invoke **undefined behaviour**. The language standard imposes no requirements on the behaviour of a program in such a case.

This is more consequential than receiving an unpredictable value.

A compiler is allowed to optimise on the assumption that defined executions respect the language's rules. If a particular circumstance could only arise through undefined behaviour, the compiler may conclude that it needn't preserve behaviour for that circumstance.

As a result, apparent safeguards can sometimes disappear during optimisation, and symptoms can change when you add logging. The machine executing the final instructions doesn't know that the original source code looked reassuring.

Signed integer overflow is another classic example in C and C++: ordinary signed arithmetic that produces an unrepresentable result has undefined behaviour. Unsigned arithmetic, by contrast, has defined modular behaviour, though that doesn't automatically make a wrapped-around allocation size correct.

Undefined behaviour isn't a special runtime event that the processor must announce. It's a hole in the contract between your program and the language implementation.

Warnings, static analysis and runtime sanitizers are valuable precisely because the ordinary execution environment may make no announcement at all. They find many mistakes, not every possible one.

## C++ puts someone in charge

C++ retained much of C's low-level vocabulary while developing a powerful convention for managing ownership: **RAII**, short for Resource Acquisition Is Initialization.

The name sounds as though it escaped from a committee meeting. The idea is excellent.

Put responsibility for a resource inside an object. Establish its usable state through construction. Arrange for the object's destructor to release the resource when the object's lifetime ends.

A local `std::vector` can own a dynamically allocated collection. Exit its scope normally or through ordinary exception unwinding, and its destructor arranges the necessary cleanup.

You can return early from five different places in a function without writing five separate reminders to release the vector's storage.

The same technique applies to files, locks and network connections. A lock guard can acquire a mutex when constructed and release it when destroyed. The deadline for remembering to unlock has moved from every exit path to the design of one small class.

C++ also provides smart pointers. `std::unique_ptr` expresses exclusive ownership of an object. Ownership can move. `std::shared_ptr` supports shared ownership through reference counting, though cycles of owning references require care.

None of this makes a raw pointer into a lifetime guarantee. A reference to an element of a vector can still become invalid when the vector reallocates its storage.

RAII answers the question “Who releases this resource?” beautifully. Other questions, such as “Can this observer outlive the owner?”, can still require careful design.

## Zig would like to see the bill

Zig revisits many of the jobs C is used for: systems programming, working close to hardware and building software that needs to cooperate with existing C libraries.

One of its distinctive conventions is to make allocation particularly visible.

An **allocator** is a mechanism for handing out and, where supported, reclaiming memory. A function that needs dynamic storage can accept an allocator supplied by its caller.

Why bother? Because different jobs have remarkably different ideas of a convenient lifetime.

Imagine parsing a configuration file. The parser builds hundreds of small structures, uses them together and eventually discards the whole collection.

An arena allocator can obtain chunks of storage, serve many small allocations from them and reclaim the arena's allocations together. No need to individually negotiate the departure of every tiny syntax node.

For a small embedded program, a fixed buffer might be more appropriate. For testing, an allocator with diagnostics may help uncover leaks or incorrect frees.

By accepting an allocator, a library can leave the storage policy to the part of the application that understands the workload.

Zig also has `defer` for arranging cleanup when a scope exits, and `errdefer` for cleanup when a scope exits through an error. Its error-union model makes allocation failure an ordinary possibility for code to handle or propagate.

These mechanisms help make responsibility visible. They don't automatically prove that a pointer remains valid, or that a caller chose an arena whose lifetime is long enough for the returned data.

Zig's language and standard library have been evolving substantially. These concepts reflect a June 2024 baseline; for December 2026 code, consult the language reference and standard library for the exact Zig version in use, especially allocator interfaces and safety-check behaviour.

## What manual memory actually means

All three languages can use sophisticated allocation strategies. C programs can employ arenas. C++ has allocator interfaces and memory resources. Zig programs can wrap ownership and cleanup in reusable abstractions.

The interesting difference is which habits each language makes convenient, conventional or automatic.

C gives you a relatively direct language for describing storage and operations on it, with substantial responsibility left to the programmer and the surrounding libraries.

Modern C++ encourages resource-owning types that perform cleanup as part of their normal lifetimes.

Zig gives particular prominence to explicit allocation policy, visible errors and scope-based cleanup.

New languages keep revisiting C partly because its territory hasn't disappeared. Operating systems, embedded devices, existing libraries and hardware interfaces still demand control over representation, cost and resource use. What keeps changing is our appetite for managing those demands with handwritten conventions alone.

When reviewing a piece of low-level code, try following one allocation through its entire life. Who requested it? How much space is there? Which parts have been initialised? Who may change them? Which references might still exist when the storage is released?

If the answers are easy to find, the design is doing useful work.

If the answers depend on remembering what a colleague said near the coffee machine in February, you have discovered a fourth memory-management strategy. It has a rather short effective lifetime.
