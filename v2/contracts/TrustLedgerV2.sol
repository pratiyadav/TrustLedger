// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20, SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// Faucet token for local and Sepolia demonstrations only. No monetary value.
contract DemoUSD is ERC20 {
    constructor() ERC20("TrustLedger Test USD", "tUSD") {}
    function faucet() external { _mint(msg.sender, 1000 ether); }
}

/// Fully funded, independently settled milestones. All times are Unix seconds.
contract TrustLedgerV2 is ReentrancyGuard {
    using SafeERC20 for IERC20;
    enum Stage { Missing, Funded, Submitted, Disputed, Settled }
    struct Deal {
        address client;
        address worker;
        address arbiter;
        address asset;
        bytes32 terms;
        uint256 count;
    }
    struct Item {
        uint256 amount;
        uint256 deadline;
        Stage stage;
        bytes32 evidence;
        bytes32 reason;
    }
    uint256 public constant REVIEW = 3 days;
    uint256 public constant ARBITRATION = 7 days;
    uint256 public total;
    DemoUSD public immutable token;
    mapping(uint256 => Deal) public deals;
    mapping(uint256 => mapping(uint256 => Item)) public items;
    mapping(address => mapping(address => uint256)) public credit;
    event Created(uint256 indexed id, address indexed client, address indexed worker, address asset, uint256 deposit);
    event Submitted(uint256 indexed id, uint256 indexed index, bytes32 evidence);
    event Disputed(uint256 indexed id, uint256 indexed index, bytes32 reason);
    event Settled(uint256 indexed id, uint256 indexed index, uint256 workerAmount, uint256 clientAmount);
    event Withdrawn(address indexed asset, address indexed user, uint256 amount);

    constructor() {
        require(block.chainid == 31337 || block.chainid == 11155111, "Test networks only");
        token = new DemoUSD();
    }

    function create(address worker, address arbiter, bool useToken, bytes32 terms,
        uint256[] calldata amounts, uint256[] calldata due) external payable nonReentrant returns (uint256 id) {
        require(worker != address(0) && arbiter != address(0) && worker != arbiter
            && worker != msg.sender && arbiter != msg.sender, "Separate roles");
        require(terms != 0, "Missing terms");
        require(amounts.length > 0 && amounts.length <= 20 && amounts.length == due.length, "Invalid plan");
        id = ++total;
        address asset = useToken ? address(token) : address(0);
        deals[id] = Deal(msg.sender, worker, arbiter, asset, terms, amounts.length);
        uint256 sum;
        for (uint256 i; i < amounts.length; ++i) {
            require(amounts[i] > 0 && due[i] > block.timestamp && due[i] <= block.timestamp + 365 days, "Invalid item");
            items[id][i] = Item(amounts[i], due[i], Stage.Funded, 0, 0);
            sum += amounts[i];
        }
        if (useToken) {
            require(msg.value == 0, "Unexpected ETH");
            IERC20(asset).safeTransferFrom(msg.sender, address(this), sum);
        } else require(msg.value == sum, "Wrong deposit");
        emit Created(id, msg.sender, worker, asset, sum);
    }

    function submit(uint256 id, uint256 i, bytes32 digest) external {
        Item storage m = items[id][i];
        require(msg.sender == deals[id].worker && m.stage == Stage.Funded, "Cannot submit");
        require(block.timestamp < m.deadline && digest != 0, "Late or empty");
        m.evidence = digest;
        m.deadline = block.timestamp + REVIEW;
        m.stage = Stage.Submitted;
        emit Submitted(id, i, digest);
    }

    function verify(uint256 id, uint256 i, bytes calldata file) external view returns (bool) {
        bytes32 digest = items[id][i].evidence;
        return digest != 0 && keccak256(file) == digest;
    }

    function approve(uint256 id, uint256 i) external {
        Item storage m = items[id][i];
        require(msg.sender == deals[id].client && m.stage == Stage.Submitted, "Cannot approve");
        _settle(id, i, m.amount);
    }

    function refund(uint256 id, uint256 i) external {
        Item storage m = items[id][i];
        require(msg.sender == deals[id].worker && (m.stage == Stage.Funded || m.stage == Stage.Submitted), "Cannot refund");
        _settle(id, i, 0);
    }

    function dispute(uint256 id, uint256 i, bytes32 reason) external {
        Deal storage d = deals[id];
        Item storage m = items[id][i];
        require(msg.sender == d.client || msg.sender == d.worker, "Party only");
        require(m.stage == Stage.Submitted && block.timestamp < m.deadline && reason != 0, "Cannot dispute");
        m.stage = Stage.Disputed;
        m.reason = reason;
        m.deadline = block.timestamp + ARBITRATION;
        emit Disputed(id, i, reason);
    }

    function resolve(uint256 id, uint256 i, uint256 workerAmount) external {
        Item storage m = items[id][i];
        require(msg.sender == deals[id].arbiter && m.stage == Stage.Disputed, "Cannot resolve");
        require(block.timestamp < m.deadline && workerAmount <= m.amount, "Invalid award");
        _settle(id, i, workerAmount);
    }

    /// Any account may trigger the fixed outcome once the current period expires.
    function expire(uint256 id, uint256 i) external {
        Item storage m = items[id][i];
        require(block.timestamp >= m.deadline, "Too early");
        if (m.stage == Stage.Funded) _settle(id, i, 0);
        else if (m.stage == Stage.Submitted) _settle(id, i, m.amount);
        else if (m.stage == Stage.Disputed) _settle(id, i, m.amount / 2);
        else revert("Inactive");
    }

    function _settle(uint256 id, uint256 i, uint256 workerAmount) private {
        Deal storage d = deals[id];
        Item storage m = items[id][i];
        m.stage = Stage.Settled;
        credit[d.asset][d.worker] += workerAmount;
        credit[d.asset][d.client] += m.amount - workerAmount;
        emit Settled(id, i, workerAmount, m.amount - workerAmount);
    }

    function withdraw(address asset) external nonReentrant {
        uint256 amount = credit[asset][msg.sender];
        require(amount > 0, "No credit");
        credit[asset][msg.sender] = 0;
        if (asset == address(0)) {
            (bool ok,) = payable(msg.sender).call{value: amount}("");
            require(ok, "Transfer failed");
        } else IERC20(asset).safeTransfer(msg.sender, amount);
        emit Withdrawn(asset, msg.sender, amount);
    }
}
