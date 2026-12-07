// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title ArcProfiles — a public profile per wallet
/// @notice Anyone can write their own profile: a name, a one-line headline, a short bio,
///         skills and a way to reach them. Only the wallet itself can change it. Nothing
///         here touches money; work history and ratings come from ArcEscrow and ArcReviews,
///         so a profile cannot claim them.
contract ArcProfiles {
    struct Profile {
        string name;
        string headline;
        string bio;
        string skills; // comma-separated
        string contact; // a handle or link, e.g. "t.me/alice" or an email address
        uint64 updatedAt; // 0 = never set
    }

    uint256 public constant MAX_NAME_BYTES = 60;
    uint256 public constant MAX_HEADLINE_BYTES = 120;
    uint256 public constant MAX_BIO_BYTES = 2_000;
    uint256 public constant MAX_SKILLS_BYTES = 300;
    uint256 public constant MAX_CONTACT_BYTES = 200;

    mapping(address => Profile) private _profiles;

    event ProfileUpdated(address indexed account);

    error NameRequired();
    error TextTooLong();

    function setProfile(
        string calldata name,
        string calldata headline,
        string calldata bio,
        string calldata skills,
        string calldata contact
    ) external {
        if (bytes(name).length == 0) revert NameRequired();
        if (
            bytes(name).length > MAX_NAME_BYTES || bytes(headline).length > MAX_HEADLINE_BYTES
                || bytes(bio).length > MAX_BIO_BYTES || bytes(skills).length > MAX_SKILLS_BYTES
                || bytes(contact).length > MAX_CONTACT_BYTES
        ) revert TextTooLong();

        _profiles[msg.sender] = Profile(name, headline, bio, skills, contact, uint64(block.timestamp));
        emit ProfileUpdated(msg.sender);
    }

    /// @notice Removes the caller's profile.
    function clearProfile() external {
        delete _profiles[msg.sender];
        emit ProfileUpdated(msg.sender);
    }

    /// @notice A wallet's profile. `updatedAt` is 0 when it never set one.
    function getProfile(address account) external view returns (Profile memory) {
        return _profiles[account];
    }
}
