// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IProofVerifier} from "./interfaces/IProofVerifier.sol";

/// @title VenueDesk
/// @notice A lending venue's desk, reduced to what the demo needs: loans against
///         tokenised fund units. One copy runs on each chain.
///
///         A loan opens only with a proof that the pledge is allowed: the holder
///         has a live pass, fits this venue's rules, owns the units, has not
///         pledged them anywhere else, and the lender could receive the token.
///
///         The contract assembles every public input from its own state, so a
///         caller cannot prove against a register, rules, lender or amount of
///         its own choosing. The pledge id covers the caller, the venue, the
///         lender and the amount, so a proof cannot be lifted and used by
///         anyone else or for another loan.
contract VenueDesk {
    uint256 internal constant FIELD_MODULUS =
        21888242871839275222246405745257275088548364400416034343698204186575808495617;
    uint256 public constant MAX_PROOF_AGE = 15 minutes;
    uint256 public constant LOAN_TERM = 30 days;

    enum Status {
        None,
        Open,
        Repaid,
        Delivered
    }

    struct Loan {
        bytes32 pledgeId;
        address borrower;
        address lender;
        bytes32 token;
        uint256 amount;
        uint256 cash; // cents
        uint32 registerVersion;
        uint32 unitsVersion;
        uint32 rulesVersion;
        uint64 provedAt;
        uint64 dueAt;
        bytes32 proofHash;
        Status status;
    }

    /// @notice Publishes the register and the custody file's fingerprints.
    address public immutable issuer;
    address public immutable venueOperator;
    IProofVerifier public immutable verifier;
    /// @notice This venue's id: one per chain, so a proof for one venue is useless on another.
    bytes32 public immutable venue;

    bytes32[] public registerRoots;
    bytes32[] public unitsRoots;
    bytes32[] public rulesRoots;

    mapping(address => uint256) public cashOf;
    mapping(bytes32 token => mapping(address => uint256)) public tokensOf;
    mapping(bytes32 pledgeId => bool) public usedPledge;
    uint256 public price; // cents per token
    uint256 public haircutBps;

    Loan[] private _loans;

    event RegisterPublished(uint32 indexed version, bytes32 root);
    event UnitsPublished(uint32 indexed version, bytes32 root);
    event RulesPublished(uint32 indexed version, bytes32 root);
    event LoanOpened(uint256 indexed index, bytes32 indexed pledgeId, address lender, uint256 amount, uint256 cash, bytes32 proofHash);
    event LoanRepaid(uint256 indexed index);
    event Delivered(uint256 indexed index, address lender, uint256 amount);

    error NotIssuer();
    error NotVenue();
    error NotLender();
    error NotBorrower();
    error NotReady();
    error PledgeAlreadyUsed(bytes32 pledgeId);
    error ProofFromFuture(uint64 provedAt);
    error ProofTooOld(uint256 age);
    error LenderShortOfCash(uint256 available, uint256 needed);
    error LoanNotOpen(uint256 index);
    error NotDueYet(uint64 dueAt);
    error InvalidProof();

    constructor(address issuer_, address venueOperator_, IProofVerifier verifier_) {
        issuer = issuer_;
        venueOperator = venueOperator_;
        verifier = verifier_;
        venue = keccak256(abi.encode("venue", block.chainid));
    }

    // ── Fingerprints ─────────────────────────────────────────────────────

    /// @notice Fingerprint of the live passes. The passes themselves stay with the issuer.
    function publishRegister(bytes32 root) external {
        if (msg.sender != issuer) revert NotIssuer();
        registerRoots.push(root);
        emit RegisterPublished(uint32(registerRoots.length), root);
    }

    /// @notice Fingerprint of the custody file: which lots exist, whose they are, and what they are locked for.
    function publishUnits(bytes32 root) external {
        if (msg.sender != issuer) revert NotIssuer();
        unitsRoots.push(root);
        emit UnitsPublished(uint32(unitsRoots.length), root);
    }

    /// @notice Fingerprint of who this venue accepts. Published once, until the venue changes its rules.
    function publishRules(bytes32 root) external {
        if (msg.sender != venueOperator) revert NotVenue();
        rulesRoots.push(root);
        emit RulesPublished(uint32(rulesRoots.length), root);
    }

    // ── The venue's own controls (simulated) ─────────────────────────────

    /// @notice Simulated price feed and haircut. Both stay the venue's business; the proof says nothing about them.
    function setTerms(uint256 price_, uint256 haircutBps_) external {
        if (msg.sender != venueOperator) revert NotVenue();
        price = price_;
        haircutBps = haircutBps_;
    }

    /// @notice Simulated cash, so the demo has something to lend.
    function depositCash(address account, uint256 amount) external {
        if (msg.sender != venueOperator) revert NotVenue();
        cashOf[account] += amount;
    }

    // ── Loans ────────────────────────────────────────────────────────────

    /// @notice Opens a loan if the pledge proof holds. Cash and pledge move together, or neither.
    function open(address lender, bytes32 token, uint256 amount, bytes32 nonce, uint64 provedAt, bytes calldata proof) external {
        if (registerRoots.length == 0 || unitsRoots.length == 0 || rulesRoots.length == 0) revert NotReady();
        if (provedAt > block.timestamp) revert ProofFromFuture(provedAt);
        if (block.timestamp - provedAt > MAX_PROOF_AGE) revert ProofTooOld(block.timestamp - provedAt);
        bytes32 pledgeId = pledgeIdOf(msg.sender, lender, token, amount, nonce);
        if (usedPledge[pledgeId]) revert PledgeAlreadyUsed(pledgeId);
        uint256 cash = (amount * price * (10_000 - haircutBps)) / 10_000;
        if (cashOf[lender] < cash) revert LenderShortOfCash(cashOf[lender], cash);

        Loan memory l;
        l.pledgeId = pledgeId;
        l.borrower = msg.sender;
        l.lender = lender;
        l.token = token;
        l.amount = amount;
        l.cash = cash;
        l.registerVersion = uint32(registerRoots.length);
        l.unitsVersion = uint32(unitsRoots.length);
        l.rulesVersion = uint32(rulesRoots.length);
        l.provedAt = provedAt;
        l.dueAt = uint64(block.timestamp + LOAN_TERM);
        l.proofHash = keccak256(proof);
        l.status = Status.Open;
        try verifier.verify(proof, _inputs(l)) returns (bool ok) {
            if (!ok) revert InvalidProof();
        } catch {
            revert InvalidProof();
        }

        usedPledge[pledgeId] = true;
        cashOf[lender] -= cash;
        cashOf[msg.sender] += cash;
        _loans.push(l);
        emit LoanOpened(_loans.length - 1, pledgeId, lender, amount, cash, l.proofHash);
    }

    function repay(uint256 index) external {
        Loan storage l = _open(index);
        if (msg.sender != l.borrower) revert NotBorrower();
        cashOf[msg.sender] -= l.cash;
        cashOf[l.lender] += l.cash;
        l.status = Status.Repaid;
        emit LoanRepaid(index);
    }

    /// @notice The loan went unpaid: the lender takes the units. No new proof, because the exit was proved at the entry.
    function takeDelivery(uint256 index) external {
        Loan storage l = _open(index);
        if (msg.sender != l.lender) revert NotLender();
        if (block.timestamp <= l.dueAt) revert NotDueYet(l.dueAt);
        l.status = Status.Delivered;
        tokensOf[l.token][l.lender] += l.amount;
        emit Delivered(index, l.lender, l.amount);
    }

    // ── Views ────────────────────────────────────────────────────────────

    /// @notice The id the custodian locks the units for. Fits in the proof system's field.
    function pledgeIdOf(address borrower, address lender, bytes32 token, uint256 amount, bytes32 nonce) public view returns (bytes32) {
        return _field(keccak256(abi.encode(venue, borrower, lender, token, amount, nonce)));
    }

    /// @notice How a lender appears in the proof.
    function lenderField(address lender) public pure returns (bytes32) {
        return _field(keccak256(abi.encode("holder", lender)));
    }

    /// @notice Re-assembles the public inputs of a recorded loan, for anyone replaying its proof.
    function inputsOf(uint256 index) external view returns (bytes32[] memory) {
        return _inputs(_loans[index]);
    }

    function loanCount() external view returns (uint256) {
        return _loans.length;
    }

    function loanAt(uint256 index) external view returns (Loan memory) {
        return _loans[index];
    }

    function _open(uint256 index) private view returns (Loan storage l) {
        if (index >= _loans.length || _loans[index].status != Status.Open) revert LoanNotOpen(index);
        l = _loans[index];
    }

    /// @dev The circuit's public inputs, in its order.
    function _inputs(Loan memory l) private view returns (bytes32[] memory p) {
        p = new bytes32[](9);
        p[0] = registerRoots[l.registerVersion - 1];
        p[1] = unitsRoots[l.unitsVersion - 1];
        p[2] = rulesRoots[l.rulesVersion - 1];
        p[3] = _field(venue);
        p[4] = _field(l.token);
        p[5] = bytes32(l.amount);
        p[6] = lenderField(l.lender);
        p[7] = l.pledgeId;
        p[8] = bytes32(uint256(l.provedAt));
    }

    function _field(bytes32 v) private pure returns (bytes32) {
        return bytes32(uint256(v) % FIELD_MODULUS);
    }
}
