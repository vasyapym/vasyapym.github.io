<!-- lesson-meta: {"practicePrompt":"Draw a departure board receiving a snapshot and a live platform change. Arrange for the older snapshot to arrive last, then disconnect the board long enough to exhaust the server's event history. Design recovery for both failures and choose a transport.","checkPrompt":"Explain long polling, SSE and WebSockets without using the word faster. Describe what ordering each conversation can provide, what reconnection does not guarantee and how a stale display can repair itself."} -->
<!-- lesson-theory: {"problem":"A prompt stream of messages can still produce a wrong or stale screen. Transport delivery, application order and recovery are separate concerns.","model":"Treat the screen as a local copy of information owned elsewhere. A transport carries evidence about changes, while application rules decide which evidence is newer and what to do when some is missing. A useful real-time design includes a way to regain a trustworthy current state.","mechanics":"Long polling holds an HTTP request until an update or timeout and then renews it. SSE sends text events in a continuing HTTP response and EventSource can reconnect with a last event ID. WebSockets carry independent messages in both directions. A revisioned snapshot and replay cursor can connect initial state to later changes. Heartbeats and timeouts help detect failed connections. Backoff and randomized delays reduce synchronized reconnect pressure.","pitfalls":["Assuming receipt proves successful application processing","Losing changes between successive long polls","Expecting SSE reconnection to manufacture missing history","Assuming browser WebSockets automatically reconnect and resume","Treating order on one connection as a global order","Letting an old snapshot overwrite a newer update","Allowing unbounded queues for slow recipients","Failing to distinguish a quiet feed from a dead one","Reconnecting every client at once after an outage"],"whenNot":"This is not a prescription for hard real-time deadlines, a globally ordered distributed log or exactly-once business operations. Simple polling may be sufficient. Product knowledge baseline: June 2024; verify current browser APIs, intermediary buffering, connection limits and hosting timeouts."} -->

# Real-time without tears: WebSockets, SSE and long polling

The departure board says your train is on platform six. Your phone says platform nine. Both are displaying information they received from the railway, and both have a perfectly good internet connection. Welcome to real-time software, where the difficult word is usually *time*.

## The interval nobody sees

Suppose you're building the departure board. There's a server that knows about platform changes, and a browser in the station that displays them.

The simplest arrangement is for the browser to ask periodically for the latest departures. This is polling. A platform change just after one request has to wait almost a whole polling interval before the next request even goes out.

You can shorten the interval. Eventually a great many computers will be asking whether anything has happened, and the railway will be running a modest information service devoted to saying no.

Still, regular polling has a beautiful property. If the browser misses an update and the next response contains the complete current board, the mistake repairs itself. Nobody has to work out which announcement went missing.

Keep that property in mind. We're about to spend considerable ingenuity getting it back.

## Long polling: please hold

Instead of answering immediately when nothing has changed, the server holds the request open. When a platform changes, it sends the answer. The browser processes it and promptly makes another request.

If nothing happens for long enough, the server can end the wait anyway, and the browser asks again. That's long polling. Ordinary HTTP requests and responses, with a slightly unusual attitude toward punctuality.

It works well for infrequent updates, particularly when other kinds of long-lived communication are awkward to deploy. It also has a little gap built into its life cycle. What happens if another platform changes after the server sends its answer but before the next request arrives?

The browser can include a position in its next request: give me changes after announcement 814. The server can answer from a retained history, or send a fresh board if the history is no longer available.

Already we've acquired something more important than a faster connection: a way to describe what the browser knows.

When updates are frequent, long polling spends a lot of effort finishing requests and starting new ones. And a request that's waiting still occupies resources somewhere, even if the application is clever enough not to dedicate an entire working thread to it.

Perhaps we should leave the answer open.

## SSE: a very long answer

Server-Sent Events, or SSE, lets a server send a succession of events in one HTTP response. A browser offers a built-in interface called `EventSource` that understands the format.

The server sends text, divided into events by blank lines. An event can have a name, some data and an identifier. The station browser receives a platform-change event, updates a line of the board and waits for the next one. The response continues.

