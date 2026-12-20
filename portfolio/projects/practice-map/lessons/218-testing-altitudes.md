<!-- lesson-meta: {"practicePrompt":"Design three tests for free delivery at £50: one for the pricing rule, one for retrieving basket items and one for the checkout screen. For each, invent a defect it would catch and a defect that could survive it.","checkPrompt":"Explain the difference between unit, integration and end-to-end evidence. Describe what a test double assumes and how to replace a fixed browser delay with a meaningful condition."} -->
<!-- lesson-theory: {"problem":"A passing test suite can give misleading confidence when the important behaviour lies outside the boundaries actually exercised.","model":"A test is an experiment with controlled inputs, observed outcomes and a defined boundary. Changing its altitude changes both what it can establish and how easily a failure can be diagnosed. Test doubles deliberately move parts of the system outside that boundary.","mechanics":"Unit tests exercise focused behaviour and boundary values. Integration tests exercise agreements between components or external dependencies. Stubs supply answers, fakes implement simplified behaviour and mocks can verify interactions. Browser-driven tests follow selected user journeys. Condition-based waiting and isolated test data reduce timing and interference problems.","pitfalls":["Choosing examples far from the decision boundary","Assuming unit tests verify the data supplied by callers","Replacing a database with an incompatible substitute","Teaching a mock the same misunderstanding as the application","Calling a partial browser journey an entire purchase test","Using fixed sleeps to manage asynchronous behaviour","Treating intermittent failures as harmless by default","Following a prescribed test-layer ratio regardless of the application"],"whenNot":"These layers are overlapping conventions, not universal definitions or a substitute for security, performance, accessibility and exploratory testing. Framework examples reflect behaviour established by June 2024; check current pytest, Jest and Playwright documentation for exact APIs and defaults."} -->

# The same bug at three altitudes: unit, integration and end-to-end tests

A shop offers free delivery on orders of £50 or more. A customer puts exactly £50 worth of goods in the basket and gets charged for delivery. Somewhere in the software, a very small distinction between “more than” and “at least” has become a financial arrangement. How many tests should have caught it?

## Start with the smallest possible shop

Forget the website for a moment. Imagine a function that takes the eligible value of a basket, expressed in pennies, and returns the delivery charge.

If delivery normally costs 395 pennies, the function should return 395 for a basket worth 4,999 pennies and zero for one worth 5,000.

A programmer writes a condition equivalent to `subtotal > 5000`.

You can find the mistake without a browser, a database or a single product photograph. Call the function with 5,000 and compare the result with zero.

This is a natural **unit test**. Choose a small piece of behaviour, put it in a controlled situation and inspect the result.

Python's pytest lets you express the essential check as `assert delivery_fee(5000) == 0`. In JavaScript, Jest offers an equivalent style: `expect(deliveryFee(5000)).toBe(0)`.

The frameworks discover tests, run them and help explain failures. The intelligence of this particular test lies in the choice of number.

Try 6,000 and the faulty function passes. Try 4,000 and it passes again. The boundary is where two otherwise similar interpretations of the rule disagree.

A good unit test is a small experiment designed so that an interesting mistake would give a different answer.

It's also an experiment with a carefully limited conclusion. We now know what happens when the function receives 5,000. We don't yet know whether the website ever gives it 5,000.

## Add a database and acquire a new problem

The programmer fixes the comparison. All the unit tests pass. The customer still pays for delivery.

The checkout service stores basket items in a database. To calculate the subtotal, it retrieves the items, applies discounts and passes a number to the delivery function.

Suppose a basket contains two £25 items. An error in the database query retrieves one of them. Our newly impeccable function receives 2,500 and makes a completely correct decision about the wrong basket.

This is a good reason to write an **integration test**.

Create a basket in a test database, insert both items and ask the checkout service for a quote using its ordinary data-access code. Check the subtotal and the delivery charge.

