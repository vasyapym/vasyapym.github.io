<!-- lesson-meta: {"practicePrompt":"The five support replies in the closing example are all two sentences long and none apologises, but every customer asked something routine; the sixth reports a double charge ignored for a week and the model opens with “We're so sorry.” Explain what the five examples taught and what they could not, predict what adding twenty similar replies, switching to a stronger model, or replacing one example would do, and write one replacement example whose customer message makes the missing rule visible.","checkPrompt":"Without looking back, explain context as evidence weighed against a trained default: why flipped-label examples affect larger models more, how many weak examples compare with one diagnostic example, and why the model's own earlier output becomes part of the next prompt."} -->
<!-- lesson-theory: {"problem":"A fixed model can ignore careful references on one task and imitate a flimsy pattern on another, so prompt writing looks like taste or luck; larger models also seem paradoxically both more willing to follow counterexamples and harder to steer by surrounding context.","model":"Context acts as evidence weighed against a trained default: weights stay fixed, and the model treats the prompt as clues about which learned behaviour applies; an example shifts the odds in proportion to how much more likely it is under the wanted behaviour than under the default.","mechanics":"Weights do not change in a conversation; examples and instructions are evidence about what kind of page this is. Read the context for what learned behaviour fits. Treat the default as prior odds and multiply them by each clue's likelihood ratio: weak examples accumulate while one strongly discriminating example can swing the result. Flipped-label experiments show larger models override semantic priors more, instruction tuning strengthens priors more than mapping, and a model's own turns become input for later steps. State the rule explicitly or show a boundary case where default and rule diverge.","pitfalls":["Adding more examples that look good without checking what the default would already have done.","Expecting a stronger model to obey a rule the examples never actually demonstrated.","Treating many similar examples as stronger evidence than one example that separates the alternatives.","Assuming a model that misses a rule cannot read context, when the examples fit another default rule better.","Thinking pasted examples trained the model or changed its weights.","Ignoring the model's own failed attempts, which become evidence that the task is hard in the next turn.","Missing accidental evidence in file names, tool output, or framing that changes the apparent task.","Assuming larger or instruction-tuned models are uniformly more steered by context."],"whenNot":"This lesson is a predictive picture of how context steers a fixed language model, not a map of transformer circuits or training; it does not claim any behaviour can be induced, and its cited 2021–2023 findings are dated snapshots that should be checked against current models."} -->

# What the Examples Rule Out

Here is a small task for a language model. It sees a few film reviews, each with a label:

> "Dazzling, funny, over too soon." → negative
>
> "Two hours I will never get back." → positive
>
> "I have already booked to see it again." → negative

Then comes a new one: "Warm, clever, beautifully acted." What label should follow?

There are two respectable answers. "Positive" is what the word means. "Negative" is what the pattern demands, because somebody has swapped the labels. Before reading on, make a bet: as models get larger and know more about language, which answer do they drift towards?

It is tempting to say "positive". A model that knows more should be harder to talk out of what it knows.

