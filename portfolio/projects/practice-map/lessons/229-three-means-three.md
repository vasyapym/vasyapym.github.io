<!-- lesson-meta: {"practicePrompt":"Run the closing scenario: a Deployment asks for three pods, each running one Kafka consumer on the same topic's partitions, with no health check; one consumer freezes without exiting. Write the prediction for Kafka and for Kubernetes by morning, then change one line in the record so the next such night ends differently.","checkPrompt":"Without looking back, explain why deleting one of three pods brings a replacement while the record still says three, and why Kubernetes never retries the payment request that was in flight. Name what liveness and readiness probes each do, and why the controller still notices a missing pod after missing the event."} -->
<!-- lesson-theory: {"problem":"Kubernetes looks like a system that retries failed units as most systems do, so a deleted pod should stay deleted and an unresponsive container should get a final retry. That picture misses the written desired state and the controller that compares it with what is running.","model":"Kubernetes controllers are level-triggered: read a declared desired state, count what is running, and act on the difference. Pods are disposable instances built from a template; the Deployment holds the count and template, not any particular pod, and the container image is only the packaged code and dependencies inside the larger pod template.","mechanics":"A Deployment declares replicas and a pod template; controllers create or delete pods to match the count. A deleted pod is replaced from the template, and a manual edit inside a container disappears with that pod. Liveness probes restart a failed or wedged container after repeated failures and keep backing off with no final attempt; readiness probes merely remove a pod from traffic until it passes. Pods are counted by label rather than identity, so changing a tag can orphan a pod for inspection. Kafka moves unacknowledged partitions or messages between consumers, while Kubernetes replaces the worker and never sees business requests.","pitfalls":["Expecting a deleted pod to stay gone while its Deployment still asks for three replicas.","Expecting Kubernetes to retry an in-flight HTTP request after a pod dies.","Treating a liveness probe as a retry of the user's work or as a way to pull a pod from traffic; readiness does that.","Believing the container image carries all pod configuration; most of it lives in the pod template.","Assuming restart backoff eventually gives up on a long-running pod; only work meant to finish gets a final failure.","Thinking the controller recognizes its own pods; it counts pods with the matching label.","Confusing Kafka's reassignment of partitions with Kubernetes replacing a worker: Kafka moves work, Kubernetes supplies a worker.","Running a Deployment with no health checks and expecting Kubernetes to detect a process that froze while still running.","Reading a crash loop as a doomed task rather than a pod that keeps being restarted within its backoff ceiling."],"whenNot":"This lesson explains the Deployment and control-loop core of Kubernetes; it does not cover Services, networking, storage, rollouts, scheduling, autoscaling or cluster installation. Probe counts, timings and backoff figures are illustrative defaults from the author's knowledge rather than a guarantee for every version; check current Kubernetes documentation before relying on exact numbers."} -->

# Three Means Three

Partway through the explanation there is a sentence that stops short: "besides pods there is something else." The image then comes to mind and the answer goes off with it, which is fair, since the image is the part people can picture. But the something else is where Kubernetes keeps its main idea, and it was standing right next to that sentence.

Suppose a small online shop runs its program in three pods, so that if one falls over, customers land on the other two. It's late, the shop should be closed for the night, and the obvious thing to do is start deleting pods. Kubernetes confirms that the first one is deleted. Listing the pods to admire the work shows three. One of them is a few seconds old.

Delete another. Three. This could go on until morning.

The natural explanation uses the image. The image gets part of the way. It was described as a template from which identical copies are made, so nobody has to set each one up by hand, and that's right: it holds the program and the libraries the program depends on. But ask the image how many copies there ought to be and it has nothing to say. A recipe doesn't know how many people are coming to dinner.

That number is written down somewhere else, in a record called a Deployment. Cut to the lines that matter here, it looks like this:

    kind: Deployment
    spec:
      replicas: 3
      template:
        spec:
          containers:
            - name: shop
              image: shop:1.4

