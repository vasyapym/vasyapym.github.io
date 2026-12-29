import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"The dashboard is green. A customer has been staring at a spinning checkout button for long enough to reconsider the purchase and possibly the institution of online shopping. Both observations can be perfectly accurate. To understand why, it helps to know which questions metrics, logs and traces can answer — and who quietly got left out of the calculation."},
    ],
  },
  {
    heading: "Three accounts of the same afternoon",
    blocks: [
      {"kind":"p","text":"Imagine that a shop's checkout service has slowed down."},
      {"kind":"p","text":"The first question is about the population. How many requests are arriving? How many are failing? How long do they take?"},
      {"kind":"p","text":"These are natural questions for **metrics**: numerical observations recorded over time. Metrics show the afternoon as a whole and allow comparison with other afternoons."},
      {"kind":"p","text":"The second question is about events. What did the payment service report when a particular attempt failed? Was there a timeout, a declined payment or a missing configuration value?"},
      {"kind":"p","text":"These are natural questions for **logs**: records of things that happened. A useful log entry might contain a timestamp, an event name, a severity and selected contextual fields."},
      {"kind":"p","text":"The third question concerns a journey. Where did that customer's request spend its time as it passed through the shop's systems?"},
      {"kind":"p","text":"This is a natural question for a **distributed trace**. A trace groups records called spans, each describing an operation with a duration and context. A checkout span might contain related work for inventory, tax calculation and payment."},
      {"kind":"p","text":"Some of those operations can overlap. Adding all the span durations may therefore produce a number greater than the customer's entire wait. The interesting path is the chain of work that actually held up completion."},
      {"kind":"p","text":"Metrics describe populations. Logs describe events. Traces describe relationships between operations. Each is a deliberately incomplete account."},
    ],
  },
  {
    heading: "Three products, different jobs",
    blocks: [
      {"kind":"p","text":"Prometheus is strongly associated with metrics. In a typical arrangement, an application exposes measurements at an endpoint and a Prometheus server periodically retrieves them, a process called scraping. Prometheus stores time series and provides a query language called PromQL."},
      {"kind":"p","text":"Grafana is a way to explore and present information from data sources. It can ask Prometheus for a time series and display the result beside information from compatible log or trace stores. The wider Grafana ecosystem also includes storage systems, but a dashboard does not conjure up evidence that was never collected."},
      {"kind":"p","text":"OpenTelemetry provides common ways to instrument applications and produce, process and export telemetry. Instrumentation is the code that notices something worth measuring. It can be supplied by a library or written for the business operation itself."},
      {"kind":"p","text":"OpenTelemetry also defines mechanisms for carrying context between services. Its Collector can receive telemetry, process it and export it to suitable destinations."},
      {"kind":"p","text":"These products can work together, but they are not three compulsory stops on one railway line. An application can expose Prometheus metrics without OpenTelemetry. OpenTelemetry can send data to other backends. Grafana can visualize many kinds of data."},
      {"kind":"p","text":"Understanding their jobs is more durable than memorizing a particular installation diagram."},
    ],
  },
  {
    heading: "The astonishing cost of a useful detail",
    blocks: [
      {"kind":"p","text":"Suppose the shop counts completed HTTP requests."},
      {"kind":"p","text":"Prometheus can distinguish measurements using labels. The same counter name might have separate time series for different request methods, route patterns and response statuses."},
      {"kind":"p","text":"This is useful. If checkout is failing while the home page works, a single site-wide total is rather protective of checkout's reputation."},
      {"kind":"p","text":"Now somebody proposes adding the customer ID as another label. After all, it would make individual complaints extremely easy to investigate."},
      {"kind":"p","text":"The difficulty is *cardinality*: the number of distinct identities the system must track. In Prometheus, a metric name and a particular combination of label values identify a time series. Each new combination can introduce another series."},
      {"kind":"p","text":"A small collection of methods, routes and statuses may be manageable. Add an ever-growing customer population and the number of combinations can grow dramatically. Storage, memory and query work follow."},
      {"kind":"p","text":"Even a URL can cause trouble if `/orders/123` and `/orders/124` become separate label values instead of being grouped under a route pattern such as `/orders/{id}`."},
      {"kind":"p","text":"High-cardinality information is not bad information. It is often exactly what an investigation needs. It may belong in a carefully controlled log field or trace attribute rather than a metric label, with attention to the indexing costs and privacy rules of that system too."},
      {"kind":"p","text":"The trick is to make common questions cheap and unusual questions possible."},
    ],
  },
  {
    heading: "How the dashboard acquired its excellent manners",
    blocks: [
      {"kind":"p","text":"Imagine the dashboard displays average checkout time."},
      {"kind":"p","text":"Most customers have a good experience. A small group waits an extremely long time. The average looks reasonably healthy, in much the same way that the average shoe size in a family can be correct without fitting anybody."},
      {"kind":"p","text":"A percentile asks a different question. The 95th percentile of duration is a value at or below which approximately 95 percent of the measured durations fall."},
      {"kind":"p","text":"Prometheus histograms can help estimate percentiles by recording how observations are distributed. With classic histograms, bucket boundaries influence the precision of the estimate. Combining compatible bucket counts across servers before calculating a percentile can give a useful service-wide picture."},
      {"kind":"p","text":"Averaging each server's 95th percentile generally cannot."},
      {"kind":"p","text":"Now consider something more troublesome. The checkout page freezes before sending a request to the server. Or customers abandon a very slow operation before the application records its completion."},
      {"kind":"p","text":"A beautiful server-side graph may omit precisely the experiences under investigation."},
      {"kind":"p","text":"The dashboard has answered its assigned question. The assignment was inadequate."},
      {"kind":"p","text":"The relevant checks are the population being measured, the time window, the distinction between missing data and zero, and whether failures are included. A chart showing successful request latency can improve during an outage if the slower requests begin failing instead."},
      {"kind":"p","text":"There is a certain professional achievement in producing a graph that becomes happier as the business deteriorates."},
    ],
  },
  {
    heading: "Following the missing customer",
    blocks: [
      {"kind":"p","text":"A trace can help connect a slow checkout to a delayed downstream operation, provided that the participating services were instrumented and carried the relevant trace context across their boundaries."},
      {"kind":"p","text":"But collecting every detail of every request may be expensive. Systems often sample traces."},
      {"kind":"p","text":"Head sampling makes a selection near the beginning of a trace. It can reduce work early, but cannot normally know whether this particular request will end in a fascinating disaster."},
      {"kind":"p","text":"Tail sampling can use information gathered later, such as errors or long durations. It requires infrastructure capable of retaining and bringing together enough trace information to make that decision."},
      {"kind":"p","text":"Preferentially retaining failures is excellent for studying failures. It also means the resulting collection is a questionable place to estimate the overall failure rate without accounting for the selection method."},
      {"kind":"p","text":"A sensible investigation might begin with a metric showing a change in checkout outcomes, move to a representative slow trace, then examine correlated logs for the operation that consumed the time. Browser-side measurements may be needed to find experiences the server never saw."},
      {"kind":"p","text":"The goal is not a dashboard with enough panels to qualify as mission control. It is a system of evidence in which what each instrument observed and what it overlooked are known, and there is somewhere to go when the customer and the graph disagree."},
    ],
  },
];;
