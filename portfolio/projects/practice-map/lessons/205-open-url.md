<!-- lesson-meta: {"practicePrompt":"Draw the cold visit from browser to resolver to website. Now give the website a photograph and a stylesheet, cross out one packet of photograph data, and explain what the browser can receive next under HTTP/2 and HTTP/3.","checkPrompt":"Without looking, explain why a correct-looking certificate alone cannot establish the server’s identity, and why HTTP/2 streams can still get stuck behind one another. Account for the round trip QUIC can save on a fresh connection."} -->
<!-- lesson-theory: {"problem":"A URL hides several different problems: finding a destination, authenticating it, establishing secure communication and delivering independent responses. Treating these as one handshake makes both certificate security and the reason for HTTP/3 hard to see.","model":"Keep the intended hostname separate from the address DNS supplies. Think of transport as the rules for delivering bytes, TLS as securing and authenticating the conversation, and HTTP as expressing requests and responses. The key difference between HTTP generations is where independent conversations become visible to the machinery responsible for delivery.","mechanics":"A recursive resolver can follow referrals from the DNS root through the top-level domain to an authoritative server and cache the answer. TCP establishes a single ordered byte stream. In a fresh certificate-based TLS 1.3 handshake, the browser checks the certificate chain and hostname, verifies a signature over the handshake and derives traffic keys through key agreement. HTTP/1.1 orders responses on a connection, while HTTP/2 interleaves frames from multiple streams over TCP. QUIC integrates TLS establishment with transport setup and provides independently ordered streams for HTTP/3 over UDP.","pitfalls":["Counting eight narrative encounters as eight protocol handshakes or eight sequential round trips.","Assuming every DNS lookup starts at the root.","Treating a DNS address as proof of the website’s identity.","Thinking a server proves ownership of a private key merely by presenting a public certificate.","Assuming the certificate itself encrypts the HTTP response or guarantees an honest business.","Believing HTTP/2 multiplexing eliminates TCP’s ordered-delivery stalls.","Thinking QUIC abandons reliability because it uses UDP.","Assuming HTTP/3 prevents all loss-related delays or is guaranteed by an HTTPS URL."],"whenNot":"This is an illustrative cold browser visit using fresh TLS 1.3 authentication, not a universal packet trace. Cached DNS, connection reuse, session resumption, proxies, additional DNS indirection and network restrictions can change the sequence. The protocol model is durable; browser discovery preferences, fallback timing and certificate trust policies were not independently verified for December 2026. Check current browser documentation and the negotiated connection before drawing production conclusions."} -->

# Opening a URL: Eight Handshakes Before “Hello”

You ask a website for a page containing the word *hello*. Before it can send you those five letters, your browser may have to consult several strangers, agree on how to conduct a conversation, and make someone prove their identity using a secret they must never reveal. And then there’s the surprisingly consequential question of what to do if a picture goes missing.

## An address with two different jobs

Suppose you open `https://example.com/hello`. For our little experiment, imagine the site serves exactly what the address promises.

Your browser already knows quite a bit. `https` calls for a secure connection. `example.com` names the host. `/hello` tells that host what you want. In the absence of an explicit port number, HTTPS uses port 443 by default.

What the browser doesn't have is an Internet Protocol (IP) address to send packets to.

Let's give it a particularly thorough first visit: no useful cached answers, no existing connection, no previous acquaintance with the site. We'll follow a common route to HTTP/2 and count eight encounters along the way. Only some are formally called handshakes. Several fit inside one trip across the network.

## The first four: finding someone who knows

**One.** Your computer asks a DNS resolver for the address of `example.com`. DNS is the Domain Name System. A resolver is a rather wonderful service to which you can outsource the experience of being told to ask somebody else.

**Two.** Our resolver asks a root DNS server. The root knows where to find the servers responsible for `.com` and refers the resolver to them.

**Three.** A `.com` server points the resolver toward the name servers responsible for `example.com`.

**Four.** One of those servers supplies the address. It's called an *authoritative* server because it's a designated source of DNS answers for that part of the naming system. The resolver passes the answer back to your computer.

In practice there may be several addresses, further names to look up, or hardly any work at all. DNS answers come with a lifetime for caching. A busy resolver is unlikely to need reminding where `.com` lives every time somebody opens a shop.

Notice what we have so far: somewhere to send packets. If we were given the address of an impostor, would we find out?

## Five: can we talk?

On our chosen route, the browser opens a TCP connection. TCP's job is to take the untidy business of sending packets across a network and present each end with an orderly stream of bytes.

