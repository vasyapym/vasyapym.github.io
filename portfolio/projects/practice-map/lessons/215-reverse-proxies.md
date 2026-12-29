<!-- lesson-meta: {"practicePrompt":"Sketch a shop with a public reverse proxy, three order servers and an internal payment service. Mark where TLS ends, who chooses a backend, which identity claims can be trusted and what happens if the order response disappears. Decide whether a mesh would solve an actual problem.","checkPrompt":"Explain forward versus reverse proxying, the two legs of a terminated TLS connection and why equal request counts may not balance work. Reconstruct the distinction between a mesh data plane and control plane, and give a reason to consider each of Nginx, Caddy and Envoy."} -->
<!-- lesson-theory: {"problem":"Reverse proxies look interchangeable when their job is described as forwarding requests. Their more consequential role is deciding where trust ends, where work goes and how failures propagate.","model":"A reverse proxy represents servers to their clients and can make independent decisions about incoming and upstream connections. TLS termination exposes application traffic to the proxy and creates a separate security decision for the next leg. Distributed proxies under shared configuration extend this model toward a service mesh.","mechanics":"TLS termination lets a proxy inspect HTTP requests and route by host or path. The upstream connection can separately authenticate and encrypt traffic. Load-balancing policies choose among available destinations. Failure observations and health probes inform availability decisions. Retry policies control whether failed attempts are repeated. A mesh control plane distributes configuration to traffic-handling data-plane components.","pitfalls":["Assuming browser HTTPS protects every internal hop","Treating TLS passthrough as if it allowed full HTTP inspection","Balancing request counts without considering request cost","Using a health check that succeeds when the service cannot do its job","Retrying an ambiguous non-idempotent order","Multiplying retries across several service layers","Trusting client-supplied forwarding headers indiscriminately","Assuming all Nginx editions provide identical features","Adopting a service mesh without ownership of its operational complexity"],"whenNot":"These are selection heuristics rather than performance rankings or production configuration instructions. A single application may need no separate proxy, and several services may need no mesh. Product knowledge baseline: June 2024; check current Nginx edition documentation, Caddy HTTPS requirements and Envoy or mesh release documentation."} -->

# A proxy by any other name: Nginx, Caddy and Envoy

A visitor opens a website, establishes an encrypted connection, asks for a page and gets one back. The computer that accepted the connection may never have seen the page before. The computer that wrote the page may never have accepted a connection from the visitor. Between them sits one of the most influential intermediaries on the internet.

## Which side hired the proxy?

Imagine a company that has moved its website onto several computers. One serves photographs. Another handles customer accounts. Several interchangeable copies of the shop application take orders.

It would prefer not to issue visiting customers a map of the premises.

Instead, a machine at the entrance accepts requests for the public website. It examines each request, chooses an appropriate destination, forwards the request and returns the resulting response. In this role it's a *reverse proxy*. The servers behind it are often called backends or upstreams.

The adjective *reverse* makes more sense alongside the other kind. A forward proxy acts on behalf of clients, perhaps employees whose web traffic goes through a company gateway. A reverse proxy acts on behalf of servers: clients approach it as though it were the website itself.

Nginx, Caddy and Envoy can all do this job. To see why anyone needs three different ways of doing it, spend a day at the entrance.

## Morning: the certificate department

The first visitor uses HTTPS. Before the visitor's browser sends an ordinary HTTP request, it establishes a protected connection using TLS, the protocol that provides encryption and, in this setting, authenticates the website to the browser.

The reverse proxy can present the site's certificate and prove that it has the corresponding private key. Once the connection is established, the proxy can decrypt the request and read the HTTP information needed to route it.

This is *TLS termination*. The protected connection from the browser ends at the proxy.

That last sentence is worth taking literally. If the proxy forwards the request to the application over plain HTTP, the second leg isn't protected by the browser's TLS connection. The little security indicator in the browser has no jurisdiction over the company's internal network.

The proxy can establish a separate TLS connection to the backend, validating its identity. With mutual TLS, both ends present credentials and authenticate each other. Alternatively, some deployments pass encrypted traffic through to a backend that terminates TLS itself. That preserves different security properties but gives the intermediary much less information for decisions such as routing by HTTP path.

Now consider certificate renewal. Certificates expire. A website with a perfectly healthy application can become inaccessible because somebody forgot an appointment with a calendar.