A real one needs a few more lines. This one reads as a statement of fact, slightly ahead of the facts: there are three pods, and each is made like so. The "like so" names the image, and it is also where most of the configuration goes, the part easily credited to the image: settings, memory limits, how to check that the program is healthy. So the remembered template exists, and it is one size larger than first drawn. The image sits inside.

Nobody orders Kubernetes to start three pods. The statement is filed, and a small program called a controller goes round and round with it. Read what is written. Count what is running. Act on the difference. Two running and three written: make one. Four running and three written: remove one. Three and three: leave everything alone and keep watching.

The delete command, then, worked perfectly. It removed a pod. The controller counted two, read three, and did its job, and the two could have gone on like that all night, each behaving impeccably. To close the shop, change the record. Write zero, and the controller deletes the pods. Write ten before a sale, and it makes seven more.

Now for the part that did not fit. After a while Kubernetes decides that a pod isn't responding, it retries some number of times, "as in all systems", or perhaps it is being mixed up with Kafka.

It isn't. Both do it, and the opening move is the same: wait for a sign of life, and after enough silence, declare a death. They part company over what to do about the body. When a Kafka consumer goes quiet, Kafka takes the partitions it was reading and hands them to the consumers that remain. The work moves, and nobody replaces the worker. Kubernetes has no idea what the work was. It has a statement that has stopped being true, so it supplies a worker. If the program inside a pod has died, it is started again in place; if the whole pod is gone, a new one is made.

"As in all systems" is the phrase I'd argue with. An ordinary retry belongs to a task: try to send the payment three times, then give up and report an error. It has a last attempt. Kubernetes does count to three, but what it counts is failed health checks before it calls the program dead, by default three in a row, ten seconds apart. After that, for a service like the shop, nothing is being counted down. If the restarted program crashes, it is restarted again, after a pause. The pauses double until they reach a ceiling of five minutes, and there they stay, for as long as the record says the pod should exist. At no point does Kubernetes conclude that three were probably not wanted after all. The status it displays meanwhile is `CrashLoopBackOff`, which sounds like an injury and is closer to a description of patience.

(Those figures are long-standing defaults as I know them. I couldn't check them against the documentation as of December 2026; the pages to look at on kubernetes.io are the ones on pod lifecycle and on liveness probes. The loop itself is the durable part. There is also a separate kind of record, a Job, for work that is meant to finish, and that one does give up.)

A loop like this is only as good as its eyesight. Say the shop's program freezes: the process is still there, but it answers nobody. Unless the record includes a health check, such as "request this page every ten seconds", Kubernetes sees a running process and counts it. Three written, three running, all well, and a third of the customers looking at a blank page. Or say a version is released that shows every price as zero. Kubernetes will keep three copies of that mistake alive with complete devotion. Three means three. Whether they are any good is a question the system has to be taught to ask.

Even its idea of "its" pods is a matter of counting. The controller doesn't cling to the particular pods it made; it counts pods wearing a certain label, a small tag such as `app: shop`. Change the tag on one misbehaving pod and the controller finds only two, makes a third, and leaves the stranger running, unclaimed. Engineers do this on purpose. Customer traffic is usually directed by the same label, so the sick pod drops out of service and can be examined at leisure while the shop stays fully staffed.

The starting description called Kubernetes a way to organise many small units and make their work systematic, both a set of concepts and the platform that carries them out. That holds up. What can be added is how the organising gets done: somebody writes down what should be true, and something keeps checking. So when Kubernetes does a thing that looks stubborn or stupid, two questions will usually explain it. What is written? And what can it see?

## The Closing Scenario

The Kafka hunch gets a second use. Three pods each run one Kafka consumer, and the three share the partitions of one topic. The Deployment says three and contains no health check. One night, one consumer freezes completely: it sends nothing to Kafka, but its process never exits.

By morning, what has Kafka done? What has Kubernetes done, and what does its list of pods show? Then change one thing in the record so that the next such night goes differently, and say what would happen, in order.

A few sentences are plenty, guesses included. A note on what was familiar, what stayed unclear or what was useful helps too.
