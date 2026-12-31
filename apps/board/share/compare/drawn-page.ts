export type PageAddress = string;

export interface DrawnPage {
  readonly classes: readonly string[];
  // The numbers that the code map of its build gives to the functions that ran.
  readonly functions: readonly number[];
  // The content of a PNG file.
  readonly picture: Buffer;
}