Its opening exchange has three messages, traditionally abbreviated SYN, SYN-ACK and ACK. Each side announces where it will start numbering its bytes, and each acknowledges the other's starting point. This gives them a basis for noticing gaps, putting things in order and retransmitting missing data.

By the time the browser gets the second message, one round trip has elapsed. It can send the third message and get on with the next piece of business.

The machine at the other end has demonstrated that it can participate in a TCP conversation at that address. Our impostor could do that beautifully.

## Six through eight: where the certificate fits

Enter TLS, the protocol responsible for securing this conversation. We'll use a fresh TLS 1.3 handshake.

**Six.** The browser sends a message actually called *ClientHello*. Among other things, it offers cryptographic options, material for agreeing on a shared secret, and a list of application protocols it can speak. For our connection, that list includes HTTP/2 and HTTP/1.1.

**Seven.** The server sends back a group of messages. It contributes its own material for establishing keys, selects HTTP/2, and presents its certificate chain. It also supplies a digital signature covering the conversation so far.

These last two items do quite different jobs.

A certificate associates a name such as `example.com` with a public key. The browser checks that the certificate covers the name it wanted, is valid at the relevant time, and has an acceptable chain of signatures leading to an authority the browser trusts, among other checks.

But a certificate is public. An impostor can obtain a perfectly good copy of the real site's certificate by visiting the real site.

That's why the server also signs the handshake. The browser can use the certified public key to verify that signature. Producing it requires the corresponding private key. And because the signature covers this particular conversation, yesterday's recording won't do.

Now look back at the URL. The browser used `example.com` twice: first as a question for DNS, then as the standard against which to judge the answer's destination. **It remembers whom it meant to visit, independently of where it was told to go.**

**Eight.** The browser verifies the server's final handshake check and sends its own *Finished* message. It can now send the HTTP request alongside it, protected with the newly established keys.

The certificate itself doesn't encrypt your page. In this handshake, the two ends derive traffic keys from their key agreement. In fact, TLS 1.3 has already encrypted the server's certificate messages by the time they travel across the wire.

All this establishes a secure connection to a party authenticated for that name. Whether you should buy its remarkably affordable piano is outside the certificate authority's remit.

## Now ask for hello

The browser makes an HTTP request: the method is `GET`, the path is `/hello`, and the destination host is `example.com`. The server can reply with a status of `200 OK` and the five letters we came for.

For a page that small, the differences between three generations of HTTP might seem like an extravagant use of engineering talent. Let's give the page a stylesheet and a large photograph.

With **HTTP/1.1**, a connection can be reused for many requests. But responses on that connection have to come back in request order. If the photograph comes first, the stylesheet can't slip past it. Browsers have traditionally worked around this by opening several TCP connections.

**HTTP/2** divides the conversation into numbered streams. The server can send a piece of the photograph, the entire stylesheet, then another piece of the photograph, all on one connection. The browser can tell which pieces belong together.

Now lose one packet containing part of the photograph.

The stylesheet arrives safely behind it. TCP sees a gap in its single ordered byte stream. It holds back the later bytes until the gap is repaired. It has no idea that the stylesheet is complete, because the instructions explaining that are themselves inside the bytes TCP won't hand over yet.

HTTP/2 solved the ordering problem upstairs. There was another one downstairs.

## Why QUIC exists

**HTTP/3** carries much the same HTTP conversation over a different transport, QUIC. QUIC runs over UDP, which lets it receive individual packets without imposing TCP's single delivery order. QUIC takes responsibility for reliability, congestion control and keeping track of which bytes belong to which stream.

Lose the same piece of photograph. QUIC can deliver the complete stylesheet stream while it arranges recovery of the missing photograph data. The streams still share network capacity, and some kinds of loss can affect several streams. What disappears is the blanket rule that every later byte must wait.

QUIC also incorporates the TLS 1.3 handshake into connection establishment. On a fresh connection under favourable conditions, the browser can send its first HTTP request after one round trip to the server, rather than one for TCP and another for TLS. DNS time is extra in both cases. The certificate still has its job.

How does the browser know to try QUIC? The site can advertise HTTP/3 in a DNS record or in a response over an earlier connection. If UDP doesn't get through, the browser can fall back to a TCP-based alternative. For a particular visit, the protocol column in the browser's network tools is a better witness than the URL. All three can say `https`.

And on your next visit, the browser may find a perfectly good connection still open. Eight encounters collapse into a request for five letters. A considerable achievement in networking is knowing when you have already been introduced.