You are now exercising the agreement between several parts: how items are stored, how they're retrieved and how their values reach the pricing logic.

The word *integration* doesn't prescribe a particular number of components. It directs attention to a relationship. A test might integrate an application with its actual database engine, or two modules with each other, without starting an entire website.

For database-dependent behaviour, the choice of database matters. A convenient in-memory substitute may implement different transaction rules, data types or SQL features from the production system. A test can be fast, repeatable and faithfully demonstrate the behaviour of the wrong database.

## The suspiciously agreeable colleague

Real dependencies can be inconvenient. A delivery quote might involve a remote service that charges money per request, has unpredictable response times or is occasionally unavailable.

Tests often replace such a dependency with a **test double**.

A stub supplies a prepared answer. A fake provides a working but simplified implementation, such as a small in-memory parcel catalogue. A mock can check that an expected interaction occurred, such as requesting a quote for a particular destination.

The vocabulary varies between teams and tools. The important question is what you have decided to assume.

A stub returning a free-delivery quote lets you test how checkout displays a free-delivery quote. It cannot tell you whether the real delivery service recognises your request.

There's a particularly comfortable failure mode in which the application and its mocks agree perfectly because the same person misunderstood the external service while writing both.

You can reduce that risk by checking the agreement separately, perhaps with contract tests that verify the expected request and response shapes against the provider's actual behaviour.

A double moves a boundary out of the experiment. It doesn't abolish the boundary.

## Put the customer back

Now the delivery function is correct. The database integration works. The checkout service returns a quote with zero delivery charge.

The website still displays £3.95.

Perhaps the interface treats zero as if a value were missing and substitutes the standard charge. JavaScript's `fee || defaultFee` can do exactly that.

Enter the **end-to-end test**, or e2e test.

With a browser automation tool such as Playwright, a test can visit the shop, add the two items, open checkout and inspect the delivery charge a customer sees.

A well-chosen test interacts through meaningful controls and text rather than depending on the precise arrangement of HTML elements. Moving a button a few pixels shouldn't amount to a national emergency.

This experiment reaches a long way. It can exercise routing, browser code, network requests, server logic and database access together.

It still has a boundary. Was the payment provider real? Was the application configured like production? Did the test complete the purchase or merely read a quote?

If the website displays free delivery and then charges for it on the final payment request, the test we described may pass. Even “end to end” needs you to specify where the ends are.

## Why Tuesday's test fails on Wednesday

Broad tests involve more things that can change: clocks, network timing, background jobs, shared records and the order in which asynchronous work finishes.

A **flaky test** produces inconsistent outcomes under apparently equivalent conditions. Sometimes the test is wrong. Sometimes it has discovered a genuine race in the application.

Suppose the browser test waits one second after adding an item. On a busy runner the basket update takes longer. The test reads the old total.

Waiting five seconds buys a more expensive version of the same uncertainty. A better approach is to wait for an observable condition that signifies the update has completed. Playwright supports automatic waiting for many actions and retrying assertions about page state.

Give tests independent data, control clocks where practical and investigate intermittent failures before making retries the official cure. A retry can be useful evidence. A green result after three attempts is different evidence from three green results.

## Which test earns its keep?

You could test every possible basket amount through a browser. You could also check the spelling in a novel by commissioning a stage adaptation.

Use small tests to explore many pricing cases cheaply. Use integration tests where data and assumptions cross important boundaries. Keep enough end-to-end journeys to establish that essential customer experiences work together in the chosen environment.

This is the reasoning behind the familiar testing pyramid, with many small tests and fewer broad ones. It's an economic suggestion, not a law of geometry. A database-heavy application may get extraordinary value from integration tests.

When a bug escapes, ask which smallest experiment would have exposed its cause, and whether a broader experiment should also protect the customer-facing promise.

The three delivery bugs had the same visible symptom. One was a rule, one was a broken connection and one was a misleading presentation.

The altitude of a test determines which of those worlds it can see.
