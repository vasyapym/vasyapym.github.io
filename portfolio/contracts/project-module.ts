import type { ComponentType } from "react";
import type { ProjectPresentation } from "./project-presentation";

export type ProjectStatus = "available" | "in-progress";

export type ProjectLink = {
  readonly label: string;
  readonly href: string;
  readonly external?: boolean;
};

export interface ProjectModule {
  readonly id: string;
  readonly title: string;
  readonly tag?: string;
  readonly eyebrow: string;
  readonly description: string;
  readonly technologies: readonly string[];
  readonly status: ProjectStatus;
  readonly accent: string;
  readonly presentation: ProjectPresentation;
  readonly links?: readonly ProjectLink[];
  /** Standalone same-origin document, opened instead of the shell route. */
  readonly staticHref?: `/${string}/`;
  readonly loadPage: () => Promise<{ default: ComponentType }>;
}

export function projectHref(
  project: Pick<ProjectModule, "id" | "staticHref">,
  shellSuffix: "" | "/" = "",
): string {
  return project.staticHref ?? `/projects/${project.id}${shellSuffix}`;
}
