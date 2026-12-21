// The categories, in gallery order, with a line for each. A category may also list `groups`: sub-sections in the
// gallery, each with a name, a line and the effects (by filename under the category) in the order they should show.

export const categories = [
  { id: "moves", name: "moves", blurb: "whole attacks, wind-up to recovery, chained from the effects below" },
  {
    id: "movement",
    name: "movement",
    blurb: "standing, walking, jumping and sliding: the basics of getting around",
    groups: [
      { name: "Stance", blurb: "standing, crouching and the way between", ids: ["idle", "crouch", "crouch-idle", "stand-up"] },
      { name: "Walk & run", blurb: "ground loops, the crouch-walk and the skid stop", ids: ["walk", "run", "crouch-walk", "skid"] },
      { name: "Jump & land", blurb: "takeoff, the rise and fall loops, and touching down", ids: ["jump", "rise", "fall", "land", "hard-land"] },
      { name: "Slide", blurb: "the comedic knee slide, start to loop to crouch", ids: ["slide-start", "slide-loop", "slide-end"] },
    ],
  },
  { id: "fire", name: "fire", blurb: "torches, breath, pillars, walls of flame" },
  { id: "explosions", name: "explosions", blurb: "blasts, smoke, fireworks, mushroom clouds" },
  { id: "water", name: "water", blurb: "splashes, falls, fountains, waves" },
  { id: "ice", name: "ice", blurb: "spikes, novas, freezing, shattering" },
  { id: "lightning", name: "lightning", blurb: "strikes, arcs, coils, storms" },
  { id: "scifi", name: "sci-fi", blurb: "holograms, shields, scanners, warps" },
  { id: "melee", name: "melee", blurb: "slashes, smears, cleaves, combos" },
  { id: "impacts", name: "impacts", blurb: "hit sparks, shockwaves, landings" },
  { id: "projectiles", name: "projectiles", blurb: "bullets, rockets, lasers, arrows" },
  { id: "spawn", name: "spawn & death", blurb: "poofs, portals, souls, shatters" },
  { id: "arcane", name: "arcane", blurb: "portals, runes, missiles, beams" },
  { id: "holy", name: "holy", blurb: "heals, halos, pillars of light" },
  { id: "shadow", name: "shadow", blurb: "curses, voids, tendrils, souls" },
  { id: "status", name: "status", blurb: "burning, frozen, poisoned, asleep" },
  { id: "nature", name: "nature", blurb: "poison, vines, thorns, quakes" },
  { id: "weather", name: "weather", blurb: "rain, snow, fog, aurora" },
  { id: "ui", name: "ui", blurb: "level ups, numbers, toasts, countdowns" },
  { id: "pickups", name: "pickups", blurb: "coins, gems, chests, potions" },
  { id: "weapons", name: "weapons", blurb: "standalone weapon models and their firing animations" },
  { id: "transitions", name: "transitions", blurb: "wipes, irises, dissolves" },
  { id: "critters", name: "critters", blurb: "slimes, bats, ghosts, frogs" },
  { id: "spritefusion", name: "sprite fusion", blurb: "25 effects from Sprite Fusion's open source library (MIT): imported as published, in their own style" },
];
