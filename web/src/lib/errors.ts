import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";

const FRIENDLY: Record<string, string> = {
  InvalidAddress: "One of the addresses is invalid (the freelancer can't be you or the zero address).",
  InvalidAmount: "Amounts must be greater than zero.",
  InvalidMilestones: "Add between 1 and 20 milestones, each with a description and amount.",
  InvalidReviewPeriod: "Review period must be between 5 minutes and 30 days.",
  InvalidFee: "Fee is out of range.",
  TokenNotAllowed: "This token is not accepted by the escrow.",
  DealNotFound: "That deal does not exist.",
  NotClient: "Only the client can do this.",
  NotFreelancer: "Only the freelancer can do this.",
  NotArbiter: "Only the arbiter can do this.",
  NotParty: "Only the client or freelancer can do this.",
  WrongDealStatus: "The deal is not in the right state for this action.",
  WrongMilestoneStatus: "The milestone is not in the right state for this action.",
  ReviewPeriodNotOver: "The client's review period has not ended yet.",
  NotOpenJob: "This job is no longer taking proposals.",
  AlreadyProposed: "You already sent a proposal for this job.",
  InvalidProposal: "Write a proposal between 1 and 4,000 characters. The client and arbiter cannot apply.",
  TooManyProposals: "This job has reached the 100-proposal limit.",
  ERC20InsufficientBalance: "Your token balance is too low.",
  ERC20InsufficientAllowance: "The escrow is not approved to spend enough tokens.",
};

export function friendlyError(err: unknown): string {
  if (err instanceof BaseError) {
    if (err.walk((e) => e instanceof UserRejectedRequestError)) return "You rejected the request in your wallet.";
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name && FRIENDLY[name]) return FRIENDLY[name];
      if (name) return `Transaction reverted: ${name}`;
    }
    return err.shortMessage;
  }
  return err instanceof Error ? err.message : String(err);
}
