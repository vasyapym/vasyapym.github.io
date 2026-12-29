import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"Asking a Python developer, a Ruby developer and a PHP developer how to display a customer's recent orders may receive three rather different-looking pieces of code. Following them down to the database, there is a good chance of finding three remarkably similar requests for information, possibly including ninety-nine that nobody meant to make."},
    ],
  },
  {
    heading: "The little program that met the internet",
    blocks: [
      {"kind":"p","text":"There's a particular pleasure in writing a small script. Read a file. Extract something interesting. Print the answer. The distance between having an idea and seeing whether it was a good idea can be delightfully short."},
      {"kind":"p","text":"Python, Ruby and PHP all made this kind of work accessible, though they arrived at it from different directions."},
      {"kind":"p","text":"Python developed as a general-purpose language with a strong emphasis on readable code. Ruby put considerable energy into the experience of programming with objects. PHP grew out of tools for producing dynamic web pages and became deeply associated with server-side web development."},
      {"kind":"p","text":"None stayed particularly small in ambition."},
      {"kind":"p","text":"A web application might have begun as a script that received a request and printed some HTML. Then it needed to remember users, validate forms, query a database, route different URLs to different behaviour and return useful error pages."},
      {"kind":"p","text":"After sufficiently many applications had independently discovered that passwords were a serious subject, it became appealing to share some machinery."},
      {"kind":"p","text":"Enter Django in Python, Ruby on Rails in Ruby and Laravel in PHP."},
      {"kind":"p","text":"Each supplies conventions and components for building web applications. Each also demonstrates how a flexible programming language can make an enormous amount of machinery feel like a few ordinary lines of code."},
    ],
  },
  {
    heading: "Who answers when a method is called?",
    blocks: [
      {"kind":"p","text":"Imagine a function that sends a receipt. It receives an object called `notifier` and asks it to send a message."},
      {"kind":"p","text":"One notifier sends email. Another delivers a text message. A third, used in tests, puts the message in a list and goes home early."},
      {"kind":"p","text":"How does the program know which sending behaviour to use?"},
      {"kind":"p","text":"In a typical object-oriented design, the answer depends on the actual object receiving the request. Looking up the appropriate behaviour at runtime is called **dynamic dispatch**."},
      {"kind":"p","text":"Python code might read `notifier.send(message)`. Ruby can look almost identical. PHP uses `notifier` with its variable marker and an arrow: `$notifier->send($message)`."},
      {"kind":"p","text":"The surface differences are modest. Underneath, the languages have distinct rules for finding methods, handling inheritance and responding to missing attributes or calls."},
      {"kind":"p","text":"An important distinction: dynamic dispatch isn't exclusive to dynamically typed languages. Statically typed languages can also choose a method implementation at runtime."},
      {"kind":"p","text":"What Python and Ruby make particularly easy is writing code that simply tries an operation without requiring the participating objects to declare a common interface beforehand. PHP also supports flexible runtime behaviour, alongside explicit interfaces and an increasingly substantial system of type declarations."},
      {"kind":"p","text":"Dynamic typing doesn't mean values have no types. Try treating a list of customers as a suitably formatted invoice and the language will eventually have questions. The flexibility concerns when and how certain assumptions are checked."},
    ],
  },
  {
    heading: "A method nobody remembers writing",
    blocks: [
      {"kind":"p","text":"Imagine meeting this line in a Python application:"},
      {"kind":"p","text":"`Order.objects.filter(status=\"paid\")`"},
      {"kind":"p","text":"Where did `objects` come from? Who wrote the code that understands `status`? How does the result know how to turn itself into a database query?"},
      {"kind":"p","text":"Some of the answer is ordinary library design. Some is **metaprogramming**: code that inspects, creates or modifies the structures other code uses."},
      {"kind":"p","text":"Python frameworks can employ descriptors, decorators and metaclasses to arrange behaviour when classes are defined and attributes are accessed. Django's model machinery collects field declarations and builds useful information about the resulting model."},
      {"kind":"p","text":"Ruby makes it particularly natural to run code in the body of a class definition. A Rails declaration such as `has_many :orders` calls framework code that prepares methods and behaviour for that relationship."},
      {"kind":"p","text":"PHP offers mechanisms including reflection and special methods that can intercept certain otherwise undefined or inaccessible operations. Laravel's Eloquent models use dynamic property access to expose attributes and relationships."},
      {"kind":"p","text":"These are different techniques serving a similar ambition: let developers describe something once, then derive useful behaviour from the description."},
      {"kind":"p","text":"The appeal is real. So is the occasional sensation that the application has been written by someone who knows how to leave a room without opening the door."},
      {"kind":"p","text":"When debugging, ask when the behaviour was installed. At class definition? During application startup? When an attribute was first read? The apparently magical method usually has a perfectly respectable work history."},
    ],
  },
  {
    heading: "Three ways to ask for orders",
    blocks: [
      {"kind":"p","text":"Django's ORM, Rails' Active Record and Laravel's Eloquent all help translate between program objects and relational databases."},
      {"kind":"p","text":"An **object-relational mapper**, or ORM, allows many common database operations to be expressed in the language of the application. A customer, its orders and the conditions under which those orders should be fetched can all be described."},
      {"kind":"p","text":"The translation is convenient partly because it removes the need to think about SQL all the time."},
      {"kind":"p","text":"Unfortunately, the database continues to think about SQL almost exclusively."},
      {"kind":"p","text":"Suppose a page displays a list of customers and each customer's recent orders. The application fetches the customers in one query. Then, while rendering the list, it fetches orders separately for each customer."},
      {"kind":"p","text":"For 100 customers, that can mean 101 queries. This common pattern is called the **N+1 query problem**."},
      {"kind":"p","text":"From the viewpoint of an individual object, asking for its orders is a beautifully local operation. From the viewpoint of the whole page, the application has arranged a lengthy correspondence with a database."},
      {"kind":"p","text":"Frameworks provide ways to fetch related information in advance, often using joins or additional queries over batches of identifiers. The right approach depends on the relationships, filters and amount of data."},
      {"kind":"p","text":"One enormous join isn't automatically better either. It can duplicate parent information across many rows or retrieve far more than the page needs."},
      {"kind":"p","text":"A useful trick is to inspect the generated SQL and count the queries for a representative request. Abstractions become much less frightening once seen from underneath."},
    ],
  },
  {
    heading: "The slow language investigation",
    blocks: [
      {"kind":"p","text":"Suppose the page takes nearly a second to load. Someone proposes rewriting it in a faster language."},
      {"kind":"p","text":"Perhaps that's sensible. First, where did the second go?"},
      {"kind":"p","text":"The application may have spent most of it waiting for database responses. It may have been serialising a huge result, resizing photographs, calculating prices or waiting for an external service. The distinction determines what a faster method call could possibly save."},
      {"kind":"p","text":"There's a mathematical limit here. If only a small fraction of a request is spent doing work that a language change would accelerate, even making that fraction instantaneous leaves the rest untouched."},
      {"kind":"p","text":"Meanwhile, “Python performance” might mean a loop executed by CPython or a numerical operation performed mainly by an optimised native library. Ruby implementations and JIT configurations differ. PHP's execution model, compiled-bytecode caching and deployment setup influence its performance."},
      {"kind":"p","text":"For a fair comparison, choose a workload, measure its latency, throughput and resource consumption, and state the runtime versions and configuration. Include the cost of maintaining the result when the comparison informs a business decision. Specific runtime rankings age quickly; consult current release documentation rather than treating a June 2024 comparison as a December 2026 forecast."},
      {"kind":"p","text":"There are workloads for which these languages genuinely impose expensive overheads. There are also entire businesses whose most urgent performance problem is a database query hiding inside a pleasant-looking property."},
      {"kind":"p","text":"The interesting achievement of these three languages isn't that they made computers do less work. It's that they made programmers able to describe more work with less ceremony."},
      {"kind":"p","text":"Every so often, it's worth checking exactly how much work has just been described."},
    ],
  },
];;
