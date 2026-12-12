//! What the page has to relay to the API. Items stay until the page acknowledges them, so a page that
//! is reloading, signed out or offline when a game ends loses nothing; they expire after a few hours.

use crate::model::{OutboxItem, OutboxPayload};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

const EXPIRY_MS: u64 = 6 * 60 * 60 * 1000;

pub fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

#[derive(Default)]
pub struct Outbox {
    items: Mutex<Vec<OutboxItem>>,
    next_id: AtomicU64,
}

impl Outbox {
    /// Queues an item the page may relay once `delay_ms` has passed. A new skins list replaces one
    /// still waiting for the same account: only the latest matters.
    pub fn push(&self, payload: OutboxPayload, delay_ms: u64) {
        let now = now_ms();
        let mut items = self.items.lock().expect("outbox lock");
        if let OutboxPayload::Skins { puuid, .. } = &payload {
            items.retain(|item| !matches!(&item.payload, OutboxPayload::Skins { puuid: p, .. } if p == puuid));
        }
        items.push(OutboxItem {
            id: self.next_id.fetch_add(1, Ordering::Relaxed) + 1,
            not_before: now + delay_ms,
            created_at: now,
            payload,
        });
    }

    pub fn pending(&self) -> Vec<OutboxItem> {
        let now = now_ms();
        let mut items = self.items.lock().expect("outbox lock");
        items.retain(|item| now.saturating_sub(item.created_at) < EXPIRY_MS);
        items.clone()
    }

    /// Drops the items the page relayed (or the API refused for good) and returns them.
    pub fn ack(&self, ids: &[u64]) -> Vec<OutboxItem> {
        let mut items = self.items.lock().expect("outbox lock");
        let (done, kept): (Vec<_>, Vec<_>) = items.drain(..).partition(|item| ids.contains(&item.id));
        *items = kept;
        done
    }

    /// True while a game of that match id waits to be relayed.
    pub fn has_match(&self, match_id: &str) -> bool {
        self.items.lock().expect("outbox lock").iter().any(|item| item.payload.match_id() == Some(match_id))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    fn skins(puuid: &str) -> OutboxPayload {
        OutboxPayload::Skins { puuid: puuid.into(), riot_id: None, skins: BTreeMap::new(), champions: None }
    }

    #[test]
    fn latest_skins_replace_pending_ones_of_the_same_account() {
        let outbox = Outbox::default();
        outbox.push(skins("a"), 0);
        outbox.push(skins("b"), 0);
        outbox.push(skins("a"), 0);
        let pending = outbox.pending();
        assert_eq!(pending.len(), 2);
        assert_eq!(pending.iter().map(|i| i.id).collect::<Vec<_>>(), vec![2, 3]);
    }

    #[test]
    fn ack_removes_items() {
        let outbox = Outbox::default();
        outbox.push(skins("a"), 0);
        outbox.push(OutboxPayload::GameEnded { match_id: "EUW1_1".into(), queue_id: Some(420), puuid: "a".into() }, 90_000);
        outbox.ack(&[1]);
        let pending = outbox.pending();
        assert_eq!(pending.len(), 1);
        assert!(pending[0].not_before > now_ms());
    }

    #[test]
    fn serialises_to_the_page_contract() {
        let outbox = Outbox::default();
        outbox.push(OutboxPayload::GameEnded { match_id: "EUW1_1".into(), queue_id: Some(420), puuid: "a".into() }, 0);
        let json = serde_json::to_value(&outbox.pending()[0]).unwrap();
        assert_eq!(json["kind"], "game-ended");
        assert_eq!(json["matchId"], "EUW1_1");
        assert_eq!(json["queueId"], 420);
        assert!(json.get("notBefore").is_some());
        assert!(json.get("createdAt").is_none());
    }
}
