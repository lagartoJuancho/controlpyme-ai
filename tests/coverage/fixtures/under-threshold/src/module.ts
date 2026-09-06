export function uncoveredBranch(flag: boolean): string {
  if (flag) {
    return "taken";
  }
  return "not-taken";
}

export function unusedHelper(value: number): number {
  if (value > 10) {
    return value * 2;
  }
  if (value < 0) {
    return 0;
  }
  return value + 1;
}

export function anotherUnused(name: string): string {
  switch (name) {
    case "a":
      return "alpha";
    case "b":
      return "beta";
    default:
      return "other";
  }
}
