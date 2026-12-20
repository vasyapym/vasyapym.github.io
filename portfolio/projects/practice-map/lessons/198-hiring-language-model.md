<!-- lesson-meta: {"practicePrompt":"Write a prompt template for the kettle enquiry with spaces for the message and the order record. Try it with no record, a label-creation event and a dispatch scan; for each case, write the strongest delivery claim you would accept and the evidence field you would check.","checkPrompt":"Without looking, explain why the same message can produce a persuasive answer on two very different afternoons. Say what you would change for a new delivery event, a new greeting and a persistent learned mistake, then explain who pays for idle computing capacity when the shop runs inference itself."} -->
<!-- lesson-theory: {"problem":"A fluent reply can make it look as though the assistant checked a company record. That impression obscures which work belongs to the model, the application and the people operating the service.","model":"A language model generates tokens using learned weights and the context available to it. Prompting changes that context, training changes learned behaviour, and a fresh lookup supplies evidence about a changing world. The application assembles the task and can check the result; someone must also run inference.","mechanics":"Put a standing rule, worked examples and clearly labelled inputs into a prompt that fits the context window. Request structured fields and compare the cited event with the actual record. Test prompt changes on held-out cases before considering further training. Distinguish the teaching signal in SFT or reinforcement learning from weight-efficient adaptation with LoRA or QLoRA. Compare hosted token charges and response times with the memory, capacity and operating costs of running inference yourself.","pitfalls":["Mistaking a plausible continuation for a completed lookup","Treating a larger context window as access to company data","Accepting a correctly shaped response as a factually correct one","Valuing an elaborate explanation over evidence that can be checked","Trying to fine-tune a model to keep up with live orders","Treating SFT and LoRA as competing choices","Assuming a model family name identifies a downloadable release with suitable terms","Assuming local inference keeps every copy of customer data local"],"whenNot":"This is a way to specify a small language task, not a product ranking, capacity plan or privacy assessment. The vacancy sample is dated 20 December 2026; current release availability, prices and licence terms were not independently verified for that date. Consult the provider’s current documentation and the exact release’s model card and licence before choosing a deployment."} -->

# What Are You Actually Hiring a Language Model to Do?

“I ordered the blue kettle on Tuesday. Is it still coming today? I need to know whether to stay home.” A shop assistant who has never seen the order can compose a remarkably convincing reply. Before hiring one that can do this all afternoon, it’s worth deciding which part of the job you want done.

## Two possible afternoons

Suppose the kettle is on a van a few streets away. Now suppose it’s still in the warehouse because somebody dropped it and the shop is looking for another blue one. In both cases the customer sends exactly the same message.

Give a large language model (LLM) just that message and the same instructions in both cases. What could make it favour the van in the first case and the warehouse in the second? Nothing in its input distinguishes the two afternoons. It might give different answers on successive attempts, but those differences have no reason to track the whereabouts of the kettle.

It does, however, have excellent grounds for thinking that a sentence beginning “I’ve checked your order and…” would fit nicely here.

During training, a text-generating model learns to predict the next **token** from the tokens before it. A token can be a word, part of a word, a punctuation mark or another chunk of text. The model learns numerical settings called weights. Getting good at prediction across many kinds of text involves learning quite a bit about how things in the world relate to one another, as well as how customer service correspondence tends to go.

When generating a reply, the model assigns probabilities to possible next tokens. A selection procedure picks one, and the growing reply becomes part of what the model has to go on for the next pick. Once it has written “I’ve checked,” a confident account of what it found would make an excellent continuation. No check need have taken place.

## Give it a smaller job

The shop could hire the model to **draft a reply from the evidence supplied**. A developer might put a standing rule in the system instructions: use only the supplied order record for claims about this parcel; if there’s no record, ask for the order number.

A prompt template leaves spaces for the customer’s message and the record. Today the message goes in one space and an explicit “No record supplied” goes in the other. The model now has a useful job it can finish without finding the kettle. It can acknowledge the inconvenience and ask for the number.

This work of designing and testing what you give the model is called prompting, or prompt engineering. Include a handful of worked examples and you’re doing **few-shot prompting**. One particularly useful example would show a record that says “Label created” and a reply that stops short of saying the carrier has the parcel.