This is a one-way arrangement. The server sends events to the browser. If a passenger wants to subscribe to a different route, the browser can make an ordinary HTTP request or open an appropriately configured stream. One-way delivery doesn't mean the whole application has taken a vow of silence.

For a departure board, a live sports score or progress on a long-running job, this division of labor is often rather pleasant.

`EventSource` also has built-in reconnection behavior. If the stream breaks in a recoverable way, the browser can reconnect and provide the last event ID it received. The railway can use that ID to resume the feed.

The word *can* is doing work. The browser doesn't keep a secret spare copy of the railway's announcements. The server must understand the ID, retain enough history and have a plan for a browser that returns after the history has expired. Nor is the last received ID proof that the application successfully saved or displayed the event.

There's another small indignity. An intermediary may buffer the response, carefully collecting the railway's urgent announcements into a nice substantial parcel before forwarding them. Check streaming and buffering settings along the entire route. A server log proving you sent something is not a photograph of the departure board.

## WebSockets: both parties have the floor

Now imagine a dispatcher moving trains around on a shared planning screen. Several dispatchers might be working together. Their browsers send frequent edits and receive other people's edits, acknowledgments and conflict notices.

A WebSocket gives both ends a channel on which they can send messages independently. This is *full duplex*. After a successful opening handshake, the parties can exchange text or binary messages without wrapping each one in a fresh HTTP request and response.

It's a good fit for a busy conversation. It also leaves you with a pleasingly empty desk on which to design the rest of the conversation.

What does an edit look like? How does the server reject one? Which updates is this dispatcher authorized to see? How do you notice a dead connection? What should happen to unsent edits when the browser reconnects?

The standard browser WebSocket interface doesn't automatically reconnect or replay missed messages. An application or library has to arrange that. It also needs a policy for a slow recipient. If messages arrive faster than the screen can process them, somewhere a queue is growing.

For train positions, throwing away superseded positions might be sensible. For instructions to move trains, it would be an alarming interpretation of efficiency.

## In order, according to whom?

A WebSocket delivers messages in order in each direction on a live connection. An SSE stream likewise gives the browser an ordered sequence of events. This is genuinely useful. It is also a much smaller guarantee than it first appears.

Suppose the railway issues revision 815, moving your train to platform nine. A moment later, the browser receives a complete board showing platform six. That board came from an ordinary HTTP request made earlier, before the change, whose response took the scenic route.

Both connections have behaved impeccably.

The browser needs to know that the complete board represents revision 814, and that applying it now would move backwards. A revision number assigned by the authority responsible for the board makes that decision straightforward. The time shown on two different computers' clocks is a shakier basis for deciding.

Even revision numbers need a scope. If each station numbers its own announcements, revision 815 at one station tells you nothing about revision 814 at another.

A sound design might give the browser a snapshot labeled with a revision, then supply changes after that revision from the same history. The browser ignores duplicates. If it detects a gap in a sequence that's supposed to be contiguous, or the server can't resume, it fetches a new snapshot.

Notice how much this resembles our inexpensive polling design. We have recovered its ability to repair itself, while keeping the faster updates.

## The railway has stopped speaking

A quiet connection might mean nothing has changed. It might mean the station lost its network connection and neither end has noticed yet.

Periodic signs of life, often called heartbeats, help detect trouble. Timeouts decide when to give up waiting. Reconnecting clients should generally increase the delay between failed attempts and add some randomness, so a network interruption doesn't summon every departure board in the country back to the server at precisely the same instant.

And the screen needs an honest way to display uncertainty. A small last-confirmed time or a conspicuous stale-data warning may be more valuable than shaving another instant off normal delivery.

I'd choose periodic polling for a board that tolerates delay, long polling for occasional prompt updates over conventional request infrastructure, SSE for a steady feed to a browser, and WebSockets for a genuinely two-sided conversation. Check current browser limits, proxy timeouts and hosting support before committing; those deployment details can change, and my baseline is June 2024.

Whatever you choose, disconnect the station in your design before you connect it. Decide what it knows when it comes back. That answer determines whether you've built a real-time system or merely a very fast way to display yesterday's news.