Caddy makes a particularly appealing entrance here. For qualifying site names, its automatic HTTPS machinery can obtain and renew certificates and arrange HTTP-to-HTTPS redirects. Public issuance still depends on satisfying the certificate authority's requirements, including proving control of the name.

For a small team hosting ordinary websites, making that routine work boring is a substantial architectural contribution.

## Lunchtime: the queue forms

The shop gets busy. The proxy has three copies of the ordering application to choose from.

It could take turns sending requests to each copy, an approach called round robin. It could favor machines with fewer active connections, or assign different weights to machines of different capacities.

This is load balancing. Notice the awkwardness of choosing what to balance. One request might ask for a receipt. Another might generate a year's worth of accounts. Equal numbers of requests needn't produce equal amounts of work, and a single modern HTTP connection may carry several requests at once.

The proxy also needs to decide which machines are fit to receive work. It can learn from failures in actual traffic, and some setups actively send health probes. A probe that merely establishes a connection may declare a machine healthy while its application is quite unable to take an order.

Nginx is a familiar choice for this stretch of road. It can serve static files, route requests, proxy applications, cache responses and distribute work among upstream servers. A conventional configuration might send `/images/` to local storage and `/orders/` to a group of application servers.

There's considerable value in a configuration that an operator can read and relate to the physical arrangement of a modest website. A change can be checked and loaded without the operator having to invent a small government for distributing configuration.

But the documentation for the edition and version actually in use matters. In particular, the availability of active health checks and certain dynamic upstream-management features has differed between open-source Nginx and NGINX Plus. Product distinctions here use a June 2024 baseline.

## Afternoon: the order that happened twice

An application server accepts a customer's order. It writes the order to the database. Then its connection to the proxy breaks before the proxy receives the response.

A second application server is available. Should the proxy try again?

For a straightforward retrieval, retrying may be exactly what the customer wants. Repeating the order might purchase a second refrigerator. This is a notably expensive way to discover that the proxy doesn't understand the business.

An operation is *idempotent* if repeating it has the same intended effect as performing it once. HTTP defines certain methods to have that property. A business operation that creates something can also be designed to recognize repeats, for example by storing a client-supplied operation identifier with the result.

Proxy retries need to respect those semantics, the failure point and the time the caller has left. They also spend capacity precisely when capacity may be scarce. If several layers each retry independently, the extra attempts can multiply on their way to a struggling service.

The entrance has quietly acquired authority over the reliability of the entire building.

## Evening: somebody builds a town

The company grows. The order service now calls inventory, payments and delivery services. Copies of those services appear and disappear as machines are replaced. The next proxy decision happens inside the company, long after the public entrance has waved the customer through.

Envoy was designed with this sort of environment in mind. It can learn about destinations, routes and other configuration through dynamic management APIs, commonly grouped under the name xDS. It offers detailed traffic statistics and mechanisms for controlling retries, limiting outstanding work and temporarily avoiding upstreams that appear to be failing.

Envoy can be configured statically as well, and using it doesn't require a service mesh. The interesting possibility is what happens when proxies are distributed throughout the town.

Suppose each service has a nearby proxy handling its incoming and outgoing network traffic. One common arrangement puts the proxy beside the application in the same deployment unit, a pattern called a *sidecar*. Other arrangements share proxy infrastructure.

Together, the components that actually carry the traffic form the *data plane*. A separate *control plane* can distribute instructions about where services live, which identities to trust and which communication is permitted. This family of arrangements is known as a service mesh.

A mesh can give teams a common way to authenticate service connections and observe traffic across applications written in different languages. It also gives them a distributed system whose configuration, credentials, upgrades and failure modes somebody must understand. A mistaken policy now has a very efficient delivery service.

## Who should run the entrance?

For a small public site where certificate administration is the main nuisance, I'd look first at Caddy. For a conventional web deployment with static content and a well-understood upstream layout, Nginx is a natural candidate. For an environment where destinations and traffic policy change continually under software control, Envoy deserves close attention.

Those are starting points, not exclusive territories. Check current release and edition documentation for the particular automation and traffic controls required.

Finally, remember that a backend often sees the proxy as its immediate network peer. If it needs the original client's address or the original connection scheme, the proxy can pass that information along in headers. The application must trust those claims only through a properly configured chain of trusted intermediaries. A visitor can write a remarkably flattering letter of introduction for themselves.

A good reverse proxy lets the outside world know less about the building. The people responsible for the building need to know rather more.

