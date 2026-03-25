// inventory.js — bridges equipped items, room placement, and UI updates

import * as Storage from './storage.js';
import * as Avatar  from './avatar.js';
import * as Room    from './room.js';

let wearablesData = [];
let furnitureData = [];

export function init(wearables, furniture) {
  wearablesData = wearables;
  furnitureData = furniture;
}

/** Returns the full item definition for a given id */
export function getItemDef(id) {
  return wearablesData.find(w => w.id === id)
      ?? furnitureData.find(f => f.id === id)
      ?? null;
}

/** Equip or unequip a wearable; re-renders avatar canvas */
export function toggleEquip(itemId, avatarCanvas) {
  Avatar.toggleEquip(itemId, avatarCanvas);
}

/** Begin placing a furniture item from inventory onto the room canvas */
export function selectFurnitureForPlacement(itemId) {
  Room.selectForPlacement(itemId);
}

/** Cancel any active placement */
export function cancelPlacement() {
  Room.clearSelection();
}

/** Returns owned item ids */
export function getOwnedItems() {
  return Storage.getInventory().ownedItems;
}

/** Returns which wearable is equipped in a given slot */
export function getEquipped(slot) {
  return Storage.getInventory().equipped[slot] ?? null;
}

/** Returns the room layout array */
export function getRoomLayout() {
  return Storage.getInventory().roomLayout;
}
