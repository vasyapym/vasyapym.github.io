<!-- lesson-meta: {"practicePrompt":"Run the closing scenario: a billing Deployment with replicas: 3; on Friday an engineer edits a config file inside one running pod without updating the image or pod template. On Saturday that pod's node fails while payments are mid-flight. Predict Monday's pod count, whether the Friday fix survived, and what happened to those requests.","checkPrompt":"Without looking back, explain what desired state and a controller do when a node dies, and contrast Kubernetes health probes with Kafka-style message retries. Name the difference between a container image and a pod template, and say what a readiness probe does that a liveness probe does not."} -->
<!-- lesson-theory: {"problem":"Kubernetes looks like a system that waits for pods to fail and then retries their work, much like a message broker. In fact it reconciles a declared desired state by replacing disposable pods, and it never sees or replays the application's requests.","model":"Kubernetes is a level-triggered control loop: observe current state, compare it with desired state, and act on the gap. A Deployment holds the desired replica count and a pod template; controllers replace pods rather than nursing individual ones. Kafka solves a different problem: keeping and redelivering durable events across consumers.","mechanics":"A Deployment declares replicas and a pod template; controllers create or delete pods until the observed count matches and replace a lost pod from the template, so edits made inside a running container vanish. The container image is the frozen code and dependencies; the pod template adds runtime configuration such as ports, environment variables, limits and probes. Kubelet liveness probes restart a failed or wedged container after consecutive failures with increasing waiting time and no final give-up, while readiness probes only pull a pod from traffic until it passes. Pods are treated as disposable and counted by labels; Kafka reassigns or retries unacknowledged work among consumers, whereas Kubernetes never reads business requests. Because controllers reconcile from current state, they recover after missing an event.","pitfalls":["Expecting Kubernetes to retry a payment request that was in flight when a pod died.","Assuming a manual edit inside a running container survives pod replacement or node loss.","Treating the container image as the whole pod definition rather than code and dependencies inside a pod template.","Using a liveness probe for temporary slowness; readiness takes a slow pod out of traffic without restarting it.","Confusing Kubernetes restart-on-failure with a request retry that eventually gives up.","Thinking a bare pod survives its node failing or that a controller remembers particular pods.","Assuming Kubernetes and Kafka are interchangeable because both mention retries; one replaces workers, the other reassigns work.","Calling Kubernetes event-triggered: its control loop reconciles current state even after missing an event.","Expecting Kubernetes to notice a hung process without a configured liveness probe."],"whenNot":"This lesson explains the desired-state control loop, pod templates and the boundary between orchestration and message delivery; it does not cover Services, Ingress, storage, scheduling or production tuning. Probe defaults and timing figures are from the author's knowledge and should be checked against current Kubernetes documentation before relying on them."} -->

# Kubernetes Is a Thermostat, Not a Postman

Halfway through the notes on Kubernetes, a single revealing question stands out: when a Pod stops responding, the first guess is that Kubernetes waits a bit and does some retries—like in other systems, unless it is being mixed up with Kafka.

Most introductions bury the reader in Greek nautical words and walls of YAML before saying what kind of machine Kubernetes actually is. Pausing between Kubernetes and Kafka puts a finger directly on the real hinge—and explains the "something else besides Pods" that had to exist.

First, keep what is already sound in the picture. Kubernetes really is a system for coordinating many small running units across distributed servers. The core deployable unit really is the **Pod**. The manual configuration of every copy is indeed avoided by stamping instances out from a reusable blueprint. And Kubernetes really does watch whether things stop answering, then acts on rules rather than waiting for a human.

Where that picture quietly runs out of road is *what* Kubernetes protects—and what happens when something breaks.

## What breaks with Pods alone

Picture a backend team running a checkout service across three servers, with three identical Pods serving traffic.

Before anything fails, one small split sharpens the blueprint intuition. The word *image* (*образ*) first comes up as the template for creating Pods with identical configurations and dependencies. That is very close. A **container image** is the frozen software package: the application's code plus its libraries and dependencies, byte-for-byte identical every time. A **Pod template** wraps that image with its runtime wiring—environment variables, ports, resource limits, and health checks—so Kubernetes knows how to build a live Pod around it.

Now pull the power cord on Server 2 at two in the morning.

If Kubernetes had simply been told, "Start three Pods," here is what happens next: nothing. Server 2 goes dark, its Pod vanishes, and the checkout service limps along on two Pods until someone wakes up. A bare Pod in Kubernetes is mortal. It has no survival instinct, no awareness that it used to have two siblings, and no automatic resurrection on another machine.

That is why bare Pods almost never run in production. The job goes to the layer sitting above them.

## Enter the thermostat

That higher layer is a **controller**, and the first one encountered is a **Deployment** (which under the hood delegates pod-counting to a **ReplicaSet**).

With a Deployment, Kubernetes is not given a script of steps—"start one Pod on Server 1, one on Server 2, and if one dies, fix it." A **desired state** is declared: *at all times, maintain 3 Pods built from this Pod template.*

From then on, Kubernetes acts like a thermostat. A thermostat is not told to run the heater for six minutes; it is set to 21°C. It measures the room, compares actual against desired, and acts whenever the two disagree.

