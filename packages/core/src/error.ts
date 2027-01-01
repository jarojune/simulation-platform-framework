export class ContractError extends Error {
  constructor(
    readonly code: string,
    readonly pointer: string,
  ) {
    super(code + " at " + (pointer || "<root>"));
  }
}
