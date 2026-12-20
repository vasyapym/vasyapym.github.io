import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A bookshop wants to show you a book, its author and three other books by the same author. The information is sitting quite comfortably in a database. Getting it onto your screen raises a surprisingly political question: who gets to decide what constitutes a reasonably sized answer?"},
    ],
  },
  {
    heading: "A small constitutional dispute",
    blocks: [
      {"kind":"p","text":"The bookshop has a website, a phone app and a little terminal near the entrance that helps customers find shelves. All three want information about books. They have rather different opinions about how much."},
      {"kind":"p","text":"The terminal would like a title and a shelf number. The website would like practically a biography. The phone app would like whatever fits on a screen without making the customer wait on a railway platform."},
      {"kind":"p","text":"Someone has to design the interface between these customers of the data and the server that supplies it. That interface is an API: an agreement about what you can ask for and what the answer means."},
      {"kind":"p","text":"REST, GraphQL and gRPC offer three useful starting points for that agreement. They aren't quite the same kind of invention. REST is an architectural style, GraphQL a query language and execution specification, and gRPC a framework for calling procedures across a network. But each encourages a different way of carving up the work."},
      {"kind":"p","text":"You can hear the difference in the questions they make natural."},
    ],
  },
  {
    heading: "REST: what would you like a copy of?",
    blocks: [
      {"kind":"p","text":"Imagine asking for `GET /books/42`."},
      {"kind":"p","text":"The address identifies a resource: in this case, a particular book in the shop's catalogue. The verb `GET` says you want to retrieve a representation of it. The answer might be a JSON document containing the title, price and a link to the author."},
      {"kind":"p","text":"That word *representation* earns its keep. The book isn't a JSON document. The shop can offer different representations of the same resource, just as a restaurant can print its menu in large type without acquiring a second kitchen."},
      {"kind":"p","text":"REST makes use of a uniform interface. In an HTTP API, familiar methods and their defined meanings do much of the work. A client, a server and a machine sitting between them can all know something useful about a request without knowing anything about books."},
      {"kind":"p","text":"Consider the second person today to look up book 42. If the server has said that the response is suitable for shared caching and fresh for a while, an intermediary may be able to answer without bothering the shop. Once a stored answer needs checking, a validator such as an `ETag` can let the server confirm that it hasn't changed without sending the whole document again."},
      {"kind":"p","text":"There's an economy here. The shop gets to take advantage of machinery built for the rest of the web."},
      {"kind":"p","text":"It must cooperate, though. An answer containing your personal discount needs appropriate cache controls. And putting nouns in URLs doesn't make an API fully RESTful; the architectural style includes other constraints, among them using links and other controls in responses to guide clients through available actions. Many everyday REST APIs borrow selectively."},
      {"kind":"p","text":"Back to the website. It has the book, but now it may need to fetch the author, then the author's books. Each dependent trip waits for the previous one to finish."},
      {"kind":"p","text":"The shop can offer a richer book representation or a special endpoint for the page. That's often an excellent solution. Trouble begins when every new screen on every device requires a small act of legislation by the server team."},
    ],
  },
  {
    heading: "GraphQL: which part of the picture do you want?",
    blocks: [
      {"kind":"p","text":"Imagine the shop publishes a description of its world. A Book has a title and an author. An Author has a name and a collection of books. A book also has a price, which the terminal has been heroically ignoring."},
      {"kind":"p","text":"This description is a *schema*. It declares the available types, fields and operations, including which values may be absent. A GraphQL client can submit a query that follows the connections between those types, selecting the book's title, the author's name and the titles of three more books, provided the schema offers the necessary selection and filtering."},
      {"kind":"p","text":"The answer follows the requested shape. The website can ask for its biography; the terminal can remain a terminal. Neither needs to know whether the shop keeps authors and books in the same database."},
      {"kind":"p","text":"The graph is the set of relationships the API exposes. You don't need a graph database."},
      {"kind":"p","text":"You do need a way to produce the answers. Server-side functions called *resolvers* supply field values. One resolver might fetch a list of books. A less fortunate implementation then makes a separate database query for the author of every book on that list. This is the notorious N+1 problem: one query to get the list, N more to fill it in."},
      {"kind":"p","text":"The phone has made one lovely economical request. The database would like a word."},
      {"kind":"p","text":"Batching related lookups can help. So can limiting the amount of work a query may demand and checking permissions wherever sensitive data can be reached. A graph often offers several paths to the same secret."},
      {"kind":"p","text":"Caching changes, too. Many GraphQL deployments send different queries by `POST` to the same address, which doesn't fit ordinary shared HTTP caching nearly as conveniently as distinct cacheable `GET` requests. Known queries sent by `GET` can recover some of that convenience. A client can also store individual objects by identity and reuse them across screens, at the cost of deciding when those objects have gone stale."},
      {"kind":"p","text":"GraphQL buys the client freedom to compose answers. The server inherits the job of making that freedom affordable."},
    ],
  },
  {
    heading: "gRPC: would you do this for me?",
    blocks: [
      {"kind":"p","text":"Downstairs, the warehouse has a different problem. It wants to reserve two copies of a book for an order."},
      {"kind":"p","text":"A natural description of the job is `ReserveStock`. It takes a request containing an order identifier, a book identifier and a quantity. It returns a result describing the reservation."},
      {"kind":"p","text":"This is a remote procedure call, or RPC. With gRPC, teams commonly define the procedures and message types using Protocol Buffers. Tools generate client and server code in supported languages. A programmer gets a function-like call with known input and output types; the framework handles much of the business of sending messages over the wire."},
      {"kind":"p","text":"REST APIs can have machine-readable schemas too, often described using OpenAPI. What's distinctive here is how centrally the service definition and generated calling code figure in the usual workflow."},
      {"kind":"p","text":"Native gRPC uses HTTP/2 and supports a single request and response, a stream of messages in either direction, or streams in both directions. A warehouse scanner could send a succession of readings while receiving instructions. GraphQL has subscriptions for ongoing results, and HTTP responses can themselves be streamed. The difference is how much of the conversation model comes ready-made."},
      {"kind":"p","text":"The resemblance to an ordinary function is also gRPC's most seductive hazard. Suppose the warehouse reserves the books, but the reply arrives too late. The caller sees a timeout. Did the reservation happen?"},
      {"kind":"p","text":"No choice of message format can tell it. The shop needs a design for repeated requests, perhaps recording a unique operation identifier so that a retry returns the existing reservation rather than reserving two more books."},
    ],
  },
  {
    heading: "Where the agreement starts to hurt",
    blocks: [
      {"kind":"p","text":"For a public catalogue that benefits from web infrastructure and easy inspection, I'd start with resource-oriented HTTP. For many independently evolving screens that repeatedly need different slices of related data, I'd consider GraphQL. For cooperating services with controlled clients, strong tooling needs and sustained message streams, I'd look hard at gRPC."},
      {"kind":"p","text":"I'd hesitate over native gRPC for a browser-first public API. Browsers don't ordinarily expose everything its transport requires; gRPC-Web and compatible infrastructure offer a different set of capabilities. Check current gRPC-Web transport and streaming support before promising a particular conversation to a browser. My product baseline is June 2024."},
      {"kind":"p","text":"The shop could reasonably use all three. It could also run for years on a handful of well-designed HTTP endpoints."},
      {"kind":"p","text":"The useful question is where change keeps arriving. Does the identity of the things stay steady? Do clients keep inventing new views of them? Or does the business revolve around a fairly stable vocabulary of jobs? Put the firmest part of the agreement where the ground moves least."},
    ],
  },
];;
