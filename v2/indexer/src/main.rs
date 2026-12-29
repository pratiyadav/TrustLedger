// Decode a batch of TrustLedgerV2 RPC logs supplied by the gateway.
// Hex values remain strings so full 256-bit amounts survive transport.
use serde_json::{json, Value};
use std::{collections::HashSet, io};
fn word(data: &str, n: usize) -> Option<String> {
    let s = data.strip_prefix("0x")?.get(n * 64..n * 64 + 64)?;
    if !s.bytes().all(|x| x.is_ascii_hexdigit()) {
        return None;
    }
    Some(format!("0x{}", s))
}
fn decode(log: &Value, map: &Value) -> Option<Value> {
    let t = log["topics"].as_array()?;
    let event = map[t.first()?.as_str()?].as_str()?;
    let data = log["data"].as_str()?;
    let mut result = json!({"kind":event,"tx":log["transactionHash"],"block":log["blockNumber"],"idx":log["logIndex"]});
    if event != "Withdrawn" {
        result["deal"] = json!(word(t.get(1)?.as_str()?, 0)?);
    }
    if matches!(event, "Settled" | "Submitted" | "Disputed") {
        result["item"] = json!(word(t.get(2)?.as_str()?, 0)?);
    }
    match event {
        "Created" => result["deposit"] = json!(word(data, 1)?),
        "Settled" => {
            result["paid"] = json!(word(data, 0)?);
            result["returned"] = json!(word(data, 1)?);
        }
        "Submitted" | "Disputed" => result["digest"] = json!(word(data, 0)?),
        "Withdrawn" => result["amount"] = json!(word(data, 0)?),
        _ => return None,
    }
    Some(result)
}
fn main() {
    let batch: Value = serde_json::from_reader(io::stdin()).expect("JSON batch");
    let mut seen = HashSet::new();
    let mut rows = vec![];
    for log in batch["logs"].as_array().expect("logs") {
        if log["removed"] == true || log["address"] != batch["address"] {
            continue;
        }
        if let Some(row) = decode(log, &batch["map"]) {
            if seen.insert(format!("{}:{}", row["tx"], row["idx"])) {
                rows.push(row)
            }
        }
    }
    println!("{}", json!(rows));
}
#[test]
fn split() {
    let w = format!("0x{:064x}", 1);
    let data = format!("0x{:064x}{:064x}", 1, 2);
    let log = json!({"topics":["sig",w,w],"data":data});
    let row = decode(&log, &json!({"sig":"Settled"})).unwrap();
    assert_eq!(row["paid"], w);
    assert_eq!(row["returned"], format!("0x{:064x}", 2));
    assert!(word("0x", 0).is_none());
}
