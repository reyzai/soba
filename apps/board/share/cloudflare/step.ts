// One object that the account still needs, or that differs.
export interface Step {
  // What the step makes or changes, for the plan.
  readonly change: string;
  // Looks at the account again first. So a second run of it, after a lost answer, makes nothing twice.
  readonly run: () => Promise<void>;
}
