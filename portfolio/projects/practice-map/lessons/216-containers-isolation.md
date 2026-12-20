<!-- lesson-meta: {"practicePrompt":"Draw two web servers running from the same image on one Linux host. Give each a private port 80, a memory limit and a directory that survives replacement; label which mechanism provides each property and what the servers still share.","checkPrompt":"Explain why a process can have two different PIDs, why an image is not a kernel and why a container with a private filesystem can still endanger its host. Distinguish Docker and Podman from the OCI specifications."} -->
<!-- lesson-theory: {"problem":"Containers resemble small computers from the inside, which encourages people to assume they have all the isolation, persistence and resource guarantees of separate machines.","model":"A Linux container is a process or group of processes running with a deliberately constructed environment. Visibility, resource control, authority and persistent storage are separate design decisions. An image supplies filesystem contents and configuration rather than an independent running operating system.","mechanics":"Namespaces give processes different views of kernel-managed resources. Cgroups account for and control resource consumption. Image layers describe filesystem changes. Container engines assemble environments and invoke runtimes. Capabilities, user namespaces and syscall restrictions constrain authority. Volumes or suitable mounts keep selected data outside the disposable writable layer.","pitfalls":["Assuming every container has its own kernel","Confusing a private namespace with a resource limit","Treating root inside a container as either always harmless or always equivalent to host root","Keeping important data only in a disposable writable layer","Granting access to a management socket without considering its authority","Expecting an image to eliminate CPU and kernel compatibility requirements","Assuming an engine's defaults provide the desired security policy"],"whenNot":"This model describes ordinary Linux containers, not every sandbox, virtual machine or Windows isolation mode. Version-sensitive claims use a June 2024 baseline; check installed engine and host documentation for current security defaults."} -->

# How a container lies to a process: namespaces, cgroups, Docker and Podman

A program wakes up on a computer. It looks around and finds a handful of files, a network interface and almost no other programs running. It appears to be the first process the computer ever started. Meanwhile, on the actual computer, somebody is listening to music. Welcome to a container: an extraordinarily useful arrangement in which several things can be true depending on who's asking.

## Ask the operating system

Suppose you're writing a program and want to know what files exist on the computer. You don't examine the electrical state of the storage device. You ask the operating system to open a directory and tell you what's in it.

The same goes for finding your process ID, opening a network connection or requesting more memory. Somewhere beneath your programming language's friendly functions are requests to the operating system's kernel, the part responsible for managing the machine's resources.

This puts the kernel in an interesting position. If nearly everything a process knows about its surroundings comes through the kernel, the kernel can give different processes different surroundings.

Linux has a family of mechanisms called **namespaces** for doing precisely this.

A mount namespace gives processes their own view of where filesystems are attached. A network namespace can give them their own network interfaces, routing tables and port numbers. A PID namespace gives them their own view of process identifiers.

A process might be number 1 inside its PID namespace and number 24873 from the host's point of view. Nobody has forged an ID card. The numbers belong to different numbering systems.

This explains how two web servers on the same physical computer can both listen on port 80 without arguing, provided they have separate network namespaces. Getting traffic from outside the machine to the right server is a further arrangement, commonly involving port publishing.

Notice what we haven't done. We haven't started another operating system.

## A private kitchen, a shared electricity bill

Give a process an immaculate private view of the world and it can still spend the afternoon consuming all the available CPU time.

Isolation of *names* is different from control of *resources*.

Linux control groups, usually called **cgroups**, let the kernel account for and control resources used by groups of processes. Depending on the controller and configuration, you can limit memory consumption, restrict CPU time, assign relative shares of CPU capacity or limit the number of tasks a group can create.

Suppose a photo-processing service receives an unusually large photograph. A memory limit can help prevent its enthusiasm from taking down neighbouring services. It may also result in a process being killed when the group runs out of available memory.

The service hasn't acquired additional memory by being put in a container. It has acquired a more local way to have a bad day.

This distinction matters when reading a deployment configuration. A container with no meaningful resource limits doesn't automatically get a fair or safe slice of the computer. Nor does setting a memory limit guarantee that the application will gracefully handle reaching it.

Namespaces influence what a process can see. Cgroups influence what it can consume. Neither, by itself, answers everything it should be allowed to do.

## Where did the little filesystem come from?

Imagine a Python application that needs a particular interpreter, some libraries and a directory of templates. You could send a colleague an installation guide. Or you could give them a description of a filesystem in which those things are already installed.

That's much of the appeal of a **container image**.

An image commonly consists of filesystem changes stored in layers, together with configuration describing things such as environment variables and the command to start. A layer can add files, replace them or record that files from lower layers should disappear.

A container engine can assemble those layers into a filesystem view and typically provide a writable layer for a running container. Two containers created from the same image can therefore start with identical files and subsequently disagree about the contents of `/tmp`.

Delete and recreate the container, and changes confined to its writable layer are normally gone. This is why databases need a deliberate storage arrangement, such as a volume, rather than a vague hope that the container will live a long life.

An image containing Ubuntu files doesn't necessarily contain a running Ubuntu kernel. A Linux container ordinarily uses the kernel of the Linux system hosting it. Its files might supply different versions of the programs and libraries that talk to that kernel.

The distinction is subtle until you need a kernel feature your host doesn't have. Installing a nicer assortment of files won't conjure it into existence.

## Docker, Podman and the agreement underneath

Docker and Podman make these arrangements manageable. They build images, fetch them from registries and arrange for containers to run.

Their architectures differ. Docker Engine traditionally uses a long-running daemon that receives requests from clients. Podman can manage local containers without requiring a central, long-running management daemon. Both support rootless operation in suitable configurations.

Underneath the product names is a useful set of agreements maintained by the **Open Container Initiative**, or OCI.

The OCI image specification describes how image contents and configuration are represented. The runtime specification describes how a prepared container is configured and run. A distribution specification covers exchanging content with registries.

This division allows different tools to cooperate without agreeing on every feature of their user interfaces. An image built with one tool can often be run by another.

Often is doing honest work there. The image still needs a compatible operating-system environment and CPU architecture, or suitable emulation. And an application's dependence on a particular volume, network or host permission doesn't disappear when the image changes hands.

## Where the lie ends

A conventional virtual machine runs a guest kernel on virtualized hardware. An ordinary Linux container shares a host kernel. This is a major reason containers can start with relatively little overhead. It's also a reason their security boundaries deserve care.

A kernel vulnerability may matter to every container sharing that kernel. A container granted broad privileges, sensitive host directories or access to a powerful management socket may have a remarkably short journey back to the host.

Additional controls help. Linux capabilities divide up traditional superuser powers. Seccomp can restrict which system calls a process may make. User namespaces can map a privileged identity inside a container to an unprivileged identity outside it.

None of these is a substitute for checking the actual configuration. For a deployment in December 2026, verify the defaults in the installed Docker or Podman documentation and the host's security policy; the architectural distinctions here use a June 2024 baseline.

There's one final wrinkle for laptop users. Running Linux containers on macOS or Windows commonly involves a Linux virtual machine behind the scenes. The containers share *its* kernel. The presence of a VM underneath doesn't turn each container into a VM.

A useful way to review any container is to ask four separate questions. What does the process see? What can it consume? What is it permitted to do? And which parts of its world will survive its replacement?

The little box in the architecture diagram answers none of them. Fortunately, now you know where to look.