Replay the 2 a.m. power failure under a Deployment. Once the cluster decides Server 2 is gone, the controller does not run a special "disaster recovery" routine. It runs its ordinary loop: *desired = 3, observed = 2, gap = missing 1.* Using the Pod template stored in the Deployment, it creates a brand-new Pod on a surviving server.

Here is the neat twist. Suppose on a quiet Tuesday afternoon more capacity is needed, so the desired count is edited from 2 to 3. Or suppose an engineer with too many terminal tabs accidentally deletes a Pod. To Kubernetes, scaling up, surviving human error, and recovering from a dead server are not three features. They are literally the same operation: noticing `2 ≠ 3` and closing the gap.

It works the other way, too. If someone manually starts a fourth Pod carrying the same labels to "help out," the controller counts four, reads a spec that says three, and politely terminates one. It has no affection for individual Pods; it is an accountant enforcing a balance sheet.

## Where Kafka comes in—and where it leaves

Now come back to the hunch about retries and Kafka.

That memory was onto something real: Kubernetes *does* keep a failure counter that feels like retries. On each server, a local agent called the **kubelet** runs periodic health checks—**probes**—against the containers. Two probes do very different jobs:

- A **readiness probe** asks, *"Is this container ready to take traffic right now?"* If a container is still warming up or momentarily overwhelmed, Kubernetes does not kill it; it just pulls that Pod out of the traffic rotation until it passes again.
- A **liveness probe** asks, *"Is this container wedged beyond recovery?"* If a container fails a configured number of consecutive checks—often three in a row—the kubelet gives up on that process, kills the container, and starts a fresh one inside the same Pod, waiting longer between restarts if it keeps crashing right away.

Mixing those two up is a famous production footgun. Wire a liveness probe to a slow external database, and the moment that database hiccups, Kubernetes "helpfully" reboots every healthy Pod in the fleet at once, turning a slow minute into a full outage. Readiness protects traffic; liveness is the last-resort reboot button.

Notice what neither probe does, though. Suppose a customer clicks "Pay" and their HTTP request lands on Pod #2 half a second before Server 2 loses power. Does Kubernetes retry that payment request on Pod #3?

No. Kubernetes has no idea the payment existed. It sits *around* the server code, managing containers from the outside; it never reads business requests or replays them.

**Kafka** lives on the other side of that boundary. Kafka is a durable log for *events and messages*. In a messaging pipeline—or an RPC client—the precious thing is the individual piece of work. An unacknowledged payment cannot simply be thrown away and replaced with a new one; offsets are tracked, delivery is retried, backoff applies, and poison messages are shunted to a dead-letter queue.

Kubernetes flips that priority. The individual Pod is *not* precious. A broken Pod is not nursed back to health and lost requests are not replayed onto it; the Pod is discarded and a fresh one is stamped from the template. If a payment must survive a crash, the application—often running *alongside* Kafka—still has to guarantee that. Kubernetes just guarantees that three checkout workers remain standing to process the queue.

## One idea worth keeping: level-triggered control

What lets Kubernetes scale conceptually from three Pods to three thousand without drowning in special cases is a distinction control engineers call **edge-triggered** versus **level-triggered** design.

The Kafka style of thinking is **edge-triggered**: an event happens (*a message arrived*, *a Pod died*), and a handler reacts to that transition. Edge-triggered systems shine when every event counts, which is why they need durable logs and retries—if a handler crashes at the exact millisecond an event fires, replaying what it missed is required.

Kubernetes controllers are **level-triggered**. They watch live event streams so they can move fast, yet their correctness never depends on catching every notification. Whenever a controller restarts or runs a periodic check, it compares the *current state* of the cluster directly against the *desired state* in the spec.

Imagine the controller itself crashes at the exact second Server 2 loses power, missing the "Pod died" event altogether. An edge-triggered script ("when a Pod dies, launch another") would leave the cluster stuck at two Pods forever. A level-triggered controller reboots seconds later, looks at the room, counts two where the spec says three, and closes the gap without needing to know what happened while it was asleep.

That single loop—*observe, compare, converge*—is the real engine of Kubernetes. Like a thermostat, it never cares *why* the room got cold; it only cares that the number does not match the dial.

## One to think through

Suppose a team runs a `billing` service under a Deployment set to `replicas: 3`. Late on Friday, an engineer troubleshoots a bug inside one running Pod by opening a shell into it, hand-editing a local configuration file inside that container, and verifying that requests to that Pod now behave properly. Tired and relieved, they head home without updating the container image or the Pod template.

Over the weekend, two things happen:

1. On Saturday night, the server hosting that patched Pod suffers a hardware failure and goes permanently offline.
2. Right as the power cuts out, another service is mid-way through sending a burst of payment requests to that Pod.

Without looking back: what should the `billing` fleet look like on Monday morning—both how many Pods are running and whether the Friday fix is still there? And what happened to those mid-flight payment requests?

Whenever, send back the prediction—or just a note on what felt familiar, what stayed fuzzy, and whether this angle worked.
