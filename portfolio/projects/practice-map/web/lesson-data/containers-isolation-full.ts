import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"A program wakes up on a computer. It looks around and finds a handful of files, a network interface and almost no other programs running. It appears to be the first process the computer ever started. Meanwhile, on the actual computer, somebody is listening to music. Welcome to a container: an extraordinarily useful arrangement in which several things can be true depending on who's asking."},
    ],
  },
  {
    heading: "Ask the operating system",
    blocks: [
      {"kind":"p","text":"Suppose you're writing a program and want to know what files exist on the computer. You don't examine the electrical state of the storage device. You ask the operating system to open a directory and tell you what's in it."},
      {"kind":"p","text":"The same goes for finding your process ID, opening a network connection or requesting more memory. Somewhere beneath your programming language's friendly functions are requests to the operating system's kernel, the part responsible for managing the machine's resources."},
      {"kind":"p","text":"This puts the kernel in an interesting position. If nearly everything a process knows about its surroundings comes through the kernel, the kernel can give different processes different surroundings."},
      {"kind":"p","text":"Linux has a family of mechanisms called **namespaces** for doing precisely this."},
      {"kind":"p","text":"A mount namespace gives processes their own view of where filesystems are attached. A network namespace can give them their own network interfaces, routing tables and port numbers. A PID namespace gives them their own view of process identifiers."},
      {"kind":"p","text":"A process might be number 1 inside its PID namespace and number 24873 from the host's point of view. Nobody has forged an ID card. The numbers belong to different numbering systems."},
      {"kind":"p","text":"This explains how two web servers on the same physical computer can both listen on port 80 without arguing, provided they have separate network namespaces. Getting traffic from outside the machine to the right server is a further arrangement, commonly involving port publishing."},
      {"kind":"p","text":"Notice what we haven't done. We haven't started another operating system."},
    ],
  },
  {
    heading: "A private kitchen, a shared electricity bill",
    blocks: [
      {"kind":"p","text":"Give a process an immaculate private view of the world and it can still spend the afternoon consuming all the available CPU time."},
      {"kind":"p","text":"Isolation of *names* is different from control of *resources*."},
      {"kind":"p","text":"Linux control groups, usually called **cgroups**, let the kernel account for and control resources used by groups of processes. Depending on the controller and configuration, you can limit memory consumption, restrict CPU time, assign relative shares of CPU capacity or limit the number of tasks a group can create."},
      {"kind":"p","text":"Suppose a photo-processing service receives an unusually large photograph. A memory limit can help prevent its enthusiasm from taking down neighbouring services. It may also result in a process being killed when the group runs out of available memory."},
      {"kind":"p","text":"The service hasn't acquired additional memory by being put in a container. It has acquired a more local way to have a bad day."},
      {"kind":"p","text":"This distinction matters when reading a deployment configuration. A container with no meaningful resource limits doesn't automatically get a fair or safe slice of the computer. Nor does setting a memory limit guarantee that the application will gracefully handle reaching it."},
      {"kind":"p","text":"Namespaces influence what a process can see. Cgroups influence what it can consume. Neither, by itself, answers everything it should be allowed to do."},
    ],
  },
  {
    heading: "Where did the little filesystem come from?",
    blocks: [
      {"kind":"p","text":"Imagine a Python application that needs a particular interpreter, some libraries and a directory of templates. You could send a colleague an installation guide. Or you could give them a description of a filesystem in which those things are already installed."},
      {"kind":"p","text":"That's much of the appeal of a **container image**."},
      {"kind":"p","text":"An image commonly consists of filesystem changes stored in layers, together with configuration describing things such as environment variables and the command to start. A layer can add files, replace them or record that files from lower layers should disappear."},
      {"kind":"p","text":"A container engine can assemble those layers into a filesystem view and typically provide a writable layer for a running container. Two containers created from the same image can therefore start with identical files and subsequently disagree about the contents of `/tmp`."},
      {"kind":"p","text":"Delete and recreate the container, and changes confined to its writable layer are normally gone. This is why databases need a deliberate storage arrangement, such as a volume, rather than a vague hope that the container will live a long life."},
      {"kind":"p","text":"An image containing Ubuntu files doesn't necessarily contain a running Ubuntu kernel. A Linux container ordinarily uses the kernel of the Linux system hosting it. Its files might supply different versions of the programs and libraries that talk to that kernel."},
      {"kind":"p","text":"The distinction is subtle until you need a kernel feature your host doesn't have. Installing a nicer assortment of files won't conjure it into existence."},
    ],
  },
  {
    heading: "Docker, Podman and the agreement underneath",
    blocks: [
      {"kind":"p","text":"Docker and Podman make these arrangements manageable. They build images, fetch them from registries and arrange for containers to run."},
      {"kind":"p","text":"Their architectures differ. Docker Engine traditionally uses a long-running daemon that receives requests from clients. Podman can manage local containers without requiring a central, long-running management daemon. Both support rootless operation in suitable configurations."},
      {"kind":"p","text":"Underneath the product names is a useful set of agreements maintained by the **Open Container Initiative**, or OCI."},
      {"kind":"p","text":"The OCI image specification describes how image contents and configuration are represented. The runtime specification describes how a prepared container is configured and run. A distribution specification covers exchanging content with registries."},
      {"kind":"p","text":"This division allows different tools to cooperate without agreeing on every feature of their user interfaces. An image built with one tool can often be run by another."},
      {"kind":"p","text":"Often is doing honest work there. The image still needs a compatible operating-system environment and CPU architecture, or suitable emulation. And an application's dependence on a particular volume, network or host permission doesn't disappear when the image changes hands."},
    ],
  },
  {
    heading: "Where the lie ends",
    blocks: [
      {"kind":"p","text":"A conventional virtual machine runs a guest kernel on virtualized hardware. An ordinary Linux container shares a host kernel. This is a major reason containers can start with relatively little overhead. It's also a reason their security boundaries deserve care."},
      {"kind":"p","text":"A kernel vulnerability may matter to every container sharing that kernel. A container granted broad privileges, sensitive host directories or access to a powerful management socket may have a remarkably short journey back to the host."},
      {"kind":"p","text":"Additional controls help. Linux capabilities divide up traditional superuser powers. Seccomp can restrict which system calls a process may make. User namespaces can map a privileged identity inside a container to an unprivileged identity outside it."},
      {"kind":"p","text":"None of these is a substitute for checking the actual configuration. For a deployment in December 2026, verify the defaults in the installed Docker or Podman documentation and the host's security policy; the architectural distinctions here use a June 2024 baseline."},
      {"kind":"p","text":"There's one final wrinkle for laptop users. Running Linux containers on macOS or Windows commonly involves a Linux virtual machine behind the scenes. The containers share *its* kernel. The presence of a VM underneath doesn't turn each container into a VM."},
      {"kind":"p","text":"A useful way to review any container is to ask four separate questions. What does the process see? What can it consume? What is it permitted to do? And which parts of its world will survive its replacement?"},
      {"kind":"p","text":"The little box in the architecture diagram answers none of them. Fortunately, now you know where to look."},
    ],
  },
];;
