import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A colleague says the application runs on EC2, reads photographs from S3, uses an IAM role and lives in a VPC. This sounds impressively specific until somebody asks how to run the same application on Google Cloud or Azure. Beneath the product names are five ordinary questions: where are the things, what does the work, who may do what, how does anything reach anything else, and whose administrative territory is all this?"},
    ],
  },
  {
    heading: "The fifth noun is easy to miss",
    blocks: [
      {"kind":"p","text":"Imagine a small business that lets customers upload photographs. A program makes smaller versions for a gallery. The originals must remain private, and a mistake in the experimental version of the application should not spoil the real gallery."},
      {"kind":"p","text":"Before renting a computer, the business already has an organizational problem. Which resources belong together? Who administers them? Where do policies apply? How do we separate experiments from production?"},
      {"kind":"p","text":"In AWS, the **account** is a particularly important resource, permission and administrative boundary. Multiple accounts can be managed through AWS Organizations."},
      {"kind":"p","text":"In Google Cloud, the **project** is a central container for resources and many administrative decisions. Projects can sit beneath folders and an organization."},
      {"kind":"p","text":"In Azure, the **subscription** is an important management and billing boundary. Resources are organized into resource groups within subscriptions, and subscriptions can be arranged under management groups. An Azure subscription also has a relationship with a Microsoft Entra tenant, which supplies an identity directory."},
      {"kind":"p","text":"Account, project and subscription are useful first translations, not identical legal or technical units. Their billing relationships, identity arrangements, inheritance rules and resource scopes differ."},
      {"kind":"p","text":"This is the fifth noun: the administrative container. Without it, a diagram can show every computer and still leave unanswered who is allowed to dismantle the building."},
    ],
  },
  {
    heading: "Storage: a name that retrieves a thing",
    blocks: [
      {"kind":"p","text":"The original photograph needs somewhere to live."},
      {"kind":"p","text":"Amazon S3, Google Cloud Storage and Azure Blob Storage all provide *object storage*. An object is a piece of data, associated with a name and metadata, that you can store and retrieve through a service interface."},
      {"kind":"p","text":"In S3 and Google Cloud Storage, objects live in buckets. In Azure Blob Storage, blobs live in containers within storage accounts."},
      {"kind":"p","text":"A name might look like `originals/summer/beach.jpg`. That resemblance to a familiar file path is helpful, but it can encourage the wrong expectations."},
      {"kind":"p","text":"Ordinary object storage is not automatically a disk attached to your computer. Operations such as in-place editing, directory renaming and file locking may work very differently or require different designs. Some products offer richer filesystem-like features; check the specific service rather than trusting the slash in the name."},
      {"kind":"p","text":"For photographs, the basic model is excellent. Store the original, retrieve it when needed, and write the thumbnail as another object. The computer that made the thumbnail can disappear without taking the original photograph with it."},
      {"kind":"p","text":"That separation is important. Storage has a lifetime of its own."},
      {"kind":"p","text":"It also has a location, retrieval behavior and a bill. The cheapest way to retain information may not be the cheapest way to read it frequently. A storage class intended for archives deserves a little investigation before being placed behind the gallery's Refresh button."},
    ],
  },
  {
    heading: "Compute: somewhere for instructions to happen",
    blocks: [
      {"kind":"p","text":"The photograph must now be resized."},
      {"kind":"p","text":"Amazon EC2, Google Compute Engine and Azure Virtual Machines let you provision virtual machines: software-defined computers with choices about processors, memory, attached storage, operating systems and networking."},
      {"kind":"p","text":"The provider takes care of much of the physical infrastructure. With an ordinary self-managed virtual machine, you still have responsibilities such as operating-system maintenance, application deployment and deciding what happens when the machine fails."},
      {"kind":"p","text":"A virtual machine is a useful reference point because it makes those responsibilities visible."},
      {"kind":"p","text":"You can also rent a more managed form of execution. Perhaps a container platform starts workers when photographs arrive. Perhaps an event triggers a function. The computer has not ceased to exist. The division of responsibility for managing it has changed."},
      {"kind":"p","text":"For the gallery, an especially useful question is whether a worker can be replaced without ceremony."},
      {"kind":"p","text":"If the only record of unfinished work lives in its memory, losing the worker may lose the job. If work is recorded durably elsewhere and processing can safely be repeated, replacement becomes much less dramatic."},
      {"kind":"p","text":"Cloud architecture often improves when you stop asking how to keep one particular computer alive forever."},
    ],
  },
  {
    heading: "Identity: who is asking?",
    blocks: [
      {"kind":"p","text":"The worker needs permission to read originals and write thumbnails. It has no fingers and would prefer not to enter a password every morning."},
      {"kind":"p","text":"Cloud providers therefore support identities for workloads as well as people."},
      {"kind":"p","text":"In AWS, a common arrangement is an IAM role associated with an EC2 instance through an instance profile. The application can obtain temporary credentials for the role."},
      {"kind":"p","text":"In Google Cloud, a virtual machine can run with an attached service account. In Azure, a virtual machine can use a managed identity. These mechanisms let applications obtain credentials without somebody copying a permanent secret into a configuration file."},
      {"kind":"p","text":"The identity is only part of the story. Policies and role assignments determine what it may do and where."},
      {"kind":"p","text":"Here the word *role* is a particularly entertaining translation hazard. An AWS IAM role is an identity that can be assumed. In Google Cloud IAM, a role is a collection of permissions granted to a principal. Azure role-based access control also uses role definitions to describe permitted actions, with assignments connecting them to identities at a scope."},
      {"kind":"p","text":"Translate the relationship, not the word."},
      {"kind":"p","text":"For the gallery, the worker might need to read a designated set of originals and write to a thumbnail destination. It probably does not need to remove every photograph, rewrite the company's identity policies or establish a subsidiary in another region."},
      {"kind":"p","text":"This is least privilege: grant the operations and scope required for the job, then check the effective result, including inherited permissions and other applicable policies."},
    ],
  },
  {
    heading: "Networking: can the request get there?",
    blocks: [
      {"kind":"p","text":"Having permission to read a photograph does not mean the worker can reach the storage service."},
      {"kind":"p","text":"AWS and Google Cloud both use the name Virtual Private Cloud, or VPC. Azure calls its corresponding network construct a Virtual Network, or VNet."},
      {"kind":"p","text":"These are configurable network environments. Subnets divide address space. Routes help determine where traffic goes. Firewall rules, security groups or related controls govern which traffic is permitted at particular points."},
      {"kind":"p","text":"Even familiar names hide geographical differences. An AWS VPC is regional and its subnets belong to individual Availability Zones. A Google Cloud VPC network is global, with regional subnets. An Azure VNet is regional, and its subnets are not tied to individual availability zones in the AWS manner."},
      {"kind":"p","text":"Object storage introduces a useful complication. Putting a worker inside a private network does not ordinarily mean the storage bucket is sitting inside one of its subnets. The worker accesses a managed service. Depending on the design, reaching it may involve public service endpoints, private connectivity mechanisms, DNS configuration and additional access policies."},
      {"kind":"p","text":"Two separate questions therefore belong in every investigation: could the request reach its destination, and would the destination accept it?"},
      {"kind":"p","text":"A locked door and a missing road produce remarkably similar customer complaints."},
    ],
  },
  {
    heading: "Translate a design, not a shopping list",
    blocks: [
      {"kind":"p","text":"Our gallery now has five nouns: an administrative boundary, object storage, compute, identity and networking."},
      {"kind":"p","text":"To move it between providers, write down what must remain true. Production is isolated from experiments. Originals survive worker replacement. Workers can repeat unfinished jobs safely. They have limited access to photographs. Requests travel through approved network paths."},
      {"kind":"p","text":"Then find the local mechanisms that make those statements true."},
      {"kind":"p","text":"The names above reflect a June 2024 technical baseline. For an actual deployment, consult each provider's current documentation on resource hierarchy, effective permissions, regional availability, private connectivity and pricing. In particular, verify data-transfer charges, retrieval conditions and service limits for the locations involved. The invoice has access to details the architecture diagram tends to omit."},
      {"kind":"p","text":"Knowing which product corresponds to EC2 is useful. Knowing which promises your application was relying on when it used EC2 is what makes the application movable."},
    ],
  },
];;
