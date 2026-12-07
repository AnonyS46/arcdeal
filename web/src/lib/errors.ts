import { BaseError, ContractFunctionExecutionError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";

const FRIENDLY_EN: Record<string, string> = {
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
  NameRequired: "Your profile needs a name.",
  InvalidRating: "Pick from 1 to 5 stars.",
  DealNotCompleted: "You can leave a review once every milestone of the deal is settled.",
  AlreadyReviewed: "You already reviewed this deal. Reviews can't be changed.",
  ERC20InsufficientBalance: "Your token balance is too low.",
  ERC20InsufficientAllowance: "The escrow is not approved to spend enough tokens.",
  SafeERC20FailedOperation: "The token refused this transfer, so nothing was changed.",
};

const FRIENDLY_VI: Record<string, string> = {
  InvalidAddress: "Có một địa chỉ ví không hợp lệ (freelancer không được là chính bạn hoặc địa chỉ 0).",
  InvalidAmount: "Số tiền phải lớn hơn 0.",
  InvalidMilestones: "Thêm từ 1 đến 20 mốc, mốc nào cũng cần mô tả và số tiền.",
  InvalidReviewPeriod: "Thời gian duyệt phải từ 5 phút đến 30 ngày.",
  InvalidDeliveryPeriod: "Thời gian giao việc phải từ 5 phút đến 365 ngày.",
  TextTooLong: "Có một đoạn chữ quá dài. Mỗi tiêu đề, mô tả, đường link hay ghi chú chứa tối đa 4.000 ký tự, và chữ có dấu tính là hai hoặc ba ký tự.",
  ArbiterNotAllowed: "Trọng tài này chưa được ArcDeal chấp thuận. Hãy dùng trọng tài của nền tảng.",
  EnforcedPause: "ArcDeal đang tạm dừng tạo deal mới và thuê người. Tiền đã khoá vẫn được trả hoặc hoàn như bình thường.",
  InvalidFee: "Mức phí nằm ngoài giới hạn cho phép.",
  TokenNotAllowed: "Hợp đồng ký quỹ không nhận loại token này.",
  DealNotFound: "Deal này không tồn tại.",
  NotClient: "Chỉ khách hàng mới làm được việc này.",
  NotFreelancer: "Chỉ freelancer mới làm được việc này.",
  NotArbiter: "Chỉ trọng tài mới làm được việc này.",
  NotParty: "Chỉ khách hàng hoặc freelancer mới làm được việc này.",
  WrongDealStatus: "Deal đang ở trạng thái không cho phép thao tác này.",
  WrongMilestoneStatus: "Mốc này đang ở trạng thái không cho phép thao tác này.",
  ReviewPeriodNotOver: "Thời gian duyệt của khách hàng chưa kết thúc.",
  ReviewPeriodOver: "Thời gian duyệt mốc này đã hết, nên khách hàng không thể trả lại hay mở tranh chấp nữa.",
  TooManyRevisions: "Mốc này đã bị yêu cầu sửa 3 lần. Hãy duyệt hoặc mở tranh chấp.",
  DeadlineNotReached: "Chưa tới hạn giao của mốc này.",
  DisputePeriodNotOver: "Trọng tài vẫn còn thời gian quyết định. Sau 14 ngày kể từ khi mở tranh chấp mới có thể chia đôi.",
  NothingToWithdraw: "Ví này không có khoản tiền giữ hộ nào để rút.",
  NotOpenJob: "Job này không nhận đề xuất nữa.",
  AlreadyProposed: "Bạn đã gửi đề xuất cho job này rồi.",
  InvalidProposal: "Viết đề xuất dài từ 1 đến 4.000 ký tự. Khách hàng và trọng tài không được ứng tuyển.",
  TooManyProposals: "Job này đã đủ 100 đề xuất.",
  NameRequired: "Hồ sơ cần có tên.",
  InvalidRating: "Chọn từ 1 đến 5 sao.",
  DealNotCompleted: "Bạn đánh giá được khi mọi mốc của deal đã chốt xong.",
  AlreadyReviewed: "Bạn đã đánh giá deal này rồi. Đánh giá không sửa được.",
  ERC20InsufficientBalance: "Số dư token của bạn không đủ.",
  ERC20InsufficientAllowance: "Hợp đồng ký quỹ chưa được cho phép dùng đủ số token.",
  SafeERC20FailedOperation: "Token từ chối giao dịch chuyển này, nên không có gì thay đổi.",
};

// withdraw() refuses on its own only when nothing is held. Every other refusal comes from the
// token, which still will not deliver money to this wallet (a block or a pause by its issuer).
const TOKEN_STILL_REFUSES_EN =
  "The token still refuses to deliver money to this wallet, so nothing was withdrawn. The payment stays held in your name. Only the token's issuer can lift a block on a wallet. Try again once that has happened.";
const TOKEN_STILL_REFUSES_VI =
  "Token vẫn từ chối chuyển tiền tới ví này, nên chưa rút được gì. Khoản tiền vẫn được giữ đứng tên bạn. Chỉ bên phát hành token mới gỡ chặn ví được. Hãy thử lại khi việc đó xong.";

/** True when the contract (or a token it called) refused the call, as opposed to a wallet or network problem. */
export function isRefusal(err: unknown): boolean {
  return err instanceof BaseError && !!err.walk((e) => e instanceof ContractFunctionRevertedError);
}

export function friendlyError(err: unknown, lang: "en" | "vi" = "en"): string {
  const vi = lang === "vi";
  const FRIENDLY = vi ? FRIENDLY_VI : FRIENDLY_EN;
  if (err instanceof BaseError) {
    if (err.walk((e) => e instanceof UserRejectedRequestError)) return vi ? "Bạn đã từ chối yêu cầu trong ví." : "You rejected the request in your wallet.";
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      const call = err.walk((e) => e instanceof ContractFunctionExecutionError);
      if (call instanceof ContractFunctionExecutionError && call.functionName === "withdraw" && name !== "NothingToWithdraw") {
        return vi ? TOKEN_STILL_REFUSES_VI : TOKEN_STILL_REFUSES_EN;
      }
      if (name && FRIENDLY[name]) return FRIENDLY[name];
      // A plain revert("...") from a token or another contract: its own words are the best we have.
      const reverted = vi ? "Giao dịch bị từ chối" : "Transaction reverted";
      if (revert.reason && revert.reason !== "execution reverted") return `${reverted}: ${revert.reason}`;
      if (name) return `${reverted}: ${name}`;
      // An error that is not in ArcDeal's ABI, usually a token's own.
      const sig = revert.signature ? ` (${revert.signature})` : "";
      return vi
        ? `Một hợp đồng đã từ chối giao dịch này với lỗi ArcDeal không nhận ra${sig}. Không có gì thay đổi.`
        : `A contract refused this transaction with an error ArcDeal does not recognise${sig}. Nothing was changed.`;
    }
    return err.shortMessage;
  }
  return err instanceof Error ? err.message : String(err);
}
