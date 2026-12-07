// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title ArcEscrow — milestone-based stablecoin escrow for Arc
/// @notice A client locks USDC/EURC for a list of milestones. The freelancer
///         accepts, submits work per milestone, and gets paid when the client
///         approves, when the review window lapses, or when the arbiter rules.
///         Work that is not delivered by the deal's deadline can be taken back
///         by the client. A dispute the arbiter leaves unanswered is split evenly,
///         so no path leaves the money locked.
///         A payout the token refuses to deliver (a blocked account, for example) is
///         set aside for that account to withdraw, so one party's wallet can never
///         hold up the other party's money.
///         A deal created without a freelancer is an open job: freelancers send
///         proposals (cover letters), and the client hires one of them.
///         The owner can pause the contract in an emergency. A pause stops new deals
///         and new starts only: work in progress can still be delivered, paid,
///         refunded, disputed and settled, and deals not yet started can be cancelled.
/// @dev Uses the ERC-20 interface of stablecoins (6 decimals on Arc). Native
///      value is never accepted, which sidesteps Arc's native-transfer rules.
contract ArcEscrow is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ─────────────────────────────── Types ────────────────────────────────

    enum DealStatus {
        Open, // funded; waiting for the named freelancer to accept, or (open job) for the client to hire
        Active, // accepted, work in progress
        Completed, // every milestone is settled
        Cancelled // refunded before acceptance
    }

    enum MilestoneStatus {
        Pending, // not yet delivered
        Submitted, // delivered, waiting for review
        Released, // paid to the freelancer
        Disputed, // waiting for the arbiter
        Resolved, // split by the arbiter
        Refunded // returned to the client
    }

    struct Deal {
        address client;
        address freelancer;
        address arbiter;
        address token;
        uint64 createdAt;
        uint64 startedAt; // when the freelancer accepted or was hired; 0 until then
        uint64 reviewPeriod;
        uint64 deliveryPeriod; // time to deliver every milestone, counted from startedAt
        uint16 feeBps;
        DealStatus status;
        uint256 totalAmount;
        uint256 releasedAmount;
        uint256 refundedAmount;
        string title;
        string description;
        uint8 category; // index into the app's category list, below CATEGORY_COUNT
        uint8 level; // experience wanted: 0 entry, 1 intermediate, 2 expert
        string skills; // comma-separated, as typed by the client
    }

    /// @notice How a deal is listed: what kind of work, for whom, and the skills it needs.
    ///         Only used for finding work; it changes nothing about the money.
    struct Listing {
        uint8 category;
        uint8 level;
        string skills;
    }

    struct Proposal {
        address freelancer;
        uint64 createdAt;
        bool withdrawn;
        string letter;
    }

    struct Milestone {
        uint256 amount;
        uint64 submittedAt;
        uint64 dueAt; // 0 = the deal's deadline; set when a change request pushes it later
        uint64 disputedAt; // when the open dispute, if any, was raised
        uint8 revisions; // change requests the client has used on this milestone
        MilestoneStatus status;
        string description;
        string deliverable;
    }

    // ────────────────────────────── Constants ─────────────────────────────

    uint16 public constant MAX_FEE_BPS = 1_000; // 10%
    uint16 public constant BPS = 10_000;
    uint256 public constant MAX_MILESTONES = 20;
    uint64 public constant MIN_REVIEW_PERIOD = 5 minutes;
    uint64 public constant MAX_REVIEW_PERIOD = 30 days;
    uint64 public constant MIN_DELIVERY_PERIOD = 5 minutes;
    uint64 public constant MAX_DELIVERY_PERIOD = 365 days;
    uint8 public constant MAX_REVISIONS = 3; // change requests per milestone
    uint64 public constant DISPUTE_PERIOD = 14 days; // time the arbiter has to rule
    uint16 public constant EXPIRED_DISPUTE_BPS = 5_000; // freelancer's share when it runs out
    /// @notice Longest any one text kept or logged with a deal may be: title, description,
    ///         milestone, link to the work, note, dispute reason, proposal letter.
    uint256 public constant MAX_TEXT_BYTES = 4_000;
    uint256 public constant MAX_PROPOSALS = 100;
    uint8 public constant CATEGORY_COUNT = 12;
    uint8 public constant LEVEL_COUNT = 3;
    uint256 public constant MAX_SKILLS_BYTES = 300;

    // ─────────────────────────────── Storage ──────────────────────────────

    uint16 public feeBps;
    address public feeRecipient;
    address public defaultArbiter;
    mapping(address => bool) public allowedTokens;
    /// @notice Arbiters a deal may name instead of the default one. The client cannot
    ///         bring their own: an arbiter the client controls could take the money.
    mapping(address => bool) public allowedArbiters;

    uint256 public dealCount;
    mapping(uint256 => Deal) private _deals;
    mapping(uint256 => Milestone[]) private _milestones;
    mapping(address => uint256[]) private _clientDeals;
    mapping(address => uint256[]) private _freelancerDeals;
    mapping(address => uint256[]) private _arbiterDeals;
    uint256[] private _jobs; // deals created without a freelancer
    mapping(uint256 => Proposal[]) private _proposals;
    mapping(uint256 => mapping(address => bool)) public hasProposed;
    mapping(address => uint256[]) private _proposalDeals; // jobs a freelancer applied to

    /// @notice Payouts the token refused to deliver, waiting for their owner: token => account => amount.
    mapping(address => mapping(address => uint256)) public owed;

    // ─────────────────────────────── Events ───────────────────────────────

    event DealCreated(
        uint256 indexed dealId,
        address indexed client,
        address indexed freelancer,
        address token,
        uint256 totalAmount,
        uint256 milestoneCount
    );
    event DealAccepted(uint256 indexed dealId);
    event ProposalSubmitted(uint256 indexed dealId, uint256 indexed index, address indexed freelancer);
    event ProposalWithdrawn(uint256 indexed dealId, uint256 indexed index);
    event FreelancerHired(uint256 indexed dealId, uint256 indexed index, address indexed freelancer);
    event DealCancelled(uint256 indexed dealId, address indexed by, uint256 refunded);
    event DealCompleted(uint256 indexed dealId);
    event MilestoneSubmitted(uint256 indexed dealId, uint256 indexed index, string deliverable);
    event RevisionRequested(uint256 indexed dealId, uint256 indexed index, string note);
    event MilestoneReleased(uint256 indexed dealId, uint256 indexed index, uint256 toFreelancer, uint256 fee, bool auto_);
    event MilestoneRefunded(uint256 indexed dealId, uint256 indexed index, uint256 amount);
    event MilestoneReclaimed(uint256 indexed dealId, uint256 indexed index, uint256 amount);
    event DisputeOpened(uint256 indexed dealId, uint256 indexed index, address indexed by, string reason);
    event DisputeResolved(
        uint256 indexed dealId, uint256 indexed index, uint16 freelancerBps, uint256 toFreelancer, uint256 toClient
    );
    event DisputeExpired(uint256 indexed dealId, uint256 indexed index, address indexed by);
    event PaymentHeld(uint256 indexed dealId, address indexed token, address indexed to, uint256 amount);
    event PaymentWithdrawn(address indexed token, address indexed to, uint256 amount);
    event FeeUpdated(uint16 feeBps);
    event FeeRecipientUpdated(address feeRecipient);
    event DefaultArbiterUpdated(address arbiter);
    event ArbiterAllowed(address arbiter, bool allowed);
    event TokenAllowed(address token, bool allowed);

    // ─────────────────────────────── Errors ───────────────────────────────

    error InvalidAddress();
    error InvalidAmount();
    error InvalidMilestones();
    error InvalidReviewPeriod();
    error InvalidDeliveryPeriod();
    error TextTooLong();
    error InvalidFee();
    error TokenNotAllowed();
    error ArbiterNotAllowed();
    error DealNotFound();
    error NotClient();
    error NotFreelancer();
    error NotArbiter();
    error NotParty();
    error WrongDealStatus();
    error WrongMilestoneStatus();
    error ReviewPeriodNotOver();
    error ReviewPeriodOver();
    error TooManyRevisions();
    error DeadlineNotReached();
    error DisputePeriodNotOver();
    error NothingToWithdraw();
    error RenounceDisabled();
    error NotOpenJob();
    error AlreadyProposed();
    error InvalidProposal();
    error TooManyProposals();
    error InvalidListing();

    // ───────────────────────────── Constructor ────────────────────────────

    constructor(address owner_, address feeRecipient_, address defaultArbiter_, uint16 feeBps_, address[] memory tokens)
        Ownable(owner_)
    {
        if (feeRecipient_ == address(0) || defaultArbiter_ == address(0)) revert InvalidAddress();
        if (feeBps_ > MAX_FEE_BPS) revert InvalidFee();
        feeRecipient = feeRecipient_;
        defaultArbiter = defaultArbiter_;
        feeBps = feeBps_;
        for (uint256 i; i < tokens.length; ++i) {
            if (tokens[i] == address(0)) revert InvalidAddress();
            allowedTokens[tokens[i]] = true;
            emit TokenAllowed(tokens[i], true);
        }
    }

    // ───────────────────────────── Modifiers ──────────────────────────────

    modifier exists(uint256 dealId) {
        if (dealId == 0 || dealId > dealCount) revert DealNotFound();
        _;
    }

    // ─────────────────────────── Deal lifecycle ───────────────────────────

    /// @notice Create and fund a deal. Caller must approve `sum(amounts)` first.
    /// @param freelancer Pass address(0) to post an open job that freelancers apply to.
    /// @param arbiter Pass address(0) to use the platform's default arbiter. Any other
    ///        address must be an arbiter the platform has approved.
    /// @param reviewPeriod Time the client has to respond to each submitted milestone.
    /// @param deliveryPeriod Time the freelancer has to deliver, counted from acceptance or hiring.
    /// @param listing Category, experience level and skills, for the job board and search.
    function createDeal(
        address freelancer,
        address token,
        address arbiter,
        uint64 reviewPeriod,
        uint64 deliveryPeriod,
        string calldata title,
        string calldata description,
        string[] calldata milestoneDescriptions,
        uint256[] calldata amounts,
        Listing calldata listing
    ) external nonReentrant whenNotPaused returns (uint256 dealId) {
        if (freelancer == msg.sender) revert InvalidAddress();
        if (!allowedTokens[token]) revert TokenNotAllowed();
        if (reviewPeriod < MIN_REVIEW_PERIOD || reviewPeriod > MAX_REVIEW_PERIOD) revert InvalidReviewPeriod();
        if (deliveryPeriod < MIN_DELIVERY_PERIOD || deliveryPeriod > MAX_DELIVERY_PERIOD) {
            revert InvalidDeliveryPeriod();
        }
        _checkText(title);
        _checkText(description);
        if (
            listing.category >= CATEGORY_COUNT || listing.level >= LEVEL_COUNT
                || bytes(listing.skills).length > MAX_SKILLS_BYTES
        ) revert InvalidListing();

        address arb = arbiter == address(0) ? defaultArbiter : arbiter;
        if (arb != defaultArbiter && !allowedArbiters[arb]) revert ArbiterNotAllowed();
        if (arb == msg.sender || (freelancer != address(0) && arb == freelancer)) revert InvalidAddress();

        dealId = ++dealCount;
        uint256 total = _addMilestones(dealId, milestoneDescriptions, amounts);

        // Everything not set here starts at zero: status Open, nothing paid or refunded,
        // and no start time until the freelancer accepts or is hired.
        Deal storage d = _deals[dealId];
        d.client = msg.sender;
        d.freelancer = freelancer;
        d.arbiter = arb;
        d.token = token;
        d.createdAt = uint64(block.timestamp);
        d.reviewPeriod = reviewPeriod;
        d.deliveryPeriod = deliveryPeriod;
        d.feeBps = feeBps;
        d.totalAmount = total;
        d.title = title;
        d.description = description;
        d.category = listing.category;
        d.level = listing.level;
        d.skills = listing.skills;

        _clientDeals[msg.sender].push(dealId);
        if (freelancer == address(0)) _jobs.push(dealId);
        else _freelancerDeals[freelancer].push(dealId);
        _arbiterDeals[arb].push(dealId);

        IERC20(token).safeTransferFrom(msg.sender, address(this), total);
        emit DealCreated(dealId, msg.sender, freelancer, token, total, amounts.length);
    }

    /// @notice Freelancer accepts the terms; the client can no longer cancel and
    ///         the delivery clock starts.
    function acceptDeal(uint256 dealId) external whenNotPaused exists(dealId) {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.freelancer) revert NotFreelancer();
        if (d.status != DealStatus.Open) revert WrongDealStatus();
        d.status = DealStatus.Active;
        d.startedAt = uint64(block.timestamp);
        emit DealAccepted(dealId);
    }

    /// @notice Before acceptance, the client may cancel or the freelancer may decline.
    ///         Every milestone is refunded to the client.
    function cancelDeal(uint256 dealId) external nonReentrant exists(dealId) {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.client && msg.sender != d.freelancer) revert NotParty();
        if (d.status != DealStatus.Open) revert WrongDealStatus();
        d.status = DealStatus.Cancelled;

        Milestone[] storage ms = _milestones[dealId];
        for (uint256 i; i < ms.length; ++i) {
            ms[i].status = MilestoneStatus.Refunded;
        }
        uint256 amount = d.totalAmount;
        d.refundedAmount = amount;
        _pay(dealId, d.token, d.client, amount);
        emit DealCancelled(dealId, msg.sender, amount);
    }

    // ──────────────────────────── Open jobs ───────────────────────────────

    /// @notice Apply to an open job with a cover letter. One proposal per freelancer per job.
    function submitProposal(uint256 dealId, string calldata letter) external whenNotPaused exists(dealId) {
        Deal storage d = _deals[dealId];
        if (d.freelancer != address(0) || d.status != DealStatus.Open) revert NotOpenJob();
        if (msg.sender == d.client || msg.sender == d.arbiter) revert InvalidAddress();
        if (hasProposed[dealId][msg.sender]) revert AlreadyProposed();
        uint256 len = bytes(letter).length;
        if (len == 0 || len > MAX_TEXT_BYTES) revert InvalidProposal();
        Proposal[] storage ps = _proposals[dealId];
        if (ps.length >= MAX_PROPOSALS) revert TooManyProposals();

        hasProposed[dealId][msg.sender] = true;
        _proposalDeals[msg.sender].push(dealId);
        ps.push(Proposal({freelancer: msg.sender, createdAt: uint64(block.timestamp), withdrawn: false, letter: letter}));
        emit ProposalSubmitted(dealId, ps.length - 1, msg.sender);
    }

    /// @notice The freelancer takes back their proposal while the job is still open.
    function withdrawProposal(uint256 dealId, uint256 index) external exists(dealId) {
        Deal storage d = _deals[dealId];
        if (d.freelancer != address(0) || d.status != DealStatus.Open) revert NotOpenJob();
        Proposal storage p = _proposal(dealId, index);
        if (msg.sender != p.freelancer) revert NotFreelancer();
        if (p.withdrawn) revert InvalidProposal();
        p.withdrawn = true;
        emit ProposalWithdrawn(dealId, index);
    }

    /// @notice The client hires the author of a proposal. Work starts at once:
    ///         by applying, the freelancer already agreed to the posted terms.
    function hireFreelancer(uint256 dealId, uint256 index) external whenNotPaused exists(dealId) {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.client) revert NotClient();
        if (d.freelancer != address(0) || d.status != DealStatus.Open) revert NotOpenJob();
        Proposal storage p = _proposal(dealId, index);
        if (p.withdrawn) revert InvalidProposal();
        d.freelancer = p.freelancer;
        d.status = DealStatus.Active;
        d.startedAt = uint64(block.timestamp);
        _freelancerDeals[p.freelancer].push(dealId);
        emit FreelancerHired(dealId, index, p.freelancer);
        emit DealAccepted(dealId);
    }

    // ───────────────────────── Milestone actions ──────────────────────────

    function submitMilestone(uint256 dealId, uint256 index, string calldata deliverable)
        external
        exists(dealId)
    {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.freelancer) revert NotFreelancer();
        if (d.status != DealStatus.Active) revert WrongDealStatus();
        Milestone storage m = _milestone(dealId, index);
        if (m.status != MilestoneStatus.Pending) revert WrongMilestoneStatus();
        _checkText(deliverable);
        m.status = MilestoneStatus.Submitted;
        m.submittedAt = uint64(block.timestamp);
        m.deliverable = deliverable;
        emit MilestoneSubmitted(dealId, index, deliverable);
    }

    /// @notice Client sends a submitted milestone back for more work. Only while the
    ///         review window is open, and at most MAX_REVISIONS times per milestone;
    ///         after that the client either pays or opens a dispute.
    function requestRevision(uint256 dealId, uint256 index, string calldata note) external exists(dealId) {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.client) revert NotClient();
        if (d.status != DealStatus.Active) revert WrongDealStatus();
        Milestone storage m = _milestone(dealId, index);
        if (m.status != MilestoneStatus.Submitted) revert WrongMilestoneStatus();
        if (_reviewOver(d, m)) revert ReviewPeriodOver();
        if (m.revisions >= MAX_REVISIONS) revert TooManyRevisions();
        _checkText(note);
        m.revisions += 1;
        m.status = MilestoneStatus.Pending;
        m.submittedAt = 0;
        // The freelancer gets at least one more review period to redo the work, so a
        // change request made near the deadline cannot be followed at once by a reclaim.
        uint256 redoBy = block.timestamp + d.reviewPeriod;
        if (redoBy > _dueAt(d, m)) m.dueAt = uint64(redoBy);
        emit RevisionRequested(dealId, index, note);
    }

    /// @notice Client approves and pays a milestone in full. Allowed before submission,
    ///         and during a dispute, where it ends the dispute in the freelancer's favour.
    function approveMilestone(uint256 dealId, uint256 index) external nonReentrant exists(dealId) {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.client) revert NotClient();
        if (d.status != DealStatus.Active) revert WrongDealStatus();
        Milestone storage m = _milestone(dealId, index);
        if (!_unsettled(m)) revert WrongMilestoneStatus();
        _release(dealId, d, index, m, false);
    }

    /// @notice Freelancer claims a submitted milestone after the review window lapses.
    function claimMilestone(uint256 dealId, uint256 index) external nonReentrant exists(dealId) {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.freelancer) revert NotFreelancer();
        if (d.status != DealStatus.Active) revert WrongDealStatus();
        Milestone storage m = _milestone(dealId, index);
        if (m.status != MilestoneStatus.Submitted) revert WrongMilestoneStatus();
        if (!_reviewOver(d, m)) revert ReviewPeriodNotOver();
        _release(dealId, d, index, m, true);
    }

    /// @notice Freelancer voluntarily returns a milestone's funds to the client. During a
    ///         dispute this ends it in the client's favour.
    function refundMilestone(uint256 dealId, uint256 index) external nonReentrant exists(dealId) {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.freelancer) revert NotFreelancer();
        if (d.status != DealStatus.Active) revert WrongDealStatus();
        Milestone storage m = _milestone(dealId, index);
        if (!_unsettled(m)) revert WrongMilestoneStatus();
        m.status = MilestoneStatus.Refunded;
        d.refundedAmount += m.amount;
        _pay(dealId, d.token, d.client, m.amount);
        emit MilestoneRefunded(dealId, index, m.amount);
        _maybeComplete(dealId, d);
    }

    /// @notice Client takes back a milestone that was not delivered by its deadline.
    ///         A late delivery is still accepted for as long as the client has not
    ///         done this, and work waiting for review cannot be taken back. Work the
    ///         client sent back for changes can, once the extra time that request
    ///         gave the freelancer has run out.
    function reclaimMilestone(uint256 dealId, uint256 index) external nonReentrant exists(dealId) {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.client) revert NotClient();
        if (d.status != DealStatus.Active) revert WrongDealStatus();
        Milestone storage m = _milestone(dealId, index);
        if (m.status != MilestoneStatus.Pending) revert WrongMilestoneStatus();
        if (block.timestamp <= _dueAt(d, m)) revert DeadlineNotReached();
        m.status = MilestoneStatus.Refunded;
        d.refundedAmount += m.amount;
        _pay(dealId, d.token, d.client, m.amount);
        emit MilestoneReclaimed(dealId, index, m.amount);
        _maybeComplete(dealId, d);
    }

    /// @notice Either party escalates an unsettled milestone to the arbiter. The client
    ///         must object to delivered work inside the review window: once it has
    ///         lapsed, the payment is the freelancer's to claim.
    function openDispute(uint256 dealId, uint256 index, string calldata reason) external exists(dealId) {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.client && msg.sender != d.freelancer) revert NotParty();
        if (d.status != DealStatus.Active) revert WrongDealStatus();
        Milestone storage m = _milestone(dealId, index);
        if (m.status != MilestoneStatus.Pending && m.status != MilestoneStatus.Submitted) {
            revert WrongMilestoneStatus();
        }
        if (msg.sender == d.client && m.status == MilestoneStatus.Submitted && _reviewOver(d, m)) {
            revert ReviewPeriodOver();
        }
        _checkText(reason);
        m.status = MilestoneStatus.Disputed;
        m.disputedAt = uint64(block.timestamp);
        emit DisputeOpened(dealId, index, msg.sender, reason);
    }

    /// @notice Arbiter splits a disputed milestone. The fee applies only to the freelancer's share.
    /// @param freelancerBps Share for the freelancer in basis points (0–10000).
    function resolveDispute(uint256 dealId, uint256 index, uint16 freelancerBps)
        external
        nonReentrant
        exists(dealId)
    {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.arbiter) revert NotArbiter();
        if (freelancerBps > BPS) revert InvalidAmount();
        Milestone storage m = _milestone(dealId, index);
        if (m.status != MilestoneStatus.Disputed) revert WrongMilestoneStatus();
        _settle(dealId, d, index, m, freelancerBps);
    }

    /// @notice If the arbiter has not ruled within DISPUTE_PERIOD, either party can close
    ///         the dispute with an even split, so a silent arbiter never locks the money.
    ///         Until someone does, the arbiter can still rule.
    function settleExpiredDispute(uint256 dealId, uint256 index) external nonReentrant exists(dealId) {
        Deal storage d = _deals[dealId];
        if (msg.sender != d.client && msg.sender != d.freelancer) revert NotParty();
        Milestone storage m = _milestone(dealId, index);
        if (m.status != MilestoneStatus.Disputed) revert WrongMilestoneStatus();
        if (block.timestamp < uint256(m.disputedAt) + DISPUTE_PERIOD) revert DisputePeriodNotOver();
        emit DisputeExpired(dealId, index, msg.sender);
        _settle(dealId, d, index, m, EXPIRED_DISPUTE_BPS);
    }

    // ─────────────────────────── Held payments ────────────────────────────

    /// @notice Collect payouts that could not be delivered when they were made. They go
    ///         to the caller's own address only: there is no way to send them elsewhere.
    function withdraw(address token) external nonReentrant {
        uint256 amount = owed[token][msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        owed[token][msg.sender] = 0;
        IERC20(token).safeTransfer(msg.sender, amount);
        emit PaymentWithdrawn(token, msg.sender, amount);
    }

    // ────────────────────────────── Internals ─────────────────────────────

    function _milestone(uint256 dealId, uint256 index) private view returns (Milestone storage) {
        Milestone[] storage ms = _milestones[dealId];
        if (index >= ms.length) revert InvalidMilestones();
        return ms[index];
    }

    /// @dev Stores a new deal's milestones (all Pending) and returns their sum.
    function _addMilestones(uint256 dealId, string[] calldata descriptions, uint256[] calldata amounts)
        private
        returns (uint256 total)
    {
        uint256 n = amounts.length;
        if (n == 0 || n > MAX_MILESTONES || n != descriptions.length) revert InvalidMilestones();
        Milestone[] storage ms = _milestones[dealId];
        for (uint256 i; i < n; ++i) {
            if (amounts[i] == 0) revert InvalidAmount();
            _checkText(descriptions[i]);
            total += amounts[i];
            Milestone storage m = ms.push();
            m.amount = amounts[i];
            m.description = descriptions[i];
        }
    }

    /// @dev Keeps every deal cheap to read. Without a limit, one side could fill a deal
    ///      with text until the other side's app can no longer load it, then wait out
    ///      a deadline.
    function _checkText(string calldata text) private pure {
        if (bytes(text).length > MAX_TEXT_BYTES) revert TextTooLong();
    }

    function _proposal(uint256 dealId, uint256 index) private view returns (Proposal storage) {
        Proposal[] storage ps = _proposals[dealId];
        if (index >= ps.length) revert InvalidProposal();
        return ps[index];
    }

    /// @dev True while a milestone's money is still in escrow.
    function _unsettled(Milestone storage m) private view returns (bool) {
        MilestoneStatus st = m.status;
        return st == MilestoneStatus.Pending || st == MilestoneStatus.Submitted || st == MilestoneStatus.Disputed;
    }

    /// @dev True once the client's time to review a submitted milestone has run out.
    function _reviewOver(Deal storage d, Milestone storage m) private view returns (bool) {
        return block.timestamp >= uint256(m.submittedAt) + d.reviewPeriod;
    }

    /// @dev When a milestone must be delivered by: the deal's own deadline, or later
    ///      if a change request extended it. Only meaningful once the deal has started.
    function _dueAt(Deal storage d, Milestone storage m) private view returns (uint256) {
        uint256 dealDue = uint256(d.startedAt) + d.deliveryPeriod;
        return m.dueAt > dealDue ? m.dueAt : dealDue;
    }

    /// @dev Every payout goes through here. If the token will not deliver it, the amount
    ///      is recorded for the recipient to withdraw later instead of reverting, so a
    ///      recipient the token rejects cannot block the rest of the settlement.
    function _pay(uint256 dealId, address token, address to, uint256 amount) private {
        if (amount == 0) return;
        if (!IERC20(token).trySafeTransfer(to, amount)) {
            owed[token][to] += amount;
            emit PaymentHeld(dealId, token, to, amount);
        }
    }

    function _release(uint256 dealId, Deal storage d, uint256 index, Milestone storage m, bool auto_) private {
        m.status = MilestoneStatus.Released;
        uint256 fee = (m.amount * d.feeBps) / BPS;
        uint256 toFreelancer = m.amount - fee;
        d.releasedAmount += m.amount;

        _pay(dealId, d.token, d.freelancer, toFreelancer);
        _pay(dealId, d.token, feeRecipient, fee);

        emit MilestoneReleased(dealId, index, toFreelancer, fee, auto_);
        _maybeComplete(dealId, d);
    }

    /// @dev Ends a dispute: `freelancerBps` of the milestone goes to the freelancer (less
    ///      the fee), the rest back to the client.
    function _settle(uint256 dealId, Deal storage d, uint256 index, Milestone storage m, uint16 freelancerBps)
        private
    {
        m.status = MilestoneStatus.Resolved;
        uint256 freelancerGross = (m.amount * freelancerBps) / BPS;
        uint256 toClient = m.amount - freelancerGross;
        uint256 fee = (freelancerGross * d.feeBps) / BPS;
        uint256 toFreelancer = freelancerGross - fee;

        d.releasedAmount += freelancerGross;
        d.refundedAmount += toClient;

        _pay(dealId, d.token, d.freelancer, toFreelancer);
        _pay(dealId, d.token, feeRecipient, fee);
        _pay(dealId, d.token, d.client, toClient);

        emit DisputeResolved(dealId, index, freelancerBps, toFreelancer, toClient);
        _maybeComplete(dealId, d);
    }

    function _maybeComplete(uint256 dealId, Deal storage d) private {
        if (d.releasedAmount + d.refundedAmount == d.totalAmount) {
            d.status = DealStatus.Completed;
            emit DealCompleted(dealId);
        }
    }

    // ──────────────────────────────── Views ───────────────────────────────

    function getDeal(uint256 dealId) external view exists(dealId) returns (Deal memory) {
        return _deals[dealId];
    }

    function getMilestones(uint256 dealId) external view exists(dealId) returns (Milestone[] memory) {
        return _milestones[dealId];
    }

    function getClientDeals(address user) external view returns (uint256[] memory) {
        return _clientDeals[user];
    }

    function getFreelancerDeals(address user) external view returns (uint256[] memory) {
        return _freelancerDeals[user];
    }

    function getArbiterDeals(address user) external view returns (uint256[] memory) {
        return _arbiterDeals[user];
    }

    /// @notice Every deal ever posted as an open job (filter by status for the ones still hiring).
    function getJobs() external view returns (uint256[] memory) {
        return _jobs;
    }

    function getProposals(uint256 dealId) external view exists(dealId) returns (Proposal[] memory) {
        return _proposals[dealId];
    }

    /// @notice Jobs this freelancer has applied to.
    function getProposalDeals(address user) external view returns (uint256[] memory) {
        return _proposalDeals[user];
    }

    // ──────────────────────────────── Admin ───────────────────────────────

    /// @notice Applies to deals created after the change; existing deals keep their fee.
    function setFeeBps(uint16 newFeeBps) external onlyOwner {
        if (newFeeBps > MAX_FEE_BPS) revert InvalidFee();
        feeBps = newFeeBps;
        emit FeeUpdated(newFeeBps);
    }

    function setFeeRecipient(address newRecipient) external onlyOwner {
        if (newRecipient == address(0)) revert InvalidAddress();
        feeRecipient = newRecipient;
        emit FeeRecipientUpdated(newRecipient);
    }

    /// @notice Applies to deals created after the change.
    function setDefaultArbiter(address newArbiter) external onlyOwner {
        if (newArbiter == address(0)) revert InvalidAddress();
        defaultArbiter = newArbiter;
        emit DefaultArbiterUpdated(newArbiter);
    }

    /// @notice Approve or remove an arbiter that deals may name. Deals that already
    ///         have this arbiter keep them.
    function setArbiterAllowed(address arbiter, bool allowed) external onlyOwner {
        if (arbiter == address(0)) revert InvalidAddress();
        allowedArbiters[arbiter] = allowed;
        emit ArbiterAllowed(arbiter, allowed);
    }

    function setTokenAllowed(address token, bool allowed) external onlyOwner {
        if (token == address(0)) revert InvalidAddress();
        allowedTokens[token] = allowed;
        emit TokenAllowed(token, allowed);
    }

    /// @notice Emergency stop for anything that brings a deal to life: creating, accepting,
    ///         applying and hiring. Nothing that pays out or returns money is affected,
    ///         so a pause cannot lock funds.
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @notice Ownership can be handed over (in two steps: the new owner has to accept)
    ///         but not given up, which would leave nobody able to lift a pause or to
    ///         name another arbiter for new deals. Nobody, the owner included, can
    ///         change the arbiter of a deal that already exists.
    function renounceOwnership() public pure override {
        revert RenounceDisabled();
    }
}
