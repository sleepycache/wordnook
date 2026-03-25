// reward.js — gift box loot roll system

import * as Storage from './storage.js';
import { weightedRandom, randomPick } from './utils.js';

let lootTable  = null;
let wearables  = [];
let furniture  = [];

export function init(lootTableData, wearablesData, furnitureData) {
  lootTable = lootTableData;
  wearables = wearablesData;
  furniture = furnitureData;
}

/**
 * Roll a random item for the gift box.
 * Deprioritizes already-owned items but never excludes entirely.
 * Returns the item object, or null if data isn't loaded.
 */
export function rollGift() {
  if (!lootTable) return null;

  const inventory = Storage.getInventory();
  const owned     = new Set(inventory.ownedItems);

  // Step 1: pick category
  const category = weightedRandom(lootTable.giftBox.categoryWeights);

  // Step 2: pick rarity
  const rarity = weightedRandom(lootTable.giftBox.rarityWeights);

  // Step 3: gather pool for that category + rarity
  const pool = (category === 'wearable' ? wearables : furniture)
    .filter(item => item.rarity === rarity);

  // Prefer unowned items; fall back to full pool if all owned
  const unowned = pool.filter(item => !owned.has(item.id));
  const finalPool = unowned.length > 0 ? unowned : pool;

  // Step 4: if pool is completely empty (no items defined for rarity), try any rarity
  if (finalPool.length === 0) {
    const fallback = (category === 'wearable' ? wearables : furniture);
    return randomPick(fallback) ?? null;
  }

  return randomPick(finalPool);
}

/**
 * Claim the pending gift: add to inventory, clear the pending flag.
 * Returns the item that was claimed, or null.
 */
export function claimPendingGift(item) {
  if (!item) return null;
  const inventory = Storage.getInventory();
  if (!inventory.ownedItems.includes(item.id)) {
    inventory.ownedItems.push(item.id);
  }
  Storage.saveInventory(inventory);
  Storage.clearPendingGift();
  return item;
}
