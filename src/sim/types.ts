/** A point or direction on the ground plane. */
export type Vec = { readonly x: number; readonly z: number };

export type UnitKind = "rifleman" | "flak" | "sam" | "truck" | "radar" | "command" | "cage" | "hut";

export type Unit = {
  readonly id: number;
  readonly kind: UnitKind;
  readonly pos: Vec;
  readonly hp: number;
  /** Seconds until this unit may fire again. */
  readonly cooldown: number;
  /** Direction the unit's weapon faces, in radians. */
  readonly aim: number;
  /** Patrol waypoints for units that move. */
  readonly route: readonly Vec[];
  readonly leg: number;
};

export type PlayerWeapon = "cannon" | "rocket" | "missile";
export type ShotKind = PlayerWeapon | "bullet" | "flak" | "sam";

export type Shot = {
  readonly id: number;
  readonly kind: ShotKind;
  readonly side: "player" | "enemy";
  readonly pos: Vec;
  readonly vel: Vec;
  readonly ttl: number;
  readonly damage: number;
  /** Unit a guided missile is chasing. */
  readonly targetId: number | null;
};

export type PickupKind = "fuel" | "ammo" | "armour" | "captive";

export type Pickup = { readonly id: number; readonly kind: PickupKind; readonly pos: Vec };

export type Winch = { readonly pickupId: number; readonly progress: number };

export type Heli = {
  readonly pos: Vec;
  readonly vel: Vec;
  readonly altitude: number;
  /** The height the pilot asked for; trees may hold the aircraft above it. */
  readonly selected: number;
  /** Radians; forward is (sin heading, cos heading). */
  readonly heading: number;
  readonly armour: number;
  readonly fuel: number;
  readonly ammo: Readonly<Record<PlayerWeapon, number>>;
  readonly cooldown: Readonly<Record<PlayerWeapon, number>>;
  readonly passengers: number;
  readonly winch: Winch | null;
};

export type GameEvent =
  | { readonly type: "fire"; readonly weapon: ShotKind }
  | { readonly type: "explosion"; readonly pos: Vec; readonly size: number }
  /** `heli` when the player's aircraft is struck, `ground` for anything else. */
  | { readonly type: "hit"; readonly pos: Vec; readonly target: "heli" | "ground" }
  | { readonly type: "pickup"; readonly kind: PickupKind }
  | { readonly type: "message"; readonly text: string };

export type Status = "playing" | "crashed" | "won" | "lost";

export type State = {
  readonly time: number;
  readonly status: Status;
  readonly heli: Heli;
  readonly units: readonly Unit[];
  readonly shots: readonly Shot[];
  readonly pickups: readonly Pickup[];
  readonly lives: number;
  readonly delivered: number;
  readonly score: number;
  readonly crashTimer: number;
  readonly nextId: number;
  readonly seed: number;
  /** What happened during the latest step, for sound and effects. */
  readonly events: readonly GameEvent[];
};

export type Axis = -1 | 0 | 1;

export type Input = {
  /** 1 turns right. */
  readonly turn: Axis;
  /** 1 flies forwards. */
  readonly thrust: Axis;
  /** 1 slides right. */
  readonly strafe: Axis;
  /** 1 climbs, -1 descends. */
  readonly climb: Axis;
  readonly cannon: boolean;
  readonly rocket: boolean;
  readonly missile: boolean;
};
