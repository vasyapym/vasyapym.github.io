<!-- lesson-meta: {"practicePrompt":"Design a customer page that lists recent orders and describe how Django, Rails or Laravel might obtain the data. Sketch the queries produced by loading each relationship separately, then propose a batched alternative and list the measurements needed to compare them.","checkPrompt":"Explain dynamic dispatch without confusing it with dynamic typing. Describe how a framework can create apparently unwritten behaviour, how an ORM can produce N+1 queries and how a claim that a language is slow would be investigated."} -->
<!-- lesson-theory: {"problem":"Concise framework code often hides both useful runtime machinery and expensive operations, making developers attribute behaviour or poor performance to the wrong layer.","model":"Python, Ruby and PHP allow frameworks to turn declarations and runtime conventions into application behaviour. ORMs translate object-oriented requests into relational operations. Application performance depends on where the actual work takes place, not merely on the syntax used to request it.","mechanics":"Dynamic dispatch selects behaviour using the receiving object. Framework metaprogramming installs or derives behaviour from declarations. Model metadata maps application concepts to database structures. Relationship access can trigger additional queries. Eager or batched loading changes the query pattern. Profiling separates language execution from database, network and native-library costs.","pitfalls":["Equating dynamic typing with an absence of types","Treating dynamic dispatch as exclusive to scripting languages","Assuming a method must appear literally in the application source","Confusing a concise ORM expression with a cheap database operation","Loading relationships separately inside a large loop","Assuming one large join is always optimal","Comparing runtime speed without controlling workload and configuration","Rewriting an application before identifying its bottleneck"],"whenNot":"This model does not rank current runtimes or cover every Python, Ruby or PHP framework and deployment style. Framework and runtime descriptions use a June 2024 baseline; check current releases, ORM documentation and representative benchmarks before choosing a stack."} -->

# Python, Ruby and PHP: three scripting languages that grew a web framework

Asking a Python developer, a Ruby developer and a PHP developer how to display a customer's recent orders may receive three rather different-looking pieces of code. Following them down to the database, there is a good chance of finding three remarkably similar requests for information, possibly including ninety-nine that nobody meant to make.

## The little program that met the internet

There's a particular pleasure in writing a small script. Read a file. Extract something interesting. Print the answer. The distance between having an idea and seeing whether it was a good idea can be delightfully short.

Python, Ruby and PHP all made this kind of work accessible, though they arrived at it from different directions.

Python developed as a general-purpose language with a strong emphasis on readable code. Ruby put considerable energy into the experience of programming with objects. PHP grew out of tools for producing dynamic web pages and became deeply associated with server-side web development.

None stayed particularly small in ambition.

A web application might have begun as a script that received a request and printed some HTML. Then it needed to remember users, validate forms, query a database, route different URLs to different behaviour and return useful error pages.

After sufficiently many applications had independently discovered that passwords were a serious subject, it became appealing to share some machinery.

Enter Django in Python, Ruby on Rails in Ruby and Laravel in PHP.

Each supplies conventions and components for building web applications. Each also demonstrates how a flexible programming language can make an enormous amount of machinery feel like a few ordinary lines of code.

## Who answers when a method is called?

Imagine a function that sends a receipt. It receives an object called `notifier` and asks it to send a message.

One notifier sends email. Another delivers a text message. A third, used in tests, puts the message in a list and goes home early.

How does the program know which sending behaviour to use?

In a typical object-oriented design, the answer depends on the actual object receiving the request. Looking up the appropriate behaviour at runtime is called **dynamic dispatch**.

Python code might read `notifier.send(message)`. Ruby can look almost identical. PHP uses `notifier` with its variable marker and an arrow: `$notifier->send($message)`.

The surface differences are modest. Underneath, the languages have distinct rules for finding methods, handling inheritance and responding to missing attributes or calls.

An important distinction: dynamic dispatch isn't exclusive to dynamically typed languages. Statically typed languages can also choose a method implementation at runtime.

