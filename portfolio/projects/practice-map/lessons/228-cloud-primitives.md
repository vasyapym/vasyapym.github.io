<!-- lesson-meta: {"practicePrompt":"Draw a private photo-processing service using the five nouns, first in AWS and then in either Google Cloud or Azure. Identify two properties that require more than a product-name substitution, and describe what happens if a worker disappears after downloading an original.","checkPrompt":"Translate S3, EC2, workload identity and VPC into their approximate equivalents on both other clouds. Explain why network reachability and authorization are separate, and why an AWS account, Google Cloud project and Azure subscription are not interchangeable."} -->
<!-- lesson-theory: {"problem":"Provider-specific names obscure familiar architectural responsibilities, while apparently equivalent products can differ in scope, identity semantics and operational guarantees.","model":"Describe a cloud application through five responsibilities: administrative containment, storage, compute, identity and networking. Translate the properties required from each responsibility rather than assuming product names establish equivalence. The administrative container is a useful fifth concept, not an industry-standard taxonomy.","mechanics":"Accounts, projects and subscriptions organize resources and administrative scope. Object stores retrieve named data through service interfaces independently of worker lifetimes. Virtual machines supply configurable execution environments with shared operational responsibilities. Workload identities obtain credentials and receive permissions through provider-specific policies or assignments. Routes, network controls and service endpoints determine reachability separately from authorization.","pitfalls":["Treating an AWS account, Google Cloud project and Azure subscription as identical boundaries","Assuming object storage behaves like a mounted filesystem","Keeping the only copy of durable work on a replaceable worker","Embedding long-lived access keys in application configuration","Translating the term role literally across cloud identity systems","Assuming a VPC has the same geographic scope everywhere","Assuming a private worker automatically has private connectivity to object storage","Confusing successful network routing with permission to access data","Comparing storage prices without retrieval and transfer costs"],"whenNot":"The five nouns are an orientation model, not a complete production architecture or migration checklist. The baseline is June 2024; verify current AWS, Google Cloud and Azure resource scopes, workload credential mechanisms, connectivity options, quotas, regional support and price schedules before deployment."} -->

# The same five nouns in every cloud: S3, EC2, IAM and VPC

A colleague says the application runs on EC2, reads photographs from S3, uses an IAM role and lives in a VPC. This sounds impressively specific until somebody asks how to run the same application on Google Cloud or Azure. Beneath the product names are five ordinary questions: where are the things, what does the work, who may do what, how does anything reach anything else, and whose administrative territory is all this?

## The fifth noun is easy to miss

Imagine a small business that lets customers upload photographs. A program makes smaller versions for a gallery. The originals must remain private, and a mistake in the experimental version of the application should not spoil the real gallery.

Before renting a computer, the business already has an organizational problem. Which resources belong together? Who administers them? Where do policies apply? How do we separate experiments from production?

In AWS, the **account** is a particularly important resource, permission and administrative boundary. Multiple accounts can be managed through AWS Organizations.

In Google Cloud, the **project** is a central container for resources and many administrative decisions. Projects can sit beneath folders and an organization.

In Azure, the **subscription** is an important management and billing boundary. Resources are organized into resource groups within subscriptions, and subscriptions can be arranged under management groups. An Azure subscription also has a relationship with a Microsoft Entra tenant, which supplies an identity directory.

Account, project and subscription are useful first translations, not identical legal or technical units. Their billing relationships, identity arrangements, inheritance rules and resource scopes differ.

This is the fifth noun: the administrative container. Without it, a diagram can show every computer and still leave unanswered who is allowed to dismantle the building.

## Storage: a name that retrieves a thing

The original photograph needs somewhere to live.

Amazon S3, Google Cloud Storage and Azure Blob Storage all provide *object storage*. An object is a piece of data, associated with a name and metadata, that you can store and retrieve through a service interface.

In S3 and Google Cloud Storage, objects live in buckets. In Azure Blob Storage, blobs live in containers within storage accounts.

A name might look like `originals/summer/beach.jpg`. That resemblance to a familiar file path is helpful, but it can encourage the wrong expectations.

Ordinary object storage is not automatically a disk attached to your computer. Operations such as in-place editing, directory renaming and file locking may work very differently or require different designs. Some products offer richer filesystem-like features; check the specific service rather than trusting the slash in the name.

