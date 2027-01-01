/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auction from "../auction.js";
import type * as bracket from "../bracket.js";
import type * as exports from "../exports.js";
import type * as kit from "../kit.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_budget from "../lib/budget.js";
import type * as lib_images from "../lib/images.js";
import type * as lib_increment from "../lib/increment.js";
import type * as lib_kit from "../lib/kit.js";
import type * as lib_limits from "../lib/limits.js";
import type * as lib_players from "../lib/players.js";
import type * as lib_registration from "../lib/registration.js";
import type * as lib_registrationStore from "../lib/registrationStore.js";
import type * as lib_scoring from "../lib/scoring.js";
import type * as lib_sponsors from "../lib/sponsors.js";
import type * as lib_sports from "../lib/sports.js";
import type * as lib_viewer from "../lib/viewer.js";
import type * as live from "../live.js";
import type * as players from "../players.js";
import type * as registrationForms from "../registrationForms.js";
import type * as registrations from "../registrations.js";
import type * as sponsors from "../sponsors.js";
import type * as teams from "../teams.js";
import type * as tournaments from "../tournaments.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auction: typeof auction;
  bracket: typeof bracket;
  exports: typeof exports;
  kit: typeof kit;
  "lib/auth": typeof lib_auth;
  "lib/budget": typeof lib_budget;
  "lib/images": typeof lib_images;
  "lib/increment": typeof lib_increment;
  "lib/kit": typeof lib_kit;
  "lib/limits": typeof lib_limits;
  "lib/players": typeof lib_players;
  "lib/registration": typeof lib_registration;
  "lib/registrationStore": typeof lib_registrationStore;
  "lib/scoring": typeof lib_scoring;
  "lib/sponsors": typeof lib_sponsors;
  "lib/sports": typeof lib_sports;
  "lib/viewer": typeof lib_viewer;
  live: typeof live;
  players: typeof players;
  registrationForms: typeof registrationForms;
  registrations: typeof registrations;
  sponsors: typeof sponsors;
  teams: typeof teams;
  tournaments: typeof tournaments;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