What Python and Ruby make particularly easy is writing code that simply tries an operation without requiring the participating objects to declare a common interface beforehand. PHP also supports flexible runtime behaviour, alongside explicit interfaces and an increasingly substantial system of type declarations.

Dynamic typing doesn't mean values have no types. Try treating a list of customers as a suitably formatted invoice and the language will eventually have questions. The flexibility concerns when and how certain assumptions are checked.

## A method nobody remembers writing

Imagine meeting this line in a Python application:

`Order.objects.filter(status="paid")`

Where did `objects` come from? Who wrote the code that understands `status`? How does the result know how to turn itself into a database query?

Some of the answer is ordinary library design. Some is **metaprogramming**: code that inspects, creates or modifies the structures other code uses.

Python frameworks can employ descriptors, decorators and metaclasses to arrange behaviour when classes are defined and attributes are accessed. Django's model machinery collects field declarations and builds useful information about the resulting model.

Ruby makes it particularly natural to run code in the body of a class definition. A Rails declaration such as `has_many :orders` calls framework code that prepares methods and behaviour for that relationship.

PHP offers mechanisms including reflection and special methods that can intercept certain otherwise undefined or inaccessible operations. Laravel's Eloquent models use dynamic property access to expose attributes and relationships.

These are different techniques serving a similar ambition: let developers describe something once, then derive useful behaviour from the description.

The appeal is real. So is the occasional sensation that the application has been written by someone who knows how to leave a room without opening the door.

When debugging, ask when the behaviour was installed. At class definition? During application startup? When an attribute was first read? The apparently magical method usually has a perfectly respectable work history.

## Three ways to ask for orders

Django's ORM, Rails' Active Record and Laravel's Eloquent all help translate between program objects and relational databases.

An **object-relational mapper**, or ORM, allows many common database operations to be expressed in the language of the application. A customer, its orders and the conditions under which those orders should be fetched can all be described.

The translation is convenient partly because it removes the need to think about SQL all the time.

Unfortunately, the database continues to think about SQL almost exclusively.

Suppose a page displays a list of customers and each customer's recent orders. The application fetches the customers in one query. Then, while rendering the list, it fetches orders separately for each customer.

For 100 customers, that can mean 101 queries. This common pattern is called the **N+1 query problem**.

From the viewpoint of an individual object, asking for its orders is a beautifully local operation. From the viewpoint of the whole page, the application has arranged a lengthy correspondence with a database.

Frameworks provide ways to fetch related information in advance, often using joins or additional queries over batches of identifiers. The right approach depends on the relationships, filters and amount of data.

One enormous join isn't automatically better either. It can duplicate parent information across many rows or retrieve far more than the page needs.

A useful trick is to inspect the generated SQL and count the queries for a representative request. Abstractions become much less frightening once seen from underneath.

## The slow language investigation

Suppose the page takes nearly a second to load. Someone proposes rewriting it in a faster language.

Perhaps that's sensible. First, where did the second go?

The application may have spent most of it waiting for database responses. It may have been serialising a huge result, resizing photographs, calculating prices or waiting for an external service. The distinction determines what a faster method call could possibly save.

There's a mathematical limit here. If only a small fraction of a request is spent doing work that a language change would accelerate, even making that fraction instantaneous leaves the rest untouched.

Meanwhile, “Python performance” might mean a loop executed by CPython or a numerical operation performed mainly by an optimised native library. Ruby implementations and JIT configurations differ. PHP's execution model, compiled-bytecode caching and deployment setup influence its performance.

For a fair comparison, choose a workload, measure its latency, throughput and resource consumption, and state the runtime versions and configuration. Include the cost of maintaining the result when the comparison informs a business decision. Specific runtime rankings age quickly; consult current release documentation rather than treating a June 2024 comparison as a December 2026 forecast.

There are workloads for which these languages genuinely impose expensive overheads. There are also entire businesses whose most urgent performance problem is a database query hiding inside a pleasant-looking property.

The interesting achievement of these three languages isn't that they made computers do less work. It's that they made programmers able to describe more work with less ceremony.

Every so often, it's worth checking exactly how much work has just been described.
