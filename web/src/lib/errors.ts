import { BaseError, ContractFunctionExecutionError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";

const FRIENDLY: Record<string, string> = {
  InvalidAddress: "One of the addresses is invalid (the freelancer can't be you or the zero address).",
  InvalidAmount: "Amounts must be greater than zero.",
  InvalidMilestones: "Add between 1 and 20 milestones, each with a description and amount.",
  InvalidReviewPeriod: "Review period must be between 5 minutes and 30 days.",
  InvalidDeliveryPeriod: "Delivery time must be between 5 minutes and 365 days.",
  TextTooLong: "One of the texts is too long. Each title, description, link or note can hold 4,000 characters, and accented letters count as two or three.",
  ArbiterNotAllowed: "That arbiter is not approved by ArcDeal. Use the platform's arbiter instead.",
  EnforcedPause: "ArcDeal has paused new deals and hires for now. Money already locked can still be paid out or returned.",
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
  ReviewPeriodOver: "The review period for this milestone has ended, so the client can no longer send it back or dispute it.",
  TooManyRevisions: "This milestone has already been sent back 3 times. Approve it or open a dispute.",
  DeadlineNotReached: "The delivery deadline for this milestone has not passed yet.",
  DisputePeriodNotOver: "The arbiter still has time to decide. The milestone can be split evenly 14 days after the dispute was opened.",
  NothingToWithdraw: "There is no held payment for this wallet to withdraw.",
  NotOpenJob: "This job is no longer taking proposals.",
  AlreadyProposed: "You already sent a proposal for this job.",
  InvalidProposal: "Write a proposal between 1 and 4,000 characters. The client and arbiter cannot apply.",
  TooManyProposals: "This job has reached the 100-proposal limit.",
  ERC20InsufficientBalance: "Your token balance is too low.",
  ERC20InsufficientAllowance: "The escrow is not approved to spend enough tokens.",
  SafeERC20FailedOperation: "The token refused this transfer, so nothing was changed.",
};

// withdraw() refuses on its own only when nothing is held. Every other refusal comes from the
// token, which still will not deliver money to this wallet (a block or a pause by its issuer).
const TOKEN_STILL_REFUSES =
  "The token still refuses to deliver money to this wallet, so nothing was withdrawn. The payment stays held in your name. Only the token's issuer can lift a block on a wallet. Try again once that has happened.";

/** True when the contract (or a token it called) refused the call, as opposed to a wallet or network problem. */
export function isRefusal(err: unknown): boolean {
  return err instanceof BaseError && !!err.walk((e) => e instanceof ContractFunctionRevertedError);
}

export function friendlyError(err: unknown): string {
  if (err instanceof BaseError) {
    if (err.walk((e) => e instanceof UserRejectedRequestError)) return "You rejected the request in your wallet.";
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      const call = err.walk((e) => e instanceof ContractFunctionExecutionError);
      if (call instanceof ContractFunctionExecutionError && call.functionName === "withdraw" && name !== "NothingToWithdraw") {
        return TOKEN_STILL_REFUSES;
      }
      if (name && FRIENDLY[name]) return FRIENDLY[name];
      // A plain revert("...") from a token or another contract: its own words are the best we have.
      if (revert.reason && revert.reason !== "execution reverted") return `Transaction reverted: ${revert.reason}`;
      if (name) return `Transaction reverted: ${name}`;
      // An error that is not in ArcDeal's ABI, usually a token's own.
      return `A contract refused this transaction with an error ArcDeal does not recognise${revert.signature ? ` (${revert.signature})` : ""}. Nothing was changed.`;
    }
    return err.shortMessage;
  }
  return err instanceof Error ? err.message : String(err);
}
