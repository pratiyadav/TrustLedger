// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// Educational local escrow. Each milestone is funded and settled independently.
contract TrustLedger {
    enum Stage { Funded, Submitted, Disputed, Released, Refunded }
    struct Milestone {
        address client;
        address freelancer;
        address arbiter;
        uint256 amount;
        Stage stage;
        string title;
        string delivery;
        string reason;
    }

    uint256 public count;
    mapping(uint256 => Milestone) private records;
    mapping(address => uint256) public credit;

    event Updated(uint256 indexed id, Stage stage, address indexed actor, uint256 amount);
    event Withdrawn(address indexed payee, uint256 amount);

    constructor() {
        require(block.chainid == 31337 || block.chainid == 11155111, "Unsupported network");
    }

    function get(uint256 id) external view returns (Milestone memory) {
        require(id > 0 && id <= count, "Unknown milestone");
        return records[id];
    }

    function fund(string calldata title, address worker, address judge) external payable {
        require(msg.value > 0, "Enter an amount");
        require(bytes(title).length > 0 && bytes(title).length <= 100, "Invalid title");
        require(worker != address(0) && judge != address(0), "Zero address");
        require(worker != judge && msg.sender != worker && msg.sender != judge, "Separate roles");
        uint256 id = ++count;
        records[id] = Milestone(msg.sender, worker, judge, msg.value, Stage.Funded, title, "", "");
        emit Updated(id, Stage.Funded, msg.sender, msg.value);
    }

    function submit(uint256 id, string calldata note) external {
        Milestone storage m = records[id];
        require(msg.sender == m.freelancer && m.stage == Stage.Funded, "Cannot submit");
        checkNote(note);
        m.delivery = note;
        change(id, Stage.Submitted);
    }

    function approve(uint256 id) external {
        Milestone storage m = records[id];
        require(msg.sender == m.client && m.stage == Stage.Submitted, "Cannot approve");
        change(id, Stage.Released);
    }

    function refund(uint256 id) external {
        Milestone storage m = records[id];
        require(msg.sender == m.freelancer && active(m.stage), "Cannot refund");
        change(id, Stage.Refunded);
    }

    function dispute(uint256 id, string calldata reason) external {
        Milestone storage m = records[id];
        require((msg.sender == m.client || msg.sender == m.freelancer) && active(m.stage), "Cannot dispute");
        checkNote(reason);
        m.reason = reason;
        change(id, Stage.Disputed);
    }

    function resolve(uint256 id, bool payWorker) external {
        Milestone storage m = records[id];
        require(msg.sender == m.arbiter && m.stage == Stage.Disputed, "Cannot resolve");
        change(id, payWorker ? Stage.Released : Stage.Refunded);
    }

    function withdraw() external {
        uint256 amount = credit[msg.sender];
        require(amount > 0, "No credit");
        credit[msg.sender] = 0;
        (bool ok,) = payable(msg.sender).call{value: amount}("");
        require(ok, "Transfer failed");
        emit Withdrawn(msg.sender, amount);
    }

    function active(Stage stage) private pure returns (bool) {
        return stage == Stage.Funded || stage == Stage.Submitted;
    }

    function checkNote(string calldata note) private pure {
        require(bytes(note).length > 0 && bytes(note).length <= 240, "Invalid note");
    }

    function change(uint256 id, Stage stage) private {
        Milestone storage m = records[id];
        m.stage = stage;
        // Allocate credit before recipients collect it in a separate transaction.
        if (stage == Stage.Released) credit[m.freelancer] += m.amount;
        if (stage == Stage.Refunded) credit[m.client] += m.amount;
        emit Updated(id, stage, msg.sender, m.amount);
    }
}