Instructions, examples, the message and any record all take up tokens. The **context window** limits how much the model can work with at once, including room for the reply. A long customer history can crowd out the very example you wanted it to follow. And a larger window gives you space for a record, not access to one. The shop’s application must arrange to look it up.

Suppose the application also needs to decide which drafts go to a human. It can request **structured output** with fields such as `needs_review`, `evidence` and `reply`. Software can check that `needs_review` is a yes-or-no value. A perfectly formed `false` can still be the wrong answer.

You may encounter **Chain-of-Thought**, the idea of using intermediate reasoning steps to help solve a problem. For this job you don’t need a transcript of the model’s private reasoning. Ask for something a colleague can check: “Which event in the record supports the delivery claim? Give its timestamp, or say none.” Compare that answer with the record. A beautifully reasoned explanation is quite possible on either afternoon.

## What should change by tomorrow?

If the van breaks down, fetch a fresh record. If the shop decides to use a warmer greeting, try changing the instructions. If the model repeatedly mishandles a distinction despite good examples, you might consider changing its learned behaviour. These remedies run on very different clocks.

First collect some cases with known good answers. Keep some aside to test changes on messages you didn’t use to make them. You can do this by hand. A framework called **DSPy** lets you program language-model tasks and optimise parts of them, such as instructions or example selection, against a measure you supply. Give it credit only for pleasing replies and you can lose sight of the kettle again.

**Fine-tuning** means training an already trained model further. In supervised fine-tuning (SFT), you supply examples of the responses you want it to learn to produce. Reinforcement learning (RL) uses reward signals to steer behaviour, for instance by favouring responses judged better. Much depends on what earns the reward.

A separate question is which weights you can afford to train. Low-rank adaptation (LoRA) learns small sets of adjustments while leaving the original weights fixed. QLoRA keeps the base model in a compressed, lower-precision form during this training. You can do SFT using LoRA or QLoRA. They answer different questions: what teaches the model, and how do you fit the work into memory?

Even if you could teach it yesterday’s entire dispatch ledger, you’d still need somebody to tell it about this morning’s van.

## Who runs the model?

ChatGPT is an application people interact with. GPT names a family of models. The OpenAI API is an application programming interface: a way for software such as the shop’s own inbox to request work from a service. The inbox might fetch the order, send selected details to a model and display the draft beside the original record. Much of what looks like a clever assistant is the inbox doing its job.

When comparing hosted services, the shop might test models from Anthropic’s Claude or Google’s Gemini families, or investigate GigaChat and YandexGPT. The useful comparison is how well the particular models available to the shop handle the same difficult messages, at what cost and with what delay.

For names such as GLM, Kimi, Mimo and Minimax, ask a further question before planning to run anything yourself: which exact release does the vacancy mean, and can you obtain and use its weights for this purpose? A name alone won’t tell you. I couldn’t verify release availability, prices or licence terms for 20 December 2026, the date of the vacancy sample. Check the provider’s current service documentation and the specific release’s model card and licence.

Running a trained model to produce answers is called **inference**. To try a compatible model on your own machine, Ollama or LM Studio can make getting started easier. To serve many requests, engineers might investigate inference software such as vLLM, SGLang or Text Generation Inference (TGI), looking at how it schedules requests together and manages memory. A single successful reply on a laptop tells you little about Monday morning’s queue.

A graphics processing unit (GPU) can do much of the arithmetic in parallel. Its fast memory has to accommodate weights and working data, including information retained about tokens in active conversations. Quantisation stores numbers at reduced precision, which can save memory but may affect answer quality. One useful optimisation test is whether the smaller model still notices the difference between a shipping label and a shipment.

With a metered API, input and output token consumption can drive inference cost. On your own GPU infrastructure, you pay for capacity even when the inbox is quiet. Measure latency, too: how long before a customer on the phone hears something useful?

Buying a finished assistant as software as a service (SaaS) leaves much of the operation to a supplier. Running it on premises gives the shop more control and more work. Local inference alone says nothing about where the inbox sends its logs or who can read them.

## Read the vacancy backwards

Before learning to train or host a model, try writing and checking the kettle task with a missing record, a label and a dispatch scan. Then read a vacancy that asks for LLM experience. Look for who supplies the evidence, who decides what counts as a good reply and who keeps the service running. Those are quite different jobs, even when the advertisement gives them all the same title.