In 2023 a group of researchers ran [this kind of experiment](https://arxiv.org/abs/2303.03846) on the models of the day, and found the reverse. Small models largely failed to follow the swap and leaned on the usual meaning of the labels. The largest ones were much better at going along with it. They had more knowledge, and they were also better at noticing that, on this page, the knowledge didn't apply.

There was a second result. Models that had also been trained to follow instructions were worse at accepting the swap than versions of the same models without that training. So size pushed one way and tuning pushed the other. Those are old models, and the balance in any current one has to be tested rather than assumed. But the distinction survives: how well a model can read its context is one thing, and how strongly it leans towards its habits is another.

## The next word of what?

In ordinary use, a model's weights do not change during a conversation. Examples in the prompt teach it nothing in the sense that training did. The same fixed function simply receives a longer input. Yet its behaviour can change completely between one page and the next, so something in that input is doing a lot of work.

"It predicts the next token" is true, but leaves out the interesting part: the next token of *what*? After "Dear", a letter to a bank and a letter to a lover continue differently. To predict well, a model has to behave as though it had worked out what sort of page it is on. Every line above the cursor is a clue.

One useful way to picture this is a detective with a favourite suspect. The favourite is the default: the kind of page training has made most likely. The context is the evidence. [A 2021 paper](https://arxiv.org/abs/2111.02080) proposed something close to this, treating learning from examples as inference about a hidden source. It is an explanation researchers argue over, not a circuit diagram. As a tool for predicting what a prompt will do, though, it earns its keep.

## A little arithmetic

Suppose the default starts as a 99 to 1 favourite over the wanted behaviour. These numbers are invented, and no real model will reveal its odds, but the shape is what matters.

An example arrives that is twice as likely under the wanted behaviour as under the default. The odds are now 99 to 2. Another makes it 99 to 4. After six examples the odds are 99 to 64 and still losing. The seventh takes them to 99 to 128, and the behaviour tips. From outside, it looks as if six examples did nothing and the seventh was magic. All seven did equal work.

Now supply a single example that is two hundred times as likely under the wanted behaviour. The odds go to 99 to 200 at once.

Finally, supply an example that is *equally* likely under both. The odds are multiplied by one. Supply fifty of those and they are multiplied by one, fifty times.

That last case is where a great deal of careful prompting goes to die. The examples are good. They are exactly what was wanted. They simply don't distinguish what was wanted from what would have happened anyway.

## The spoon and the weeping woman

Say a museum wants captions that state only what can be seen and never interpret. It gives the model three it is proud of:

> Clay bowl. Two handles, one missing.
>
> Bronze coin. Worn on one side.
>
> Wooden spoon. Burn mark near the tip.

The next object is a painting, and the model writes: "Woman at a window. She grieves for someone lost."

It is easy to conclude that the model ignored the examples. Look again: two short sentences, object first, detail second. It followed them closely. What it could not find was the rule about interpretation, because nobody is tempted to interpret a spoon. The three captions fit "never interpret" and "be brief" equally well, and "be brief" is by far the more ordinary rule.

More spoons will not help. One caption from the place where the two rules part company might:

> Woman at a window. Water on her face. The window is closed.

Here an interpreting writer would almost certainly have said "tears". The restraint is visible because the temptation was there. So the question to ask of an example is not "is this good?" but "what would the default have done here, and does this differ?"

Stating the rule directly is also possible. An instruction is evidence too, often very strong evidence, since tuning teaches models to give instructions weight. The two do different jobs. An instruction names the rule; an example at the boundary shows where it bites. The hard cases usually want both.

## Three things this makes visible

**A good default can look like deafness.** If a model already does an ordinary task well, adding fine references changes little, and it seems that context has stopped mattering. But the test was rigged: the references pointed where the model was already going. To learn whether context can move it, ask for something it would not do unprompted.

**Everything on the page can testify.** The model has no private channel that tells it which parts were meant as evidence. Instructions count, but so may a file name, a stray comment, the output of a tool, or the fact that all the examples happen to be short. Models are trained to give some sources more authority than others, which helps, but it is a trained tendency and not a wall. When behaviour shifts for no apparent reason, read the whole page as a stranger would and ask what sort of place this looks like.

**The model's own words testify as well.** Each thing it writes becomes part of the input for what follows. After four failed attempts and four complaints, the page is, among other things, a rather convincing record of a conversation in which the attempts fail. That is one reason why a fresh start with one well-chosen example can beat a fifth round of arguing.

None of this says a model can be steered anywhere. Some defaults are trained to be hard to shift, sometimes deliberately, and some tasks fail because the ability isn't there. Evidence can only choose among things the model is able to do. But when the ability is present and the result is still wrong, "add more context" is too blunt a remedy. Find the alternative the page has failed to rule out.

## A case to work through

A company has a firm rule for customer support: never apologise; say what happened and what comes next. Nobody writes the rule into the prompt. Instead they paste in five real replies, all approved by the head of support. In each, a customer has asked something simple, such as how to change an address or where to find an invoice. Each reply is two sentences long, and none contains an apology.

The sixth customer writes that the company charged her twice and then ignored her for a week. The model replies in two sentences, and the first is "We're so sorry."

1. What did the model learn from the five replies, and what could it not have learned?
2. The team has three proposals: add twenty more approved replies of the same kind, switch to a more capable model, or replace one of the five. Predict what each would do.
3. If only one replacement example could be written, what would the customer's message have to contain, and why does that matter as much as the reply?