For photographs, the basic model is excellent. Store the original, retrieve it when needed, and write the thumbnail as another object. The computer that made the thumbnail can disappear without taking the original photograph with it.

That separation is important. Storage has a lifetime of its own.

It also has a location, retrieval behavior and a bill. The cheapest way to retain information may not be the cheapest way to read it frequently. A storage class intended for archives deserves a little investigation before being placed behind the gallery's Refresh button.

## Compute: somewhere for instructions to happen

The photograph must now be resized.

Amazon EC2, Google Compute Engine and Azure Virtual Machines let you provision virtual machines: software-defined computers with choices about processors, memory, attached storage, operating systems and networking.

The provider takes care of much of the physical infrastructure. With an ordinary self-managed virtual machine, you still have responsibilities such as operating-system maintenance, application deployment and deciding what happens when the machine fails.

A virtual machine is a useful reference point because it makes those responsibilities visible.

You can also rent a more managed form of execution. Perhaps a container platform starts workers when photographs arrive. Perhaps an event triggers a function. The computer has not ceased to exist. The division of responsibility for managing it has changed.

For the gallery, an especially useful question is whether a worker can be replaced without ceremony.

If the only record of unfinished work lives in its memory, losing the worker may lose the job. If work is recorded durably elsewhere and processing can safely be repeated, replacement becomes much less dramatic.

Cloud architecture often improves when you stop asking how to keep one particular computer alive forever.

## Identity: who is asking?

The worker needs permission to read originals and write thumbnails. It has no fingers and would prefer not to enter a password every morning.

Cloud providers therefore support identities for workloads as well as people.

In AWS, a common arrangement is an IAM role associated with an EC2 instance through an instance profile. The application can obtain temporary credentials for the role.

In Google Cloud, a virtual machine can run with an attached service account. In Azure, a virtual machine can use a managed identity. These mechanisms let applications obtain credentials without somebody copying a permanent secret into a configuration file.

The identity is only part of the story. Policies and role assignments determine what it may do and where.

Here the word *role* is a particularly entertaining translation hazard. An AWS IAM role is an identity that can be assumed. In Google Cloud IAM, a role is a collection of permissions granted to a principal. Azure role-based access control also uses role definitions to describe permitted actions, with assignments connecting them to identities at a scope.

Translate the relationship, not the word.

For the gallery, the worker might need to read a designated set of originals and write to a thumbnail destination. It probably does not need to remove every photograph, rewrite the company's identity policies or establish a subsidiary in another region.

This is least privilege: grant the operations and scope required for the job, then check the effective result, including inherited permissions and other applicable policies.

## Networking: can the request get there?

Having permission to read a photograph does not mean the worker can reach the storage service.

AWS and Google Cloud both use the name Virtual Private Cloud, or VPC. Azure calls its corresponding network construct a Virtual Network, or VNet.

These are configurable network environments. Subnets divide address space. Routes help determine where traffic goes. Firewall rules, security groups or related controls govern which traffic is permitted at particular points.

Even familiar names hide geographical differences. An AWS VPC is regional and its subnets belong to individual Availability Zones. A Google Cloud VPC network is global, with regional subnets. An Azure VNet is regional, and its subnets are not tied to individual availability zones in the AWS manner.

Object storage introduces a useful complication. Putting a worker inside a private network does not ordinarily mean the storage bucket is sitting inside one of its subnets. The worker accesses a managed service. Depending on the design, reaching it may involve public service endpoints, private connectivity mechanisms, DNS configuration and additional access policies.

Two separate questions therefore belong in every investigation: could the request reach its destination, and would the destination accept it?

A locked door and a missing road produce remarkably similar customer complaints.

## Translate a design, not a shopping list

Our gallery now has five nouns: an administrative boundary, object storage, compute, identity and networking.

To move it between providers, write down what must remain true. Production is isolated from experiments. Originals survive worker replacement. Workers can repeat unfinished jobs safely. They have limited access to photographs. Requests travel through approved network paths.

Then find the local mechanisms that make those statements true.

The names above reflect a June 2024 technical baseline. For an actual deployment, consult each provider's current documentation on resource hierarchy, effective permissions, regional availability, private connectivity and pricing. In particular, verify data-transfer charges, retrieval conditions and service limits for the locations involved. The invoice has access to details the architecture diagram tends to omit.

Knowing which product corresponds to EC2 is useful. Knowing which promises your application was relying on when it used EC2 is what makes the application movable.
