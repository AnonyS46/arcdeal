// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ArcEscrow} from "./ArcEscrow.sol";

/// @title ArcReviews — ratings left after a deal ends
/// @notice When a deal on ArcEscrow is completed, its client may rate the freelancer and
///         the freelancer may rate the client: 1 to 5 stars and a short comment, once each.
///         Only the two people in a finished deal can review each other, so every review
///         is backed by real, paid work. Reviews cannot be edited or removed.
contract ArcReviews {
    struct Review {
        uint256 dealId;
        address reviewer;
        address subject;
        uint8 rating; // 1 to 5
        uint64 createdAt;
        string comment;
    }

    uint256 public constant MAX_COMMENT_BYTES = 500;

    ArcEscrow public immutable escrow;

    Review[] private _reviews;
    mapping(address => uint256[]) private _received; // review ids per subject
    mapping(uint256 => uint256[]) private _byDeal; // review ids per deal (at most two)
    mapping(uint256 => mapping(address => bool)) public hasReviewed;
    mapping(address => uint256) public ratingSum;
    mapping(address => uint256) public ratingCount;

    event ReviewLeft(uint256 indexed dealId, address indexed reviewer, address indexed subject, uint8 rating);

    error InvalidAddress();
    error InvalidRating();
    error TextTooLong();
    error DealNotCompleted();
    error NotParty();
    error AlreadyReviewed();

    constructor(ArcEscrow escrow_) {
        if (address(escrow_) == address(0)) revert InvalidAddress();
        escrow = escrow_;
    }

    function leaveReview(uint256 dealId, uint8 rating, string calldata comment) external {
        if (rating < 1 || rating > 5) revert InvalidRating();
        if (bytes(comment).length > MAX_COMMENT_BYTES) revert TextTooLong();

        ArcEscrow.Deal memory d = escrow.getDeal(dealId);
        if (d.status != ArcEscrow.DealStatus.Completed) revert DealNotCompleted();

        address subject;
        if (msg.sender == d.client) subject = d.freelancer;
        else if (msg.sender == d.freelancer) subject = d.client;
        else revert NotParty();
        if (hasReviewed[dealId][msg.sender]) revert AlreadyReviewed();

        hasReviewed[dealId][msg.sender] = true;
        uint256 id = _reviews.length;
        _reviews.push(Review(dealId, msg.sender, subject, rating, uint64(block.timestamp), comment));
        _received[subject].push(id);
        _byDeal[dealId].push(id);
        ratingSum[subject] += rating;
        ratingCount[subject] += 1;

        emit ReviewLeft(dealId, msg.sender, subject, rating);
    }

    /// @notice Every review a wallet has received, oldest first.
    function getReviewsFor(address subject) external view returns (Review[] memory out) {
        uint256[] storage ids = _received[subject];
        out = new Review[](ids.length);
        for (uint256 i; i < ids.length; ++i) out[i] = _reviews[ids[i]];
    }

    /// @notice The reviews left on one deal: none, one or two.
    function getDealReviews(uint256 dealId) external view returns (Review[] memory out) {
        uint256[] storage ids = _byDeal[dealId];
        out = new Review[](ids.length);
        for (uint256 i; i < ids.length; ++i) out[i] = _reviews[ids[i]];
    }
}
